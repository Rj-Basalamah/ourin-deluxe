import { execFile } from "child_process";
import axios from "axios";
import FormData from "form-data";

// ===================== HELPER API-CLOUD (mandiri, tanpa file tambahan) =====================
const API_BASE = "https://api-cloud.my.id";
const APIKEY = null; // apikey tidak wajib (paket free: 2000 request/hari). Isi string kalau punya.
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
  const url = new URL(API_BASE + path);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  if (APIKEY) url.searchParams.set("apikey", APIKEY);
  const buf = await httpGet(url.toString(), { timeoutMs, maxMb, accept: (b) => !!tryJson(b) });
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
async function withUploadedImage(buffer, callApi, { maxApiCalls = 3 } = {}) {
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
      // Gagal koneksi ke api-cloud sendiri -> host lain tidak akan menolong.
      if (/curl tidak terpasang.*axios|diblokir Cloudflare|ENOTFOUND|ECONNREFUSED/i.test(msg) && !/provider|status 4/i.test(msg)) break;
    }
  }
  throw new Error(log.length ? log.join("\n> ") : "tidak ada host upload yang bisa dipakai");
}
// ==============================================================================

// HD / Remini — curl: https://api-cloud.my.id/tools/remini?url=<link gambar>
// Diuji 17 Des 2026 tanpa apikey: status true, hasil di result.enhanced_image (resolusi x2).
// Plugin .hd / .remini (hd.js) dan .hd2 (hd2.js) isinya sama, hanya beda command.
const pluginConfig = {
  name: "hd2",
  alias: ["aienhancer"],
  category: "tools",
  description: "Jernihkan & perbesar gambar (HD/Remini)",
  usage: ".hd2 (kirim/reply gambar)",
  example: ".hd2",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 15,
  energi: 1,
  isEnabled: true,
};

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

async function handler(m, { sock }) {
  const p = m.prefix || ".";
  const cmd = String(m.command || "hd2").toLowerCase();

  let buffer = null;
  try {
    buffer = await getInputMedia(m);
  } catch (e) {
    console.error("[HD] download pesan:", e?.message || e);
  }
  if (!buffer) {
    return m.reply(
      `🪁 *HD IMAGE*\n\n> Kirim gambar dengan caption *${p}${cmd}*\n> atau reply gambar/stiker lalu ketik *${p}${cmd}*`,
    );
  }

  await m.react("🕕");
  try {
    const data = await withUploadedImage(buffer, (url) =>
      apiGet("/tools/remini", { url }, { timeoutMs: 120000 }),
    );
    const r = data.result && typeof data.result === "object" ? data.result : {};
    const resultUrl = r.enhanced_image || r.url || (typeof data.result === "string" ? data.result : "");
    if (!resultUrl) throw new Error("API tidak mengirim link gambar hasil");

    let caption = `✅ *ʙᴇʀʜᴀsɪʟ ᴅɪᴊᴇʀɴɪʜᴋᴀɴ*\n`;
    if (r.original_resolution && r.output_resolution) caption += `\n📐 ${r.original_resolution} ➜ ${r.output_resolution}`;
    if (r.original_size && r.output_size) caption += `\n💾 ${r.original_size} ➜ ${r.output_size}`;
    if (r.processing_time) caption += `\n⏱️ ${r.processing_time}`;

    let out = null;
    try {
      out = await downloadImage(resultUrl);
    } catch (e) {
      console.error("[HD] unduh hasil:", e?.message || e);
    }

    if (out) {
      await sock.sendMessage(m.chat, { image: out, caption }, { quoted: m });
    } else {
      try {
        await sock.sendMessage(m.chat, { image: { url: resultUrl }, caption }, { quoted: m });
      } catch {
        await sock.sendMessage(m.chat, { text: `${caption}\n\n🔗 ${resultUrl}` }, { quoted: m });
      }
    }
    await m.react("✅");
  } catch (err) {
    console.error("[HD]", err?.message || err);
    await m.react("❌");
    return m.reply(`❌ Gagal menjernihkan gambar.\n> ${err?.message || "error tidak diketahui"}`);
  }
}

export { pluginConfig as config, handler };