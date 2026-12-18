import axios from "axios";
import FormData from "form-data";

/**
 * Fallback ke NexRay API (https://api.nexray.eu.cc) - gratis, tanpa apikey.
 * Endpoint di bawah diambil dari dokumentasi resminya (/category/*).
 * Format JSON respons tidak didokumentasikan, jadi semua normalizer di sini toleran.
 */
const BASE = "https://api.nexray.eu.cc";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const IMG_EXT = /\.(png|jpe?g|webp|gif)(\?|$)/i;
const SKIP_KEY = /thumb|avatar|profile|cover|icon|logo|music|audio|sound/i;

async function nexrayGet(path, params = {}, opt = {}) {
  const { data } = await axios.get(BASE + path, {
    params,
    timeout: opt.timeout || 30000,
    headers: { "User-Agent": UA },
  });
  if (data && typeof data === "object" && data.status === false) {
    throw new Error(data.error || data.message || data.msg || "nexray status:false");
  }
  return data;
}

/** Cari array hasil pertama yang tidak kosong. */
function findArray(data) {
  const r = data?.result;
  const cands = [r, data?.data, r?.data, r?.results, r?.list, r?.items, r?.result, data?.results, data?.data?.results, data?.data?.list, data?.data?.items, data];
  for (const c of cands) if (Array.isArray(c) && c.length) return c;
  return [];
}

