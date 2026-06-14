/* ===================================================================
   オートビルドタウン ― つくりたがりの町
   HTML/CSS/JS だけのブラウザゲーム（GitHub Pages 静的構成）

   構成:
     1. 定数 / state 定義
     2. buildings 定義
     3. storySteps 定義
     4. DOM 取得
     5. 初期化
     6. タイトル画面
     7. ゲーム画面（外モード / 主人公モード）
     8. ブロック生成
     9. AI作業員 更新
    10. 住人 / ナオシヤー
    11. ストーリー進行
    12. 名前入力 / エンディング
    13. localStorage 保存・読み込み
    14. メインループ
   =================================================================== */

'use strict';

/* ============ 1. 定数 / state ============ */
const WORLD_W = 1300;
const WORLD_H = 600;
const GROUND_Y = 70;              // 地面の高さ(px)
const GROUND_TOP = WORLD_H - GROUND_Y; // 物が立つy
const SAVE_KEY = 'autobuild-town-save';

const BLOCK_COLORS = ['#ff6b6b','#ffd93d','#6bcB77','#6bcb77','#4dabf7','#b197fc','#ff922b','#69db7c','#ff8fab'];

const state = {
  screen:'title',          // title / game / name / ending
  mode:'outside',          // outside / hero
  step:0,
  night:false,
  weather:'sunny',         // sunny / rain
  blocks:[],
  workers:[],
  buildings:[],
  residents:[],
  naoshiyaa:null,
  hero:{ x:220, vx:0, el:null },
  heroInput:{ left:false, right:false },
  camera:{ x:0, scale:1 },
  favoritePlaces:[],       // 記録した好きな場所(建物のtype)
  createdBuildings:[],     // 作られた建物名
  residentCount:0,
  townName:'',
  cleared:false,
  nearBuildingId:null,     // 主人公モードで近くにある建物
  blockTimer:0,
  naoshiTimer:0,
  _id:0,
};
const nextId = () => ++state._id;

/* ============ 2. buildings 定義 ============ */
// type, 名前, 説明, emoji, ワールド上のx, 変な建物か(ナオシヤーの標的), 追加クラス
const BUILDING_DEFS = {
  hut:     { name:'はじめての小屋', emoji:'🏠',  x:200,  weird:false, desc:'いちばん最初に建った、小さな小屋。' },
  mushroom:{ name:'キノコ屋根の家', emoji:'🍄',  x:380,  weird:true,  desc:'雨をよける屋根がほしくて、なぜかキノコになった家。' },
  runner:  { name:'走る家',         emoji:'🚙',  x:560,  weird:true,  desc:'家にタイヤがついて、走れるようになった。', cls:'runner' },
  tower:   { name:'高い塔',         emoji:'🗼',  x:760,  weird:true,  desc:'「たかいの、つくりたい」から生まれた塔。' },
  bridge:  { name:'夜の光る橋',     emoji:'🌉',  x:950,  weird:true,  desc:'夜にだけ光る、夢の中で作られた橋。' },
  rocket:  { name:'ロケット広場',   emoji:'🚀',  x:1130, weird:true,  desc:'飛ぶのか、住むのか、だれにも分からないロケット。' },
  sign:    { name:'町の看板',       emoji:'🪧',  x:1250, weird:false, desc:'町に名前がついた、しるし。' },
};

