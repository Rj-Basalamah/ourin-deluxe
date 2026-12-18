/*
 * menuhtml — menu bot bergaya profesional, tema gelap (AIRich HTML)
 *
 * Isi
 *   Tab Menu    : baris kategori yang bisa digeser, daftar perintah 3 kolom per halaman,
 *                 ketuk perintah untuk lihat deskripsi, alias, dan syaratnya, tombol salin
 *   Tab Info    : peran, energi, level, exp, jumlah perintah, runtime, mode bot
 *   Tab Panduan : cara pakai dan arti simbol
 *
 * Cepat sampai: pesan pembuka dikirim lebih dulu (kecil), data dikumpulkan bersamaan,
 * lalu pesan itu di-EDIT menjadi menu lengkap. Data kategori di-cache 60 detik.
 *
 * Pakai
 *   .menuhtml            menu lengkap
 *   .menuhtml ai         langsung buka kategori "ai" (nama sebagian juga boleh)
 *
 * Sumber data sama dengan menu.js / allmenu.js (ourin-plugins, case/ourin).
 * Taruh di: plugins/main/menuhtml.js
 */

import { randomUUID } from 'crypto';
import config from '../../config.js';
import { formatUptime } from '../../src/lib/ourin-formatter.js';
import { getCategories, getCommandsByCategory, getPlugin } from '../../src/lib/ourin-plugins.js';
import { getCasesByCategory } from '../../case/ourin.js';

const pluginConfig = {
  name: 'menuhtml',
  alias: ['hmenu', 'menu3', 'menux'],
  category: 'main',
  description: 'Menu bot versi HTML tema gelap (kategori geser, detail perintah, info akun)',
  usage: '.menuhtml [kategori]',
  example: '.menuhtml ai',
  cooldown: 5,
  energi: 0,
  isEnabled: true
};

const CACHE_MS = 60000;
const DESC_MAX = 56;

const CATEGORY_ORDER = [
  'owner', 'main', 'utility', 'tools', 'fun', 'game', 'download', 'search',
  'sticker', 'media', 'ai', 'group', 'religi', 'info', 'cek', 'economy',
  'user', 'canvas', 'random', 'premium', 'ephoto', 'jpm', 'pushkontak', 'panel', 'store'
];
const MODE_ALLOWED = {
  md: null,
  cpanel: ['main', 'group', 'sticker', 'owner', 'tools', 'panel'],
  store: ['main', 'group', 'sticker', 'owner', 'store'],
  pushkontak: ['main', 'group', 'sticker', 'owner', 'pushkontak']
};
const MODE_EXCLUDE = { md: ['panel', 'pushkontak', 'store'] };

const catCache = new Map();

/* ------------------------------------------------------------------ data */

const safe = (fn, fallback) => { try { return fn() ?? fallback; } catch { return fallback; } };
const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const hueOf = (name) => { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

function flagsOf(c) {
  let f = 0;
  if (c.isOwner) f |= 1;
  if (c.isPremium) f |= 2;
  if (c.isAdmin) f |= 4;
  if (c.isGroup) f |= 8;
  if (c.isPrivate) f |= 16;
  if (c.limit > 0 || c.energi > 0) f |= 32;
  return f;
}

function buildCats(isOwner, botMode) {
  const key = `${isOwner ? 1 : 0}|${botMode}`;
  const hit = catCache.get(key);
  if (hit && Date.now() - hit.t < CACHE_MS) return hit.v;

  const cats = safe(() => getCategories(), []);
  const byCat = safe(() => getCommandsByCategory(), {});
  const cases = safe(() => getCasesByCategory(), {});
  const allowed = MODE_ALLOWED[botMode] || null;
  const excluded = MODE_EXCLUDE[botMode] || [];

  const names = [...new Set([...cats, ...Object.keys(cases)])].sort((a, b) => {
    const ia = CATEGORY_ORDER.indexOf(a), ib = CATEGORY_ORDER.indexOf(b);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib) || a.localeCompare(b);
  });

  const out = [];
  for (const cat of names) {
    const lc = cat.toLowerCase();
    if (lc === 'owner' && !isOwner) continue;
    if (allowed && !allowed.includes(lc)) continue;
    if (excluded.includes(lc)) continue;

    const list = [...new Set([...(byCat[cat] || []), ...(cases[cat] || [])])];
    if (!list.length) continue;

    const items = list.map((name) => {
      const c = safe(() => getPlugin(name)?.config, {}) || {};
      const alias = Array.isArray(c.alias) ? c.alias.slice(0, 3).join(', ') : '';
      return [String(name), flagsOf(c), cut(c.description, DESC_MAX), alias];
    }).sort((a, b) => a[0].localeCompare(b[0]));

    out.push({ k: lc, n: cat.charAt(0).toUpperCase() + cat.slice(1), h: hueOf(lc), c: items });
  }

  catCache.set(key, { t: Date.now(), v: out });
  return out;
}

