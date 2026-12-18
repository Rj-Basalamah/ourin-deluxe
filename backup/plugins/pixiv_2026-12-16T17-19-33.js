import { execFile } from "child_process";
import axios from "axios";
import config from "../../config.js";

// Pixiv Search — API: https://api-cloud.my.id/search/pixiv
// Diuji 16 Des 2026: status true, daftar hasil di key `results` (60 item/halaman),
// query tanpa hasil -> status true + results [] (tanpa pesan error).

const pluginConfig = {
  name: "pixiv",
  alias: ["pixivsearch", "caripixiv"],
  category: "search",
  description: "Cari artwork di Pixiv",
  usage: ".pixiv <kata kunci> | <halaman>",
  example: ".pixiv miku | 2",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 5,
  energi: 2,
  isEnabled: true,
};

const API_URL = "https://api-cloud.my.id/search/pixiv";
const API_KEY =
  config.APIkey?.cloud ||
  process.env.CLOUD_API_KEY ||
  "cloud_72c4be65d96071917914ee4ce1bb045b";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const MAX_LIST = 10;

/** Jalankan curl (domain api-cloud memblokir TLS Node via Cloudflare). */
function curl(args, timeoutMs, maxMb = 10) {
  return new Promise((resolve, reject) => {
    execFile(
      "curl",
      args,
      { timeout: timeoutMs, maxBuffer: maxMb * 1024 * 1024, encoding: "buffer" },
      (err, stdout) => {
        if (err) {
          if (err.killed) return reject(new Error("timeout"));
          const msg = String(err.stderr || "").trim().split("\n")[0];
          return reject(new Error(msg || `curl gagal (exit ${err.code})`));
        }
        resolve(stdout);
      },
    );
  });
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    if (/Just a moment|<!DOCTYPE/i.test(text)) throw new Error("diblokir Cloudflare");
    throw new Error("respons API bukan JSON");
  }
}

/** Ambil JSON: curl dulu, kalau curl tidak ada/gagal pakai axios. */
async function getJson(url) {
  let firstErr;
  try {
    const buf = await curl(["-sS", "-L", "-m", "30", "-A", UA, url], 35000);
    return parseJson(buf.toString("utf8").trim());
  } catch (e) {
    firstErr = e;
  }
  try {
    const { data } = await axios.get(url, {
      timeout: 30000,
      headers: { "User-Agent": UA },
      responseType: "text",
      transformResponse: (r) => r,
    });
    return parseJson(String(data).trim());
  } catch (e) {
    throw new Error(`${firstErr?.message || ""} | ${e.message}`.replace(/^ \| /, ""));
  }
}

function isImage(buf) {
  if (!buf || buf.length < 500) return false;
  const jpg = buf[0] === 0xff && buf[1] === 0xd8;
  const png = buf[0] === 0x89 && buf[1] === 0x50;
  const webp = buf.subarray(8, 12).toString() === "WEBP";
  return jpg || png || webp;
}

/** Gambar pximg wajib pakai Referer pixiv. */
async function getPixivImage(url) {
  const headers = ["-H", "Referer: https://www.pixiv.net/"];
  try {
    const buf = await curl(["-sS", "-L", "-m", "30", "-A", UA, ...headers, url], 35000, 20);
    if (isImage(buf)) return buf;
  } catch {}
  try {
    const { data } = await axios.get(url, {
      timeout: 30000,
      responseType: "arraybuffer",
      headers: { "User-Agent": UA, Referer: "https://www.pixiv.net/" },
    });
    const buf = Buffer.from(data);
    if (isImage(buf)) return buf;
  } catch {}
  return null;
}