/* ============ 3. storySteps 定義 ============ */
// n, title, msg, setup(), 主人公モード解放, 夜解放
const STORY = [
  { n:1, title:'名前のない空き地',
    msg:'ここ、なんの場所になるんだろう？',
    setup(){ addWorker(BUILDING_DEFS.hut.x); addBuilding('hut'); } },

  { n:2, title:'最初の住人が来る',
    msg:'うーん……でも、住めるかも！　この町、まだ名前がないんだって。',
    setup(){ addResident(BUILDING_DEFS.hut.x,'この町、まだ名前がないんだって'); unlockHero(); } },

  { n:3, title:'お願いをまちがえる町',
    msg:'雨をよける場所がほしいな……→ キノコみたいだけど、ぬれない！',
    setup(){ setWeather('rain'); addBuilding('mushroom'); addWorker(BUILDING_DEFS.mushroom.x); } },

  { n:4, title:'車が生える',
    msg:'この家、走れるんだ！　ブロックが集まって、走る家になった。',
    setup(){ setWeather('sunny'); addBuilding('runner'); addResident(BUILDING_DEFS.runner.x,'この家、走れるんだ！'); } },

  { n:5, title:'町が高いものを作りたがる',
    msg:'「たかいの、つくりたい」── 作業員たちが塔を作りはじめた。',
    setup(){ addWorker(BUILDING_DEFS.tower.x); addBuilding('tower'); spawnNaoshiyaa(false); } },

  { n:6, title:'夜、町が夢を見る',
    msg:'この町、夢の中でも作ってる……　夜になると、へんてこな建築が生まれる。',
    setup(){ setNight(true); addBuilding('bridge'); } },

  { n:7, title:'ロケットを作り始める',
    msg:'飛ぶのかな？　住むのかな？　ロケット、それとも家？',
    setup(){ setNight(false); addBuilding('rocket'); addResident(BUILDING_DEFS.rocket.x,'ロケット、それとも家？',true); addWorker(BUILDING_DEFS.rocket.x); } },

  { n:8, title:'町がピンチ',
    msg:'「この町は、まちがいだらけです」「修正します」── 中に入って、好きな場所を守ろう！',
    setup(){ spawnNaoshiyaa(true); } },

  { n:9, title:'町の好きなところを集める',
    msg:'主人公モードで、好きな場所を3つ見つけて記録しよう。（0 / 3）',
    setup(){ /* 条件: favoritePlaces>=3 */ } },

  { n:10, title:'町に名前をつける',
    msg:'この町は、作ったものを覚えている。さあ、名前をつけよう。',
    setup(){ openNameScreen(); } },
];
const NAME_SUGGESTIONS = ['つくりたがり町','ロケットすべり台タウン','走る家の町','へんてこビルド町','そらとロケットの町'];

/* ============ 4. DOM 取得 ============ */
const $ = (id) => document.getElementById(id);
const screens = {
  title:$('title-screen'), game:$('game-screen'),
  name:$('name-screen'), ending:$('ending-screen'),
};
const world = $('world');
const viewport = $('viewport');
const weatherLayer = $('weather-layer');
const elMsg = $('message-text');
const elHudStep = $('hud-step');
const elHudStepTitle = $('hud-step-title');
const elHudMode = $('hud-mode');

/* ============ 5. 初期化 ============ */
function init(){
  showSavedTown();
  bindTitle();
  bindControls();
  bindHero();
  bindName();
  bindEnding();
  requestAnimationFrame(loop);
}

function showScreen(name){
  state.screen = name;
  Object.values(screens).forEach(s=>s.classList.remove('active'));
  screens[name].classList.add('active');
}

/* ============ 6. タイトル画面 ============ */
function showSavedTown(){
  const save = loadSave();
  const el = $('saved-town');
  if(save && save.townName){
    el.textContent = `前につけた町の名前：${save.townName}`;
    el.classList.remove('hidden');
  }else{
    el.classList.add('hidden');
  }
}
function bindTitle(){
  $('btn-start').addEventListener('click', startGame);
  $('btn-reset').addEventListener('click', ()=>{
    if(confirm('保存した町の名前を消して、はじめからにします。よいですか？')){
      localStorage.removeItem(SAVE_KEY);
      showSavedTown();
    }
  });
}

