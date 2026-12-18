import axios from "axios";
import FormData from "form-data";
import { randomUUID } from "crypto";
import { nexrayEditImage } from "../../src/lib/ourin-nexray.js";

const MANGA_PROMPT = `
Transform the uploaded photo into a high-quality Japanese manga illustration.
Preserve the original person's identity, facial features, hairstyle, expression,
pose, clothing, and composition. Use detailed black ink outlines, authentic
manga screentones, cross-hatching, expressive eyes, and professional manga
shading. Black and white manga style, crisp lines, high contrast, detailed
artwork. Do not distort the face or add extra people.
`;

const hdrs = {
  "User-Agent":
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36",
  Accept: "*/*",
  "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
  Origin: "https://imgupscaler.ai",
  Referer: "https://imgupscaler.ai/",
};

const api = axios.create({
  baseURL: "https://api.imgupscaler.ai",
  timeout: 60000,
});

function detectImageMime(buf) {
  if (
    buf.length >= 8 &&
    buf.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    )
  ) {
    return { mime: "image/png", ext: "png" };
  }

  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }

  return { mime: "image/jpeg", ext: "jpg" };
}

async function uploadBuf(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    throw new TypeError("Gambar tidak valid.");
  }

  const { mime, ext } = detectImageMime(buf);

  const form1 = new FormData();
  form1.append("file_name", `${randomUUID()}.${ext}`);

  const { data: reg } = await api.post(
    "/api/common/upload/upload-image",
    form1,
    {
      headers: {
        ...hdrs,
        ...form1.getHeaders(),
        "sec-fetch-site": "same-site",
      },
    }
  );

  const uploadUrl = reg?.result?.url;
  const objectName = reg?.result?.object_name;

  if (!uploadUrl || !objectName) {
    throw new Error("Gagal mendapatkan URL upload gambar.");
  }

  await axios.put(uploadUrl, buf, {
    headers: { "Content-Type": mime },
    timeout: 60000,
  });

  const form2 = new FormData();
  form2.append("object_name", objectName);

  const { data: signed } = await api.post(
    "/api/common/upload/sign-object",
    form2,
    {
      headers: {
        ...hdrs,
        ...form2.getHeaders(),
        "sec-fetch-site": "same-site",
      },
    }
  );

  const signedUrl = signed?.result?.url;

  if (!signedUrl) {
    throw new Error("Gagal mendapatkan signed URL.");
  }

  return signedUrl;
}

async function live3dPrimary(imageBuffer, prompt) {
  const imgUrl = await uploadBuf(imageBuffer);

  const { data } = await axios.get(
    "https://app.kyzznekoo.my.id/api/img/v2/nanobanana",
    {
      params: {
        url: imgUrl,
        prompt,
      },
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/150.0.0.0 Safari/537.36",
      },
      timeout: 120000,
    }
  );

  const resultUrl = data?.data?.result_url;

  if (!data?.status || !resultUrl) {
    throw new Error(data?.message || "Gagal mengubah foto menjadi manga.");
  }

  const response = await axios.get(resultUrl, {
    responseType: "arraybuffer",
    timeout: 60000,
  });

  return Buffer.from(response.data);
}

async function live3d(imageBuffer, prompt = MANGA_PROMPT) {
  try {
    return await live3dPrimary(imageBuffer, prompt);
  } catch (err) {
    console.error("[TOMANGA] API utama gagal:", err.message);

    const image = await nexrayEditImage(imageBuffer, prompt);

    if (!image) {
      throw new Error(
        "Gagal mengubah foto menjadi manga. API utama dan NexRay tidak berhasil."
      );
    }

    return image;
  }
}

async function photoToManga(imageBuffer, customPrompt = MANGA_PROMPT) {
  if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
    throw new TypeError("Foto tidak valid.");
  }

  return live3d(imageBuffer, customPrompt);
}

// Handler ditambahkan: file ini sebelumnya hanya berisi fungsi tanpa handler,
// sehingga command .tomanga tidak pernah terdaftar.
const pluginConfig = {
  name: "tomanga",
  alias: ["jadimanga", "mangastyle"],
  category: "ai",
  description: "Ubah foto menjadi ilustrasi manga",
  usage: ".tomanga (kirim/reply gambar)",
  example: ".tomanga",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 30,
  energi: 2,
  isEnabled: true,
};

async function handler(m, { sock }) {
  const isImage = m.isImage || (m.quoted && m.quoted.type === "imageMessage");
  if (!isImage) {
    return m.reply(
      `🖋️ *ᴛᴏ ᴍᴀɴɢᴀ*\n\n> Kirim/reply gambar untuk diubah ke style manga\n\n\`${m.prefix}tomanga\``,
    );
  }

  m.react("🕕");
  try {
    let buffer;
    if (m.quoted && m.quoted.isMedia) buffer = await m.quoted.download();
    else if (m.isMedia) buffer = await m.download();

    if (!buffer) {
      m.react("❌");
      return m.reply("❌ Gagal mendownload gambar");
    }

    const out = await photoToManga(Buffer.from(buffer));
    m.react("✅");
    await sock.sendMedia(m.chat, out, null, m, { type: "image" });
  } catch (error) {
    m.react("☢");
    m.reply(`❌ ${error?.message || "Gagal mengubah foto menjadi manga."}`);
  }
}

export { pluginConfig as config, handler, live3d, photoToManga, MANGA_PROMPT };