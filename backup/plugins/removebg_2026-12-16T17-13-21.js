// Remove Background — API: https://api-cloud.my.id/tools/removebg?url=
// Diuji 16 Des 2026: status true, result = "data:image/png;base64,..." (PNG transparan).
import {
  apiGet,
  dataUriToBuffer,
  downloadImage,
  sniffImage,
  uploadPublic,
  getImageFromMessage,
} from "../../src/lib/ourin-apicloud.js";

const pluginConfig = {
  name: "removebg",
  alias: ["rmbg", "nobg", "hapusbg"],
  category: "tools",
  description: "Hapus background gambar",
  usage: ".removebg (kirim/reply gambar)",
  example: ".removebg",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 10,
  energi: 1,
  isEnabled: true,
};

async function handler(m, { sock }) {
  const cmd = String(m.command || "removebg").toLowerCase();
  const p = m.prefix || ".";

  let buffer;
  try {
    buffer = await getImageFromMessage(m);
  } catch {
    buffer = null;
  }
  if (!buffer) {
    return m.reply(
      `✂️ *REMOVE BACKGROUND*\n\n> Kirim gambar dengan caption *${p}${cmd}*\n> atau reply gambar lalu ketik *${p}${cmd}*`,
    );
  }

  await m.react("🕕");
  try {
    const imageUrl = await uploadPublic(Buffer.from(buffer), "image.jpg");
    // Hasil base64 bisa >1.5 MB, jadi batas respons dinaikkan.
    const data = await apiGet("/tools/removebg", { url: imageUrl }, { timeoutMs: 120000, maxMb: 60 });

    const res = data.result;
    const str = typeof res === "string" ? res : res?.image || res?.url || res?.result || "";
    let png = dataUriToBuffer(str);
    if (!png && /^https?:\/\//.test(str)) png = await downloadImage(str);
    if (!png || !sniffImage(png)) throw new Error("API tidak mengirim gambar hasil");

    // Gambar untuk preview + dokumen PNG agar transparansi tidak hilang.
    await sock.sendMessage(
      m.chat,
      { image: png, caption: "✅ *Background berhasil dihapus*\n> File PNG transparan dikirim di bawah" },
      { quoted: m },
    );
    await sock.sendMessage(
      m.chat,
      { document: png, mimetype: "image/png", fileName: `removebg_${Date.now()}.png` },
      { quoted: m },
    );
    await m.react("✅");
  } catch (err) {
    console.error("[REMOVEBG]", err?.message || err);
    await m.react("❌");
    return m.reply(`❌ Gagal menghapus background.\n> ${err?.message || "error tidak diketahui"}`);
  }
}

export { pluginConfig as config, handler };