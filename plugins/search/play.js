/**
 * Nama Plugin: Play
 * Pembuat Code: Zann
 * Saluran: https://whatsapp.com/channel/0029Vb7g5Qt90x2yn7bOlM2U
 *
 * Revisi 21 Nov 2026: SIMPELKAN — modal API xrina aja.
 *   GET https://apiii-xrina.my.id/download/play?q=<query>
 *     → API-nya SEARCH YouTube SENDIRI (bawaan, terima kata kunci
 *       ATAU link) + sekalian kasih metadata lengkap: title, url,
 *       author.nickname, views, duration, uploaded, thumbnail, dan
 *       music (= link audio format=mp3).
 *   GET <music> → balik FILE MP3 LANGSUNG (audio/mpeg, magic byte ID3).
 *   - yts/yt-search DIBUANG: di SS 21 Nov justru yts-nya yang gagal
 *     ("/play lagu duka" → "Video tidak ditemukan") padahal API-nya
 *     ketemu "Last Child - Duka" dalam 3 detik. Search dobel (yts +
 *     API) cuma nambah titik gagal + views/durasi bisa beda.
 *   - ytdl + fallback DIBUANG (permintaan: modal API aja, gak perlu
 *     fallback dll). Kalau API gagal → pesan error yang jelas.
 *   Kartu NOW PLAYING tetap ada — datanya sekarang dari API.
 * PENTING: Cloudflare domain api-xrina BLOK TLS Node (axios/fetch →
 * 403 "Just a moment...", kasus sama kayak chatgpt/pakustad) →
 * request lewat curl execFile. API kadang 502 upstream dempet
 * sebentar → tiap tahap dikasih 2 kesempatan (bukan fallback,
 * API yang sama dicoba ulang 5 detik kemudian).
 */

import { execFile } from "child_process";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const API_PLAY =
  process.env.TT_API_PLAY || "https://apiii-xrina.my.id/download/play";

const pluginConfig = {
  name: "play",
  alias: ["playaudio"],
  category: "search",
  description: "Putar musik dari YouTube (API xrina — search bawaan, tanpa yts/ytdl)",
  usage: ".play <query>",
  example: ".play komang",
  cooldown: 15,
  energi: 1,
  isEnabled: true,
};

function formatViews(n) {
  if (!n) return "0";
  if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return n.toString();
}

/* curl helper teks (JSON) & buffer (audio biner) */
function curlText(args, timeoutMs) {
  return new Promise((resolve, reject) => {
    execFile(
      "curl",
      args,
      { timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024, encoding: "utf8" },
      (err, stdout) => {
        if (err) {
          if (err.killed) return reject(new Error("curl timeout"));
          return reject(new Error(String(err.message || "").split("\n")[0]));
        }
        resolve(stdout);
      },
    );
  });
}

function curlBuffer(args, timeoutMs) {
  return new Promise((resolve, reject) => {
    execFile(
      "curl",
      args,
      { timeout: timeoutMs, maxBuffer: 60 * 1024 * 1024, encoding: "buffer" },
      (err, stdout) => {
        if (err) {
          if (err.killed) return reject(new Error("curl timeout"));
          return reject(new Error(String(err.message || "").split("\n")[0]));
        }
        resolve(stdout);
      },
    );
  });
}

/* 1. Cari lagu — API-nya yang search YouTube (2 kesempatan) */
async function cariLagu(query) {
  let errTerakhir = null;
  for (let coba = 0; coba < 2; coba++) {
    try {
      const raw = await curlText(
        [
          "-sS", "-L", "-m", "60", "-A", UA, "-o", "-",
          "-w", "\n__HTTP__%{http_code}",
          API_PLAY + "?q=" + encodeURIComponent(query),
        ],
        70000,
      );
      const mSt = raw.match(/__HTTP__(\d+)\s*$/);
      const status = mSt ? parseInt(mSt[1], 10) : 0;
      const body = raw.replace(/__HTTP__\d+\s*$/, "").trim();
      if (status >= 500 || /error code: 5\d\d/i.test(body)) {
        throw new Error("API xrina error upstream (502/503) — coba lagi beberapa saat");
      }
      let d;
      try {
        d = JSON.parse(body);
      } catch {
        if (body.includes("Just a moment") || /<!DOCTYPE/i.test(body)) {
          throw new Error("API-nya lagi dilindungi Cloudflare (challenge) — coba beberapa saat lagi");
        }
        if (status === 429) throw new Error("API-nya lagi kena rate limit (HTTP 429) — tunggu sebentar lalu coba lagi");
        if (status >= 400) throw new Error("API nolak request (HTTP " + status + ") — coba lagi nanti");
        throw new Error("Respons API gak bisa dibaca (bukan JSON)");
      }
      if (!d || d.status !== true || !d.data || !d.data.title || !d.data.url) {
        throw new Error((d && d.message) || "Lagu gak ketemu, coba kata kunci lain kak");
      }
      return d.data;
    } catch (err) {
      errTerakhir = err;
    }
    if (coba === 0) await new Promise((r) => setTimeout(r, 5000));
  }
  throw errTerakhir || new Error("API xrina gagal — coba lagi nanti");
}