function greeting() {
  const wib = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }));
  const h = wib.getHours();
  return h >= 4 && h < 11 ? 'Selamat pagi' : h < 15 && h >= 11 ? 'Selamat siang' : h >= 15 && h < 18 ? 'Selamat sore' : 'Selamat malam';
}

async function collect(m, { botConfig, db, uptime }) {
  const dbData = db?.data || db || {};
  const botMode = dbData.settings?.botMode || 'public';
  const user = (await safe(() => db?.getUser?.(m.sender), null)) || {};
  const cats = buildCats(!!m.isOwner, botMode);

  const raw = user.name || m.pushName || 'Pengguna';
  const name = String(raw).includes('http') ? (m.pushName || 'Pengguna') : String(raw);

  const arg = (m.text || '').trim().toLowerCase();
  let open = -1;
  if (arg) {
    open = cats.findIndex((c) => c.k === arg);
    if (open < 0) open = cats.findIndex((c) => c.k.startsWith(arg));
  }

  return {
    bot: { name: botConfig?.bot?.name || config.bot?.name || 'Hinata AI', ver: String(botConfig?.bot?.version || config.bot?.version || '3.3') },
    user: {
      name,
      role: m.isOwner ? 'Owner' : user.isPremium ? 'Premium' : 'User',
      energy: user.energi !== undefined ? user.energi : 100,
      level: user.level || 1,
      exp: user.exp || 0
    },
    sys: {
      total: cats.reduce((s, c) => s + c.c.length, 0),
      uptime: safe(() => formatUptime(uptime), '-'),
      mode: botMode,
      prefix: m.prefix || config.command?.prefix || '.',
      lib: 'ourin-baileys'
    },
    greet: greeting(),
    open,
    cats
  };
}

/* ------------------------------------------------------------------ tampilan */