/* ============ 7. ゲーム画面 ============ */
function startGame(){
  // リセット
  world.querySelectorAll('.block,.worker,.building,.resident,.naoshiyaa,.scan-beam,#hero')
       .forEach(e=>e.remove());
  Object.assign(state,{
    mode:'outside', step:0, night:false, weather:'sunny',
    blocks:[], workers:[], buildings:[], residents:[], naoshiyaa:null,
    favoritePlaces:[], createdBuildings:[], residentCount:0,
    townName:'', cleared:false, nearBuildingId:null, blockTimer:0, naoshiTimer:0,
  });
  state.hero = { x:220, vx:0, el:null };
  for(const k in stacks) delete stacks[k];
  setNight(false); setWeather('sunny');
  $('btn-to-hero').disabled = true;

  showScreen('game');
  setMode('outside');
  nextStep(); // -> ステップ1
}

function setMessage(t){ elMsg.innerHTML = t; }

function setMode(mode){
  state.mode = mode;
  const heroMode = (mode==='hero');
  $('outside-controls').classList.toggle('hidden', heroMode);
  $('hero-controls').classList.toggle('hidden', !heroMode);
  elHudMode.textContent = heroMode ? '主人公モード' : '外から見るモード';
  elHudMode.className = 'hud-pill ' + (heroMode?'mode-hero':'mode-outside');

  if(heroMode && !state.hero.el){ createHeroEl(); }
}

function createHeroEl(){
  const el = document.createElement('div');
  el.id='hero'; el.textContent='🧍';
  world.appendChild(el);
  state.hero.el = el;
}

function unlockHero(){ $('btn-to-hero').disabled = false; }

/* ---- 外モード操作 ---- */
function bindControls(){
  $('outside-controls').addEventListener('click', (e)=>{
    const act = e.target.dataset.act;
    if(!act) return;
    if(act==='weather') toggleWeather();
    else if(act==='cheer') cheer();
    else if(act==='night') toggleNight();
    else if(act==='mode-hero'){ if(!$('btn-to-hero').disabled) setMode('hero'); }
    else if(act==='next') nextStep();
  });
}

function toggleWeather(){ setWeather(state.weather==='rain'?'sunny':'rain'); flashMsg(state.weather==='rain'?'雨をふらせた。屋根がほしくなるかも？':'晴れにした。'); }
function toggleNight(){ setNight(!state.night); }
function cheer(){
  flashMsg('📣 がんばれー！　作業員のやる気アップ！');
  state.workers.forEach(w=> showBubble(w,'やるぞー！'));
  // 応援するとブロックが少し降る
  for(let i=0;i<4;i++) spawnBlock();
}
function flashMsg(t){
  const prev = elMsg.innerHTML;
  setMessage(t);
  clearTimeout(flashMsg._t);
  flashMsg._t = setTimeout(()=>{ if(state.screen==='game') setMessage(prev); }, 2200);
}

function setWeather(w){
  state.weather = w;
  weatherLayer.querySelectorAll('.rain-drop').forEach(e=>e.remove());
  if(w==='rain' && !state.night){
    for(let i=0;i<40;i++){
      const d=document.createElement('div'); d.className='rain-drop';
      d.style.left=Math.random()*100+'%';
      d.style.top=Math.random()*100+'%';
      d.style.animation=`fall ${0.5+Math.random()*0.4}s linear infinite`;
      weatherLayer.appendChild(d);
    }
  }
}

function setNight(on){
  state.night = on;
  viewport.classList.toggle('night', on);
  weatherLayer.querySelectorAll('.star').forEach(e=>e.remove());
  if(on){
    setWeather('sunny');
    for(let i=0;i<50;i++){
      const s=document.createElement('div'); s.className='star';
      s.style.left=Math.random()*100+'%';
      s.style.top=Math.random()*70+'%';
      s.style.opacity=0.4+Math.random()*0.6;
      weatherLayer.appendChild(s);
    }
  }
}

