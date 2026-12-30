(() => {
'use strict';
const A = globalThis.NEON_SURVIVOR_ASSETS || {};
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);
const imgs = {};
for (const k of ['hero','slime','imp','skeleton','bat','ogre','ground']) { const im = new Image(); im.src = A[k] || ''; imgs[k] = im; }
$('startScreen').style.backgroundImage = `url(${A.keyart || ''})`;
let W = 0, H = 0, DPR = 1;
function resize(){ DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; }
addEventListener('resize', resize); resize();

const WEAPONS = {
  blade:  {icon:'🗡️', name:'蒼刃スラッシュ', desc:'最寄りの敵へ斬撃を放つ', cd:0.85},
  bolt:   {icon:'🔮', name:'ネオンボルト', desc:'最寄りの敵へ魔弾を撃つ', cd:0.55},
  orbit:  {icon:'🌀', name:'回転刃オービット', desc:'周囲を回る刃で薙ぎ払う', cd:0},
  thunder:{icon:'⚡', name:'雷撃コール', desc:'ランダムな敵に雷を落とす', cd:1.6},
  bomb:   {icon:'💣', name:'プラズマボム', desc:'爆発する弾を投げ込む', cd:1.9},
  missile:{icon:'🚀', name:'追尾ミサイル', desc:'敵を追いかけるミサイル', cd:1.3},
  aura:   {icon:'✨', name:'聖域オーラ', desc:'周囲の敵に継続ダメージ', cd:0},
};
const STATS = {
  power: {icon:'💪', name:'攻撃力アップ', desc:'全ダメージ +15%'},
  speed: {icon:'👟', name:'移動速度アップ', desc:'移動速度 +10%'},
  magnet:{icon:'🧲', name:'磁石範囲アップ', desc:'ジェム吸引範囲 +45%'},
  haste: {icon:'⏩', name:'クールダウン短縮', desc:'攻撃間隔 -8%'},
  area:  {icon:'⭕', name:'攻撃範囲アップ', desc:'攻撃の範囲 +15%'},
  vital: {icon:'❤️', name:'体力アップ', desc:'最大HP +25、HP30回復'},
  regen: {icon:'💚', name:'再生アップ', desc:'毎秒HP +0.6回復'},
  armor: {icon:'🛡️', name:'防御アップ', desc:'被ダメージ -2（最低1）'},
};
const ETYPES = {
  slime:   {hp:14, spd:52, dmg:8,  r:20, xp:1, size:46},
  imp:     {hp:22, spd:74, dmg:10, r:18, xp:1, size:44},
  bat:     {hp:16, spd:112,dmg:9,  r:16, xp:2, size:46},
  skeleton:{hp:55, spd:58, dmg:14, r:20, xp:3, size:50},
  ogre:    {hp:190,spd:40, dmg:22, r:30, xp:8, size:72},
};
const CLEAR_TIME = 600;
let S = null, raf = 0, lastT = 0, soundOn = true, audio = null;
function beep(f, d=0.07, type='square', v=0.03){ if(!soundOn) return; try{ audio ||= new (window.AudioContext||window.webkitAudioContext)(); const o=audio.createOscillator(), g=audio.createGain(); o.type=type; o.frequency.value=f; g.gain.setValueAtTime(v,audio.currentTime); g.gain.exponentialRampToValueAtTime(0.0001,audio.currentTime+d); o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime+d);}catch(_){} }

function newState(){
  return { mode:'play', t:0, kills:0, level:1, xp:0, xpNext:5, pendingLevels:0, cleared:false, endless:false, recorded:false,
    px:0, py:0, hp:100, maxHp:100, face:1, hurtCd:0, orbitA:0,
    stats:{power:1,speed:1,magnet:70,haste:1,area:1,regen:0,armor:0},
    weapons:{bolt:1}, statLv:{}, cds:{},
    enemies:[], projs:[], gems:[], parts:[], texts:[], strikes:[], booms:[],
    spawnT:0, eliteT:55, bossT:290, boss:null, shake:0 };
}
const keys = {}; let joy = null;
addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; if(e.key === 'Escape' && S && S.mode === 'play') pauseGame(); });
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
cv.addEventListener('pointerdown', e => { joy = {id:e.pointerId, sx:e.clientX, sy:e.clientY, dx:0, dy:0}; showStick(e.clientX, e.clientY, 0, 0); cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if(!joy || e.pointerId !== joy.id) return; let dx = e.clientX - joy.sx, dy = e.clientY - joy.sy; const d = Math.hypot(dx, dy); if(d > 55){ dx = dx/d*55; dy = dy/d*55; } joy.dx = dx/55; joy.dy = dy/55; showStick(joy.sx, joy.sy, dx, dy); });
const endJoy = e => { if(joy && e.pointerId === joy.id){ joy = null; $('stick').classList.add('hidden'); } };
cv.addEventListener('pointerup', endJoy); cv.addEventListener('pointercancel', endJoy);
function showStick(x, y, dx, dy){ const st = $('stick'); st.classList.remove('hidden'); st.style.left = x+'px'; st.style.top = y+'px'; $('stickKnob').style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; }