/** thumbnail square250 -> versi master1200 (lebih besar). */
function toMasterUrl(thumb) {
  return String(thumb || "")
    .replace(/\/c\/[^/]+\/img-master\//, "/img-master/")
    .replace(/_square1200\./, "_master1200.");
}

function parseInput(m) {
  const raw = String(m.text ?? m.args?.join(" ") ?? "").trim();
  let query = raw;
  let page = 1;
  const pipe = raw.match(/^(.*?)\s*\|\s*(\d+)\s*$/);
  if (pipe) {
    query = pipe[1].trim();
    page = parseInt(pipe[2], 10);
  }
  if (!Number.isFinite(page) || page < 1) page = 1;
  if (page > 100) page = 100;
  return { query, page };
}

async function handler(m, { sock }) {
  const { query, page } = parseInput(m);
  const p = m.prefix || ".";

  if (!query) {
    return m.reply(
      `🎨 *ᴘɪxɪᴠ sᴇᴀʀᴄʜ*\n\nMasukkan kata kunci!\n\n> Contoh: ${p}pixiv miku\n> Halaman lain: ${p}pixiv miku | 2`,
    );
  }

  await m.react("🔍");

  try {
    const url =
      `${API_URL}?action=search&query=${encodeURIComponent(query)}` +
      `&page=${page}&apikey=${encodeURIComponent(API_KEY)}`;
    const data = await getJson(url);

    if (!data || data.status !== true) {
      await m.react("❌");
      const msg = data?.message || data?.msg || data?.error || "API mengembalikan status gagal";
      return m.reply(`❌ API pixiv error: ${msg}`);
    }

    const all = Array.isArray(data.results) ? data.results : [];
    // Konten R18 tidak ditampilkan (bot dipakai di grup).
    const safe = all.filter((a) => a && a.r18 !== true);
    const hidden = all.length - safe.length;

    if (safe.length === 0) {
      await m.react("❌");
      return m.reply(
        all.length
          ? `❌ Semua hasil untuk *${query}* di halaman ${page} adalah konten 18+, tidak ditampilkan.`
          : `❌ Tidak ditemukan hasil untuk: *${query}*${page > 1 ? ` (halaman ${page})` : ""}`,
      );
    }

    const list = safe.slice(0, MAX_LIST);
    const total = Number(data.total) || all.length;

    let caption = `🎨 *ᴘɪxɪᴠ sᴇᴀʀᴄʜ*\n\n`;
    caption += `📝 *Kata kunci:* ${query}\n`;
    caption += `📄 *Halaman:* ${data.page || page}\n`;
    caption += `📊 *Total di Pixiv:* ${total.toLocaleString("id-ID")}\n\n`;

    list.forEach((art, i) => {
      const ai = art.ai ? " 🤖" : "";
      const tags = Array.isArray(art.tags) ? art.tags.slice(0, 3).join(", ") : "";
      caption += `*${i + 1}. ${art.title || "Tanpa judul"}*${ai}\n`;
      caption += `   👤 ${art.author?.name || "-"}\n`;
      if (art.width && art.height) {
        caption += `   📐 ${art.width}x${art.height} • 📄 ${art.pages || 1} hal\n`;
      }
      if (tags) caption += `   🏷️ ${tags}\n`;
      caption += `   🔗 ${art.link || `https://www.pixiv.net/artworks/${art.id}`}\n\n`;
    });

    if (hidden > 0) caption += `> 🔞 ${hidden} hasil 18+ disembunyikan\n`;
    caption += `> Halaman berikutnya: ${p}pixiv ${query} | ${page + 1}`;

    const first = list[0];
    const image =
      (await getPixivImage(toMasterUrl(first.thumbnail))) ||
      (await getPixivImage(first.thumbnail));

    if (image) {
      await sock.sendMessage(m.chat, { image, caption }, { quoted: m });
    } else {
      await sock.sendMessage(m.chat, { text: caption }, { quoted: m });
    }
    await m.react("✅");
  } catch (error) {
    await m.react("☢");
    console.error("[PIXIV]", error?.message || error);
    return m.reply(`❌ Gagal mengambil data Pixiv.\n> ${error?.message || "error tidak diketahui"}`);
  }
}

export { pluginConfig as config, handler };