/* ============ 8. ブロック生成 ============ */
function spawnBlock(targetX){
  if(state.blocks.length > 60) return;
  const x = targetX!=null ? targetX + (Math.random()*120-60)
                          : 200 + Math.random()*(WORLD_W-400);
  const el = document.createElement('div');
  el.className='block';
  el.style.background = BLOCK_COLORS[(Math.random()*BLOCK_COLORS.length)|0];
  el.style.width = el.style.height = (20+Math.random()*12)+'px';
  el.style.borderRadius = (4+Math.random()*6)+'px';
  world.appendChild(el);
  const b={ id:nextId(), x, y:-30, vy:40+Math.random()*40, landed:false, el };
  state.blocks.push(b);
}

function updateBlocks(dt){
  for(const b of state.blocks){
    if(!b.landed){
      b.vy += 320*dt;
      b.y += b.vy*dt;
      // 着地（地面か、近くの山）
      const floor = GROUND_TOP - 14 - stackHeightAt(b.x);
      if(b.y >= floor){ b.y = floor; b.landed=true; b.absorbTimer = 4+Math.random()*4; bumpStack(b.x); }
    }else{
      b.absorbTimer -= dt;
      if(b.absorbTimer<=0){ removeBlock(b); }
    }
    if(b.el) b.el.style.transform = `translate(${b.x}px,${b.y}px)`;
  }
}
// ざっくり積み上げ表現
const stacks = {};
const bucket = (x)=> Math.round(x/40)*40;
function stackHeightAt(x){ return Math.min(stacks[bucket(x)]||0, 70); }
function bumpStack(x){ stacks[bucket(x)] = (stacks[bucket(x)]||0) + 6; }
function removeBlock(b){
  bumpStack(b.x); stacks[bucket(b.x)] -= 12; if(stacks[bucket(b.x)]<0) stacks[bucket(b.x)]=0;
  if(b.el) b.el.remove();
  state.blocks = state.blocks.filter(x=>x!==b);
}

/* ============ 9. AI作業員 ============ */
function addWorker(x){
  const el=document.createElement('div'); el.className='worker'; el.textContent='🤖';
  const bub=document.createElement('div'); bub.className='bubble'; el.appendChild(bub);
  world.appendChild(el);
  state.workers.push({ id:nextId(), x:x??Math.random()*WORLD_W, y:GROUND_TOP-32,
                       vx:0, target:null, bubbleEl:bub, el, speakTimer:Math.random()*5 });
}
const WORKER_LINES=['たかいの、つくりたい','まるいの、たりない','ここ、すべり台もつけちゃおう','へんでも、たのしい町にしよう','たかいのつくりたい！','この道、車がはしるかも！'];

function updateWorkers(dt){
  for(const w of state.workers){
    // 一番近い着地ブロックを狙う
    if(!w.target || w.target.landed===false || !state.blocks.includes(w.target)){
      w.target = nearestLandedBlock(w.x);
    }
    const goal = w.target ? w.target.x : w.x;
    const dx = goal - w.x;
    w.x += Math.sign(dx)*Math.min(Math.abs(dx), 70*dt);
    if(w.target && Math.abs(dx)<14){ removeBlock(w.target); w.target=null; }

    // セリフ
    w.speakTimer -= dt;
    if(w.speakTimer<=0){ w.speakTimer = 4+Math.random()*5; showBubble(w, WORKER_LINES[(Math.random()*WORKER_LINES.length)|0]); }

    if(w.el) w.el.style.transform = `translate(${w.x}px,${w.y}px) scaleX(${dx<0?-1:1})`;
  }
}
function nearestLandedBlock(x){
  let best=null,bd=1e9;
  for(const b of state.blocks){ if(!b.landed) continue; const d=Math.abs(b.x-x); if(d<bd){bd=d;best=b;} }
  return best;
}
function showBubble(ent,text){
  if(!ent.bubbleEl) return;
  ent.bubbleEl.textContent=text; ent.bubbleEl.classList.add('show');
  clearTimeout(ent._bt); ent._bt=setTimeout(()=>ent.bubbleEl.classList.remove('show'),2000);
}

