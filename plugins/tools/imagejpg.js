import { execFile } from "child_process";
import axios from "axios";
import FormData from "form-data";

// ===================== HELPER API-CLOUD (mandiri, tanpa file tambahan) =====================
const API_BASE = "https://api-cloud.my.id";
const APIKEY = "cloud_72c4be65d96071917914ee4ce1bb045b"; // apikey api-cloud (paket enterprise)
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function runCurl(args, timeoutMs, maxMb) {
  return new Promise((resolve, reject) => {
    try {
      execFile(
        "curl",
        args,
        { timeout: timeoutMs, maxBuffer: maxMb * 1024 * 1024, encoding: "buffer" },
        (err, stdout, stderr) => {
          // Kalau curl error tapi server tetap mengirim isi (mis. JSON error API), isinya dipakai.
          if (err && stdout && stdout.length && err.code !== "ENOENT" && !err.killed) {
            return resolve(Buffer.from(stdout));
          }
          if (err) {
            if (err.code === "ENOENT") return reject(new Error("curl tidak terpasang"));
            if (err.killed) return reject(new Error("curl timeout"));
            const msg = String(stderr || "").trim().split("\n")[0];
            return reject(new Error(msg || `curl gagal (exit ${err.code})`));
          }
          resolve(Buffer.from(stdout));
        },
      );
    } catch (e) {
      reject(e);
    }
  });
}

/** GET mentah: curl -> axios -> fetch. Mengembalikan Buffer pertama yang lolos `accept`. */
async function httpGet(url, { timeoutMs = 60000, maxMb = 30, headers = {}, accept = () => true } = {}) {
  const errors = [];
  const sec = String(Math.max(5, Math.ceil(timeoutMs / 1000)));
  const hArgs = [];
  for (const [k, v] of Object.entries(headers)) hArgs.push("-H", `${k}: ${v}`);

  try {
    const buf = await runCurl(["-sS", "-L", "-m", sec, "-A", UA, ...hArgs, url], timeoutMs + 5000, maxMb);
    if (accept(buf)) return buf;
    errors.push("curl: " + describeBad(buf));
  } catch (e) {
    errors.push("curl: " + e.message);
  }

  try {
    const res = await axios.get(url, {
      timeout: timeoutMs,
      responseType: "arraybuffer",
      headers: { "User-Agent": UA, ...headers },
      maxContentLength: maxMb * 1024 * 1024,
      validateStatus: () => true,
    });
    const buf = Buffer.from(res.data || []);
    if (accept(buf)) return buf;
    errors.push(`axios(${res.status}): ` + describeBad(buf));
  } catch (e) {
    errors.push("axios: " + e.message);
  }

  try {
    if (typeof fetch === "function") {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(url, { headers: { "User-Agent": UA, ...headers }, signal: ctrl.signal });
        const buf = Buffer.from(await res.arrayBuffer());
        if (accept(buf)) return buf;
        errors.push(`fetch(${res.status}): ` + describeBad(buf));
      } finally {
        clearTimeout(t);
      }
    }
  } catch (e) {
    errors.push("fetch: " + (e.name === "AbortError" ? "timeout" : e.message));
  }

  throw new Error(errors.join(" | "));
}

function describeBad(buf) {
  const head = buf ? buf.subarray(0, 300).toString("utf8") : "";
  if (!head) return "respons kosong";
  if (/Just a moment|cf-chl|cloudflare/i.test(head)) return "diblokir Cloudflare";
  if (/error code: 5\d\d/i.test(head)) return "server error 5xx";
  return "respons tidak valid";
}

function tryJson(buf) {
  try {
    const j = JSON.parse(buf.toString("utf8").trim());
    return j && typeof j === "object" ? j : null;
  } catch {
    return null;
  }
}

function apiErrorMessage(data) {
  const r = data?.result;
  return String(
    data?.message || data?.msg || data?.error ||
      (typeof r === "string" ? r : r?.message || r?.error) ||
      "API mengembalikan status gagal",
  );
}