function fmt(t){ const m = Math.floor(t/60), s = Math.floor(t%60); return m + ':' + String(s).padStart(2,'0'); }
function banner(txt){ const b = $('banner'); b.textContent = txt; b.classList.remove('hidden'); setTimeout(() => b.classList.add('hidden'), 2200); }
function bestText(){ try{ const g = globalThis.MiniGamePortalPlayerStore?.load()?.games?.['neon-survivor']; const r = g?.records || {}; if(r.bestTime) return `最高生存 ${fmt(r.bestTime.value)} ／ 最高Lv ${r.bestLevel?.value||0} ／ 総撃破 ${r.totalKills?.value||0}`; }catch(_){} return ''; }
$('bestRecord').textContent = bestText();

function startGame(){ S = newState(); $('startScreen').classList.add('hidden'); $('resultScreen').classList.add('hidden'); $('pauseScreen').classList.add('hidden'); $('levelScreen').classList.add('hidden'); $('hud').classList.remove('hidden'); updateHud(); updateWeaponIcons(); lastT = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); banner('生き残れ！'); }
function pauseGame(){ if(!S || S.mode !== 'play') return; S.mode = 'pause'; $('buildList').innerHTML = buildHtml(); $('pauseScreen').classList.remove('hidden'); }
function buildHtml(){ const w = Object.entries(S.weapons).map(([k,v]) => `${WEAPONS[k].icon} ${WEAPONS[k].name} Lv${v}`).join('<br>'); const s = Object.entries(S.statLv).map(([k,v]) => `${STATS[k].icon} ${STATS[k].name} Lv${v}`).join('<br>'); return w + (s ? '<br>' + s : ''); }
$('startBtn').onclick = startGame; $('retryBtn').onclick = startGame;
$('resumeBtn').onclick = () => { $('pauseScreen').classList.add('hidden'); S.mode = 'play'; lastT = performance.now(); };
$('pauseBtn').onclick = pauseGame;
$('soundBtn').onclick = () => { soundOn = !soundOn; $('soundBtn').textContent = soundOn ? '🔊 サウンド ON' : '🔇 サウンド OFF'; };
const toStart = () => { recordRun(); S = null; cancelAnimationFrame(raf); $('hud').classList.add('hidden'); $('pauseScreen').classList.add('hidden'); $('resultScreen').classList.add('hidden'); $('startScreen').classList.remove('hidden'); $('bestRecord').textContent = bestText(); drawBackdrop(); };
$('quitBtn').onclick = toStart; $('backBtn').onclick = toStart;
$('endlessBtn').onclick = () => { $('resultScreen').classList.add('hidden'); S.endless = true; S.mode = 'play'; S.bossT = S.t + 290; lastT = performance.now(); raf = requestAnimationFrame(loop); banner('エンドレス開始！'); };

function recordRun(){ if(!S || S.recorded || S.t < 3) return; S.recorded = true; const store = globalThis.MiniGamePortalPlayerStore; if(!store?.recordPlay) return;
  try{ store.recordPlay('neon-survivor', 'ネオンサバイバー', g => { const rv = (k) => store.recordValue(g, k);
    store.setRecord(g, 'bestTime', '最高生存時間', Math.max(rv('bestTime'), Math.floor(S.t)), 'number');
    store.setRecord(g, 'bestLevel', '最高レベル', Math.max(rv('bestLevel'), S.level), 'number');
    store.setRecord(g, 'totalKills', '総撃破数', rv('totalKills') + S.kills, 'number');
  }); }catch(_){} }

