import MB from '../../src/lib/MB.js';

const { AIRich } = MB;

const pluginConfig = {
    name: 'snake',
    alias: ['snake', 'ular'],
    category: 'game',
    description: 'Game Snake Interaktif dengan Layout Keyboard Fisik & Auto-Restart',
    usage: '.snake',
    cooldown: 5,
    isEnabled: true
};

const HTML_SNAKE = `<style>
@import url('https://fonts.googleapis.com/css2?family=Rajdhani:wght@700&display=swap');
* { 
  box-sizing: border-box; margin: 0; padding: 0; 
  -webkit-tap-highlight-color: transparent !important; 
  outline: none;
}
body { 
  background: #0b0e14; color: #e1e2e6; font-family: 'Rajdhani', sans-serif; 
  display: flex; flex-direction: column; align-items: center; padding: 4px; 
  touch-action: manipulation; user-select: none; 
}

.wrapper { 
  width: 100%; max-width: 360px; 
  background: linear-gradient(145deg, #181c25, #0b0e14); 
  border: 1px solid #2a3143; border-radius: 12px; padding: 10px; 
  box-shadow: 0 10px 25px rgba(0,0,0,0.8); display: flex; flex-direction: column; align-items: center; 
}

.top-info { display: flex; justify-content: space-between; width: 100%; margin-bottom: 6px; gap: 4px; }
.stat-box { background: #12151c; border: 1px solid #262c3b; border-radius: 6px; padding: 4px; text-align: center; flex: 1; box-shadow: inset 0 2px 4px rgba(0,0,0,0.5); }
.stat-label { font-size: 9px; color: #5a6b8c; text-transform: uppercase; font-weight: bold; }
.stat-val { font-size: 16px; color: #ffcc00; font-weight: bold; text-shadow: 1px 1px 0 #000; }

.sub-info { display: flex; justify-content: space-between; width: 100%; font-size: 11px; color: #8a92a1; margin-bottom: 8px; font-weight: bold; padding: 0 2px; }

/* LAYAR PERSEGI PANJANG (18 Kolom x 26 Baris - Ular kecil & rapi) */
.board-container { 
  width: 100%; aspect-ratio: 18 / 26; 
  background: #05070a; border: 2px solid #323a4d; border-radius: 8px; 
  padding: 3px; box-shadow: 0 4px 10px rgba(0,0,0,0.5); 
}
.board { 
  display: grid; 
  grid-template-columns: repeat(18, 1fr); 
  grid-template-rows: repeat(26, 1fr); 
  gap: 1px; background: #1a1f2b; width: 100%; height: 100%;
}
.cell { width: 100%; height: 100%; background: #05070a; border-radius: 1.5px; }

/* KEPALA & MATA ULAR */
.cell.head {
  position: relative;
}
.cell.head::before, .cell.head::after {
  content: ''; position: absolute;
  background: #fff; width: 2.5px; height: 2.5px;
  border-radius: 50%; box-shadow: inset 1px 1px 2px rgba(0,0,0,0.8);
}
.cell.head.up::before { top: 1.5px; left: 1.5px; }
.cell.head.up::after { top: 1.5px; right: 1.5px; }
.cell.head.down::before { bottom: 1.5px; left: 1.5px; }
.cell.head.down::after { bottom: 1.5px; right: 1.5px; }
.cell.head.left::before { top: 1.5px; left: 1.5px; }
.cell.head.left::after { bottom: 1.5px; left: 1.5px; }
.cell.head.right::before { top: 1.5px; right: 1.5px; }
.cell.head.right::after { bottom: 1.5px; right: 1.5px; }

.cell.food { 
  background: #ff1744; 
  box-shadow: 0 0 5px #ff1744, inset 0 0 2px rgba(255,255,255,0.6); 
  border-radius: 50%; 
  animation: pulse 1s infinite alternate;
}
@keyframes pulse { 0% { transform: scale(0.85); opacity: 0.8; } 100% { transform: scale(1.1); opacity: 1; } }

/* LAYOUT KONTROL KEYBOARD FISIK & ACTION BUTTONS */
.controls-wrapper {
  width: 100%; display: flex; flex-direction: column;
  align-items: center; margin-top: 10px; gap: 6px;
}

.control-row {
  display: flex;
  gap: 5px;
  justify-content: center;
  align-items: center;
  width: 100%;
}

.btn-ctrl { 
  background: linear-gradient(180deg, #323a4d, #202635); 
  border: 1px solid #4a5570; color: #fff; font-size: 18px; font-weight: bold; 
  width: 50px; height: 42px; border-radius: 8px;
  cursor: pointer; display: flex; align-items: center; justify-content: center; 
  box-shadow: 0 4px 0 #0d1017, inset 0 1px 1px rgba(255,255,255,0.1); 
  transition: transform 0.04s ease, box-shadow 0.04s ease;
}
.btn-ctrl:active { transform: translateY(4px); box-shadow: 0 0 0 #0d1017; background: #202635; }

.btn-action {
  flex: 1;
  background: linear-gradient(180deg, #2a3143, #1a1f2b); 
  border: 1px solid #3a445d; border-radius: 8px; 
  color: #a0a6b5; height: 42px; font-size: 11px; font-weight: bold; 
  cursor: pointer; display: flex; align-items: center; justify-content: center;
  box-shadow: 0 4px 0 #0d1017; text-transform: uppercase; 
  transition: transform 0.04s ease;
}
.btn-action:active { transform: translateY(4px); box-shadow: 0 0 0 #0d1017; }
.btn-action.pause-active { background: linear-gradient(180deg, #d32f2f, #b71c1c); border-color: #ff5252; color: #fff; }
</style>

<style id="dynamicSnakeStyle"></style>

<div class="wrapper">
  <div class="top-info">
    <div class="stat-box"><div class="stat-label">SKOR</div><div class="stat-val" id="score">0</div></div>
    <div class="stat-box"><div class="stat-label">MAKANAN</div><div class="stat-val" id="eaten">0</div></div>
    <div class="stat-box"><div class="stat-label">LEVEL</div><div class="stat-val" id="level">1</div></div>
  </div>

  <div class="sub-info">
    <div>PANJANG: <span id="lenTxt">3</span></div>
    <div id="targetTxt">TARGET: 10</div>
  </div>

  <div class="board-container">
    <div class="board" id="board"></div>
  </div>

  <div class="controls-wrapper">
    <!-- ATAS DI TENGAH -->
    <button class="btn-ctrl" ontouchstart="setDir(0,-1)" onmousedown="setDir(0,-1)">▲</button>
    
    <!-- BARIS BAWAH: ULANGI, KIRI, BAWAH, KANAN, STOP/LANJUT -->
    <div class="control-row">
      <button class="btn-action" onclick="initGame()">ULANGI</button>
      <button class="btn-ctrl" ontouchstart="setDir(-1,0)" onmousedown="setDir(-1,0)">◀</button>
      <button class="btn-ctrl" ontouchstart="setDir(0,1)" onmousedown="setDir(0,1)">▼</button>
      <button class="btn-ctrl" ontouchstart="setDir(1,0)" onmousedown="setDir(1,0)">▶</button>
      <button class="btn-action" onclick="togglePause()" id="pauseBtn">PAUSE</button>
    </div>
  </div>
</div>

<script>
const boardEl = document.getElementById('board');
const scoreEl = document.getElementById('score'), eatenEl = document.getElementById('eaten'), levelEl = document.getElementById('level');
const lenTxt = document.getElementById('lenTxt'), targetTxt = document.getElementById('targetTxt');
const pauseBtn = document.getElementById('pauseBtn');
const dynStyle = document.getElementById('dynamicSnakeStyle');

const COLS = 18, ROWS = 26;

let gridCells = [];
let snake = [], dir = {x:1,y:0}, nextDir = {x:1,y:0}, food = null;
let score = 0, eaten = 0, level = 1, isPaused = false, gameOver = false, tickMs = 170, loopTimer = null, audioCtx = null;
let headDirClass = 'right';
let growthPending = 0;

function setupGrid() {
    boardEl.innerHTML = '';
    gridCells = [];
    for(let i = 0; i < ROWS * COLS; i++){
        let cell = document.createElement('div');
        cell.className = 'cell';
        boardEl.appendChild(cell);
        gridCells.push(cell);
    }
}

function getAudio(){ if(!audioCtx) audioCtx = new (window.AudioContext||window.webkitAudioContext)(); if(audioCtx.state === 'suspended') audioCtx.resume(); return audioCtx; }

function playSound(f,d,t='square'){ 
  try { 
    let ctx=getAudio(), o=ctx.createOscillator(), g=ctx.createGain(); 
    o.type=t; o.frequency.value=f; 
    g.gain.setValueAtTime(0.04, ctx.currentTime); 
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime+d); 
    o.connect(g); g.connect(ctx.destination); 
    o.start(); o.stop(ctx.currentTime+d); 
  } catch(e){} 
}

function playEatSound(){ 
  try { 
    let ctx=getAudio(), o=ctx.createOscillator(), g=ctx.createGain(); 
    o.type = 'sine'; 
    o.frequency.setValueAtTime(500, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(1400, ctx.currentTime + 0.07); 
    g.gain.setValueAtTime(0.12, ctx.currentTime); 
    g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.07); 
    o.connect(g); g.connect(ctx.destination); 
    o.start(); o.stop(ctx.currentTime + 0.07); 
  } catch(e){} 
}

function initGame(){
    const hue = Math.floor(Math.random() * 360);
    dynStyle.innerHTML = \`
      .cell.head { background: hsl(\${hue}, 100%, 55%); box-shadow: 0 0 5px hsl(\${hue}, 100%, 55%), inset 0 0 3px rgba(255,255,255,0.8); border-radius: 50%; z-index: 2; }
      .cell.body { background: hsl(\${hue}, 80%, 40%); box-shadow: inset 0 0 2px rgba(255,255,255,0.3); border-radius: 4px; }
    \`;

    snake = [ {x:8,y:13}, {x:7,y:13}, {x:6,y:13} ];
    dir = {x:1,y:0}; nextDir = {x:1,y:0}; headDirClass = 'right';
    score = 0; eaten = 0; level = 1; isPaused = false; gameOver = false; tickMs = 170; growthPending = 0;
    scoreEl.innerText = score; eatenEl.innerText = eaten; levelEl.innerText = level;
    lenTxt.innerText = snake.length; targetTxt.innerText = 'TARGET: 10';
    pauseBtn.innerText = 'PAUSE'; pauseBtn.classList.remove('pause-active');
    
    if(gridCells.length === 0) setupGrid();
    spawnFood();
    if(loopTimer) clearInterval(loopTimer);
    loopTimer = setInterval(gameLoop, tickMs);
    draw();
}

function spawnFood(){
    let pos;
    do { pos = { x: Math.floor(Math.random()*COLS), y: Math.floor(Math.random()*ROWS) };
    } while(snake.some(s => s.x === pos.x && s.y === pos.y));
    food = pos;
}

function setDir(x, y){
    event.preventDefault();
    if(isPaused || gameOver) return;
    if(dir.x === -x && dir.y === -y) return;
    nextDir = {x, y};
    
    if(x === 0 && y === -1) headDirClass = 'up';
    else if(x === 0 && y === 1) headDirClass = 'down';
    else if(x === -1 && y === 0) headDirClass = 'left';
    else if(x === 1 && y === 0) headDirClass = 'right';

    playSound(260, 0.02);
}

function gameLoop(){
    if(isPaused || gameOver) return;
    dir = nextDir;
    let head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

    if(head.x < 0) head.x = COLS - 1;
    else if(head.x >= COLS) head.x = 0;
    if(head.y < 0) head.y = ROWS - 1;
    else if(head.y >= ROWS) head.y = 0;

    if(snake.some(s => s.x === head.x && s.y === head.y)){
        gameOver = true; clearInterval(loopTimer); playSound(100, 0.3, 'sawtooth');
        alert('GAME OVER! SCORE: ' + score);
        initGame(); // Otomatis reset & restart normal speed setelah klik OK
        return;
    }

    snake.unshift(head);
    
    if(head.x === food.x && head.y === food.y){
        eaten++; score += 10 * level;
        playEatSound();
        growthPending += 3; 
        scoreEl.innerText = score; eatenEl.innerText = eaten; lenTxt.innerText = snake.length + growthPending;

        if(eaten % 5 === 0){
            level++; levelEl.innerText = level; tickMs = Math.max(70, tickMs - 12);
            clearInterval(loopTimer); loopTimer = setInterval(gameLoop, tickMs);
            playSound(850, 0.12, 'triangle');
        }
        targetTxt.innerText = 'TARGET: ' + (Math.ceil((eaten+1)/5) * 5);
        spawnFood();
    } else {
        if(growthPending > 0){
            growthPending--;
        } else {
            snake.pop();
        }
        lenTxt.innerText = snake.length;
    }
    draw();
}

function togglePause(){
    if(gameOver) return;
    isPaused = !isPaused;
    if(isPaused){
        pauseBtn.innerText = 'RESUME'; pauseBtn.classList.add('pause-active');
    } else {
        pauseBtn.innerText = 'PAUSE'; pauseBtn.classList.remove('pause-active');
    }
}

function draw(){
    for(let i=0; i<gridCells.length; i++) gridCells[i].className = 'cell';
    
    if(food) gridCells[food.y * COLS + food.x].className = 'cell food';
    
    for(let i=1; i<snake.length; i++) {
        gridCells[snake[i].y * COLS + snake[i].x].className = 'cell body';
    }
    
    if(snake.length > 0) {
        let hCls = 'cell head ' + headDirClass;
        gridCells[snake[0].y * COLS + snake[0].x].className = hCls;
    }
}

initGame();
</script>`;

async function handler(m, { sock, config }) {
    await m.react('⏳');

    const botName = config?.bot?.name || 'Bot Games';

    const rich = new AIRich(sock)
        .setTitle('🐍 Snake Arcade Arena')
        .setFooter(botName);

    try {
        await rich.send(m.chat, { quoted: m });
        await new Promise(r => setTimeout(r, 400));

        rich.addSection({
            view_model: {
                __typename: 'GenAISingleLayoutViewModel',
                primitive: {
                    __typename: 'GenAIaeacdsnwHtmlPrimitive',
                    trusted_sources: ['whatsapp.com'],
                    payload: HTML_SNAKE
                }
            }
        });

        await rich.sendEdit();
        await m.react('🐍');
    } catch (e) {
        m.reply(`❌ *Gagal memuat Snake:* ${e.message}`);
    }
}

export { pluginConfig as config, handler };