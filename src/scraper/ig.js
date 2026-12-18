import axios from "axios";
import config from "../../config.js";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

/** Ambil daftar item media {url,type,thumbnail,text} dari bentuk respons yang berbeda-beda. */
function collect(data) {
  const lists = [data?.links, data?.data?.links, data?.data?.media, data?.data, data?.result?.media, data?.result, data?.media];
  for (const l of lists) {
    if (!Array.isArray(l) || !l.length) continue;
    const items = l
      .map((it) => (typeof it === "string" ? { url: it } : it))
      .filter((it) => it && typeof it.url === "string" && /^https?:\/\//i.test(it.url));
    if (items.length) return items;
  }
  return [];
}

/** Cadangan: kumpulkan semua URL media dari bentuk respons apa pun. */
function collectDeep(data) {
  const urls = [];
  (function walk(o, d = 0, k = "") {
    if (d > 6 || o == null) return;
    if (typeof o === "string") {
      if (/^https?:\/\//i.test(o) && !/thumb|avatar|profile|cover|icon/i.test(k)) urls.push(o);
    } else if (Array.isArray(o)) o.forEach((v) => walk(v, d + 1, k));
    else if (typeof o === "object") for (const [kk, v] of Object.entries(o)) walk(v, d + 1, kk);
  })(data?.result ?? data?.data ?? data);
  return [...new Set(urls)].map((url) => ({ url }));
}

const NEXRAY = "https://api.nexray.eu.cc";
const nexray = (path) => ({
  name: `nexray${path.replace("/downloader", "")}`,
  run: (url) => axios.get(NEXRAY + path, { params: { url }, headers: { "User-Agent": UA }, timeout: 30000 }),
});

const providers = [
  nexray("/downloader/instagram"),
  nexray("/downloader/v1/instagram"),
  nexray("/downloader/v2/instagram"),
  {
    name: "azbry",
    run: (url) =>
      axios.get("https://api.azbry.com/api/download/instagramv2", {
        params: { url },
        headers: { "User-Agent": UA },
        timeout: 25000,
      }),
  },
  {
    name: "siputzx",
    run: (url) =>
      axios.get("https://api.siputzx.my.id/api/d/igdl", {
        params: { url },
        headers: { "User-Agent": UA },
        timeout: 25000,
      }),
  },
  {
    name: "neoxr",
    run: (url) =>
      axios.get("https://api.neoxr.eu/api/ig", {
        params: { url, apikey: config.APIkey?.neoxr },
        headers: { "User-Agent": UA },
        timeout: 25000,
      }),
  },
];

async function instagramDownloader(url) {
  let lastErr = null;
  for (const p of providers) {
    try {
      const { data } = await p.run(url);
      let items = collect(data);
      if (!items.length) items = collectDeep(data);
      if (!items.length) {
        lastErr = new Error(`${p.name}: media kosong`);
        continue;
      }

      const media = items.map((item) => {
        const itemType = String(item.type || "").toLowerCase();
        const itemUrl = String(item.url || "").toLowerCase();
        const isVideo = itemType.includes("video") || itemType === "mp4" || itemUrl.includes(".mp4");
        return { type: isVideo ? "video" : "image", url: item.url, thumbnail: item.thumbnail || "" };
      });

      const first = items[0] || {};
      const captionText = first.text && first.text !== "null" ? String(first.text).trim() : "";
      const authorName = typeof data.author === "string" && data.author && data.author !== "Unknown" ? data.author : "-";

      return {
        status: true,
        username: authorName,
        title: captionText || authorName,
        caption: captionText,
        thumbnail: first.thumbnail || data.thumbnail || "",
        avatar: data.avatar || "",
        media,
      };
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`Semua provider Instagram gagal (${lastErr?.message || "unknown"})`);
}

export default instagramDownloader;