function spawnEnemy(kind, elite=false, boss=false){
  const base = ETYPES[kind]; const mins = S.t / 60;
  const hpMul = (1 + mins * 0.55 + Math.pow(mins, 1.7) * 0.12) * (elite ? 14 : 1) * (boss ? 60 : 1);
  const ang = Math.random() * Math.PI * 2, dist = Math.max(W, H) * 0.72 + 60;
  const e = { kind, x:S.px + Math.cos(ang)*dist, y:S.py + Math.sin(ang)*dist,
    hp:base.hp*hpMul, maxHp:base.hp*hpMul, spd:base.spd*(0.9+Math.random()*0.25)*(elite?0.85:1)*(boss?0.7:1),
    dmg:base.dmg*(1+mins*0.12)*(elite?1.8:1)*(boss?2.6:1), r:base.r*(elite?1.7:1)*(boss?2.6:1),
    xp:base.xp*(elite?25:1)*(boss?120:1), size:base.size*(elite?1.7:1)*(boss?2.6:1),
    elite, boss, flash:0, touchCd:0, wob:Math.random()*6.28 };
  S.enemies.push(e); return e;
}
function pickKind(){ const t = S.t, r = Math.random();
  if(t > 240 && r < 0.10) return 'ogre';
  if(t > 130 && r < 0.30) return 'skeleton';
  if(t > 70 && r < 0.45) return 'bat';
  if(t > 25 && r < 0.65) return 'imp';
  return 'slime'; }
function nearest(x, y, maxD=1e9){ let best=null, bd=maxD; for(const e of S.enemies){ const d=(e.x-x)**2+(e.y-y)**2; if(d<bd){bd=d;best=e;} } return best; }
function damage(e, dmg, kx=0, ky=0){ e.hp -= dmg; e.flash = 0.09; e.x += kx; e.y += ky;
  if(S.texts.length < 40) S.texts.push({x:e.x+(Math.random()-0.5)*20, y:e.y-e.r-6, v:Math.round(dmg), t:0.55});
  if(e.hp <= 0 && !e.dead){ e.dead = true; S.kills++;
    for(let i=0;i<6 && S.parts.length<300;i++) S.parts.push({x:e.x,y:e.y,vx:(Math.random()-0.5)*220,vy:(Math.random()-0.5)*220,t:0.4,c:'#b388ff'});
    S.gems.push({x:e.x, y:e.y, v:e.xp, vx:0, vy:0});
    if(e.elite || e.boss){ banner(e.boss ? 'ボス撃破！' : 'エリート撃破！'); beep(880,0.18,'triangle',0.05); S.hp = Math.min(S.maxHp, S.hp + (e.boss?50:20)); }
    if(e.boss){ S.boss = null; $('bossWrap').classList.add('hidden'); }
  } }
function gainXp(v){ S.xp += v; while(S.xp >= S.xpNext){ S.xp -= S.xpNext; S.level++; S.pendingLevels++; S.xpNext = Math.round(5 + S.level*3.2 + Math.pow(S.level,1.6)); } }

