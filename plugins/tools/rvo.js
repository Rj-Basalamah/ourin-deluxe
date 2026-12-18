/*
- Name   : Read View-Once (Raw Proto Snapshot + Cross-JID Store Scanner)
- Type   : Plugin ESM (format ourin: config + handler)
- Base   : kurosaki-baileys (alias "ourin")
 note    : jangan hapus wm plis hargai, aku juga pengen terkenal 🥺
 */

/*
 Penyesuaian untuk bot Ourin Deluxe 3.5:
 - butuh src/lib/ourin-viewonce.js (cache media saat pesan masuk) -> sekarang ada
 - dipasang lewat initViewOnceCache(sock) di src/connection.js
 - spoof Android bisa dimatikan: RVO_SPOOF_ANDROID=false
 - pencarian store disesuaikan dengan bentuk store di connection.js
*/

import crypto from "node:crypto";
import * as baileys from "ourin";
import { getVoCache } from "../../src/lib/ourin-viewonce.js";

const pluginConfig = {
  name: "rvo",
  alias: ["rvo2", "vv", "vo", "readvo", "readviewonce", "readview", "openvo"],
  category: "tools",
  description: "Baca pesan sekali lihat (view once)",
  usage: ".rvo (reply pesan view once)",
  example: ".rvo",
  isOwner: false,
  isPremium: false,
  isGroup: false,
  isPrivate: false,
  cooldown: 5,
  energi: 1,
  isEnabled: true,
};

const { proto, extractMessageContent, normalizeMessageContent, downloadContentFromMessage, downloadMediaMessage } =
  baileys;

