/*
 * catur — Catur HTML (AIRich): lawan AI (Mudah / Sulit / Ekstrem) atau 2 pemain
 * Pengaturan sebelum main: mode, tingkat AI, sisi, waktu, tema papan, petunjuk langkah.
 * Mesin catur lengkap (rokade, en passant, promosi, 50 langkah, pengulangan, stalemate),
 * AI jalan di Web Worker supaya tampilan tetap mulus.
 *
 * Pakai:   .aircatur   (alias: .caturhtml, .chessai)
 * Taruh di: plugins/game/catur.js
 *
 * Pengiriman: placeholder kecil dulu, lalu di-EDIT jadi papan (sendEdit) supaya tidak ngelag.
 */

import { randomUUID } from 'crypto';
import config from '../../config.js';

const pluginConfig = {
  name: 'aircatur',
  alias: ['caturhtml', 'chessai'],
  category: 'game',
  description: 'Catur HTML: lawan AI (mudah/sulit/ekstrem) atau 2 pemain',
  usage: '.aircatur',
  example: '.aircatur',
  cooldown: 8,
  isEnabled: true
};

const BOT_JID = '867051314767696@bot';

const escapeHtml = (t = '') => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');

const CSS = `:root{color-scheme:dark}
*{margin:0;padding:0;box-sizing:border-box;-webkit-tap-highlight-color:transparent;outline:none;-webkit-user-select:none;user-select:none}
html,body{background:transparent;color:#eef1f8;width:100%;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',sans-serif}
button{font-family:inherit;color:inherit;border:none;background:none;cursor:pointer}
.wrap{display:flex;justify-content:center;padding:10px}
.app{--l:#f0d9b5;--d:#b58863;--a:#8b9cff;--a2:#5eead4;--line:rgba(255,255,255,.08);--mute:#8b95a9;position:relative;width:100%;max-width:340px;border-radius:26px;padding:14px;overflow:hidden;background:linear-gradient(180deg,#131824 0%,#0b0e15 100%);border:1px solid var(--line);box-shadow:0 22px 46px rgba(0,0,0,.55);animation:enter .55s cubic-bezier(.2,.8,.2,1) both}
@keyframes enter{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}
.scr{display:none}
.scr.on{display:block;animation:scr .35s cubic-bezier(.2,.8,.2,1) both}
@keyframes scr{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}

/* ---------- pengaturan ---------- */
.hd{display:flex;align-items:center;gap:11px;margin:2px 0 14px}
.logo{width:40px;height:40px;border-radius:13px;background:linear-gradient(135deg,var(--a),var(--a2));display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(139,156,255,.35)}
.logo svg{width:30px;height:30px}
.ttl{font-size:22px;font-weight:800;letter-spacing:-.7px;line-height:1}
.sub{margin-top:4px;font-size:11px;color:var(--mute);font-weight:600}
.lb{margin:13px 2px 6px;font-size:9px;letter-spacing:1.6px;font-weight:700;color:var(--mute);text-transform:uppercase}
.hd+.lb{margin-top:4px}
.seg{position:relative;display:flex;padding:3px;border-radius:14px;background:rgba(255,255,255,.05);border:1px solid var(--line)}
.seg button{position:relative;z-index:1;flex:1;padding:9px 0;font-size:12.5px;font-weight:700;color:var(--mute);transition:color .25s ease}
.seg button.on{color:#fff}
.seg .pill{position:absolute;left:3px;top:3px;bottom:3px;width:calc((100% - 6px)/2);border-radius:11px;background:linear-gradient(135deg,rgba(139,156,255,.45),rgba(94,234,212,.3));box-shadow:0 0 16px rgba(139,156,255,.3);transition:transform .32s cubic-bezier(.3,.8,.2,1)}
.col{display:grid;grid-template-rows:1fr;transition:grid-template-rows .38s cubic-bezier(.3,.8,.2,1),opacity .28s ease}
.col>div{overflow:hidden;min-height:0}
.col.hide{grid-template-rows:0fr;opacity:0}
.lv{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}
.lv button,.sd button,.chips button{border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.04);transition:background .22s ease,border-color .22s ease,box-shadow .22s ease,transform .15s ease}
.lv button:active,.sd button:active,.chips button:active,.th button:active{transform:scale(.96)}
.lv button.on,.sd button.on,.chips button.on{background:linear-gradient(135deg,rgba(139,156,255,.24),rgba(94,234,212,.16));border-color:rgba(139,156,255,.6);box-shadow:0 0 18px rgba(139,156,255,.25)}
.lv button{padding:10px 4px 9px;display:flex;flex-direction:column;align-items:center;gap:4px}
.lv b{font-size:12.5px;font-weight:800;letter-spacing:-.2px}
.lv em{font-style:normal;font-size:9.5px;line-height:1.25;color:var(--mute);font-weight:600;text-align:center;min-height:24px}
.bars{display:flex;gap:3px;align-items:flex-end;height:14px}
.bars i{width:5px;border-radius:2px;background:rgba(255,255,255,.18);transition:background .22s ease}
.bars i:nth-child(1){height:6px}.bars i:nth-child(2){height:10px}.bars i:nth-child(3){height:14px}
.lv button[data-v=easy].on .bars i:nth-child(-n+1){background:#4ade80}
.lv button[data-v=hard].on .bars i:nth-child(-n+2){background:#fbbf24}
.lv button[data-v=extreme].on .bars i{background:#f87171}
.sd{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}
.sd button{padding:8px 4px;display:flex;flex-direction:column;align-items:center;gap:3px;font-size:11.5px;font-weight:700}
.sd svg{width:30px;height:30px}
.chips{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}
.chips button{padding:10px 0;font-size:12px;font-weight:700;color:#cfd5e4}
.chips button.on{color:#fff}
.th{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}
.th button{display:flex;flex-direction:column;align-items:center;gap:5px;padding:6px 0 7px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.04);font-size:10.5px;font-weight:700;color:#cfd5e4;transition:border-color .22s ease,box-shadow .22s ease,transform .15s ease}
.th button.on{border-color:rgba(139,156,255,.7);box-shadow:0 0 16px rgba(139,156,255,.28);color:#fff}
.sw{width:34px;height:34px;border-radius:8px;display:grid;grid-template-columns:1fr 1fr;overflow:hidden;box-shadow:0 0 0 1px rgba(0,0,0,.35)}
.tg{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px;padding:9px 12px;border-radius:13px;border:1px solid var(--line);background:rgba(255,255,255,.04);font-size:12px;font-weight:700;color:#d6dbea}
.tg small{display:block;margin-top:2px;font-size:10px;font-weight:600;color:var(--mute)}
.sw2{position:relative;flex:none;width:40px;height:23px;border-radius:12px;background:rgba(255,255,255,.14);transition:background .25s ease}
.sw2::after{content:'';position:absolute;left:3px;top:3px;width:17px;height:17px;border-radius:50%;background:#fff;transition:transform .28s cubic-bezier(.3,.8,.2,1)}
.sw2.on{background:linear-gradient(135deg,var(--a),var(--a2))}
.sw2.on::after{transform:translateX(17px)}
.cta{display:flex;align-items:center;justify-content:center;width:100%;margin-top:14px;padding:13px;border-radius:15px;background:linear-gradient(135deg,var(--a),var(--a2));color:#0a0c11;font-size:14px;font-weight:800;letter-spacing:-.1px;box-shadow:0 8px 22px rgba(94,234,212,.22);transition:transform .15s ease}
.cta:active{transform:scale(.98)}
.cta.ghost{margin-top:8px;background:rgba(255,255,255,.06);color:#dbe0ee;box-shadow:none;border:1px solid var(--line);font-size:12.5px}
.cta.hide{display:none}
.foot{margin-top:11px;text-align:center;font-size:9px;letter-spacing:2px;font-weight:700;color:rgba(255,255,255,.26)}

/* ---------- permainan ---------- */
.strip{display:flex;align-items:center;gap:9px;padding:6px 4px}
.av{position:relative;flex:none;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.07);border:2px solid transparent;transition:border-color .3s ease,box-shadow .3s ease}
.av svg{width:26px;height:26px}
.strip.act .av{border-color:var(--a2);box-shadow:0 0 14px rgba(94,234,212,.45)}
.nm{flex:1;min-width:0}
.nm b{display:block;font-size:12.5px;font-weight:800;letter-spacing:-.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nm b span{font-weight:600;color:var(--mute);font-size:10.5px;margin-left:4px}
.cap{display:flex;align-items:center;height:15px;margin-top:2px}
.cap svg{width:15px;height:15px;margin-right:-6px;filter:none}
.cap em{font-style:normal;margin-left:11px;font-size:10px;font-weight:800;color:#9fb0ff}
.clk{flex:none;min-width:62px;text-align:center;padding:6px 8px;border-radius:10px;background:rgba(255,255,255,.06);border:1px solid var(--line);font-size:15px;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:.3px;transition:background .25s ease,color .25s ease}
.strip.act .clk{background:rgba(94,234,212,.14);border-color:rgba(94,234,212,.45);color:#d9fff8}
.clk.low{color:#fecaca;animation:low 1s ease-in-out infinite}
@keyframes low{50%{background:rgba(248,113,113,.28)}}
.clk.off{display:none}

.board{position:relative;width:100%;aspect-ratio:1;border-radius:11px;overflow:hidden;display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);background:var(--d);box-shadow:0 10px 26px rgba(0,0,0,.5),0 0 0 1px rgba(0,0,0,.4);touch-action:none}
.c{position:relative;background:var(--l)}
.c.dk{background:var(--d)}
.c::before,.c::after{content:'';position:absolute;pointer-events:none}
.c::before{inset:0;transition:background .2s ease}
.c.last::before{background:rgba(255,214,10,.4)}
.c.sel::before{background:rgba(255,214,10,.68)}
.c.chk::before{background:radial-gradient(circle,rgba(255,40,40,.95) 0,rgba(255,40,40,.5) 42%,rgba(255,40,40,0) 78%)}
.c.mv::after{left:35%;top:35%;width:30%;height:30%;border-radius:50%;background:rgba(15,18,28,.42);animation:pop .22s ease both}
.c.cp::after{inset:4%;border-radius:50%;border:4px solid rgba(15,18,28,.4);animation:pop .22s ease both}
@keyframes pop{from{transform:scale(.4);opacity:0}to{transform:none;opacity:1}}
.c i{position:absolute;font-style:normal;font-size:8.5px;font-weight:800;line-height:1;pointer-events:none;z-index:1;color:var(--d)}
.c.dk i{color:var(--l)}
.c .rk{left:2px;top:2px}
.c .fl{right:2px;bottom:2px}
.pcs{position:absolute;inset:0;pointer-events:none;z-index:2}
.pc{position:absolute;left:0;top:0;width:12.5%;height:12.5%;transition:transform .26s cubic-bezier(.3,.8,.2,1),opacity .24s ease;will-change:transform}
.pc.drag{transition:none;z-index:9}
.pc.fly{z-index:6}
.pc.gone{opacity:0;transform-origin:center}
.pc svg{width:100%;height:100%;overflow:visible;display:block}
svg *{stroke-linejoin:round;stroke-linecap:round}
.pw path,.pw circle,.pw rect{fill:#fff;stroke:#141418;stroke-width:1.5}
.pw .d{fill:none;stroke:#6f7280;stroke-width:1.3}
.pw .e{fill:#141418;stroke:none}
.pb path,.pb circle,.pb rect{fill:#26262e;stroke:#050507;stroke-width:1.5}
.pb .d{fill:none;stroke:#a5a8b8;stroke-width:1.3}
.pb .e{fill:#e8e8f0;stroke:none}
.pcs .pw{filter:drop-shadow(0 0 1px rgba(0,0,0,.9)) drop-shadow(0 2px 1px rgba(0,0,0,.28))}
.pcs .pb{filter:drop-shadow(0 0 1px rgba(255,255,255,.95)) drop-shadow(0 2px 1px rgba(0,0,0,.28))}

.ov{position:absolute;inset:0;z-index:20;display:none;align-items:center;justify-content:center;background:rgba(8,10,16,.8)}
.ov.on{display:flex;animation:scr .3s ease both}
.card{width:78%;padding:16px 14px 14px;border-radius:18px;text-align:center;background:linear-gradient(180deg,#1b2231,#121722);border:1px solid rgba(255,255,255,.12);box-shadow:0 20px 40px rgba(0,0,0,.6)}
.card h3{font-size:21px;font-weight:800;letter-spacing:-.6px}
.card p{margin-top:5px;font-size:12px;color:var(--mute);font-weight:600;line-height:1.4}
.card .cta{margin-top:12px;padding:11px;font-size:13px}
.card .cta.ghost{margin-top:7px}
.pro{display:flex;gap:8px;justify-content:center;margin-top:12px}
.pro button{width:52px;height:52px;border-radius:13px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.16);transition:transform .15s ease,background .2s ease}
.pro button:active{transform:scale(.92);background:rgba(139,156,255,.4)}
.pro svg{width:100%;height:100%;display:block}

.stat{display:flex;align-items:center;justify-content:center;gap:8px;margin:0;min-height:26px;transition:opacity .2s ease;font-size:12px;font-weight:700;color:#cfd5e4}
.stat .dot{width:9px;height:9px;border-radius:50%;background:#fff;border:2px solid #141418;box-shadow:0 0 0 1px rgba(255,255,255,.35);transition:background .3s ease}
.stat .dot.b{background:#1c1c22;border-color:#e8e8f0}
.stat.chkd{color:#fecaca}
.stat.think .dot{animation:pulse 1s ease-in-out infinite}
@keyframes pulse{50%{transform:scale(1.5);opacity:.55}}
.stat .dots::after{content:'';animation:dd 1.2s steps(4,end) infinite}
@keyframes dd{0%{content:''}25%{content:'.'}50%{content:'..'}75%{content:'...'}}
.mvs{display:flex;gap:5px;align-items:center;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;padding:2px 1px 8px;-webkit-overflow-scrolling:touch;min-height:31px}
.mvs::-webkit-scrollbar{display:none}
.mvs span{flex:none;font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;color:#c4cbdc}
.mvs .n{color:var(--mute);font-size:10px;margin-left:3px}
.mvs .m{padding:4px 8px;border-radius:8px;background:rgba(255,255,255,.06)}
.mvs .m.cur{background:rgba(139,156,255,.28);color:#fff}
.mvs .empty{color:var(--mute);font-weight:600}
.acts{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.acts button{display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 0 7px;border-radius:13px;border:1px solid var(--line);background:rgba(255,255,255,.05);font-size:10px;font-weight:700;color:#d6dbea;transition:transform .15s ease,background .2s ease,color .2s ease,opacity .2s ease}
.acts button:active{transform:scale(.95);background:rgba(255,255,255,.1)}
.acts button.warn{color:#fecaca;border-color:rgba(248,113,113,.5);background:rgba(248,113,113,.14)}
.acts button:disabled{opacity:.35}
.acts svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
@media (prefers-reduced-motion:reduce){.pc,.col,.seg .pill,.app,.scr.on{transition:none;animation:none}}
.av .pb,.cap .pb{filter:drop-shadow(0 0 1px rgba(255,255,255,.95)) drop-shadow(0 0 1px rgba(255,255,255,.5))}
.av .pw,.cap .pw{filter:drop-shadow(0 0 1px rgba(0,0,0,.9))}
.cap svg{width:17px;height:17px;margin-right:-7px}

/* ---------- umpan balik langkah ---------- */
.arw{position:absolute;inset:0;width:100%;height:100%;z-index:4;pointer-events:none;opacity:0;transition:opacity .25s ease}
.arw.on{opacity:1}
.toast{position:absolute;left:50%;top:50%;z-index:15;display:flex;align-items:center;gap:9px;max-width:100%;padding:6px 14px 6px 7px;border-radius:30px;background:rgba(18,22,34,.98);border:1px solid rgba(255,255,255,.14);box-shadow:0 8px 22px rgba(0,0,0,.5);pointer-events:none;opacity:0;transform:translate(-50%,-30%) scale(.92);transition:opacity .22s ease,transform .38s cubic-bezier(.3,1.4,.4,1);--k:#8b9cff}
.toast.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.toast.on+.stat{opacity:0}
.statw{position:relative;display:flex;align-items:center;justify-content:center;min-height:44px;margin:2px 0 0}
.toast b{flex:none;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--k);color:#0a0c11;font-size:12px;font-weight:900;letter-spacing:-.5px}
.toast strong{display:block;font-size:12.5px;font-weight:800;letter-spacing:-.2px;color:var(--k);white-space:nowrap}
.toast small{display:block;margin-top:1px;font-size:10.5px;font-weight:600;color:#aab3c8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px}
.toast.best{--k:#2dd4bf}.toast.great{--k:#4ade80}.toast.good{--k:#a3e635}.toast.inacc{--k:#facc15}.toast.mistake{--k:#fb923c}.toast.blunder{--k:#f87171}.toast.hint{--k:#8b9cff}
.bdg{position:absolute;left:0;top:0;width:12.5%;height:12.5%;z-index:5;pointer-events:none;transition:transform .26s cubic-bezier(.3,.8,.2,1)}
.bdg b{position:absolute;right:-5%;top:-7%;width:46%;height:46%;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#0a0c11;font-weight:900;letter-spacing:-.5px;line-height:1;box-shadow:0 2px 6px rgba(0,0,0,.55),0 0 0 1.5px rgba(10,12,17,.85);animation:bpop .38s cubic-bezier(.3,1.5,.4,1) both}
@keyframes bpop{from{transform:scale(.2);opacity:0}to{transform:none;opacity:1}}
.evb{position:relative;height:15px;margin:8px 2px 0;border-radius:8px;overflow:hidden;background:#242836;border:1px solid var(--line)}
.evb i{position:absolute;left:0;top:0;bottom:0;width:50%;background:linear-gradient(90deg,#e9ecf5,#ffffff);transition:width .55s cubic-bezier(.3,.8,.2,1)}
.evb span{position:absolute;top:0;bottom:0;display:flex;align-items:center;padding:0 6px;font-size:9.5px;font-weight:800;font-variant-numeric:tabular-nums;color:#11141c;left:0}
.evb.dk span{left:auto;right:0;color:#e6e9f4}
.evb.off{display:none}
.endA{margin-top:9px;font-size:11px;font-weight:700;color:#cfd5e4;line-height:1.7}
.endA:empty{display:none}
.endA .acc{display:inline-block;margin-bottom:3px;padding:3px 11px;border-radius:12px;background:linear-gradient(135deg,rgba(139,156,255,.28),rgba(94,234,212,.2));border:1px solid rgba(139,156,255,.4);color:#fff;font-size:12px}
.endA i{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 3px;margin:0 2px 0 7px;border-radius:8px;font-style:normal;font-size:9px;font-weight:900;color:#0a0c11}
.acts button.busy{opacity:.55;pointer-events:none}
`;