function fireWeapons(dt){
  const st = S.stats;
  for(const [id, lv] of Object.entries(S.weapons)){
    S.cds[id] = (S.cds[id] || 0) - dt;
    if(id === 'orbit'){ S.orbitA += dt * (2.2 + lv*0.25); const n = 1 + lv, rad = 74 * st.area;
      for(let i=0;i<n;i++){ const a = S.orbitA + i/n*Math.PI*2, bx = S.px + Math.cos(a)*rad, by = S.py + Math.sin(a)*rad;
        for(const e of S.enemies){ if(!e.dead && (e.orbitCd||0) <= 0 && Math.hypot(e.x-bx,e.y-by) < e.r + 20){ e.orbitCd = 0.45; damage(e, (11+lv*7)*st.power, Math.cos(a)*14, Math.sin(a)*14); } } }
      continue; }
    if(id === 'aura'){ const rad = (66 + lv*13) * st.area; for(const e of S.enemies){ if(!e.dead && Math.hypot(e.x-S.px,e.y-S.py) < rad + e.r) damage(e, (6+lv*4.5)*st.power*dt); } continue; }
    if(S.cds[id] > 0) continue;
    const cdMul = st.haste;
    if(id === 'bolt'){ const tgt = nearest(S.px,S.py,560**2); if(!tgt) continue; S.cds[id] = WEAPONS.bolt.cd*cdMul/Math.sqrt(lv);
      const n = lv >= 3 ? 2 : 1; for(let i=0;i<n;i++){ const a = Math.atan2(tgt.y-S.py,tgt.x-S.px) + (i?0.18:0);
        S.projs.push({kind:'bolt',x:S.px,y:S.py,vx:Math.cos(a)*520,vy:Math.sin(a)*520,dmg:(13+lv*8)*st.power,r:9,t:1.1,pierce:lv>=5?2:0}); } beep(660,0.05,'square',0.012); }
    if(id === 'blade'){ const tgt = nearest(S.px,S.py,240**2); if(!tgt) continue; S.cds[id] = WEAPONS.blade.cd*cdMul;
      const a = Math.atan2(tgt.y-S.py,tgt.x-S.px), rad = (96+lv*14)*st.area;
      S.strikes.push({kind:'slash',x:S.px,y:S.py,a,rad,t:0.18});
      for(const e of [...S.enemies]){ const d=Math.hypot(e.x-S.px,e.y-S.py); let da=Math.abs(((Math.atan2(e.y-S.py,e.x-S.px)-a+Math.PI*3)%(Math.PI*2))-Math.PI);
        if(d < rad+e.r && da < 1.15) damage(e,(20+lv*13)*st.power,Math.cos(a)*18,Math.sin(a)*18); } beep(320,0.08,'sawtooth',0.02); }
    if(id === 'thunder'){ if(!S.enemies.length) continue; S.cds[id] = WEAPONS.thunder.cd*cdMul;
      const n = lv; for(let i=0;i<n;i++){ const e = S.enemies[Math.floor(Math.random()*S.enemies.length)]; if(!e||e.dead) continue;
        S.strikes.push({kind:'bolt2',x:e.x,y:e.y,t:0.22}); const rad=44*st.area;
        for(const o of [...S.enemies]) if(Math.hypot(o.x-e.x,o.y-e.y)<rad+o.r) damage(o,(24+lv*15)*st.power); } beep(1200,0.1,'sawtooth',0.025); }
    if(id === 'bomb'){ const tgt = nearest(S.px,S.py,520**2); if(!tgt) continue; S.cds[id] = WEAPONS.bomb.cd*cdMul;
      S.projs.push({kind:'bomb',x:S.px,y:S.py-10,tx:tgt.x,ty:tgt.y,t:0,fly:0.75,dmg:(30+lv*20)*st.power,rad:(72+lv*12)*st.area}); }
    if(id === 'missile'){ if(!S.enemies.length) continue; S.cds[id] = WEAPONS.missile.cd*cdMul;
      const n = lv; for(let i=0;i<n;i++) S.projs.push({kind:'missile',x:S.px,y:S.py,vx:(Math.random()-0.5)*200,vy:-260,dmg:(18+lv*12)*st.power,r:10,t:3.2,rad:40*st.area}); beep(440,0.08,'triangle',0.02); }
  }
}

