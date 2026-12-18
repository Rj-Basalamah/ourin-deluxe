const pluginConfig = {
    name: 'suit',
    alias: ['rps', 'suwit', 'batusuara'],
    category: 'game',
    description: 'Mainkan Batu Gunting Kertas vs AI langsung di chat WhatsApp',
    usage: '.suit',
    cooldown: 3,
    isEnabled: true
};

const HTML_RPS = `<style>
*{box-sizing:border-box}
body{margin:0;background:#181210;color:#f9f6f2;font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:8px;touch-action:none}
.machine{width:260px;background:#221a18;border:2px solid #3d2f2b;border-radius:10px;padding:10px;box-shadow:0 6px 14px rgba(0,0,0,0.6);text-align:center}
.title{font:bold 14px Impact,Arial Black,sans-serif;color:#fce38a;margin-bottom:8px;letter-spacing:1px}
.score-board{display:flex;justify-content:space-between;background:#16100e;padding:6px 10px;border-radius:6px;margin-bottom:10px;font-size:11px;font-weight:bold;border:2px solid #332622}
.arena{display:flex;justify-content:space-around;align-items:center;height:60px;background:#1b1412;border-radius:6px;margin-bottom:10px;font-size:24px;border:2px solid #332622}
.status{font-size:12px;font-weight:bold;color:#ffdf6d;height:20px;margin-bottom:8px}
.choices{display:flex;justify-content:space-between;gap:5px;margin-bottom:6px}
.choice-btn{flex:1;height:42px;background:#332926;border:2px solid #4d3d38;border-radius:6px;font-size:18px;cursor:pointer;display:grid;place-items:center;box-shadow:0 2px 0 #181210}
.choice-btn:active{transform:translateY(2px);box-shadow:none;background:#4d3d38}
.reset-btn{width:100%;height:32px;background:#9e2a2b;border:2px solid #792021;border-radius:6px;color:#fff;font-size:11px;font-weight:bold;cursor:pointer;box-shadow:0 2px 0 #181210}
.reset-btn:active{transform:translateY(2px);box-shadow:none;background:#792021}
</style>
<div class="machine">
  <div class="title">SUIT VS AI</div>
  <div class="score-board">
    <div>KAMU: <span id="playerScore">0</span></div>
    <div>SERI: <span id="drawScore">0</span></div>
    <div>AI: <span id="aiScore">0</span></div>
  </div>
  <div class="arena">
    <span id="playerChoice">❓</span>
    <span style="font-size:14px;color:#8c7a75">VS</span>
    <span id="aiChoice">❓</span>
  </div>
  <div class="status" id="statusText">Pilih jagoanmu!</div>
  <div class="choices">
    <button class="choice-btn" onclick="play('rock')">🪨</button>
    <button class="choice-btn" onclick="play('paper')">📄</button>
    <button class="choice-btn" onclick="play('scissors')">✂️</button>
  </div>
  <button class="reset-btn" onclick="resetGame()">🔄 RESET / RISET</button>
</div>
<script>
let pScore=0,aScore=0,dScore=0,audioCtx=null;
function getAudio(){if(!audioCtx)audioCtx=new(window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume();return audioCtx}
function playTone(freq,duration){try{let ctx=getAudio(),osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.setValueAtTime(freq,ctx.currentTime);gain.gain.setValueAtTime(0.1,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+duration);osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+duration)}catch(e){}}

const icons={rock:'🪨',paper:'📄',scissors:'✂️'};
function play(pMove){
  playTone(440,0.1);
  let moves=['rock','paper','scissors'];
  let aMove=moves[Math.floor(Math.random()*3)];
  
  document.getElementById('playerChoice').innerText=icons[pMove];
  document.getElementById('aiChoice').innerText=icons[aMove];
  
  let text='';
  if(pMove===aMove){
    dScore++; text='SERI! 🤝'; playTone(300,0.2);
  }else if((pMove==='rock'&&aMove==='scissors')||(pMove==='paper'&&aMove==='rock')||(pMove==='scissors'&&aMove==='paper')){
    pScore++; text='KAMU MENANG! 🎉'; playTone(659.25,0.3);
  }else{
    aScore++; text='AI MENANG! 🤖'; playTone(200,0.3);
  }
  
  document.getElementById('playerScore').innerText=pScore;
  document.getElementById('drawScore').innerText=dScore;
  document.getElementById('aiScore').innerText=aScore;
  document.getElementById('statusText').innerText=text;
}

function resetGame(){
  playTone(350,0.15);
  pScore=0; aScore=0; dScore=0;
  document.getElementById('playerScore').innerText=pScore;
  document.getElementById('drawScore').innerText=dScore;
  document.getElementById('aiScore').innerText=aScore;
  document.getElementById('playerChoice').innerText='❓';
  document.getElementById('aiChoice').innerText='❓';
  document.getElementById('statusText').innerText='Pilih jagoanmu!';
}
</script>`;

async function handler(m, { conn, AIRich }) {
    await m.react('⏳');
    const rich = new AIRich(conn).setTitle('✂️ Batu Gunting Kertas').setFooter('Adu hoki suit lawan AI!');
    try {
        await rich.send(m.chat, { quoted: m });
        await new Promise(r => setTimeout(r, 400));
        rich.addSection({
            view_model: {
                __typename: 'GenAISingleLayoutViewModel',
                primitive: {
                    __typename: 'GenAIaeacdsnwHtmlPrimitive',
                    trusted_sources: ['whatsapp.com'],
                    payload: HTML_RPS
                }
            }
        });
        await rich.sendEdit();
        await m.react('🎮');
    } catch (e) {
        m.reply(`❌ *Gagal memuat game suit*`);
    }
}
export { pluginConfig as config, handler };