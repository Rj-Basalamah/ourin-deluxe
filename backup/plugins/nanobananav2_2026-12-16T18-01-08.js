import axios from "axios";
import FormData from "form-data";
import te from "../../src/lib/ourin-error.js";
import { execFile } from "child_process";

const pluginConfig = {
  name: "nanobananav2",
  alias: ["nanov2", "editimgv2", "imgeditv2"],
  category: "ai",
  description: "Edit gambar dengan AI menggunakan prompt (API only)",
  usage: ".nanobananav2 <prompt> (reply gambar)",
  example: ".nanobananav2 ubah jadi gaya anime",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 30,
  energi: 2,
  isEnabled: true,
};

// ============================================================================
// API ONLY: https://api-cloud.my.id/ai/nanobanana-2?url=<link gambar>&prompt=<perintah>
// Sukses : result.image_url  ATAU  result = "data:image/png;base64,..."
// Error  : { status: false, error: "..." }
// Tidak memakai plugin / scraper lain dari SC.
// ============================================================================
const API_URL = "https://api-cloud.my.id/ai/nanobanana-2";
const APIKEY = "cloud_72c4be65d96071917914ee4ce1bb045b";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// ---------- HTTP: curl -> axios (domain api-cloud kadang memblokir TLS Node) ----------
function runCurl(args, timeoutMs, maxMb) {
  return new Promise((resolve, reject) => {
    try {
      execFile(
        "curl",
        args,
        { timeout: timeoutMs, maxBuffer: maxMb * 1024 * 1024, encoding: "buffer" },
        (err, stdout, stderr) => {
          if (err && stdout && stdout.length && err.code !== "ENOENT" && !err.killed) {
            return resolve(Buffer.from(stdout));
          }
          if (err) {
            if (err.code === "ENOENT") return reject(new Error("curl tidak terpasang"));
            if (err.killed) return reject(new Error("timeout"));
            return reject(new Error(String(stderr || "").trim().split("\n")[0] || `curl exit ${err.code}`));
          }
          resolve(Buffer.from(stdout));
        },
      );
    } catch (e) {
      reject(e);
    }
  });
}

async function httpGet(url, { timeoutMs = 60000, maxMb = 30, accept = () => true } = {}) {
  const errors = [];
  try {
    const buf = await runCurl(
      ["-sS", "-L", "-m", String(Math.ceil(timeoutMs / 1000)), "-A", UA, url],
      timeoutMs + 5000,
      maxMb,
    );
    if (accept(buf)) return buf;
    errors.push("curl: respons tidak valid");
  } catch (e) {
    errors.push("curl: " + e.message);
  }
  try {
    const res = await axios.get(url, {
      timeout: timeoutMs,
      responseType: "arraybuffer",
      headers: { "User-Agent": UA },
      maxContentLength: maxMb * 1024 * 1024,
      validateStatus: () => true,
    });
    const buf = Buffer.from(res.data || []);
    if (accept(buf)) return buf;
    const head = buf.subarray(0, 200).toString("utf8");
    errors.push(`axios(${res.status}): ` + (/Just a moment|cloudflare/i.test(head) ? "diblokir Cloudflare" : "respons tidak valid"));
  } catch (e) {
    errors.push("axios: " + e.message);
  }
  throw new Error(errors.join(" | "));
}

function tryJson(buf) {
  try {
    const j = JSON.parse(buf.toString("utf8").trim());
    return j && typeof j === "object" ? j : null;
  } catch {
    return null;
  }
}

function imageMime(buf) {
  if (!buf || buf.length < 100) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e) return "image/png";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return null;
}

function dataUriToBuffer(str) {
  const mm = String(str || "").match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
  if (!mm) return null;
  const buf = mm[2] ? Buffer.from(mm[3], "base64") : Buffer.from(decodeURIComponent(mm[3]));
  return buf.length ? buf : null;
}