/* 2. Ambil audio dari link music-nya (2 kesempatan, 502 kadang dempet) */
async function ambilAudio(musicUrl) {
  let errTerakhir = null;
  for (let coba = 0; coba < 2; coba++) {
    try {
      const buffer = await curlBuffer(
        ["-sS", "-L", "-m", "120", "-A", UA, "-o", "-", musicUrl],
        130000,
      );
      // 0x7b = "{" → balikan JSON (error), bukan audio
      if (buffer && buffer.length > 1000 && buffer[0] !== 0x7b) return buffer;
      const head = buffer ? buffer.subarray(0, 300).toString("utf8") : "";
      errTerakhir = new Error(
        /error code: 5\d\d/i.test(head)
          ? "API xrina error upstream (502/503) — coba lagi beberapa saat"
          : "Audio dari API kosong — coba lagi nanti",
      );
    } catch (err) {
      errTerakhir = err;
    }
    if (coba === 0) await new Promise((r) => setTimeout(r, 5000));
  }
  throw errTerakhir || new Error("Gagal mengambil audio dari API xrina");
}

async function handler(m, { sock, text }) {
  const query = m.text?.trim();
  if (!query)
    return m.reply(`🎵 *ᴘʟᴀʏ*\n\n> Contoh:\n\`${m.prefix}play komang\``);

  m.react("🕐");

  try {
    const lagu = await cariLagu(query);

    let info = `🎵 *NOW PLAYING*\n\n`;
    info += `📌 *Judul:* ${lagu.title}\n\n`;
    info += `*DETAIL*\n`;
    info += `👤 Channel: *${(lagu.author && lagu.author.nickname) || "—"}*\n`;
    info += `⏱️ Durasi: *${lagu.duration || "—"}*\n`;
    info += `👀 Views: *${formatViews(lagu.views)}*\n`;
    info += `📅 Upload: *${lagu.uploaded || "—"}*\n`;
    info += `🔗 ${lagu.url}\n\n`;
    info += `_⏳ mengirim audio, harap tunggu..._`;

    await sock.sendPreview(
      m.chat,
      {
        caption: `${info}`,
        url: lagu.url,
        title: lagu.title,
        description: "YouTube Video",
        image: lagu.thumbnail,
        previewType: 1,
      },
      {
        quoted: m,
      },
    );

    const audioUrl =
      lagu.music ||
      `${API_PLAY}?q=${encodeURIComponent(lagu.url)}&format=mp3`;
    const buffer = await ambilAudio(audioUrl);

    // nama file dibersihin dari karakter yang gak boleh di nama file
    const namaAman = String(lagu.title || "audio").replace(/[\\/:*?"<>|]/g, " ").trim();
    await sock.sendMessage(
      m.chat,
      {
        audio: buffer,
        mimetype: "audio/mpeg",
        ptt: false,
        fileName: `${namaAman || "audio"}.mp3`,
      },
      { quoted: m },
    );

    m.react("✅");
  } catch (err) {
    console.error("[Play]", err.message || err);
    m.react("😭");
    m.reply(
      `Wahhh, putar musiknya gagal kak 😢\n> ${err.message || "fitur lagi ada kendala, coba lagi nanti yak, jangan spam"}`,
    );
  }
}

export { pluginConfig as config, handler };