function update(dt){
  S.t += dt; const st = S.stats;
  let mx = (keys['d']||keys['arrowright']?1:0) - (keys['a']||keys['arrowleft']?1:0);
  let my = (keys['s']||keys['arrowdown']?1:0) - (keys['w']||keys['arrowup']?1:0);
  if(joy && (Math.abs(joy.dx)>0.12 || Math.abs(joy.dy)>0.12)){ mx = joy.dx; my = joy.dy; }
  const md = Math.hypot(mx,my); if(md > 1){ mx/=md; my/=md; }
  const spd = 215 * st.speed; S.px += mx*spd*dt; S.py += my*spd*dt;
  if(Math.abs(mx) > 0.1) S.face = mx > 0 ? 1 : -1;
  S.hp = Math.min(S.maxHp, S.hp + st.regen*dt); S.hurtCd -= dt;

  S.spawnT -= dt; const interval = Math.max(0.14, 1.05 - S.t*0.0016);
  if(S.spawnT <= 0 && S.enemies.length < 220){ S.spawnT = interval; const batch = 1 + Math.floor(S.t/75);
    for(let i=0;i<batch;i++) spawnEnemy(pickKind()); }
  if(S.t >= S.eliteT){ S.eliteT += 60; spawnEnemy(S.t>240?'ogre':'skeleton', true); banner('⚠ エリート接近！'); beep(196,0.3,'sawtooth',0.04); }
  if(S.t >= S.bossT && !S.boss){ S.bossT += 300; S.boss = spawnEnemy('ogre', false, true); $('bossName').textContent = '👹 魔群の王'; $('bossWrap').classList.remove('hidden'); banner('⚠ ボス出現！'); beep(130,0.5,'sawtooth',0.05); }
  if(!S.cleared && !S.endless && S.t >= CLEAR_TIME){ S.cleared = true; endRun(true); return; }

  fireWeapons(dt);
  for(const e of S.enemies){ e.flash -= dt; e.touchCd -= dt; e.orbitCd = (e.orbitCd||0) - dt; e.wob += dt*6;
    const dx = S.px-e.x, dy = S.py-e.y, d = Math.hypot(dx,dy) || 1;
    if(d > e.r + 14){ e.x += dx/d*e.spd*dt; e.y += dy/d*e.spd*dt; }
    else if(e.touchCd <= 0 && S.hurtCd <= 0){ e.touchCd = 0.7; S.hurtCd = 0.35; const dmg = Math.max(1, e.dmg - st.armor); S.hp -= dmg; S.shake = 6; beep(140,0.15,'sawtooth',0.045);
      if(S.hp <= 0){ S.hp = 0; endRun(false); return; } } }
  // separation (cheap, sampled)
  const es = S.enemies;
  for(let i=0;i<es.length;i++){ const a=es[i]; for(let j=i+1;j<Math.min(es.length,i+9);j++){ const b=es[j]; const dx=b.x-a.x, dy=b.y-a.y, d2=dx*dx+dy*dy, min=(a.r+b.r)*0.8;
    if(d2>0.01 && d2<min*min){ const d=Math.sqrt(d2), push=(min-d)/d*0.32; a.x-=dx*push; a.y-=dy*push; b.x+=dx*push; b.y+=dy*push; } } }
  S.enemies = es.filter(e => !e.dead);

  for(const p of S.projs){
    if(p.kind === 'bomb'){ p.t += dt; const k = Math.min(1, p.t/p.fly); p.x = p.x + (p.tx-p.x)*Math.min(1,dt*4); p.y = p.y + (p.ty-p.y)*Math.min(1,dt*4); p.h = Math.sin(k*Math.PI)*70;
      if(k >= 1){ p.done = true; S.booms.push({x:p.tx,y:p.ty,rad:p.rad,t:0.3}); S.shake = Math.max(S.shake,3); beep(90,0.2,'triangle',0.05);
        for(const e of [...S.enemies]) if(Math.hypot(e.x-p.tx,e.y-p.ty) < p.rad+e.r) damage(e,p.dmg); } continue; }
    if(p.kind === 'missile'){ const tgt = nearest(p.x,p.y,700**2); if(tgt){ const a=Math.atan2(tgt.y-p.y,tgt.x-p.x), cur=Math.atan2(p.vy,p.vx);
      let da=((a-cur+Math.PI*3)%(Math.PI*2))-Math.PI; const na=cur+Math.max(-4.4*dt,Math.min(4.4*dt,da)); const sp=Math.min(560,Math.hypot(p.vx,p.vy)+700*dt);
      p.vx=Math.cos(na)*sp; p.vy=Math.sin(na)*sp; } }
    p.x += p.vx*dt; p.y += p.vy*dt; p.t -= dt;
    for(const e of S.enemies){ if(e.dead || p.hitSet?.has(e)) continue;
      if(Math.hypot(e.x-p.x,e.y-p.y) < e.r + p.r){ (p.hitSet ||= new Set()).add(e);
        if(p.kind === 'missile'){ p.done = true; S.booms.push({x:p.x,y:p.y,rad:p.rad,t:0.25});
          for(const o of [...S.enemies]) if(Math.hypot(o.x-p.x,o.y-p.y) < p.rad+o.r) damage(o,p.dmg); }
        else { damage(e,p.dmg,p.vx*0.02,p.vy*0.02); if(p.pierce > 0) p.pierce--; else p.done = true; }
        break; } }
    if(p.t <= 0) p.done = true;
  }
  S.projs = S.projs.filter(p => !p.done);
  for(const g of S.gems){ const dx=S.px-g.x, dy=S.py-g.y, d=Math.hypot(dx,dy);
    if(d < st.magnet){ const sp = 420*(1-d/(st.magnet+1))+160; g.x += dx/(d||1)*sp*dt; g.y += dy/(d||1)*sp*dt; }
    if(d < 30){ g.done = true; gainXp(g.v); beep(990,0.04,'sine',0.012); } }
  S.gems = S.gems.filter(g => !g.done);
  for(const p of S.parts){ p.x+=p.vx*dt; p.y+=p.vy*dt; p.t-=dt; } S.parts = S.parts.filter(p=>p.t>0);
  for(const t of S.texts){ t.y -= 42*dt; t.t -= dt; } S.texts = S.texts.filter(t=>t.t>0);
  for(const s of S.strikes) s.t -= dt; S.strikes = S.strikes.filter(s=>s.t>0);
  for(const b of S.booms) b.t -= dt; S.booms = S.booms.filter(b=>b.t>0);
  S.shake = Math.max(0, S.shake - dt*22);
  if(S.boss) $('bossBar').style.width = Math.max(0, S.boss.hp/S.boss.maxHp*100) + '%';
  updateHud();
  if(S.pendingLevels > 0 && S.mode === 'play') openLevelUp();
}
function updateHud(){ $('hpBar').style.width = (S.hp/S.maxHp*100)+'%'; $('hpLabel').textContent = `HP ${Math.ceil(S.hp)}/${S.maxHp}`;
  $('xpBar').style.width = Math.min(100,S.xp/S.xpNext*100)+'%'; $('lvLabel').textContent = 'Lv ' + S.level;
  $('timer').textContent = fmt(S.t); $('kills').textContent = '撃破 ' + S.kills; }
