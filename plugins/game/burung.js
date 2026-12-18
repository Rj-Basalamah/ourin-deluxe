const pluginConfig = {
  name: 'burung',
  alias: ['burung'],
  category: 'game',
  description: 'Game burung tap-to-fly dengan skor, best score dan feedback arcade.',
  usage: '.burung',
  example: '.burung',
  cooldown: 5,
  isEnabled: true,
};
import MB from '../../src/lib/MB.js';
const AIRich = MB?.AIRich || MB?.default?.AIRich;
if (!AIRich) throw new Error('AIRich tidak ditemukan di ../../src/lib/MB.js');

const HTML = `<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}body{margin:0;background:transparent;font-family:system-ui,Arial;color:#fff;padding:10px}.card{max-width:430px;margin:auto;background:#0d1216;border:1px solid #273139;border-radius:22px;padding:14px}.top{display:flex;justify-content:space-between}.brand{font-size:10px;letter-spacing:2px;font-weight:900;color:#849199}.score{font-size:25px;font-weight:950}canvas{width:100%;aspect-ratio:9/14;display:block;background:#d9e4ea;border-radius:16px;border:1px solid #29343b;touch-action:none}.info{display:flex;justify-content:space-between;padding:8px 2px;font-size:9px;color:#7f8b92}.info b{color:#fff;font-size:12px}.btn{width:100%;border:0;border-radius:13px;padding:11px;background:#eee;color:#111;font-weight:900}.fx{text-align:center;height:24px;font-size:12px;font-weight:900;letter-spacing:.7px}
</style><div class="card"><div class="top"><div><div class="brand">FIKZZ ARCADE • TAP BIRD</div><div class="score" id="score">0</div></div><div class="info">BEST<br><b id="best">0</b></div></div><canvas id="c" width="360" height="560"></canvas><div class="info"><span>SPACE: TAP</span><span id="speed">NORMAL</span></div><div class="fx" id="fx">TAP UNTUK TERBANG</div><button class="btn" id="again">↻ Main Lagi</button></div>
<script>
const c=document.getElementById('c'),g=c.getContext('2d');let b,y,v,pipes,score,best=+localStorage.birdBest||0,run=false,over=false,t=0;
function reset(){y=280;v=0;pipes=[];score=0;run=false;over=false;t=0;msg('TAP UNTUK TERBANG');draw();ui()}
function flap(){if(over){reset();return}run=true;v=-6.7;msg('FLAP!','Jaga ritme 😎')}
function addPipe(){let gap=145,top=70+Math.random()*250;pipes.push({x:360,top,gap,pass:false})}
function step(){t++;if(t%95===0)addPipe();v+=.34;y+=v;pipes.forEach(q=>q.x-=2.9);pipes=pipes.filter(q=>q.x>-70);for(const q of pipes){if(!q.pass&&q.x+54<55){q.pass=true;score++;msg(score%5===0?'GREAT FLIGHT 🔥':'GOOD! +1','Terus terbang')}if(55+18>q.x&&55-18<q.x+54&&(y-14<q.top||y+14>q.top+q.gap))fail()}if(y<0||y>560)fail();draw();ui();if(run&&!over)requestAnimationFrame(step)}
function fail(){if(over)return;over=true;run=false;best=Math.max(best,score);localStorage.birdBest=best;msg('GAME OVER','Tap untuk terbang lagi')}
function ui(){document.getElementById('score').textContent=score;document.getElementById('best').textContent=best}
function msg(a,b=''){document.getElementById('fx').textContent=a+(b?' · '+b:'')}
function draw(){g.clearRect(0,0,360,560);let gr=g.createLinearGradient(0,0,0,560);gr.addColorStop(0,'#bfcdd4');gr.addColorStop(1,'#eef2f3');g.fillStyle=gr;g.fillRect(0,0,360,560);g.fillStyle='#fff';g.globalAlpha=.55;for(let i=0;i<5;i++){g.beginPath();g.arc((i*97+t*.2)%430,90+(i%3)*70,22,0,7);g.arc((i*97+t*.2)%430+25,95+(i%3)*70,17,0,7);g.fill()}g.globalAlpha=1;pipes.forEach(q=>{g.fillStyle='#23282b';g.fillRect(q.x,0,54,q.top);g.fillRect(q.x,q.top+q.gap,54,560);g.fillStyle='#fff';g.globalAlpha=.16;g.fillRect(q.x+5,0,7,q.top);g.fillRect(q.x+5,q.top+q.gap,7,560);g.globalAlpha=1});g.fillStyle='#111';g.beginPath();g.arc(55,y,14,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(61,y-5,4,0,7);g.fill();g.fillStyle='#f4b400';g.beginPath();g.moveTo(69,y);g.lineTo(84,y+5);g.lineTo(69,y+8);g.fill();g.fillStyle='#0c1012';g.fillRect(0,545,360,15)}
c.addEventListener('pointerdown',()=>{flap();if(!run&&!over){run=true;requestAnimationFrame(step)}});document.getElementById('again').onclick=reset;reset();
</script>`;

async function handler(m, { sock }) {
  const rich = new AIRich(sock).setTitle('Fikzz • Tap Bird').setFooter('Fikzz Games')
    .addSection({view_model:{__typename:'GenAISingleLayoutViewModel',primitive:{__typename:'GenAIaeacdsnwHtmlPrimitive',trusted_sources:['whatsapp.com'],payload:HTML}}});
  await rich.send(m.chat,{quoted:m,forwarded:true,notification:false,includesUnifiedResponse:true,includesSubmessages:true});
}
export { pluginConfig as config, handler };
