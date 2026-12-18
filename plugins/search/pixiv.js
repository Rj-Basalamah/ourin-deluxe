import { execFile } from "child_process";
import axios from "axios";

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

// Pixiv Search — curl: https://api-cloud.my.id/search/pixiv?action=search&query=<kata>&page=<n>
// Diuji 17 Des 2026 tanpa apikey: status true, hasil di `results` (60/halaman),
// kata kunci tanpa hasil -> status true + results [].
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
  energi: 1,
  isEnabled: true,
};

function toMasterUrl(thumb) {
  return String(thumb || "")
    .replace(/\/c\/[^/]+\/img-master\//, "/img-master/")
    .replace(/_square1200\./, "_master1200.");
}

async function handler(m, { sock }) {
  const p = m.prefix || ".";
  const raw = String(m.text || "").trim();
  let query = raw;
  let page = 1;
  const pipe = raw.match(/^(.*?)\s*\|\s*(\d+)\s*$/);
  if (pipe) {
    query = pipe[1].trim();
    page = Math.min(100, Math.max(1, parseInt(pipe[2], 10) || 1));
  }

  if (!query) {
    return m.reply(
      `🎨 *ᴘɪxɪᴠ sᴇᴀʀᴄʜ*\n\nMasukkan kata kunci!\n\n> Contoh: ${p}pixiv miku\n> Halaman lain: ${p}pixiv miku | 2`,
    );
  }

  await m.react("🔍");
  try {
    const data = await apiGet("/search/pixiv", { action: "search", query, page }, { timeoutMs: 60000 });
    const all = Array.isArray(data.results) ? data.results : [];
    const safe = all.filter((a) => a && a.r18 !== true); // 18+ disembunyikan
    const hidden = all.length - safe.length;

    if (!safe.length) {
      await m.react("❌");
      return m.reply(
        all.length
          ? `❌ Semua hasil *${query}* di halaman ${page} adalah konten 18+, tidak ditampilkan.`
          : `❌ Tidak ditemukan hasil untuk: *${query}*${page > 1 ? ` (halaman ${page})` : ""}`,
      );
    }

    const list = safe.slice(0, 10);
    const total = Number(data.total) || all.length;
    let caption = `🎨 *ᴘɪxɪᴠ sᴇᴀʀᴄʜ*\n\n`;
    caption += `📝 *Kata kunci:* ${query}\n`;
    caption += `📄 *Halaman:* ${data.page || page}\n`;
    caption += `📊 *Total di Pixiv:* ${total.toLocaleString("id-ID")}\n\n`;
    list.forEach((art, i) => {
      const tags = Array.isArray(art.tags) ? art.tags.slice(0, 3).join(", ") : "";
      caption += `*${i + 1}. ${art.title || "Tanpa judul"}*${art.ai ? " 🤖" : ""}\n`;
      caption += `   👤 ${art.author?.name || "-"}\n`;
      if (art.width && art.height) caption += `   📐 ${art.width}x${art.height} • 📄 ${art.pages || 1} hal\n`;
      if (tags) caption += `   🏷️ ${tags}\n`;
      caption += `   🔗 ${art.link || `https://www.pixiv.net/artworks/${art.id}`}\n\n`;
    });
    if (hidden > 0) caption += `> 🔞 ${hidden} hasil 18+ disembunyikan\n`;
    caption += `> Halaman berikutnya: ${p}pixiv ${query} | ${page + 1}`;

    let image = null;
    const ref = { Referer: "https://www.pixiv.net/" };
    for (const u of [toMasterUrl(list[0].thumbnail), list[0].thumbnail]) {
      if (image || !u) continue;
      try {
        image = await downloadImage(u, ref);
      } catch {}
    }

    if (image) await sock.sendMessage(m.chat, { image, caption }, { quoted: m });
    else await sock.sendMessage(m.chat, { text: caption }, { quoted: m });
    await m.react("✅");
  } catch (err) {
    console.error("[PIXIV]", err?.message || err);
    await m.react("❌");
    return m.reply(`❌ Gagal mengambil data Pixiv.\n> ${err?.message || "error tidak diketahui"}`);
  }
}

export { pluginConfig as config, handler };