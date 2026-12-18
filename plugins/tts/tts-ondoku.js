import axios from "axios";
import * as cheerio from "cheerio";
import FormData from "form-data";

// Dikonversi dari format plugin base lain (handler.command) ke format Ourin.
const pluginConfig = {
  name: "ondoku",
  alias: ["voiceondoku"],
  category: "tts",
  description: "Text To Speech Ondoku (banyak pilihan suara)",
  usage: ".ondoku <voice|teks> atau .ondoku <teks>",
  example: ".ondoku id-ID-ArdiNeural|halo semua",
  cooldown: 10,
  energi: 1,
  isEnabled: true,
};

const VOICE_LIST_URL =
  "https://raw.githubusercontent.com/rynn-k/idk/refs/heads/main/json/ondoku-voice.json";

async function getVoices() {
  const { data } = await axios.get(VOICE_LIST_URL, { timeout: 20000 });
  if (!Array.isArray(data)) throw new Error("Gagal mengambil daftar voice");
  return data;
}

async function ondoku(text, { voice = "id-ID-ArdiNeural", speed = 1, pitch = 0 } = {}) {
  if (!text) throw new Error("Teks tidak boleh kosong");

  const voices = await getVoices();
  if (!voices.includes(voice)) {
    throw new Error("Voice tidak ditemukan. Ketik .voiceondoku untuk melihat daftar voice.");
  }
  if (speed < 0.3 || speed > 4) throw new Error("Speed minimum 0.3 dan maksimum 4");
  if (pitch < -20 || pitch > 20) throw new Error("Pitch minimum -20 dan maksimum 20");

  // Ambil CSRF token dari halaman utama (GET, bukan POST)
  const page = await axios.get("https://ondoku3.com/en/", { timeout: 20000 });
  const $ = cheerio.load(page.data);
  const token = $('input[name="csrfmiddlewaretoken"]').attr("value");

  const form = new FormData();
  form.append("text", text);
  form.append("voice", voice);
  form.append("speed", speed.toString());
  form.append("pitch", pitch.toString());

  const { data } = await axios.post("https://ondoku3.com/en/text_to_speech/", form, {
    timeout: 60000,
    headers: {
      cookie: (page.headers["set-cookie"] || []).join("; "),
      origin: "https://ondoku3.com",
      referer: "https://ondoku3.com/en/",
      "x-csrftoken": token,
      "x-requested-with": "XMLHttpRequest",
      ...form.getHeaders(),
    },
  });

  return data;
}

async function handler(m, { sock }) {
  const command = String(m.command || "").toLowerCase();
  const text = m.text?.trim();

  try {
    if (command === "voiceondoku") {
      const voices = await getVoices();
      const grouped = voices.reduce((acc, v) => {
        const lang = v.split("-")[0];
        (acc[lang] ||= []).push(v);
        return acc;
      }, {});

      let out = "📢 *Daftar Voice Ondoku*\n\n";
      for (const lang in grouped) {
        out += `🌐 *${lang.toUpperCase()}*\n${grouped[lang].map((v) => `• ${v}`).join("\n")}\n\n`;
      }
      return m.reply(out.trim());
    }

    if (!text) {
      return m.reply(
        `🎤 *Ondoku TTS*\n\nContoh:\n${m.prefix}ondoku id-ID-ArdiNeural|halo semua\n${m.prefix}ondoku halo semua\n\nDaftar suara: ${m.prefix}voiceondoku`,
      );
    }

    let voice = "id-ID-ArdiNeural";
    let speakText = text;
    const [voiceRaw, ...rest] = text.split("|");
    if (rest.length) {
      voice = voiceRaw.trim();
      speakText = rest.join("|").trim();
    }

    m.react("🎤");
    const audio = await ondoku(speakText, { voice });
    if (!audio?.url) throw new Error("Gagal menghasilkan audio");

    await sock.sendMessage(
      m.chat,
      { audio: { url: audio.url }, mimetype: "audio/mpeg", ptt: true },
      { quoted: m },
    );
    m.react("✅");
  } catch (err) {
    m.react("☢");
    m.reply(`❌ ${err?.message || "Gagal membuat TTS"}`);
  }
}

export { pluginConfig as config, handler };