/* ============ 10. 建物 / 住人 / ナオシヤー ============ */
function addBuilding(type){
  const def = BUILDING_DEFS[type];
  if(!def || state.buildings.find(b=>b.type===type)) return;
  const el=document.createElement('div');
  el.className='building'+(def.cls?(' '+def.cls):'');
  el.style.left = def.x+'px';
  el.innerHTML = `<span class="emoji">${def.emoji}</span><div class="pile"></div><span class="label">${def.name}</span>`;
  // 山（土台ブロック）
  const pile = el.querySelector('.pile');
  for(let i=0;i<5;i++){ const c=document.createElement('i'); c.style.background=BLOCK_COLORS[(Math.random()*BLOCK_COLORS.length)|0]; pile.appendChild(c); }
  world.appendChild(el);
  const b={ id:nextId(), type, def, x:def.x, weird:def.weird, el,
            grayed:false, protected:false, build:0 };
  state.buildings.push(b);
  state.createdBuildings.push(def.name);

  // 組み上がる演出：ブロックを降らせる
  const burst = type==='rocket' ? 22 : 10;
  for(let i=0;i<burst;i++) setTimeout(()=>spawnBlock(def.x), i*60);
  // 出現アニメ
  el.style.transform='translateY(40px) scale(.2)'; el.style.opacity='0';
  requestAnimationFrame(()=>{ el.style.transition='transform .7s cubic-bezier(.2,1.4,.4,1),opacity .5s';
    el.style.transform='translateY(0) scale(1)'; el.style.opacity='1'; });

  if(type==='rocket'){ // 住人がしがみつく
    const c=document.createElement('span'); c.className='clinger'; c.textContent='🧒'; el.appendChild(c);
  }
}

function addResident(x,line,clings){
  const el=document.createElement('div'); el.className='resident';
  const faces=['🧒','👦','👧','🧑','👩','🧓'];
  el.textContent = faces[(Math.random()*faces.length)|0];
  const bub=document.createElement('div'); bub.className='bubble'; el.appendChild(bub);
  world.appendChild(el);
  const r={ id:nextId(), x:x??Math.random()*WORLD_W, y:GROUND_TOP-32, line, bubbleEl:bub, el,
            wanderTimer:Math.random()*3, dir:Math.random()<.5?-1:1 };
  state.residents.push(r);
  state.residentCount++;
  setTimeout(()=>showBubble(r,line), 400);
}

function updateResidents(dt){
  for(const r of state.residents){
    r.wanderTimer -= dt;
    if(r.wanderTimer<=0){ r.wanderTimer=1.5+Math.random()*2.5; r.dir = Math.random()<.5?-1:(Math.random()<.5?0:1); }
    r.x += r.dir*18*dt;
    r.x = Math.max(120, Math.min(WORLD_W-120, r.x));
    if(r.el) r.el.style.transform=`translate(${r.x}px,${r.y}px) scaleX(${r.dir<0?-1:1})`;
  }
}

/* ---- ナオシヤー ---- */
function spawnNaoshiyaa(aggressive){
  if(!state.naoshiyaa){
    const el=document.createElement('div'); el.className='naoshiyaa'; el.textContent='🛸';
    const eye=document.createElement('div'); eye.className='eye'; el.appendChild(eye);
    const bub=document.createElement('div'); bub.className='bubble'; el.appendChild(bub);
    const beam=document.createElement('div'); beam.className='scan-beam'; beam.style.display='none'; world.appendChild(beam);
    world.appendChild(el);
    state.naoshiyaa={ id:nextId(), x:1100, y:120, el, bubbleEl:bub, beam,
                      target:null, scan:0, speakTimer:0, aggressive };
    say(state.naoshiyaa, aggressive?'この町は、まちがいだらけです':'……スキャンを開始します');
  }
  state.naoshiyaa.aggressive = aggressive;
}
const NAOSHI_LINES=['この町は、まちがいだらけです','ドアの位置が不適切です','ロケットにすべり台は不要です','名前のない町は、未完成です','未完成なら、修正できます'];