const BODY = `<div class="wrap">
<div class="app" id="app">

  <section class="scr on" id="scSetup">
    <div class="hd">
      <span class="logo" id="logo"></span>
      <div><div class="ttl">Catur</div><div class="sub">Atur permainan sebelum mulai</div></div>
    </div>

    <div class="lb">Mode</div>
    <div class="seg" id="gMode"><i class="pill" id="modePill"></i><button data-v="ai" class="on">Lawan AI</button><button data-v="pvp">2 Pemain</button></div>

    <div class="col" id="colAI"><div>
      <div class="lb">Tingkat AI</div>
      <div class="lv" id="gLevel">
        <button data-v="easy"><span class="bars"><i></i><i></i><i></i></span><b>Mudah</b><em>Santai, sering salah langkah</em></button>
        <button data-v="hard"><span class="bars"><i></i><i></i><i></i></span><b>Sulit</b><em>Taktis, jarang salah</em></button>
        <button data-v="extreme"><span class="bars"><i></i><i></i><i></i></span><b>Ekstrem</b><em>Hitung dalam, sangat sulit</em></button>
      </div>
      <div class="lb">Main sebagai</div>
      <div class="sd" id="gSide">
        <button data-v="w"></button>
        <button data-v="b"></button>
        <button data-v="r"></button>
      </div>
    </div></div>

    <div class="lb">Waktu per pemain</div>
    <div class="chips" id="gTime">
      <button data-v="0">Bebas</button><button data-v="180">3 mnt</button><button data-v="300">5 mnt</button><button data-v="600">10 mnt</button>
    </div>

    <div class="lb">Tema papan</div>
    <div class="th" id="gTheme"></div>

    <div class="tg" id="rowHints"><div>Tampilkan langkah legal<small>Titik pada petak tujuan</small></div><span class="sw2 on" id="swHints"></span></div>
    <div class="tg" id="rowAnal"><div>Analisis &amp; notifikasi langkah<small>Nilai tiap langkah, panah saran, bar evaluasi</small></div><span class="sw2 on" id="swAnal"></span></div>
    <div class="col hide" id="colFlip"><div>
      <div class="tg"><div>Putar papan otomatis<small>Papan menghadap pemain yang jalan</small></div><span class="sw2" id="swFlip"></span></div>
    </div></div>

    <button class="cta" id="btnStart">Mulai Main</button>
    <button class="cta ghost hide" id="btnResume">Lanjutkan permainan</button>
    <div class="foot">__BOT__</div>
  </section>

  <section class="scr" id="scGame">
    <div class="strip" id="stTop"><div class="av"></div><div class="nm"><b></b><div class="cap"></div></div><div class="clk"></div></div>
    <div class="board" id="board">
      <div class="pcs" id="pcs"></div>
      <svg class="arw" id="arw" viewBox="0 0 8 8"></svg>
      <div class="ov" id="ovPromo"><div class="card"><h3>Promosi</h3><p>Pilih bidak pengganti</p><div class="pro" id="proBtns"></div></div></div>
      <div class="ov" id="ovEnd"><div class="card"><h3 id="endT"></h3><p id="endS"></p><div class="endA" id="endA"></div><button class="cta" id="btnAgain">Main Lagi</button><button class="cta ghost" id="btnSetup">Ubah Pengaturan</button></div></div>
    </div>
    <div class="strip" id="stBot"><div class="av"></div><div class="nm"><b></b><div class="cap"></div></div><div class="clk"></div></div>
    <div class="evb" id="evb"><i id="evf"></i><span id="evt">0.0</span></div>
    <div class="statw">
      <div class="toast" id="toast"><b id="tSym"></b><div><strong id="tTit"></strong><small id="tSub"></small></div></div>
      <div class="stat" id="stat"><i class="dot" id="statDot"></i><span id="statTx"></span></div>
    </div>
    <div class="mvs" id="mvs"></div>
    <div class="acts">
      <button id="bUndo"><svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>Undo</button>
      <button id="bHint"><svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>Petunjuk</button>
      <button id="bFlip"><svg viewBox="0 0 24 24"><path d="M7 4v16M7 20l-3-3M7 20l3-3"/><path d="M17 20V4M17 4l-3 3M17 4l3 3"/></svg>Putar</button>
      <button id="bResign"><svg viewBox="0 0 24 24"><path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/></svg>Menyerah</button>
      <button id="bMenu"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>Atur</button>
    </div>
  </section>

</div>
</div>
`;