const STORE_LIMIT = 3000;
const RECENT_LIMIT = 400;
const VIEW_ONCE_KEYS = new Set([
  "viewOnceMessage",
  "viewOnceMessageV2",
  "viewOnceMessageV2Extension",
  "viewOnceMessageV3",
]);
const CONTAINER_KEYS = new Set([
  "ephemeralMessage",
  "documentWithCaptionMessage",
  "deviceSentMessage",
  "editedMessage",
  "associatedChildMessage",
  "groupStatusMessage",
  "groupStatusMessageV2",
]);
const MEDIA_TYPE_MAP = {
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

globalThis.__rvoMessageStore ||= new Map();
globalThis.__rvoHashStore ||= new Map();
globalThis.__rvoThumbStore ||= new Map();
globalThis.__rvoRecentList ||= [];
globalThis.__rvoBoundSocketsV5 ||= new WeakSet();

const rvoStore = globalThis.__rvoMessageStore;
const rvoHashStore = globalThis.__rvoHashStore;
const rvoThumbStore = globalThis.__rvoThumbStore;
const rvoRecentList = globalThis.__rvoRecentList;
const boundSocketsV5 = globalThis.__rvoBoundSocketsV5;

function toBuffer(val) {
  if (!val) return undefined;
  if (Buffer.isBuffer(val)) return val;
  if (val instanceof Uint8Array) return Buffer.from(val);
  if (typeof val === "string") {
    try {
      return Buffer.from(val, "base64");
    } catch {
      return undefined;
    }
  }
  if (val?.type === "Buffer" && Array.isArray(val.data)) return Buffer.from(val.data);
  if (typeof val === "object") {
    const keys = Object.keys(val);
    if (keys.length > 0 && keys.every((k) => /^\d+$/.test(k))) {
      return Buffer.from(keys.sort((a, b) => Number(a) - Number(b)).map((k) => Number(val[k])));
    }
  }
  return undefined;
}

function hashBuffer(buf) {
  const b = toBuffer(buf);
  if (!b || !b.length) return "";
  return crypto.createHash("sha1").update(b).digest("hex");
}

function cloneProtoValue(val, depth = 0) {
  if (!val || typeof val !== "object" || depth > 12) return val;
  if (Buffer.isBuffer(val)) return Buffer.from(val);
  if (val instanceof Uint8Array) return Buffer.from(val);
  if (Array.isArray(val)) return val.map((v) => cloneProtoValue(v, depth + 1));

  const out = {};
  for (const k of Object.keys(val)) {
    if (k.startsWith("$") || k === "__rvoRaw") continue;
    out[k] = cloneProtoValue(val[k], depth + 1);
  }
  return out;
}

function normalizeNode(raw) {
  if (!raw || typeof raw !== "object") return raw;
  if (typeof normalizeMessageContent === "function") {
    // ptvMessage ikut dianggap pembungkus di fork -> jangan dikupas
    if (raw.ptvMessage?.mediaKey || raw.ptvMessage?.url || raw.ptvMessage?.directPath) return raw;
    return normalizeMessageContent(raw) || raw;
  }
  return raw;
}

function unwrapViewOncePayload(rawMessage) {
  const base = rawMessage?.__rvoRaw || rawMessage;
  let cur = normalizeNode(base);
  let isViewOnce = false;
  const wrappers = [];

  for (let depth = 0; cur && typeof cur === "object" && depth < 10; depth++) {
    const voKey = Object.keys(cur).find((k) => VIEW_ONCE_KEYS.has(k));
    if (voKey && cur[voKey]?.message) {
      isViewOnce = true;
      wrappers.push(voKey);
      cur = normalizeNode(cur[voKey].message);
      continue;
    }

    const wrapKey = Object.keys(cur).find((k) => CONTAINER_KEYS.has(k));
    if (wrapKey && cur[wrapKey]?.message) {
      cur = normalizeNode(cur[wrapKey].message);
      continue;
    }

    break;
  }

  let extracted = cur;
  if (!(cur?.ptvMessage && typeof cur.ptvMessage === "object") && typeof extractMessageContent === "function") {
    extracted = extractMessageContent(cur) || cur;
  }
  if (!extracted || typeof extracted !== "object") {
    return { content: null, type: null, body: null, isViewOnce, wrappers, hasKeys: false };
  }

  if (typeof extracted.conversation === "string") {
    return { content: extracted, type: "conversation", body: extracted.conversation, isViewOnce, wrappers, hasKeys: true };
  }

  const type =
    Object.keys(extracted).find(
      (k) => k.endsWith("Message") && k !== "senderKeyDistributionMessage" && k !== "messageContextInfo",
    ) || null;

  const body = type ? extracted[type] : null;
  if (body && typeof body === "object" && body.viewOnce === true) isViewOnce = true;

  const hasKeys = Boolean(body && typeof body === "object" && body.mediaKey?.length && (body.directPath || body.url));

  return { content: extracted, type, body, isViewOnce, wrappers, hasKeys };
}

function saveRawMessage(id, key, message, timestamp = 0) {
  if (!message || typeof message !== "object") return;
  const sourceMsg = message.__rvoRaw || message;

  const probe = unwrapViewOncePayload(sourceMsg);
  if (!probe.isViewOnce && !probe.hasKeys) return;

  const cloned = cloneProtoValue(sourceMsg);
  const parsed = unwrapViewOncePayload(cloned);

  const existing = id ? rvoStore.get(id) : null;
  if (existing) {
    const existingParsed = unwrapViewOncePayload(existing.message);
    if (existingParsed.hasKeys && !parsed.hasKeys) return;
  }

  const record = {
    id: id || key?.id || null,
    key: key ? cloneProtoValue(key) : id ? { id } : null,
    message: cloned,
    parsedType: parsed.type,
    isViewOnce: parsed.isViewOnce,
    hasKeys: parsed.hasKeys,
    messageTimestamp: Number(timestamp || Math.floor(Date.now() / 1000)),
  };

  if (id) {
    rvoStore.set(id, record);
    if (rvoStore.size > STORE_LIMIT) rvoStore.delete(rvoStore.keys().next().value);
  }

  if (parsed.hasKeys) {
    const shaBuf = toBuffer(parsed.body?.fileSha256);
    if (shaBuf?.length) {
      rvoHashStore.set(shaBuf.toString("hex"), record);
      if (rvoHashStore.size > STORE_LIMIT) rvoHashStore.delete(rvoHashStore.keys().next().value);
    }

    const thumbHash = hashBuffer(parsed.body?.jpegThumbnail);
    if (thumbHash) {
      rvoThumbStore.set(thumbHash, record);
      if (rvoThumbStore.size > STORE_LIMIT) rvoThumbStore.delete(rvoThumbStore.keys().next().value);
    }

    rvoRecentList.push(record);
    if (rvoRecentList.length > RECENT_LIMIT) rvoRecentList.shift();
  }
}

globalThis.__rvoHooksV5 = {
  onClientPayload(message) {
    // Samarkan platform jadi Android supaya WA mengirim isi view once ke bot.
    // Selalu AKTIF. Untuk mematikan, tambahkan "return;" di baris ini. Butuh restart penuh (mungkin pair ulang).
    if (process.env.RVO_SPOOF_ANDROID === "false") return; // matikan: RVO_SPOOF_ANDROID=false
    if (!message?.userAgent || message.devicePairingData) return;
    const androidPlatform = proto?.ClientPayload?.UserAgent?.Platform?.ANDROID ?? 0;
    message.userAgent.platform = androidPlatform;
    message.userAgent.osVersion = message.userAgent.osVersion || "13";
    if ("webInfo" in message) delete message.webInfo;
  },
  onProtoDecode(decoded) {
    if (!decoded || typeof decoded !== "object") return;
    const parsed = unwrapViewOncePayload(decoded);
    if (parsed.type && (parsed.isViewOnce || parsed.hasKeys)) {
      const snap = cloneProtoValue(decoded);
      try {
        Object.defineProperty(decoded, "__rvoRaw", { value: snap, enumerable: false, configurable: true });
      } catch {}
      if (parsed.hasKeys) saveRawMessage(null, null, snap);
    }
  },
  onUpsert(payload) {
    const messages = payload?.messages;
    if (!Array.isArray(messages)) return;
    for (const msg of messages) {
      if (msg?.message) saveRawMessage(msg.key?.id, msg.key, msg.message, msg.messageTimestamp);
    }
  },
  onUpdate(updates) {
    if (!Array.isArray(updates)) return;
    for (const item of updates) {
      const id = item?.key?.id;
      const updatedMsg = item?.update?.message;
      if (id && updatedMsg && typeof updatedMsg === "object") saveRawMessage(id, item.key, updatedMsg);
    }
  },
};

function installGlobalPatches() {
  try {
    const CP = proto?.ClientPayload;
    if (CP && !CP.__rvoV5Patched && typeof CP.encode === "function") {
      const origEncode = CP.encode;
      CP.encode = function (message, writer) {
        try {
          globalThis.__rvoHooksV5?.onClientPayload?.(message);
        } catch {}
        return origEncode.call(this, message, writer);
      };
      CP.__rvoV5Patched = true;
    }
  } catch {}

  try {
    const M = proto?.Message;
    if (M && !M.__rvoV5DecodePatched && typeof M.decode === "function") {
      const origDecode = M.decode;
      M.decode = function (...args) {
        const decoded = origDecode.apply(this, args);
        try {
          globalThis.__rvoHooksV5?.onProtoDecode?.(decoded);
        } catch {}
        return decoded;
      };
      M.__rvoV5DecodePatched = true;
    }
  } catch {}

  globalThis.__rvoPatchStatus = {
    encode: Boolean(proto?.ClientPayload?.__rvoV5Patched),
    decode: Boolean(proto?.Message?.__rvoV5DecodePatched),
  };
}

// Dipanggil sekali per socket. Bisa juga dipanggil dari connection.js / ourin-viewonce.js (lihat export bindRvo di bawah).
function attachSocketHooks(client) {
  installGlobalPatches();
  if (!client || typeof client !== "object" || !client.ev) return;
  if (boundSocketsV5.has(client)) return;
  boundSocketsV5.add(client);

  const upsertHandler = (payload) => globalThis.__rvoHooksV5?.onUpsert?.(payload);
  const updateHandler = (updates) => globalThis.__rvoHooksV5?.onUpdate?.(updates);

  if (typeof client.ev.prependListener === "function") {
    client.ev.prependListener("messages.upsert", upsertHandler);
    client.ev.prependListener("messages.update", updateHandler);
  } else {
    client.ev.on("messages.upsert", upsertHandler);
    client.ev.on("messages.update", updateHandler);
  }
}

// Snapshot decode sudah aktif begitu plugin ini dimuat.
installGlobalPatches();
globalThis.__rvoBindSocket = attachSocketHooks;
if (global.mainSock || global.sock) {
  attachSocketHooks(global.mainSock || global.sock);
}

function findDeepContextInfo(obj, visited = new Set(), depth = 0) {
  if (!obj || typeof obj !== "object" || depth > 8 || visited.has(obj)) return null;
  visited.add(obj);

  if (obj.contextInfo && typeof obj.contextInfo === "object" && (obj.contextInfo.stanzaId || obj.contextInfo.quotedMessage)) {
    return obj.contextInfo;
  }

  for (const k of Object.keys(obj)) {
    if (k.startsWith("$") || k === "quoted" || k === "conn" || k === "sock") continue;
    const val = obj[k];
    if (val && typeof val === "object") {
      const found = findDeepContextInfo(val, visited, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

function extractContextInfo(m) {
  return (
    m?.msg?.contextInfo ||
    m?.contextInfo ||
    findDeepContextInfo(m?.message) ||
    findDeepContextInfo(m?.quoted?.fakeObj?.message) ||
    null
  );
}

function getStanzaId(m, ctx) {
  return m?.quoted?.id || m?.quoted?.key?.id || m?.quoted?.fakeObj?.key?.id || ctx?.stanzaId || "";
}

function jidVariants(jid) {
  if (!jid || typeof jid !== "string") return [];
  const [user, server] = jid.split("@");
  if (!server) return [jid];
  if (server === "g.us" || server === "broadcast" || server === "newsletter") return [jid];
  const num = user.split(":")[0];
  return [...new Set([jid, `${num}@s.whatsapp.net`, `${num}@lid`])];
}

function searchExternalStores(sock, stanzaId, jids) {
  const results = [];
  const push = (item) => {
    if (item?.message) results.push(item);
  };

  for (const jid of jids) {
    try {
      push(global.crmstore?.loadMessage?.(stanzaId, jid));
    } catch {}
    try {
      const entry = sock?.store?.messages?.get?.(jid)?.get?.(stanzaId);
      push(entry?.msg || entry); // store bot ini menyimpan msg langsung, bukan di .msg
    } catch {}
  }

  try {
    push(global.crmstore?.loadMessageById?.(stanzaId));
  } catch {}

  try {
    const all = sock?.store?.messages;
    if (all?.values) {
      for (const map of all.values()) {
        const raw = map.get(stanzaId);
        const e = raw?.msg || raw;
        if (e?.message) {
          push(e);
          break;
        }
      }
    }
  } catch {}

  return results;
}

function prepareMediaForDecrypt(mediaObj) {
  const clean = { ...mediaObj };
  const mediaKey = toBuffer(mediaObj.mediaKey);
  const fileEncSha256 = toBuffer(mediaObj.fileEncSha256);
  const fileSha256 = toBuffer(mediaObj.fileSha256);

  if (mediaKey) clean.mediaKey = mediaKey;
  if (fileEncSha256) clean.fileEncSha256 = fileEncSha256;
  if (fileSha256) clean.fileSha256 = fileSha256;

  return clean;
}

async function attemptDownloadOnce(cleanNode, hkdfType, targetProtoKey, msgKey, client) {
  try {
    const stream = await downloadContentFromMessage(cleanNode, hkdfType);
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const buf = Buffer.concat(chunks);
    if (buf.length > 0) return buf;
  } catch {}

  const syntheticMsg = {
    key: msgKey || { remoteJid: "status@broadcast", id: "rvo", fromMe: false },
    message: { [targetProtoKey]: cleanNode },
  };

  const buf = await downloadMediaMessage(
    syntheticMsg,
    "buffer",
    {},
    { logger: silentLogger, reuploadRequest: client?.updateMediaMessage },
  );
  if (Buffer.isBuffer(buf) && buf.length > 0) return buf;

  throw new Error("Buffer hasil dekripsi kosong.");
}

async function decryptMediaBuffer(mediaObj, msgType, msgKey, client) {
  const hkdfType = MEDIA_TYPE_MAP[msgType];
  if (!hkdfType) throw new Error(`Tipe media tidak didukung: ${msgType}`);

  const targetProtoKey = msgType === "ptvMessage" ? "videoMessage" : msgType;
  const cleanNode = prepareMediaForDecrypt(mediaObj);

  try {
    return await attemptDownloadOnce(cleanNode, hkdfType, targetProtoKey, msgKey, client);
  } catch (firstErr) {
    if (typeof client?.updateMediaMessage === "function" && msgKey?.id) {
      try {
        const refreshed = await client.updateMediaMessage({ key: msgKey, message: { [targetProtoKey]: cleanNode } });
        const refreshedBody = refreshed?.message?.[targetProtoKey];
        if (refreshedBody) {
          return await attemptDownloadOnce(
            prepareMediaForDecrypt(refreshedBody),
            hkdfType,
            targetProtoKey,
            msgKey,
            client,
          );
        }
      } catch {}
    }
    throw firstErr;
  }
}

function collectCandidateSources(m, sock, ctx, stanzaId) {
  const sources = [];
  const seen = new Set();

  const pushSource = (label, msgObj, keyObj = null) => {
    if (!msgObj || typeof msgObj !== "object") return;
    const rawContainer = msgObj.message ? msgObj.message : msgObj;
    const effectiveKey = keyObj || msgObj.key || null;

    if (rawContainer?.__rvoRaw && !seen.has(rawContainer.__rvoRaw)) {
      seen.add(rawContainer.__rvoRaw);
      sources.push({ label: `${label}:ProtoRaw`, message: rawContainer.__rvoRaw, key: effectiveKey });
    }
    if (rawContainer && typeof rawContainer === "object" && !seen.has(rawContainer)) {
      seen.add(rawContainer);
      sources.push({ label, message: rawContainer, key: effectiveKey });
    }
  };

  if (stanzaId) {
    const memCached = rvoStore.get(stanzaId);
    if (memCached) pushSource("RawUpsertStore", memCached.message, memCached.key);

    const chatJids = [
      ...new Set(
        [m.chat, m?.quoted?.chat, m?.quoted?.key?.remoteJid, ctx?.remoteJid, m.sender, m?.quoted?.sender].flatMap(
          jidVariants,
        ),
      ),
    ];
    for (const ext of searchExternalStores(sock, stanzaId, chatJids)) {
      pushSource("ExternalStore", ext, ext.key);
    }
  }

  const quotePreviews = [m?.quoted?.fakeObj?.message, ctx?.quotedMessage, m?.quoted?.message].filter(Boolean);

  let quotedType = null;
  for (const qp of quotePreviews) {
    const p = unwrapViewOncePayload(qp);
    if (p.type && !quotedType) quotedType = p.type;

    const shaBuf = toBuffer(p.body?.fileSha256);
    if (shaBuf?.length) {
      const byHash = rvoHashStore.get(shaBuf.toString("hex"));
      if (byHash) pushSource("ProtoHashStore", byHash.message, byHash.key);
    }

    const tHash = hashBuffer(p.body?.jpegThumbnail);
    if (tHash) {
      const byThumb = rvoThumbStore.get(tHash);
      if (byThumb) pushSource("ThumbHashStore", byThumb.message, byThumb.key);
    }
  }

  if (quotedType) {
    for (let i = rvoRecentList.length - 1; i >= 0; i--) {
      const rec = rvoRecentList[i];
      if (rec.parsedType === quotedType && rec.hasKeys) {
        if (!rec.key?.remoteJid || rec.key.remoteJid === m.chat || rec.id === stanzaId) {
          pushSource("RecentProtoBuffer", rec.message, rec.key);
          break;
        }
      }
    }
  }

  if (m?.quoted?.fakeObj?.message) {
    pushSource("QuotedFakeObj", m.quoted.fakeObj.message, m.quoted.fakeObj.key || m.quoted.key);
  }
  if (ctx?.quotedMessage) {
    pushSource("ContextQuoted", ctx.quotedMessage, m?.quoted?.fakeObj?.key || m?.quoted?.key);
  }
  if (m?.quoted?.message) {
    pushSource("QuotedMessage", m.quoted.message, m.quoted.key);
  }

  return sources;
}

function diagnose(m, stanzaId) {
  const out = [];
  try {
    const chat = m.quoted?.chat || m.chat;
    const full = stanzaId ? global.crmstore?.loadMessage?.(stanzaId, chat) || global.crmstore?.loadMessageById?.(stanzaId) : null;
    if (!full) out.push("crmstore: pesan tidak ada");
    else {
      const keys = Object.keys(full.message || {}).filter((k) => full.message[k] != null);
      out.push(`crmstore: ada, isi=[${keys.join(",") || "kosong"}]${full.messageStubType != null ? ` stubType=${full.messageStubType}` : ""}`);
    }
    const node = stanzaId ? global.crmstore?.loadNode?.(stanzaId, chat) : null;
    if (!node) out.push("node: tidak ada");
    else {
      const kids = (Array.isArray(node.content) ? node.content : []).map((c) => c.tag + (c.attrs?.type ? `(${c.attrs.type})` : ""));
      out.push(`node: [${kids.join(",") || "kosong"}]`);
    }
  } catch (e) {
    out.push(`diag error: ${e.message}`);
  }
  return out.join("\n> ");
}

const RVO_SUCCESS_TEXT = "*[READ VIEW ONCE BERHASIL ✅]*\n\nPrivasi lu gak ada apa apanya di bot ourin😎";

function formatRvoCaption(rawCaption) {
  return rawCaption ? `${RVO_SUCCESS_TEXT}\n\n\`Pesan :\`\n> ${rawCaption}` : RVO_SUCCESS_TEXT;
}

function buildPayload(type, body, buffer) {
  const caption = formatRvoCaption(body.caption || "");
  if (type === "imageMessage") return { image: buffer, caption };
  if (type === "ptvMessage") return { video: buffer, ptv: true, mimetype: body.mimetype || "video/mp4" };
  if (type === "videoMessage") return { video: buffer, caption, mimetype: body.mimetype || "video/mp4" };
  if (type === "audioMessage") {
    return { audio: buffer, mimetype: body.mimetype || "audio/ogg; codecs=opus", ptt: Boolean(body.ptt) };
  }
  if (type === "stickerMessage") return { sticker: buffer };
  return {
    document: buffer,
    mimetype: body.mimetype || "application/octet-stream",
    fileName: body.fileName || `viewonce-${Date.now()}`,
    caption,
  };
}

async function rvoHandler(m, { sock } = {}) {
  const client = sock || global.sock || global.mainSock || m.sock;
  attachSocketHooks(client);

  const ctx = extractContextInfo(m);
  const stanzaId = getStanzaId(m, ctx);

  if (!m.quoted && !ctx?.quotedMessage) {
    return m.reply(
      `Reply pesan sekali lihat (view once) untuk membukanya.\n\n\`Contoh: ${m.prefix}${m.command || "rvo"}\` (reply pesan view once)`,
    );
  }

  // 1) Cache disk (diunduh saat pesan masuk) — paling andal, media VO sering hangus di server.
  const cached = getVoCache(stanzaId);
  if (cached) {
    const cap = formatRvoCaption(cached.caption);
    m.react?.("⏱️");
    try {
      if (cached.mediaType === "text") {
        const textBody = cached.text ? `${RVO_SUCCESS_TEXT}\n\n${cached.text}` : RVO_SUCCESS_TEXT;
        await client.sendMessage(m.chat, { text: textBody }, { quoted: m });
      } else if (cached.mediaType === "image") {
        await client.sendMessage(m.chat, { image: cached.buffer, caption: cap }, { quoted: m });
      } else if (cached.mediaType === "video") {
        await client.sendMessage(m.chat, { video: cached.buffer, caption: cap }, { quoted: m });
      } else if (cached.mediaType === "sticker") {
        await client.sendMessage(m.chat, { sticker: cached.buffer }, { quoted: m });
        await client.sendMessage(m.chat, { text: RVO_SUCCESS_TEXT }, { quoted: m });
      } else if (cached.mediaType === "document") {
        await client.sendMessage(
          m.chat,
          {
            document: cached.buffer,
            mimetype: cached.mimetype || "application/octet-stream",
            fileName: cached.fileName || `viewonce-${Date.now()}`,
            caption: cap,
          },
          { quoted: m },
        );
      } else {
        await client.sendMessage(
          m.chat,
          { audio: cached.buffer, mimetype: cached.mimetype || "audio/mpeg", ptt: !!cached.ptt },
          { quoted: m },
        );
        await client.sendMessage(m.chat, { text: cap }, { quoted: m });
      }
      return m.react?.("✅");
    } catch (e) {
      m.react?.("☢");
      return m.reply(`❌ *Gagal Membuka View Once*\n\n> ${e.message || e}`);
    }
  }

  // 2) Raw proto snapshot + scanner lintas JID
  const collect = () =>
    collectCandidateSources(m, client, ctx, stanzaId).map((src) => ({ ...src, parsed: unwrapViewOncePayload(src.message) }));
  const hasKeyed = (list) => list.some((x) => x.parsed.type in MEDIA_TYPE_MAP && x.parsed.hasKeys);

  let parsedCandidates = collect();
  let resendTried = false;

  // WA kadang hanya mengirim stub "unavailable/view_once" ke perangkat tertaut: minta kirim ulang ke HP utama.
  if (!hasKeyed(parsedCandidates)) {
    const qchat = m.quoted?.chat || m.chat;
    let node = null;
    try {
      node = stanzaId ? global.crmstore?.loadNode?.(stanzaId, qchat) : null;
    } catch {}
    const unavailable =
      !!m.quoted?.isViewOnce ||
      !!m.quoted?.key?.isViewOnce ||
      parsedCandidates.some((x) => x.parsed.isViewOnce) ||
      (Array.isArray(node?.content) ? node.content : []).some(
        (c) => c.tag === "unavailable" && /view_once/i.test(c.attrs?.type || ""),
      );
    if (unavailable && stanzaId && typeof client.requestPlaceholderResend === "function") {
      resendTried = true;
      try {
        await client.requestPlaceholderResend({
          remoteJid: qchat,
          id: stanzaId,
          fromMe: !!(m.quoted?.fromMe || m.quoted?.key?.fromMe),
          participant: m.quoted?.sender || m.quoted?.key?.participant,
        });
        for (let i = 0; i < 10; i++) {
          await new Promise((r) => setTimeout(r, 1500));
          parsedCandidates = collect();
          if (hasKeyed(parsedCandidates)) break;
        }
      } catch {}
    }
  }

  const hasAnyViewOnceFlag = parsedCandidates.some((x) => x.parsed.isViewOnce) || !!m.quoted?.isViewOnce;
  const validItems = parsedCandidates.filter((x) => x.parsed.type);

  if (!validItems.length) {
    return m.reply("❌ Payload View-Once kosong, kirim ulang pesan sekali lihat yang baru.");
  }
  if (!hasAnyViewOnceFlag) {
    return m.reply("❌ Pesan itu bukan *View-Once!*");
  }

  const keyedMediaItems = validItems.filter((x) => x.parsed.type in MEDIA_TYPE_MAP && x.parsed.hasKeys);
  const unkeyedMediaItems = validItems.filter((x) => x.parsed.type in MEDIA_TYPE_MAP && !x.parsed.hasKeys);
  const nonMediaItems = validItems.filter((x) => !(x.parsed.type in MEDIA_TYPE_MAP));

  let lastError = null;
  m.react?.("⏱️");

  for (const item of keyedMediaItems) {
    const { type, body } = item.parsed;
    try {
      const buffer = await decryptMediaBuffer(body, type, item.key, client);
      await client.sendMessage(m.chat, buildPayload(type, body, buffer), { quoted: m });
      if (type === "ptvMessage" || type === "audioMessage" || type === "stickerMessage") {
        await client.sendMessage(m.chat, { text: formatRvoCaption(body.caption || "") }, { quoted: m });
      }
      return m.react?.("✅");
    } catch (err) {
      lastError = err;
    }
  }

  if (!keyedMediaItems.length && !unkeyedMediaItems.length) {
    for (const item of nonMediaItems) {
      const { type, body, content } = item.parsed;
      if (type === "conversation" || type === "extendedTextMessage") {
        const textVal = type === "conversation" ? body : body?.text || body?.caption || "";
        if (!textVal) continue;
        await client.sendMessage(
          m.chat,
          { text: `${RVO_SUCCESS_TEXT}\n\n${textVal}` },
          { quoted: m },
        );
        return m.react?.("✅");
      }

      if (content && typeof content === "object") {
        try {
          const cloned = JSON.parse(JSON.stringify(content));
          if (cloned[type] && typeof cloned[type] === "object") delete cloned[type].viewOnce;
          await client.relayMessage(m.chat, cloned, {});
          return m.react?.("✅");
        } catch (err) {
          lastError = err;
        }
      }
    }
  }

  if (!keyedMediaItems.length && unkeyedMediaItems.length) {
    const checkedLabels = validItems.map((x) => `${x.label}(keys:${x.parsed.hasKeys ? "yes" : "no"})`).join(", ");
    const inRvoStore = stanzaId ? rvoStore.has(stanzaId) : false;
    lastError = new Error(
      `Pesan asli belum terekam di store (stanzaId: ${stanzaId || "none"}, inStore: ${inRvoStore}, sumber: ${checkedLabels}). ` +
        `Kirim pesan View-Once BARU sekarang lalu reply dengan ${m.prefix}${m.command || "rvo"}.` +
        (resendTried ? " (minta kirim ulang ke HP utama sudah dicoba, tidak ada balasan)" : "") +
        `\n\n*Diagnosis:*\n> ${diagnose(m, stanzaId)}`,
    );
  }

  const thumbCandidate = validItems.find((x) => x.parsed.body?.jpegThumbnail)?.parsed.body?.jpegThumbnail;
  if (thumbCandidate) {
    const thumbBuf = toBuffer(thumbCandidate);
    if (thumbBuf?.length) {
      m.react?.("☢");
      return await client.sendMessage(
        m.chat,
        {
          image: thumbBuf,
          caption: `*Thumbnail Fallback*\n> _${lastError?.message || "Media penuh tidak tersedia."}_`,
        },
        { quoted: m },
      );
    }
  }

  m.react?.("☢");
  let msg = lastError?.message || "Media sudah kedaluwarsa atau belum terekam.";
  if (/decrypt|download|Timeout|404|Gone|410/i.test(msg)) {
    msg =
      "Media sudah kadaluarsa atau sudah dihapus dari server WhatsApp.\n\n_Pesan View Once yang terlalu lama atau sering dibuka biasanya akan otomatis hangus dari sistem WhatsApp dan tidak bisa diunduh lagi._";
  }
  return m.reply(`❌ *Gagal Membuka View Once*\n\n> ${msg}`);
}

// Batas waktu: unduhan media yang macet tidak boleh membuat .rvo menggantung tanpa balasan.
// Bisa diatur lewat env RVO_TIMEOUT_MS (default 60 detik).
const RVO_TIMEOUT_MS = Number(process.env.RVO_TIMEOUT_MS) > 0 ? Number(process.env.RVO_TIMEOUT_MS) : 60000;

async function handler(m, ctx = {}) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("RVO_TIMEOUT")), RVO_TIMEOUT_MS);
  });
  try {
    return await Promise.race([rvoHandler(m, ctx), timeout]);
  } catch (err) {
    if (err?.message !== "RVO_TIMEOUT") throw err;
    m.react?.("☢");
    return m.reply(
      `❌ *Gagal Membuka View Once*\n\n> Proses terlalu lama (lebih dari ${Math.round(RVO_TIMEOUT_MS / 1000)} detik), media kemungkinan sudah hangus. Kirim view-once baru lalu coba lagi.`,
    );
  } finally {
    clearTimeout(timer);
  }
}

export { pluginConfig as config, handler, attachSocketHooks as bindRvo };
export default handler;