function updateNaoshiyaa(dt){
  const n=state.naoshiyaa; if(!n) return;
  if(state.cleared){ n.el.style.transform=`translate(${n.x}px,${n.y}px)`; n.beam.style.display='none'; return; }

  // 標的選び
  if(!n.target || n.target.grayed || n.target.protected || !state.buildings.includes(n.target)){
    n.target = pickWeirdTarget(); n.scan=0;
  }
  const goalX = n.target ? n.target.x-12 : n.x;
  n.x += (goalX-n.x)*Math.min(1,dt*1.4);

  const speed = n.aggressive ? 1 : 0.45;
  if(n.target){
    n.scan += dt*speed;
    drawBeam(n);
    n.target.el.classList.add('scanning');
    if(n.scan>4 && !n.target.protected){
      n.target.grayed=true; n.target.el.classList.add('grayed','scanned');
      n.target.el.classList.remove('scanning');
      say(n,'修正しました');
      n.target=null;
    }
  }else{ n.beam.style.display='none'; }

  n.speakTimer -= dt;
  if(n.speakTimer<=0){ n.speakTimer=3+Math.random()*3; say(n, NAOSHI_LINES[(Math.random()*NAOSHI_LINES.length)|0]); }

  n.el.style.transform=`translate(${n.x}px,${n.y}px)`;
}
function pickWeirdTarget(){
  const cands = state.buildings.filter(b=>b.weird && !b.grayed && !b.protected);
  return cands.length ? cands[(Math.random()*cands.length)|0] : null;
}
function drawBeam(n){
  if(!n.target){ n.beam.style.display='none'; return; }
  const bx=n.x+18, by=n.y+30;
  const tx=n.target.x, ty=GROUND_TOP-30;
  const h=Math.max(20,ty-by);
  n.beam.style.display='block';
  n.beam.style.left=(bx-14)+'px';
  n.beam.style.top=by+'px';
  n.beam.style.width='28px';
  n.beam.style.height=h+'px';
  const ang=Math.atan2(tx-bx,h)*180/Math.PI;
  n.beam.style.transform=`rotate(${ang}deg)`;
}
function say(ent,text){
  if(!ent.bubbleEl) return;
  ent.bubbleEl.textContent=text; ent.bubbleEl.classList.add('show');
  clearTimeout(ent._st); ent._st=setTimeout(()=>ent.bubbleEl.classList.remove('show'),2500);
}

/* ============ 11. ストーリー進行 ============ */
function nextStep(){
  // ステップ9はクリア条件チェック
  if(state.step===9 && state.favoritePlaces.length<3){
    flashMsg(`好きな場所をあと ${3-state.favoritePlaces.length} つ記録しよう！（主人公モードで❤）`);
    setMode('hero');
    return;
  }
  if(state.step>=10) return;

  state.step++;
  const s = STORY[state.step-1];
  elHudStep.textContent = `ステップ ${s.n} / 10`;
  elHudStepTitle.textContent = s.title;
  setMessage(s.msg);
  if(s.setup) s.setup();

  // 「つぎへ」ボタンの制御
  const nextBtn=$('btn-next');
  if(state.step===9){ nextBtn.textContent='記録できたら ▶'; }
  else if(state.step===10){ nextBtn.disabled=true; }
  else { nextBtn.textContent='つぎへ ▶'; nextBtn.disabled=false; }
}

