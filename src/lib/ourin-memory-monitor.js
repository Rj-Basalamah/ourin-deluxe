import { logger } from "./ourin-logger.js";

const RSS_WARN = 450 * 1024 * 1024;
const CHECK_INTERVAL = 60 * 1000;
let monitorTimer = null;
let warned = false;

function formatMB(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function sampleMemory() {
  const mem = process.memoryUsage();
  logger.system(
    "memory",
    `RSS ${formatMB(mem.rss)} · heap ${formatMB(mem.heapUsed)}/${formatMB(mem.heapTotal)} · external ${formatMB(mem.external)}`,
  );
  if (mem.rss >= RSS_WARN && !warned) {
    warned = true;
    logger.warn("memory", `RSS melewati ambang peringatan ${formatMB(RSS_WARN)}. Periksa cache/aktivitas; proses tidak dihentikan otomatis.`);
  } else if (mem.rss < RSS_WARN * 0.9) {
    warned = false;
  }
}

function startMemoryMonitor() {
  if (monitorTimer) return;
  sampleMemory();
  monitorTimer = setInterval(sampleMemory, CHECK_INTERVAL);
  monitorTimer.unref?.();
  logger.success("memory", `Pemantauan RAM aktif, peringatan pada ${formatMB(RSS_WARN)}, cek tiap 1 menit`);
}

function stopMemoryMonitor() {
  if (monitorTimer) clearInterval(monitorTimer);
  monitorTimer = null;
}

export { startMemoryMonitor, stopMemoryMonitor };