function createMenuHtml(D) {
  const json = JSON.stringify(D)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

  const html = `<style>
  :root{color-scheme:dark;--bg:#090b10;--line:rgba(255,255,255,.075);--ink:#eef0f6;--mute:#8d95a8;--dim:#5b6376;--a:#8b9cff;--a2:#5eead4;--ease:cubic-bezier(.2,.8,.2,1)}
  *{margin:0;padding:0;box-sizing:border-box;-webkit-tap-highlight-color:transparent;outline:none;user-select:none;-webkit-user-select:none}
  button{font:inherit;color:inherit;background:none;border:none;cursor:pointer}
  html,body{background:transparent;color:var(--ink);width:100%;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',sans-serif}
  .wrap{display:flex;justify-content:center;padding:10px}
  .card{position:relative;width:100%;max-width:340px;border-radius:26px;overflow:hidden;background:linear-gradient(180deg,#10131b 0%,#0a0c11 100%);border:1px solid var(--line);box-shadow:0 22px 46px rgba(0,0,0,.55);animation:enter .6s var(--ease) backwards}
  @keyframes enter{from{opacity:0;transform:translateY(14px) scale(.985)}}
  .bgf{position:absolute;inset:0;pointer-events:none;background-image:linear-gradient(rgba(255,255,255,.03) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.03) 1px,transparent 1px);background-size:26px 26px;-webkit-mask-image:linear-gradient(180deg,#000,transparent 70%);mask-image:linear-gradient(180deg,#000,transparent 70%)}
  .orb{position:absolute;border-radius:50%;pointer-events:none;will-change:transform}
  .o1{width:220px;height:220px;left:-80px;top:-90px;background:radial-gradient(circle,rgba(139,156,255,.3),transparent 68%);animation:d1 14s ease-in-out infinite alternate}
  .o2{width:200px;height:200px;right:-90px;top:150px;background:radial-gradient(circle,rgba(94,234,212,.16),transparent 68%);animation:d2 17s ease-in-out infinite alternate}
  @keyframes d1{to{transform:translate(26px,18px)}}
  @keyframes d2{to{transform:translate(-22px,-24px)}}

  .hd{position:relative;display:flex;align-items:center;gap:13px;height:78px;padding:0 18px}
  .av{position:relative;width:46px;height:46px;flex:none}
  .ring{position:absolute;inset:-3px;border-radius:50%;background:conic-gradient(from 0deg,var(--a),var(--a2),var(--a));animation:spin 6s linear infinite;will-change:transform}
  @keyframes spin{to{transform:rotate(360deg)}}
  .pic{position:absolute;inset:0;border-radius:50%;border:3px solid #0e1118;background:#161a24;display:flex;align-items:center;justify-content:center}
  .pic b{font-size:18px;font-weight:800;background:linear-gradient(135deg,var(--a),var(--a2));-webkit-background-clip:text;background-clip:text;color:transparent}
  .dot{position:absolute;right:-1px;bottom:0;width:12px;height:12px;border-radius:50%;background:#34d399;border:2.5px solid #0e1118}
  .dot::after{content:'';position:absolute;inset:-3px;border-radius:50%;border:2px solid #34d399;opacity:0;animation:pingr 2s ease-out infinite}
  @keyframes pingr{from{transform:scale(.8);opacity:.7}to{transform:scale(1.8);opacity:0}}
  .gt{min-width:0;flex:1}
  .gt small{display:block;font-size:11px;font-weight:600;color:var(--mute)}
  .gt b{display:block;margin-top:2px;font-size:19px;font-weight:800;letter-spacing:-.6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ver{flex:none;padding:5px 10px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.04);font-size:11px;font-weight:700;color:var(--mute)}

  .vp{position:relative;height:372px;overflow:hidden}
  .track{display:flex;width:300%;height:100%;will-change:transform}
  .pg{flex:0 0 33.3333%;height:100%;padding:8px 18px 4px;overflow:hidden}
  .mp{display:flex;flex-direction:column;gap:6px}

  .rail{position:relative;height:38px;flex:none;margin:0 -18px;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;touch-action:pan-x;-webkit-overflow-scrolling:touch;-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 16px,#000 calc(100% - 16px),transparent 100%);mask-image:linear-gradient(90deg,transparent 0,#000 16px,#000 calc(100% - 16px),transparent 100%)}
  .rail::-webkit-scrollbar{display:none}
  .rin{position:relative;display:flex;align-items:center;gap:6px;width:max-content;height:100%;padding:0 18px}
  .cp{position:relative;z-index:1;display:flex;align-items:center;gap:7px;height:34px;padding:0 12px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-size:12px;font-weight:700;color:var(--mute);white-space:nowrap;transition:color .25s ease,transform .15s ease,background .3s ease,border-color .3s ease}
  .cp:active{transform:scale(.96)}
  .cp i{width:7px;height:7px;border-radius:50%}
  .cp em{font-style:normal;font-size:10.5px;font-weight:700;color:var(--dim);transition:color .25s ease}
  .cp.on{color:var(--ink);border-color:transparent;background:transparent}
  .cp.on em{color:var(--mute)}
  .ind{position:absolute;top:2px;bottom:2px;left:0;width:0;border-radius:12px;background:rgba(139,156,255,.16);border:1px solid rgba(139,156,255,.42);transition:transform .45s var(--ease),width .45s var(--ease)}

  .ct{display:flex;justify-content:space-between;align-items:baseline;height:26px;flex:none}
  .ct b{font-size:17px;font-weight:800;letter-spacing:-.5px}
  .ct span{font-size:11px;font-weight:600;color:var(--mute)}
  .fl1{animation:rise .4s var(--ease) backwards}

  .gv{height:174px;flex:none;overflow:hidden;touch-action:pan-y}
  .gp{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:30px;gap:6px;align-content:start;transition:transform .3s var(--ease),opacity .3s ease}
  .cm{display:flex;align-items:center;justify-content:space-between;gap:4px;min-width:0;padding:0 8px 0 9px;border-radius:10px;border:1px solid var(--line);background:rgba(255,255,255,.04);font-size:11.5px;font-weight:600;color:#cfd4e2;text-align:left;animation:rise .45s var(--ease) backwards;animation-delay:calc(var(--i,0) * 24ms);transition:transform .15s ease,background .25s ease,border-color .25s ease,box-shadow .25s ease,color .25s ease}
  .gp.ev-n .cm{animation-delay:calc(420ms + var(--i,0) * 24ms)}
  .gp.ev-r .cm{animation-name:slr;animation-delay:calc(var(--i,0) * 12ms)}
  .gp.ev-l .cm{animation-name:sll;animation-delay:calc(var(--i,0) * 12ms)}
  .cm:active{transform:scale(.95)}
  .cm.sel{border-color:rgba(139,156,255,.65);background:rgba(139,156,255,.14);color:#fff;box-shadow:0 0 0 3px rgba(139,156,255,.1)}
  .nm{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .bg{display:flex;gap:2px;flex:none}
  .bg b{display:block;width:12px;height:12px;border-radius:4px;background:rgba(255,255,255,.07);font-size:8px;line-height:12px;text-align:center;font-weight:800}
  @keyframes rise{from{opacity:0;transform:translateY(10px)}}
  @keyframes slr{from{opacity:0;transform:translateX(24px)}}
  @keyframes sll{from{opacity:0;transform:translateX(-24px)}}

  .pgr{display:flex;align-items:center;justify-content:space-between;height:22px;flex:none}
  .pgr button{display:flex;align-items:center;justify-content:center;width:34px;height:22px;border-radius:8px;color:var(--mute);transition:opacity .25s ease,transform .15s ease,background .25s ease}
  .pgr button:active{transform:scale(.9);background:rgba(255,255,255,.06)}
  .pgr button.off{opacity:.25;pointer-events:none}
  .dots{display:flex;align-items:center;gap:5px}
  .dots i{display:block;width:5px;height:5px;border-radius:50%;background:var(--dim);transition:width .35s var(--ease),background .3s ease}
  .dots i.on{width:16px;border-radius:3px;background:var(--a)}
  .pt{font-size:11px;font-weight:600;color:var(--mute);font-variant-numeric:tabular-nums}

  .dt{display:flex;align-items:center;gap:10px;height:60px;flex:none;padding:0 12px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.04)}
  .dx{min-width:0;flex:1}
  .dt.flash .dx{animation:rise .35s var(--ease) backwards}
  .dn{display:flex;align-items:center;gap:6px;min-width:0;font-size:14px;font-weight:800;letter-spacing:-.2px;white-space:nowrap}
  .dn span{min-width:0;overflow:hidden;text-overflow:ellipsis;user-select:text;-webkit-user-select:text}
  .dn u{flex:none;padding:2px 6px;border-radius:6px;background:rgba(255,255,255,.07);font-size:9px;font-weight:800;text-decoration:none;letter-spacing:.2px}
  .dd{margin-top:3px;font-size:11px;line-height:1.35;color:var(--mute);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .cb{display:flex;align-items:center;justify-content:center;flex:none;width:36px;height:36px;border-radius:11px;border:1px solid var(--line);background:rgba(255,255,255,.05);color:var(--ink);transition:background .25s ease,border-color .25s ease,transform .15s ease}
  .cb:active{transform:scale(.92)}
  .cb.ok{background:rgba(52,211,153,.18);border-color:rgba(52,211,153,.45);color:#34d399}
  .cb svg{width:17px;height:17px}

  .sh{margin:8px 0 9px;font-size:11px;font-weight:700;color:var(--mute)}
  .tl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
  .tl div{min-width:0;padding:11px 10px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.04)}
  .tl b{display:block;font-size:17px;font-weight:800;letter-spacing:-.4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
  .tl span{display:block;margin-top:3px;font-size:10.5px;font-weight:600;color:var(--mute)}
  .kv{display:flex;justify-content:space-between;align-items:center;gap:12px;height:31px;border-bottom:1px solid var(--line);font-size:12.5px;color:var(--mute)}
  .kv b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;color:var(--ink)}
  .rs{animation:rise .5s var(--ease) backwards;animation-delay:calc(var(--i,0) * 60ms)}

  .tp{display:flex;gap:11px;align-items:flex-start;padding:7px 0;border-bottom:1px solid var(--line);font-size:12px;line-height:1.45;color:var(--mute)}
  .tp b{color:var(--ink);font-weight:700}
  .tn{flex:none;width:22px;height:22px;border-radius:8px;background:rgba(139,156,255,.15);color:var(--a);font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center}
  .lgd{display:grid;grid-template-columns:1fr 1fr;gap:8px 10px}
  .lgd div{display:flex;align-items:center;gap:9px;min-width:0;font-size:11.5px;color:var(--mute)}
  .lgd b{flex:none;width:20px;height:20px;border-radius:7px;background:rgba(255,255,255,.07);font-size:10px;line-height:20px;text-align:center;font-weight:800}
  .lgd span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

  .keys{position:relative;display:flex;gap:4px;padding:8px;border-top:1px solid var(--line)}
  .pill{position:absolute;top:8px;bottom:8px;left:0;width:0;border-radius:12px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.12);transition:transform .45s var(--ease),width .45s var(--ease)}
  .keys button{position:relative;z-index:1;flex:1;padding:11px 0;border-radius:12px;font-size:12.5px;font-weight:700;color:var(--mute);transition:color .25s ease}
  .keys button.on{color:var(--ink)}
  .empty{padding:40px 10px;font-size:12.5px;line-height:1.6;text-align:center;color:var(--mute)}

  @media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
  </style>

  <div class="wrap">
    <div class="card">
      <i class="bgf"></i><i class="orb o1"></i><i class="orb o2"></i>
      <div class="hd">
        <div class="av"><i class="ring"></i><div class="pic"><b id="ini">?</b></div><i class="dot"></i></div>
        <div class="gt"><small id="greet"></small><b id="uname"></b></div>
        <div class="ver" id="ver"></div>
      </div>
      <div class="vp"><div class="track" id="track">
        <section class="pg" id="p0"></section>
        <section class="pg" id="p1"></section>
        <section class="pg" id="p2"></section>
      </div></div>
      <nav class="keys" id="keys"></nav>
    </div>
  </div>

  <script>
  (function(){
    var D = ${json};
    var $ = function(id){ return document.getElementById(id); };
    var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var raf = window.requestAnimationFrame ? function(f){ return window.requestAnimationFrame(f); } : function(f){ return setTimeout(f, 33); };
    var EASE = 'cubic-bezier(.2,.8,.2,1)', PER = 15;
    var FLAGS = [[1, 'O', 'Owner', '#ff9a9a', 'khusus owner'], [2, 'P', 'Premium', '#f5c26b', 'khusus premium'], [4, 'A', 'Admin', '#5eead4', 'admin grup'], [8, 'G', 'Grup', '#8b9cff', 'hanya di grup'], [16, 'V', 'Privat', '#c4a8ff', 'chat pribadi'], [32, 'L', 'Limit', '#aab2c5', 'memakai energi']];

    function h(tag, cls, txt){ var e = document.createElement(tag); if(cls) e.className = cls; if(txt !== undefined && txt !== null) e.textContent = txt; return e; }
    function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
    function fmtN(n){ try{ return Number(n).toLocaleString('id-ID'); }catch(e){ return String(n); } }
    function flagsOf(f){ return FLAGS.filter(function(x){ return f & x[0]; }); }

    /* ---------- kepala ---------- */
    $('ini').textContent = (D.user.name || '?').charAt(0).toUpperCase();
    $('greet').textContent = D.greet;
    $('uname').textContent = D.user.name;
    $('ver').textContent = 'v' + D.bot.ver;

    /* ---------- halaman menu ---------- */
    var cats = D.cats, cat = D.open >= 0 && D.open < cats.length ? D.open : 0, pg = 0, cur = null, moved = false;
    var p0 = $('p0');

    function menuPage(){
      if(!cats.length){ p0.appendChild(h('div', 'empty', 'Belum ada perintah yang bisa ditampilkan.')); return; }
      var mp = h('div', 'mp');
      p0.appendChild(mp);

      var rail = h('div', 'rail'), rin = h('div', 'rin'), ind = h('i', 'ind');
      rin.appendChild(ind); rail.appendChild(rin); mp.appendChild(rail);
      var pills = cats.map(function(c, i){
        var b = h('button', 'cp');
        var d = h('i'); d.style.background = 'hsl(' + c.h + ',70%,68%)';
        b.appendChild(d); b.appendChild(h('span', '', c.n)); b.appendChild(h('em', '', String(c.c.length)));
        b.onclick = function(){ pickCat(i); };
        rin.appendChild(b);
        return b;
      });

      var ct = h('div', 'ct'), ctb = h('b'), cts = h('span');
      ct.appendChild(ctb); ct.appendChild(cts); mp.appendChild(ct);

      var gv = h('div', 'gv'), gp = h('div', 'gp ev-n');
      gv.appendChild(gp); mp.appendChild(gv);

      var pgr = h('div', 'pgr'), prev = h('button'), next = h('button'), mid = h('div');
      prev.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
      next.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
      prev.onclick = function(){ flip(-1); }; next.onclick = function(){ flip(1); };
      pgr.appendChild(prev); pgr.appendChild(mid); pgr.appendChild(next); mp.appendChild(pgr);

      var dt = h('div', 'dt'), dx = h('div', 'dx'), cb = h('button', 'cb');
      var dn = h('div', 'dn'), dd = h('div', 'dd');
      cb.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="3"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
      dx.appendChild(dn); dx.appendChild(dd); dt.appendChild(dx); dt.appendChild(cb); mp.appendChild(dt);

      function items(){ return cats[cat].c; }
      function pages(){ return Math.max(1, Math.ceil(items().length / PER)); }

      function placeInd(anim){
        var b = pills[cat];
        pills.forEach(function(p, i){ p.classList.toggle('on', i === cat); });
        ind.style.transition = anim && !reduce ? '' : 'none';
        ind.style.width = b.offsetWidth + 'px';
        ind.style.transform = 'translateX(' + b.offsetLeft + 'px)';
        var x = b.offsetLeft - (rail.clientWidth - b.offsetWidth) / 2;
        try{ rail.scrollTo({ left: x, behavior: anim && !reduce ? 'smooth' : 'auto' }); }catch(e){ rail.scrollLeft = x; }
      }
      function title(anim){
        ctb.textContent = cats[cat].n;
        cts.textContent = items().length + ' perintah';
        ct.className = 'ct' + (anim ? ' fl1' : '');
      }
      function pager(){
        var n = pages();
        mid.textContent = ''; mid.className = n <= 7 ? 'dots' : 'pt';
        if(n <= 7){ for(var k = 0; k < n; k++) mid.appendChild(h('i', k === pg ? 'on' : '')); }
        else mid.textContent = (pg + 1) + ' / ' + n;
        prev.className = pg <= 0 ? 'off' : '';
        next.className = pg >= n - 1 ? 'off' : '';
        pgr.style.visibility = n > 1 ? 'visible' : 'hidden';
      }
      function detail(anim){
        dn.textContent = '';
        dd.textContent = '';
        if(!cur){ dn.appendChild(h('span', '', 'Pilih perintah')); dd.textContent = 'Ketuk salah satu perintah untuk melihat detailnya.'; return; }
        dn.appendChild(h('span', '', D.sys.prefix + cur[0]));
        flagsOf(cur[1]).slice(0, 3).forEach(function(f){ var u = h('u', '', f[2]); u.style.color = f[3]; dn.appendChild(u); });
        dd.textContent = (cur[2] || 'Belum ada deskripsi.') + (cur[3] ? '  Alias: ' + cur[3] : '');
        if(anim){ dt.classList.remove('flash'); void dt.offsetWidth; dt.classList.add('flash'); }
      }
      function render(ev){
        gp.textContent = '';
        gp.className = 'gp ev-' + ev;
        gp.style.transition = ''; gp.style.transform = ''; gp.style.opacity = '';
        items().slice(pg * PER, (pg + 1) * PER).forEach(function(it, k){
          var b = h('button', 'cm' + (cur === it ? ' sel' : ''));
          b.style.setProperty('--i', k);
          b.appendChild(h('span', 'nm', it[0]));
          var bg = h('span', 'bg');
          flagsOf(it[1]).slice(0, 1).forEach(function(f){ var s = h('b', '', f[1]); s.style.color = f[3]; bg.appendChild(s); });
          b.appendChild(bg);
          b.onclick = function(){
            if(moved){ moved = false; return; }
            cur = it;
            var all = gp.querySelectorAll('.cm');
            for(var q = 0; q < all.length; q++) all[q].classList.remove('sel');
            b.classList.add('sel');
            detail(true);
          };
          gp.appendChild(b);
        });
        pager();
      }
      function pickCat(i){
        if(i === cat) return;
        cat = i; pg = 0; cur = items()[0] || null;
        placeInd(true); title(true); render('c'); detail(true);
      }
      function flip(dir){
        var np = pg + dir;
        if(np < 0 || np >= pages()) return;
        pg = np; render(dir > 0 ? 'r' : 'l');
      }

      /* geser daftar perintah kiri/kanan, geser vertikal dibiarkan untuk chat */
      var sw = null;
      gv.addEventListener('pointerdown', function(e){ sw = { x: e.clientX, y: e.clientY, t: Date.now(), lock: null, dx: 0 }; });
      gv.addEventListener('pointermove', function(e){
        if(!sw) return;
        var dx = e.clientX - sw.x, dy = e.clientY - sw.y;
        if(sw.lock === null){
          if(Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
          if(Math.abs(dx) > Math.abs(dy) * 1.2){ sw.lock = 'x'; try{ gv.setPointerCapture(e.pointerId); }catch(x){} }
          else { sw = null; return; }
        }
        sw.dx = dx;
        gp.style.transition = 'none';
        gp.style.transform = 'translateX(' + (dx * 0.4) + 'px)';
        gp.style.opacity = String(1 - Math.min(0.5, Math.abs(dx) / 300));
      });
      function endSw(){
        if(!sw) return;
        var s = sw; sw = null;
        if(s.lock !== 'x') return;
        moved = true;
        setTimeout(function(){ moved = false; }, 80);
        gp.style.transition = ''; gp.style.transform = ''; gp.style.opacity = '';
        var v = s.dx / Math.max(1, Date.now() - s.t);
        if(s.dx < -40 || v < -0.4) flip(1);
        else if(s.dx > 40 || v > 0.4) flip(-1);
      }
      gv.addEventListener('pointerup', endSw);
      gv.addEventListener('pointercancel', endSw);

      /* salin perintah */
      var tcb = null;
      cb.onclick = function(){
        if(!cur) return;
        var text = D.sys.prefix + cur[0];
        function good(){
          cb.classList.add('ok');
          clearTimeout(tcb);
          tcb = setTimeout(function(){ cb.classList.remove('ok'); }, 1400);
        }
        function bad(){
          dd.textContent = 'Tidak bisa menyalin otomatis. Tekan lama nama perintah di atas.';
        }
        function legacy(){
          try{
            var ta = document.createElement('textarea');
            ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select();
            var ok = document.execCommand('copy');
            document.body.removeChild(ta);
            ok ? good() : bad();
          }catch(e){ bad(); }
        }
        try{
          if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(good, legacy);
          else legacy();
        }catch(e){ legacy(); }
      };

      cur = items()[0] || null;
      title(false); detail(false); render('n'); placeInd(false);
      pills.forEach(function(p, i){ p.style.animation = 'rise .5s ' + EASE + ' backwards'; p.style.animationDelay = (i * 40) + 'ms'; });
    }

    /* ---------- halaman info ---------- */
    var p1 = $('p1');
    var counters = [];
    function tile(parent, label, val, num){
      var d = h('div'), b = h('b', '', num ? '0' : val);
      d.appendChild(b); d.appendChild(h('span', '', label)); parent.appendChild(d);
      if(num) counters.push([b, val]);
    }
    function kv(parent, k, v){ var r = h('div', 'kv'); r.appendChild(h('span', '', k)); r.appendChild(h('b', '', v)); parent.appendChild(r); }
    function infoPage(){
      var s1 = h('div', 'sh rs', 'Akun'); s1.style.setProperty('--i', 0); p1.appendChild(s1);
      var t1 = h('div', 'tl rs'); t1.style.setProperty('--i', 1);
      tile(t1, 'Peran', D.user.role, false);
      tile(t1, 'Energi', D.user.energy, typeof D.user.energy === 'number');
      tile(t1, 'Level', D.user.level, true);
      p1.appendChild(t1);
      var k1 = h('div', 'rs'); k1.style.setProperty('--i', 2); k1.style.marginTop = '4px';
      kv(k1, 'Exp', fmtN(D.user.exp)); p1.appendChild(k1);

      var s2 = h('div', 'sh rs', 'Bot'); s2.style.setProperty('--i', 3); p1.appendChild(s2);
      var t2 = h('div', 'tl rs'); t2.style.setProperty('--i', 4);
      tile(t2, 'Perintah', D.sys.total, true);
      tile(t2, 'Mode', D.sys.mode, false);
      tile(t2, 'Versi', D.bot.ver, false);
      p1.appendChild(t2);
      var k2 = h('div', 'rs'); k2.style.setProperty('--i', 5); k2.style.marginTop = '4px';
      kv(k2, 'Runtime', D.sys.uptime);
      kv(k2, 'Prefix', D.sys.prefix);
      kv(k2, 'Library', D.sys.lib);
      p1.appendChild(k2);
    }
    function playInfo(){
      counters.forEach(function(c){
        var el = c[0], to = Number(c[1]);
        if(reduce || isNaN(to)){ el.textContent = fmtN(isNaN(to) ? c[1] : to); return; }
        var s = Date.now();
        (function step(){
          var k = Math.min(1, (Date.now() - s) / 1000);
          el.textContent = fmtN(Math.round(to * (1 - Math.pow(1 - k, 3))));
          if(k < 1) raf(step);
        })();
      });
    }

    /* ---------- halaman panduan ---------- */
    var p2 = $('p2');
    function guidePage(){
      var s = h('div', 'sh', 'Cara pakai'); p2.appendChild(s);
      var tips = [
        ['Pilih kategori', 'di baris atas, geser untuk melihat kategori lain.'],
        ['Geser daftar', 'ke kiri atau kanan untuk halaman perintah berikutnya.'],
        ['Ketuk perintah', 'untuk melihat deskripsi dan alias, salin lewat tombol di kanan.'],
        ['Ketik prefix', 'lalu nama perintah, contoh ' + D.sys.prefix + 'menu atau ' + D.sys.prefix + 'allmenu.']
      ];
      tips.forEach(function(t, i){
        var r = h('div', 'tp');
        r.appendChild(h('div', 'tn', String(i + 1)));
        var tx = h('div'); tx.appendChild(h('b', '', t[0] + ' ')); tx.appendChild(document.createTextNode(t[1]));
        r.appendChild(tx); p2.appendChild(r);
      });
      var s2 = h('div', 'sh', 'Arti simbol'); s2.style.marginTop = '16px'; p2.appendChild(s2);
      var g = h('div', 'lgd');
      FLAGS.forEach(function(f){
        var d = h('div'), b = h('b', '', f[1]); b.style.color = f[3];
        d.appendChild(b); d.appendChild(h('span', '', f[2] + ', ' + f[4])); g.appendChild(d);
      });
      p2.appendChild(g);
    }

    menuPage(); infoPage(); guidePage();

    /* ---------- tab ---------- */
    var names = ['Menu', 'Info', 'Panduan'], track = $('track'), keys = $('keys');
    var pill = h('div', 'pill'); pill.style.transition = 'none'; keys.appendChild(pill);
    var btns = names.map(function(n, i){ var b = h('button', '', n); b.onclick = function(){ go(i); }; keys.appendChild(b); return b; });
    var tab = 0, infoDone = false;
    function go(i){
      tab = i;
      track.style.transition = reduce ? 'none' : 'transform .5s ' + EASE;
      track.style.transform = 'translateX(' + (-i * 33.3333) + '%)';
      btns.forEach(function(b, k){ b.classList.toggle('on', k === i); });
      pill.style.width = btns[i].offsetWidth + 'px';
      pill.style.transform = 'translateX(' + btns[i].offsetLeft + 'px)';
      if(i === 1 && !infoDone){ infoDone = true; playInfo(); }
    }
    go(0);
    raf(function(){ pill.style.transition = ''; });
  })()
  </script>`;

  return html.replace(/\n[ \t]+/g, '\n');
}

