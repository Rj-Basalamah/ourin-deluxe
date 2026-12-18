import axios from "axios";
import * as cheerio from "cheerio";

/**
 * Scraper GSMArena langsung (cadangan kalau paket gsmarena-api mengembalikan kosong).
 * Membedakan "diblokir / rate limit" dari "memang tidak ada hasil".
 */
const BASE = "https://www.gsmarena.com";
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9,id;q=0.8",
  Referer: `${BASE}/`,
};

function isBlocked(status, html) {
  if (status === 429 || status === 403 || status === 503) return true;
  return /too many requests|captcha|cf-browser-verification|attention required/i.test(String(html).slice(0, 4000));
}

async function get(url) {
  const res = await axios.get(url, {
    headers: HEADERS,
    timeout: 20000,
    validateStatus: () => true,
    responseType: "text",
  });
  return { status: res.status, html: String(res.data || "") };
}

function parseSearch(html) {
  const $ = cheerio.load(html);
  const results = [];
  $(".makers li a").each((_, el) => {
    const a = $(el);
    const href = a.attr("href") || "";
    const id = href.replace(/\.php.*$/, "");
    const span = a.find("strong span").first();
    span.find("br").replaceWith(" ");
    const name = span.text().replace(/\s+/g, " ").trim();
    if (!id || !name) return;
    results.push({ id, name, description: a.find("img").attr("title") || "" });
  });
  if (results.length) return results;

  // Cadangan: markup berubah -> cari semua link berpola "merek_model-12345.php"
  const seen = new Set();
  $("a[href]").each((_, el) => {
    const a = $(el);
    const m = (a.attr("href") || "").match(/^\/?([a-z0-9_]+-\d+)\.php/i);
    if (!m || seen.has(m[1])) return;
    const name = (a.find("strong").text() || a.text()).replace(/\s+/g, " ").trim();
    if (!name) return;
    seen.add(m[1]);
    results.push({ id: m[1], name, description: a.find("img").attr("title") || "" });
  });
  return results;
}

/** Ringkasan isi halaman untuk log (judul, panjang, potongan teks). */
function describePage(html) {
  const $ = cheerio.load(html);
  const title = $("title").first().text().replace(/\s+/g, " ").trim().slice(0, 80);
  const text = $("body").text().replace(/\s+/g, " ").trim().slice(0, 160);
  return `title="${title}" len=${html.length} makers=${$(".makers").length} body="${text}"`;
}

function parseDevice(html) {
  const $ = cheerio.load(html);
  const name = $("h1.specs-phone-name-title").first().text().trim();
  const quickSpec = [];
  $('[data-spec]').each((_, el) => {
    const key = $(el).attr("data-spec") || "";
    const val = $(el).text().replace(/\s+/g, " ").trim();
    if (key && val && /^(released-hl|body-hl|os-hl|storage-hl|displaysize-hl|displayres-hl|camerapixels-hl|videopixels-hl|ramsize-hl|chipset-hl|batsize-hl|battype-hl)$/.test(key)) {
      quickSpec.push({ name: key.replace(/-hl$/, ""), value: val });
    }
  });
  const detailSpec = [];
  $("#specs-list table").each((_, t) => {
    const category = $(t).find("th").first().text().trim();
    const specifications = [];
    $(t)
      .find("tr")
      .each((__, tr) => {
        const n = $(tr).find("td.ttl").text().replace(/\s+/g, " ").trim();
        const v = $(tr).find("td.nfo").text().replace(/\s+/g, " ").trim();
        if (v) specifications.push({ name: n || "-", value: v });
      });
    if (category && specifications.length) detailSpec.push({ category, specifications });
  });
  return { name, quickSpec, detailSpec };
}

async function searchDirect(query) {
  const { status, html } = await get(`${BASE}/results.php3?sQuickSearch=yes&sName=${encodeURIComponent(query)}`);
  if (isBlocked(status, html)) return { blocked: true, status, results: [] };
  if (status >= 400) return { blocked: false, status, error: true, results: [] };
  const results = parseSearch(html);
  return { blocked: false, status, results, debug: results.length ? "" : describePage(html) };
}

async function getDeviceDirect(id) {
  const { status, html } = await get(`${BASE}/${id}.php`);
  if (isBlocked(status, html)) return { blocked: true, status, device: null };
  if (status >= 400) return { blocked: false, status, error: true, device: null };
  const device = parseDevice(html);
  return { blocked: false, status, device: device.name ? device : null };
}

export { searchDirect, getDeviceDirect, parseSearch, parseDevice };