/** Panggil endpoint api-cloud, kembalikan JSON yang status === true. */
async function apiGet(path, params = {}, { timeoutMs = 90000, maxMb = 30 } = {}) {
  const query = Object.entries({ ...params, ...(APIKEY ? { apikey: APIKEY } : {}) })
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`) // spasi -> %20 (sesuai docs)
    .join("&");
  const url = `${API_BASE}${path}${query ? "?" + query : ""}`;
  const buf = await httpGet(url, { timeoutMs, maxMb, accept: (b) => !!tryJson(b) });
  const data = tryJson(buf);
  if (data.status !== true) throw new Error(apiErrorMessage(data));
  return data;
}

function imageMime(buf) {
  if (!buf || buf.length < 100) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e) return "image/png";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return null;
}

async function downloadImage(url, headers = {}) {
  return httpGet(url, { timeoutMs: 90000, maxMb: 50, headers, accept: (b) => !!imageMime(b) });
}
// ===========================================================================================

// ===================== UPLOAD GAMBAR + COBA ULANG PER HOST =====================
// Penyedia API mengunduh sendiri gambar dari link yang dikirim. Sebagian host
// (atau upload dari IP VPS) ditolak -> "Provider mengembalikan status 400".
// Karena itu: upload ke host pertama, panggil API; kalau ditolak, upload ke host
// berikutnya lalu coba lagi. Termai (uploader bawaan SC) dipakai pertama karena
// sudah terbukti diterima api-cloud.
async function uploadTermai(buffer, filename) {
  const mod = await import("../../src/lib/ourin-uploader.js");
  const url = await mod.uploadImage(buffer, filename);
  if (!/^https?:\/\//.test(String(url || ""))) throw new Error("respons kosong");
  return url;
}

async function postForm(url, form, pick) {
  const { data } = await axios.post(url, form, {
    headers: { ...form.getHeaders(), "User-Agent": UA },
    timeout: 60000,
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
  });
  const link = String(pick(data) || "").trim();
  if (!/^https?:\/\//.test(link)) throw new Error(String(typeof data === "string" ? data : JSON.stringify(data)).slice(0, 60));
  return link;
}

async function uploadCatbox(buffer, filename) {
  const form = new FormData();
  form.append("reqtype", "fileupload");
  form.append("fileToUpload", buffer, { filename });
  return postForm("https://catbox.moe/user/api.php", form, (d) => d);
}

async function uploadLitterbox(buffer, filename) {
  const form = new FormData();
  form.append("reqtype", "fileupload");
  form.append("time", "1h");
  form.append("fileToUpload", buffer, { filename });
  return postForm("https://litterbox.catbox.moe/resources/internals/api.php", form, (d) => d);
}

async function uploadUguu(buffer, filename) {
  const form = new FormData();
  form.append("files[]", buffer, { filename });
  return postForm("https://uguu.se/upload", form, (d) => d?.files?.[0]?.url);
}

async function uploadTmpfiles(buffer, filename) {
  const form = new FormData();
  form.append("file", buffer, { filename });
  return postForm("https://tmpfiles.org/api/v1/upload", form, (d) =>
    String(d?.data?.url || "").replace(/^http:/, "https:").replace("tmpfiles.org/", "tmpfiles.org/dl/"),
  );
}

const UPLOADERS = [
  ["termai", uploadTermai],
  ["catbox", uploadCatbox],
  ["litterbox", uploadLitterbox],
  ["uguu", uploadUguu],
  ["tmpfiles", uploadTmpfiles],
];

/** Rapikan gambar: putar sesuai EXIF, ubah ke JPEG (atau PNG kalau transparan), maks 2048px. */
async function prepareImage(buffer) {
  let sharp = null;
  try {
    sharp = (await import("sharp")).default;
  } catch {}
  const mime = imageMime(buffer);
  if (!sharp) {
    if (mime === "image/jpeg") return { buf: buffer, name: "image.jpg" };
    if (mime === "image/png") return { buf: buffer, name: "image.png" };
    throw new Error("format gambar tidak didukung (modul sharp tidak ada)");
  }
  try {
    const img = sharp(buffer, { animated: false }).rotate();
    const meta = await img.metadata();
    img.resize(2048, 2048, { fit: "inside", withoutEnlargement: true });
    if (meta.hasAlpha) return { buf: await img.png().toBuffer(), name: "image.png" };
    return { buf: await img.jpeg({ quality: 92 }).toBuffer(), name: "image.jpg" };
  } catch {
    throw new Error("gambar tidak bisa dibaca (stiker animasi / file rusak?)");
  }
}

/**
 * Upload gambar lalu jalankan `callApi(url)`. Kalau upload gagal atau API menolak
 * link dari host itu, pindah ke host berikutnya. Maks 3 panggilan API.
 */
async function withUploadedImage(buffer, callApi, { maxApiCalls = 3, shouldRetry = () => true } = {}) {
  const { buf, name } = await prepareImage(buffer);
  const log = [];
  let apiCalls = 0;
  for (const [host, upload] of UPLOADERS) {
    if (apiCalls >= maxApiCalls) break;
    let url;
    try {
      url = await upload(buf, name);
    } catch (e) {
      log.push(`${host}: upload gagal (${e?.message || e})`);
      continue;
    }
    apiCalls++;
    try {
      return await callApi(url);
    } catch (e) {
      const msg = e?.message || String(e);
      log.push(`${host}: ${msg}`);
      if (!shouldRetry(msg)) break;
      // Gagal koneksi ke api-cloud sendiri -> host lain tidak akan menolong.
      if (/curl tidak terpasang.*axios|diblokir Cloudflare|ENOTFOUND|ECONNREFUSED/i.test(msg) && !/provider|status 4/i.test(msg)) break;
    }
  }
  throw new Error(log.length ? log.join("\n> ") : "tidak ada host upload yang bisa dipakai");
}
// ==============================================================================

// Nano Banana (edit gambar dengan AI) —
// curl: https://api-cloud.my.id/ai/nanobanana-2?url=<link gambar>&prompt=<perintah>
// Respons sukses (docs): result.image_url (link PNG, berlaku ±1 hari)
//   atau result = "data:image/png;base64,..." — keduanya didukung.
// Respons error: { status: false, error: "..." }
// Cadangan: kalau api-cloud gagal (mis. "You've reached today's free usage limit"),
// otomatis pakai nexrayEditImage dari src/lib/ourin-nexray.js (bawaan SC Ourin).
const pluginConfig = {
  name: "nanobanana",
  alias: ["nanobanana2", "nanoedit", "editfoto"],
  category: "ai",
  description: "Edit gambar dengan AI Nano Banana pakai perintah (prompt)",
  usage: ".nanobanana <perintah> (kirim/reply gambar)",
  example: ".nanobanana Ubah menjadi chibi",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 20,
  energi: 2,
  isEnabled: true,
};

function dataUriToBuffer(str) {
  const mm = String(str || "").match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
  if (!mm) return null;
  const buf = mm[2] ? Buffer.from(mm[3], "base64") : Buffer.from(decodeURIComponent(mm[3]));
  return buf.length ? buf : null;
}

/** Ambil gambar/stiker dari pesan atau reply. */
async function getInputMedia(m) {
  const pick = async (msg) => {
    if (!msg) return null;
    const isImg = msg.isImage || msg.type === "imageMessage";
    const isStk = msg.isSticker || msg.type === "stickerMessage";
    if (!isImg && !isStk) return null;
    const b = await msg.download();
    return Buffer.isBuffer(b) && b.length ? b : null;
  };
  return (await pick(m.quoted)) || (await pick(m));
}

/** Ambil gambar hasil dari berbagai bentuk `result`. */
async function extractResult(result) {
  const candidates = [];
  if (typeof result === "string") candidates.push(result);
  else if (result && typeof result === "object") {
    candidates.push(result.image_url, result.url, result.image, result.result, result.output);
  }
  for (const c of candidates) {
    if (!c || typeof c !== "string") continue;
    const fromData = dataUriToBuffer(c);
    if (fromData && imageMime(fromData)) return { buf: fromData, url: null };
    if (/^https?:\/\//.test(c)) {
      try {
        return { buf: await downloadImage(c), url: c };
      } catch (e) {
        // Gambar ada tapi gagal diunduh -> kirim lewat link oleh WhatsApp.
        return { buf: null, url: c, err: e?.message };
      }
    }
  }
  throw new Error("API tidak mengirim gambar hasil");
}

/** Cadangan: AI edit gambar NexRay bawaan SC (gratis, tanpa apikey). */
async function nexrayFallback(buffer, prompt) {
  let mod;
  try {
    mod = await import("../../src/lib/ourin-nexray.js");
  } catch {
    throw new Error("cadangan NexRay tidak tersedia di SC ini");
  }
  if (typeof mod.nexrayEditImage !== "function") throw new Error("cadangan NexRay tidak tersedia di SC ini");
  const buf = await mod.nexrayEditImage(buffer, prompt);
  if (!Buffer.isBuffer(buf) || !buf.length) throw new Error("NexRay tidak mengirim gambar");
  return buf;
}

/** Rapikan pesan error untuk pengguna. */
function friendlyError(msg) {
  const t = String(msg || "");
  if (/usage limit|free usage|quota|limit reached|kuota/i.test(t)) {
    return "kuota harian gratis penyedia AI sedang habis";
  }
  return t.replace(/^(termai|catbox|litterbox|uguu|tmpfiles): /, "");
}

async function handler(m, { sock }) {
  const p = m.prefix || ".";
  const cmd = String(m.command || "nanobanana").toLowerCase();
  let text = String(m.text || "").trim();

  // Opsional: ".nanobanana https://link.jpg | perintah"
  let imageUrl = null;
  const link = text.match(/^(https?:\/\/\S+)\s*\|?\s*/i);
  if (link) {
    imageUrl = link[1];
    text = text.slice(link[0].length).trim();
  }
  const prompt = text;

  const usage =
    `🍌 *NANO BANANA — Edit Gambar AI*\n\n` +
    `Kirim/reply gambar lalu ketik:\n*${p}${cmd} <perintah>*\n\n` +
    `Contoh:\n` +
    `• ${p}${cmd} Ubah menjadi chibi\n` +
    `• ${p}${cmd} jadikan gaya anime\n` +
    `• ${p}${cmd} ganti background jadi pantai\n\n` +
    `Pakai link: *${p}${cmd} https://.../foto.jpg | perintah*`;

  let media = null;
  if (!imageUrl) {
    try {
      media = await getInputMedia(m);
    } catch (e) {
      console.error("[NANOBANANA] unduh pesan:", e?.message || e);
    }
  }
  if (!imageUrl && !media) return m.reply(usage);
  if (!prompt) return m.reply(`⚠️ *Perintahnya belum ada!*\n\n${usage}`);
  if (prompt.length > 1000) return m.reply("⚠️ Perintah terlalu panjang (maks 1000 karakter).");

  await m.react("🕕");
  const caption = (label) => `🍌 *ɴᴀɴᴏ ʙᴀɴᴀɴᴀ*\n\n📝 *Perintah:* ${prompt}${label ? `\n⚙️ ${label}` : ""}`;

  // 1) api-cloud nanobanana-2 (sesuai docs)
  let apiErr = "";
  try {
    // Pembuatan gambar AI bisa lama -> timeout 3 menit.
    const callApi = (url) =>
      apiGet("/ai/nanobanana-2", { url, prompt }, { timeoutMs: 180000, maxMb: 80 });
    const data = imageUrl
      ? await callApi(imageUrl)
      : await withUploadedImage(media, callApi, {
          maxApiCalls: 2,
          // Ulang ke host lain hanya kalau link gambarnya yang ditolak/tidak bisa diunduh.
          shouldRetry: (msg) =>
            !/usage limit|quota|kuota/i.test(msg) &&
            /\b4\d\d\b|url|unduh|download|fetch|akses|tidak valid|invalid/i.test(msg),
        });

    const out = await extractResult(data.result);
    if (out.buf) {
      await sock.sendMessage(m.chat, { image: out.buf, caption: caption("") }, { quoted: m });
    } else {
      try {
        await sock.sendMessage(m.chat, { image: { url: out.url }, caption: caption("") }, { quoted: m });
      } catch {
        await sock.sendMessage(m.chat, { text: `${caption("")}\n\n🔗 ${out.url}` }, { quoted: m });
      }
    }
    await m.react("✅");
    return;
  } catch (err) {
    apiErr = friendlyError(err?.message || err);
    console.error("[NANOBANANA] api-cloud:", err?.message || err);
  }

  // 2) Cadangan NexRay (butuh buffer gambar)
  try {
    let buffer = media;
    if (!buffer && imageUrl) buffer = await downloadImage(imageUrl);
    const img = await nexrayFallback(buffer, prompt);
    await sock.sendMessage(m.chat, { image: img, caption: caption("server cadangan") }, { quoted: m });
    await m.react("✅");
  } catch (err) {
    console.error("[NANOBANANA] cadangan:", err?.message || err);
    await m.react("❌");
    return m.reply(
      `❌ Gagal mengedit gambar.\n` +
        `> Server utama: ${apiErr}\n` +
        `> Server cadangan: ${friendlyError(err?.message || err)}` +
        (/kuota/i.test(apiErr) ? `\n\n⏳ Kuota penyedia AI direset tiap hari, coba lagi nanti.` : ""),
    );
  }
}

export { pluginConfig as config, handler };