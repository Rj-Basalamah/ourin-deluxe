/*
 * ourin-viewonce.js
 *
 * Menyimpan media view-once ke disk SAAT PESAN MASUK, supaya plugin `.rvo`
 * bisa membukanya belakangan.
 *
 * Kenapa perlu: ketika seseorang me-reply pesan view-once, WhatsApp hanya
 * menyertakan "kutipan" tanpa mediaKey, dan media aslinya cepat hangus di
 * server. Satu-satunya cara andal adalah mengunduh media itu begitu pesan
 * aslinya sampai ke bot.
 *
 * Dipakai oleh: plugins/tools/rvo.js  (getVoCache)
 * Dipasang di : src/connection.js     (initViewOnceCache(sock))
 *
 * Pengaturan opsional lewat environment variable:
 *   VO_CACHE_TTL_HOURS  lama simpan di disk (default 12 jam)
 *   VO_CACHE_MAX_FILES  maksimal jumlah item tersimpan (default 300)
 *   VO_CACHE_MAX_MB     batas ukuran satu media (default 64 MB)
 */

import fs from "node:fs";
import path from "node:path";
import * as baileys from "ourin";
import { logger } from "./ourin-logger.js";

const { downloadContentFromMessage, downloadMediaMessage } = baileys;

const num = (v, def) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : def);

const CACHE_DIR = path.join(process.cwd(), "storage", "viewonce");
const TTL_MS = num(process.env.VO_CACHE_TTL_HOURS, 12) * 60 * 60 * 1000;
const MAX_FILES = num(process.env.VO_CACHE_MAX_FILES, 300);
const MAX_BYTES = num(process.env.VO_CACHE_MAX_MB, 64) * 1024 * 1024;
const CLEANUP_EVERY_MS = 30 * 60 * 1000;

const VIEW_ONCE_KEYS = [
  "viewOnceMessage",
  "viewOnceMessageV2",
  "viewOnceMessageV2Extension",
  "viewOnceMessageV3",
];
const WRAPPER_KEYS = [
  "ephemeralMessage",
  "documentWithCaptionMessage",
  "deviceSentMessage",
  "editedMessage",
];
const NOT_CONTENT = new Set([
  "senderKeyDistributionMessage",
  "messageContextInfo",
  "protocolMessage",
]);
// tipe pesan -> jenis kunci HKDF untuk dekripsi media
const MEDIA_KIND = {
  imageMessage: "image",
  videoMessage: "video",
  ptvMessage: "video",
  audioMessage: "audio",
  stickerMessage: "sticker",
  documentMessage: "document",
};

const silentLogger = {
  level: "silent",
  info() {},
  error() {},
  warn() {},
  debug() {},
  trace() {},
  child() {
    return silentLogger;
  },
};

const inflight = new Set();
const boundSockets = new WeakSet();
let cleanupTimer = null;

const safeId = (id) => String(id).replace(/[^\w.-]/g, "_").slice(0, 120);
const basePath = (id) => path.join(CACHE_DIR, safeId(id));

function removeEntry(base) {
  for (const ext of [".json", ".bin"]) {
    try {
      fs.unlinkSync(base + ext);
    } catch {}
  }
}

/** Kupas pembungkus (view-once, ephemeral, dll) dan kembalikan isi pesannya. */
function unwrap(message) {
  let cur = message;
  let isViewOnce = false;

  for (let i = 0; i < 10 && cur && typeof cur === "object"; i++) {
    const vo = VIEW_ONCE_KEYS.find((k) => cur[k]?.message);
    if (vo) {
      isViewOnce = true;
      cur = cur[vo].message;
      continue;
    }
    const wrap = WRAPPER_KEYS.find((k) => cur[k]?.message);
    if (wrap) {
      cur = cur[wrap].message;
      continue;
    }
    break;
  }

  if (!cur || typeof cur !== "object") return null;

  const type = Object.keys(cur).find((k) => k.endsWith("Message") && !NOT_CONTENT.has(k));
  if (!type) return null;

  const body = cur[type];
  if (body && typeof body === "object" && body.viewOnce === true) isViewOnce = true;

  return { type, body, isViewOnce };
}

function lengthOf(body) {
  const len = body?.fileLength;
  if (len && typeof len.toNumber === "function") return len.toNumber();
  return Number(len || 0);
}

async function downloadBuffer(sock, msg, type, body) {
  const kind = MEDIA_KIND[type];

  try {
    const stream = await downloadContentFromMessage(body, kind);
    const chunks = [];
    let total = 0;
    for await (const chunk of stream) {
      total += chunk.length;
      if (total > MAX_BYTES) throw new Error("media melebihi batas ukuran cache");
      chunks.push(chunk);
    }
    const buf = Buffer.concat(chunks);
    if (buf.length > 0) return buf;
  } catch (err) {
    if (/batas ukuran/.test(err?.message || "")) throw err;
  }

  // cadangan: jalur downloadMediaMessage (sekaligus mencoba reupload bila URL hangus)
  const target = type === "ptvMessage" ? "videoMessage" : type;
  const buf = await downloadMediaMessage(
    { key: msg.key, message: { [target]: body } },
    "buffer",
    {},
    { logger: silentLogger, reuploadRequest: sock?.updateMediaMessage },
  );
  if (Buffer.isBuffer(buf) && buf.length > 0) return buf;
  throw new Error("hasil unduhan kosong");
}

