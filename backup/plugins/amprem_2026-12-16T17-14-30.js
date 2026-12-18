// AM Premium (Alight Motion) — API: https://api-cloud.my.id/premium/amprem?action=send&email=
// Diuji 16 Des 2026: status true, result.email + result.message
// ("link dikirim ke <email>. cek inbox / spam.").
import { apiGet } from "../../src/lib/ourin-apicloud.js";

const EMAIL_RE = /^[^\s@|]+@[^\s@|]+\.[a-z]{2,}$/i;

const pluginConfig = {
  name: "amprem",
  alias: ["ampremium"],
  category: "tools",
  description: "Aktifkan Alight Motion Premium lewat link ke email",
  usage: ".amprem <email>",
  example: ".amprem emailkamu@gmail.com",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 15,
  energi: 0,
  isEnabled: true,
};

function helpText(p) {
  return (
    `⚡ *AM PREMIUM — Alight Motion*\n\n` +
    `Ketik:\n\`${p}amprem emailkamu@gmail.com\`\n\n` +
    `Bot akan mengirim link ke email tersebut. Buka email (cek juga folder *spam*), ` +
    `klik link dari Alight Motion, lalu login di aplikasi pakai email yang sama.`
  );
}

async function handler(m, { sock }) {
  const p = m.prefix || ".";
  let raw = String(m.text ?? m.args?.join(" ") ?? "").trim();

  // Kompatibel dengan format lama ".amprem send email"
  raw = raw.replace(/^send\s+/i, "");

  if (/^verif(y)?\b/i.test(raw)) {
    return m.reply(
      `ℹ️ Sekarang cukup 1 langkah.\n\n` +
        `Buka link yang dikirim ke email kamu (ikuti petunjuk di email), lalu login di Alight Motion.\n` +
        `Belum dapat link? Ketik \`${p}amprem emailkamu@gmail.com\``,
    );
  }

  const email = raw.split(/\s+/)[0] || "";
  if (!email) return m.reply(helpText(p));
  if (!EMAIL_RE.test(email)) {
    return m.reply(`⚠️ *Email tidak valid!*\n\n${helpText(p)}`);
  }

  await m.react("🕐");
  try {
    const data = await apiGet(
      "/premium/amprem",
      { action: "send", email: email.toLowerCase() },
      { timeoutMs: 90000 },
    );
    const r = data.result || {};
    const msg = typeof r === "string" ? r : r.message || `link dikirim ke ${email}. cek inbox / spam.`;

    await m.react("✅");
    return m.reply(
      `📩 *LINK TERKIRIM*\n\n` +
        `📧 *Email:* ${r.email || email}\n` +
        `💬 ${msg}\n\n` +
        `➡️ Buka email (cek *inbox/spam*), klik link dari Alight Motion, ` +
        `lalu login di aplikasi pakai email tersebut.`,
    );
  } catch (err) {
    console.error("[AMPREM]", err?.message || err);
    await m.react("❌");
    const msg = err?.message || "error tidak diketahui";
    const busy = /timeout|5xx/i.test(msg) ? "\n\n⏳ Server sedang sibuk, coba lagi 1-2 menit lagi." : "";
    return m.reply(`❌ *GAGAL:* ${msg}${busy}`);
  }
}

export { pluginConfig as config, handler };