function updateWeaponIcons(){ $('weaponIcons').innerHTML = Object.entries(S.weapons).map(([k,v]) => `<div class="wicon">${WEAPONS[k].icon}<small>${v}</small></div>`).join(''); }

function openLevelUp(){ S.mode = 'level'; beep(784,0.15,'triangle',0.04);
  const pool = [];
  for(const [id,w] of Object.entries(WEAPONS)){ const lv = S.weapons[id]||0; if(lv < 5) pool.push({type:'weapon',id,lv:lv+1,icon:w.icon,name:w.name,desc:lv? w.desc+'（強化）' : 'NEW! '+w.desc}); }
  for(const [id,s] of Object.entries(STATS)){ const lv = S.statLv[id]||0; if(lv < 5) pool.push({type:'stat',id,lv:lv+1,icon:s.icon,name:s.name,desc:s.desc}); }
  const picks = []; while(picks.length < 3 && pool.length){ picks.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]); }
  if(!picks.length){ S.hp = Math.min(S.maxHp, S.hp+50); S.pendingLevels--; S.mode='play'; return; }
  $('choices').innerHTML = '';
  for(const p of picks){ const b = document.createElement('button'); b.className='choice'; b.type='button';
    b.innerHTML = `<div class="ic">${p.icon}</div><div><div class="nm">${p.name} <span class="lv">Lv${p.lv}</span></div><div class="ds">${p.desc}</div></div>`;
    b.onclick = () => { applyPick(p); S.pendingLevels--; $('levelScreen').classList.add('hidden');
      if(S.pendingLevels > 0) openLevelUp(); else { S.mode='play'; lastT=performance.now(); } };
    $('choices').appendChild(b); }
  $('levelScreen').classList.remove('hidden');
}
function applyPick(p){ if(p.type === 'weapon'){ S.weapons[p.id] = p.lv; updateWeaponIcons(); }
  else { S.statLv[p.id] = p.lv; const st = S.stats;
    if(p.id==='power') st.power *= 1.15; if(p.id==='speed') st.speed *= 1.10; if(p.id==='magnet') st.magnet *= 1.45;
    if(p.id==='haste') st.haste *= 0.92; if(p.id==='area') st.area *= 1.15; if(p.id==='regen') st.regen += 0.6;
    if(p.id==='armor') st.armor += 2; if(p.id==='vital'){ S.maxHp += 25; S.hp = Math.min(S.maxHp, S.hp+30); } }
  beep(1046,0.12,'triangle',0.04); updateHud(); }

