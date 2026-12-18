import MB from '../../src/lib/MB.js';

const AIRich = MB?.AIRich || MB?.default?.AIRich;
if (!AIRich) throw new Error('AIRich tidak ditemukan di ../../src/lib/MB.js');

const GAME_TABS = [
  { id: 'tab_0', tab_header: 'Dino Runner', html: "<style>*{-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}</style>\n<body style=\"margin:0;background:transparent;font-family:Arial,sans-serif;color:#eee;touch-action:manipulation;cursor:pointer\">\n<div style=\"width:100%;max-width:620px;margin:auto;padding:16px;box-sizing:border-box\">\n<div style=\"background:rgba(255,255,255,.06);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.15);border-radius:16px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,.35)\">\n<div style=\"padding:18px 20px;border-bottom:1px solid rgba(255,255,255,.12);display:flex;justify-content:space-between;align-items:center\">\n<div><div style=\"font-size:11px;letter-spacing:1.5px;color:rgba(255,255,255,.45)\">FIKZZ DINO</div><div style=\"font-size:21px;font-weight:bold;color:#fff\">Dino Runner</div></div>\n<div style=\"text-align:right\"><div id=\"score\" style=\"font-size:18px;font-weight:bold;color:#fff;text-shadow:0 0 10px rgba(108,92,231,.85);transition:transform .15s\">00000</div><div id=\"best\" style=\"font-size:10px;color:rgba(255,255,255,.4);margin-top:2px\">BEST 00000</div></div>\n</div>\n<div style=\"padding:18px\">\n<canvas id=\"game\" width=\"560\" height=\"190\" style=\"width:100%;height:auto;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.12);border-radius:12px;display:block\"></canvas>\n<div id=\"status\" style=\"text-align:center;margin-top:10px;font-size:12px;color:rgba(255,255,255,.55)\">Speed 5.0x</div>\n</div></div></div>\n<script>\nconst c=document.getElementById('game'),x=c.getContext('2d'),scoreEl=document.getElementById('score'),bestEl=document.getElementById('best'),statusEl=document.getElementById('status');\nconst GY=170;\nlet d,o,clouds,particles,ambient,trail,score,best=0,speed,gameOver,last,shake,flash,runT,spawnTimer,milestone,squash;\nfunction loadBest(){\nlet vals=[];\ntry{let v=localStorage.getItem('dino_best');if(v)vals.push(parseInt(v,10))}catch(e){}\ntry{let v=sessionStorage.getItem('dino_best');if(v)vals.push(parseInt(v,10))}catch(e){}\ntry{let m=document.cookie.match(/(?:^|;\\s*)dino_best=(\\d+)/);if(m)vals.push(parseInt(m[1],10))}catch(e){}\nreturn vals.length?Math.max(...vals.filter(v=>!isNaN(v))):0\n}\nfunction saveBest(v){\nlet val=String(Math.floor(v));\ntry{localStorage.setItem('dino_best',val)}catch(e){}\ntry{sessionStorage.setItem('dino_best',val)}catch(e){}\ntry{document.cookie='dino_best='+val+';max-age=31536000;path=/'}catch(e){}\ntry{\nlet rq=indexedDB.open('dino_db',1);\nrq.onupgradeneeded=()=>{rq.result.createObjectStore('kv')};\nrq.onsuccess=()=>{try{rq.result.transaction('kv','readwrite').objectStore('kv').put(val,'dino_best')}catch(e){}}\n}catch(e){}\n}\nfunction loadBestAsync(cb){\ntry{\nlet rq=indexedDB.open('dino_db',1);\nrq.onupgradeneeded=()=>{rq.result.createObjectStore('kv')};\nrq.onsuccess=()=>{\ntry{\nlet gr=rq.result.transaction('kv','readonly').objectStore('kv').get('dino_best');\ngr.onsuccess=()=>{if(gr.result)cb(parseInt(gr.result,10))}\n}catch(e){}\n}\n}catch(e){}\n}\nbest=loadBest();\nloadBestAsync(v=>{if(!isNaN(v)&&v>best){best=v;bestEl.textContent='BEST '+String(Math.floor(best)).padStart(5,'0')}});\nfunction reset(){\nd={x:55,y:132,w:27,h:30,vy:0,jumping:false};\no=[];\nclouds=[{x:120,y:32,w:44,s:.35},{x:300,y:52,w:60,s:.22},{x:460,y:26,w:36,s:.4},{x:560,y:70,w:50,s:.18}];\nparticles=[];\ntrail=[];\nif(!ambient){ambient=[];for(let i=0;i<18;i++)ambient.push({x:Math.random()*c.width,y:Math.random()*c.height,r:.5+Math.random()*1.5,vx:.1+Math.random()*.3,ph:Math.random()*10})}\nscore=0;speed=5;gameOver=false;last=0;shake=0;flash=0;runT=0;milestone=0;squash=1;\nspawnTimer=70+Math.random()*30;\nbestEl.textContent='BEST '+String(Math.floor(best)).padStart(5,'0');\nstatusEl.textContent='Speed 5.0x'\n}\nfunction burst(px,py,n,col,spd){for(let i=0;i<n;i++)particles.push({x:px,y:py,vx:(Math.random()-.5)*spd,vy:-Math.random()*spd,life:1,col,size:2+Math.random()*2})}\nfunction jumpDino(){\nif(gameOver){reset();return}\nif(!d.jumping){d.jumping=true;d.vy=-13;squash=.7;burst(d.x+13,d.y+30,10,'255,255,255',4)}\n}\nfunction cactus(){\nlet h=24+Math.random()*24;\no.push({x:c.width+20,y:GY-h,w:16+Math.random()*6,h});\nif(Math.random()<.22){o.push({x:c.width+20+34+Math.random()*10,y:GY-(20+Math.random()*18),w:16,h:20+Math.random()*18})}\n}\nfunction hit(a,b){return a.x+4<b.x+b.w&&a.x+a.w-4>b.x&&a.y+4<b.y+b.h&&a.y+a.h>b.y}\nfunction drawTrail(){\ntrail.forEach((p,i)=>{x.fillStyle='rgba(108,92,231,'+(.25*(i/trail.length))+')';x.fillRect(p.x,p.y,27,30)})\n}\nfunction drawDino(){\nx.save();\nlet cx=d.x+13,cy=d.y+30;\nx.translate(cx,cy);\nx.scale(1/squash,squash);\nx.translate(-cx,-cy);\nlet legOff=d.jumping?0:Math.sin(runT*.5)*5;\nx.fillStyle='#eaeaea';\nx.fillRect(d.x,d.y,27,30);\nx.fillRect(d.x+22,d.y+5,13,18);\nx.fillStyle='#6c5ce7';\nx.fillRect(d.x+29,d.y+8,4,4);\nx.fillStyle='#eaeaea';\nx.fillRect(d.x+5,d.y+30,6,8+legOff);\nx.fillRect(d.x+20,d.y+30,6,8-legOff);\nx.restore()\n}\nfunction drawCactus(q){\nx.save();\nx.shadowColor='rgba(255,90,90,.35)';x.shadowBlur=10;\nx.fillStyle='#e17a7a';\nx.fillRect(q.x,q.y,q.w,q.h);\nx.fillRect(q.x-7,q.y+10,7,6);\nx.fillRect(q.x-7,q.y+4,6,12);\nx.fillRect(q.x+q.w,q.y+18,7,6);\nx.fillRect(q.x+q.w+1,q.y+12,6,12);\nx.restore()\n}\nfunction drawParticles(){\nparticles.forEach(p=>{x.fillStyle='rgba('+p.col+','+Math.max(p.life,0)+')';x.fillRect(p.x,p.y,p.size,p.size)})\n}\nfunction drawAmbient(){\nambient.forEach(p=>{let a=.15+Math.sin(runT*.05+p.ph)*.1;x.fillStyle='rgba(180,160,255,'+a+')';x.beginPath();x.arc(p.x,p.y,p.r,0,7);x.fill()})\n}\nfunction draw(){\nx.clearRect(0,0,c.width,c.height);\nx.save();\nif(shake>0)x.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);\ndrawAmbient();\nx.fillStyle='rgba(255,255,255,.35)';\nclouds.forEach(q=>{let b=Math.sin(runT*.03+q.x)*2;x.fillRect(q.x,q.y+b,q.w,5);x.fillRect(q.x+10,q.y+b-5,q.w*.45,10)});\nx.strokeStyle='rgba(255,255,255,.25)';\nx.lineWidth=2;\nx.setLineDash([10,8]);\nx.lineDashOffset=-runT*speed*.6;\nx.beginPath();x.moveTo(0,GY);x.lineTo(c.width,GY);x.stroke();\nx.setLineDash([]);\ndrawTrail();\ndrawDino();\no.forEach(drawCactus);\ndrawParticles();\nif(flash>0){x.fillStyle='rgba(255,60,60,'+(flash*.35)+')';x.fillRect(0,0,c.width,c.height)}\nx.restore();\nif(gameOver){\nx.fillStyle='rgba(15,15,25,.55)';x.fillRect(0,0,c.width,c.height);\nx.fillStyle='#fff';x.textAlign='center';\nx.font='bold 24px Arial';x.fillText('GAME OVER',c.width/2,85);\nx.font='14px Arial';x.fillText('Tap layar untuk main lagi',c.width/2,112);\nx.textAlign='left'\n}\n}\nfunction loop(t){\nif(!last)last=t;\nlet dt=Math.min((t-last)/16.67,2);\nlast=t;\nrunT+=dt;\nif(!gameOver){\nd.y+=d.vy*dt;d.vy+=.75*dt;\nif(d.y>=132){\nif(d.jumping){burst(d.x+13,GY,10,'255,255,255',3.5);squash=1.35}\nd.y=132;d.vy=0;d.jumping=false\n}\nif(d.jumping)trail.push({x:d.x,y:d.y});\nif(trail.length>6)trail.shift();\nif(!d.jumping)trail.length=0;\nsquash+=(1-squash)*.18*dt;\nif(!d.jumping&&Math.floor(runT)%8===0&&Math.random()<.4)burst(d.x+6,GY-2,1,'255,255,255',1.5);\nambient.forEach(p=>{p.x-=p.vx*dt;if(p.x<-4)p.x=c.width+4});\nspawnTimer-=dt;\nif(spawnTimer<=0){cactus();spawnTimer=Math.max(38,62-speed*1.4)+Math.random()*30}\no.forEach(q=>q.x-=speed*dt);\no=o.filter(q=>q.x>-40);\nclouds.forEach(q=>{q.x-=q.s*dt;if(q.x<-80)q.x=c.width+Math.random()*100});\nparticles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=.3*dt;p.life-=.03*dt});\nparticles=particles.filter(p=>p.life>0);\nspeed=Math.min(11,speed+.0018*dt);\nscore+=dt*.6;\nif(score>best)best=score;\nif(Math.floor(score/500)>milestone){\nmilestone=Math.floor(score/500);\nscoreEl.style.transform='scale(1.35)';\nsetTimeout(()=>scoreEl.style.transform='scale(1)',150)\n}\nscoreEl.textContent=String(Math.floor(score)).padStart(5,'0');\nbestEl.textContent='BEST '+String(Math.floor(best)).padStart(5,'0');\nstatusEl.textContent='Speed '+speed.toFixed(1)+'x';\nfor(const q of o)if(hit(d,q)){\ngameOver=true;shake=14;flash=1;\nsaveBest(best);\nburst(d.x+13,d.y+15,18,'255,90,90',5)\n}\n}\nif(shake>0)shake=Math.max(0,shake-.6*dt);\nif(flash>0)flash=Math.max(0,flash-.05*dt);\ndraw();\nrequestAnimationFrame(loop)\n}\ndocument.addEventListener('pointerdown',e=>{e.preventDefault();jumpDino()});\ndocument.addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();jumpDino()}});\nreset();\nrequestAnimationFrame(loop);\n</script></body>" },
  { id: 'tab_1', tab_header: 'Tic Tac Toe', html: "<!DOCTYPE html>\n<html lang=\"id\">\n<head>\n<meta charset=\"UTF-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n<title>Tic-Tac-Toe â Dark</title>\n<style>\n:root{\n  --bg:transparent;\n  --card:transparent;\n  --card-2:#2a3942;\n  --ink:#e9edef;\n  --ink-soft:#aebac1;\n  --muted:#8696a0;\n  --accent:#00a884;\n  --accent-2:#008069;\n  --line:#2a3942;\n  --line-strong:#374248;\n  --cell-bg:#111b21;\n  --o:#00a884;\n  --x:#e9edef;\n  --sys:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;\n}\n*{margin:0;padding:0;box-sizing:border-box}\nhtml,body{\n  background:transparent;\n  color:var(--ink);\n  font-family:var(--sys);\n  min-height:100vh;\n  overflow-x:hidden;\n  -webkit-font-smoothing:antialiased;\n}\n\n.stage{\n  min-height:100vh;\n  display:flex;flex-direction:column;\n  align-items:center;justify-content:center;\n  /* Padding diperkecil agar hemat ruang vertikal */\n  padding:12px 16px;\n}\n\n.card{\n  width:100%;\n  /* Ukuran diperkecil dari 360px agar tidak menenggelamkan webview */\n  max-width:280px; \n}\n\n.header{\n  display:flex;align-items:baseline;justify-content:space-between;\n  /* Margin diperkecil sedikit */\n  margin-bottom:10px;padding-bottom:8px;\n  border-bottom:1px solid var(--line);\n  gap:8px;\n}\n.header__title{\n  font-size:17px;font-weight:600;\n  color:var(--ink);letter-spacing:-.005em;\n}\n.header__sub{font-size:12px;color:var(--muted)}\n\n.status{\n  display:flex;align-items:center;justify-content:space-between;\n  margin-bottom:10px;font-size:13px;gap:8px;\n}\n.status__turn{display:flex;align-items:center;gap:8px;color:var(--ink-soft)}\n.status__indicator{\n  width:9px;height:9px;border-radius:50%;\n  background:var(--x);\n  position:relative;flex-shrink:0;\n  transition:background .2s ease;\n}\n.status__indicator.is-o{background:var(--o)}\n.status__indicator.is-thinking::after{\n  content:'';position:absolute;inset:-3px;\n  border-radius:50%;border:1.5px solid var(--o);\n  animation:ring 1.1s ease-out infinite;\n}\n@keyframes ring{\n  0%{transform:scale(.7);opacity:1}\n  100%{transform:scale(2.2);opacity:0}\n}\n.status__score{\n  display:flex;gap:12px;\n  font-variant-numeric:tabular-nums;\n  color:var(--muted);font-size:12px;\n}\n.status__score b{\n  color:var(--ink);font-weight:600;margin-left:3px;\n}\n\n.board{\n  width:100%;aspect-ratio:1;\n  position:relative;\n  display:grid;\n  grid-template-columns:1fr 1fr 1fr;\n  grid-template-rows:1fr 1fr 1fr;\n  background:var(--cell-bg);\n  border-radius:8px;overflow:hidden;\n  border:1px solid var(--line);\n}\n.cell{\n  position:relative;background:transparent;border:none;\n  cursor:pointer;padding:0;\n  font-family:inherit;color:inherit;\n}\n.cell:disabled{cursor:default}\n.cell:focus-visible{outline:2px solid var(--accent);outline-offset:-3px}\n.cell::before{\n  content:'';position:absolute;right:0;top:6%;bottom:6%;\n  width:1px;background:var(--line-strong);\n}\n.cell:nth-child(3n)::before{display:none}\n.cell::after{\n  content:'';position:absolute;bottom:0;left:6%;right:6%;\n  height:1px;background:var(--line-strong);\n}\n.cell:nth-last-child(-n+3)::after{display:none}\n.cell.is-winning{background:rgba(0,168,132,0.14)}\n.cell.is-winning-x{background:rgba(233,237,239,0.07)}\n\n.mark{position:absolute;inset:22%;pointer-events:none}\n.mark__svg{width:100%;height:100%;overflow:visible}\n.mark__svg path,.mark__svg circle{\n  fill:none;stroke:var(--x);stroke-width:9;\n  stroke-linecap:round;\n}\n.mark--o .mark__svg path,.mark--o .mark__svg circle{stroke:var(--o)}\n.mark__svg path{\n  stroke-dasharray:120;stroke-dashoffset:120;\n  animation:draw .3s ease-out forwards;\n}\n.mark__svg path:nth-child(2){animation-delay:.12s}\n.mark__svg circle{\n  stroke-dasharray:220;stroke-dashoffset:220;\n  animation:draw .4s ease-out forwards;\n}\n@keyframes draw{to{stroke-dashoffset:0}}\n\n.winning-line{\n  position:absolute;height:4px;\n  background:var(--o);\n  transform-origin:left center;\n  z-index:5;pointer-events:none;\n  border-radius:2px;\n}\n.winning-line.is-x{background:var(--x)}\n\n.levels{margin-top:10px}\n.levels__label{\n  font-size:11px;color:var(--muted);\n  margin-bottom:6px;\n}\n.levels__list{\n  display:flex;\n  flex-wrap:nowrap;\n  gap:8px;\n  overflow-x:auto;\n  overflow-y:hidden;\n  -webkit-overflow-scrolling:touch;\n  scrollbar-width:none;\n  -ms-overflow-style:none;\n  padding:2px 2px 4px;\n  margin:0 -2px;\n}\n.levels__list::-webkit-scrollbar{\n  display:none;\n}\n.level{\n  background:transparent;\n  border:1px solid var(--line-strong);\n  border-radius:20px;\n  padding:8px 14px;\n  font-size:12px;font-weight:500;\n  color:var(--ink-soft);\n  cursor:pointer;\n  font-family:inherit;\n  transition:color .15s ease,border-color .15s ease,background .15s ease;\n  white-space:nowrap;\n  flex-shrink:0;\n}\n.level:hover{color:var(--ink);border-color:var(--ink-soft)}\n.level.is-active{\n  background:var(--accent);\n  border-color:var(--accent);\n  color:#0b141a;\n}\n.level:focus-visible{outline:2px solid var(--accent);outline-offset:1px}\n\n.footer{\n  margin-top:8px;\n  display:flex;justify-content:center;\n}\n.footer__reset{\n  background:none;border:none;\n  color:var(--accent);\n  font-family:inherit;\n  font-size:13px;font-weight:500;\n  cursor:pointer;\n  padding:8px 16px;\n  transition:color .15s ease;\n}\n.footer__reset:hover{color:var(--ink)}\n.footer__reset:focus-visible{outline:2px solid var(--accent);outline-offset:1px}\n\n/* modal â tanpa blur, tanpa gelap */\n.modal{\n  position:fixed;inset:0;z-index:50;\n  display:flex;align-items:center;justify-content:center;\n  padding:24px;\n  opacity:0;pointer-events:none;\n  transition:opacity .3s ease;\n}\n.modal.is-open{opacity:1;pointer-events:auto}\n.modal__backdrop{\n  position:absolute;inset:0;\n  background:transparent;\n}\n.modal__card{\n  position:relative;\n  background:var(--card-2);\n  border-radius:12px;\n  padding:24px 24px 0;\n  text-align:center;\n  max-width:300px;width:100%;\n  box-shadow:0 24px 50px -12px rgba(0,0,0,0.6);\n  transform:translateY(8px) scale(.96);\n  transition:transform .35s cubic-bezier(.34,1.56,.64,1);\n  overflow:hidden;\n}\n.modal.is-open .modal__card{transform:translateY(0) scale(1)}\n.modal__title{\n  font-size:20px;font-weight:700;\n  letter-spacing:-.015em;\n  color:var(--ink);margin-bottom:8px;line-height:1.25;\n}\n.modal__title.is-o{color:var(--o)}\n.modal__sub{\n  font-size:14px;color:var(--muted);\n  margin-bottom:20px;line-height:1.4;\n}\n.modal__retry{\n  background:transparent;border:none;\n  color:var(--accent);\n  font-family:inherit;\n  font-size:16px;font-weight:600;\n  letter-spacing:-.005em;\n  cursor:pointer;\n  padding:14px 24px;\n  width:100%;\n  border-top:1px solid var(--line-strong);\n  transition:color .15s ease;\n}\n.modal__retry:hover{color:var(--ink)}\n.modal__retry:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}\n\n@media (max-width:380px){\n  .stage{padding:12px 10px}\n  .level{padding:7px 12px;font-size:11px}\n  .modal__title{font-size:18px}\n}\n@media (prefers-reduced-motion:reduce){\n  *,*::before,*::after{\n    animation-duration:.01ms!important;\n    animation-iteration-count:1!important;\n    transition-duration:.01ms!important;\n  }\n}\n</style>\n</head>\n<body>\n<main class=\"stage\">\n  <div class=\"card\">\n    <div class=\"header\">\n      <div class=\"header__title\">Tic-Tac-Toe</div>\n      <div class=\"header__sub\">Melawan AI</div>\n    </div>\n\n    <div class=\"status\" aria-live=\"polite\">\n      <div class=\"status__turn\">\n        <span class=\"status__indicator\" id=\"indicator\"></span>\n        <span id=\"status-text\">Giliranmu</span>\n      </div>\n      <div class=\"status__score\">\n        <span>Kamu<b id=\"score-x\">0</b></span>\n        <span>Seri<b id=\"score-d\">0</b></span>\n        <span>AI<b id=\"score-o\">0</b></span>\n      </div>\n    </div>\n\n    <div class=\"board\" id=\"board\" role=\"grid\" aria-label=\"Papan permainan tiga kali tiga\"></div>\n\n    <div class=\"levels\">\n      <div class=\"levels__label\">Tingkat lawan</div>\n      <div class=\"levels__list\" id=\"levels-list\" role=\"radiogroup\" aria-label=\"Tingkat kesulitan\"></div>\n    </div>\n\n    <div class=\"footer\">\n      <button class=\"footer__reset\" id=\"reset\">Ulang papan</button>\n    </div>\n  </div>\n</main>\n\n<div class=\"modal\" id=\"modal\" hidden>\n  <div class=\"modal__backdrop\" id=\"modal-backdrop\"></div>\n  <div class=\"modal__card\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"modal-title\">\n    <h2 class=\"modal__title\" id=\"modal-title\">Kamu menang</h2>\n    <p class=\"modal__sub\" id=\"modal-sub\">Bagus sekali. Mau coba lagi?</p>\n    <button class=\"modal__retry\" id=\"modal-retry\">Coba lagi</button>\n  </div>\n</div>\n\n<script>\nconst state={\n  board:Array(9).fill(null),\n  human:'X',ai:'O',\n  turn:'X',\n  over:false,winner:null,line:null,\n  thinking:false,\n  level:2,\n  scores:{X:0,O:0,D:0}\n};\nconst LEVELS=[\n  {name:'Pemula'},\n  {name:'Terlatih'},\n  {name:'Taktisi'},\n  {name:'Master'}\n];\nconst WIN_LINES=[\n  [0,1,2],[3,4,5],[6,7,8],\n  [0,3,6],[1,4,7],[2,5,8],\n  [0,4,8],[2,4,6]\n];\n\nconst $=id=>document.getElementById(id);\nconst boardEl=$('board'),statusText=$('status-text'),indicator=$('indicator');\nconst levelsList=$('levels-list');\nconst scoreX=$('score-x'),scoreO=$('score-o'),scoreD=$('score-d');\nconst modal=$('modal');\n\nfunction buildBoard(){\n  boardEl.innerHTML='';\n  for(let i=0;i<9;i++){\n    const c=document.createElement('button');\n    c.className='cell';\n    c.setAttribute('role','gridcell');\n    c.setAttribute('aria-label',`Kotak ${i+1}`);\n    c.dataset.idx=i;\n    c.addEventListener('click',()=>onCell(i));\n    boardEl.appendChild(c);\n  }\n}\nfunction buildLevels(){\n  levelsList.innerHTML='';\n  LEVELS.forEach((lvl,i)=>{\n    const b=document.createElement('button');\n    b.className='level'+(i===state.level?' is-active':'');\n    b.setAttribute('role','radio');\n    b.setAttribute('aria-checked',i===state.level?'true':'false');\n    b.textContent=lvl.name;\n    b.addEventListener('click',()=>setLevel(i));\n    levelsList.appendChild(b);\n  });\n}\nfunction setLevel(i){\n  state.level=i;\n  document.querySelectorAll('.level').forEach((el,idx)=>{\n    const on=idx===i;\n    el.classList.toggle('is-active',on);\n    el.setAttribute('aria-checked',on?'true':'false');\n  });\n  resetBoard();\n}\nfunction markSVG(v){\n  if(v==='X'){\n    return `<svg class=\"mark__svg\" viewBox=\"0 0 100 100\" preserveAspectRatio=\"xMidYMid meet\"><path d=\"M 22 22 L 78 78\"/><path d=\"M 78 22 L 22 78\"/></svg>`;\n  }\n  return `<svg class=\"mark__svg\" viewBox=\"0 0 100 100\" preserveAspectRatio=\"xMidYMid meet\"><circle cx=\"50\" cy=\"50\" r=\"30\"/></svg>`;\n}\nfunction renderCell(i){\n  const cell=boardEl.children[i];\n  const v=state.board[i];\n  const existing=cell.querySelector('.mark');\n  if(v){\n    if(!existing){\n      const m=document.createElement('div');\n      m.className='mark mark--'+v.toLowerCase();\n      m.innerHTML=markSVG(v);\n      cell.appendChild(m);\n    }\n    cell.disabled=true;\n  } else {\n    if(existing) existing.remove();\n    cell.disabled=state.over||state.thinking||state.turn!==state.human;\n  }\n  const isWin=!!(state.line&&state.line.includes(i));\n  cell.classList.toggle('is-winning',isWin);\n  cell.classList.toggle('is-winning-x',isWin&&state.winner==='X');\n}\nfunction render(){\n  for(let i=0;i<9;i++) renderCell(i);\n  if(state.over){\n    if(state.winner==='X'){statusText.textContent='Kamu menang';indicator.className='status__indicator';}\n    else if(state.winner==='O'){statusText.textContent='AI menang';indicator.className='status__indicator is-o';}\n    else {statusText.textContent='Seri';indicator.className='status__indicator';}\n  } else if(state.thinking){\n    statusText.textContent='AI berpikirâ¦';\n    indicator.className='status__indicator is-o is-thinking';\n  } else {\n    statusText.textContent=state.turn===state.human?'Giliranmu':'Giliran AI';\n    indicator.className='status__indicator'+(state.turn===state.ai?' is-o':'');\n  }\n  scoreX.textContent=state.scores.X;\n  scoreO.textContent=state.scores.O;\n  scoreD.textContent=state.scores.D;\n}\nfunction onCell(i){\n  if(state.over||state.thinking) return;\n  if(state.board[i]!==null) return;\n  if(state.turn!==state.human) return;\n  state.board[i]=state.human;\n  renderCell(i);\n  const r=checkWinner(state.board);\n  if(r){endGame(r);return;}\n  state.turn=state.ai;\n  state.thinking=true;\n  render();\n  setTimeout(aiMove,380+Math.random()*340);\n}\nfunction aiMove(){\n  if(!state.thinking) return;\n  const m=chooseAIMove();\n  if(m===null){state.thinking=false;render();return;}\n  state.board[m]=state.ai;\n  renderCell(m);\n  state.thinking=false;\n  const r=checkWinner(state.board);\n  if(r){endGame(r);}\n  else {state.turn=state.human;render();}\n}\nfunction chooseAIMove(){\n  const empty=state.board.map((v,i)=>v===null?i:-1).filter(i=>i>=0);\n  if(!empty.length) return null;\n  const L=state.level;\n  if(L===0) return empty[Math.floor(Math.random()*empty.length)];\n  if(L===1){\n    const win=findImmediate(state.board,state.ai);\n    if(win!==null) return win;\n    if(Math.random()>0.15){\n      const block=findImmediate(state.board,state.human);\n      if(block!==null) return block;\n    }\n    if(state.board[4]===null) return 4;\n    if(Math.random()>0.2){\n      const corners=[0,2,6,8].filter(i=>state.board[i]===null);\n      if(corners.length) return corners[Math.floor(Math.random()*corners.length)];\n    }\n    return empty[Math.floor(Math.random()*empty.length)];\n  }\n  if(L===2){\n    if(Math.random()<0.10) return empty[Math.floor(Math.random()*empty.length)];\n    return minimaxMove(state.board,state.ai,4);\n  }\n  return minimaxMove(state.board,state.ai,9);\n}\nfunction findImmediate(board,player){\n  for(const line of WIN_LINES){\n    const cells=[board[line[0]],board[line[1]],board[line[2]]];\n    const c=cells.filter(v=>v===player).length;\n    const e=cells.filter(v=>v===null).length;\n    if(c===2&&e===1) return line[cells.indexOf(null)];\n  }\n  return null;\n}\nfunction minimaxMove(board,player,maxDepth){\n  let best=-Infinity,moves=[];\n  for(let i=0;i<9;i++){\n    if(board[i]!==null) continue;\n    board[i]=player;\n    const s=minimax(board,player==='O'?'X':'O',0,maxDepth,-Infinity,Infinity);\n    board[i]=null;\n    if(s>best){best=s;moves=[i];}\n    else if(s===best){moves.push(i);}\n  }\n  return moves[Math.floor(Math.random()*moves.length)];\n}\nfunction minimax(board,current,depth,maxDepth,alpha,beta){\n  const r=checkWinner(board);\n  if(r){\n    if(r.winner==='O') return 10-depth;\n    if(r.winner==='X') return depth-10;\n    return 0;\n  }\n  if(depth>=maxDepth) return 0;\n  const isMax=current==='O';\n  let best=isMax?-Infinity:Infinity;\n  for(let i=0;i<9;i++){\n    if(board[i]!==null) continue;\n    board[i]=current;\n    const s=minimax(board,current==='O'?'X':'O',depth+1,maxDepth,alpha,beta);\n    board[i]=null;\n    if(isMax){best=Math.max(best,s);alpha=Math.max(alpha,s);}\n    else {best=Math.min(best,s);beta=Math.min(beta,s);}\n    if(beta<=alpha) break;\n  }\n  return best;\n}\nfunction checkWinner(board){\n  for(const line of WIN_LINES){\n    const [a,b,c]=line;\n    if(board[a]&&board[a]===board[b]&&board[a]===board[c]){\n      return {winner:board[a],line};\n    }\n  }\n  if(board.every(v=>v!==null)) return {winner:'D',line:null};\n  return null;\n}\nfunction endGame(r){\n  state.over=true;\n  state.winner=r.winner;\n  state.line=r.line;\n  if(r.winner==='X') state.scores.X++;\n  else if(r.winner==='O') state.scores.O++;\n  else state.scores.D++;\n  render();\n  if(r.line){\n    setTimeout(()=>drawWinningLine(r.line,r.winner),220);\n    setTimeout(()=>showModal(r.winner),950);\n  } else {\n    setTimeout(()=>showModal(r.winner),400);\n  }\n}\nfunction showModal(winner){\n  const title=$('modal-title');\n  const sub=$('modal-sub');\n  if(winner==='X'){\n    title.textContent='Kamu menang';\n    title.className='modal__title';\n    sub.textContent='Bagus sekali. Mau coba lagi?';\n  } else if(winner==='O'){\n    title.textContent='AI menang';\n    title.className='modal__title is-o';\n    sub.textContent='Kali ini lawan lebih baik. Ulangi?';\n  } else {\n    title.textContent='Seri';\n    title.className='modal__title';\n    sub.textContent='Imbang. Main sekali lagi?';\n  }\n  modal.hidden=false;\n  void modal.offsetWidth;\n  modal.classList.add('is-open');\n  setTimeout(()=>$('modal-retry').focus(),80);\n}\nfunction hideModal(){\n  modal.classList.remove('is-open');\n  setTimeout(()=>{modal.hidden=true;},350);\n}\nfunction drawWinningLine(line,winner){\n  const rect=boardEl.getBoundingClientRect();\n  const s=boardEl.children[line[0]].getBoundingClientRect();\n  const e=boardEl.children[line[2]].getBoundingClientRect();\n  const x1=s.left+s.width/2-rect.left;\n  const y1=s.top+s.height/2-rect.top;\n  const x2=e.left+e.width/2-rect.left;\n  const y2=e.top+e.height/2-rect.top;\n  const len=Math.hypot(x2-x1,y2-y1);\n  const ang=Math.atan2(y2-y1,x2-x1);\n  const el=document.createElement('div');\n  el.className='winning-line'+(winner==='X'?' is-x':'');\n  el.style.left=x1+'px';\n  el.style.top=y1+'px';\n  el.style.width=len+'px';\n  el.style.transform=`translateY(-50%) rotate(${ang}rad) scaleX(0)`;\n  el.style.transition='transform .55s cubic-bezier(0.65,0,0.35,1)';\n  boardEl.appendChild(el);\n  requestAnimationFrame(()=>requestAnimationFrame(()=>{\n    el.style.transform=`translateY(-50%) rotate(${ang}rad) scaleX(1)`;\n  }));\n}\nfunction resetBoard(){\n  hideModal();\n  state.board=Array(9).fill(null);\n  state.turn=state.human;\n  state.over=false;state.winner=null;state.line=null;\n  state.thinking=false;\n  const wl=boardEl.querySelector('.winning-line');\n  if(wl) wl.remove();\n  render();\n}\n\n $('reset').addEventListener('click',resetBoard);\n $('modal-retry').addEventListener('click',resetBoard);\n $('modal-backdrop').addEventListener('click',resetBoard);\ndocument.addEventListener('keydown',(e)=>{\n  if(!modal.classList.contains('is-open')) return;\n  if(e.key==='Escape'||e.key==='Enter'){e.preventDefault();resetBoard();}\n});\n\nbuildBoard();\nbuildLevels();\nrender();\n</script>\n</body>\n</html>" },
  { id: 'tab_2', tab_header: 'Doom', html: "<style>*{-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}</style>\n<body style=\"margin:0;background:transparent;font-family:Arial,sans-serif;color:#eee;touch-action:manipulation;cursor:pointer\">\n<div style=\"width:100%;max-width:620px;margin:auto;box-sizing:border-box\">\n<div style=\"position:relative;width:100%;aspect-ratio:16/9;background:rgba(255,255,255,.06);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.15);border-radius:16px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,.35)\">\n<canvas id=\"game\" width=\"480\" height=\"270\" style=\"position:absolute;inset:0;width:100%;height:100%;display:block;background:#000;touch-action:none\"></canvas>\n<div style=\"position:absolute;top:8px;left:12px;pointer-events:none;text-shadow:0 1px 4px rgba(0,0,0,.9)\">\n<div style=\"font-size:9px;letter-spacing:1.5px;color:rgba(255,255,255,.65)\">FIKZZ DOOM</div>\n<div style=\"font-size:14px;font-weight:bold;color:#fff\">Mini Doom FPS</div>\n</div>\n<div style=\"position:absolute;top:8px;right:12px;text-align:right;pointer-events:none;text-shadow:0 1px 4px rgba(0,0,0,.9)\">\n<div id=\"hp\" style=\"font-size:13px;font-weight:bold;color:#fff;transition:transform .15s\">HP 100</div>\n<div id=\"ammo\" style=\"font-size:9px;color:rgba(255,255,255,.75);margin-top:1px\">AMMO 30 · SCORE 0</div>\n</div>\n<div id=\"status\" style=\"position:absolute;bottom:6px;left:0;right:0;text-align:center;font-size:9px;color:rgba(255,255,255,.75);pointer-events:none;text-shadow:0 1px 4px rgba(0,0,0,.9)\">5 musuh tersisa</div>\n<div style=\"position:absolute;bottom:6px;left:6px;display:flex;gap:5px\">\n<button id=\"forward\" style=\"width:44px;height:32px;border:1px solid rgba(255,255,255,.3);border-radius:8px;background:rgba(0,0,0,.4);color:#fff;font-size:14px;padding:0\">▲</button>\n</div>\n<div style=\"position:absolute;bottom:6px;right:6px;display:grid;grid-template-columns:repeat(3,32px);gap:5px\">\n<button id=\"strafeL\" style=\"width:32px;height:32px;border:1px solid rgba(255,255,255,.3);border-radius:8px;background:rgba(0,0,0,.4);color:#fff;font-size:13px;padding:0\">◀</button>\n<button id=\"fire\" style=\"width:32px;height:32px;border:1px solid rgba(230,60,60,.5);border-radius:8px;background:rgba(230,60,60,.35);color:#fff;font-size:13px;padding:0\">🔥</button>\n<button id=\"strafeR\" style=\"width:32px;height:32px;border:1px solid rgba(255,255,255,.3);border-radius:8px;background:rgba(0,0,0,.4);color:#fff;font-size:13px;padding:0\">▶</button>\n</div>\n</div></div>\n<script>\nconst c=document.getElementById('game'),x=c.getContext('2d'),hpEl=document.getElementById('hp'),ammoEl=document.getElementById('ammo'),statusEl=document.getElementById('status');\nx.imageSmoothingEnabled=false;\nconst W=c.width,H=c.height;\nconst map=[\"################\",\"#..............#\",\"#..##....##....#\",\"#..#..........##\",\"#..#..####.....#\",\"#.....#........#\",\"###...#..####..#\",\"#.....#........#\",\"#..####........#\",\"#........####..#\",\"#........#.....#\",\"#..##....#.....#\",\"#..##..........#\",\"#..............#\",\"#..............#\",\"################\"];\nconst player={x:2.5,y:2.5,angle:0,hp:100,ammo:30,score:0,fireCooldown:0,muzzle:0,hurt:0};\nlet enemies,pickups,particles,ambient,shake,bobT,runT,endT,gameOver,win;\nconst keys=Object.create(null);\nconst FOV=Math.PI/3,MOVE=.052;\nlet zBuffer=new Float32Array(W);\nfunction initEnemies(){return [{x:11.5,y:2.5,hp:60,max:60,dead:false,flash:0},{x:7.5,y:5.5,hp:60,max:60,dead:false,flash:0},{x:13.5,y:8.5,hp:60,max:60,dead:false,flash:0},{x:5.5,y:10.5,hp:60,max:60,dead:false,flash:0},{x:11.5,y:12.5,hp:60,max:60,dead:false,flash:0}]}\nfunction initPickups(){return [{x:4.5,y:1.5,type:\"ammo\",taken:false},{x:14.5,y:5.5,type:\"health\",taken:false},{x:3.5,y:13.5,type:\"ammo\",taken:false}]}\nfunction reset(){\nplayer.x=2.5;player.y=2.5;player.angle=0;player.hp=100;player.ammo=30;player.score=0;player.fireCooldown=0;player.muzzle=0;player.hurt=0;\nenemies=initEnemies();pickups=initPickups();particles=[];\nif(!ambient){ambient=[];for(let i=0;i<16;i++)ambient.push({x:Math.random()*W,y:Math.random()*H,r:.6+Math.random()*1.2,vx:.15+Math.random()*.25,ph:Math.random()*10})}\nshake=0;bobT=0;runT=0;endT=0;gameOver=false;win=false\n}\nfunction burst(px,py,n,col,spd,grav){for(let i=0;i<n;i++)particles.push({x:px,y:py,vx:(Math.random()-.5)*spd,vy:-Math.random()*spd,life:1,col,size:2+Math.random()*2.5,grav:grav||0})}\nfunction isWall(px,py){const mx=Math.floor(px),my=Math.floor(py);if(mx<0||my<0||my>=map.length||mx>=map[0].length)return true;return map[my][mx]===\"#\"}\nfunction canWalk(px,py){const r=.18;return !isWall(px-r,py-r)&&!isWall(px+r,py-r)&&!isWall(px-r,py+r)&&!isWall(px+r,py+r)}\nfunction move(dx,dy){const nx=player.x+dx,ny=player.y+dy;if(canWalk(nx,player.y))player.x=nx;if(canWalk(player.x,ny))player.y=ny}\nfunction normAngle(a){while(a>Math.PI)a-=Math.PI*2;while(a<-Math.PI)a+=Math.PI*2;return a}\nfunction dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}\nfunction lineClear(x1,y1,x2,y2){const d=Math.hypot(x2-x1,y2-y1),steps=Math.ceil(d/.08);for(let i=1;i<steps;i++){const t=i/steps,px=x1+(x2-x1)*t,py=y1+(y2-y1)*t;if(isWall(px,py))return false}return true}\nfunction castRay(a){const ca=Math.cos(a),sa=Math.sin(a);let d=0;while(d<30){d+=.025;if(isWall(player.x+ca*d,player.y+sa*d))break}return d}\nfunction screenPos(ex,ey){const dx=ex-player.x,dy=ey-player.y,d=Math.hypot(dx,dy);const a=normAngle(Math.atan2(dy,dx)-player.angle);const sx=W/2+Math.tan(a)*(W/2)/Math.tan(FOV/2);return {sx,d,a}}\nfunction shoot(){\nif(player.fireCooldown>0||player.ammo<=0||gameOver||win)return;\nplayer.fireCooldown=13;player.ammo--;player.muzzle=4;\nburst(W/2,H-88,7,'255,210,80',3,.1);\nlet best=null,bestDist=Infinity;\nfor(const e of enemies){\nif(e.dead)continue;\nconst {sx,d,a}=screenPos(e.x,e.y);\nif(d>10)continue;\nconst tol=.055+.16/d;\nif(Math.abs(a)<tol&&d<bestDist&&lineClear(player.x,player.y,e.x,e.y)){best=e;bestDist=d}\n}\nif(best){\nconst dmg=25+Math.floor(Math.random()*12);\nbest.hp-=dmg;best.flash=6;\nconst {sx,d}=screenPos(best.x,best.y);\nconst size=Math.min(H*1.8,H/d*.72);\nif(best.hp<=0){best.dead=true;player.score+=100;burst(sx,H/2,22,'220,40,40',4.5,.25)}\nelse{player.score+=10;burst(sx,H/2,10,'220,40,40',3.5,.2)}\n}\n}\nfunction updateEnemies(){\nfor(const e of enemies){\nif(e.dead)continue;\nif(e.flash>0)e.flash--;\nconst d=dist(player,e);\nif(d<1){\nplayer.hp-=.18;player.hurt=6;shake=Math.max(shake,4.5);\nconst a=Math.atan2(e.y-player.y,e.x-player.x);\nplayer.x-=Math.cos(a)*.015;player.y-=Math.sin(a)*.015;\ncontinue\n}\nif(d<7&&lineClear(e.x,e.y,player.x,player.y)){\nconst a=Math.atan2(player.y-e.y,player.x-e.x),spd=.0085;\nconst nx=e.x+Math.cos(a)*spd,ny=e.y+Math.sin(a)*spd;\nif(canWalk(nx,ny)){e.x=nx;e.y=ny}\nif(Math.random()<.006&&d<6){player.hp-=2.5;player.hurt=10;shake=Math.max(shake,3.5);}\n}\n}\n}\nfunction updatePickups(){\nfor(const p of pickups){\nif(p.taken)continue;\nif(Math.hypot(player.x-p.x,player.y-p.y)<.55){\np.taken=true;\nif(p.type===\"ammo\")player.ammo=Math.min(99,player.ammo+15);\nif(p.type===\"health\")player.hp=Math.min(100,player.hp+25)\n}\n}\n}\nfunction update(){\nrunT++;\nif(gameOver||win){endT++;return}\nif(player.fireCooldown>0)player.fireCooldown--;\nif(player.muzzle>0)player.muzzle--;\nif(player.hurt>0)player.hurt--;\nif(shake>0)shake=Math.max(0,shake-.6);\nlet dx=0,dy=0;\nconst moving=keys.forward||keys.strafeL||keys.strafeR;\nif(moving)bobT++;else bobT+=.15;\nif(keys.forward){dx+=Math.cos(player.angle)*MOVE;dy+=Math.sin(player.angle)*MOVE}\nif(keys.strafeL){dx+=Math.cos(player.angle-Math.PI/2)*MOVE;dy+=Math.sin(player.angle-Math.PI/2)*MOVE}\nif(keys.strafeR){dx+=Math.cos(player.angle+Math.PI/2)*MOVE;dy+=Math.sin(player.angle+Math.PI/2)*MOVE}\nmove(dx,dy);\nupdateEnemies();updatePickups();\nif(keys.fire)shoot();\nparticles.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.vy+=p.grav;p.life-=.035});\nparticles=particles.filter(p=>p.life>0);\nambient.forEach(p=>{p.x-=p.vx;if(p.x<-4)p.x=W+4});\nif(enemies.filter(e=>!e.dead).length===0)win=true;\nif(player.hp<=0)gameOver=true\n}\nfunction wallColor(d,side){let l=230-d*18;if(side)l*=.76;l=Math.max(25,Math.min(220,l));return 'rgb('+Math.floor(l)+','+Math.floor(l*.62)+','+Math.floor(l*.48)+')'}\nfunction drawWalls(bob){\nconst half=H/2+bob,halfFov=FOV/2;\nconst sky=x.createLinearGradient(0,0,0,half);sky.addColorStop(0,'#12151a');sky.addColorStop(1,'#34302b');\nx.fillStyle=sky;x.fillRect(0,0,W,half);\nconst floor=x.createLinearGradient(0,half,0,H);floor.addColorStop(0,'#4a4540');floor.addColorStop(1,'#111');\nx.fillStyle=floor;x.fillRect(0,half,W,H-half);\nfor(let px=0;px<W;px++){\nconst a=player.angle-halfFov+(px/W)*FOV;\nlet raw=castRay(a);\nconst corrected=raw*Math.cos(a-player.angle);\nzBuffer[px]=corrected;\nconst wallH=Math.min(H*3,H/corrected),top=half-wallH/2;\nconst cellX=player.x+Math.cos(a)*raw,cellY=player.y+Math.sin(a)*raw;\nconst wx=cellX-Math.floor(cellX),wy=cellY-Math.floor(cellY);\nconst side=wx<.035||wx>.965;\nx.fillStyle=wallColor(corrected,side);\nx.fillRect(px,top,1,wallH)\n}\n}\nfunction drawEnemySprite(e,bob){\nif(e.dead)return;\nconst {sx,d,a}=screenPos(e.x,e.y);\nif(Math.abs(a)>FOV*.7||d<.2)return;\nconst size=Math.min(H*1.8,H/d*.72);\nconst left=Math.floor(sx-size*.3),top=Math.floor(H/2+bob-size*.48),bottom=Math.floor(H/2+bob+size*.52);\nconst zi=Math.max(0,Math.min(W-1,Math.floor(sx)));\nif(d>zBuffer[zi]+.25)return;\nconst hit=e.flash>0;\nconst wob=Math.sin(runT*.08+e.x*3)*2;\nx.fillStyle=hit?'#fff':'#991b1b';\nx.fillRect(left+size*.12+wob,top+size*.28,size*.36,size*.48);\nx.fillRect(left+size*.16+wob,top,size*.28,size*.22);\nif(size>25){\nx.fillStyle='#ffd000';\nx.fillRect(left+size*.22+wob,top+size*.09,Math.max(2,size*.035),Math.max(2,size*.045));\nx.fillRect(left+size*.38+wob,top+size*.09,Math.max(2,size*.035),Math.max(2,size*.045))\n}\nx.fillStyle=hit?'#fff':'#741414';\nx.fillRect(left-size*.03+wob,top+size*.28,size*.15,size*.11);\nx.fillRect(left+size*.6-size*.12+wob,top+size*.28,size*.15,size*.11);\nx.fillRect(left+size*.13+wob,bottom-size*.23,size*.14,size*.25);\nx.fillRect(left+size*.35+wob,bottom-size*.23,size*.14,size*.25);\nif(size>35){\nconst barW=size*.55;\nx.fillStyle='#111';x.fillRect(sx-barW/2,top-size*.07,barW,4);\nx.fillStyle='#e33';x.fillRect(sx-barW/2,top-size*.07,barW*Math.max(0,e.hp/e.max),4)\n}\n}\nfunction drawPickup(p,bob){\nif(p.taken)return;\nconst {sx,d,a}=screenPos(p.x,p.y);\nif(Math.abs(a)>FOV*.6)return;\nconst pulse=1+.12*Math.sin(runT*.12+p.x*4);\nconst size=Math.min(45,H/d*.2)*pulse;\nconst zi=Math.max(0,Math.min(W-1,Math.floor(sx)));\nif(d>zBuffer[zi]+.15)return;\nx.save();\nx.shadowColor=p.type==='health'?'rgba(33,197,93,.7)':'rgba(246,201,69,.7)';\nx.shadowBlur=10;\nx.fillStyle=p.type==='health'?'#21c55d':'#f6c945';\nx.fillRect(sx-size/2,H/2+bob-size/2,size,size);\nx.restore()\n}\nfunction drawWeapon(bob){\nconst cx=W/2,base=H+bob*1.5;\nx.fillStyle='#282828';x.fillRect(cx-44,base-64,88,50);\nx.fillStyle='#555';x.fillRect(cx-32,base-80,64,24);\nif(player.muzzle>0){\nx.fillStyle=player.muzzle%2?'#fff':'#ffd43b';\nx.beginPath();x.moveTo(cx,base-96);x.lineTo(cx-20,base-68);x.lineTo(cx,base-74);x.lineTo(cx+20,base-68);x.closePath();x.fill()\n}\n}\nfunction drawAmbient(){ambient.forEach(p=>{const a=.12+Math.sin(runT*.04+p.ph)*.08;x.fillStyle='rgba(200,190,255,'+a+')';x.beginPath();x.arc(p.x,p.y,p.r,0,7);x.fill()})}\nfunction drawParticles(){particles.forEach(p=>{x.fillStyle='rgba('+p.col+','+Math.max(p.life,0)+')';x.fillRect(p.x,p.y,p.size,p.size)})}\nfunction drawCrosshair(){\nconst cx=W/2,cy=H/2;\nx.strokeStyle='rgba(255,255,255,.85)';x.lineWidth=2;\nx.beginPath();x.moveTo(cx-5,cy);x.lineTo(cx-1,cy);x.moveTo(cx+1,cy);x.lineTo(cx+5,cy);x.moveTo(cx,cy-5);x.lineTo(cx,cy-1);x.moveTo(cx,cy+1);x.lineTo(cx,cy+5);x.stroke()\n}\nfunction drawVignette(){\nconst g=x.createRadialGradient(W/2,H/2,H*.25,W/2,H/2,H*.75);\ng.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.45)');\nx.fillStyle=g;x.fillRect(0,0,W,H)\n}\nfunction drawEndScreen(){\nif(!gameOver&&!win)return;\nconst a=Math.min(1,endT*.04);\nx.fillStyle='rgba(0,0,0,'+(a*.75)+')';x.fillRect(0,0,W,H);\nx.globalAlpha=a;\nx.textAlign='center';x.fillStyle=win?'#ffd43b':'#f33';x.font='bold 22px Arial';\nx.fillText(win?'LEVEL CLEAR':'YOU DIED',W/2,H/2-10);\nx.fillStyle='#fff';x.font='12px Arial';x.fillText('Skor '+player.score+' · Tap untuk ulang',W/2,H/2+14);\nx.textAlign='left';x.globalAlpha=1\n}\nfunction draw(){\nx.clearRect(0,0,W,H);\nx.save();\nif(shake>0)x.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);\nconst bob=Math.sin(bobT*.3)*(keys.forward||keys.strafeL||keys.strafeR?3:.8);\ndrawWalls(bob);\ndrawAmbient();\nconst sprites=[...enemies.filter(e=>!e.dead).map(e=>({t:'e',o:e})),...pickups.filter(p=>!p.taken).map(p=>({t:'p',o:p}))];\nsprites.sort((a,b)=>dist(player,b.o)-dist(player,a.o));\nfor(const s of sprites)s.t==='e'?drawEnemySprite(s.o,bob):drawPickup(s.o,bob);\ndrawParticles();\ndrawWeapon(bob);\ndrawCrosshair();\ndrawVignette();\nif(player.hurt>0){x.fillStyle='rgba(255,0,0,'+(player.hurt/45)+')';x.fillRect(0,0,W,H)}\nx.restore();\ndrawEndScreen();\nhpEl.textContent='HP '+Math.max(0,Math.floor(player.hp));\nammoEl.textContent='AMMO '+player.ammo+' · SCORE '+player.score;\nstatusEl.textContent=win?'Level clear!':gameOver?'Kamu tewas':enemies.filter(e=>!e.dead).length+' musuh tersisa'\n}\nfunction loop(){update();draw();requestAnimationFrame(loop)}\nfunction bind(id,key){\nconst b=document.getElementById(id);\nconst down=e=>{e.preventDefault();keys[key]=true};\nconst up=e=>{e.preventDefault();keys[key]=false};\nb.addEventListener('touchstart',down,{passive:false});\nb.addEventListener('touchend',up,{passive:false});\nb.addEventListener('touchcancel',up,{passive:false});\nb.addEventListener('mousedown',down);\nb.addEventListener('mouseup',up);\nb.addEventListener('mouseleave',up)\n}\nbind('forward','forward');bind('strafeL','strafeL');bind('strafeR','strafeR');bind('fire','fire');\n\nlet looking=false;\nlet lookLastX=0;\nc.addEventListener('pointerdown',e=>{\nif(gameOver||win){reset();return;}\nlooking=true;\nlookLastX=e.clientX;\nc.setPointerCapture(e.pointerId);\n});\nc.addEventListener('pointermove',e=>{\nif(!looking)return;\nconst dx=e.clientX-lookLastX;\nplayer.angle+=dx*0.009;\nlookLastX=e.clientX;\n});\nconst stopLook=e=>{looking=false;};\nc.addEventListener('pointerup',stopLook);\nc.addEventListener('pointercancel',stopLook);\n\nwindow.addEventListener('keydown',e=>{\nconst k=e.key.toLowerCase();\nif(k==='w')keys.forward=true;\nif(k==='a')keys.strafeL=true;\nif(k==='d')keys.strafeR=true;\nif(k==='arrowleft')player.angle-=.1;\nif(k==='arrowright')player.angle+=.1;\nif(k===' ')keys.fire=true\n});\nwindow.addEventListener('keyup',e=>{\nconst k=e.key.toLowerCase();\nif(k==='w')keys.forward=false;\nif(k==='a')keys.strafeL=false;\nif(k==='d')keys.strafeR=false;\nif(k===' ')keys.fire=false\n});\nreset();\nrequestAnimationFrame(loop);\n</script></body>" },
  { id: 'tab_3', tab_header: 'Catur Pro', html: `<style>*{-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}</style>
<style>
:root{
  --bg:transparent;--card-2:#1a1512;--ink:#f1e9d8;--ink-soft:#c9bda3;--muted:#8a7f6c;
  --accent:#d4af37;--accent-2:#b8912a;--line:#3a3226;--line-strong:#4a4030;
  --sq-l:#6e5c3e;--sq-d:#1c1712;--sq-sel:rgba(212,175,55,.4);--sq-move:rgba(212,175,55,.22);
  --sys:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;
}
*{margin:0;padding:0;box-sizing:border-box}
html,body{background:transparent;color:var(--ink);font-family:var(--sys);min-height:100vh;overflow-x:hidden;-webkit-font-smoothing:antialiased}
.stage{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:14px 14px}
.card{width:100%;max-width:340px;background:rgba(255,255,255,.03);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(212,175,55,.18);border-radius:16px;padding:16px;box-shadow:0 8px 32px rgba(0,0,0,.45)}
.header{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:10px;padding-bottom:9px;border-bottom:1px solid var(--line);gap:8px}
.header__title{font-size:12px;font-weight:700;letter-spacing:1.5px;color:var(--accent);text-transform:uppercase}
.header__sub{font-size:11px;color:var(--muted)}
.status{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;font-size:12px;gap:8px}
.status__turn{display:flex;align-items:center;gap:8px;color:var(--ink-soft)}
.status__indicator{width:9px;height:9px;border-radius:50%;background:var(--ink);position:relative;flex-shrink:0;transition:background .2s ease}
.status__indicator.is-b{background:var(--accent)}
.status__indicator.is-thinking::after{content:'';position:absolute;inset:-3px;border-radius:50%;border:1.5px solid var(--accent);animation:ring 1.1s ease-out infinite}
@keyframes ring{0%{transform:scale(.7);opacity:1}100%{transform:scale(2.2);opacity:0}}
.status__score{display:flex;gap:10px;font-variant-numeric:tabular-nums;color:var(--muted);font-size:11px}
.status__score b{color:var(--ink);font-weight:700;margin-left:3px}
.board{width:100%;aspect-ratio:1;display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);border-radius:8px;overflow:hidden;border:1px solid var(--line-strong);box-shadow:inset 0 0 0 1px rgba(0,0,0,.4)}
.sq{position:relative;display:flex;align-items:center;justify-content:center;font-size:6.4vw;max-font-size:26px;cursor:pointer;transition:background .12s ease}
.sq.l{background:var(--sq-l)}
.sq.d{background:var(--sq-d)}
.sq.is-sel{background:var(--sq-sel)!important}
.sq.is-move::after{content:'';position:absolute;width:26%;height:26%;border-radius:50%;background:var(--sq-move);border:1px solid rgba(212,175,55,.5)}
.sq.is-cap::after{content:'';position:absolute;inset:8%;border-radius:6px;border:2px solid rgba(212,175,55,.65);background:transparent}
.sq.is-check{box-shadow:inset 0 0 0 2px #e5484d,inset 0 0 14px rgba(229,72,77,.5)}
.sq.is-last{background:rgba(212,175,55,.1)}
.pc{line-height:1;font-family:'Segoe UI Symbol',var(--sys);pointer-events:none;transition:transform .12s ease}
.pc.w{color:#fdf6e3;-webkit-text-stroke:1px rgba(0,0,0,.6);text-shadow:0 1px 3px rgba(0,0,0,.7),0 0 8px rgba(255,255,255,.2)}
.pc.b{color:#0c0906;-webkit-text-stroke:1.1px rgba(255,255,255,.75);text-shadow:0 1px 2px rgba(0,0,0,.5)}
.levels{margin-top:11px}
.levels__label{font-size:11px;color:var(--muted);margin-bottom:6px}
.levels__list{display:flex;flex-wrap:nowrap;gap:8px;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:2px 2px 4px}
.levels__list::-webkit-scrollbar{display:none}
.level{background:transparent;border:1px solid var(--line-strong);border-radius:20px;padding:8px 14px;font-size:12px;font-weight:600;color:var(--ink-soft);cursor:pointer;font-family:inherit;transition:all .15s ease;white-space:nowrap;flex-shrink:0}
.level.is-active{background:var(--accent);border-color:var(--accent);color:#1a1512}
.footer{margin-top:9px;display:flex;justify-content:center}
.footer__reset{background:none;border:none;color:var(--accent);font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;padding:8px 16px}
.modal{position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:24px;opacity:0;pointer-events:none;transition:opacity .3s ease}
.modal.is-open{opacity:1;pointer-events:auto}
.modal__backdrop{position:absolute;inset:0;background:rgba(0,0,0,.35)}
.modal__card{position:relative;background:var(--card-2);border:1px solid rgba(212,175,55,.25);border-radius:12px;padding:22px 22px 0;text-align:center;max-width:280px;width:100%;box-shadow:0 24px 50px -12px rgba(0,0,0,.6);transform:translateY(8px) scale(.96);transition:transform .35s cubic-bezier(.34,1.56,.64,1)}
.modal.is-open .modal__card{transform:translateY(0) scale(1)}
.modal__title{font-size:19px;font-weight:800;color:var(--accent);margin-bottom:7px}
.modal__sub{font-size:13px;color:var(--muted);margin-bottom:18px;line-height:1.4}
.modal__retry{background:transparent;border:none;color:var(--accent);font-family:inherit;font-size:15px;font-weight:700;cursor:pointer;padding:13px 24px;width:100%;border-top:1px solid var(--line-strong)}
</style>
<body>
<main class="stage">
  <div class="card">
    <div class="header">
      <div><div class="header__title">Fikzz Chess</div><div class="header__sub">Catur melawan AI</div></div>
    </div>
    <div class="status">
      <div class="status__turn"><span class="status__indicator" id="indicator"></span><span id="status-text">Giliranmu</span></div>
      <div class="status__score"><span>Kamu<b id="score-w">0</b></span><span>Seri<b id="score-d">0</b></span><span>AI<b id="score-b">0</b></span></div>
    </div>
    <div class="board" id="board"></div>
    <div class="levels">
      <div class="levels__label">Tingkat lawan</div>
      <div class="levels__list" id="levels-list"></div>
    </div>
    <div class="footer"><button class="footer__reset" id="reset">Papan baru</button></div>
  </div>
</main>
<div class="modal" id="modal" hidden>
  <div class="modal__backdrop" id="modal-backdrop"></div>
  <div class="modal__card">
    <h2 class="modal__title" id="modal-title">Skakmat</h2>
    <p class="modal__sub" id="modal-sub">Kamu menang</p>
    <button class="modal__retry" id="modal-retry">Main lagi</button>
  </div>
</div>
<script>
(function(){
var GLYPH={wP:'\u2659',wN:'\u2658',wB:'\u2657',wR:'\u2656',wQ:'\u2655',wK:'\u2654',bP:'\u265F',bN:'\u265E',bB:'\u265D',bR:'\u265C',bQ:'\u265B',bK:'\u265A'};
var LEVELS=[{name:'Pemula',depth:1,rand:.35},{name:'Menengah',depth:2,rand:.12},{name:'Pro',depth:3,rand:.03},{name:'Master',depth:3,rand:0}];
var PST_P=[0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0];
var PST_N=[-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50];
var VAL={P:100,N:320,B:330,R:500,Q:900,K:20000};
var state={board:null,turn:'w',selected:null,legalForSel:[],lastMove:null,over:false,winner:null,level:2,thinking:false,scores:{w:0,b:0,d:0}};
var boardEl=document.getElementById('board'),statusText=document.getElementById('status-text'),indicator=document.getElementById('indicator');
var levelsList=document.getElementById('levels-list');
var scoreW=document.getElementById('score-w'),scoreB=document.getElementById('score-b'),scoreD=document.getElementById('score-d');
var modal=document.getElementById('modal');

function initBoard(){
var b=new Array(64).fill(null);
var back=['R','N','B','Q','K','B','N','R'];
for(var c=0;c<8;c++){b[c]='b'+back[c];b[8+c]='bP';b[48+c]='wP';b[56+c]='w'+back[c]}
return b;
}
function idx(r,c){return r*8+c}
function inB(r,c){return r>=0&&r<8&&c>=0&&c<8}
function color(p){return p?p[0]:null}
function type(p){return p?p[1]:null}
function clone(b){return b.slice()}

function pawnDir(col){return col==='w'?-1:1}
function pseudoMoves(board,r,c){
var p=board[idx(r,c)];if(!p)return[];
var col=color(p),t=type(p),moves=[];
function push(nr,nc,promote){if(!inB(nr,nc))return;var tgt=board[idx(nr,nc)];if(tgt&&color(tgt)===col)return;moves.push({fr:r,fc:c,tr:nr,tc:nc,cap:!!tgt,promote:!!promote})}
function slide(dirs){dirs.forEach(function(d){var nr=r+d[0],nc=c+d[1];while(inB(nr,nc)){var tgt=board[idx(nr,nc)];if(!tgt){moves.push({fr:r,fc:c,tr:nr,tc:nc,cap:false})}else{if(color(tgt)!==col)moves.push({fr:r,fc:c,tr:nr,tc:nc,cap:true});break}nr+=d[0];nc+=d[1]}})}
if(t==='P'){
var dir=pawnDir(col),startRow=col==='w'?6:1,lastRow=col==='w'?0:7;
if(!board[idx(r+dir,c)]){push(r+dir,c,r+dir===lastRow);if(r===startRow&&!board[idx(r+2*dir,c)])push(r+2*dir,c,false)}
[c-1,c+1].forEach(function(nc){if(!inB(r+dir,nc))return;var tgt=board[idx(r+dir,nc)];if(tgt&&color(tgt)!==col)push(r+dir,nc,r+dir===lastRow)});
}else if(t==='N'){
var offs=[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
offs.forEach(function(o){push(r+o[0],c+o[1])});
}else if(t==='B'){slide([[-1,-1],[-1,1],[1,-1],[1,1]])}
else if(t==='R'){slide([[-1,0],[1,0],[0,-1],[0,1]])}
else if(t==='Q'){slide([[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]])}
else if(t==='K'){
var koffs=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
koffs.forEach(function(o){push(r+o[0],c+o[1])});
}
return moves;
}
function allPseudo(board,col){
var out=[];
for(var r=0;r<8;r++)for(var c=0;c<8;c++){var p=board[idx(r,c)];if(p&&color(p)===col)out=out.concat(pseudoMoves(board,r,c))}
return out;
}
function isAttacked(board,r,c,byCol){
var moves=allPseudo(board,byCol);
for(var i=0;i<moves.length;i++){if(moves[i].tr===r&&moves[i].tc===c)return true}
return false;
}
function findKing(board,col){
for(var i=0;i<64;i++){if(board[i]===col+'K')return{r:Math.floor(i/8),c:i%8}}
return null;
}
function applyMove(board,m){
var nb=clone(board);
var p=nb[idx(m.fr,m.fc)];
nb[idx(m.fr,m.fc)]=null;
if(m.promote)p=color(p)+'Q';
nb[idx(m.tr,m.tc)]=p;
return nb;
}
function legalMoves(board,col){
var pseudo=allPseudo(board,col),out=[];
for(var i=0;i<pseudo.length;i++){
var m=pseudo[i];
var nb=applyMove(board,m);
var k=findKing(nb,col);
if(k&&!isAttacked(nb,k.r,k.c,col==='w'?'b':'w'))out.push(m);
}
return out;
}
function inCheck(board,col){var k=findKing(board,col);return k?isAttacked(board,k.r,k.c,col==='w'?'b':'w'):false}

function evaluate(board){
var score=0;
for(var i=0;i<64;i++){
var p=board[i];if(!p)continue;
var v=VAL[type(p)];
var pos=0;
if(type(p)==='P')pos=color(p)==='w'?PST_P[i]:PST_P[63-i];
if(type(p)==='N')pos=color(p)==='w'?PST_N[i]:PST_N[63-i];
var s=v+pos;
score+=color(p)==='b'?s:-s;
}
return score;
}
function orderMoves(board,moves){
return moves.slice().sort(function(a,b){return (b.cap?1:0)-(a.cap?1:0)});
}
function minimax(board,depth,alpha,beta,maxB){
var col=maxB?'b':'w';
var moves=legalMoves(board,col);
if(depth===0||moves.length===0){
if(moves.length===0){
if(inCheck(board,col))return maxB?-99000+depth*-1:99000-depth*-1;
return 0;
}
return evaluate(board);
}
moves=orderMoves(board,moves);
if(maxB){
var best=-Infinity;
for(var i=0;i<moves.length;i++){
var val=minimax(applyMove(board,moves[i]),depth-1,alpha,beta,false);
if(val>best)best=val;
alpha=Math.max(alpha,val);
if(beta<=alpha)break;
}
return best;
}else{
var best2=Infinity;
for(var j=0;j<moves.length;j++){
var val2=minimax(applyMove(board,moves[j]),depth-1,alpha,beta,true);
if(val2<best2)best2=val2;
beta=Math.min(beta,val2);
if(beta<=alpha)break;
}
return best2;
}
}
function chooseAIMove(){
var lvl=LEVELS[state.level];
var moves=legalMoves(state.board,'b');
if(!moves.length)return null;
if(Math.random()<lvl.rand)return moves[Math.floor(Math.random()*moves.length)];
moves=orderMoves(state.board,moves);
var best=-Infinity,bestMoves=[];
for(var i=0;i<moves.length;i++){
var val=minimax(applyMove(state.board,moves[i]),lvl.depth-1,-Infinity,Infinity,false);
if(val>best){best=val;bestMoves=[moves[i]]}
else if(val===best){bestMoves.push(moves[i])}
}
return bestMoves[Math.floor(Math.random()*bestMoves.length)];
}

function buildBoard(){
boardEl.innerHTML='';
for(var r=0;r<8;r++){
for(var c=0;c<8;c++){
var sq=document.createElement('div');
sq.className='sq '+((r+c)%2===0?'l':'d');
sq.dataset.r=r;sq.dataset.c=c;
sq.addEventListener('click',(function(rr,cc){return function(){onSquare(rr,cc)}})(r,c));
boardEl.appendChild(sq);
}
}
}
function buildLevels(){
levelsList.innerHTML='';
LEVELS.forEach(function(lvl,i){
var b=document.createElement('button');
b.className='level'+(i===state.level?' is-active':'');
b.textContent=lvl.name;
b.addEventListener('click',function(){setLevel(i)});
levelsList.appendChild(b);
});
}
function setLevel(i){
state.level=i;
Array.prototype.forEach.call(document.querySelectorAll('.level'),function(el,idx){el.classList.toggle('is-active',idx===i)});
resetBoard();
}
function render(){
var cells=boardEl.children;
var kW=findKing(state.board,'w'),kB=findKing(state.board,'b');
var checkW=kW&&inCheck(state.board,'w'),checkB=kB&&inCheck(state.board,'b');
for(var i=0;i<64;i++){
var r=Math.floor(i/8),c=i%8;
var cell=cells[i];
cell.classList.remove('is-sel','is-move','is-cap','is-check','is-last');
var p=state.board[i];
cell.innerHTML='';
if(p){
var span=document.createElement('span');
span.className='pc '+(color(p)==='w'?'w':'b');
span.textContent=GLYPH[p];
cell.appendChild(span);
}
if(state.selected&&state.selected.r===r&&state.selected.c===c)cell.classList.add('is-sel');
if(state.legalForSel.some(function(m){return m.tr===r&&m.tc===c})){
var mv=state.legalForSel.find(function(m){return m.tr===r&&m.tc===c});
cell.classList.add(mv.cap?'is-cap':'is-move');
}
if(state.lastMove&&((state.lastMove.fr===r&&state.lastMove.fc===c)||(state.lastMove.tr===r&&state.lastMove.tc===c)))cell.classList.add('is-last');
if(checkW&&kW.r===r&&kW.c===c)cell.classList.add('is-check');
if(checkB&&kB.r===r&&kB.c===c)cell.classList.add('is-check');
}
if(state.over){
statusText.textContent=state.winner==='w'?'Kamu menang':state.winner==='b'?'AI menang':'Seri';
indicator.className='status__indicator';
}else if(state.thinking){
statusText.textContent='AI berpikir…';
indicator.className='status__indicator is-b is-thinking';
}else{
statusText.textContent=state.turn==='w'?'Giliranmu':'Giliran AI';
indicator.className='status__indicator'+(state.turn==='b'?' is-b':'');
}
scoreW.textContent=state.scores.w;scoreB.textContent=state.scores.b;scoreD.textContent=state.scores.d;
}
function onSquare(r,c){
if(state.over||state.thinking||state.turn!=='w')return;
var p=state.board[idx(r,c)];
if(state.selected){
var mv=state.legalForSel.find(function(m){return m.tr===r&&m.tc===c});
if(mv){doMove(mv);state.selected=null;state.legalForSel=[];afterMove();return}
if(p&&color(p)==='w'){selectSquare(r,c);return}
state.selected=null;state.legalForSel=[];render();return;
}
if(p&&color(p)==='w')selectSquare(r,c);
}
function selectSquare(r,c){
state.selected={r:r,c:c};
var all=legalMoves(state.board,'w');
state.legalForSel=all.filter(function(m){return m.fr===r&&m.fc===c});
render();
}
function doMove(m){
state.board=applyMove(state.board,m);
state.lastMove=m;
}
function afterMove(){
render();
var nextCol=state.turn==='w'?'b':'w';
var moves=legalMoves(state.board,nextCol);
if(moves.length===0){
endGame(inCheck(state.board,nextCol)?(nextCol==='w'?'b':'w'):'d');
return;
}
state.turn=nextCol;
if(nextCol==='b'){
state.thinking=true;render();
setTimeout(function(){
var m=chooseAIMove();
state.thinking=false;
if(!m){endGame(inCheck(state.board,'b')?'w':'d');return}
doMove(m);
render();
var moves2=legalMoves(state.board,'w');
if(moves2.length===0){endGame(inCheck(state.board,'w')?'b':'d');return}
state.turn='w';render();
},420+Math.random()*380);
}
}
function endGame(winner){
state.over=true;state.winner=winner;
if(winner==='w')state.scores.w++;else if(winner==='b')state.scores.b++;else state.scores.d++;
render();
setTimeout(function(){showModal(winner)},500);
}
function showModal(winner){
var title=document.getElementById('modal-title'),sub=document.getElementById('modal-sub');
if(winner==='w'){title.textContent='Skakmat';sub.textContent='Kamu menang melawan AI'}
else if(winner==='b'){title.textContent='Skakmat';sub.textContent='AI menang, coba lagi'}
else{title.textContent='Seri';sub.textContent='Tidak ada langkah legal (buntu)'}
modal.hidden=false;void modal.offsetWidth;modal.classList.add('is-open');
}
function hideModal(){modal.classList.remove('is-open');setTimeout(function(){modal.hidden=true},350)}
function resetBoard(){
hideModal();
state.board=initBoard();state.turn='w';state.selected=null;state.legalForSel=[];state.lastMove=null;state.over=false;state.winner=null;state.thinking=false;
render();
}
document.getElementById('reset').addEventListener('click',resetBoard);
document.getElementById('modal-retry').addEventListener('click',resetBoard);
document.getElementById('modal-backdrop').addEventListener('click',resetBoard);
buildBoard();buildLevels();resetBoard();
})();
</script>
</body>
` },
  { id: 'tab_4', tab_header: 'Snake', html: `<style>*{-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}</style>
<body style="margin:0;background:transparent;font-family:Arial,sans-serif;color:#eee;touch-action:manipulation">
<div style="width:100%;max-width:380px;margin:auto;padding:16px;box-sizing:border-box">
<div style="background:rgba(255,255,255,.06);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.15);border-radius:16px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,.35)">
<div style="padding:16px 18px;border-bottom:1px solid rgba(255,255,255,.12);display:flex;justify-content:space-between;align-items:center">
<div><div style="font-size:11px;letter-spacing:1.5px;color:rgba(255,255,255,.45)">FIKZZ ARCADE</div><div style="font-size:20px;font-weight:bold;color:#fff">Snake</div></div>
<div style="text-align:right"><div id="score" style="font-size:18px;font-weight:bold;color:#fff;text-shadow:0 0 10px rgba(34,197,94,.85)">0</div><div id="best" style="font-size:10px;color:rgba(255,255,255,.4);margin-top:2px">BEST 0</div></div>
</div>
<div style="padding:16px">
<div style="position:relative;width:100%;aspect-ratio:1;border-radius:12px;overflow:hidden;background:rgba(0,0,0,.28);border:1px solid rgba(255,255,255,.1)">
<canvas id="game" width="320" height="320" style="width:100%;height:100%;display:block"></canvas>
<div id="endOverlay" style="position:absolute;inset:0;background:rgba(10,10,15,.75);display:none;align-items:center;justify-content:center;flex-direction:column;gap:6px;text-align:center">
<div style="font-size:20px;font-weight:bold;color:#fff">Game Over</div>
<div id="endScore" style="font-size:12px;color:rgba(255,255,255,.6)">Skor 0</div>
<div style="font-size:11px;color:rgba(255,255,255,.4);margin-top:4px">Tap untuk main lagi</div>
</div>
</div>
<div id="status" style="text-align:center;margin-top:10px;font-size:12px;color:rgba(255,255,255,.55)">Pakai tombol buat gerak</div>
<div style="display:flex;flex-direction:column;align-items:center;gap:6px;margin-top:14px">
<button id="btnUp" style="width:56px;height:44px;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:rgba(255,255,255,.07);color:#fff;font-size:18px">▲</button>
<div style="display:flex;gap:6px">
<button id="btnLeft" style="width:56px;height:44px;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:rgba(255,255,255,.07);color:#fff;font-size:18px">◀</button>
<button id="btnDown" style="width:56px;height:44px;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:rgba(255,255,255,.07);color:#fff;font-size:18px">▼</button>
<button id="btnRight" style="width:56px;height:44px;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:rgba(255,255,255,.07);color:#fff;font-size:18px">▶</button>
</div>
</div>
</div></div></div>
<script>
(function(){
var c=document.getElementById('game'),x=c.getContext('2d');
var scoreEl=document.getElementById('score'),bestEl=document.getElementById('best'),statusEl=document.getElementById('status'),endOverlay=document.getElementById('endOverlay'),endScore=document.getElementById('endScore');
var COLS=16,ROWS=16,CELL=c.width/COLS;
var snake,dir,pendingDir,food,score,best,over,stepTimer,speed,runT;

function loadBest(){try{var v=localStorage.getItem('snake_best');return v?parseInt(v,10):0}catch(e){return 0}}
function saveBest(v){try{localStorage.setItem('snake_best',String(Math.floor(v)))}catch(e){}}
best=loadBest();

function randCell(){return {x:Math.floor(Math.random()*COLS),y:Math.floor(Math.random()*ROWS)}}
function placeFood(){
var f;
do{f=randCell()}while(snake.some(function(s){return s.x===f.x&&s.y===f.y}));
food=f;
}
function reset(){
snake=[{x:7,y:8},{x:6,y:8},{x:5,y:8}];
dir={x:1,y:0};pendingDir={x:1,y:0};
score=0;over=false;stepTimer=0;speed=9;runT=0;
placeFood();
endOverlay.style.display='none';
statusEl.textContent='Pakai tombol buat gerak';
bestEl.textContent='BEST '+best;
scoreEl.textContent='0';
}
function setDir(nx,ny){
if(over){reset();return}
if(dir.x===-nx&&dir.y===-ny)return;
pendingDir={x:nx,y:ny};
}
function step(){
dir=pendingDir;
var head={x:snake[0].x+dir.x,y:snake[0].y+dir.y};
if(head.x<0||head.y<0||head.x>=COLS||head.y>=ROWS||snake.some(function(s){return s.x===head.x&&s.y===head.y})){
over=true;
if(score>best){best=score;saveBest(best)}
endScore.textContent='Skor '+score+(score>=best?' · Rekor baru!':'');
endOverlay.style.display='flex';
return;
}
snake.unshift(head);
if(head.x===food.x&&head.y===food.y){
score++;
scoreEl.textContent=String(score);
if(score>best){best=score;bestEl.textContent='BEST '+best}
speed=Math.min(18,9+score*0.35);
placeFood();
}else{
snake.pop();
}
}
function draw(){
x.clearRect(0,0,c.width,c.height);
x.fillStyle='rgba(255,255,255,.03)';
for(var gy=0;gy<ROWS;gy++)for(var gx=0;gx<COLS;gx++){if((gx+gy)%2===0)x.fillRect(gx*CELL,gy*CELL,CELL,CELL)}
x.save();
x.shadowColor='rgba(246,201,69,.7)';x.shadowBlur=8;
x.fillStyle='#f6c945';
x.beginPath();
var pulse=2+Math.sin(runT*.12)*1.5;
x.arc(food.x*CELL+CELL/2,food.y*CELL+CELL/2,CELL/2-2+pulse*.15,0,7);
x.fill();
x.restore();
for(var i=snake.length-1;i>=0;i--){
var s=snake[i];
var t=i/Math.max(1,snake.length-1);
var g=Math.round(197-60*t);
x.fillStyle=i===0?'#4ade80':'rgb(34,'+g+',94)';
x.save();
if(i===0){x.shadowColor='rgba(74,222,128,.6)';x.shadowBlur=6}
x.beginPath();
var r=(CELL/2-1.5);
roundRect(x,s.x*CELL+1,s.y*CELL+1,CELL-2,CELL-2,6);
x.fill();
x.restore();
}
if(over){
x.fillStyle='rgba(10,10,15,.0)';
}
}
function roundRect(ctx,px,py,w,h,r){
ctx.beginPath();
ctx.moveTo(px+r,py);
ctx.arcTo(px+w,py,px+w,py+h,r);
ctx.arcTo(px+w,py+h,px,py+h,r);
ctx.arcTo(px,py+h,px,py,r);
ctx.arcTo(px,py,px+w,py,r);
ctx.closePath();
}
var last=0;
function loop(t){
if(!last)last=t;
var dt=Math.min((t-last)/16.67,3);
last=t;runT+=dt;
if(!over){
stepTimer+=dt;
var interval=60/speed;
if(stepTimer>=interval){stepTimer=0;step()}
}
draw();
requestAnimationFrame(loop);
}
function bind(id,nx,ny){
var b=document.getElementById(id);
var go=function(e){e.preventDefault();setDir(nx,ny)};
b.addEventListener('pointerdown',go);
}
bind('btnUp',0,-1);bind('btnDown',0,1);bind('btnLeft',-1,0);bind('btnRight',1,0);
window.addEventListener('keydown',function(e){
var k=e.key.toLowerCase();
if(k==='arrowup'||k==='w'){e.preventDefault();setDir(0,-1)}
else if(k==='arrowdown'||k==='s'){e.preventDefault();setDir(0,1)}
else if(k==='arrowleft'||k==='a'){e.preventDefault();setDir(-1,0)}
else if(k==='arrowright'||k==='d'){e.preventDefault();setDir(1,0)}
});
endOverlay.addEventListener('click',reset);
reset();
requestAnimationFrame(loop);
})();
</script>
</div></body>
` },
  { id: 'tab_5', tab_header: 'Guitar Hero', html: `<style>*{-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}</style>
<body style="margin:0;background:transparent;font-family:Arial,sans-serif;color:#eee;touch-action:manipulation">
<div style="width:100%;max-width:380px;margin:auto;padding:16px;box-sizing:border-box">
<div style="background:rgba(255,255,255,.06);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.15);border-radius:16px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,.35)">
<div style="padding:16px 18px;border-bottom:1px solid rgba(255,255,255,.12);display:flex;justify-content:space-between;align-items:center">
<div><div style="font-size:11px;letter-spacing:1.5px;color:rgba(255,255,255,.45)">FIKZZ RHYTHM</div><div style="font-size:20px;font-weight:bold;color:#fff">Guitar Hero</div></div>
<div style="text-align:right"><div id="score" style="font-size:18px;font-weight:bold;color:#fff;text-shadow:0 0 10px rgba(139,92,246,.85)">0</div><div id="combo" style="font-size:10px;color:rgba(255,255,255,.4);margin-top:2px">KOMBO 0</div></div>
</div>
<div style="padding:16px">
<div style="position:relative;width:100%;aspect-ratio:2/3;max-height:420px;border-radius:12px;overflow:hidden;background:rgba(0,0,0,.32);border:1px solid rgba(255,255,255,.1)">
<canvas id="game" width="320" height="480" style="width:100%;height:100%;display:block"></canvas>
<div id="feedback" style="position:absolute;top:38%;left:0;right:0;text-align:center;font-size:22px;font-weight:800;opacity:0;pointer-events:none;text-shadow:0 2px 8px rgba(0,0,0,.6)">PERFECT</div>
<div id="endOverlay" style="position:absolute;inset:0;background:rgba(10,10,15,.8);display:none;align-items:center;justify-content:center;flex-direction:column;gap:5px;text-align:center;padding:20px">
<div style="font-size:20px;font-weight:bold;color:#fff">Selesai!</div>
<div id="endScore" style="font-size:13px;color:rgba(255,255,255,.7)">Skor 0</div>
<div id="endCombo" style="font-size:12px;color:rgba(255,255,255,.5)">Kombo maks 0</div>
<div id="endAcc" style="font-size:12px;color:rgba(255,255,255,.5)">Akurasi 0%</div>
<div style="font-size:11px;color:rgba(255,255,255,.4);margin-top:6px">Tap untuk main lagi</div>
</div>
</div>
<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px">
<button id="fret0" data-lane="0" style="height:52px;border-radius:12px;border:1px solid rgba(34,211,238,.5);background:rgba(34,211,238,.16);color:#22d3ee;font-size:18px;font-weight:bold">●</button>
<button id="fret1" data-lane="1" style="height:52px;border-radius:12px;border:1px solid rgba(246,201,69,.5);background:rgba(246,201,69,.16);color:#f6c945;font-size:18px;font-weight:bold">●</button>
<button id="fret2" data-lane="2" style="height:52px;border-radius:12px;border:1px solid rgba(236,72,153,.5);background:rgba(236,72,153,.16);color:#ec4899;font-size:18px;font-weight:bold">●</button>
<button id="fret3" data-lane="3" style="height:52px;border-radius:12px;border:1px solid rgba(139,92,246,.5);background:rgba(139,92,246,.16);color:#8b5cf6;font-size:18px;font-weight:bold">●</button>
</div>
</div></div></div>
<script>
(function(){
var c=document.getElementById('game'),x=c.getContext('2d');
var scoreEl=document.getElementById('score'),comboEl=document.getElementById('combo'),feedbackEl=document.getElementById('feedback');
var endOverlay=document.getElementById('endOverlay'),endScore=document.getElementById('endScore'),endCombo=document.getElementById('endCombo'),endAcc=document.getElementById('endAcc');
var W=c.width,H=c.height,LANES=4,LANE_W=W/LANES;
var COLORS=['#22d3ee','#f6c945','#ec4899','#8b5cf6'];
var HIT_Y=H*0.82,NOTE_H=26,PERFECT_TOL=14,GOOD_TOL=30,MISS_Y=HIT_Y+42;
var notes,score,combo,maxCombo,perfectC,goodC,missC,spawned,SPAWN_CAP,spawnTimer,over,runT,fbTimer,particles;

function reset(){
notes=[];score=0;combo=0;maxCombo=0;perfectC=0;goodC=0;missC=0;spawned=0;SPAWN_CAP=40;spawnTimer=40;over=false;runT=0;fbTimer=0;particles=[];
endOverlay.style.display='none';
scoreEl.textContent='0';comboEl.textContent='KOMBO 0';
}
function burst(px,py,col){for(var i=0;i<10;i++)particles.push({x:px,y:py,vx:(Math.random()-.5)*4,vy:-Math.random()*3-1,life:1,col:col})}
function spawnNote(){
var lane=Math.floor(Math.random()*LANES);
notes.push({lane:lane,y:-NOTE_H,hit:false});
spawned++;
var minGap=Math.max(30,58-spawned*0.4);
spawnTimer=minGap+Math.random()*22;
}
function showFeedback(text,col){
feedbackEl.textContent=text;
feedbackEl.style.color=col;
feedbackEl.style.opacity='1';
feedbackEl.style.transform='scale(1.15)';
fbTimer=26;
}
function attemptHit(lane){
if(over)return;
var best=null,bestDist=Infinity;
for(var i=0;i<notes.length;i++){
var n=notes[i];
if(n.lane!==lane||n.hit)continue;
var d=Math.abs(n.y-HIT_Y);
if(d<=GOOD_TOL&&d<bestDist){best=n;bestDist=d}
}
if(!best)return;
best.hit=true;
var perfect=bestDist<=PERFECT_TOL;
if(perfect){score+=100+combo*2;perfectC++;showFeedback('PERFECT','#4ade80')}
else{score+=50+combo;goodC++;showFeedback('GOOD','#f6c945')}
combo++;if(combo>maxCombo)maxCombo=combo;
burst(lane*LANE_W+LANE_W/2,HIT_Y,COLORS[lane]);
scoreEl.textContent=String(score);
comboEl.textContent='KOMBO '+combo;
notes=notes.filter(function(n){return n!==best});
}
function checkEnd(){
if(spawned>=SPAWN_CAP&&notes.length===0&&!over){
over=true;
var totalJudged=perfectC+goodC+missC;
var acc=totalJudged?Math.round((perfectC+goodC)/totalJudged*100):0;
endScore.textContent='Skor '+score;
endCombo.textContent='Kombo maks '+maxCombo;
endAcc.textContent='Akurasi '+acc+'%';
endOverlay.style.display='flex';
}
}
function update(dt){
if(over)return;
runT+=dt;
if(spawned<SPAWN_CAP){
spawnTimer-=dt;
if(spawnTimer<=0)spawnNote();
}
for(var i=notes.length-1;i>=0;i--){
var n=notes[i];
n.y+=3.1*dt;
if(!n.hit&&n.y>MISS_Y){
combo=0;missC++;
comboEl.textContent='KOMBO 0';
showFeedback('MISS','#f87171');
notes.splice(i,1);
}
}
particles.forEach(function(p){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=0.15*dt;p.life-=0.045*dt});
particles=particles.filter(function(p){return p.life>0});
if(fbTimer>0){fbTimer-=dt;if(fbTimer<=0)feedbackEl.style.opacity='0'}
checkEnd();
}
function draw(){
x.clearRect(0,0,W,H);
for(var l=0;l<LANES;l++){
x.fillStyle=l%2===0?'rgba(255,255,255,.02)':'rgba(255,255,255,.05)';
x.fillRect(l*LANE_W,0,LANE_W,H);
}
x.save();
x.shadowColor='rgba(255,255,255,.5)';x.shadowBlur=6;
x.fillStyle='rgba(255,255,255,.55)';
x.fillRect(0,HIT_Y-2,W,4);
x.restore();
notes.forEach(function(n){
if(n.hit)return;
var col=COLORS[n.lane];
x.save();
x.shadowColor=col;x.shadowBlur=10;
x.fillStyle=col;
var px=n.lane*LANE_W+8,pw=LANE_W-16;
roundRect(x,px,n.y-NOTE_H/2,pw,NOTE_H,7);
x.fill();
x.restore();
});
particles.forEach(function(p){
x.fillStyle='rgba('+hexToRgb(p.col)+','+Math.max(p.life,0)+')';
x.beginPath();x.arc(p.x,p.y,3,0,7);x.fill();
});
}
function hexToRgb(hex){
var v=parseInt(hex.slice(1),16);
return [(v>>16)&255,(v>>8)&255,v&255].join(',');
}
function roundRect(ctx,px,py,w,h,r){
ctx.beginPath();
ctx.moveTo(px+r,py);
ctx.arcTo(px+w,py,px+w,py+h,r);
ctx.arcTo(px+w,py+h,px,py+h,r);
ctx.arcTo(px,py+h,px,py,r);
ctx.arcTo(px,py,px+w,py,r);
ctx.closePath();
}
var last=0;
function loop(t){
if(!last)last=t;
var dt=Math.min((t-last)/16.67,2.5);
last=t;
update(dt);
draw();
requestAnimationFrame(loop);
}
[0,1,2,3].forEach(function(lane){
var b=document.getElementById('fret'+lane);
b.addEventListener('pointerdown',function(e){
e.preventDefault();
b.style.transform='scale(.92)';
attemptHit(lane);
});
b.addEventListener('pointerup',function(){b.style.transform='scale(1)'});
b.addEventListener('pointerleave',function(){b.style.transform='scale(1)'});
});
window.addEventListener('keydown',function(e){
var map={'d':0,'f':1,'j':2,'k':3};
var lane=map[e.key.toLowerCase()];
if(lane!==undefined){e.preventDefault();attemptHit(lane)}
});
endOverlay.addEventListener('click',reset);
reset();
requestAnimationFrame(loop);
})();
</script>
</div></body>
` },
];