/* ------------------------------------------------------------------ pengiriman */

function richSection(html) {
  return {
    view_model: {
      __typename: 'GenAISingleLayoutViewModel',
      primitive: { __typename: 'GenAIaeacdsnwHtmlPrimitive', trusted_sources: [], payload: html }
    }
  };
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
          submessages: [{ messageType: 2, messageText: title }],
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
  await conn.relayMessage(jid, {
    protocolMessage: {
      key: { remoteJid: jid, fromMe: true, id: messageId },
      type: 14,
      editedMessage: content,
      timestampMs: Date.now()
    }
  }, { additionalAttributes: { edit: '1' } });
}

/** Pesan pembuka kecil: sampai di chat hampir seketika, lalu diedit jadi menu lengkap. */
async function sendPlaceholder(conn, m, text) {
  try {
    const sent = await conn.sendAIRich(m.chat, (r) => r.addText(text), { quoted: m, bypassDownload: false });
    return sent?.key?.id ? sent : null;
  } catch {
    return null;
  }
}

async function editRich(conn, chat, id, html, title) {
  const rich = new conn.builders.AIRich(conn);
  rich.setTitle(title);
  rich.addSection(richSection(html));
  await rich.sendEdit(chat, id);
}

async function deliver(conn, m, html, title, sent) {
  if (sent?.key?.id) {
    try {
      await editRich(conn, m.chat, sent.key.id, html, title);
      return;
    } catch (e) {
      console.error('[MENUHTML] edit gagal, kirim langsung:', e?.message || e);
      await conn.sendMessage(m.chat, { delete: sent.key }).catch(() => {});
    }
  }
  try {
    await conn.sendAIRich(m.chat, (r) => {
      r.setTitle(title);
      r.addSection(richSection(html));
    }, { quoted: m });
  } catch (e) {
    console.error('[MENUHTML] sendAIRich gagal, pakai relay:', e?.message || e);
    await relayRich(conn, m.chat, html, title);
  }
}

/* ------------------------------------------------------------------ handler */

async function handler(m, { sock, config: botConfig, db, uptime }) {
  const conn = sock || m.conn;
  const react = (e) => Promise.resolve().then(() => m.react(e)).catch(() => {});

  try {
    react('📖');
    const phP = sendPlaceholder(conn, m, 'Menyiapkan menu…');
    const data = await collect(m, { botConfig, db, uptime });
    const sent = await phP;
    await deliver(conn, m, createMenuHtml(data), `${data.bot.name} menu`, sent);
    react('✅');
  } catch (e) {
    console.error('[MENUHTML Error]', e);
    react('❌');
    m.reply(`❌ ${e.message}`);
  }
}

export { pluginConfig as config, handler };
