/**
 * Nama Plugin: Play
 * Pembuat Code: Zann
 * Saluran: https://whatsapp.com/channel/0029Vb7JLz6KmCPUV4oQt33C
 *
 * Revisi 21 Nov 2026 (v3): CHAIN 3 SUMBER — fallback pengaman.
 *   Dulu "modal API aja" (xrina doang). Sekarang kalau xrina
 *   bermasalah, otomatis turun ke 2 API pengaman api-cloud.my.id:
 *     1. XRINA (utama)   : /download/play?q=<query> → search + MP3
 *     2. API-CLOUD PLAY  : /downloader/play?query=<query> → search +
 *                          MP3 savetube (audio/mpeg) — DIVERIFIKASI:
 *                          download dari IP lain JALAN (7MB, mp3)
 *     3. API-CLOUD PLAY3 : /downloader/play3?q=<query>&type=play →
 *                          search + audio googlevideo (m4a/webm).
 *                          CATATAN JUJUR: URL googlevideo-nya di-sign
 *                          untuk IP server API (param ip=…) → dari
 *                          server lain bisa 403. Dicoba dulu (audio →
 *                          files mp4 → files webm), kalau 403 chain
 *                          tetap lanjut/lapor dengan jelas.
 *   - Semua sumber SEARCH-nya bawaan API (terima kata kunci ATAU
 *     link YouTube) — tanpa yts/yt-search, tanpa ytdl.
 *   - Kartu NOW PLAYING tetap ada — datanya dari API yang menang.
 *   - Mimetype dikirim sesuai sumber: audio/mpeg (mp3),
 *     audio/mp4 (m4a), audio/webm.
 * PENTING: Cloudflare domain api-xrina BLOK TLS Node (axios/fetch →
 * 403 "Just a moment...", kasus sama kayak chatgpt/pakustad) →
 * semua request lewat curl execFile. Env override: TT_API_PLAY,
 * TT_API_PLAY2, TT_API_PLAY3.
 *
 * Revisi 4 Des 2026 (v4): kode sumber audio (3 API + curl + ambilAudio)
 * dipindah UTUH ke src/lib/ourin-play-sumber.js — lib yang sama kini
 * dipakai bareng plugin .playcall (permintaan: playcall pakai apinya
 * play.js). Perilaku plugin ini TIDAK berubah sama sekali.
 */

import { sumberXrina, sumberCloudPlay, sumberCloudPlay3, ambilAudio } from "../../src/lib/ourin-play-sumber.js";

const pluginConfig = {
  name: "play",
  alias: ["playaudio"],
  category: "search",
  description: "Putar musik dari YouTube — 3 API dengan fallback otomatis",
  usage: ".play <query>",
  example: ".play komang",
  cooldown: 15,
  energi: 1,
  isEnabled: true,
};

async function handler(m, { sock, text }) {
  const query = m.text?.trim();
  if (!query)
    return m.reply(`🎵 *ᴘʟᴀʏ*\n\n> Contoh:\n\`${m.prefix}play komang\``);

  m.react("🕐");
  await m.reply(
    `🔍 *ᴘʟᴀʏ*\n\n> 🎯 Nyari: _${query}_\n> ⏳ Mencari di 3 API (xrina → api-cloud)...`,
  );

  try {
    // CHAIN: xrina → api-cloud/play → api-cloud/play3
    // per sumber: search + audio sekaligus — kalau salah satu gagal,
    // otomatis lanjut ke sumber berikutnya
    const daftarSumber = [sumberXrina, sumberCloudPlay, sumberCloudPlay3];
    const gagalSumber = [];
    let lagu = null;
    let hasil = null;

    for (const ambilSumber of daftarSumber) {
      try {
        const data = await ambilSumber(query);
        const audio = await ambilAudio(data.audio);
        lagu = data;
        hasil = audio;
        break;
      } catch (err) {
        gagalSumber.push(`${err.message || err}`);
        console.log(`[Play] sumber gagal: ${err.message || err}`);
      }
    }

    if (!lagu || !hasil) {
      throw new Error(
        `3 API play sudah dicoba dan semua gagal. Terakhir: ${gagalSumber[gagalSumber.length - 1] || "unknown"}`,
      );
    }

    console.log(`[Play] sumber: ${lagu.sumber} ✓`);

    let info = `🎵 *NOW PLAYING*\n\n`;
    info += `📌 *Judul:* ${lagu.title}\n\n`;
    info += `*DETAIL*\n`;
    info += `👤 Channel: *${lagu.channel}*\n`;
    info += `⏱️ Durasi: *${lagu.duration}*\n`;
    info += `👀 Views: *${lagu.views}*\n`;
    if (lagu.uploaded && lagu.uploaded !== "—") info += `📅 Upload: *${lagu.uploaded}*\n`;
    info += `🔗 ${lagu.url}\n\n`;
    info += `_sumber audio: ${lagu.sumber}_`;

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

    // nama file dibersihin dari karakter yang gak boleh di nama file
    const ext = hasil.mime === "audio/mpeg" ? "mp3" : hasil.mime === "audio/webm" ? "webm" : "m4a";
    const namaAman = String(lagu.title || "audio").replace(/[\\/:*?"<>|]/g, " ").trim();
    await sock.sendMessage(
      m.chat,
      {
        audio: hasil.buffer,
        mimetype: hasil.mime,
        ptt: false,
        fileName: `${namaAman || "audio"}.${ext}`,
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