// ---------- Panggil API nanobanana-2 ----------
async function callNanoBanana(imageUrl, prompt) {
  const url =
    `${API_URL}?url=${encodeURIComponent(imageUrl)}` +
    `&prompt=${encodeURIComponent(prompt)}` +
    (APIKEY ? `&apikey=${encodeURIComponent(APIKEY)}` : "");
  // Pembuatan gambar AI bisa lama -> timeout 3 menit.
  const buf = await httpGet(url, { timeoutMs: 180000, maxMb: 80, accept: (b) => !!tryJson(b) });
  const data = tryJson(buf);
  if (data.status !== true) {
    const r = data.result;
    throw new Error(
      String(data.error || data.message || (typeof r === "string" ? r : r?.error) || "API mengembalikan status gagal"),
    );
  }
  return data;
}

/** Ambil gambar hasil dari result.image_url atau result data URI. */
async function getResultImage(result) {
  const list =
    typeof result === "string"
      ? [result]
      : [result?.image_url, result?.url, result?.image, result?.result];
  for (const c of list) {
    if (!c || typeof c !== "string") continue;
    const fromData = dataUriToBuffer(c);
    if (fromData && imageMime(fromData)) return { buf: fromData, url: null };
    if (/^https?:\/\//.test(c)) {
      try {
        const buf = await httpGet(c, { timeoutMs: 90000, maxMb: 50, accept: (b) => !!imageMime(b) });
        return { buf, url: c };
      } catch {
        return { buf: null, url: c };
      }
    }
  }
  throw new Error("API tidak mengirim gambar hasil");
}

