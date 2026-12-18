const pluginConfig = {
  name: '2048',
  alias: ['2048'],
  category: 'game',
  description: '2048 versi tombol arah agar nyaman dimainkan di WhatsApp, dengan combo, moves dan best.',
  usage: '.2048',
  example: '.2048',
  cooldown: 5,
  isEnabled: true,
};
import MB from '../../src/lib/MB.js';
const AIRich = MB?.AIRich || MB?.default?.AIRich;
if (!AIRich) throw new Error('AIRich tidak ditemukan di ../../src/lib/MB.js');

const HTML = `<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}body{margin:0;background:transparent;color:#eef2f4;font-family:system-ui,Arial;padding:8px}.card{max-width:410px;margin:auto;background:#0b1014;border:1px solid #273139;border-radius:20px;padding:12px}.top{display:flex;justify-content:space-between}.brand{font-size:9px;letter-spacing:2px;color:#87939a;font-weight:950}.score{font-size:25px;font-weight:950}.pill{background:#141b20;border:1px solid #29343b;border-radius:10px;padding:6px 18px;text-align:center;font-size:8px;color:#7f8b92}.pill b{display:block;color:#fff;font-size:12px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:9px auto 0;max-width:330px;background:#11181d;padding:6px;border-radius:14px}.tile{aspect-ratio:1;border-radius:9px;background:#20282d;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:950;border:1px solid #2c373e}.t2{background:#e2e5e7;color:#111}.t4{background:#bbc1c5;color:#111}.t8{background:#7f888e}.t16{background:#646c72}.t32{background:#4f575d}.t64{background:#363d42}.t128{background:#242a2e;font-size:17px}.t256,.t512,.t1024,.t2048{background:#f0f2f3;color:#111;font-size:15px}.stats{display:flex;gap:6px;max-width:330px;margin:7px auto}.fx{text-align:center;height:24px;padding-top:5px;font-size:11px;font-weight:950}.controls{max-width:330px;margin:auto;display:grid;grid-template-columns:repeat(3,1fr);gap:5px}.btn{border:1px solid #303a41;background:#171f24;color:#fff;border-radius:10px;height:38px;font-weight:950}.empty{visibility:hidden}.new{width:100%;max-width:330px;display:block;margin:7px auto 0;border:0;border-radius:12px;padding:10px;background:#eee;color:#111;font-weight:950}
</style><div class="card"><div class="top"><div><div class="brand">FIKZZ PUZZLE • 2048</div><div class="score" id="score">0</div></div><div class="pill"><b id="best">0</b>BEST</div></div><div class="grid" id="grid"></div><div class="stats"><div class="pill" style="flex:1"><b id="moves">0</b>MOVES</div><div class="pill" style="flex:1"><b id="max">2</b>MAX TILE</div></div><div class="fx" id="fx">TEKAN ARAH UNTUK MAIN</div><div class="controls"><button class="btn empty">•</button><button class="btn" id="up">▲</button><button class="btn empty">•</button><button class="btn" id="left">◀</button><button class="btn" id="down">▼</button><button class="btn" id="right">▶</button></div><button class="new" id="again">↻ NEW GAME</button></div>
<script>
const grid=document.getElementById('grid'),$=id=>document.getElementById(id);let a,score=0,moves=0,best=+localStorage.g2048Best2||0;
function reset(){a=Array.from({length:4},()=>Array(4).fill(0));score=0;moves=0;add();add();render();msg('TEKAN ARAH UNTUK MAIN')}
function add(){let e=[];for(let r=0;r<4;r++)for(let c=0;c<4;c++)if(!a[r][c])e.push([r,c]);if(e.length){let p=e[Math.floor(Math.random()*e.length)];a[p[0]][p[1]]=Math.random()<.9?2:4}}
function slide(line){let z=line.filter(Boolean),gain=0;for(let i=0;i<z.length-1;i++)if(z[i]===z[i+1]){z[i]*=2;gain+=z[i];z.splice(i+1,1)}while(z.length<4)z.push(0);return[z,gain]}
function move(dr,dc){let before=JSON.stringify(a),gain=0;for(let i=0;i<4;i++){let line=[];for(let j=0;j<4;j++)line.push(dr?a[j][i]:a[i][j]);if(dr<0||dc<0)line.reverse();let q=slide(line);line=q[0];gain+=q[1];if(dr<0||dc<0)line.reverse();for(let j=0;j<4;j++)dr?a[j][i]=line[j]:a[i][j]=line[j]}if(JSON.stringify(a)===before)return;score+=gain;moves++;if(gain)msg(gain>=32?'GREAT COMBO! 🔥':'GOOD MERGE','+'+gain+' points');add();render();if(!can())msg('GAME OVER','Tekan NEW GAME')}
function can(){for(let r=0;r<4;r++)for(let c=0;c<4;c++)if(!a[r][c]||a[r+1]?.[c]===a[r][c]||a[r]?.[c+1]===a[r][c])return true;return false}
function render(){grid.innerHTML='';let mx=0;for(let r=0;r<4;r++)for(let c=0;c<4;c++){let v=a[r][c];mx=Math.max(mx,v);let d=document.createElement('div');d.className='tile '+(v?'t'+v:'');d.textContent=v||'';grid.appendChild(d)}$('score').textContent=score;best=Math.max(best,score);localStorage.g2048Best2=best;$('best').textContent=best;$('moves').textContent=moves;$('max').textContent=mx}
function msg(a,b=''){$('fx').textContent=a+(b?' · '+b:'')}
$('up').onclick=()=>move(-1,0);$('down').onclick=()=>move(1,0);$('left').onclick=()=>move(0,-1);$('right').onclick=()=>move(0,1);$('again').onclick=reset;document.addEventListener('keydown',e=>{if(e.key==='ArrowUp')move(-1,0);if(e.key==='ArrowDown')move(1,0);if(e.key==='ArrowLeft')move(0,-1);if(e.key==='ArrowRight')move(0,1)});reset();
</script>`;

async function handler(m, { sock }) {
  const rich = new AIRich(sock).setTitle('Fikzz • 2048').setFooter('Fikzz Games')
    .addSection({view_model:{__typename:'GenAISingleLayoutViewModel',primitive:{__typename:'GenAIaeacdsnwHtmlPrimitive',trusted_sources:['whatsapp.com'],payload:HTML}}});
  await rich.send(m.chat,{quoted:m,forwarded:true,notification:false,includesUnifiedResponse:true,includesSubmessages:true});
}
export { pluginConfig as config, handler };
