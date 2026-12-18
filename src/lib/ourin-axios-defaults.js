import axios from "axios";

/**
 * Pengaturan axios global (HARUS di-import paling awal di index.js):
 * 1. Timeout default 90 detik -> request yang macet tidak lagi bikin emoji jam menggantung selamanya.
 * 2. Log otomatis setiap request gagal / API balas status:false, supaya penyebab error kelihatan di konsol.
 *    Query string (apikey) sengaja tidak dicetak.
 */
if (!axios.defaults.timeout) axios.defaults.timeout = 90_000;

function short(config) {
  try {
    const u = new URL(config.url, config.baseURL);
    return `${(config.method || "get").toUpperCase()} ${u.host}${u.pathname}`;
  } catch {
    return `${(config.method || "get").toUpperCase()} ${String(config.url).split("?")[0]}`;
  }
}

axios.interceptors.response.use(
  (res) => {
    const d = res.data;
    if (d && typeof d === "object" && !Buffer.isBuffer(d) && (d.status === false || d.success === false)) {
      const msg = d.msg || d.message || d.error || "";
      console.error(`[API] ${short(res.config)} -> ${msg ? String(msg).slice(0, 140) : "status:false"}`);
    }
    return res;
  },
  (err) => {
    const cfg = err.config || {};
    const why = err.response?.status ? `HTTP ${err.response.status}` : err.code || err.message;
    console.error(`[HTTP] ${short(cfg)} -> ${why}`);
    return Promise.reject(err);
  },
);
