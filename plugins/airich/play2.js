import { createDecipheriv, randomUUID } from 'crypto';
import { spawn } from 'child_process';
import https from 'node:https';
import dns from 'node:dns';
import yts from 'yt-search';
import sharp from 'sharp';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';
import config from '../../config.js';
import { attachRich } from '../../src/lib/ourin-send.js';

// v6: beberapa VPS panel punya IPv6 rusak / DNS lemah — undici fetch gagal
// dengan "fetch failed" walau domain hidup. ipv4first + transport node:https
// family:4 + fallback DNS-over-HTTPS menutup ketiga kemungkinan itu.
try { dns.setDefaultResultOrder('ipv4first'); } catch {}


const METADATA_DECRYPTION_KEY = Buffer.from('C5D58EF67A7584E4A29F6C35BBC4EB12', 'hex');
const HEADERS = {
  'Content-Type': 'application/json',
  'Origin': 'https://yt.savetube.me',
  'User-Agent': 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
};
const FFMPEG_MIN_KBPS = 8;
const FFMPEG_CODEC = 'libopus';
const FFMPEG_FORMAT = 'ogg';
// FIX #1: jangan andalkan binary 'ffmpeg' dari PATH — pakai binary bawaan
// @ffmpeg-installer/ffmpeg (pola yang sama dengan plugins/download/ttmp3.js,
// tools/hdvid.js, dll). Kalau tidak ada, baru fallback ke PATH.
const FFMPEG_BIN = ffmpegInstaller?.path || 'ffmpeg';
const MAX_ORIGINAL_AUDIO_SIZE = 25 * 1024 * 1024;
const MAX_COMPRESSED_AUDIO_SIZE = 6 * 1024 * 1024;
const PROFILE = { bytes: 470 * 1000, maxKbps: 48, sampleRate: '24000' };

const pluginConfig = {
  name: 'play2',
  alias: ['music2', 'spotify2'],
  category: 'search',
  description: 'Putar musik dengan HTML Player — metode Spotify utama (bebas-IP) + fallback YouTube',
  usage: '.play2 [hq] <query>',
  example: '.play2 masih hatiku',
  cooldown: 5,
  isEnabled: true
};

function escapeHtml(text = '') {
  return String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
}

function extractVideoId(url) {
  const m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : null;
}

async function savetube(url, { downloadType = 'audio', quality = '128kbps' } = {}) {
  const videoId = extractVideoId(url);
  if (!videoId) throw new Error('URL YouTube tidak valid');

  const cdnRes = await fetch('https://media.savetube.vip/api/random-cdn', { headers: HEADERS }).then(v => v.json()).catch(() => null);
  if (!cdnRes?.cdn) throw new Error('CDN tidak tersedia');
  const cdn = cdnRes.cdn;

  const info = await fetch(`https://${cdn}/v2/info`, {
    method: 'POST', headers: HEADERS,
    body: JSON.stringify({ url: `https://www.youtube.com/watch?v=${videoId}` })
  }).then(v => v.json()).catch(() => null);
  if (!info?.data) throw new Error('Metadata kosong');

  let metadata;
  try {
    const encrypted = Buffer.from(info.data, 'base64');
    const decipher = createDecipheriv('aes-128-cbc', METADATA_DECRYPTION_KEY, encrypted.subarray(0, 16));
    metadata = JSON.parse(Buffer.concat([decipher.update(encrypted.subarray(16)), decipher.final()]).toString('utf8'));
  } catch {
    throw new Error('Decrypt metadata gagal');
  }
  if (!metadata?.key) throw new Error('Key download tidak ditemukan');

  const dl = await fetch(`https://${cdn}/download`, {
    method: 'POST', headers: HEADERS,
    body: JSON.stringify({ id: videoId, downloadType, quality, key: metadata.key })
  }).then(v => v.json()).catch(() => null);
  if (!dl?.data?.downloadUrl) throw new Error(dl?.message || 'Download gagal');

  return { title: metadata.title, duration: metadata.durationLabel, thumbnail: metadata.thumbnail, url: dl.data.downloadUrl };
}

async function savetubeRetry(url, opts, retry = 3) {
  let lastErr;
  for (let i = 0; i < retry; i++) {
    try {
      return await savetube(url, opts);
    } catch (e) {
      lastErr = e;
      if (i < retry - 1) await new Promise(r => setTimeout(r, 600));
    }
  }
  throw lastErr;
}

// ============================================================
// ENGINE SUMBER AUDIO v7 (METODE SPOTIFY UTAMA + fallback YouTube)
// Kronologi singkat:
//  - SaveTube MATI → v3/v4 InnerTube multi-client → kena 400 (versi lama)
//    lalu 403/LOGIN_REQUIRED (bot-check per-IP di VPS tertentu).
//  - v5 rotasi host + Cobalt community → Cobalt gagal di jaringan VPS
//    ("fetch failed": IPv6 rusak/DNS panel).
//  - v6 transport node:https family:4 + DoH → Cobalt tersambung, tapi
//    tunnel sering kosong; InnerTube tetap 403 merata di VPS user.
//  - ATAS PERMINTAAN USER: v7 mengganti METODE utama ke SPOTIFY —
//    pola yang sama dgn plugin spotify.js/spotplay.js bawaan bot:
//    cari track via izuka/nexray (dibalapankan), unduh full MP3 dari
//    CDN spotify-downloader (bebas-IP: server CDNLah yg menyajikan),
//    plus preview 30 dtk p.scdn.co sbg cadangan terjamin. YouTube
//    (InnerTube/Cobalt/SaveTube) jadi fallback, bukan jalur utama.
// Bonus fix: tunnel Cobalt kini pakai header Range (regresi v6 yang
// menyebabkan "respons kosong").
// Urutan: Spotify → Spotify-Preview → YouTube-Android(3 host) →
//         iOS(3 host) → VR(3 host) → Cobalt → SaveTube.
// ============================================================

const VR_UA = 'com.google.android.apps.youtube.vr.oculus/1.61.48 (Linux; U; Android 12; eureka-user Build/SQ3A.220605.009.A1) gzip';

// Host API InnerTube dirotasi (v6): enforcement 403/bot-check berbeda
// antar-edge — www, googleapis, dan music (3 host terverifikasi untuk
// ketiga client dari sisi bersih).
const ITUBE_HOSTS = [
  'https://www.youtube.com',
  'https://youtubei.googleapis.com',
  'https://music.youtube.com'
];

// Instansi cobalt community yang terbuka (tanpa API key).
// Server cobalt yang mengambil video dari YouTube — IP bot tidak berpengaruh.
const COBALT_INSTANCES = [
  'https://co.otomir23.me',       // terverifikasi hidup per Okt 2026 (best=mp4a, mp3)
  'https://cobalt-api.kwiatekmiki.com' // cadangan; dari sandbox tak terjangkau, bisa jadi hidup dari VPS
];
const COBALT_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

// ============================================================
// TRANSPORT TAHAH-VPS (v6): node:https dengan family:4 (paksa IPv4)
// + SNI/Host sesuai domain, + fallback DNS-over-HTTPS bila resolver
// panel gagal (ENOTFOUND/EAI_AGAIN). Semua request Cobalt lewat sini,
// bukan lewat undici fetch, supaya kegagalan IPv6/DNS terabaikan.
// ============================================================
function httpsOnce(urlStr, ipOverride, { method = 'GET', body = null, headers = {}, timeoutMs = 15000, maxBytes = 0 } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(urlStr); } catch { return reject(new Error('URL tidak valid')); }
    const req = https.request({
      hostname: ipOverride || u.hostname,
      port: u.port || 443,
      path: u.pathname + u.search,
      method,
      family: 4,
      servername: u.hostname, // SNI + verifikasi sertifikat tetap pakai domain asli
      headers: {
        'User-Agent': COBALT_UA,
        'Host': u.hostname,
        ...(body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}),
        ...headers
      }
    }, (res) => {
      const chunks = [];
      let total = 0, aborted = false;
      res.on('data', (c) => {
        if (aborted) return;
        total += c.length;
        if (maxBytes && total > maxBytes) {
          aborted = true;
          req.destroy();
          reject(new Error(`melebihi ${Math.round(maxBytes / 1048576)}MB`));
          return;
        }
        chunks.push(c);
      });
      res.on('end', () => { if (!aborted) resolve({ status: res.statusCode, headers: res.headers, buf: Buffer.concat(chunks) }); });
      res.on('error', (e) => { if (!aborted) reject(e); });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error(`timeout ${Math.round(timeoutMs / 1000)}s`)));
    req.on('error', (e) => reject(e));
    if (body) req.write(body);
    req.end();
  });
}

/** Resolve A-record via DNS-over-HTTPS (1.1.1.1 → 8.8.8.8), koneksi ke IP murni. */
async function resolveViaDoh(hostname) {
  const q = `?name=${encodeURIComponent(hostname)}&type=A`;
  const servers = [
    ['1.1.1.1', 'cloudflare-dns.com'],
    ['8.8.8.8', 'dns.google']
  ];
  for (const [ip, sni] of servers) {
    try {
      const r = await new Promise((resolve, reject) => {
        const req = https.request({
          hostname: ip, path: `/dns-query${q}`, method: 'GET', family: 4, servername: sni,
          headers: { 'Accept': 'application/dns-json', 'User-Agent': COBALT_UA }
        }, (res) => {
          const c = [];
          res.on('data', (d) => c.push(d));
          res.on('end', () => { try { resolve(JSON.parse(Buffer.concat(c).toString())); } catch (e) { reject(e); } });
        });
        req.setTimeout(8000, () => req.destroy(new Error('timeout DoH')));
        req.on('error', reject);
        req.end();
      });
      const ans = (r?.Answer || []).find((a) => a.type === 1)?.data;
      if (ans) return ans;
    } catch {}
  }
  throw new Error(`DNS-over-HTTPS gagal utk ${hostname}`);
}

/**
 * httpsRequest: percobaan 1 langsung (IPv4). Bila gagal karena DNS,
 * resolve via DoH lalu sambung per-IP (percobaan 2).
 */