const SCRIPT = `function EngineModule() {
  'use strict';

  var VAL = [0, 100, 320, 330, 500, 900, 0];
  var MATE = 30000, INF = 32000, MAXPLY = 96;
  var KN = [-33, -31, -18, -14, 14, 18, 31, 33];
  var KG = [-17, -16, -15, -1, 1, 15, 16, 17];
  var BD = [-17, -15, 15, 17];
  var RD = [-16, -1, 1, 16];
  var FL_EP = 1, FL_CK = 2, FL_CQ = 3, FL_DP = 4;
  var LETTERS = 'PNBRQK';

  var CM = new Int8Array(128);
  for (var ci = 0; ci < 128; ci++) CM[ci] = 15;
  CM[4] = 12; CM[0] = 13; CM[7] = 14; CM[116] = 3; CM[112] = 7; CM[119] = 11;

  /* ---------- zobrist ---------- */
  var seed = 0x2545F491 | 0;
  function rnd() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; }
  var ZP = new Int32Array(13 * 128);
  var ZC = new Int32Array(16);
  var ZE = new Int32Array(129);
  var ZS;
  (function () {
    var i;
    for (i = 0; i < ZP.length; i++) ZP[i] = rnd();
    for (i = 0; i < 16; i++) ZC[i] = rnd();
    for (i = 1; i < 129; i++) ZE[i] = rnd();
    ZE[0] = 0;
    ZS = rnd();
  })();

  /* ---------- piece-square tables (sudut pandang putih, a8 di indeks 0) ---------- */
  var T_P = [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0];
  var T_N = [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50];
  var T_B = [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20];
  var T_R = [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0];
  var T_Q = [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20];
  var T_KM = [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20];
  var T_KE = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];
  var TABLES = [null, T_P, T_N, T_B, T_R, T_Q];
  var PW = [], PB = [], KMW = new Int16Array(128), KMB = new Int16Array(128), KEW = new Int16Array(128), KEB = new Int16Array(128);
  (function () {
    var t, sq;
    for (t = 1; t <= 5; t++) { PW[t] = new Int16Array(128); PB[t] = new Int16Array(128); }
    for (sq = 0; sq < 128; sq++) {
      if (sq & 0x88) continue;
      var r = sq >> 4, f = sq & 7;
      var iw = (7 - r) * 8 + f, ib = r * 8 + f;
      for (t = 1; t <= 5; t++) { PW[t][sq] = TABLES[t][iw]; PB[t][sq] = TABLES[t][ib]; }
      KMW[sq] = T_KM[iw]; KMB[sq] = T_KM[ib]; KEW[sq] = T_KE[iw]; KEB[sq] = T_KE[ib];
    }
  })();
  var PASS = [0, 5, 10, 20, 35, 60, 100, 0];

  /* ---------- posisi ---------- */
  function Pos() {
    this.b = new Int8Array(128);
    this.ks = [4, 116];
    this.side = 1; this.cast = 0; this.ep = -1; this.half = 0; this.hash = 0;
    this.uCap = new Int8Array(2048); this.uCast = new Int8Array(2048); this.uEp = new Int16Array(2048);
    this.uHalf = new Int16Array(2048); this.uHash = new Int32Array(2048);
    this.sp = 0;
    this.hist = new Int32Array(2048); this.hp = 0;
  }

  Pos.prototype.computeHash = function () {
    var h = 0, sq, pc;
    for (sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      pc = this.b[sq];
      if (pc) h ^= ZP[(pc + 6) * 128 + sq];
    }
    if (this.side === -1) h ^= ZS;
    h ^= ZC[this.cast]; h ^= ZE[this.ep + 1];
    return h;
  };

  Pos.prototype.setFEN = function (fen) {
    var parts = fen.split(' '), rows = parts[0].split('/'), r, i, ch, f, map = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };
    this.b.fill(0);
    for (r = 0; r < 8; r++) {
      f = 0;
      for (i = 0; i < rows[r].length; i++) {
        ch = rows[r].charAt(i);
        if (ch >= '1' && ch <= '8') { f += parseInt(ch, 10); continue; }
        var lower = ch.toLowerCase(), sq = (7 - r) * 16 + f;
        var pc = map[lower] * (ch === lower ? -1 : 1);
        this.b[sq] = pc;
        if (pc === 6) this.ks[0] = sq;
        if (pc === -6) this.ks[1] = sq;
        f++;
      }
    }
    this.side = parts[1] === 'b' ? -1 : 1;
    var c = parts[2] || '-';
    this.cast = (c.indexOf('K') >= 0 ? 1 : 0) | (c.indexOf('Q') >= 0 ? 2 : 0) | (c.indexOf('k') >= 0 ? 4 : 0) | (c.indexOf('q') >= 0 ? 8 : 0);
    var e = parts[3] || '-';
    this.ep = e === '-' ? -1 : (e.charCodeAt(0) - 97) + (parseInt(e.charAt(1), 10) - 1) * 16;
    this.half = parseInt(parts[4] || '0', 10) || 0;
    this.sp = 0; this.hp = 0;
    this.hash = this.computeHash();
    this.hist[this.hp++] = this.hash;
  };

  Pos.prototype.reset = function () {
    this.setFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  };

  Pos.prototype.isAtt = function (sq, by) {
    var b = this.b, a, i, d, t;
    if (by === 1) {
      a = sq - 15; if (!(a & 0x88) && b[a] === 1) return true;
      a = sq - 17; if (!(a & 0x88) && b[a] === 1) return true;
    } else {
      a = sq + 15; if (!(a & 0x88) && b[a] === -1) return true;
      a = sq + 17; if (!(a & 0x88) && b[a] === -1) return true;
    }
    var kn = 2 * by, kg = 6 * by;
    for (i = 0; i < 8; i++) {
      a = sq + KN[i]; if (!(a & 0x88) && b[a] === kn) return true;
      a = sq + KG[i]; if (!(a & 0x88) && b[a] === kg) return true;
    }
    var bs = 3 * by, rk = 4 * by, qn = 5 * by;
    for (i = 0; i < 4; i++) {
      d = BD[i]; a = sq + d;
      while (!(a & 0x88)) { t = b[a]; if (t !== 0) { if (t === bs || t === qn) return true; break; } a += d; }
      d = RD[i]; a = sq + d;
      while (!(a & 0x88)) { t = b[a]; if (t !== 0) { if (t === rk || t === qn) return true; break; } a += d; }
    }
    return false;
  };

  Pos.prototype.inCheck = function () {
    return this.isAtt(this.ks[this.side === 1 ? 0 : 1], -this.side);
  };

  /* sesudah make(): apakah raja pihak yang baru jalan diserang? */
  Pos.prototype.illegal = function () {
    return this.isAtt(this.ks[this.side === 1 ? 1 : 0], this.side);
  };

  Pos.prototype.make = function (m) {
    var b = this.b, from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = (m >> 17) & 7, side = this.side;
    var pc = b[from], cap = b[to], sp = this.sp++;
    this.uCap[sp] = cap; this.uCast[sp] = this.cast; this.uEp[sp] = this.ep; this.uHalf[sp] = this.half; this.uHash[sp] = this.hash;
    var h = this.hash ^ ZC[this.cast] ^ ZE[this.ep + 1];
    h ^= ZP[(pc + 6) * 128 + from];
    b[from] = 0;
    if (flag === FL_EP) {
      var cs = to - 16 * side, cp = b[cs];
      h ^= ZP[(cp + 6) * 128 + cs]; b[cs] = 0; this.uCap[sp] = cp;
    } else if (cap) {
      h ^= ZP[(cap + 6) * 128 + to];
    }
    var np = promo ? side * promo : pc;
    b[to] = np; h ^= ZP[(np + 6) * 128 + to];
    if (flag === FL_CK) {
      var rk = side * 4; b[from + 3] = 0; b[from + 1] = rk;
      h ^= ZP[(rk + 6) * 128 + from + 3] ^ ZP[(rk + 6) * 128 + from + 1];
    } else if (flag === FL_CQ) {
      var rq = side * 4; b[from - 4] = 0; b[from - 1] = rq;
      h ^= ZP[(rq + 6) * 128 + from - 4] ^ ZP[(rq + 6) * 128 + from - 1];
    }
    if (pc === 6 || pc === -6) this.ks[side === 1 ? 0 : 1] = to;
    this.cast &= CM[from] & CM[to];
    this.ep = flag === FL_DP ? ((from + to) >> 1) : -1;
    this.half = (pc === 1 || pc === -1 || cap !== 0 || flag === FL_EP) ? 0 : this.half + 1;
    h ^= ZC[this.cast] ^ ZE[this.ep + 1] ^ ZS;
    this.side = -side; this.hash = h; this.hist[this.hp++] = h;
  };

  Pos.prototype.unmake = function (m) {
    var b = this.b, from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = (m >> 17) & 7;
    var side = -this.side, sp = --this.sp;
    this.hp--;
    var pc = promo ? side : b[to];
    b[from] = pc; b[to] = 0;
    if (flag === FL_EP) b[to - 16 * side] = this.uCap[sp];
    else b[to] = this.uCap[sp];
    if (flag === FL_CK) { b[from + 1] = 0; b[from + 3] = side * 4; }
    else if (flag === FL_CQ) { b[from - 1] = 0; b[from - 4] = side * 4; }
    if (pc === 6 || pc === -6) this.ks[side === 1 ? 0 : 1] = from;
    this.side = side; this.cast = this.uCast[sp]; this.ep = this.uEp[sp]; this.half = this.uHalf[sp]; this.hash = this.uHash[sp];
  };

  Pos.prototype.makeNull = function () {
    var sp = this.sp++;
    this.uEp[sp] = this.ep; this.uHash[sp] = this.hash; this.uHalf[sp] = this.half;
    this.hash ^= ZE[this.ep + 1] ^ ZS;
    this.ep = -1; this.side = -this.side; this.half++;
    this.hist[this.hp++] = this.hash;
  };

  Pos.prototype.unmakeNull = function () {
    var sp = --this.sp;
    this.hp--;
    this.side = -this.side; this.ep = this.uEp[sp]; this.hash = this.uHash[sp]; this.half = this.uHalf[sp];
  };

  Pos.prototype.gen = function (out, capsOnly) {
    out.length = 0;
    var b = this.b, side = this.side, sq, pc, to, t, i, d, a;
    for (sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      pc = b[sq] * side;
      if (pc <= 0) continue;
      if (pc === 1) {
        var dir = 16 * side, r = sq >> 4;
        var promoRank = side === 1 ? 6 : 1, startRank = side === 1 ? 1 : 6;
        to = sq + dir;
        if (b[to] === 0 && (!capsOnly || r === promoRank)) {
          if (r === promoRank) {
            out.push(sq | (to << 7) | (5 << 14), sq | (to << 7) | (4 << 14), sq | (to << 7) | (3 << 14), sq | (to << 7) | (2 << 14));
          } else {
            out.push(sq | (to << 7));
            if (r === startRank && b[to + dir] === 0) out.push(sq | ((to + dir) << 7) | (FL_DP << 17));
          }
        }
        for (d = -1; d <= 1; d += 2) {
          to = sq + dir + d;
          if (to & 0x88) continue;
          t = b[to];
          if (t * side < 0) {
            if (r === promoRank) out.push(sq | (to << 7) | (5 << 14), sq | (to << 7) | (4 << 14), sq | (to << 7) | (3 << 14), sq | (to << 7) | (2 << 14));
            else out.push(sq | (to << 7));
          } else if (t === 0 && to === this.ep) {
            out.push(sq | (to << 7) | (FL_EP << 17));
          }
        }
      } else if (pc === 2 || pc === 6) {
        var offs = pc === 2 ? KN : KG;
        for (i = 0; i < 8; i++) {
          to = sq + offs[i];
          if (to & 0x88) continue;
          t = b[to];
          if (t === 0) { if (!capsOnly) out.push(sq | (to << 7)); }
          else if (t * side < 0) out.push(sq | (to << 7));
        }
        if (pc === 6 && !capsOnly) {
          if (side === 1 && sq === 4) {
            if ((this.cast & 1) && b[5] === 0 && b[6] === 0 && b[7] === 4 && !this.isAtt(4, -1) && !this.isAtt(5, -1)) out.push(4 | (6 << 7) | (FL_CK << 17));
            if ((this.cast & 2) && b[3] === 0 && b[2] === 0 && b[1] === 0 && b[0] === 4 && !this.isAtt(4, -1) && !this.isAtt(3, -1)) out.push(4 | (2 << 7) | (FL_CQ << 17));
          } else if (side === -1 && sq === 116) {
            if ((this.cast & 4) && b[117] === 0 && b[118] === 0 && b[119] === -4 && !this.isAtt(116, 1) && !this.isAtt(117, 1)) out.push(116 | (118 << 7) | (FL_CK << 17));
            if ((this.cast & 8) && b[115] === 0 && b[114] === 0 && b[113] === 0 && b[112] === -4 && !this.isAtt(116, 1) && !this.isAtt(115, 1)) out.push(116 | (114 << 7) | (FL_CQ << 17));
          }
        }
      } else {
        var n1 = pc === 4 ? 0 : 0, k;
        for (k = 0; k < 2; k++) {
          if (k === 0 && pc === 4) continue;
          if (k === 1 && pc === 3) continue;
          var dirs = k === 0 ? BD : RD;
          for (i = 0; i < 4; i++) {
            d = dirs[i]; a = sq + d;
            while (!(a & 0x88)) {
              t = b[a];
              if (t === 0) { if (!capsOnly) out.push(sq | (a << 7)); }
              else { if (t * side < 0) out.push(sq | (a << 7)); break; }
              a += d;
            }
          }
        }
      }
    }
    return out;
  };

  Pos.prototype.legal = function () {
    var pseudo = this.gen([], false), res = [], i;
    for (i = 0; i < pseudo.length; i++) {
      this.make(pseudo[i]);
      if (!this.illegal()) res.push(pseudo[i]);
      this.unmake(pseudo[i]);
    }
    return res;
  };

  Pos.prototype.hasNonPawn = function () {
    var b = this.b, side = this.side, sq, pc;
    for (sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      pc = b[sq] * side;
      if (pc > 1 && pc < 6) return true;
    }
    return false;
  };

  /* ---------- notasi ---------- */
  function sqName(sq) { return String.fromCharCode(97 + (sq & 7)) + String.fromCharCode(49 + (sq >> 4)); }

  Pos.prototype.san = function (m) {
    var from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = (m >> 17) & 7;
    var pc = Math.abs(this.b[from]), s = '', i;
    if (flag === FL_CK) s = 'O-O';
    else if (flag === FL_CQ) s = 'O-O-O';
    else {
      var cap = this.b[to] !== 0 || flag === FL_EP;
      if (pc !== 1) {
        s += LETTERS.charAt(pc - 1);
        var others = this.legal(), sameFile = false, sameRank = false, any = false;
        for (i = 0; i < others.length; i++) {
          var o = others[i], of = o & 127;
          if (o === m || ((o >> 7) & 127) !== to || of === from) continue;
          if (Math.abs(this.b[of]) !== pc) continue;
          any = true;
          if ((of & 7) === (from & 7)) sameFile = true;
          if ((of >> 4) === (from >> 4)) sameRank = true;
        }
        if (any) {
          if (!sameFile) s += String.fromCharCode(97 + (from & 7));
          else if (!sameRank) s += String.fromCharCode(49 + (from >> 4));
          else s += sqName(from);
        }
      } else if (cap) s += String.fromCharCode(97 + (from & 7));
      if (cap) s += 'x';
      s += sqName(to);
      if (promo) s += '=' + LETTERS.charAt(promo - 1);
    }
    this.make(m);
    if (this.inCheck()) s += this.legal().length === 0 ? '#' : '+';
    this.unmake(m);
    return s;
  };

  Pos.prototype.insufficient = function () {
    var b = this.b, sq, pc, minors = 0, other = 0;
    for (sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      pc = Math.abs(b[sq]);
      if (pc === 2 || pc === 3) minors++;
      else if (pc === 1 || pc === 4 || pc === 5) other++;
    }
    return other === 0 && minors <= 1;
  };

  Pos.prototype.repetitions = function () {
    var n = 1, h = this.hash, i, lim = this.hp - 1 - this.half;
    if (lim < 0) lim = 0;
    for (i = this.hp - 3; i >= lim; i -= 2) if (this.hist[i] === h) n++;
    return n;
  };

  /* ---------- evaluasi ---------- */
  var wf = new Int8Array(8), bf = new Int8Array(8), wMin = new Int8Array(8), bMax = new Int8Array(8);
  var wpl = new Int16Array(16), bpl = new Int16Array(16);

  function evaluate(pos) {
    var b = pos.b, score = 0, wnp = 0, bnp = 0, wbs = 0, bbs = 0, wn = 0, bn = 0, sq, pc, t, i, f, r;
    for (i = 0; i < 8; i++) { wf[i] = 0; bf[i] = 0; wMin[i] = 8; bMax[i] = -1; }
    var wk = 0, bk = 0;
    for (sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      pc = b[sq];
      if (pc === 0) continue;
      if (pc > 0) {
        if (pc === 6) { wk = sq; continue; }
        score += VAL[pc] + PW[pc][sq];
        if (pc === 1) { f = sq & 7; r = sq >> 4; wf[f]++; if (r < wMin[f]) wMin[f] = r; wpl[wn++] = sq; }
        else { wnp += VAL[pc]; if (pc === 3) wbs++; }
      } else {
        t = -pc;
        if (t === 6) { bk = sq; continue; }
        score -= VAL[t] + PB[t][sq];
        if (t === 1) { f = sq & 7; r = sq >> 4; bf[f]++; if (r > bMax[f]) bMax[f] = r; bpl[bn++] = sq; }
        else { bnp += VAL[t]; if (t === 3) bbs++; }
      }
    }
    var phase = ((wnp + bnp) * 256 / 4800) | 0; if (phase > 256) phase = 256;
    score += (KMW[wk] * phase + KEW[wk] * (256 - phase)) >> 8;
    score -= (KMB[bk] * phase + KEB[bk] * (256 - phase)) >> 8;
    if (wbs >= 2) score += 30;
    if (bbs >= 2) score -= 30;
    var ff, pass;
    for (i = 0; i < wn; i++) {
      sq = wpl[i]; f = sq & 7; r = sq >> 4; pass = true;
      for (ff = f - 1; ff <= f + 1; ff++) { if (ff < 0 || ff > 7) continue; if (bMax[ff] > r) { pass = false; break; } }
      if (pass) score += PASS[r];
    }
    for (i = 0; i < bn; i++) {
      sq = bpl[i]; f = sq & 7; r = sq >> 4; pass = true;
      for (ff = f - 1; ff <= f + 1; ff++) { if (ff < 0 || ff > 7) continue; if (wMin[ff] < r) { pass = false; break; } }
      if (pass) score -= PASS[7 - r];
    }
    for (f = 0; f < 8; f++) {
      if (wf[f] > 1) score -= 12 * (wf[f] - 1);
      if (bf[f] > 1) score += 12 * (bf[f] - 1);
      if (wf[f] > 0 && (f === 0 || wf[f - 1] === 0) && (f === 7 || wf[f + 1] === 0)) score -= 10 * wf[f];
      if (bf[f] > 0 && (f === 0 || bf[f - 1] === 0) && (f === 7 || bf[f + 1] === 0)) score += 10 * bf[f];
    }
    return (pos.side === 1 ? score : -score) + 8;
  }

  /* ---------- pencarian ---------- */
  var TTN = 1 << 18, TTM = TTN - 1;
  var ttKey = new Int32Array(TTN), ttDep = new Int8Array(TTN), ttFlag = new Int8Array(TTN), ttScore = new Int32Array(TTN), ttMove = new Int32Array(TTN);
  var killers = new Int32Array(MAXPLY * 2), history = new Int32Array(32768);
  var plyMv = [], plySc = [];
  for (var pi = 0; pi < MAXPLY + 2; pi++) { plyMv.push([]); plySc.push([]); }
  var nodes = 0, stop = false, deadline = 0, canStop = false, rootMove = 0, rootScore = 0;

  function clearTT() {
    ttKey.fill(0); ttMove.fill(0); history.fill(0); killers.fill(0);
  }

  function orderScore(pos, m, ttm, ply) {
    if (m === ttm) return 1000000;
    var to = (m >> 7) & 127, flag = (m >> 17) & 7, promo = (m >> 14) & 7, cap = pos.b[to];
    if (cap !== 0 || flag === FL_EP) {
      var v = flag === FL_EP ? 1 : Math.abs(cap), a = Math.abs(pos.b[m & 127]);
      return 200000 + v * 10 - a + (promo ? 5000 : 0);
    }
    if (promo) return 190000 + promo;
    if (m === killers[ply * 2]) return 150000;
    if (m === killers[ply * 2 + 1]) return 140000;
    return history[(pos.side === 1 ? 0 : 16384) + (m & 127) * 128 + to] > 100000 ? 100000 : history[(pos.side === 1 ? 0 : 16384) + (m & 127) * 128 + to];
  }

  function qsearch(pos, alpha, beta, ply) {
    if ((++nodes & 2047) === 0 && canStop && Date.now() > deadline) stop = true;
    if (stop) return 0;
    var stand = evaluate(pos);
    if (ply >= MAXPLY - 1) return stand;
    if (stand >= beta) return stand;
    var best = stand;
    if (stand > alpha) alpha = stand;
    var mv = plyMv[ply], sc = plySc[ply], n, i, j;
    pos.gen(mv, true);
    n = mv.length;
    for (i = 0; i < n; i++) sc[i] = orderScore(pos, mv[i], 0, ply);
    for (i = 0; i < n; i++) {
      var bi = i, bs = sc[i];
      for (j = i + 1; j < n; j++) if (sc[j] > bs) { bs = sc[j]; bi = j; }
      if (bi !== i) { var tm = mv[i]; mv[i] = mv[bi]; mv[bi] = tm; sc[bi] = sc[i]; sc[i] = bs; }
      var m = mv[i], cap = pos.b[(m >> 7) & 127];
      if (!((m >> 14) & 7) && stand + VAL[cap < 0 ? -cap : cap] + 200 < alpha && ((m >> 17) & 7) !== FL_EP) continue;
      pos.make(m);
      if (pos.illegal()) { pos.unmake(m); continue; }
      var score = -qsearch(pos, -beta, -alpha, ply + 1);
      pos.unmake(m);
      if (stop) return 0;
      if (score > best) {
        best = score;
        if (score > alpha) { alpha = score; if (alpha >= beta) return best; }
      }
    }
    return best;
  }

  function search(pos, depth, alpha, beta, ply, nullOk) {
    if ((++nodes & 2047) === 0 && canStop && Date.now() > deadline) stop = true;
    if (stop) return 0;
    var alpha0 = alpha, inChk = pos.inCheck(), i, j;
    if (ply > 0) {
      if (pos.half >= 100) return 0;
      var lim = pos.hp - 1 - pos.half, h = pos.hash;
      if (lim < 0) lim = 0;
      for (i = pos.hp - 3; i >= lim; i -= 2) if (pos.hist[i] === h) return 0;
    }
    if (inChk) depth++;
    if (depth <= 0) return qsearch(pos, alpha, beta, ply);
    if (ply >= MAXPLY - 1) return evaluate(pos);

    var idx = pos.hash & TTM, ttm = 0;
    if (ttKey[idx] === pos.hash) {
      ttm = ttMove[idx];
      if (ply > 0 && ttDep[idx] >= depth) {
        var s = ttScore[idx], fl = ttFlag[idx];
        if (s > MATE - 200) s -= ply; else if (s < -MATE + 200) s += ply;
        if (fl === 0) return s;
        if (fl === 1 && s >= beta) return s;
        if (fl === 2 && s <= alpha) return s;
      }
    }

    if (nullOk && !inChk && depth >= 3 && ply > 0 && beta < MATE - 200 && pos.hasNonPawn()) {
      pos.makeNull();
      var ns = -search(pos, depth - 3, -beta, -beta + 1, ply + 1, false);
      pos.unmakeNull();
      if (stop) return 0;
      if (ns >= beta) return beta;
    }

    var mv = plyMv[ply], sc = plySc[ply], n;
    pos.gen(mv, false);
    n = mv.length;
    for (i = 0; i < n; i++) sc[i] = orderScore(pos, mv[i], ttm, ply);

    var best = -INF, bestMove = 0, legal = 0;
    for (i = 0; i < n; i++) {
      var bi = i, bs = sc[i];
      for (j = i + 1; j < n; j++) if (sc[j] > bs) { bs = sc[j]; bi = j; }
      if (bi !== i) { var tm = mv[i]; mv[i] = mv[bi]; mv[bi] = tm; sc[bi] = sc[i]; sc[i] = bs; }
      var m = mv[i], to = (m >> 7) & 127;
      var isCap = pos.b[to] !== 0 || ((m >> 17) & 7) === FL_EP, isPromo = ((m >> 14) & 7) !== 0;
      var hidx = (pos.side === 1 ? 0 : 16384) + (m & 127) * 128 + to;
      pos.make(m);
      if (pos.illegal()) { pos.unmake(m); continue; }
      legal++;
      var score, nd = depth - 1;
      if (legal === 1) {
        score = -search(pos, nd, -beta, -alpha, ply + 1, true);
      } else {
        var red = 0;
        if (depth >= 3 && legal > 4 && !inChk && !isCap && !isPromo) red = legal > 10 ? 2 : 1;
        score = -search(pos, nd - red, -alpha - 1, -alpha, ply + 1, true);
        if (score > alpha && red > 0) score = -search(pos, nd, -alpha - 1, -alpha, ply + 1, true);
        if (score > alpha && score < beta) score = -search(pos, nd, -beta, -alpha, ply + 1, true);
      }
      pos.unmake(m);
      if (stop) return 0;
      if (score > best) {
        best = score; bestMove = m;
        if (ply === 0) { rootMove = m; rootScore = score; }
        if (score > alpha) {
          alpha = score;
          if (alpha >= beta) {
            if (!isCap && !isPromo) {
              if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
              history[hidx] += depth * depth;
            }
            break;
          }
        }
      }
    }
    if (legal === 0) return inChk ? -MATE + ply : 0;

    var store = best;
    if (store > MATE - 200) store += ply; else if (store < -MATE + 200) store -= ply;
    ttKey[idx] = pos.hash; ttDep[idx] = depth; ttScore[idx] = store; ttMove[idx] = bestMove;
    ttFlag[idx] = best <= alpha0 ? 2 : (best >= beta ? 1 : 0);
    return best;
  }

  function easyMove(pos, moves) {
    var i, best = null, bestScore = -1e9, m, sc, mate = null;
    for (i = 0; i < moves.length; i++) {
      m = moves[i];
      pos.make(m);
      var ev = -evaluate(pos);
      var oppMoves = pos.legal();
      var isMate = oppMoves.length === 0 && pos.inCheck();
      pos.unmake(m);
      if (isMate) mate = m;
      sc = ev + Math.random() * 220 + (isMate ? 5000 : 0);
      if (sc > bestScore) { bestScore = sc; best = m; }
    }
    if (mate !== null && Math.random() < 0.75) return { move: mate, score: 0, depth: 1, nodes: moves.length };
    if (Math.random() < 0.16) best = moves[(Math.random() * moves.length) | 0];
    return { move: best, score: 0, depth: 1, nodes: moves.length };
  }

  function hardMove(pos, moves) {
    var scored = [], i, m;
    nodes = 0; stop = false; canStop = false;
    for (i = 0; i < moves.length; i++) {
      m = moves[i];
      pos.make(m);
      var s = -search(pos, 2, -INF, INF, 1, true);
      pos.unmake(m);
      scored.push({ m: m, s: s + (Math.random() * 30 - 15) });
    }
    scored.sort(function (a, b) { return b.s - a.s; });
    var pick = scored[0];
    if (scored.length > 2 && Math.random() < 0.1 && scored[1].s > scored[0].s - 60) pick = scored[1];
    return { move: pick.m, score: pick.s | 0, depth: 3, nodes: nodes };
  }

  function strongMove(pos, moves, maxDepth, ms) {
    nodes = 0; stop = false; canStop = false;
    deadline = Date.now() + ms;
    var bestMove = moves[0], bestScore = 0, d, reached = 0;
    for (d = 1; d <= maxDepth; d++) {
      rootMove = 0;
      canStop = d > 1;
      var sc = search(pos, d, -INF, INF, 0, false);
      if (stop) break;
      if (rootMove) { bestMove = rootMove; bestScore = sc; reached = d; }
      if (Math.abs(sc) > MATE - 100) break;
      if (Date.now() > deadline) break;
    }
    return { move: bestMove, score: bestScore, depth: reached, nodes: nodes };
  }

  function think(pos, level, ms) {
    var moves = pos.legal();
    if (!moves.length) return null;
    if (moves.length === 1) return { move: moves[0], score: 0, depth: 0, nodes: 0 };
    if (level === 'easy') return easyMove(pos, moves);
    if (level === 'hard') return hardMove(pos, moves);
    return strongMove(pos, moves, 14, ms || 2600);
  }

  /* analisis: langkah terbaik + skor langkah yang dimainkan (sudut pandang pihak yang jalan) */
  function analyze(pos, ms, played) {
    var moves = pos.legal();
    if (!moves.length) return null;
    var res = strongMove(pos, moves, 12, ms || 650);
    var out = { best: res.move, bestScore: res.score, playedScore: res.score, depth: res.depth };
    if (played && played !== res.move) {
      var d = Math.max(1, res.depth - 1);
      nodes = 0; stop = false; canStop = false;
      pos.make(played);
      out.playedScore = -search(pos, d, -INF, INF, 1, true);
      pos.unmake(played);
    }
    return out;
  }

  function perft(pos, depth) {
    if (depth === 0) return 1;
    var mv = pos.gen([], false), total = 0, i;
    for (i = 0; i < mv.length; i++) {
      pos.make(mv[i]);
      if (!pos.illegal()) total += depth === 1 ? 1 : perft(pos, depth - 1);
      pos.unmake(mv[i]);
    }
    return total;
  }

  return { Pos: Pos, think: think, analyze: analyze, perft: perft, clearTT: clearTT, sqName: sqName, evaluate: evaluate };
}

var PIECE_SVG = (function () {
  var base = '<path d="M11 39.5h23v-3.2c0-1.6-1.1-2.8-2.7-2.8H13.7c-1.6 0-2.7 1.2-2.7 2.8z"/>';
  var shapes = {
    p: '<circle cx="22.5" cy="13.2" r="5.4"/><rect x="16.6" y="18.4" width="11.8" height="3.4" rx="1.7"/><path d="M18.4 21.6c-1.6 3.2-4.4 5.6-4.4 9.6 0 1.2.5 2.3 1.2 3.3h14.6c.7-1 1.2-2.1 1.2-3.3 0-4-2.8-6.4-4.4-9.6z"/>' + base,
    r: '<path d="M12.6 17.4V9h4.2v3h3.3V9h4.8v3h3.3V9h4.2v8.4z"/><path d="M15.2 17.4l.9 16.1h12.8l.9-16.1z"/><path d="M12.6 17.4h19.8" class="d"/>' + base,
    n: '<path d="M14.2 33.5c-.4-5.2 1.4-8.4 4.9-11-2.8.4-5.6 1-8.1-1.6-1-1.4-.9-2.7.7-4.4l6.6-6.2-.3-4.3 3.2 2.6 1.9-3.2 1.6 3.8c6.4 1.9 11.2 8.4 11.2 18.2v6.1z"/><circle cx="17.6" cy="15.6" r="1.25" class="e"/><path d="M12.4 19.2l1.4.2" class="d"/><path d="M26.2 11.6c3.2 3 4.6 8.2 4.4 14.2" class="d"/>' + base,
    b: '<circle cx="22.5" cy="6.6" r="2.4"/><path d="M22.5 8.8c4.6 3.8 7.6 8 7.6 12 0 2.8-1.8 4.6-4 5.4l1.6 7.3h-10.4l1.6-7.3c-2.2-.8-4-2.6-4-5.4 0-4 3-8.2 7.6-12z"/><path d="M19.6 14.8l5.8 6.4" class="d"/><rect x="15.8" y="26" width="13.4" height="3.2" rx="1.6"/>' + base,
    q: '<path d="M13.4 33.5L10.2 13.6l6 8.6.5-11.4 4.2 10.9 1.6-13.1 1.6 13.1 4.2-10.9.5 11.4 6-8.6-3.2 19.9z"/><circle cx="10.2" cy="12" r="2.1"/><circle cx="16.7" cy="9.6" r="2.1"/><circle cx="22.5" cy="7.2" r="2.1"/><circle cx="28.3" cy="9.6" r="2.1"/><circle cx="34.8" cy="12" r="2.1"/>' + base,
    k: '<path d="M22.5 17.2c-6.6 0-10.8 4.6-10.8 9.6 0 2.9 1.4 4.9 2.5 6.7h16.6c1.1-1.8 2.5-3.8 2.5-6.7 0-5-4.2-9.6-10.8-9.6z"/><rect x="20.9" y="4.4" width="3.2" height="13.4" rx="1"/><rect x="16.6" y="8.4" width="11.8" height="3.2" rx="1"/><path d="M16.4 25.4h12.2" class="d"/>' + base
  };
  return function (color, type) {
    var w = color === 1;
    return '<svg viewBox="0 0 45 45" class="' + (w ? 'pw' : 'pb') + '">' + shapes[type] + '</svg>';
  };
})();

(function () {
  'use strict';
  var E = EngineModule();
  var $ = function (id) { return document.getElementById(id); };
  var app = $('app');

  var THEMES = {
    klasik: { n: 'Klasik', l: '#f0d9b5', d: '#b58863' },
    hijau: { n: 'Hijau', l: '#eeeed2', d: '#6b9150' },
    laut: { n: 'Laut', l: '#dfe7f2', d: '#6f8fb8' },
    malam: { n: 'Malam', l: '#c8cdd8', d: '#4d566b' }
  };
  var LEVEL_NAME = { easy: 'Mudah', hard: 'Sulit', extreme: 'Ekstrem' };
  var TYPES = { 1: 'p', 2: 'n', 3: 'b', 4: 'r', 5: 'q', 6: 'k' };

  var cfg = { mode: 'ai', level: 'hard', side: 'w', time: 0, theme: 'klasik', hints: true, analysis: true, autoFlip: false };
  try {
    var saved = JSON.parse(localStorage.getItem('fz_chess_cfg') || 'null');
    if (saved && typeof saved === 'object') for (var k in saved) if (k in cfg) cfg[k] = saved[k];
  } catch (e) {}
  function saveCfg() { try { localStorage.setItem('fz_chess_cfg', JSON.stringify(cfg)); } catch (e) {} }

  function pieceSvg(color, type) { return PIECE_SVG(color, TYPES[type]); }

  /* ---------- pengaturan ---------- */
  $('logo').innerHTML = '<svg viewBox="0 0 45 45" class="pw">' + pieceSvg(1, 2).replace(/^<svg[^>]*>/, '').replace('</svg>', '') + '</svg>';
  var sideBtns = $('gSide').children;
  sideBtns[0].innerHTML = pieceSvg(1, 6) + 'Putih';
  sideBtns[1].innerHTML = pieceSvg(-1, 6) + 'Hitam';
  sideBtns[2].innerHTML = '<svg viewBox="0 0 45 45"><rect x="9" y="9" width="27" height="27" rx="6" fill="#2b3245" stroke="#8b9cff" stroke-width="2"/><circle cx="17" cy="17" r="2.6" fill="#fff"/><circle cx="28" cy="17" r="2.6" fill="#fff"/><circle cx="22.5" cy="22.5" r="2.6" fill="#fff"/><circle cx="17" cy="28" r="2.6" fill="#fff"/><circle cx="28" cy="28" r="2.6" fill="#fff"/></svg>Acak';
  var thHtml = '';
  for (var tk in THEMES) {
    var th = THEMES[tk];
    thHtml += '<button data-v="' + tk + '"><span class="sw"><i style="background:' + th.l + '"></i><i style="background:' + th.d + '"></i><i style="background:' + th.d + '"></i><i style="background:' + th.l + '"></i></span>' + th.n + '</button>';
  }
  $('gTheme').innerHTML = thHtml;

  function setGroup(id, val) {
    var kids = $(id).children;
    for (var i = 0; i < kids.length; i++) if (kids[i].tagName === 'BUTTON') kids[i].classList.toggle('on', kids[i].getAttribute('data-v') === String(val));
  }
  function applyTheme() {
    var t = THEMES[cfg.theme] || THEMES.klasik;
    app.style.setProperty('--l', t.l);
    app.style.setProperty('--d', t.d);
  }
  function syncSetup() {
    setGroup('gMode', cfg.mode);
    $('modePill').style.transform = 'translateX(' + (cfg.mode === 'ai' ? 0 : 100) + '%)';
    setGroup('gLevel', cfg.level);
    setGroup('gSide', cfg.side);
    setGroup('gTime', cfg.time);
    setGroup('gTheme', cfg.theme);
    $('swHints').classList.toggle('on', !!cfg.hints);
    $('swAnal').classList.toggle('on', !!cfg.analysis);
    $('swFlip').classList.toggle('on', !!cfg.autoFlip);
    $('colAI').classList.toggle('hide', cfg.mode !== 'ai');
    $('colFlip').classList.toggle('hide', cfg.mode !== 'pvp');
    applyTheme();
  }
  function bindGroup(id, key, conv) {
    $(id).addEventListener('click', function (e) {
      var b = e.target;
      while (b && b !== this && !(b.tagName === 'BUTTON')) b = b.parentNode;
      if (!b || b === this || b.tagName !== 'BUTTON') return;
      var v = b.getAttribute('data-v');
      cfg[key] = conv ? conv(v) : v;
      saveCfg(); syncSetup();
    });
  }
  bindGroup('gMode', 'mode'); bindGroup('gLevel', 'level'); bindGroup('gSide', 'side'); bindGroup('gTime', 'time', Number); bindGroup('gTheme', 'theme');
  $('rowHints').onclick = function () { cfg.hints = !cfg.hints; saveCfg(); syncSetup(); if (G.started) paintCells(); };
  $('rowAnal').onclick = function () { cfg.analysis = !cfg.analysis; saveCfg(); syncSetup(); applyAnalysisVisibility(); };
  $('swFlip').parentNode.onclick = function () { cfg.autoFlip = !cfg.autoFlip; saveCfg(); syncSetup(); };

  /* ---------- papan ---------- */
  var boardEl = $('board'), pcsEl = $('pcs');
  var cells = new Array(128);
  (function buildBoard() {
    var frag = document.createDocumentFragment();
    for (var i = 0; i < 64; i++) {
      var c = document.createElement('div');
      c.className = 'c';
      c.innerHTML = '<i class="rk"></i><i class="fl"></i>';
      frag.appendChild(c);
      cells[i] = c;
    }
    boardEl.insertBefore(frag, pcsEl);
  })();
  var cellOf = []; // indeks tampilan -> petak 0x88
  var els = new Array(128);

  var G = { an: {}, hintsUsed: 0, hinting: false, badge: null, started: false, over: false, flipped: false, thinking: false, promoting: false, sel: -1, targets: [], last: null, legal: [], moves: [], sans: [], capt: [[], []], clk: [0, 0], tick: 0, humanSide: 1, resignAt: 0, menuAt: 0 };
  var pos = new E.Pos();

  function colRow(sq) {
    var f = sq & 7, r = sq >> 4;
    return G.flipped ? [7 - f, r] : [f, 7 - r];
  }
  function layoutCells() {
    cellOf = [];
    for (var row = 0; row < 8; row++) {
      for (var col = 0; col < 8; col++) {
        var f = G.flipped ? 7 - col : col, r = G.flipped ? row : 7 - row;
        var sq = r * 16 + f, c = cells[row * 8 + col];
        cellOf[row * 8 + col] = sq;
        c.setAttribute('data-sq', sq);
        c.classList.toggle('dk', ((r + f) & 1) === 0);
        c.firstChild.textContent = col === 0 ? String(r + 1) : '';
        c.lastChild.textContent = row === 7 ? String.fromCharCode(97 + f) : '';
      }
    }
  }
  function cellFor(sq) {
    var cr = colRow(sq);
    return cells[cr[1] * 8 + cr[0]];
  }
  function paintCells() {
    var kingSq = pos.inCheck() ? pos.ks[pos.side === 1 ? 0 : 1] : -1;
    for (var i = 0; i < 64; i++) {
      var sq = cellOf[i], c = cells[i];
      var dk = ((sq >> 4) + (sq & 7)) % 2 === 0;
      var cls = 'c' + (dk ? ' dk' : '');
      if (G.last && (sq === G.last[0] || sq === G.last[1])) cls += ' last';
      if (sq === G.sel) cls += ' sel';
      if (sq === kingSq) cls += ' chk';
      if (cfg.hints && G.targets.indexOf(sq) >= 0) cls += (pos.b[sq] !== 0 || (pos.b[G.sel] !== 0 && Math.abs(pos.b[G.sel]) === 1 && sq === pos.ep)) ? ' cp' : ' mv';
      if (c.className !== cls) c.className = cls;
    }
  }
  function place(el, sq) {
    var cr = colRow(sq);
    el.style.transform = 'translate(' + (cr[0] * 100) + '%,' + (cr[1] * 100) + '%)';
  }
  function makeEl(pc, sq) {
    var el = document.createElement('div');
    el.className = 'pc';
    el.innerHTML = pieceSvg(pc > 0 ? 1 : -1, Math.abs(pc));
    place(el, sq);
    pcsEl.appendChild(el);
    return el;
  }
  function rebuildPieces() {
    pcsEl.innerHTML = '';
    for (var s = 0; s < 128; s++) els[s] = null;
    for (var sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      if (pos.b[sq]) els[sq] = makeEl(pos.b[sq], sq);
    }
    placeBadge();
  }
  function replacePieces() {
    for (var sq = 0; sq < 128; sq++) if (!(sq & 0x88) && els[sq]) place(els[sq], sq);
    placeBadge();
    clearArrows();
  }

  /* ---------- tampilan pemain ---------- */
  function sideName(s) {
    if (cfg.mode === 'ai') return s === G.humanSide ? 'Kamu' : 'AI';
    return s === 1 ? 'Putih' : 'Hitam';
  }
  function sideSub(s) {
    if (cfg.mode === 'ai') return s === G.humanSide ? (s === 1 ? 'Putih' : 'Hitam') : LEVEL_NAME[cfg.level];
    return s === 1 ? 'Pemain 1' : 'Pemain 2';
  }
  function fmtClock(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000)), m = Math.floor(s / 60);
    return (m < 10 ? '0' : '') + m + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
  }
  function fillStrip(el, s) {
    el.setAttribute('data-side', s);
    el.firstChild.innerHTML = pieceSvg(s, 6);
    var nm = el.children[1];
    nm.firstChild.innerHTML = sideName(s) + '<span>' + sideSub(s) + '</span>';
    var mine = G.capt[s === 1 ? 0 : 1], theirs = G.capt[s === 1 ? 1 : 0];
    var val = [0, 1, 3, 3, 5, 9], sum = 0, i;
    for (i = 0; i < mine.length; i++) sum += val[mine[i]];
    for (i = 0; i < theirs.length; i++) sum -= val[theirs[i]];
    var sorted = mine.slice().sort(function (a, b) { return a - b; }), h = '';
    for (i = 0; i < sorted.length; i++) h += pieceSvg(s === 1 ? -1 : 1, sorted[i]);
    if (sum > 0) h += '<em>+' + sum + '</em>';
    nm.lastChild.innerHTML = h;
    var clk = el.lastChild;
    clk.classList.toggle('off', !cfg.time);
  }
  function renderStrips() {
    var bottom = G.flipped ? -1 : 1;
    fillStrip($('stBot'), bottom);
    fillStrip($('stTop'), -bottom);
    var turnTop = pos.side === -bottom;
    $('stTop').classList.toggle('act', !G.over && turnTop);
    $('stBot').classList.toggle('act', !G.over && !turnTop);
    renderClocks();
  }
  function renderClocks() {
    if (!cfg.time) return;
    ['stTop', 'stBot'].forEach(function (id) {
      var el = $(id), s = Number(el.getAttribute('data-side')), ms = G.clk[s === 1 ? 0 : 1];
      var c = el.lastChild;
      c.textContent = fmtClock(ms);
      c.classList.toggle('low', ms < 20000 && !G.over);
    });
  }
  function renderStatus() {
    var st = $('stat'), tx = $('statTx'), dot = $('statDot');
    st.classList.remove('chkd', 'think');
    dot.classList.toggle('b', pos.side === -1);
    if (G.over) { tx.textContent = 'Permainan selesai'; return; }
    if (G.thinking) { st.classList.add('think'); tx.innerHTML = 'AI sedang berpikir<span class="dots"></span>'; return; }
    var who = pos.side === 1 ? 'Putih' : 'Hitam';
    if (cfg.mode === 'ai') who = pos.side === G.humanSide ? 'Giliranmu (' + who + ')' : 'Giliran AI';
    else who = 'Giliran ' + who;
    if (pos.inCheck()) { st.classList.add('chkd'); who = 'Skak! ' + who; }
    tx.textContent = who;
  }
  function renderMoves() {
    var box = $('mvs'), h = '', i;
    if (!G.sans.length) h = '<span class="empty">Belum ada langkah</span>';
    for (i = 0; i < G.sans.length; i++) {
      if (i % 2 === 0) h += '<span class="n">' + (i / 2 + 1) + '.</span>';
      h += '<span class="m' + (i === G.sans.length - 1 ? ' cur' : '') + '">' + G.sans[i] + '</span>';
    }
    box.innerHTML = h;
    box.scrollLeft = box.scrollWidth;
  }
  function renderAll() {
    paintCells(); renderStrips(); renderStatus(); renderMoves();
    $('bUndo').disabled = G.thinking || G.moves.length === 0;
  }

  /* ---------- jam ---------- */
  function clockSync() {
    if (!G.started || G.over || !cfg.time || $('scGame').className.indexOf('on') < 0) { G.tick = Date.now(); return; }
    var now = Date.now(), i = pos.side === 1 ? 0 : 1;
    G.clk[i] -= now - G.tick; G.tick = now;
    if (G.clk[i] <= 0) {
      G.clk[i] = 0;
      endGame({ winner: -pos.side, title: 'Waktu habis', reason: (pos.side === 1 ? 'Waktu Putih habis' : 'Waktu Hitam habis') });
    }
  }
  setInterval(function () { clockSync(); renderClocks(); }, 250);

  /* ---------- gerakan ---------- */
  function nameMove(m) { return E.sqName(m & 127) + E.sqName((m >> 7) & 127); }
  function doMove(m) {
    clockSync();
    var from = m & 127, to = (m >> 7) & 127, promo = (m >> 14) & 7, flag = (m >> 17) & 7, side = pos.side;
    var el = els[from];
    var capSq = flag === 1 ? to - 16 * side : to;
    var capPc = pos.b[capSq];
    var san = pos.san(m);
    var before = G.moves.slice();
    clearArrows(); clearBadge();
    if (capPc) {
      var ce = els[capSq];
      if (ce) { ce.classList.add('gone'); setTimeout(function (x) { if (x.parentNode) x.parentNode.removeChild(x); }, 280, ce); }
      els[capSq] = null;
      G.capt[side === 1 ? 0 : 1].push(Math.abs(capPc));
    }
    pos.make(m);
    G.moves.push(m); G.sans.push(san);
    els[from] = null; els[to] = el;
    if (el) {
      el.classList.remove('drag');
      el.classList.add('fly'); place(el, to);
      setTimeout(function (x) { x.classList.remove('fly'); }, 300, el);
      if (promo) setTimeout(function (x, s, p) { x.innerHTML = pieceSvg(s, p); }, 140, el, side, promo);
    }
    if (flag === 2) { var r1 = els[from + 3]; els[from + 3] = null; els[from + 1] = r1; if (r1) place(r1, from + 1); }
    if (flag === 3) { var r2 = els[from - 4]; els[from - 4] = null; els[from - 1] = r2; if (r2) place(r2, from - 1); }
    G.last = [from, to]; G.sel = -1; G.targets = [];
    if (cfg.mode === 'pvp' && cfg.autoFlip) { G.flipped = pos.side === -1; layoutCells(); replacePieces(); }
    afterMove();
    if (!G.over && cfg.analysis && (cfg.mode === 'pvp' || side === G.humanSide)) analyzeMove(before, m, side, G.moves.length);
  }
  function afterMove() {
    G.legal = pos.legal();
    var chk = pos.inCheck();
    if (!G.legal.length) {
      if (chk) endGame({ winner: -pos.side, title: 'Skakmat!', reason: 'Skakmat' });
      else endGame({ winner: 0, title: 'Remis', reason: 'Stalemate: tidak ada langkah legal' });
    } else if (pos.half >= 100) endGame({ winner: 0, title: 'Remis', reason: 'Aturan 50 langkah' });
    else if (pos.repetitions() >= 3) endGame({ winner: 0, title: 'Remis', reason: 'Posisi berulang tiga kali' });
    else if (pos.insufficient()) endGame({ winner: 0, title: 'Remis', reason: 'Materi tidak cukup untuk skakmat' });
    renderAll();
    if (!G.over && cfg.mode === 'ai' && pos.side !== G.humanSide) setTimeout(askAI, 220);
  }
  function endGame(r) {
    if (G.over) return;
    G.over = true; G.thinking = false; aiToken++;
    var title = r.title, sub = r.reason;
    if (r.winner !== 0) {
      var wn = r.winner === 1 ? 'Putih' : 'Hitam';
      if (cfg.mode === 'ai') { title = r.winner === G.humanSide ? (r.title === 'Skakmat!' ? 'Kamu menang!' : r.title) : (r.title === 'Skakmat!' ? 'AI menang' : r.title); sub = r.reason + ' · ' + (r.winner === G.humanSide ? 'kamu' : 'AI') + ' (' + wn + ') menang'; }
      else sub = r.reason + ' · ' + wn + ' menang';
    }
    $('endT').textContent = title;
    $('endS').textContent = sub;
    renderStats();
    setTimeout(function () { $('ovEnd').classList.add('on'); }, 650);
    renderAll();
  }

  /* ---------- worker: AI + analisis ---------- */
  var aiToken = 0, analTok = 0, workerBad = false, jobs = {}, jobId = 0, W = { ai: null, an: null };
  function workerMain(EM) {
    var Eng = EM(), wp = new Eng.Pos();
    self.onmessage = function (ev) {
      var d = ev.data;
      if (d.type === 'new') { Eng.clearTT(); return; }
      wp.reset();
      for (var i = 0; i < d.moves.length; i++) wp.make(d.moves[i]);
      if (d.type === 'eval') { self.postMessage({ id: d.id, res: Eng.analyze(wp, d.ms, d.played) }); return; }
      if (d.type === 'hint') { self.postMessage({ id: d.id, res: Eng.analyze(wp, d.ms, 0) }); return; }
      var r = Eng.think(wp, d.level, d.ms);
      self.postMessage({ id: d.id, move: r ? r.move : 0, score: r ? r.score : 0 });
    };
  }
  function failJobs(w) {
    workerBad = true;
    for (var id in jobs) if (jobs[id].w === w || !w) { var j = jobs[id]; delete jobs[id]; clearTimeout(j.fb); j.fail(); }
  }
  function makeWorker(url) {
    var w = new Worker(url);
    w.onmessage = function (ev) {
      var j = jobs[ev.data.id];
      if (j) { delete jobs[ev.data.id]; clearTimeout(j.fb); j.ok(ev.data); }
    };
    w.onerror = function () { failJobs(w); };
    return w;
  }
  function initWorker() {
    try {
      var src = '(' + workerMain.toString() + ')(' + EngineModule.toString() + ')';
      var url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      W.ai = makeWorker(url);
      W.an = makeWorker(url);
    } catch (e) { workerBad = true; W.ai = W.an = null; }
  }
  function runJob(w, msg, timeout, ok, fail) {
    if (!w || workerBad) { setTimeout(fail, 0); return; }
    var id = ++jobId;
    msg.id = id;
    var j = { w: w, ok: ok, fail: fail };
    j.fb = setTimeout(function () { if (jobs[id]) { delete jobs[id]; workerBad = true; fail(); } }, timeout);
    jobs[id] = j;
    try { w.postMessage(msg); } catch (e) { clearTimeout(j.fb); delete jobs[id]; workerBad = true; setTimeout(fail, 0); }
  }
  function replayPos(moves) {
    var p = new E.Pos(); p.reset();
    for (var i = 0; i < moves.length; i++) p.make(moves[i]);
    return p;
  }
  function askAI() {
    if (G.over || G.thinking || pos.side === G.humanSide) return;
    var id = ++aiToken, t0 = Date.now();
    G.thinking = true; renderStatus(); $('bUndo').disabled = true;
    var minWait = cfg.level === 'easy' ? 600 : 420;
    function finish(m, score) {
      var wait = Math.max(0, minWait - (Date.now() - t0));
      setTimeout(function () {
        if (id !== aiToken || G.over) return;
        G.thinking = false;
        if (score && cfg.analysis) setEval(pos.side === 1 ? score : -score);
        if (!m) { afterMove(); return; }
        doMove(m);
      }, wait);
    }
    runJob(W.ai, { type: 'ai', moves: G.moves.slice(), level: cfg.level, ms: 2600 }, 7000,
      function (d) { finish(d.move, d.score); },
      function () {
        setTimeout(function () {
          if (id !== aiToken) return;
          var r = E.think(pos, cfg.level, 1400);
          finish(r ? r.move : 0, r ? r.score : 0);
        }, 80);
      });
  }

  /* ---------- umpan balik langkah ---------- */
  var TIERS = {
    best:    { sym: '★', t: 'Langkah terbaik!', s: 'Persis pilihan mesin', c: '#2dd4bf', pts: 100 },
    great:   { sym: '!', t: 'Bagus sekali', s: 'Hampir sempurna', c: '#4ade80', pts: 92 },
    good:    { sym: '✓', t: 'Langkah bagus', s: 'Posisi tetap terjaga', c: '#a3e635', pts: 78 },
    inacc:   { sym: '?!', t: 'Kurang akurat', s: '', c: '#facc15', pts: 55 },
    mistake: { sym: '?', t: 'Kesalahan', s: '', c: '#fb923c', pts: 25 },
    blunder: { sym: '??', t: 'Blunder!', s: '', c: '#f87171', pts: 0 }
  };
  var TIER_ORDER = ['best', 'great', 'good', 'inacc', 'mistake', 'blunder'];
  function wpOf(cp) { cp = Math.max(-1000, Math.min(1000, cp)); return 1 / (1 + Math.exp(-cp / 200)); }
  function tierOf(d) {
    if (d <= 0.012) return 'best';
    if (d < 0.03) return 'great';
    if (d < 0.065) return 'good';
    if (d < 0.12) return 'inacc';
    if (d < 0.25) return 'mistake';
    return 'blunder';
  }
  function fmtEval(cp) {
    if (Math.abs(cp) >= 20000) return cp > 0 ? 'M' : '-M';
    var v = cp / 100;
    return (v > 0 ? '+' : '') + v.toFixed(1);
  }
  function setEval(cpWhite) {
    var f = wpOf(cpWhite) * 100;
    $('evf').style.width = f.toFixed(1) + '%';
    $('evt').textContent = fmtEval(cpWhite);
    $('evb').classList.toggle('dk', f < 50);
  }
  function applyAnalysisVisibility() { $('evb').classList.toggle('off', !cfg.analysis); }

  var toastT = 0;
  function toast(k, sym, title, sub, color) {
    var t = $('toast');
    t.className = 'toast ' + k;
    if (color) t.style.setProperty('--k', color); else t.style.removeProperty('--k');
    $('tSym').textContent = sym; $('tTit').textContent = title; $('tSub').textContent = sub || '';
    $('tSub').style.display = sub ? 'block' : 'none';
    void t.offsetWidth;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove('on'); }, 2900);
  }

  var arrowT = 0, SVGNS = 'http://www.w3.org/2000/svg';
  function clearArrows() {
    var a = $('arw'); clearTimeout(arrowT);
    a.classList.remove('on');
    setTimeout(function () { if (!a.classList.contains('on')) a.innerHTML = ''; }, 260);
  }
  function drawArrow(m, color) {
    var a = $('arw'), f = colRow(m & 127), t = colRow((m >> 7) & 127);
    var x1 = f[0] + .5, y1 = f[1] + .5, x2 = t[0] + .5, y2 = t[1] + .5;
    var dx = x2 - x1, dy = y2 - y1, len = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / len, uy = dy / len;
    var hl = .38, hw = .3, sx = x1 + ux * .22, sy = y1 + uy * .22, ex = x2 - ux * hl, ey = y2 - uy * hl;
    var h = '<line x1="' + sx + '" y1="' + sy + '" x2="' + ex + '" y2="' + ey + '" stroke="' + color + '" stroke-width=".17" stroke-linecap="round"/>' +
      '<polygon points="' + x2 + ',' + y2 + ' ' + (ex - uy * hw) + ',' + (ey + ux * hw) + ' ' + (ex + uy * hw) + ',' + (ey - ux * hw) + '" fill="' + color + '"/>' +
      '<circle cx="' + x1 + '" cy="' + y1 + '" r=".14" fill="' + color + '"/>';
    a.innerHTML = '<g opacity=".88">' + h + '</g>';
    void a.getBoundingClientRect();
    a.classList.add('on');
    clearTimeout(arrowT);
    arrowT = setTimeout(clearArrows, 6000);
  }

  var badgeEl = null;
  function clearBadge() { G.badge = null; if (badgeEl && badgeEl.parentNode) badgeEl.parentNode.removeChild(badgeEl); badgeEl = null; }
  function placeBadge() {
    if (badgeEl && badgeEl.parentNode) badgeEl.parentNode.removeChild(badgeEl);
    badgeEl = null;
    if (!G.badge) return;
    var el = document.createElement('div');
    el.className = 'bdg';
    var b = document.createElement('b');
    b.textContent = G.badge.sym; b.style.background = G.badge.c;
    b.style.fontSize = Math.max(7, boardEl.clientWidth / 8 * (G.badge.sym.length > 1 ? .16 : .22)) + 'px';
    el.appendChild(b); place(el, G.badge.sq);
    pcsEl.appendChild(el); badgeEl = el;
  }

  function showFeedback(res, m, side, ply, before) {
    if (!res) return;
    var dW = m === res.best ? 0 : wpOf(res.bestScore) - wpOf(res.playedScore);
    if (dW < 0) dW = 0;
    var key = tierOf(dW), tier = TIERS[key];
    G.an[ply] = { k: key, d: dW, side: side };
    setEval(side === 1 ? res.playedScore : -res.playedScore);
    var bad = key === 'inacc' || key === 'mistake' || key === 'blunder', sub = tier.s, bestSan = '';
    if (m !== res.best) {
      try { bestSan = replayPos(before).san(res.best); } catch (e) {}
    }
    if (bad) sub = bestSan ? 'Lebih baik: ' + bestSan : 'Ada langkah yang lebih kuat';
    else if (key === 'good' && bestSan) sub = 'Pilihan mesin: ' + bestSan;
    if (cfg.mode === 'pvp') sub = (side === 1 ? 'Putih' : 'Hitam') + ' · ' + sub;
    toast(key, tier.sym, tier.t, sub);
    if (G.moves.length === ply) { G.badge = { sq: (m >> 7) & 127, sym: tier.sym, c: tier.c }; placeBadge(); }
    if (bad && G.moves.length === ply && m !== res.best) drawArrow(res.best, '#fbbf24');
    renderStats();
  }
  function analyzeMove(before, m, side, ply) {
    var tok = analTok;
    function got(res) { if (tok !== analTok || G.moves[ply - 1] !== m) return; showFeedback(res, m, side, ply, before); }
    runJob(W.an, { type: 'eval', moves: before, played: m, ms: 650 }, 5000,
      function (d) { got(d.res); },
      function () { setTimeout(function () { if (tok === analTok) got(E.analyze(replayPos(before), 250, m)); }, 30); });
  }
  function renderStats() {
    var box = $('endA');
    if (!G.over || cfg.analysis === false) { box.innerHTML = ''; return; }
    var cnt = {}, n = 0, sum = 0, k, i;
    for (k in G.an) {
      var a = G.an[k];
      if (cfg.mode === 'ai' && a.side !== G.humanSide) continue;
      cnt[a.k] = (cnt[a.k] || 0) + 1; n++; sum += Math.max(0, 100 - a.d * 400);
    }
    if (!n) { box.innerHTML = ''; return; }
    var h = '<span class="acc">Akurasi ' + Math.round(sum / n) + '%</span><br>';
    for (i = 0; i < TIER_ORDER.length; i++) {
      var key = TIER_ORDER[i];
      if (cnt[key]) h += '<i style="background:' + TIERS[key].c + '">' + TIERS[key].sym + '</i>' + cnt[key];
    }
    if (G.hintsUsed) h += '<br><span style="color:#8b95a9;font-weight:600">Petunjuk dipakai: ' + G.hintsUsed + '</span>';
    box.innerHTML = h;
  }
  function doHint() {
    if (!G.started || G.over || G.thinking || G.promoting || G.hinting || !canControl(pos.side)) return;
    G.hinting = true;
    var btn = $('bHint'), ply = G.moves.length, tok = analTok;
    btn.classList.add('busy');
    toast('hint', '💡', 'Menganalisis…', 'Mencari langkah terbaik', '#8b9cff');
    function done(res) {
      G.hinting = false; btn.classList.remove('busy');
      if (tok !== analTok || G.moves.length !== ply || G.over || !res || !res.best) return;
      var san = pos.san(res.best);
      G.hintsUsed++;
      drawArrow(res.best, '#5eead4');
      toast('hint', '💡', 'Petunjuk: ' + san, 'Ikuti panah di papan', '#5eead4');
    }
    runJob(W.an, { type: 'hint', moves: G.moves.slice(), ms: 900 }, 6000,
      function (d) { done(d.res); },
      function () { setTimeout(function () { done(E.analyze(pos, 350, 0)); }, 30); });
  }

  /* ---------- input ---------- */
  function movesFrom(sq) {
    var res = [];
    for (var i = 0; i < G.legal.length; i++) if ((G.legal[i] & 127) === sq) res.push(G.legal[i]);
    return res;
  }
  function canControl(side) { return cfg.mode === 'pvp' || side === G.humanSide; }
  function select(sq) {
    var ms = movesFrom(sq), t = [];
    for (var i = 0; i < ms.length; i++) { var to = (ms[i] >> 7) & 127; if (t.indexOf(to) < 0) t.push(to); }
    G.sel = sq; G.targets = t;
    paintCells();
  }
  function clearSel() { G.sel = -1; G.targets = []; paintCells(); }
  function tryMove(to) {
    var ms = movesFrom(G.sel), cand = [];
    for (var i = 0; i < ms.length; i++) if (((ms[i] >> 7) & 127) === to) cand.push(ms[i]);
    if (!cand.length) return false;
    if (cand.length > 1) { showPromo(cand); return true; }
    doMove(cand[0]);
    return true;
  }
  function showPromo(cand) {
    G.promoting = true;
    var h = '', side = pos.side, order = [5, 4, 3, 2];
    for (var i = 0; i < order.length; i++) h += '<button data-p="' + order[i] + '">' + pieceSvg(side, order[i]) + '</button>';
    var box = $('proBtns');
    box.innerHTML = h;
    box.onclick = function (e) {
      var b = e.target;
      while (b && b !== box && b.tagName !== 'BUTTON') b = b.parentNode;
      if (!b || b === box) return;
      var pr = Number(b.getAttribute('data-p'));
      for (var j = 0; j < cand.length; j++) if (((cand[j] >> 14) & 7) === pr) { $('ovPromo').classList.remove('on'); G.promoting = false; doMove(cand[j]); return; }
    };
    $('ovPromo').classList.add('on');
  }
  function sqAt(e) {
    var r = boardEl.getBoundingClientRect();
    var col = Math.floor((e.clientX - r.left) / r.width * 8), row = Math.floor((e.clientY - r.top) / r.height * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return -1;
    return cellOf[row * 8 + col];
  }
  var drag = null;
  boardEl.addEventListener('pointerdown', function (e) {
    if (!G.started || G.over || G.thinking || G.promoting) return;
    clearArrows();
    var sq = sqAt(e);
    if (sq < 0) return;
    if (G.sel >= 0 && G.targets.indexOf(sq) >= 0) { tryMove(sq); return; }
    var pc = pos.b[sq];
    if (pc && (pc > 0 ? 1 : -1) === pos.side && canControl(pos.side)) {
      select(sq);
      var el = els[sq];
      if (el) {
        drag = { el: el, sq: sq, x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
        try { boardEl.setPointerCapture(e.pointerId); } catch (x) {}
      }
    } else clearSel();
  });
  boardEl.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 7) return;
    drag.moved = true;
    var cr = colRow(drag.sq);
    drag.el.classList.add('drag');
    drag.el.style.transform = 'translate(calc(' + (cr[0] * 100) + '% + ' + dx + 'px),calc(' + (cr[1] * 100) + '% + ' + dy + 'px)) scale(1.12)';
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag; drag = null;
    if (!d.moved) return;
    var to = sqAt(e);
    d.el.classList.remove('drag');
    if (to >= 0 && to !== d.sq && G.targets.indexOf(to) >= 0) { tryMove(to); if (G.promoting) place(d.el, d.sq); }
    else place(d.el, d.sq);
  }
  boardEl.addEventListener('pointerup', endDrag);
  boardEl.addEventListener('pointercancel', endDrag);

  /* ---------- alur permainan ---------- */
  function show(id) {
    ['scSetup', 'scGame'].forEach(function (s) { $(s).classList.toggle('on', s === id); });
  }
  function newGame() {
    aiToken++; analTok++; G.an = {}; G.hintsUsed = 0; G.hinting = false; $('bHint').classList.remove('busy');
    clearBadge(); clearArrows(); $('toast').classList.remove('on'); setEval(0); applyAnalysisVisibility(); $('endA').innerHTML = '';
    pos.reset();
    G.started = true; G.over = false; G.thinking = false; G.promoting = false; G.sel = -1; G.targets = []; G.last = null;
    G.moves = []; G.sans = []; G.capt = [[], []];
    G.humanSide = cfg.side === 'r' ? (Math.random() < 0.5 ? 1 : -1) : (cfg.side === 'b' ? -1 : 1);
    G.flipped = cfg.mode === 'ai' ? G.humanSide === -1 : false;
    G.clk = [cfg.time * 1000, cfg.time * 1000]; G.tick = Date.now();
    G.legal = pos.legal();
    $('ovEnd').classList.remove('on'); $('ovPromo').classList.remove('on');
    if (W.ai && !workerBad) { try { W.ai.postMessage({ type: 'new' }); W.an.postMessage({ type: 'new' }); } catch (e) {} }
    E.clearTT();
    layoutCells(); rebuildPieces(); renderAll();
    show('scGame');
    if (cfg.mode === 'ai' && pos.side !== G.humanSide) setTimeout(askAI, 500);
  }
  $('btnStart').onclick = function () { saveCfg(); newGame(); };
  $('btnAgain').onclick = function () { newGame(); };
  $('btnSetup').onclick = function () { openSetup(); };
  function openSetup() {
    $('btnResume').classList.toggle('hide', !(G.started && !G.over));
    $('btnStart').textContent = G.started && !G.over ? 'Mulai Baru' : 'Mulai Main';
    syncSetup(); show('scSetup');
  }
  $('btnResume').onclick = function () { G.tick = Date.now(); show('scGame'); renderAll(); };
  $('bMenu').onclick = function () { openSetup(); };
  $('bHint').onclick = doHint;
  $('bFlip').onclick = function () { G.flipped = !G.flipped; layoutCells(); replacePieces(); paintCells(); renderStrips(); };
  $('bUndo').onclick = function () {
    if (!G.started || G.thinking || G.promoting || !G.moves.length) return;
    var n = cfg.mode === 'ai' ? (pos.side === G.humanSide ? 2 : 1) : 1;
    if (G.moves.length < n) return;
    aiToken++; analTok++; G.hinting = false; $('bHint').classList.remove('busy');
    clearBadge(); clearArrows(); $('toast').classList.remove('on');
    var wasOver = G.over;
    for (var i = 0; i < n; i++) pos.unmake(G.moves.pop());
    G.sans.length = G.moves.length;
    for (var ak in G.an) if (Number(ak) > G.moves.length) delete G.an[ak];
    G.capt = [[], []];
    var rp = new E.Pos(); rp.reset();
    for (var j = 0; j < G.moves.length; j++) {
      var mm = G.moves[j], cp = rp.b[(mm >> 7) & 127];
      if (((mm >> 17) & 7) === 1) cp = 1;
      if (cp) G.capt[rp.side === 1 ? 0 : 1].push(Math.abs(cp));
      rp.make(mm);
    }
    G.over = false; $('ovEnd').classList.remove('on');
    var lm = G.moves.length ? G.moves[G.moves.length - 1] : 0;
    G.last = lm ? [lm & 127, (lm >> 7) & 127] : null;
    G.sel = -1; G.targets = []; G.legal = pos.legal();
    if (cfg.mode === 'pvp' && cfg.autoFlip) G.flipped = pos.side === -1;
    layoutCells(); rebuildPieces(); renderAll();
    if (wasOver) G.tick = Date.now();
  };
  $('bResign').onclick = function () {
    if (!G.started || G.over) return;
    var btn = $('bResign'), now = Date.now();
    if (now - G.resignAt > 2600) {
      G.resignAt = now; btn.classList.add('warn'); btn.lastChild.textContent = 'Yakin?';
      setTimeout(function () { btn.classList.remove('warn'); btn.lastChild.textContent = 'Menyerah'; }, 2600);
      return;
    }
    btn.classList.remove('warn'); btn.lastChild.textContent = 'Menyerah'; G.resignAt = 0;
    var loser = cfg.mode === 'ai' ? G.humanSide : pos.side;
    endGame({ winner: -loser, title: 'Menyerah', reason: (loser === 1 ? 'Putih' : 'Hitam') + ' menyerah' });
  };

  syncSetup();
  applyAnalysisVisibility();
  layoutCells();
  initWorker();
})();
`;