/* ============ 12. 主人公モード操作 / 名前 / エンディング ============ */
function bindHero(){
  // ボタン（スマホ対応）
  const hold=(id,key)=>{
    const el=$(id);
    const on=(e)=>{ e.preventDefault(); state.heroInput[key]=true; };
    const off=()=>{ state.heroInput[key]=false; };
    el.addEventListener('pointerdown',on);
    el.addEventListener('pointerup',off);
    el.addEventListener('pointerleave',off);
    el.addEventListener('pointercancel',off);
  };
  hold('btn-left','left'); hold('btn-right','right');

  $('btn-fav').addEventListener('click', recordFavorite);
  $('hero-controls').addEventListener('click',(e)=>{
    if(e.target.dataset.act==='mode-outside') setMode('outside');
  });

  // キーボード
  window.addEventListener('keydown',(e)=>{
    if(state.mode!=='hero') return;
    if(e.key==='ArrowLeft'||e.key==='a'||e.key==='A') state.heroInput.left=true;
    if(e.key==='ArrowRight'||e.key==='d'||e.key==='D') state.heroInput.right=true;
  });
  window.addEventListener('keyup',(e)=>{
    if(e.key==='ArrowLeft'||e.key==='a'||e.key==='A') state.heroInput.left=false;
    if(e.key==='ArrowRight'||e.key==='d'||e.key==='D') state.heroInput.right=false;
  });
}

function updateHero(dt){
  if(state.mode!=='hero') return;
  const sp=200;
  state.hero.vx = (state.heroInput.right?1:0) - (state.heroInput.left?1:0);
  state.hero.x += state.hero.vx*sp*dt;
  state.hero.x = Math.max(80, Math.min(WORLD_W-80, state.hero.x));
  if(state.hero.el) state.hero.el.style.transform=`translate(${state.hero.x}px,${GROUND_TOP-38}px) scaleX(${state.hero.vx<0?-1:1})`;

  // 近くの建物を判定
  let near=null,nd=90;
  for(const b of state.buildings){ const d=Math.abs(b.x-state.hero.x); if(d<nd){nd=d;near=b;} }
  state.nearBuildingId = near?near.id:null;
  const favBtn=$('btn-fav');
  favBtn.disabled = !near;
  if(near){
    favBtn.textContent = state.favoritePlaces.includes(near.type) ? '❤ 記録ずみ' : '❤ 好きな場所';
    // 建物の説明（記録進捗も）
    const prog = state.step>=9 ? `（${state.favoritePlaces.length} / 3）` : '';
    setMessage(`【${near.def.name}】${near.def.desc} ${prog}`);
  }else{
    // 近くの住人のセリフ
    let nr=null,rd=70;
    for(const r of state.residents){ const d=Math.abs(r.x-state.hero.x); if(d<rd){rd=d;nr=r;} }
    if(nr){ setMessage(`住人：「${nr.line}」`); showBubble(nr,nr.line); }
  }
}

function recordFavorite(){
  const b = state.buildings.find(x=>x.id===state.nearBuildingId);
  if(!b) return;
  // 守る（ナオシヤー対策）：灰色化を解除して保護
  b.protected=true;
  b.grayed=false;
  b.el.classList.remove('grayed','scanning');
  b.el.querySelector('.fav-badge')||(()=>{ const h=document.createElement('span'); h.className='fav-badge'; h.textContent='❤'; b.el.appendChild(h); })();

  if(!state.favoritePlaces.includes(b.type)){
    state.favoritePlaces.push(b.type);
  }
  flashMsg(`❤「${b.def.name}」を好きな場所にした！（${state.favoritePlaces.length} / 3）`);

  if(state.step===9 && state.favoritePlaces.length>=3){
    setMessage('この町は、作ったものを覚えている。── 外に出て「つぎへ」！');
    $('btn-next').disabled=false;
  }
}

