import axios from "axios";
import config from "../../config.js";

/**
 * Pencarian gambar Pinterest dengan banyak provider (failover).
 * Urutan: cuki -> siputzx -> neoxr -> scrape langsung pinterest.com
 * Provider yang gagal "diistirahatkan" 10 menit supaya tidak menunggu timeout terus.
 */
const TIMEOUT = 12000;
const COOLDOWN = 10 * 60 * 1000;
const deadUntil = new Map();
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

function pickUrl(item) {
  if (!item) return null;
  if (typeof item === "string") return /^https?:\/\//i.test(item) ? item : null;
  return (
    item.image_url ||
    item.images_url ||
    item.image ||
    item.imageUrl ||
    item.media ||
    item.src ||
    item.images?.orig?.url ||
    item.images?.["736x"]?.url ||
    item.images?.["474x"]?.url ||
    item.url ||
    null
  );
}

function extract(body) {
  const candidates = [
    body?.data?.results,
    body?.data,
    body?.result?.results,
    body?.result,
    body?.results,
    body?.images,
    body?.resource_response?.data?.results,
    body,
  ];
  for (const c of candidates) {
    if (!Array.isArray(c) || c.length === 0) continue;
    const urls = c.map(pickUrl).filter((u) => typeof u === "string" && /^https?:\/\//i.test(u));
    if (urls.length) return urls;
  }
  return [];
}

const providers = [
  {
    name: "cuki",
    run: async (q) =>
      (
        await axios.get("https://api.cuki.biz.id/api/search/pinterest", {
          params: { apikey: config.APIkey?.cuki, query: q, type: "image" },
          timeout: TIMEOUT,
        })
      ).data,
  },
  {
    name: "nexray",
    run: async (q) =>
      (
        await axios.get("https://api.nexray.eu.cc/search/pinterest", {
          params: { q },
          timeout: TIMEOUT,
        })
      ).data,
  },
  {
    name: "siputzx",
    run: async (q) =>
      (
        await axios.get("https://api.siputzx.my.id/api/s/pinterest", {
          params: { query: q },
          timeout: TIMEOUT,
        })
      ).data,
  },
  {
    name: "neoxr",
    run: async (q) =>
      (
        await axios.get("https://api.neoxr.eu/api/pinterest", {
          params: { q, apikey: config.APIkey?.neoxr || "Milik-Bot-OurinMD" },
          timeout: TIMEOUT,
        })
      ).data,
  },
  {
    name: "pinterest-direct",
    run: async (q) => {
      const home = await axios.get("https://www.pinterest.com/", {
        headers: { "user-agent": UA },
        timeout: TIMEOUT,
      });
      const cookie = (home.headers["set-cookie"] || []).map((c) => c.split(";")[0]).join("; ");
      const data = JSON.stringify({
        options: { query: q, scope: "pins", page_size: 30, field_set_key: "unauth_react" },
        context: {},
      });
      return (
        await axios.get("https://www.pinterest.com/resource/BaseSearchResource/get/", {
          params: { source_url: `/search/pins/?q=${q}&rs=typed`, data, _: Date.now() },
          headers: {
            "user-agent": UA,
            accept: "application/json, text/javascript, */*, q=0.01",
            referer: "https://www.pinterest.com/",
            "x-requested-with": "XMLHttpRequest",
            "x-pinterest-pws-handler": "www/search/[scope].js",
            cookie,
          },
          timeout: TIMEOUT,
        })
      ).data;
    },
  },
];

/**
 * @param {string} query
 * @returns {Promise<string[]>} daftar URL gambar (kosong kalau semua provider gagal)
 */
async function searchPinterestImages(query) {
  const now = Date.now();
  for (const p of providers) {
    if ((deadUntil.get(p.name) || 0) > now) continue;
    try {
      const urls = extract(await p.run(query));
      if (urls.length) return urls;
      // respons sukses tapi kosong = query tidak ada hasil, jangan matikan provider
    } catch (err) {
      deadUntil.set(p.name, Date.now() + COOLDOWN);
      console.error(`[PinSearch] ${p.name} gagal: ${err.response?.status || err.code || err.message}`);
    }
  }
  return [];
}

export { searchPinterestImages };