/** Ambil string non-kosong pertama dari daftar key. */
function str(item, ...keys) {
  if (item == null) return "";
  if (typeof item === "string") return item;
  for (const k of keys) {
    const v = item[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number") return String(v);
  }
  return "";
}

/** Kumpulkan semua URL http(s) di dalam objek (rekursif), melewati key thumbnail/avatar/dll. */
function allUrls(obj, out = [], depth = 0, key = "") {
  if (depth > 6 || obj == null) return out;
  if (typeof obj === "string") {
    if (/^https?:\/\//i.test(obj) && !SKIP_KEY.test(key)) out.push(obj);
    return out;
  }
  if (Array.isArray(obj)) {
    for (const v of obj) allUrls(v, out, depth + 1, key);
    return out;
  }
  if (typeof obj === "object") {
    for (const [k, v] of Object.entries(obj)) allUrls(v, out, depth + 1, k);
  }
  return out;
}

/** Teks jawaban pertama dari respons AI (string langsung, atau key umum, atau string terpanjang). */
function firstText(data) {
  const r = data?.result ?? data?.data ?? data;
  if (typeof r === "string" && r.trim()) return r.trim();
  for (const k of ["answer", "response", "message", "text", "content", "result", "output", "reply"]) {
    const v = r?.[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  let best = "";
  (function walk(o, d = 0) {
    if (d > 5 || o == null) return;
    if (typeof o === "string") {
      if (!/^https?:\/\//i.test(o) && o.length > best.length) best = o;
    } else if (typeof o === "object") for (const v of Object.values(o)) walk(v, d + 1);
  })(r);
  return best.trim();
}

/* ----------------------- normalizer per fitur ----------------------- */

async function nexrayGsmarena(query) {
  const data = await nexrayGet("/search/gsmarena", { q: query });
  const arr = findArray(data);
  if (arr.length) {
    return {
      type: "list",
      items: arr.slice(0, 10).map((it) => ({
        name: str(it, "name", "title", "device", "model"),
        description: str(it, "description", "desc", "specs", "spec"),
        url: str(it, "url", "link", "href"),
      })).filter((x) => x.name),
    };
  }
  const obj = data?.result ?? data?.data;
  if (obj && typeof obj === "object") return { type: "object", obj };
  return null;
}

async function nexrayResep(query) {
  const data = await nexrayGet("/search/resep", { q: query });
  const items = findArray(data)
    .map((it) => ({ name: str(it, "name", "title", "judul"), url: str(it, "url", "link", "href") }))
    .filter((x) => x.name && x.url);
  return items.length ? { status: true, data: items } : null;
}

async function nexrayPinVideos(query) {
  const data = await nexrayGet("/search/pinterestvideo", { q: query }, { timeout: 45000 });
  const out = [];
  for (const it of findArray(data)) {
    const url =
      str(it, "video_url", "video", "videoUrl", "url", "link") ||
      allUrls(it).find((u) => /\.(mp4|m3u8)(\?|$)/i.test(u)) ||
      "";
    if (/^https?:\/\//i.test(url)) out.push({ video_url: url, duration: Number(it?.duration) || 0 });
  }
  return out;
}

async function nexrayTiktokPhoto(query) {
  const data = await nexrayGet("/search/tiktokphoto", { q: query });
  const results = findArray(data)
    .map((it) => {
      const imgs = Array.isArray(it?.images) ? it.images.map((x) => (typeof x === "string" ? x : x?.url)).filter(Boolean) : [];
      const images = imgs.length ? imgs : allUrls(it).filter((u) => IMG_EXT.test(u) || /tiktokcdn|byteimg/i.test(u));
      return {
        id: str(it, "id", "aweme_id"),
        title: str(it, "title", "desc", "description"),
        description: str(it, "description", "desc", "title"),
        author: { nickname: str(it?.author, "nickname", "name", "username") || (typeof it?.author === "string" ? it.author : "") },
        images,
        image_count: images.length,
        stats: it?.stats || {},
      };
    })
    .filter((x) => x.images.length);
  return results.length ? { query, results } : null;
}

async function nexrayGroups(query) {
  const data = await nexrayGet("/search/groupsor", { q: query });
  const groups = findArray(data)
    .map((it) => ({
      title: str(it, "title", "name"),
      date: str(it, "date", "created", "time") || "-",
      category: str(it, "category", "kategori", "type") || "-",
      description: str(it, "description", "desc"),
      group_link: str(it, "group_link", "link", "url", "invite") || allUrls(it).find((u) => /chat\.whatsapp\.com/i.test(u)) || "",
    }))
    .filter((g) => g.title && g.group_link);
  return groups.length ? { status: true, data: { query, total: groups.length, groups } } : null;
}

async function nexrayGita(text) {
  const data = await nexrayGet("/ai/gitagpt", { text }, { timeout: 60000 });
  return firstText(data) || null;
}

/**
 * Edit gambar dengan prompt lewat NexRay (POST multipart: image + param).
 * Dicoba /ai/nanobanana lalu /ai/gptimage. Balikan: Buffer gambar.
 */
async function nexrayEditImage(buffer, prompt) {
  const errors = [];
  for (const p of ["/ai/nanobanana", "/ai/gptimage"]) {
    try {
      const form = new FormData();
      form.append("image", buffer, { filename: "image.jpg", contentType: "image/jpeg" });
      form.append("param", prompt);
      const res = await axios.post(BASE + p, form, {
        headers: { ...form.getHeaders(), "User-Agent": UA },
        timeout: 120000,
        responseType: "arraybuffer",
        validateStatus: (s) => s < 500,
        maxBodyLength: Infinity,
      });
      const raw = Buffer.from(res.data);
      const ct = String(res.headers["content-type"] || "");
      if (res.status === 200 && ct.startsWith("image/") && raw.length > 1000) return raw;

      let json = null;
      try {
        json = JSON.parse(raw.toString("utf8"));
      } catch {}
      if (res.status === 200 && json && json.status !== false) {
        const urls = allUrls(json);
        const url = urls.find((u) => IMG_EXT.test(u)) || urls[0];
        if (url) {
          const img = await axios.get(url, { responseType: "arraybuffer", timeout: 60000 });
          const out = Buffer.from(img.data);
          if (out.length > 1000) return out;
        }
      }
      errors.push(`${p}: HTTP ${res.status} ${json?.error || json?.message || ""}`.trim());
    } catch (e) {
      errors.push(`${p}: ${e.message}`);
    }
  }
  throw new Error("NexRay edit gambar gagal (" + errors.join(" | ") + ")");
}

export {
  nexrayGet,
  findArray,
  str,
  allUrls,
  firstText,
  nexrayGsmarena,
  nexrayResep,
  nexrayPinVideos,
  nexrayTiktokPhoto,
  nexrayGroups,
  nexrayGita,
  nexrayEditImage,
};