function makeSheets() {
  return {
    __typename: 'FOAIDNixelButtonSheets',
    tabs: GAME_TABS.map(tab => ({
      id: tab.id,
      tab_header: tab.tab_header,
      sections: [{
        __typename: 'GenAIUnifiedResponseSection',
        view_model: {
          __typename: 'GenAISingleLayoutViewModel',
          primitive: {
            __typename: 'GenAIaeacdsnwHtmlPrimitive',
            payload: tab.html,
            url: 'https://nixel.dev',
            trusted_sources: ['nixel.dev'],
          },
        },
        step_entries: [],
      }],
    })),
  };
}

class GameAIRich extends AIRich {
  async build(jid, options = {}) {
    const msg = await super.build(jid, options);
    const rich = msg?.message?.botForwardedMessage?.message?.richResponseMessage;
    if (!rich?.unifiedResponse?.data) throw new Error('AIRich unifiedResponse tidak ditemukan');

    const data = JSON.parse(Buffer.from(rich.unifiedResponse.data, 'base64').toString('utf8'));
    data.embedded_screens = [{ title: 'Preview', content: [makeSheets()] }];
    rich.unifiedResponse.data = Buffer.from(JSON.stringify(data)).toString('base64');
    return msg;
  }
}

const pluginConfig = {
  name: 'allgame',
  alias: ['gameall'],
  category: 'game',
  description: 'Game Center Fikzz: Dino Runner, Tic-Tac-Toe, Mini Doom, Catur Pro, Snake, dan Guitar Hero.',
  usage: '.allgame',
  example: '.allgame',
  cooldown: 5,
  isEnabled: true,
};

async function handler(m, { sock }) {
  const rich = new GameAIRich(sock)
    .setTitle('Fikzz • All Game')
    .addText('🎮 Pilih game dan mulai bermain.');

  await rich.send(m.chat, {
    quoted: m,
    forwarded: true,
    notification: false,
    includesUnifiedResponse: true,
    includesSubmessages: true,
  });
}

export { pluginConfig as config, handler };
