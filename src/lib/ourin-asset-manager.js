import fs from "fs";
import path from "path";
import config from "../../config.js";
import { logger } from "./ourin-logger.js";

// Assets are loaded only when requested. Keep a bounded LRU cache so a set of
// large videos/audio files cannot accumulate in RAM indefinitely.
const assetCache = new Map();
const assetPaths = new Map();
const MAX_CACHE_BYTES = 48 * 1024 * 1024;
let cacheBytes = 0;

function cacheAsset(key, buffer) {
  const old = assetCache.get(key);
  if (old) cacheBytes -= old.length;
  assetCache.delete(key);
  if (!Buffer.isBuffer(buffer) || buffer.length > MAX_CACHE_BYTES) return buffer;
  assetCache.set(key, buffer);
  cacheBytes += buffer.length;
  while (cacheBytes > MAX_CACHE_BYTES && assetCache.size) {
    const oldestKey = assetCache.keys().next().value;
    const oldest = assetCache.get(oldestKey);
    assetCache.delete(oldestKey);
    cacheBytes -= oldest.length;
  }
  return buffer;
}

/** Register asset paths without reading the files into RAM at startup. */
export function preloadAssets(configAssets) {
  if (!configAssets || typeof configAssets !== "object") return;
  let registered = 0;
  for (const [key, filepath] of Object.entries(configAssets)) {
    if (typeof filepath !== "string" || /^https?:\/\//i.test(filepath)) continue;
    assetPaths.set(key, filepath);
    registered++;
  }
  logger.system("CACHE", `Lazy assets aktif: ${registered} aset didaftarkan, belum dimuat ke RAM`);
}

/** Return a cached or lazily loaded local asset. */
export function getAssetBuffer(key, configAssets = null) {
  if (assetCache.has(key)) {
    const buffer = assetCache.get(key);
    assetCache.delete(key);
    assetCache.set(key, buffer);
    return buffer;
  }
  const assets = configAssets || config?.assets;
  const filepath = assetPaths.get(key) || assets?.[key];
  if (typeof filepath !== "string" || /^https?:\/\//i.test(filepath)) return null;
  try {
    const fullPath = path.resolve(process.cwd(), filepath);
    if (!fs.existsSync(fullPath)) return null;
    return cacheAsset(key, fs.readFileSync(fullPath));
  } catch (error) {
    logger.error("CACHE", `Gagal membaca aset ${key}: ${error.message}`);
    return null;
  }
}

/** Update an asset buffer and optionally persist it to disk. */
export function updateAssetAndSave(key, buffer, filepath) {
  if (!Buffer.isBuffer(buffer)) throw new TypeError("Asset harus berupa Buffer");
  cacheAsset(key, buffer);
  if (filepath && !/^https?:\/\//i.test(filepath)) {
    try {
      const fullPath = path.resolve(process.cwd(), filepath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, buffer);
      assetPaths.set(key, filepath);
    } catch (error) {
      logger.error("CACHE", `Gagal menyimpan aset ${key}: ${error.message}`);
    }
  }
}
