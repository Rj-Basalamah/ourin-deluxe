import { generateWAMessageFromContent } from "ourin";
import axios from "axios";
import te from "../../src/lib/ourin-error.js";

const pluginConfig = {
  name: "pin",
  alias: ["pinsearch", "pinterestsearch", "pins"],
  category: "search",
  description: "Cari gambar Pinterest dalam album",
  usage: ".pin <query>",
  example: ".pin sky",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 10,
  energi: 1,
  isEnabled: true,
};

// Token langsung di sini
const GENCIPTA_API_KEY = "gencipta_live_T1ulZrHVGvFvEzTxI2O3UNCsr0lkVlq3";

async function handler(m, { sock }) {
  const query = m.text?.trim();

  if (!query) {
    return m.reply(`🔍 *PINTEREST SEARCH*\n\nContoh: ${m.prefix}pin sky`);
  }

  await m.react("🕒");

  try {
    const response = await axios.get(
      "https://gateway.gencipta.com/api/v2/search/pinterest",
      {
        params: { q: query, count: 10 },
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${GENCIPTA_API_KEY}`,
        },
        timeout: 30000,
      }
    );

    const body = response.data;

    const images = body?.results || body?.data || body?.images || [];

    if (!Array.isArray(images) || images.length === 0) {
      console.error("[Pins] Struktur respons:", JSON.stringify(body).slice(0, 2000));
      await m.react("❌");
      return m.reply("❌ Tidak ada hasil atau struktur respons tidak dikenali.");
    }

    const urls = images
      .map((item) =>
        item?.image ||
        item?.url ||
        item?.imageUrl ||
        item?.images?.orig?.url ||
        item?.images?.["236x"]?.url ||
        item?.media ||
        item?.src
      )
      .filter(Boolean);

    if (urls.length === 0) {
      console.error("[Pins] Contoh item:", JSON.stringify(images[0], null, 2));
      await m.react("❌");
      return m.reply("❌ URL gambar tidak bisa dipetakan. Cek log.");
    }

    const mediaItems = urls.slice(0, 10).map((url, i) => ({
      image: { url },
      caption: i === 0 ? `🔍 *Pinterest*: ${query}\n📦 ${urls.length} gambar` : undefined,
    }));

    await sock.sendMessage(m.chat, { album: mediaItems }, { quoted: m });

    await m.react("✅");
  } catch (err) {
    console.error("[Pins] Request gagal:", {
      status: err.response?.status,
      data: err.response?.data,
      message: err.message,
    });

    await m.react("❌");

    if (err.response?.status === 401) return m.reply("❌ Token API tidak valid.");
    if (err.response?.status === 403) return m.reply("❌ Akses API ditolak.");
    if (err.response?.status === 429) return m.reply("❌ Batas request tercapai.");

    return m.reply(te(m.prefix, m.command, m.pushName));
  }
}

export { pluginConfig as config, handler };