function createChessHtml(botName) {
  return '<style>' + CSS + '</style>' + BODY.replace('__BOT__', escapeHtml(String(botName || 'BOT').toUpperCase())) + '<script>' + SCRIPT + '</script>';
}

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
    messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2, botMetadata: { messageDisclaimerText: '', botResponseId: messageId } },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          submessages: [{ messageType: 2, messageText: title }],
          unifiedResponse: { data: Buffer.from(unifiedData).toString('base64') },
          contextInfo: { forwardingScore: 1, isForwarded: true, forwardedAiBotMessageInfo: { botJid: BOT_JID }, forwardOrigin: 4 }
        }
      }
    }
  };
  await conn.relayMessage(jid, content, { messageId });
  await conn.relayMessage(jid, {
    protocolMessage: { key: { remoteJid: jid, fromMe: true, id: messageId }, type: 14, editedMessage: content, timestampMs: Date.now() }
  }, { additionalAttributes: { edit: '1' } });
}

/**
 * Placeholder kecil dikirim LANGSUNG saat command masuk, lalu di-EDIT jadi papan catur.
 * Payload HTML lewat jalur edit, jadi chat tidak ngelag.
 */
function openPlaceholder(conn, m) {
  return Promise.resolve()
    .then(() => conn.sendAIRich(m.chat, (r) => r.addText('♟️ Menyiapkan papan catur…'), { quoted: m, bypassDownload: true }))
    .then((sent) => (sent?.key?.id ? sent : null))
    .catch(() => null);
}