async function httpsRequest(urlStr, opts = {}) {
  try {
    return await httpsOnce(urlStr, null, opts);
  } catch (e) {
    const code = String(e?.code || '');
    if (/ENOTFOUND|EAI_AGAIN|EAI_NODATA/.test(code) || /getaddrinfo/i.test(e?.message || '')) {
      const u = new URL(urlStr);
      const ip = await resolveViaDoh(u.hostname);
      return await httpsOnce(urlStr, ip, opts);
    }
    throw e;
  }
}

const hostShort = (b) => b.replace(/^https:\/\//, '').split('.')[0];

// Tabel client InnerTube (v4): 3 jalur berbeda = 3 pola anti-bok berbeda.
// CATATAN PENTING: clientVersion HARUS versi baru — YouTube memensiunkan versi
// lama dengan error "Precondition check failed" / HTTP 400 (per Okt 2026:
// ANDROID 19.09.37 & IOS 19.45.4 sudah mati; 20.10.x masih hidup).
const ITUBE_CLIENTS = {
  android: {
    key: 'ISI_API_KEY_GOOGLE_KAMU',
    ua: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip',
    headers: { 'X-YouTube-Client-Name': '3', 'X-YouTube-Client-Version': '20.10.38' },
    context: { clientName: 'ANDROID', clientVersion: '20.10.38', androidSdkVersion: 34, osName: 'Android', osVersion: '14', hl: 'en', gl: 'US' }
  },
  ios: {
    key: 'ISI_API_KEY_GOOGLE_KAMU',
    ua: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X)',
    headers: { 'X-YouTube-Client-Name': '5', 'X-YouTube-Client-Version': '20.10.4' },
    context: { clientName: 'IOS', clientVersion: '20.10.4', deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.3.2.22D82', hl: 'en', gl: 'US' }
  },
  vr: {
    key: 'ISI_API_KEY_GOOGLE_KAMU',
    ua: VR_UA,
    headers: {},
    context: { clientName: 'ANDROID_VR', clientVersion: '1.61.48', androidSdkVersion: 32, deviceMake: 'Oculus', deviceModel: 'Quest 3', osName: 'Android', osVersion: '12', hl: 'en', gl: 'US' }
  }
};

function isValidAudio(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 1024) return false;
  const head = buf.toString('latin1', 0, 64);
  if (/^\s*<(!doctype|html|\?xml)/i.test(head)) return false; // halaman HTML error
  if (/^\s*[{[]/.test(head)) return false;                    // body JSON error
  try {
    if (buf.toString('latin1', 4, 8) === 'ftyp') return true;             // MP4/M4A
    if (buf.toString('latin1', 0, 3) === 'ID3') return true;              // MP3 + tag
    if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return true;         // MP3/AAC sync
    if (buf.toString('hex', 0, 4) === '1a45dfa3') return true;            // WebM/EBML
    if (buf.toString('latin1', 0, 4) === 'OggS') return true;             // OGG
    if (buf.toString('latin1', 0, 4) === 'fLaC') return true;             // FLAC
  } catch {}
  return false;
}

/**
 * Unduh dengan batas ukuran & waktu (streaming, bukan arrayBuffer buta),
 * supaya file raksasa/timeout tidak menggantung bot.
 */
async function downloadWithLimit(url, { ua, referer, maxBytes = MAX_ORIGINAL_AUDIO_SIZE, timeoutMs = 120000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new Error('Timeout unduh audio')), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': ua, 'Accept': '*/*', 'Range': 'bytes=0-', ...(referer ? { Referer: referer } : {}) },
      signal: ctrl.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const cl = Number(res.headers.get('content-length') || 0);
    if (cl > maxBytes) throw new Error(`ukuran ${Math.round(cl / 1048576)}MB > batas`);

    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) {
        reader.cancel().catch(() => {});
        throw new Error(`melebihi ${Math.round(maxBytes / 1048576)}MB`);
      }
      chunks.push(value);
    }
    const buf = Buffer.concat(chunks);
    if (!buf.length) throw new Error('respons kosong');
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

/** Panggil InnerTube player API (android/ios/vr) pada host tertentu. */
async function innertubePlayer(videoId, variant, hostIdx = 0) {
  const c = ITUBE_CLIENTS[variant];
  if (!c) throw new Error(`client tidak dikenal: ${variant}`);
  const host = ITUBE_HOSTS[hostIdx] || ITUBE_HOSTS[0];
  const res = await fetch(`${host}/youtubei/v1/player?key=${c.key}&prettyPrint=false`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': c.ua, ...c.headers },
    body: JSON.stringify({
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
      context: { client: c.context }
    }),
    signal: AbortSignal.timeout(12000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json().catch(() => null);
  const st = j?.playabilityStatus?.status;
  if (st !== 'OK') throw new Error(`playability=${st || '?'}`);
  const formats = [...(j?.streamingData?.adaptiveFormats || []), ...(j?.streamingData?.formats || [])]
    .filter(f => (f.mimeType || '').startsWith('audio/') && f.url);
  if (!formats.length) throw new Error('format audio tidak tersedia');
  return { ua: c.ua, formats, details: j?.videoDetails || null };
}

/** Pilih format audio terbaik: M4A 128k (140) → Opus 128k (251) → terkecil ≥96k. */
function pickAudioFormat(formats) {
  const byTag = t => formats.filter(f => Number(f.itag) === t);
  const cands = [
    ...byTag(140),
    ...byTag(251),
    ...formats.filter(f => (f.bitrate || 0) >= 96000).sort((a, b) => a.bitrate - b.bitrate)
  ];
  return cands.find(f => !f.contentLength || Number(f.contentLength) <= MAX_ORIGINAL_AUDIO_SIZE) || null;
}

async function sourceInnerTube(videoId, variant) {
  // v5: rotasi host — 1 percobaan per host (host = percobaan ulangnya)
  const errs = [];
  for (let h = 0; h < ITUBE_HOSTS.length; h++) {
    try {
      const { ua, formats, details } = await innertubePlayer(videoId, variant, h);
      const fmt = pickAudioFormat(formats);
      if (!fmt) throw new Error('tidak ada format dalam batas ukuran');
      const buf = await downloadWithLimit(fmt.url, { ua });
      if (!isValidAudio(buf)) throw new Error('data bukan audio valid');
      return {
        buf,
        title: details?.title || null,
        author: details?.author || null,
        seconds: Number(details?.lengthSeconds) || 0,
        source: `innertube-${variant}`
      };
    } catch (e) {
      errs.push(String(e?.message || e));
    }
  }
  // gabung error antar-host, deduplikasi biar pesan pendek
  const uniq = [...new Set(errs)];
  throw new Error(uniq.length === 1 ? `${uniq[0]} (${errs.length} host)` : uniq.join(' / '));
}

/**
 * v6 — Sumber COBALT (bebas-IP): server cobalt mengambil video dari YouTube,
 * jadi bot-check per-IP terhadap IP bot tidak berpengaruh.
 * Transport: httpsRequest (IPv4-forced + DoH) — bukan fetch undici.
 * "best" = M4A/Opus asli, "mp3" = transkode 128kbps. Instansi dibalapkan.
 */
async function cobaltDownload(tunnelUrl) {
  // Range wajib: tanpa ini tunnel cobalt kadang membalas body kosong
  // (regresi v6 yang tampak sbg "respons kosong")
  const r = await httpsRequest(tunnelUrl, { timeoutMs: 90000, maxBytes: MAX_ORIGINAL_AUDIO_SIZE, headers: { 'Accept': '*/*', 'Range': 'bytes=0-' } });
  if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
  if (!r.buf.length) throw new Error(`respons kosong (HTTP ${r.status})`);
  return r.buf;
}

async function cobaltAttempt(base, url, fmt) {
  let j;
  try {
    const res = await httpsRequest(`${base}/`, {
      method: 'POST',
      timeoutMs: 15000,
      body: JSON.stringify({
        url,
        downloadMode: 'audio',
        audioFormat: fmt,
        audioBitrate: '128',
        filenameStyle: 'basic'
      }),
      headers: { 'Accept': 'application/json' }
    });
    if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
    j = JSON.parse(res.buf.toString('utf8'));
  } catch (e) {
    throw new Error(`${hostShort(base)}:${e?.code || e?.message || 'gagal'}`);
  }
  if (j.status === 'error') throw new Error(`${hostShort(base)}:${j.error?.code || 'error API'}`);
  if (!j.url || !['tunnel', 'redirect', 'stream'].includes(j.status)) {
    throw new Error(`${hostShort(base)}:status-${j.status || '?'}`);
  }
  const buf = await cobaltDownload(j.url);
  if (!isValidAudio(buf)) throw new Error(`${hostShort(base)}:bukan-audio`);
  return { buf, title: null, author: null, seconds: 0, source: `cobalt(${hostShort(base)}-${fmt})` };
}

async function sourceCobalt(url) {
  let lastErr;
  for (const fmt of ['best', 'mp3']) {
    // balapan antar-instansi — yang tercepat memberi audio valid menang
    try {
      return await Promise.any(COBALT_INSTANCES.map((base) => cobaltAttempt(base, url, fmt)));
    } catch (e) {
      const codes = (e?.errors || []).map((x) => String(x?.message || x).slice(0, 40));
      lastErr = new Error([...new Set(codes)].join('+') || 'gagal');
    }
  }
  throw lastErr;
}

// ============================================================
// METODE SPOTIFY (v7 — jalur utama, bebas-IP)
// Pola sama dengan plugin bawaan bot (spotify.js/spotplay.js),
// tapi dibalapkan (Promise.any) dan lewat transport tahan-VPS
// (httpsRequest: IPv4-forced + DoH). Metadata + cover dari Spotify,
// full MP3 dari CDN downloader, preview 30 dtk p.scdn.co sbg cadangan.
// ============================================================
const SPOTIFY_SEARCHERS = [
  { name: 'izuka',  url: (q) => `https://my.izuka-api.xyz/api/search/spotify-search?query=${encodeURIComponent(q)}` },
  { name: 'nexray', url: (q) => `https://api.nexray.eu.cc/search/spotify?q=${encodeURIComponent(q)}` }
];

function parseDurStr(s) {
  // "4:22" → 262 ; "1:02:03" → 3723
  if (!s) return 0;
  const p = String(s).split(':').map((x) => parseInt(x, 10) || 0);
  if (p.length === 2) return p[0] * 60 + p[1];
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  return 0;
}

/** Cari track Spotify — penyedia dibalapkan, hasil pertama yang valid menang. */
async function spotifySearch(query) {
  const jobs = SPOTIFY_SEARCHERS.map(async (prov) => {
    const res = await httpsRequest(prov.url(query), { timeoutMs: 15000 });
    if (res.status >= 400) throw new Error(`${prov.name}:HTTP ${res.status}`);
    let j;
    try { j = JSON.parse(res.buf.toString('utf8')); } catch { throw new Error(`${prov.name}:bukan-JSON`); }
    const t = j?.result?.[0];
    if (!t?.url) throw new Error(`${prov.name}:hasil-kosong`);
    const artist = t.artist || '';
    let title = t.title || '';
    // nexray menaruh "Artist - Title" di field title — bersihkan
    if (artist && title.toLowerCase().startsWith(artist.toLowerCase() + ' - ')) {
      title = title.slice(artist.length + 3);
    }
    return {
      trackUrl: t.url,
      title,
      artist,
      seconds: parseDurStr(t.duration),
      thumb: t.thumb || t.thumbnail || null,
      preview: t.urlpreview || null,
      via: prov.name
    };
  });
  try {
    return await Promise.any(jobs);
  } catch (e) {
    const codes = (e?.errors || []).map((x) => String(x?.message || x).slice(0, 40));
    throw new Error(`Spotify search gagal — ${[...new Set(codes)].join('+')}`);
  }
}

async function spotifyDlUrl(name, trackUrl) {
  const endpoints = {
    izuka: () => `https://my.izuka-api.xyz/api/downloader/spotify?url=${encodeURIComponent(trackUrl)}`,
    nexray: () => `https://api.nexray.eu.cc/downloader/spotify?url=${encodeURIComponent(trackUrl)}`
  };
  const r = await httpsRequest(endpoints[name](), { timeoutMs: 20000 });
  if (r.status >= 400) throw new Error(`${name}:HTTP ${r.status}`);
  let j;
  try { j = JSON.parse(r.buf.toString('utf8')); } catch { throw new Error(`${name}:bukan-JSON`); }
  const u = j?.result?.download_url || j?.result?.url;
  if (!u) throw new Error(`${name}:tanpa-url`);
  return u;
}

async function sourceSpotify(spotify) {
  const dlAndValidate = async (name) => {
    const u = await spotifyDlUrl(name, spotify.trackUrl);
    const r = await httpsRequest(u, { timeoutMs: 90000, maxBytes: MAX_ORIGINAL_AUDIO_SIZE, headers: { 'Accept': '*/*', 'Range': 'bytes=0-' } });
    if (r.status >= 400) throw new Error(`${name}:HTTP ${r.status}`);
    if (!r.buf.length) throw new Error(`${name}:respons kosong (HTTP ${r.status})`);
    if (!isValidAudio(r.buf)) throw new Error(`${name}:bukan-audio`);
    return r.buf;
  };
  try {
    const buf = await Promise.any([dlAndValidate('izuka'), dlAndValidate('nexray')]);
    return { buf, title: spotify.title, author: spotify.artist, seconds: spotify.seconds, thumb: spotify.thumb, source: `spotify(${spotify.via})` };
  } catch (e) {
    if (e instanceof AggregateError) {
      const codes = (e?.errors || []).map((x) => String(x?.message || x).slice(0, 40));
      throw new Error([...new Set(codes)].join('+'));
    }
    throw e;
  }
}

/** Cadangan terjamin (bebas-IP): preview resmi 30 dtk dari CDN Spotify. */
async function sourceSpotifyPreview(spotify) {
  if (!spotify.preview) throw new Error('tidak ada preview');
  const r = await httpsRequest(spotify.preview, { timeoutMs: 30000, maxBytes: MAX_ORIGINAL_AUDIO_SIZE, headers: { 'Accept': '*/*', 'Range': 'bytes=0-' } });
  if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
  if (!r.buf.length) throw new Error(`respons kosong (HTTP ${r.status})`);
  if (!isValidAudio(r.buf)) throw new Error('bukan audio valid');
  return { buf: r.buf, title: `${spotify.title} · preview 30 dtk`, author: spotify.artist, seconds: spotify.seconds || 30, thumb: spotify.thumb, source: 'spotify-preview30' };
}

/** Fallback terakhir: SaveTube (status: mati per Okt 2026, coba saja kalau bangkit). */
async function sourceSaveTube(url) {
  const audio = await savetubeRetry(url, { downloadType: 'audio', quality: '128kbps' });
  const buf = await downloadWithLimit(audio.url, { ua: HEADERS['User-Agent'], referer: 'https://yt.savetube.me/', timeoutMs: 90000 });
  if (!isValidAudio(buf)) throw new Error('server mengembalikan data bukan audio (layanan mati)');
  return { buf, title: audio.title || null, author: null, seconds: 0, source: 'savetube' };
}

/** Coba semua sumber berurutan sampai dapat audio valid. */
async function resolveAudio(url, videoId, spotify = null) {
  // v7: Spotify dulu (bebas-IP), YouTube jadi fallback
  const attempts = [];
  if (spotify?.trackUrl) attempts.push(['Spotify', () => sourceSpotify(spotify)]);
  if (spotify?.preview) attempts.push(['Spotify-Preview', () => sourceSpotifyPreview(spotify)]);
  if (videoId) {
    attempts.push(
      ['YouTube-Android', () => sourceInnerTube(videoId, 'android')],
      ['YouTube-iOS', () => sourceInnerTube(videoId, 'ios')],
      ['YouTube-VR', () => sourceInnerTube(videoId, 'vr')]
    );
  }
  if (url) {
    attempts.push(
      ['Cobalt', () => sourceCobalt(url)],
      ['SaveTube', () => sourceSaveTube(url)]
    );
  }
  const errs = [];
  for (const [label, fn] of attempts) {
    try {
      return await fn();
    } catch (e) {
      errs.push(`${label}(${String(e?.message || e).slice(0, 60)})`);
    }
  }
  const joined = errs.join(', ');
  const ipBlocked = /LOGIN_REQUIRED|HTTP 403/.test(joined);
  throw new Error(
    `Semua sumber audio gagal — ${joined}. ` +
    (ipBlocked
      ? 'Server ini kemungkinan dibatasi YouTube (bot-check per-IP). '
      : '') +
    'Coba lagi 1-2 menit, kegagalan kadang sementara.'
  );
}

const fmtDur = (s) => {
  if (!Number.isFinite(s) || s <= 0) return '';
  const m = Math.floor(s / 60);
  const sec = Math.round(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
};

function compressAudio(input, bps, sampleRate) {
  if (!Buffer.isBuffer(input) || !input.length) return Promise.reject(new Error('Input buffer kosong'));
  return new Promise((resolve, reject) => {
    const ff = spawn(FFMPEG_BIN, [
      '-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-vn',
      '-c:a', FFMPEG_CODEC, '-b:a', String(bps), '-ar', sampleRate,
      '-ac', '1', '-application', 'audio', '-frame_duration', bps >= 28000 ? '20' : '60', '-f', FFMPEG_FORMAT, 'pipe:1'
    ], { stdio: ['pipe', 'pipe', 'pipe'] });

    const chunks = [], errs = [];
    let size = 0, finished = false;

    const fail = (e) => {
      if (finished) return;
      finished = true;
      try { ff.kill('SIGKILL'); } catch {}
      reject(e);
    };

    ff.stdout.on('data', (c) => {
      size += c.length;
      if (size > MAX_COMPRESSED_AUDIO_SIZE) return fail(new Error('Audio hasil compress > 6MB'));
      chunks.push(c);
    });
    ff.stderr.on('data', (c) => errs.push(c.toString()));
    ff.on('error', (e) => fail(e.code === 'ENOENT' ? new Error('FFmpeg tidak ditemukan') : e));
    ff.on('close', (code) => {
      if (finished) return;
      if (code !== 0) return fail(new Error(`FFmpeg gagal (${code}): ${errs.join('').slice(0, 200)}`));
      const out = Buffer.concat(chunks);
      if (!out.length) return fail(new Error('FFmpeg menghasilkan audio kosong'));
      finished = true;
      resolve(out);
    });
    ff.stdin.on('error', (e) => { if (e?.code !== 'EPIPE') fail(e); });
    ff.stdin.end(input);
  });
}

async function encodeToBudget(input, seconds, { bytes, maxKbps, sampleRate }) {
  // FIX #4: guard durasi agar bps tidak menghasilkan NaN saat metadata aneh
  if (!Number.isFinite(seconds) || seconds <= 0) seconds = 240;
  const maxBps = maxKbps * 1000;
  let bps = Math.min(maxBps, Math.floor((bytes * 8) / seconds));
  let out = await compressAudio(input, bps, sampleRate);

  for (let i = 0; i < 2; i++) {
    const tooBig = out.length > bytes;
    const hasRoom = out.length < bytes * 0.9 && bps < maxBps;
    if (!tooBig && !hasRoom) break;

    const nextBps = Math.min(maxBps, Math.floor(bps * (bytes / out.length) * 0.98));
    if (nextBps < FFMPEG_MIN_KBPS * 1000) break;

    const retry = await compressAudio(input, nextBps, sampleRate);
    if (tooBig || retry.length <= bytes) {
      out = retry;
      bps = nextBps;
    } else break;
  }

  if (out.length > bytes * 1.1) throw new Error('Audio terlalu besar untuk player');
  return out;
}

async function fetchBuffer(url) {
  try {
    const res = await fetch(url);
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  } catch { return null; }
}

async function getThumb(videoId, fallbackUrl) {
  try {
    let raw = videoId ? await fetchBuffer(`https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`) : null;
    let meta = raw ? await sharp(raw).metadata() : null;
    if (!meta || meta.width < 400) {
      raw = fallbackUrl ? await fetchBuffer(fallbackUrl) : null;
      if (!raw) return Buffer.alloc(0);
      meta = await sharp(raw).metadata();
    }
    let img = sharp(raw);
    if (meta.width / meta.height < 1.5) {
      const h = Math.round(meta.width * 9 / 16);
      img = img.extract({ left: 0, top: Math.floor((meta.height - h) / 2), width: meta.width, height: h });
    }
    return await img.resize(360, 203, { fit: 'cover' }).jpeg({ quality: 65 }).toBuffer();
  } catch { return Buffer.alloc(0); }
}

async function getCover(videoId, fallbackUrl) {
  const image = await getThumb(videoId, fallbackUrl);
  if (!image.length) return { image, bg: Buffer.alloc(0) };
  try {
    const bg = await sharp(image).resize(48, 27).blur(2).jpeg({ quality: 55 }).toBuffer();
    return { image, bg };
  } catch { return { image, bg: Buffer.alloc(0) }; }
}

function createMusicPlayer({ title, artist, duration, audioSrc, imageSrc, bgSrc, botName, qualityLabel }) {
  const safeBot = escapeHtml(botName || 'BOT');
  const safeTitle = escapeHtml(title);
  const safeArtist = escapeHtml(artist);
  const safeDur = escapeHtml(duration || '0:00');
  const safeQ = escapeHtml(qualityLabel || 'OPUS');
  const safeImg = imageSrc || 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0MDAiIGhlaWdodD0iNDAwIj48cmVjdCB3aWR0aD0iNDAwIiBoZWlnaHQ9IjQwMCIgZmlsbD0iIzFhMGQxMiIvPjwvc3ZnPg==';
  const safeBg = bgSrc || safeImg;

  return `<style>
  :root{color-scheme:dark}
  *{margin:0;padding:0;box-sizing:border-box;-webkit-tap-highlight-color:transparent;outline:none;user-select:none}
  html,body{background:transparent;color:#fff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',sans-serif;width:100%}
  .wrap{width:100%;display:flex;justify-content:center;padding:10px}

  /* Kerangka ala Spotify Now Playing: #121212 + aksen hijau #1ed760 */
  .frame{--h:141;--h2:189;--h3:89;--green:#1ed760;--green2:#4ee88a;--glow:rgba(30,215,96,.4);--muted:#b3b3b3;position:relative;width:100%;max-width:340px;border-radius:22px;padding:1.5px;overflow:hidden;background:rgba(255,255,255,.09);box-shadow:0 24px 50px rgba(0,0,0,.65);animation:enter .7s cubic-bezier(.2,.8,.2,1) both}
  @keyframes enter{from{opacity:0;transform:translateY(16px) scale(.97)}to{opacity:1;transform:none}}
  .spin{position:absolute;left:50%;top:50%;width:220%;aspect-ratio:1;transform:translate(-50%,-50%);background:conic-gradient(from 0deg,transparent 0 200deg,var(--green) 280deg,var(--green2) 330deg,transparent 360deg);opacity:0;transition:opacity .6s ease;animation:spin 5s linear infinite;animation-play-state:paused;will-change:transform}
  .frame.on .spin{opacity:.9;animation-play-state:running}
  @keyframes spin{to{transform:translate(-50%,-50%) rotate(360deg)}}

  .player{position:relative;border-radius:20.5px;overflow:hidden;background:#121212;isolation:isolate}
  .bg{position:absolute;inset:-12%;width:124%;height:124%;object-fit:cover;opacity:.5;z-index:0}
  .frame.on .bg{animation:drift 14s ease-in-out infinite alternate}
  @keyframes drift{from{transform:scale(1) translate(0,0)}to{transform:scale(1.12) translate(-3%,2%)}}

  /* Glow ambient mengikuti warna album (persis perilaku Now Playing Spotify) */
  .aurora{position:absolute;inset:0;overflow:hidden;z-index:1;opacity:.8;transition:opacity .6s ease}
  .aurora b{position:absolute;width:85%;aspect-ratio:1;border-radius:50%;filter:blur(28px);opacity:.4;will-change:transform}
  .aurora b:nth-child(1){left:-25%;top:-10%;background:hsl(var(--h),72%,42%)}
  .aurora b:nth-child(2){right:-30%;top:22%;background:hsl(var(--h2),62%,36%)}
  .aurora b:nth-child(3){left:6%;bottom:-22%;background:hsl(var(--h3),60%,32%)}
  .frame.on .aurora b:nth-child(1){animation:fa 9s ease-in-out infinite alternate}
  .frame.on .aurora b:nth-child(2){animation:fb 12s ease-in-out infinite alternate}
  .frame.on .aurora b:nth-child(3){animation:fc 10s ease-in-out infinite alternate}
  @keyframes fa{to{transform:translate(32%,24%) scale(1.25)}}
  @keyframes fb{to{transform:translate(-30%,-18%) scale(.85)}}
  @keyframes fc{to{transform:translate(26%,-26%) scale(1.2)}}
  .veil{position:absolute;inset:0;z-index:2;background:linear-gradient(180deg,hsla(var(--h),62%,16%,.5) 0%,rgba(18,18,18,.82) 46%,rgba(18,18,18,.98) 100%)}
  .fx{position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none}
  .frame.nofx .aurora,.frame.nofx .fx{opacity:0}
  .frame.nofx .aurora b,.frame.nofx .vinyl,.frame.nofx .notes i{animation:none}

  .content{position:relative;z-index:5;padding:16px 18px 18px}

  /* Header ala Spotify: chevron - PLAYING FROM (kecil, uppercase) - FX */
  .top{display:flex;align-items:center;gap:10px;margin-bottom:8px}
  .chev{width:20px;height:20px;flex:none;color:#fff;opacity:.9}
  .headmid{flex:1;min-width:0;text-align:center}
  .headfrom{font-size:8px;letter-spacing:.18em;text-transform:uppercase;color:var(--muted);font-weight:700}
  .headbot{font-size:12px;font-weight:700;color:#fff;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .fxbtn{flex:none;font-size:10px;font-weight:700;padding:3px 10px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.07);color:var(--green2);cursor:pointer;transition:color .2s ease,background .2s ease}
  .fxbtn.off{color:#8a8a8a;background:transparent}

  /* Baris brand: logo + equalizer mini (ikon sekarang hijau Spotify) */
  .brand{display:flex;align-items:center;gap:7px;font-size:10px;letter-spacing:.3px;color:rgba(255,255,255,.62);font-weight:600;margin-bottom:12px}
  .logo{width:16px;height:16px;flex:none}
  .mini{display:inline-flex;align-items:flex-end;gap:2px;height:10px}
  .mini i{width:2px;height:100%;border-radius:1px;background:var(--green);transform-origin:bottom;transform:scaleY(.3);animation:mini .8s ease-in-out infinite;animation-play-state:paused}
  .mini i:nth-child(2){animation-delay:-.3s;animation-duration:.65s}
  .mini i:nth-child(3){animation-delay:-.55s;animation-duration:.95s}
  .frame.on .mini i{animation-play-state:running}
  @keyframes mini{0%,100%{transform:scaleY(.3)}50%{transform:scaleY(1)}}

  /* Panggung: glow + vinyl di belakang + cover besar radius kecil ala Spotify */
  .stage{position:relative;width:100%;aspect-ratio:1/.9;margin-bottom:16px}
  .halo{position:absolute;left:-10%;top:-8%;width:100%;height:116%;border-radius:50%;background:radial-gradient(closest-side,hsla(var(--h),80%,55%,.5),transparent 72%);opacity:.25;z-index:0;pointer-events:none;will-change:transform,opacity}
  .vslide{position:absolute;left:0;top:0;height:100%;aspect-ratio:1;z-index:1;transition:transform 1s cubic-bezier(.2,.8,.2,1)}
  .frame.on .vslide{transform:translateX(16%)}
  .vinyl{position:relative;width:100%;height:100%;border-radius:50%;display:flex;align-items:center;justify-content:center;background:conic-gradient(from 25deg,rgba(255,255,255,0) 0%,rgba(255,255,255,.16) 10%,rgba(255,255,255,0) 24%,rgba(255,255,255,.1) 60%,rgba(255,255,255,0) 74%),repeating-radial-gradient(circle at 50% 50%,#0a0a0d 0 1.3px,#151519 1.6px 2.6px);box-shadow:0 0 0 1px rgba(255,255,255,.06),0 12px 28px rgba(0,0,0,.6);animation:vspin 3.4s linear infinite;animation-play-state:paused;will-change:transform}
  .frame.on .vinyl{animation-play-state:running}
  @keyframes vspin{to{transform:rotate(360deg)}}
  .vlabel{width:36%;height:36%;border-radius:50%;object-fit:cover;box-shadow:0 0 0 3px var(--green),0 0 0 4px rgba(0,0,0,.6)}
  .hole{position:absolute;left:50%;top:50%;width:5%;height:5%;border-radius:50%;background:#121212;transform:translate(-50%,-50%);box-shadow:0 0 0 1px rgba(255,255,255,.25)}

  .tilt{position:absolute;left:0;top:0;height:100%;aspect-ratio:1;z-index:2;transition:transform .25s ease;will-change:transform}
  .poster{position:relative;width:100%;height:100%;border-radius:10px;overflow:hidden;background:#000;box-shadow:0 18px 40px rgba(0,0,0,.65),0 0 0 1px rgba(255,255,255,.08);cursor:pointer;will-change:transform}
  .frame.on .poster{box-shadow:0 18px 44px rgba(0,0,0,.7),0 0 30px var(--glow),0 0 0 1px rgba(255,255,255,.09)}
  .pbg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scale(1.1);filter:brightness(.6) saturate(1.15)}
  .pfg{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block}
  .poster::after{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(115deg,transparent 40%,rgba(255,255,255,.16) 50%,transparent 60%);transform:translateX(-120%)}
  .frame.on .poster::after{animation:shine 5s ease-in-out infinite}
  @keyframes shine{0%,55%{transform:translateX(-120%)}80%,100%{transform:translateX(120%)}}
  .badge{position:absolute;left:10px;bottom:10px;z-index:2;font-size:9.5px;font-weight:700;letter-spacing:.5px;padding:4px 10px;border-radius:20px;background:rgba(0,0,0,.68);border:1px solid rgba(255,255,255,.16);color:#fff}
  .notes{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:1;opacity:0;transition:opacity .3s ease}
  .frame.on .notes{opacity:1}
  .notes i{position:absolute;bottom:-16px;font-style:normal;font-size:15px;color:var(--green2);opacity:0;animation:rise 5s linear infinite;animation-play-state:paused}
  .frame.on .notes i{animation-play-state:running}
  @keyframes rise{0%{transform:translateY(0) rotate(-8deg);opacity:0}15%{opacity:.9}100%{transform:translateY(-270px) rotate(14deg);opacity:0}}
  .eq{position:absolute;right:10px;bottom:10px;z-index:2;display:flex;align-items:flex-end;gap:2px;height:16px;padding:4px 7px;border-radius:20px;background:rgba(0,0,0,.68);border:1px solid rgba(255,255,255,.16);box-sizing:content-box}
  .eq i{width:2.5px;height:100%;border-radius:2px;background:var(--green2);transform-origin:bottom;transform:scaleY(.25);animation:eq .9s ease-in-out infinite;animation-play-state:paused}
  .eq i:nth-child(2){animation-delay:-.2s;animation-duration:.7s}
  .eq i:nth-child(3){animation-delay:-.45s;animation-duration:1.05s}
  .eq i:nth-child(4){animation-delay:-.1s;animation-duration:.8s}
  .eq i:nth-child(5){animation-delay:-.6s;animation-duration:.95s}
  .frame.on .eq i{animation-play-state:running}
  @keyframes eq{0%,100%{transform:scaleY(.25)}50%{transform:scaleY(1)}}
  .rip{position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;background:rgba(255,255,255,.4);pointer-events:none;z-index:3;animation:rip .7s ease-out forwards}
  @keyframes rip{to{transform:scale(22);opacity:0}}

  /* Judul besar + artis abu + like jadi hijau saat disukai */
  .row{display:flex;align-items:center;gap:10px;margin-bottom:12px}
  .info{flex:1;min-width:0}
  .mq{overflow:hidden;white-space:nowrap;-webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}
  .mq.static{-webkit-mask-image:none;mask-image:none}
  .mq.static .dup{display:none}
  .mq__track{display:inline-flex}
  .mq__track span{padding-right:44px;font-size:19px;font-weight:800;letter-spacing:-.3px;color:#fff;transition:text-shadow .5s ease}
  .frame.on .mq__track span{text-shadow:0 0 18px rgba(30,215,96,.35)}
  .mq.run .mq__track{animation:mq var(--mqd,12s) linear infinite}
  @keyframes mq{from{transform:translateX(0)}to{transform:translateX(-50%)}}
  .artist{font-size:12.5px;color:var(--muted);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

  .like{position:relative;width:38px;height:38px;border-radius:50%;background:none;border:none;display:flex;align-items:center;justify-content:center;flex:none;cursor:pointer}
  .like svg{width:21px;height:21px;fill:none;stroke:var(--muted);stroke-width:2;stroke-linejoin:round;transition:fill .2s ease,stroke .2s ease}
  .like.liked svg{fill:var(--green);stroke:var(--green)}
  .like.liked{animation:pop .35s ease}
  @keyframes pop{0%{transform:scale(1)}45%{transform:scale(1.28)}100%{transform:scale(1)}}
  .h{position:absolute;left:50%;top:50%;font-size:10px;color:var(--green);pointer-events:none;animation:burst .75s ease-out forwards}
  @keyframes burst{from{transform:translate(-50%,-50%) scale(.6);opacity:1}to{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(1.2);opacity:0}}

  /* Waveform seekbar (gaya player podcast Spotify) + tooltip drag */
  .wb{position:relative;margin-bottom:6px}
  .wave{position:relative;height:40px;display:flex;align-items:center;gap:2px;cursor:pointer;touch-action:none;overflow:hidden}
  .wave i{flex:1;min-width:0;border-radius:1.5px;background:rgba(255,255,255,.22);transform-origin:center}
  .wave i.p{background:var(--green)}
  .wave.loading::after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,transparent,rgba(255,255,255,.25),transparent);transform:translateX(-100%);animation:sweep 1.2s ease-in-out infinite}
  @keyframes sweep{to{transform:translateX(100%)}}
  .head{position:absolute;top:3px;bottom:3px;left:0;width:3px;border-radius:3px;background:#fff;transform:translateX(-50%);box-shadow:0 0 8px rgba(255,255,255,.8);opacity:0;transition:opacity .3s ease;pointer-events:none}
  .frame.on .head{opacity:1}
  .tip{position:absolute;bottom:100%;left:0;transform:translateX(-50%);margin-bottom:2px;padding:3px 8px;border-radius:8px;background:#fff;color:#111;font-size:10px;font-weight:700;opacity:0;pointer-events:none;transition:opacity .12s ease;font-variant-numeric:tabular-nums}
  .tip.show{opacity:1}

  .time{display:flex;justify-content:space-between;font-size:10.5px;color:var(--muted);margin-bottom:8px;font-weight:500;font-variant-numeric:tabular-nums}
  .status{text-align:center;font-size:10px;color:#ff8a80;margin:0 0 8px;min-height:12px}
  .status.info{color:var(--muted)}
  .status:empty{display:none}

  /* Kontrol ala Spotify: ikon polos, aktif = hijau + titik bawah; play putih ikon hitam */
  .controls{display:flex;align-items:center;justify-content:space-between;padding:0 4px;margin-bottom:10px}
  .ctrl{position:relative;background:none;border:none;width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.88);cursor:pointer;font-size:11px;font-weight:800;transition:color .2s ease,transform .15s ease}
  .ctrl:active{transform:scale(.9)}
  .ctrl.active{color:var(--green)}
  .ctrl.active::after{content:'';position:absolute;left:50%;bottom:3px;width:3px;height:3px;margin-left:-1.5px;border-radius:50%;background:currentColor}
  .ctrl svg{width:22px;height:22px;fill:currentColor}
  .play{position:relative;width:56px;height:56px;border-radius:50%;background:#fff;border:none;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 22px rgba(0,0,0,.55);cursor:pointer;transition:transform .15s ease}
  .play:active{transform:scale(.93)}
  .play::after{content:'';position:absolute;inset:-5px;border-radius:50%;border:2px solid var(--green);opacity:0;pointer-events:none}
  .frame.on .play::after{animation:ring 1.8s ease-out infinite}
  @keyframes ring{from{transform:scale(.95);opacity:.55}to{transform:scale(1.5);opacity:0}}
  .play svg.i{position:relative;width:26px;height:26px;fill:#000}
  .prog{position:absolute;left:-10px;top:-10px;width:76px;height:76px;transform:rotate(-90deg);pointer-events:none}
  .prog circle{fill:none;stroke-width:2.5}
  .prog .rt{stroke:rgba(255,255,255,.16)}
  .prog .rp{stroke:var(--green);stroke-linecap:round;stroke-dasharray:207.35;stroke-dashoffset:207.35;transition:stroke-dashoffset .3s linear}

  /* Volume ala desktop Spotify: garis hijau + thumb putih */
  .vol{display:flex;align-items:center;gap:10px;margin:0 4px 8px}
  .vbtn{flex:none;width:30px;height:30px;border-radius:50%;background:none;border:none;color:var(--muted);display:flex;align-items:center;justify-content:center;cursor:pointer;transition:color .2s ease}
  .vbtn.active{color:var(--green)}
  .vbtn svg{width:17px;height:17px;fill:currentColor}
  .vol input{-webkit-appearance:none;appearance:none;flex:1;height:4px;border-radius:4px;background:linear-gradient(90deg,var(--green) var(--v,100%),rgba(255,255,255,.18) var(--v,100%));outline:none;cursor:pointer}
  .vol input::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;border-radius:50%;background:#fff;box-shadow:0 0 6px var(--glow)}
  .vol input::-moz-range-thumb{width:12px;height:12px;border:none;border-radius:50%;background:#fff}

  /* Dock bawah ala Spotify: perangkat - bagikan - antrean (dekoratif) */
  .dock{display:flex;align-items:center;justify-content:space-between;margin:2px 6px 6px}
  .dock svg{width:18px;height:18px;fill:rgba(255,255,255,.62)}
  .tag{text-align:center;font-size:9px;letter-spacing:2.6px;color:rgba(255,255,255,.32);font-weight:700}

  @media (prefers-reduced-motion:reduce){.aurora b,.vinyl,.spin,.notes i,.mini i,.bg{animation:none!important}}
</style>

  <div class="wrap">
    <div class="frame" id="frame">
      <div class="spin"></div>
      <div class="player" id="player">
        <img class="bg" src="${safeBg}" alt="">
        <div class="aurora"><b></b><b></b><b></b></div>
        <div class="veil"></div>
        <canvas class="fx" id="fx"></canvas>
        <div class="content">
          <div class="top">
            <svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
            <div class="headmid">
              <div class="headfrom">Playing from</div>
              <div class="headbot">${safeBot}</div>
            </div>
            <button class="fxbtn" id="fxBtn">FX</button>
          </div>

          <div class="brand">
            <svg class="logo" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="var(--green)"/><g transform="translate(5 5) scale(.58)"><path fill="#0a0a0a" d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></g></svg>
            <span class="mini"><i></i><i></i><i></i></span>
            <span>Memutar sekarang</span>
          </div>

          <div class="stage">
            <div class="halo" id="halo"></div>
            <div class="vslide"><div class="vinyl"><img class="vlabel" id="vlabel" alt=""><i class="hole"></i></div></div>
            <div class="tilt" id="tilt">
              <div class="poster" id="poster">
                <img class="pbg" src="${safeBg}" alt="">
                <img class="pfg" id="cover" src="${safeImg}" alt="cover">
                <div class="notes">
                  <i style="left:14%;animation-delay:0s;animation-duration:5.2s">♪</i>
                  <i style="left:32%;animation-delay:1.4s;animation-duration:6s">♫</i>
                  <i style="left:58%;animation-delay:2.6s;animation-duration:5.4s">♪</i>
                  <i style="left:76%;animation-delay:.8s;animation-duration:6.4s">♫</i>
                  <i style="left:90%;animation-delay:3.4s;animation-duration:5.8s">♪</i>
                </div>
                <span class="badge" id="badge">${safeQ}</span>
                <span class="eq"><i></i><i></i><i></i><i></i><i></i></span>
              </div>
            </div>
          </div>

          <div class="row">
            <div class="info">
              <div class="mq" id="mq"><div class="mq__track" id="mqTrack"><span>${safeTitle}</span><span class="dup">${safeTitle}</span></div></div>
              <div class="artist">${safeArtist}</div>
            </div>
            <button class="like" id="likeBtn">
              <svg viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
            </button>
          </div>

<div class="wb"><div class="tip" id="tip">0:00</div><div class="wave loading" id="wave"></div></div>
          <div class="time"><span id="cur">0:00</span><span id="dur">${safeDur}</span></div>
          <div class="controls">
            <button class="ctrl" id="speedBtn">1×</button>
            <button class="ctrl" id="rewind"><svg viewBox="0 0 24 24"><path d="M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z"/></svg></button>
            <button class="play" id="playBtn">
              <svg class="prog" viewBox="0 0 72 72"><circle class="rt" cx="36" cy="36" r="33"/><circle class="rp" id="ringP" cx="36" cy="36" r="33"/></svg>
              <svg class="i" id="iconPlay" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
              <svg class="i" id="iconPause" viewBox="0 0 24 24" style="display:none"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
            </button>
            <button class="ctrl" id="forward"><svg viewBox="0 0 24 24"><path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z"/></svg></button>
            <button class="ctrl" id="repeatBtn"><svg viewBox="0 0 24 24"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg></button>
          </div>

<div class="status info" id="status">Memuat audio…</div>

          <div class="vol">
            <button class="vbtn" id="volBtn"><svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg></button>
            <input type="range" id="vol" min="0" max="100" value="100">
          </div>

                    <div class="dock">
            <svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0-9 9v5a3 3 0 0 0 3 3h1a1 1 0 0 0 1-1v-6a1 1 0 0 0-1-1H5a7 7 0 0 1 14 0h-2a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h1a3 3 0 0 0 3-3v-5a9 9 0 0 0-9-9z"/></svg>
            <svg viewBox="0 0 24 24"><path d="M14 9V5l7 7-7 7v-4.1c-5 0-8.5 1.6-11 5.1 1-5 4-10 11-11z"/></svg>
            <svg viewBox="0 0 24 24"><path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zm14 0v-3h-2v3h-3v2h3v3h2v-3h3v-2h-3z"/></svg>
          </div>

          <div class="tag">OURIN</div>
        </div>
      </div>
    </div>
  </div>

  <audio id="a" preload="auto" autoplay data-q="${safeQ}" src="${audioSrc}"></audio>
  <script>
  (function(){
    const $ = function(id){ return document.getElementById(id); };
    const el = $('a');
    const dataUrl = el.getAttribute('src');
    const lite = el.getAttribute('data-q') || 'OPUS';
    const frame = $('frame'), player = $('player'), poster = $('poster'), tilt = $('tilt'), cover = $('cover');
    const badge = $('badge'), wave = $('wave'), tip = $('tip'), cur = $('cur'), dur = $('dur'), status = $('status');
    const playBtn = $('playBtn'), iconPlay = $('iconPlay'), iconPause = $('iconPause'), speedBtn = $('speedBtn');
    const ringP = $('ringP'), halo = $('halo'), fxBtn = $('fxBtn'), cv = $('fx');
    const RING = 207.35;
    const SPEEDS = [1, 1.25, 1.5, 0.75];

    let a = el;
    let stage = -1;
    let isPlaying = false;
    let loopOn = false;
    let rate = 1;
    let dragging = false;
    let seekTo = 0;
    let lastIdx = 0;
    let hue = 152;
    let curVol = 1;
    let preMute = 1;

    $('vlabel').src = cover.src;

    function tint(){
      try {
        const c = document.createElement('canvas');
        c.width = 16; c.height = 16;
        const g = c.getContext('2d');
        g.drawImage(cover, 0, 0, 16, 16);
        const d = g.getImageData(0, 0, 16, 16).data;
        let r = 0, gr = 0, b = 0, n = 0;
        for(let i = 0; i < d.length; i += 4){
          const mx = Math.max(d[i], d[i+1], d[i+2]), mn = Math.min(d[i], d[i+1], d[i+2]);
          if(mx - mn < 28 || mx < 60) continue;
          r += d[i]; gr += d[i+1]; b += d[i+2]; n++;
        }
        if(!n) return;
        r /= n * 255; gr /= n * 255; b /= n * 255;
        const mx = Math.max(r, gr, b), dl = mx - Math.min(r, gr, b);
        let h = 0;
        if(dl){
          if(mx === r) h = ((gr - b) / dl) % 6;
          else if(mx === gr) h = (b - r) / dl + 2;
          else h = (r - gr) / dl + 4;
        }
        h = Math.round(h * 60);
        if(h < 0) h += 360;
        hue = h;
        frame.style.setProperty('--h', String(h));
        frame.style.setProperty('--h2', String((h + 48) % 360));
        frame.style.setProperty('--h3', String((h + 308) % 360));
      } catch(e) {}
    }
    if(cover.complete) tint(); else cover.onload = tint;

    const N = 46;
    const bars = [];
    const seed = $('mqTrack').firstElementChild.textContent.split('').reduce(function(s, c){ return (s * 31 + c.charCodeAt(0)) % 9973; }, 7);
    const bpm = 78 + (seed % 52);
    for(let i = 0; i < N; i++){
      const b = document.createElement('i');
      const v = Math.abs(Math.sin(i * 0.52 + seed) * 0.6 + Math.sin(i * 0.21 + seed * 0.7) * 0.4);
      b.style.height = (20 + v * 62).toFixed(0) + '%';
      wave.appendChild(b);
      bars.push(b);
    }
    const head = document.createElement('div');
    head.className = 'head';
    wave.appendChild(head);

    function paint(pct){
      head.style.left = pct.toFixed(2) + '%';
      const idx = Math.round(pct / 100 * N);
      if(idx === lastIdx) return;
      const lo = Math.min(idx, lastIdx), hi = Math.max(idx, lastIdx);
      for(let i = lo; i < hi; i++) bars[i].classList.toggle('p', i < idx);
      lastIdx = idx;
    }

    function progress(pct){
      paint(pct);
      ringP.style.strokeDashoffset = (RING * (1 - pct / 100)).toFixed(1);
    }

    setTimeout(function(){
      const mq = $('mq'), first = $('mqTrack').firstElementChild;
      const textW = first.offsetWidth - 44;
      if(textW > 0 && mq.clientWidth > 0 && textW <= mq.clientWidth){
        mq.classList.add('static');
        return;
      }
      mq.classList.add('run');
      mq.style.setProperty('--mqd', Math.max(8, Math.round((textW > 0 ? textW + 44 : 320) / 38)) + 's');
    }, 60);

    /* ---------- efek: denyut beat, partikel, bar waveform ---------- */
    const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    let fxOn = !reduce;
    let raf = 0, lastT = 0, beat = 0, bLo = 0, bHi = -1, W = 0, H = 0;
    const cx = cv.getContext ? cv.getContext('2d') : null;
    const P = [];
    for(let i = 0; i < 18; i++){
      P.push({ x: Math.random(), y: Math.random(), r: 0.7 + Math.random() * 1.9, s: 0.4 + Math.random() * 0.9, a: Math.random() * 6.28 });
    }
    const nextFrame = window.requestAnimationFrame ? function(f){ return window.requestAnimationFrame(f); } : function(f){ return setTimeout(function(){ f(Date.now()); }, 33); };
    if(!fxOn){ fxBtn.classList.add('off'); frame.classList.add('nofx'); }

    function sizeFx(){
      const r = player.getBoundingClientRect();
      W = cv.width = Math.max(1, Math.round(r.width));
      H = cv.height = Math.max(1, Math.round(r.height));
    }

    function bounce(t, b){
      const lo = Math.max(0, lastIdx - 4), hi = Math.min(N - 1, lastIdx + 3);
      for(let i = bLo; i <= bHi; i++){ if(i < lo || i > hi) bars[i].style.transform = ''; }
      for(let i = lo; i <= hi; i++){
        const d = 1 - Math.abs(i - lastIdx + 0.5) / 5;
        const s = 1 + Math.max(0, d) * (0.18 + b * 0.55) * (0.65 + 0.35 * Math.sin(t * 9 + i * 1.7));
        bars[i].style.transform = 'scaleY(' + s.toFixed(2) + ')';
      }
      bLo = lo; bHi = hi;
    }

    function fxFrame(ts){
      raf = 0;
      if(!isPlaying || !fxOn) return;
      raf = nextFrame(fxFrame);
      if(ts - lastT < 32) return;
      lastT = ts;
      const t = ts / 1000;
      const ph = (t * bpm / 60) % 1;
      const kick = Math.exp(-ph * 6);
      const hat = Math.exp(-((ph * 2) % 1) * 9) * 0.32;
      beat += (Math.max(kick, hat) - beat) * 0.5;
      poster.style.transform = 'scale(' + (1 + beat * 0.02).toFixed(4) + ')';
      halo.style.opacity = (0.25 + beat * 0.75).toFixed(3);
      halo.style.transform = 'scale(' + (1 + beat * 0.08).toFixed(3) + ')';
      bounce(t, beat);
      if(!cx || !W || !H) return;
      cx.clearRect(0, 0, W, H);
      cx.globalCompositeOperation = 'lighter';
      for(let i = 0; i < P.length; i++){
        const p = P[i];
        p.y -= (p.s * 0.0022) + (beat * p.s * 0.0035);
        if(p.y < -0.05){ p.y = 1.05; p.x = Math.random(); }
        const px = (p.x + Math.sin(t * 0.6 + p.a) * 0.025) * W;
        const py = p.y * H;
        const fade = Math.min(1, p.y * 3, (1.05 - p.y) * 3);
        const al = Math.max(0, (0.18 + beat * 0.5) * fade);
        cx.fillStyle = 'hsla(' + hue + ',92%,76%,' + al.toFixed(3) + ')';
        cx.beginPath();
        cx.arc(px, py, p.r * (1 + beat * 0.7), 0, 6.2832);
        cx.fill();
      }
    }

    function fxStart(){
      if(!fxOn || raf) return;
      sizeFx();
      raf = nextFrame(fxFrame);
    }

    function fxStop(){
      if(raf && window.cancelAnimationFrame) window.cancelAnimationFrame(raf);
      raf = 0;
      beat = 0;
      poster.style.transform = '';
      halo.style.opacity = '';
      halo.style.transform = '';
      for(let i = bLo; i <= bHi; i++) bars[i].style.transform = '';
      bLo = 0; bHi = -1;
      if(cx && W && H) cx.clearRect(0, 0, W, H);
    }

    fxBtn.onclick = function(){
      fxOn = !fxOn;
      fxBtn.classList.toggle('off', !fxOn);
      frame.classList.toggle('nofx', !fxOn);
      if(fxOn){ if(isPlaying) fxStart(); } else fxStop();
    };

    function setPlayState(p){
      isPlaying = p;
      iconPlay.style.display = p ? 'none' : 'block';
      iconPause.style.display = p ? 'block' : 'none';
      frame.classList.toggle('on', p);
      if(p) fxStart(); else fxStop();
    }
    setPlayState(false);

    function fmt(s){
      if(!Number.isFinite(s)) return '0:00';
      const m = Math.floor(s / 60), sec = Math.floor(s % 60);
      return m + ':' + String(sec).padStart(2, '0');
    }

    function updateProgress(){
      if(dragging || !Number.isFinite(a.duration) || !a.duration) return;
      progress((a.currentTime / a.duration) * 100);
      cur.textContent = fmt(a.currentTime);
    }

    function showError(msg){
      status.className = 'status';
      status.textContent = msg;
      wave.classList.remove('loading');
      setPlayState(false);
    }

    function bytes(){
      const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
      const u = new Uint8Array(bin.length);
      for(let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return u;
    }

    function decode(ctx, ab){
      return new Promise(function(res, rej){
        const p = ctx.decodeAudioData(ab, res, rej);
        if(p && p.then) p.then(res, rej);
      });
    }

    function webAudio(){
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if(!Ctx) throw new Error('WebAudio tidak tersedia');
      const ctx = new Ctx();
      const gain = ctx.createGain();
      gain.connect(ctx.destination);
      let buf = null, node = null, t0 = 0, off = 0, run = false, tick = 0, spd = 1;

      const w = {
        paused: true,
        ended: false,
        loop: false,
        get duration(){ return buf ? buf.duration : NaN; },
        get currentTime(){ return run ? Math.min(buf.duration, off + (ctx.currentTime - t0) * spd) : off; },
        set currentTime(v){
          if(!buf) return;
          const was = run;
          halt();
          off = Math.max(0, Math.min(buf.duration, v));
          if(was) go();
        },
        get volume(){ return gain.gain.value; },
        set volume(v){ gain.gain.value = v; },
        get playbackRate(){ return spd; },
        set playbackRate(v){
          if(run){
            off = w.currentTime;
            t0 = ctx.currentTime;
            node.playbackRate.value = v;
          }
          spd = v;
        },
        play: function(){
          return ctx.resume().then(function(){
            if(!buf) throw new Error('audio belum siap');
            if(!run) go();
          });
        },
        pause: function(){
          if(!run) return;
          off = w.currentTime;
          halt();
          if(w.onpause) w.onpause();
        },
        load: function(){
          return decode(ctx, bytes().buffer).then(function(b){
            buf = b;
            if(w.onloadedmetadata) w.onloadedmetadata();
          });
        }
      };

      function halt(){
        run = false;
        w.paused = true;
        clearInterval(tick);
        if(node){
          node.onended = null;
          try { node.stop(); } catch(e) {}
          try { node.disconnect(); } catch(e) {}
          node = null;
        }
      }

      function go(){
        node = ctx.createBufferSource();
        node.buffer = buf;
        node.playbackRate.value = spd;
        node.connect(gain);
        node.onended = function(){
          halt();
          off = 0;
          if(w.loop){ go(); return; }
          w.ended = true;
          if(w.onended) w.onended();
        };
        w.ended = false;
        w.paused = false;
        run = true;
        t0 = ctx.currentTime;
        node.start(0, off);
        tick = setInterval(function(){ if(w.ontimeupdate) w.ontimeupdate(); }, 250);
        if(w.onplay) w.onplay();
      }

      return w;
    }

    function tryPlay(){
      a.play().then(function(){ setPlayState(true); }).catch(function(){ setPlayState(false); });
    }

    function bind(x){
      x.onloadedmetadata = function(){
        if(Number.isFinite(x.duration)) dur.textContent = fmt(x.duration);
        wave.classList.remove('loading');
        status.className = 'status';
        status.textContent = '';
        tryPlay();
      };
      x.ontimeupdate = updateProgress;
      x.onplay = function(){ setPlayState(true); };
      x.onpause = function(){ if(!x.ended) setPlayState(false); };
      x.onended = function(){
        setPlayState(false);
        progress(0);
        cur.textContent = '0:00';
      };
    }

    const chain = [];
    chain.push({ label: lite });
    chain.push({ label: lite, run: function(){ el.src = URL.createObjectURL(new Blob([bytes()], { type: 'audio/ogg' })); el.load(); } });
    chain.push({ label: lite, run: function(){
      a = webAudio();
      a.volume = curVol;
      a.loop = loopOn;
      a.playbackRate = rate;
      bind(a);
      a.load().catch(function(e){ showError('Audio gagal dimuat: ' + ((e && e.message) || e)); });
    } });

    function begin(i){
      stage = i;
      badge.textContent = chain[i].label;
      if(i > 0){
        try { chain[i].run(); } catch(e) { next(i); return; }
      }
      setTimeout(function(){
        if(stage === i && a === el && el.readyState === 0) next(i);
      }, 3500);
    }

    function next(from){
      if(from !== stage) return;
      if(stage + 1 < chain.length) begin(stage + 1);
      else showError('Audio gagal dimuat');
    }

    bind(el);
    el.onerror = function(){ next(stage); };
    begin(0);
    if(el.error) next(0);

    playBtn.onclick = async function(){
      const s = stage;
      try {
        if(a.paused){
          await a.play();
          setPlayState(true);
        } else {
          a.pause();
          setPlayState(false);
        }
      } catch(e) {
        if(a === el && e && e.name !== 'NotAllowedError') next(s);
      }
    };

    function ripple(e){
      const r = poster.getBoundingClientRect();
      const s = document.createElement('i');
      s.className = 'rip';
      s.style.left = ((e.clientX || 0) - r.left) + 'px';
      s.style.top = ((e.clientY || 0) - r.top) + 'px';
      poster.appendChild(s);
      setTimeout(function(n){ n.remove(); }, 720, s);
    }
    poster.onclick = function(e){ ripple(e); playBtn.onclick(); };

    $('rewind').onclick = function(){
      if(Number.isFinite(a.duration)){ a.currentTime = Math.max(0, a.currentTime - 10); updateProgress(); }
    };
    $('forward').onclick = function(){
      if(Number.isFinite(a.duration)){ a.currentTime = Math.min(a.duration, a.currentTime + 10); updateProgress(); }
    };

    function preview(e){
      const r = wave.getBoundingClientRect();
      const p = Math.max(0, Math.min((e.clientX - r.left) / r.width, 1));
      const t = fmt(p * a.duration);
      progress(p * 100);
      cur.textContent = t;
      tip.textContent = t;
      tip.style.left = Math.max(9, Math.min(91, p * 100)) + '%';
      tip.classList.add('show');
      return p;
    }
    wave.onpointerdown = function(e){
      if(!Number.isFinite(a.duration)) return;
      dragging = true;
      try { wave.setPointerCapture(e.pointerId); } catch(x) {}
      seekTo = preview(e);
    };
    wave.onpointermove = function(e){ if(dragging) seekTo = preview(e); };
    function endDrag(){
      if(!dragging) return;
      dragging = false;
      tip.classList.remove('show');
      a.currentTime = seekTo * a.duration;
      updateProgress();
    }
    wave.onpointerup = endDrag;
    wave.onpointercancel = endDrag;

    speedBtn.onclick = function(){
      rate = SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length];
      el.defaultPlaybackRate = rate;
      a.playbackRate = rate;
      speedBtn.textContent = rate + '×';
      speedBtn.classList.toggle('active', rate !== 1);
    };

    $('repeatBtn').onclick = function(){
      loopOn = !loopOn;
      a.loop = loopOn;
      this.classList.toggle('active', loopOn);
    };

    tilt.onpointermove = function(e){
      const r = tilt.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      tilt.style.transform = 'perspective(700px) rotateX(' + (-y * 10).toFixed(1) + 'deg) rotateY(' + (x * 12).toFixed(1) + 'deg)';
    };
    tilt.onpointerleave = tilt.onpointerup = tilt.onpointercancel = function(){ tilt.style.transform = ''; };

    const vol = $('vol'), volBtn = $('volBtn');
    function setVol(v){
      curVol = Math.max(0, Math.min(1, v));
      try { el.volume = curVol; } catch(e) {}
      try { a.volume = curVol; } catch(e) {}
      vol.value = Math.round(curVol * 100);
      vol.style.setProperty('--v', Math.round(curVol * 100) + '%');
      volBtn.classList.toggle('active', curVol === 0);
    }
    vol.oninput = function(){ setVol(vol.value / 100); if(curVol > 0) preMute = curVol; };
    volBtn.onclick = function(){
      if(curVol > 0){ preMute = curVol; setVol(0); } else setVol(preMute || 1);
    };

    $('likeBtn').onclick = function(){
      const on = this.classList.toggle('liked');
      if(!on) return;
      for(let i = 0; i < 6; i++){
        const h = document.createElement('b');
        h.className = 'h';
        h.textContent = '♥';
        h.style.setProperty('--dx', (Math.random() * 44 - 22).toFixed(0) + 'px');
        h.style.setProperty('--dy', (-18 - Math.random() * 26).toFixed(0) + 'px');
        this.appendChild(h);
        setTimeout(function(n){ n.remove(); }, 800, h);
      }
    };
  })()
  </script>`;
}

function richSection(html) {
  return {
    view_model: {
      __typename: 'GenAISingleLayoutViewModel',
      primitive: { __typename: 'GenAIaeacdsnwHtmlPrimitive', trusted_sources: [], payload: html }
    }
  };
}

/**
 * Deteksi magic bytes audio dari sumber mana pun supaya file HQ terkirim
 * dengan mimetype & ekstensi yang benar (beberapa client WhatsApp gagal
 * memutar audio yang salah mimetype).
 */
function sniffAudioMeta(buf) {
  if (Buffer.isBuffer(buf) && buf.length > 12 && buf.toString('latin1', 4, 8) === 'ftyp') {
    return { mimetype: 'audio/mp4', ext: 'm4a' };
  }
  if (Buffer.isBuffer(buf) && buf.length > 3) {
    const head = buf.toString('latin1', 0, 3);
    if (head === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) {
      return { mimetype: 'audio/mpeg', ext: 'mp3' };
    }
    if (buf.toString('hex', 0, 4) === '1a45dfa3') {
      return { mimetype: 'audio/webm', ext: 'webm' };
    }
    if (buf.toString('latin1', 0, 4) === 'OggS') {
      return { mimetype: 'audio/ogg', ext: 'ogg' };
    }
  }
  return { mimetype: 'audio/mpeg', ext: 'mp3' };
}

async function relayRich(conn, jid, html, title) {
  const messageId = randomUUID();
  const unifiedData = JSON.stringify({ response_id: messageId, sections: [richSection(html)] });
  const content = {
    messageContextInfo: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      botMetadata: { messageDisclaimerText: '', botResponseId: messageId }
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          submessages: [{ messageType: 2, messageText: `🎵 ${title}` }],
          unifiedResponse: { data: Buffer.from(unifiedData).toString('base64') },
          contextInfo: {
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' },
            forwardOrigin: 4
          }
        }
      }
    }
  };

  await conn.relayMessage(jid, content, { messageId });
  // FIX #2: protocolMessage harus dibungkus botForwardedMessage.message —
  // bentuk yang sama dengan MB.js AIRich.buildEdit() agar edit dieksekusi WA.
  await conn.relayMessage(jid, {
    botForwardedMessage: {
      message: {
        protocolMessage: {
          key: { remoteJid: jid, fromMe: true, id: messageId },
          type: 14,
          editedMessage: content,
          timestampMs: Date.now()
        }
      }
    }
  }, { messageId: randomUUID() });
}

/**
 * Placeholder dikirim LANGSUNG saat command masuk (paralel dengan proses unduh),
 * jadi saat HTML selesai dibuat tinggal 1x edit tanpa menunggu apa pun lagi.
 */
function openPlaceholder(conn, m, label) {
  const short = String(label).slice(0, 60);
  return Promise.resolve()
    .then(() => conn.sendAIRich(m.chat, (r) => r.addText(`🎧 Menyiapkan *${short}*…`), { quoted: m, bypassDownload: true }))
    .then((sent) => (sent?.key?.id ? sent : null))
    .catch(() => null);
}

async function dropPlaceholder(conn, m, sent) {
  if (sent?.key) await conn.sendMessage(m.chat, { delete: sent.key }).catch(() => {});
}

async function deliverPlayer(conn, m, html, title, sent) {
  if (sent?.key?.id) {
    try {
      const rich = new conn.builders.AIRich(conn);
      rich.setTitle(`🎵 ${title}`);
      rich.addSection(richSection(html));
      await rich.sendEdit(m.chat, sent.key.id);
      return;
    } catch (e) {
      console.error('[PLAY2] edit placeholder gagal, kirim langsung:', e?.message || e);
      await dropPlaceholder(conn, m, sent);
    }
  }

  try {
    await conn.sendAIRich(m.chat, (r) => {
      r.setTitle(`🎵 ${title}`);
      r.addSection(richSection(html));
    }, { quoted: m });
  } catch (err) {
    console.error('[PLAY2] sendAIRich gagal, pakai relay:', err?.message || err);
    await relayRich(conn, m.chat, html, title);
  }
}

// (fetchAudio lama dihapus — digantikan resolveAudio multi-source di atas)

async function handler(m, { sock }) {
  const conn = sock || m.conn;
  attachRich(conn); // GetoDeluxe: pasang conn.sendAIRich + conn.builders.AIRich (MB.js)
  const raw = m.text?.trim() || '';
  const hqMode = /^hq\s+/i.test(raw);
  const query = hqMode ? raw.replace(/^hq\s+/i, '').trim() : raw;
  if (!query) return m.reply(`Contoh:\n\`${m.prefix || '.'}play2 serana\`\n\`${m.prefix || '.'}play2 hq serana\``);

  const react = (e) => Promise.resolve().then(() => m.react(e)).catch(() => {});
  react('🎧');
  const pending = openPlaceholder(conn, m, query);

  try {
    // v7 — METODE SPOTIFY UTAMA:
    //  · query teks → cari di Spotify (izuka/nexray dibalapkan)
    //  · URL YouTube → judul via oEmbed → cari di Spotify
    //  · yts + jalur YouTube (InnerTube/Cobalt/SaveTube) hanya fallback
    let url = null, videoId = null, spotify = null;
    if (extractVideoId(query)) {
      url = query;
      videoId = extractVideoId(url);
    } else {
      try { spotify = await spotifySearch(query); } catch (e) { console.error('[PLAY2] spotify search:', e.message); }
    }
    if (url && !spotify) {
      // URL YouTube: coba dapatkan judul via oEmbed utk pencarian Spotify
      try {
        const oe = await httpsRequest(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`, { timeoutMs: 10000 });
        const t = JSON.parse(oe.buf.toString('utf8'));
        if (t?.title) { try { spotify = await spotifySearch(t.title); } catch (e) { console.error('[PLAY2] spotify search (oembed):', e.message); } }
      } catch {}
    }
    if (!url) {
      // siapkan videoId sbg fallback jalur YouTube (boleh gagal — bukan fatal)
      try {
        const s = await yts(query);
        if (s?.videos?.length) { url = s.videos[0].url; videoId = extractVideoId(url); }
      } catch {}
    }

    // cover: pakai cover album Spotify bila ada, selain itu thumbnail YouTube
    const coverUrl = spotify?.thumb || (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null);
    const pCover = coverUrl ? getCover(videoId, coverUrl) : Promise.resolve({ image: Buffer.alloc(0), bg: Buffer.alloc(0) });
    const pAudio = resolveAudio(url, videoId, spotify);
    pCover.catch(() => {});
    pAudio.catch(() => {});

    // metadata video via yt-search (fallback) — jika gagal jangan buntu,
    // sumber audio membawa title/durasi sendiri
    let vid = null;
    try { if (videoId) vid = await yts({ videoId }); } catch {}

    const seconds = Number(vid?.seconds) || spotify?.seconds || 240;
    const budgetKbps = (PROFILE.bytes * 8) / seconds / 1000;
    if (budgetKbps < FFMPEG_MIN_KBPS) {
      throw new Error(`Durasi terlalu panjang (maks ${Math.floor(PROFILE.bytes * 8 / (FFMPEG_MIN_KBPS * 1000) / 60)} menit)`);
    }

    const [{ image: thumb, bg }, audioRes] = await Promise.all([pCover, pAudio]);
    const orig = audioRes.buf;
    const secs = audioRes.seconds > 0 ? audioRes.seconds : seconds;
    const imageSrc = thumb.length ? `data:image/jpeg;base64,${thumb.toString('base64')}` : '';
    const bgSrc = bg.length ? `data:image/jpeg;base64,${bg.toString('base64')}` : '';

    const comp = await encodeToBudget(orig, secs, PROFILE);
    const audioSrc = `data:audio/ogg;base64,${comp.toString('base64')}`;
    const kbps = Math.round((comp.length * 8) / secs / 1000);

    const title = audioRes.title || vid?.title || query;
    const html = createMusicPlayer({
      title,
      artist: audioRes.author || vid?.author?.name || 'Spotify',
      duration: fmtDur(audioRes.seconds) || vid?.timestamp || '0:00',
      audioSrc,
      imageSrc,
      bgSrc,
      botName: config.bot?.name || 'Ourin-AI',
      qualityLabel: `OPUS ${kbps}K`
    });

    const sent = await pending;
    await deliverPlayer(conn, m, html, title, sent);
    react('✅');

    if (hqMode) {
      // FIX #3: kegagalan kirim file HQ tidak boleh dianggap gagal total
      // (player HTML-nya sudah terkirim).
      try {
        const meta = sniffAudioMeta(orig);
        await conn.sendMessage(m.chat, { audio: orig, mimetype: meta.mimetype, fileName: `${title}.${meta.ext}` }, { quoted: m });
      } catch (hqErr) {
        console.error('[PLAY2] kirim file HQ gagal:', hqErr?.message || hqErr);
      }
    }
  } catch (e) {
    console.error('[PLAY2 Error]', e);
    await dropPlaceholder(conn, m, await pending);
    react('❌');
    // FIX #3: await reply agar tidak unhandled rejection & pesan tidak terpotong
    await m.reply(`❌ ${String(e?.message || e).slice(0, 300)}`).catch(() => {});
  }
}

export { pluginConfig as config, handler };
// di-export untuk keperluan diagnosa/uji — tidak dipakai loader plugin
export { resolveAudio, isValidAudio, sourceCobalt, sourceInnerTube, resolveViaDoh, spotifySearch, sourceSpotify, sourceSpotifyPreview };