async function cacheOne(sock, msg) {
  const id = msg?.key?.id;
  if (!id || msg.key.fromMe || !msg.message) return;

  const info = unwrap(msg.message);
  if (!info?.isViewOnce) return;

  const base = basePath(id);
  if (inflight.has(id) || fs.existsSync(base + ".json")) return;

  const { type, body } = info;
  const chat = msg.key.remoteJid || "";
  const sender = msg.key.participant || chat;

  // view-once berisi teks (jarang, tapi ada)
  if (type === "extendedTextMessage" || type === "conversation") {
    const text = type === "conversation" ? body : body?.text || "";
    if (!text) return;
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(
      base + ".json",
      JSON.stringify({ id, chat, sender, mediaType: "text", text, savedAt: Date.now() }),
    );
    return;
  }

  const kind = MEDIA_KIND[type];
  if (!kind) return; // mis. interactiveMessage buatan plugin lain: abaikan

  const hasKeys = Boolean(body?.mediaKey?.length && (body.directPath || body.url));
  if (!hasKeys) {
    // WhatsApp hanya mengirim "stub" tanpa isi ke perangkat ini.
    logger.warn(
      "viewonce",
      `view-once ${id} tanpa mediaKey (WA tidak mengirim isi media ke perangkat ini)`,
    );
    return;
  }

  if (lengthOf(body) > MAX_BYTES) {
    logger.warn("viewonce", `view-once ${id} dilewati: ukuran terlalu besar`);
    return;
  }

  inflight.add(id);
  try {
    const buf = await downloadBuffer(sock, msg, type, body);
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(base + ".bin", buf);
    // .json ditulis terakhir: entri baru dianggap valid hanya kalau sudah lengkap
    fs.writeFileSync(
      base + ".json",
      JSON.stringify({
        id,
        chat,
        sender,
        mediaType: kind,
        mimetype: body.mimetype || "",
        caption: body.caption || "",
        fileName: body.fileName || "",
        ptt: Boolean(body.ptt),
        size: buf.length,
        savedAt: Date.now(),
      }),
    );
    logger.info("viewonce", `view-once ${kind} tersimpan (${Math.round(buf.length / 1024)} KB)`);
  } catch (err) {
    removeEntry(base);
    logger.warn("viewonce", `gagal menyimpan view-once ${id}: ${err?.message || err}`);
  } finally {
    inflight.delete(id);
  }
}

/**
 * Ambil cache view-once berdasarkan ID pesan aslinya (stanzaId).
 * Sinkron, mengembalikan null kalau tidak ada / sudah kedaluwarsa.
 * Bentuk hasil: { mediaType, buffer, caption, text, mimetype, fileName, ptt, ... }
 */
export function getVoCache(id) {
  if (!id) return null;
  const base = basePath(id);
  try {
    const metaPath = base + ".json";
    if (!fs.existsSync(metaPath)) return null;

    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    if (Date.now() - (meta.savedAt || 0) > TTL_MS) {
      removeEntry(base);
      return null;
    }
    if (meta.mediaType === "text") return meta;

    const binPath = base + ".bin";
    if (!fs.existsSync(binPath)) return null;
    return { ...meta, buffer: fs.readFileSync(binPath) };
  } catch {
    return null;
  }
}

/** Hapus cache yang kedaluwarsa dan batasi jumlah total. */
export function cleanupViewOnceCache() {
  try {
    if (!fs.existsSync(CACHE_DIR)) return;
    const now = Date.now();
    const files = fs.readdirSync(CACHE_DIR);

    const entries = files
      .filter((f) => f.endsWith(".json"))
      .map((f) => {
        const p = path.join(CACHE_DIR, f);
        try {
          return { base: p.slice(0, -5), mtime: fs.statSync(p).mtimeMs };
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => a.mtime - b.mtime);

    const alive = [];
    for (const e of entries) {
      if (now - e.mtime > TTL_MS) removeEntry(e.base);
      else alive.push(e);
    }
    while (alive.length > MAX_FILES) removeEntry(alive.shift().base);

    // sisa .bin tanpa .json (unduhan yang terputus)
    for (const f of files) {
      if (!f.endsWith(".bin")) continue;
      const p = path.join(CACHE_DIR, f);
      if (fs.existsSync(p.slice(0, -4) + ".json")) continue;
      try {
        if (now - fs.statSync(p).mtimeMs > 60 * 60 * 1000) fs.unlinkSync(p);
      } catch {}
    }
  } catch {}
}

/**
 * Pasang pendengar pesan masuk pada socket. Aman dipanggil berulang
 * (per socket hanya terpasang sekali). Panggil setiap makeWASocket().
 */
export function initViewOnceCache(sock) {
  if (!sock?.ev || boundSockets.has(sock)) return;
  boundSockets.add(sock);

  sock.ev.on("messages.upsert", ({ messages }) => {
    for (const msg of messages || []) {
      cacheOne(sock, msg).catch((err) =>
        logger.warn("viewonce", `cache error: ${err?.message || err}`),
      );
    }
  });

  // sambungkan juga hook milik rvo.js (store pesan mentah + snapshot proto)
  try {
    globalThis.__rvoBindSocket?.(sock);
  } catch {}

  // laporan status patch rvo.js, supaya terlihat jelas di log saat boot
  const st = globalThis.__rvoPatchStatus;
  if (st) {
    logger.info(
      "viewonce",
      `patch ClientPayload.encode: ${st.encode ? "OK" : "GAGAL"} | Message.decode: ${st.decode ? "OK" : "GAGAL"}`,
    );
  } else {
    logger.warn("viewonce", "plugin rvo belum termuat: hook rvo tidak aktif");
  }

  cleanupViewOnceCache();
  if (!cleanupTimer) {
    cleanupTimer = setInterval(cleanupViewOnceCache, CLEANUP_EVERY_MS);
    cleanupTimer.unref?.();
  }
}

export default { getVoCache, initViewOnceCache, cleanupViewOnceCache };