function endRun(cleared){ S.mode = 'result'; updateHud(); recordRun();
  $('resultTitle').textContent = cleared ? '🎉 10分生存クリア！' : '💀 GAME OVER';
  $('resultStats').innerHTML = `生存時間 <b>${fmt(S.t)}</b><br>レベル <b>Lv ${S.level}</b><br>撃破数 <b>${S.kills}</b><br>${buildHtml()}`;
  $('endlessBtn').classList.toggle('hidden', !cleared);
  $('resultScreen').classList.remove('hidden'); beep(cleared?880:160,0.4,'triangle',0.05); }

function drawBackdrop(){ ctx.setTransform(DPR,0,0,DPR,0,0); ctx.fillStyle='#12082b'; ctx.fillRect(0,0,W,H);
  if(imgs.ground.complete) { const s=512; for(let x=0;x<W;x+=s) for(let y=0;y<H;y+=s) ctx.drawImage(imgs.ground,x,y,s,s); } }
function draw(){
  ctx.setTransform(DPR,0,0,DPR,0,0);
  const shx = S.shake ? (Math.random()-0.5)*S.shake : 0, shy = S.shake ? (Math.random()-0.5)*S.shake : 0;
  const camX = S.px - W/2 + shx, camY = S.py - H/2 + shy;
  ctx.fillStyle = '#1a0b3d'; ctx.fillRect(0,0,W,H);
  if(imgs.ground.complete && imgs.ground.naturalWidth){ const s = 512, ox = -((camX % s)+s)%s, oy = -((camY % s)+s)%s;
    for(let x=ox-s;x<W;x+=s) for(let y=oy-s;y<H;y+=s) ctx.drawImage(imgs.ground,x,y,s,s); }
  ctx.save(); ctx.translate(-camX,-camY);
  for(const g of S.gems){ ctx.save(); ctx.translate(g.x,g.y); ctx.rotate(Math.PI/4);
    ctx.fillStyle = g.v>=20 ? '#ffe082' : g.v>=5 ? '#69f0ae' : '#37e0ff'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 8;
    const s = g.v>=20?10:g.v>=5?8:6; ctx.fillRect(-s/2,-s/2,s,s); ctx.restore(); }
  const auraLv = S.weapons.aura; if(auraLv){ const rad=(66+auraLv*13)*S.stats.area;
    ctx.beginPath(); ctx.arc(S.px,S.py,rad,0,6.29); ctx.fillStyle='rgba(255,224,130,0.10)'; ctx.fill();
    ctx.strokeStyle='rgba(255,224,130,0.55)'; ctx.lineWidth=2; ctx.stroke(); }
  const sorted = [...S.enemies].sort((a,b)=>a.y-b.y);
  for(const e of sorted){ const bob = Math.sin(e.wob)*3;
    ctx.beginPath(); ctx.ellipse(e.x,e.y+e.r*0.85,e.r*0.9,e.r*0.35,0,0,6.29); ctx.fillStyle='rgba(0,0,0,0.35)'; ctx.fill();
    const im = imgs[e.kind]; ctx.save(); if(e.flash>0) ctx.filter='brightness(2.4)';
    if(im.complete && im.naturalWidth) ctx.drawImage(im,e.x-e.size/2,e.y-e.size/2+bob,e.size,e.size); ctx.restore();
    if(e.elite || e.boss){ ctx.beginPath(); ctx.arc(e.x,e.y,e.r+8,0,6.29); ctx.strokeStyle=e.boss?'#ff2e63':'#ffd740'; ctx.lineWidth=3; ctx.stroke();
      ctx.fillStyle='rgba(0,0,0,0.6)'; ctx.fillRect(e.x-26,e.y-e.r-20,52,6); ctx.fillStyle='#ff5252'; ctx.fillRect(e.x-26,e.y-e.r-20,52*Math.max(0,e.hp/e.maxHp),6); } }
  const orbitLv = S.weapons.orbit; if(orbitLv){ const n=1+orbitLv, rad=74*S.stats.area;
    for(let i=0;i<n;i++){ const a=S.orbitA+i/n*Math.PI*2, x=S.px+Math.cos(a)*rad, y=S.py+Math.sin(a)*rad;
      ctx.save(); ctx.translate(x,y); ctx.rotate(a+1.57); ctx.fillStyle='#b3e5fc'; ctx.shadowColor='#37e0ff'; ctx.shadowBlur=12;
      ctx.beginPath(); ctx.moveTo(0,-18); ctx.lineTo(6,8); ctx.lineTo(-6,8); ctx.closePath(); ctx.fill(); ctx.restore(); } }
  for(const s of S.strikes){ if(s.kind==='slash'){ ctx.save(); ctx.translate(s.x,s.y); ctx.rotate(s.a);
      ctx.beginPath(); ctx.arc(0,0,s.rad,-1.15,1.15); ctx.strokeStyle=`rgba(105,240,255,${s.t/0.18})`; ctx.lineWidth=16; ctx.shadowColor='#37e0ff'; ctx.shadowBlur=16; ctx.stroke(); ctx.restore(); }
    else { ctx.save(); ctx.strokeStyle=`rgba(255,235,59,${s.t/0.22})`; ctx.lineWidth=5; ctx.shadowColor='#ffea00'; ctx.shadowBlur=18;
      ctx.beginPath(); ctx.moveTo(s.x+14,s.y-190); ctx.lineTo(s.x-8,s.y-90); ctx.lineTo(s.x+10,s.y-80); ctx.lineTo(s.x,s.y); ctx.stroke(); ctx.restore(); } }
  for(const b of S.booms){ ctx.beginPath(); ctx.arc(b.x,b.y,b.rad*(1-b.t/0.3*0.4),0,6.29);
    ctx.fillStyle=`rgba(255,145,0,${b.t})`; ctx.shadowColor='#ff9100'; ctx.shadowBlur=24; ctx.fill(); ctx.shadowBlur=0; }
  for(const p of S.projs){ ctx.save(); ctx.translate(p.x,p.y-(p.h||0));
    if(p.kind==='bolt'){ ctx.fillStyle='#69f0ff'; ctx.shadowColor='#37e0ff'; ctx.shadowBlur=14; ctx.beginPath(); ctx.arc(0,0,8,0,6.29); ctx.fill(); }
    else if(p.kind==='bomb'){ ctx.fillStyle='#263238'; ctx.beginPath(); ctx.arc(0,0,12,0,6.29); ctx.fill(); ctx.fillStyle='#ff9100'; ctx.beginPath(); ctx.arc(0,-12,4,0,6.29); ctx.fill(); }
    else { ctx.rotate(Math.atan2(p.vy,p.vx)); ctx.fillStyle='#eceff1'; ctx.shadowColor='#ff9100'; ctx.shadowBlur=10;
      ctx.beginPath(); ctx.moveTo(14,0); ctx.lineTo(-10,-6); ctx.lineTo(-6,0); ctx.lineTo(-10,6); ctx.closePath(); ctx.fill(); }
    ctx.restore(); }
  // player
  ctx.beginPath(); ctx.ellipse(S.px,S.py+24,22,8,0,0,6.29); ctx.fillStyle='rgba(0,0,0,0.4)'; ctx.fill();
  ctx.save(); ctx.translate(S.px,S.py); ctx.scale(S.face,1); if(S.hurtCd>0.15) ctx.filter='brightness(2)';
  if(imgs.hero.complete && imgs.hero.naturalWidth) ctx.drawImage(imgs.hero,-34,-38,68,68); ctx.restore();
  for(const p of S.parts){ ctx.globalAlpha=Math.max(0,p.t/0.4); ctx.fillStyle=p.c; ctx.fillRect(p.x-3,p.y-3,6,6); } ctx.globalAlpha=1;
  ctx.font='bold 14px system-ui'; ctx.textAlign='center';
  for(const t of S.texts){ ctx.globalAlpha=Math.min(1,t.t/0.3); ctx.fillStyle='#fff'; ctx.strokeStyle='rgba(0,0,0,0.7)'; ctx.lineWidth=3;
    ctx.strokeText(t.v,t.x,t.y); ctx.fillText(t.v,t.x,t.y); } ctx.globalAlpha=1;
  ctx.restore();
  const vg = ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*0.42,W/2,H/2,Math.max(W,H)*0.75);
  vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(5,0,20,0.55)'); ctx.fillStyle=vg; ctx.fillRect(0,0,W,H);
  if(S.hurtCd > 0.2){ ctx.fillStyle='rgba(255,0,60,0.14)'; ctx.fillRect(0,0,W,H); }
}
function loop(now){ raf = requestAnimationFrame(loop); if(!S) return;
  const dt = Math.min(0.05,(now-lastT)/1000); lastT = now;
  if(S.mode === 'play') update(dt);
  if(S) draw(); }
drawBackdrop();
globalThis.__neonSurvivor = { get state(){ return S; }, start:startGame };
})();