// ---------- Upload gambar ke host publik (agar bisa dibaca API) ----------
async function postForm(url, form, pick) {
  const { data } = await axios.post(url, form, {
    headers: { ...form.getHeaders(), "User-Agent": UA },
    timeout: 60000,
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
  });
  const link = String(pick(data) || "").trim();
  if (!/^https?:\/\//.test(link)) throw new Error("respons upload tidak valid");
  return link;
}

const UPLOADERS = [
  [
    "termai",
    (buf, name) => {
      const form = new FormData();
      form.append("file", buf, { filename: name });
      return postForm("https://c.termai.cc/api/upload?key=AIzaBj7z2z3xBjsk", form, (d) => d?.status && d?.path);
    },
  ],
  [
    "catbox",
    (buf, name) => {
      const form = new FormData();
      form.append("reqtype", "fileupload");
      form.append("fileToUpload", buf, { filename: name });
      return postForm("https://catbox.moe/user/api.php", form, (d) => d);
    },
  ],
  [
    "litterbox",
    (buf, name) => {
      const form = new FormData();
      form.append("reqtype", "fileupload");
      form.append("time", "1h");
      form.append("fileToUpload", buf, { filename: name });
      return postForm("https://litterbox.catbox.moe/resources/internals/api.php", form, (d) => d);
    },
  ],
  [
    "uguu",
    (buf, name) => {
      const form = new FormData();
      form.append("files[]", buf, { filename: name });
      return postForm("https://uguu.se/upload", form, (d) => d?.files?.[0]?.url);
    },
  ],
];

/** Kalau link dari satu host ditolak (status 4xx / url), upload ulang ke host berikutnya. */
function isLinkProblem(msg) {
  return !/usage limit|quota|kuota/i.test(msg) && /\b4\d\d\b|url|unduh|download|fetch|akses|invalid|tidak valid/i.test(msg);
}

async function processWithUpload(buffer, filename, prompt) {
  const log = [];
  let apiCalls = 0;
  for (const [host, upload] of UPLOADERS) {
    if (apiCalls >= 2) break;
    let link;
    try {
      link = await upload(buffer, filename);
    } catch (e) {
      log.push(`${host}: upload gagal (${e?.message || e})`);
      continue;
    }
    apiCalls++;
    try {
      return await callNanoBanana(link, prompt);
    } catch (e) {
      const msg = e?.message || String(e);
      log.push(msg);
      if (!isLinkProblem(msg)) break;
    }
  }
  throw new Error(log.join("\n> ") || "upload gambar gagal");
}

// ---------- Ambil gambar dari pesan / reply ----------
async function getInputImage(m) {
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

/** Foto diputar sesuai orientasi & dijadikan JPEG/PNG standar (stiker -> PNG). */
async function prepareImage(buffer) {
  let sharp = null;
  try {
    sharp = (await import("sharp")).default;
  } catch {}
  const mime = imageMime(buffer);
  if (!sharp) {
    if (mime === "image/png") return { buf: buffer, name: "image.png" };
    return { buf: buffer, name: "image.jpg" };
  }
  try {
    const img = sharp(buffer, { animated: false }).rotate();
    const meta = await img.metadata();
    img.resize(2048, 2048, { fit: "inside", withoutEnlargement: true });
    if (meta.hasAlpha) return { buf: await img.png().toBuffer(), name: "image.png" };
    return { buf: await img.jpeg({ quality: 92 }).toBuffer(), name: "image.jpg" };
  } catch {
    throw new Error("gambar tidak bisa dibaca (stiker animasi / file rusak)");
  }
}

function friendly(msg) {
  const t = String(msg || "");
  if (/usage limit|free usage|quota|kuota/i.test(t)) {
    return "Kuota harian gratis penyedia AI Nano Banana sedang habis.\n\n⏳ Kuota direset tiap hari, coba lagi nanti.";
  }
  return t;
}

async function handler(m, { sock }) {
  const p = m.prefix || ".";
  const cmd = String(m.command || "nanobananav2").toLowerCase();
  let text = String(m.text || "").trim();

  // Opsional pakai link: ".nanobananav2 https://link.jpg | prompt"
  let imageUrl = null;
  const link = text.match(/^(https?:\/\/\S+)\s*\|?\s*/i);
  if (link) {
    imageUrl = link[1];
    text = text.slice(link[0].length).trim();
  }
  const prompt = text;

  const usage =
    `🍌 *NANO BANANA V2*\n\n` +
    `Reply/kirim gambar lalu ketik:\n*${p}${cmd} <prompt>*\n\n` +
    `Contoh:\n` +
    `• ${p}${cmd} ubah jadi gaya anime\n` +
    `• ${p}${cmd} ubah menjadi chibi\n` +
    `• ${p}${cmd} ganti background jadi pantai\n\n` +
    `Pakai link: *${p}${cmd} https://.../foto.jpg | prompt*`;

  let media = null;
  if (!imageUrl) {
    try {
      media = await getInputImage(m);
    } catch (e) {
      console.error("[NANOBANANAV2] unduh pesan:", e?.message || e);
    }
    if (!media) return m.reply(usage);
  }
  if (!prompt) return m.reply(`⚠️ *Prompt-nya belum ada!*\n\n${usage}`);
  if (prompt.length > 1000) return m.reply("⚠️ Prompt terlalu panjang (maks 1000 karakter).");

  await m.react("🕕");
  try {
    let data;
    if (imageUrl) {
      data = await callNanoBanana(imageUrl, prompt);
    } else {
      const { buf, name } = await prepareImage(media);
      data = await processWithUpload(buf, name, prompt);
    }

    const out = await getResultImage(data.result);
    const caption = `🍌 *ɴᴀɴᴏ ʙᴀɴᴀɴᴀ ᴠ2*\n\n📝 *Prompt:* ${data.result?.prompt || prompt}`;

    if (out.buf) {
      await sock.sendMessage(m.chat, { image: out.buf, caption }, { quoted: m });
    } else {
      try {
        await sock.sendMessage(m.chat, { image: { url: out.url }, caption }, { quoted: m });
      } catch {
        await sock.sendMessage(m.chat, { text: `${caption}\n\n🔗 ${out.url}` }, { quoted: m });
      }
    }
    await m.react("✅");
  } catch (err) {
    console.error("[NANOBANANAV2]", err?.message || err);
    await m.react("☢");
    const msg = err?.message;
    if (!msg) return m.reply(te(m.prefix, m.command, m.pushName));
    return m.reply(`❌ *Gagal mengedit gambar*\n> ${friendly(msg)}`);
  }
}

export { pluginConfig as config, handler };