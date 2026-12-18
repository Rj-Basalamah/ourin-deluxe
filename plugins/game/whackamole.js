const pluginConfig = {
    name: 'whackamole',
    alias: ['whack', 'pukultikus', 'mole'],
    category: 'game',
    description: 'Mainkan game Pukul Tikus & Hindari Bom dengan ukuran pas ala 2048',
    usage: '.whack',
    cooldown: 5,
    isEnabled: true
};

const HTML_WHACK = `<style>
*{box-sizing:border-box}
body{margin:0;background:#181210;color:#f9f6f2;font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:8px;box-sizing:border-box;touch-action:none}
.machine{width:260px;background:linear-gradient(135deg,#1b1428,#0f0c1b);border:3px solid #b9954d;border-radius:8px;padding:8px;box-shadow:0 6px 14px rgba(0,0,0,0.6)}
.lights{height:5px;margin-bottom:6px;border-radius:4px;background:repeating-radial-gradient(circle at 6px 50%,#ffeb3b 0 2px,#ff5722 3px 5px,#111 6px 12px);box-shadow:0 0 6px #ffeb3b;animation:lightsAnim .6s steps(2) infinite}
@keyframes lightsAnim{50%{filter:brightness(1.8)}}
.title{text-align:center;font:bold 13px Impact,Arial Black,sans-serif;color:#fce38a;letter-spacing:1px;text-shadow:0 2px #5a3e1b;margin-bottom:6px}
.stats{display:flex;justify-content:center;margin-bottom:6px}
.score-box{background:#281e3d;border:2px solid #b9954d;padding:3px 10px;border-radius:4px;color:#ffdf6d;font:bold 11px monospace;box-shadow:inset 0 2px 4px rgba(0,0,0,0.5)}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;background:#0b0813;padding:6px;border:2px solid #3d2f5a;border-radius:6px;box-shadow:inset 0 3px 6px rgba(0,0,0,0.8)}
.hole{aspect-ratio:1;background:#241d36;border:2px solid #4a3d6e;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:22px;cursor:pointer;position:relative;overflow:hidden;box-shadow:inset 0 3px 5px rgba(0,0,0,0.6)}
.hole.mole::after{content:'🐹';position:absolute;animation:pop .15s ease}
.hole.bomb::after{content:'💣';position:absolute;animation:pop .15s ease}
@keyframes pop{0%{transform:scale(0);opacity:0}100%{transform:scale(1);opacity:1}}
.btn-start{width:100%;margin-top:6px;padding:6px;background:linear-gradient(#ffeb3b,#f57c00);border:2px solid #ffe082;border-radius:5px;color:#271204;font-weight:900;font-size:11px;cursor:pointer;text-shadow:0 1px #fff59d;box-shadow:0 2px 0 #b26a00}
.btn-start:active{transform:translateY(2px);box-shadow:none}
</style>
<div class="machine">
  <div class="lights"></div>
  <div class="title">WHACK-A-MOLE</div>
  <div class="stats"><div class="score-box">SCORE: <span id="score">0</span></div></div>
  <div class="grid" id="grid"></div>
  <button class="btn-start" id="startBtn" onclick="startGame()">START GAME</button>
</div>
<script>
let score=0,moleInterval=null,isPlaying=false,audioCtx=null;
function getAudio(){if(!audioCtx)audioCtx=new(window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume();return audioCtx}
function playTone(freq,duration,type='sine'){try{let ctx=getAudio(),osc=ctx.createOscillator(),gain=ctx.createGain();osc.type=type;osc.frequency.setValueAtTime(freq,ctx.currentTime);gain.gain.setValueAtTime(0.2,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+duration);osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+duration)}catch(e){}}

const grid=document.getElementById('grid');
for(let i=0;i<9;i++){let h=document.createElement('div');h.className='hole';h.onclick=()=>whack(h);grid.appendChild(h)}
const holes=document.querySelectorAll('.hole');

function startGame(){if(isPlaying)return;resetGame();isPlaying=true;document.getElementById('startBtn').style.display='none';moleInterval=setInterval(popupItem,650);playTone(523.25,0.15)}
function popupItem(){holes.forEach(h=>h.classList.remove('mole','bomb'));let rand=Math.floor(Math.random()*holes.length);let type=Math.random()<0.32?'bomb':'mole';holes[rand].classList.add(type)}
function whack(h){if(!isPlaying)return;if(h.classList.contains('mole')){score+=10;h.classList.remove('mole');document.getElementById('score').innerText=score;playTone(880,0.12,'triangle')}else if(h.classList.contains('bomb')){score=Math.max(0,score-15);h.classList.remove('bomb');document.getElementById('score').innerText=score;playTone(150,0.25,'sawtooth')}}
function resetGame(){score=0;document.getElementById('score').innerText=score;holes.forEach(h=>h.classList.remove('mole','bomb'))}
</script>`;

async function handler(m, { conn, AIRich }) {
    await m.react('⏳');
    const rich = new AIRich(conn).setTitle('🐹 Whack-a-Mole Arcade').setFooter('Pukul tikus & hindari bom!');
    try {
        await rich.send(m.chat, { quoted: m });
        await new Promise(r => setTimeout(r, 400));
        rich.addSection({
            view_model: {
                __typename: 'GenAISingleLayoutViewModel',
                primitive: {
                    __typename: 'GenAIaeacdsnwHtmlPrimitive',
                    trusted_sources: ['whatsapp.com'],
                    payload: HTML_WHACK
                }
            }
        });
        await rich.sendEdit();
        await m.react('🎮');
    } catch (e) {
        m.reply(`❌ *Gagal memuat game*`);
    }
}
export { pluginConfig as config, handler };