/* ---- 名前入力 ---- */
function openNameScreen(){
  showScreen('name');
  const wrap=$('name-suggestions'); wrap.innerHTML='';
  NAME_SUGGESTIONS.forEach(n=>{
    const b=document.createElement('button'); b.className='suggestion'; b.textContent=n;
    b.addEventListener('click',()=>{ $('town-input').value=n; });
    wrap.appendChild(b);
  });
  $('town-input').value='';
  setTimeout(()=>$('town-input').focus(),200);
}
function bindName(){
  $('btn-name-ok').addEventListener('click', confirmName);
  $('town-input').addEventListener('keydown',(e)=>{ if(e.key==='Enter') confirmName(); });
}
function confirmName(){
  let name=$('town-input').value.trim();
  if(!name){ name='なまえのある町'; }
  state.townName=name;
  state.cleared=true;
  if(state.naoshiyaa){ say(state.naoshiyaa,'……これは、まちがいではなく、名前のある町でした'); }
  addBuilding('sign'); // 看板が組み上がる
  saveSave();
  showEnding();
}

/* ---- エンディング ---- */
function showEnding(){
  showScreen('ending');
  $('ending-name').textContent = state.townName;
  $('end-residents').textContent = state.residentCount + '人';
  $('end-building').textContent = pickRepresentative();
  const favNames = state.favoritePlaces.map(t=>BUILDING_DEFS[t]?.name||t);
  $('end-favs').textContent = favNames.length?favNames.join('・'):'—';
}
function pickRepresentative(){
  const order=['rocket','tower','bridge','runner','mushroom','hut'];
  for(const t of order){ if(state.buildings.find(b=>b.type===t)) return BUILDING_DEFS[t].name; }
  return state.createdBuildings[0]||'—';
}
function bindEnding(){
  $('btn-ending-title').addEventListener('click',()=>{ showSavedTown(); showScreen('title'); });
}

/* ============ 13. localStorage ============ */
function saveSave(){
  const data={
    townName:state.townName,
    cleared:state.cleared,
    favoritePlaces:state.favoritePlaces.slice(),
    createdBuildings:state.createdBuildings.slice(),
    residentCount:state.residentCount,
    lastPlayedAt:new Date().toISOString(),
  };
  try{ localStorage.setItem(SAVE_KEY, JSON.stringify(data)); }
  catch(e){ console.warn('保存に失敗:',e); }
}
function loadSave(){
  try{ return JSON.parse(localStorage.getItem(SAVE_KEY)||'null'); }
  catch(e){ return null; }
}

/* ============ 14. メインループ ============ */
let lastT=0;
function loop(t){
  const dt=Math.min(0.05,(t-lastT)/1000)||0; lastT=t;
  if(state.screen==='game'){
    // ブロック自動生成
    state.blockTimer-=dt;
    if(state.blockTimer<=0){ state.blockTimer=0.5+Math.random()*0.4; spawnBlock(); }
    updateBlocks(dt);
    updateWorkers(dt);
    updateResidents(dt);
    updateNaoshiyaa(dt);
    updateHero(dt);
    updateCamera(dt);
  }
  requestAnimationFrame(loop);
}

function updateCamera(dt){
  const vw=viewport.clientWidth, vh=viewport.clientHeight;
  let targetScale, targetX;
  if(state.mode==='outside'){
    targetScale = vw/WORLD_W;                 // 全体が入る
    targetX = 0;
  }else{
    targetScale = Math.min(1.4, vh/ (WORLD_H*0.55)); // 寄り
    targetX = -(state.hero.x*targetScale - vw/2);
    const minX = -(WORLD_W*targetScale - vw), maxX=0;
    targetX = Math.max(minX, Math.min(maxX, targetX));
  }
  state.camera.scale += (targetScale-state.camera.scale)*Math.min(1,dt*6);
  state.camera.x     += (targetX-state.camera.x)*Math.min(1,dt*6);
  // 縦位置：地面を下に合わせる
  const offY = vh - WORLD_H*state.camera.scale;
  world.style.transform = `translate(${state.camera.x}px,${offY}px) scale(${state.camera.scale})`;
}

/* 雨の落下アニメ（動的に注入） */
const styleEl=document.createElement('style');
styleEl.textContent='@keyframes fall{to{transform:translateY(120px);}}';
document.head.appendChild(styleEl);

/* 起動 */
init();