async function dropPlaceholder(conn, m, sent) {
  if (sent?.key) await conn.sendMessage(m.chat, { delete: sent.key }).catch(() => {});
}

async function deliver(conn, m, html, title, sent) {
  if (sent?.key?.id) {
    try {
      const rich = new conn.builders.AIRich(conn);
      rich.setTitle(title);
      rich.addSection(richSection(html));
      await rich.sendEdit(m.chat, sent.key.id);
      return;
    } catch (e) {
      console.error('[CATUR] edit placeholder gagal, kirim langsung:', e?.message || e);
      await dropPlaceholder(conn, m, sent);
    }
  }

  try {
    await conn.sendAIRich(m.chat, (r) => {
      r.setTitle(title);
      r.addSection(richSection(html));
    }, { quoted: m });
  } catch (e) {
    console.error('[CATUR] sendAIRich gagal, pakai relay:', e?.message || e);
    await relayRich(conn, m.chat, html, title);
  }
}

async function handler(m, { sock }) {
  const conn = sock || m.conn;
  const react = (e) => Promise.resolve().then(() => m.react(e)).catch(() => {});
  react('♟️');
  const pending = openPlaceholder(conn, m);

  try {
    const html = createChessHtml(config.bot?.name || 'Ourin-AI');
    await deliver(conn, m, html, '♟️ Catur', await pending);
    await react('✅');
  } catch (e) {
    console.error('[CATUR Error]', e);
    await dropPlaceholder(conn, m, await pending);
    await react('❌');
    m.reply(`❌ ${e.message}`);
  }
}

export { pluginConfig as config, handler };
