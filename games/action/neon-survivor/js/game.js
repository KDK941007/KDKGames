(() => {
'use strict';
const A = globalThis.NEON_SURVIVOR_ASSETS || {};
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);
const ARTKEYS = ['hero','slime','imp','skeleton','bat','ogre','ground',
  'elite_tanker','elite_wolf','elite_necro','elite_slimeking','elite_boar','elite_eye','elite_golem','elite_vampire',
  ...Object.keys(A).filter(k => k.startsWith('fx_')||k.startsWith('an_'))];
const imgs = {};
for (const k of ARTKEYS) { const im = new Image(); im.src = A[k] || ''; imgs[k] = im; }
$('startScreen').style.backgroundImage = `url(${A.keyart || ''})`;
/* 攻撃イラスト（生成スプライト）対応表 */
const WICON = {blade:'fx_slash',bolt:'fx_bolt',orbit:'fx_orbit',thunder:'fx_thunder',bomb:'fx_bomb',missile:'fx_missile',
  aura:'fx_aura',boomer:'fx_boomer',chain:'fx_chain',poison:'fx_poison',meteor:'fx_meteor',laser:'fx_laser',drone:'fx_drone',
  wave:'fx_wave',frost:'fx_frost',flame:'fx_flame',axe:'fx_axe',shuriken:'fx_shuriken',spear:'fx_spear',cross:'fx_cross',
  blackhole:'fx_blackhole',turret:'fx_turret',wolf:'fx_wolf',mine:'fx_mine',tornado:'fx_tornado'};
const EICON = {evo_blade:'fx_evo_slash',evo_bolt:'fx_evo_bolt',evo_orbit:'fx_evo_orbit',evo_thunder:'fx_evo_thunder',
  evo_bomb:'fx_evo_boom',evo_missile:'fx_evo_missile',evo_aura:'fx_evo_aura',evo_boomer:'fx_evo_boomer',
  evo_frost:'fx_evo_frost',evo_flame:'fx_evo_flame',evo_blackhole:'fx_evo_blackhole',evo_wolf:'fx_evo_wolf'};
function iconHtml(key, emoji){ return A[key] ? `<img class="skIcon" src="${A[key]}" alt="">` : emoji; }
/* 現在の変換原点にスプライトを描く（size=表示幅px、rot=回転rad） */
function drawFx(name, size, rot=0, alpha=1, sx=1, sy=1){ const im = imgs[name];
  if(!im || !im.complete || !im.naturalWidth) return false;
  ctx.save(); if(rot) ctx.rotate(rot); if(alpha<1) ctx.globalAlpha = alpha;
  if(sx!==1||sy!==1) ctx.scale(sx,sy);
  ctx.drawImage(im, -size/2, -size/2, size, size); ctx.restore(); return true; }
function fxAt(name, x, y, size, rot=0, alpha=1, sx=1, sy=1){ ctx.save(); ctx.translate(x,y);
  const ok = drawFx(name, size, rot, alpha, sx, sy); ctx.restore(); return ok; }
/* フレームアニメーション素材（横4フレームのストリップ、魔法陣リングのみ1枚） */
const AN_FRAMES = {an_aura_out:1, an_aura_in:1};
function drawAnim(name, frame, size, rot=0, alpha=1, sx=1, sy=1){ const im = imgs[name];
  if(!im || !im.complete || !im.naturalWidth) return false;
  const n = AN_FRAMES[name]||4, fw = im.naturalWidth/n, fh = im.naturalHeight;
  const fi = Math.max(0, Math.min(n-1, Math.floor(frame)));
  ctx.save(); if(rot) ctx.rotate(rot); if(alpha<1) ctx.globalAlpha = alpha;
  if(sx!==1||sy!==1) ctx.scale(sx,sy);
  ctx.drawImage(im, fi*fw, 0, fw, fh, -size/2, -size/2, size, size); ctx.restore(); return true; }
function animAt(name, frame, x, y, size, rot=0, alpha=1, sx=1, sy=1){ ctx.save(); ctx.translate(x,y);
  const ok = drawAnim(name, frame, size, rot, alpha, sx, sy); ctx.restore(); return ok; }
/* 時間で回すフレーム番号（pingpong=trueで往復） */
function cycFrame(t, fps, frames=4, pingpong=false){
  if(pingpong){ const seq=[0,1,2,3,2,1].slice(0,frames*2-2); return seq[Math.floor(t*fps)%seq.length]; }
  return Math.floor(t*fps)%frames; }

/* バリア: 回る輪ではなく六角セグメントのドーム。普段は薄く、衝撃点から波紋、残量でひび */
function hexPath(cx,cy,r){ ctx.beginPath();
  for(let i=0;i<6;i++){ const a=Math.PI/6+i*Math.PI/3, x=cx+Math.cos(a)*r, y=cy+Math.sin(a)*r;
    i?ctx.lineTo(x,y):ctx.moveTo(x,y); } ctx.closePath(); }
function drawBarrier(x,y,r,o={}){
  const deploy=o.deploy===undefined?1:o.deploy; /* 0→1 展開 */
  const charge=o.charge===undefined?1:o.charge; /* 0→1 充填（クールダウン中） */
  const hitT=o.hitT||0, hitA=o.hitA||0, crack=o.crack||0; /* crack 0..1 */
  const rr=r*(0.55+0.45*easeOutCubic(deploy));
  const baseA=(0.16+0.5*charge)*(0.35+0.65*deploy);
  ctx.save(); ctx.translate(x,y);
  /* ドームの体積: 上が明るい球面グラデーション */
  const g=ctx.createRadialGradient(-rr*0.35,-rr*0.45,rr*0.1,0,0,rr);
  g.addColorStop(0,`rgba(190,240,255,${0.30*baseA+0.07})`);
  g.addColorStop(0.7,`rgba(90,200,255,${0.10*baseA+0.02})`);
  g.addColorStop(1,`rgba(60,160,255,${0.34*baseA+0.06})`);
  ctx.beginPath(); ctx.arc(0,0,rr,0,TAU); ctx.fillStyle=g; ctx.fill();
  /* 六角セグメント（静止した格子。回さない） */
  ctx.save(); ctx.beginPath(); ctx.arc(0,0,rr,0,TAU); ctx.clip();
  const hs=rr*0.34, hw=hs*Math.sqrt(3);
  ctx.lineWidth=1.4;
  for(let row=-3;row<=3;row++) for(let col=-3;col<=3;col++){
    const hx=col*hw+(row%2?hw/2:0), hy=row*hs*1.5;
    if(Math.hypot(hx,hy)>rr+hs) continue;
    /* 充填中は下から満ちる。未充填セルはほぼ見えない */
    const fillK=clamp01((charge-(0.5-hy/(rr*2.4)))*3);
    if(fillK<=0.02) continue;
    /* 衝撃点に近いセルほど強く光る */
    let glow=0;
    if(hitT>0){ const ix=Math.cos(hitA)*rr, iy=Math.sin(hitA)*rr;
      const d=Math.hypot(hx-ix,hy-iy), wave=(0.55-hitT)/0.55*rr*2.1;
      glow=Math.max(0,1-Math.abs(d-wave)/(rr*0.55))*(hitT/0.55); }
    hexPath(hx,hy,hs*0.94);
    ctx.fillStyle=`rgba(140,225,255,${(0.09+glow*0.55)*fillK*deploy})`; ctx.fill();
    ctx.strokeStyle=`rgba(180,240,255,${(0.62+glow*0.5)*fillK*deploy})`; ctx.lineWidth=1.8; ctx.stroke(); }
  /* 衝撃波紋（衝撃点中心に広がる輪） */
  if(hitT>0){ const k=(0.55-hitT)/0.55, ix=Math.cos(hitA)*rr, iy=Math.sin(hitA)*rr;
    for(let i=0;i<2;i++){ const kk=Math.max(0,k-i*0.18); if(kk<=0) continue;
      ctx.beginPath(); ctx.arc(ix,iy,kk*rr*2.0,0,TAU);
      ctx.strokeStyle=`rgba(220,250,255,${(1-kk)*0.75})`; ctx.lineWidth=3*(1-kk)+0.8; ctx.stroke(); }
    const fg=ctx.createRadialGradient(ix,iy,0,ix,iy,rr*0.7);
    fg.addColorStop(0,`rgba(255,255,255,${0.55*(hitT/0.55)})`); fg.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=fg; ctx.fillRect(-rr,-rr,rr*2,rr*2); }
  /* ひび割れ（残量低下時） */
  if(crack>0.05){ ctx.strokeStyle=`rgba(230,250,255,${0.35+0.45*crack})`; ctx.lineWidth=1.3;
    const nC=Math.floor(2+crack*5);
    for(let i=0;i<nC;i++){ const a=i*2.399+0.7; let px2=Math.cos(a)*rr*0.25, py2=Math.sin(a)*rr*0.25;
      ctx.beginPath(); ctx.moveTo(px2,py2);
      for(let j=0;j<3;j++){ px2+=Math.cos(a+(j%2?0.55:-0.4))*rr*0.22; py2+=Math.sin(a+(j%2?0.55:-0.4))*rr*0.22;
        ctx.lineTo(px2,py2); } ctx.stroke(); } }
  ctx.restore();
  /* 輪郭: 上側のハイライトと下側の影で球面感 */
  ctx.beginPath(); ctx.arc(0,0,rr,Math.PI*0.95,Math.PI*1.85);
  ctx.strokeStyle=`rgba(235,252,255,${0.9*baseA+0.2})`; ctx.lineWidth=3.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(0,0,rr,Math.PI*0.05,Math.PI*0.8);
  ctx.strokeStyle=`rgba(70,170,255,${0.55*baseA+0.1})`; ctx.lineWidth=2.2; ctx.stroke();
  /* 展開時のセグメント点灯スイープ */
  if(deploy<1){ ctx.beginPath(); ctx.arc(0,0,rr,Math.PI*1.5,Math.PI*1.5+deploy*TAU);
    ctx.strokeStyle=`rgba(255,255,255,${0.85*(1-deploy)})`; ctx.lineWidth=4; ctx.stroke(); }
  ctx.restore();
}
/* 立ち上る光の粉（回さずに上昇＋揺らぎ） */
function risingMotes(x,y,rad,n,color,seed=0,up=46){
  ctx.save(); ctx.globalCompositeOperation='lighter';
  for(let i=0;i<n;i++){ const ph=((AT*0.55+i/n+seed)%1+1)%1;
    const mx=x+Math.sin(i*2.399+seed*7)*rad*0.85+Math.sin(AT*2.2+i*1.7)*5;
    const my=y+rad*0.35-ph*up;
    ctx.globalAlpha=Math.sin(ph*Math.PI)*0.75; ctx.fillStyle=color;
    ctx.beginPath(); ctx.arc(mx,my,1.6+(i%3),0,TAU); ctx.fill(); }
  ctx.restore(); ctx.globalAlpha=1;
}
let W = 0, H = 0, DPR = 1;
let needsDraw = true, qualityLow = false, metaReady = false;
function resize(){ DPR = Math.min(qualityLow?1.25:2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; needsDraw=true;
  const ss=document.getElementById('startScreen');
  if(metaReady && ss && !ss.classList.contains('hidden')) drawBackdrop(); }
addEventListener('resize', resize); resize();
const TAU = Math.PI * 2;
const rnd = (a,b) => a + Math.random()*(b-a);
const pick = arr => arr[Math.floor(Math.random()*arr.length)];
/* アニメーション用イージング（判定・バランスには影響しない見た目専用） */
const clamp01 = v => v<0?0:v>1?1:v;
const easeOutBack = t => { t=clamp01(t); const c=1.70158; return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2); };
const easeOutCubic = t => 1-Math.pow(1-clamp01(t),3);
let AT = 0; /* 画面遷移中も進むアニメーション時計 */

/* ============ スキル定義（武器25 + パッシブ24 + 進化12 = 61種） ============ */
const WEAPONS = {
  blade:  {icon:'🗡️', name:'蒼刃スラッシュ', desc:'最寄りの敵へ扇状の斬撃', cd:0.85},
  bolt:   {icon:'🔮', name:'ネオンボルト', desc:'最寄りの敵へ魔弾を撃つ', cd:0.55},
  orbit:  {icon:'🌀', name:'回転刃オービット', desc:'周囲を回る刃で薙ぎ払う', cd:0},
  thunder:{icon:'⚡', name:'雷撃コール', desc:'ランダムな敵に雷を落とす', cd:1.6},
  bomb:   {icon:'💣', name:'プラズマボム', desc:'爆発する弾を投げ込む', cd:1.9},
  missile:{icon:'🚀', name:'追尾ミサイル', desc:'敵を追いかけるミサイル', cd:1.3},
  aura:   {icon:'✨', name:'聖域オーラ', desc:'周囲の敵に継続ダメージ', cd:0},
  boomer: {icon:'🪃', name:'ブーメラン', desc:'往復して敵を貫く刃', cd:1.4},
  chain:  {icon:'⛓️', name:'連鎖ライトニング', desc:'敵から敵へ跳ねる電撃', cd:1.5},
  poison: {icon:'☠️', name:'毒沼ポイズン', desc:'足元に毒の沼を残す', cd:2.2},
  meteor: {icon:'☄️', name:'メテオレイン', desc:'隕石が降り注ぐ', cd:2.4},
  laser:  {icon:'🔦', name:'回転レーザー', desc:'回転する光線で焼き切る', cd:0},
  drone:  {icon:'🛸', name:'戦闘ドローン', desc:'浮遊砲台が援護射撃', cd:0},
  wave:   {icon:'🌊', name:'斬撃波', desc:'前方へ貫通する衝撃波', cd:1.1},
  frost:  {icon:'❄️', name:'フロストノヴァ', desc:'周囲を凍らせて鈍足化', cd:2.2},
  flame:  {icon:'🔥', name:'炎の軌跡', desc:'移動した跡が燃え続ける', cd:0.35},
  axe:    {icon:'🪓', name:'回転アックス', desc:'弧を描いて飛ぶ大斧', cd:1.6},
  shuriken:{icon:'✴️', name:'手裏剣乱舞', desc:'全方向へ手裏剣を撒く', cd:1.8},
  spear:  {icon:'🔱', name:'貫通スピア', desc:'直線上の敵を貫く槍', cd:1.2},
  cross:  {icon:'✝️', name:'聖なる十字架', desc:'十字に飛んで戻る聖具', cd:1.7},
  blackhole:{icon:'🕳️', name:'ブラックホール', desc:'敵を吸い寄せて潰す', cd:3.8},
  turret: {icon:'🗼', name:'設置タレット', desc:'その場に砲台を設置', cd:5.0},
  wolf:   {icon:'🐺', name:'霊狼サモン', desc:'霊狼が敵に食らいつく', cd:0},
  mine:   {icon:'💥', name:'近接マイン', desc:'踏むと爆発する地雷', cd:1.0},
  tornado:{icon:'🌪️', name:'トルネード', desc:'彷徨う竜巻が敵を巻き込む', cd:3.2},
};
const STATS = {
  power: {icon:'💪', name:'攻撃力アップ', desc:'全ダメージ +10%（複利）'},
  speed: {icon:'👟', name:'移動速度アップ', desc:'移動速度 +8%（複利）'},
  magnet:{icon:'🧲', name:'磁石範囲アップ', desc:'ジェム吸引範囲 +40%（複利）'},
  haste: {icon:'⏩', name:'クールダウン短縮', desc:'攻撃間隔 -8%（複利）'},
  area:  {icon:'⭕', name:'攻撃範囲アップ', desc:'攻撃の範囲 +10%（複利）'},
  vital: {icon:'❤️', name:'体力アップ', desc:'最大HP +25、HP30回復'},
  regen: {icon:'💚', name:'再生アップ', desc:'毎秒HP +0.6回復'},
  armor: {icon:'🛡️', name:'防御アップ', desc:'被ダメージ -2（最低1）'},
  crit:  {icon:'🎯', name:'クリティカル率', desc:'会心率 +6%'},
  critdmg:{icon:'💢', name:'会心ダメージ', desc:'会心ダメージ +35%'},
  lifesteal:{icon:'🩸', name:'吸血', desc:'与ダメージの0.2%回復（上限3HP/秒）'},
  dodge: {icon:'💨', name:'回避アップ', desc:'被弾を4%で回避'},
  xpgain:{icon:'📈', name:'経験値アップ', desc:'経験値 +12%（複利）'},
  luck:  {icon:'🍀', name:'幸運アップ', desc:'拾い物率+0.6%・獲得ソウル+10%・進化/強化が出やすい'},
  duration:{icon:'⏳', name:'持続時間アップ', desc:'効果時間 +15%（複利）'},
  multi: {icon:'🔢', name:'投射物アップ', desc:'投射物+1の確率 +15%'},
  knock: {icon:'👊', name:'ノックバック強化', desc:'吹き飛ばし +25%（複利）'},
  thorns:{icon:'🌵', name:'棘の鎧', desc:'接触した敵に18ダメージで反撃'},
  shield:{icon:'🔰', name:'バリア', desc:'被弾を1回無効化（再展開が速くなる）', max:3},
  healup:{icon:'💖', name:'回復量アップ', desc:'回復効果 +30%（複利）'},
  greed: {icon:'💎', name:'ソウル収集', desc:'獲得ソウル +20%（最大+100%）'},
  proj:  {icon:'🏹', name:'弾速アップ', desc:'投射物の速度・射程 +15%（複利）'},
  growth:{icon:'🌱', name:'成長アップ', desc:'レベルアップ毎に攻撃+1.5%×Lv（複利）'},
  revive:{icon:'🕊️', name:'復活の羽', desc:'一度だけHP半分で復活', max:1},
};
const PASSIVE_ICON = {shield:'fx_shield', healup:'fx_healburst', revive:'fx_healburst', crit:'fx_spark',
  growth:'fx_nature', greed:'fx_gem3', thorns:'fx_poison', dodge:'fx_wave', luck:'fx_star', power:'fx_axe',
  magnet:'fx_pick_magnet', haste:'fx_pick_haste', vital:'fx_pick_heal', regen:'fx_aura', armor:'fx_cross',
  area:'fx_circle', duration:'fx_tornado', multi:'fx_shuriken', knock:'fx_mine', proj:'fx_spear',
  speed:'fx_boomer', xpgain:'fx_gem2', critdmg:'fx_bomb', lifesteal:'fx_evo_wolf'};
/* 進化: 武器Lv5 + 対応パッシブLv3以上で宝箱/レベルアップに出現 */
const EVOS = {
  evo_blade:  {icon:'🌙', name:'進化：月影断空刃', desc:'蒼刃が全周斬撃に進化', base:'blade', need:'crit'},
  evo_bolt:   {icon:'🌌', name:'進化：ギャラクシーボルト', desc:'魔弾が星屑の嵐になる', base:'bolt', need:'multi'},
  evo_orbit:  {icon:'☀️', name:'進化：太陽の輪', desc:'回転刃が炎の輪になる', base:'orbit', need:'area'},
  evo_thunder:{icon:'🌩️', name:'進化：神罰の雷嵐', desc:'雷が連鎖して落ち続ける', base:'thunder', need:'haste'},
  evo_bomb:   {icon:'☢️', name:'進化：核融合ボム', desc:'爆発が連鎖する', base:'bomb', need:'area'},
  evo_missile:{icon:'🛰️', name:'進化：衛星ミサイル群', desc:'ミサイルが倍増する', base:'missile', need:'multi'},
  evo_aura:   {icon:'👼', name:'進化：天界の聖域', desc:'オーラが回復も与える', base:'aura', need:'regen'},
  evo_boomer: {icon:'🦅', name:'進化：鷹のブーメラン', desc:'ブーメランが増えて追尾', base:'boomer', need:'proj'},
  evo_frost:  {icon:'🧊', name:'進化：絶対零度', desc:'敵を完全に凍結させる', base:'frost', need:'duration'},
  evo_flame:  {icon:'🌋', name:'進化：溶岩の道', desc:'炎の軌跡が溶岩になる', base:'flame', need:'power'},
  evo_blackhole:{icon:'🌠', name:'進化：事象の地平線', desc:'ブラックホールが巨大化', base:'blackhole', need:'magnet'},
  evo_wolf:   {icon:'🐺', name:'進化：月狼王', desc:'霊狼が巨大化し2体に', base:'wolf', need:'speed'},
};

/* ============ 敵・エリート/ボス30種 ============ */
const ETYPES = {
  slime:   {hp:14, spd:52, dmg:8,  r:20, xp:1, size:46},
  imp:     {hp:22, spd:74, dmg:10, r:18, xp:2, size:44},
  bat:     {hp:16, spd:112,dmg:9,  r:16, xp:2, size:46},
  skeleton:{hp:55, spd:58, dmg:14, r:20, xp:3, size:50},
  ogre:    {hp:190,spd:40, dmg:22, r:30, xp:10, size:72},
};
/* behavior: tank/charge/shooter/summon/split/shield/fast/poison/frost/explode/healer/teleport/spiral */
const ELITES = [
  {id:'tanker',   name:'鉄壁のオーガ王',   art:'elite_tanker',   beh:'tank',    from:0,   hp:1.6, spd:0.62, dmg:1.5, scale:1.15, tint:0},
  {id:'wolf',     name:'影狼アサシン',     art:'elite_wolf',     beh:'fast',    from:0,   hp:0.8, spd:1.55, dmg:1.2, scale:0.95, tint:0},
  {id:'slimeking',name:'スライムキング',   art:'elite_slimeking',beh:'split',   from:0,   hp:1.1, spd:0.8,  dmg:1.1, scale:1.1,  tint:0},
  {id:'boar',     name:'突進騎士ボア',     art:'elite_boar',     beh:'charge',  from:60,  hp:1.0, spd:0.95, dmg:1.6, scale:1.0,  tint:0},
  {id:'necro',    name:'死霊術師ネクロ',   art:'elite_necro',    beh:'summon',  from:60,  hp:0.9, spd:0.75, dmg:1.0, scale:1.0,  tint:0},
  {id:'eye',      name:'魔眼のウォーロック',art:'elite_eye',     beh:'shooter', from:120, hp:0.85,spd:0.8,  dmg:1.2, scale:1.0,  tint:0},
  {id:'golem',    name:'結晶ゴーレム',     art:'elite_golem',    beh:'shield',  from:120, hp:1.5, spd:0.6,  dmg:1.4, scale:1.1,  tint:0},
  {id:'vampire',  name:'吸血女王ヴァンピーア',art:'elite_vampire',beh:'healer', from:180, hp:1.0, spd:1.05, dmg:1.3, scale:1.0,  tint:0},
  {id:'tanker2',  name:'熔岩の巨人ガルム', art:'elite_tanker',   beh:'explode', from:180, hp:1.7, spd:0.6,  dmg:1.7, scale:1.25, tint:55},
  {id:'wolf2',    name:'雷狼ライカン',     art:'elite_wolf',     beh:'teleport',from:240, hp:0.9, spd:1.4,  dmg:1.4, scale:1.0,  tint:70},
  {id:'slime2',   name:'毒沼スライムロード',art:'elite_slimeking',beh:'poison',from:240, hp:1.2, spd:0.85, dmg:1.2, scale:1.15, tint:110},
  {id:'boar2',    name:'氷結騎士フロストボア',art:'elite_boar',  beh:'frost',   from:300, hp:1.1, spd:1.0,  dmg:1.5, scale:1.05, tint:160},
  {id:'necro2',   name:'骸骨皇帝ボーンロード',art:'elite_necro', beh:'summon',  from:300, hp:1.2, spd:0.8,  dmg:1.3, scale:1.15, tint:45},
  {id:'eye2',     name:'深淵の魔眼アビスアイ',art:'elite_eye',  beh:'spiral',  from:300, hp:1.0, spd:0.85, dmg:1.4, scale:1.1,  tint:200},
  {id:'golem2',   name:'雷晶ゴーレム',     art:'elite_golem',    beh:'shield',  from:360, hp:1.8, spd:0.62, dmg:1.6, scale:1.2,  tint:80},
  {id:'vampire2', name:'月下の女王ルナ',   art:'elite_vampire',  beh:'fast',    from:360, hp:1.1, spd:1.3,  dmg:1.5, scale:1.05, tint:230},
  {id:'tanker3',  name:'氷河の要塞グレイシャル',art:'elite_tanker',beh:'frost',from:360, hp:2.0, spd:0.55, dmg:1.8, scale:1.35, tint:170},
  {id:'wolf3',    name:'血狼ブラッドファング',art:'elite_wolf', beh:'charge',  from:420, hp:1.0, spd:1.5,  dmg:1.7, scale:1.05, tint:300},
  {id:'slime3',   name:'分裂皇帝ミトス',   art:'elite_slimeking',beh:'split',   from:420, hp:1.4, spd:0.9,  dmg:1.4, scale:1.25, tint:280},
  {id:'boar3',    name:'爆炎騎士イグニス', art:'elite_boar',     beh:'explode', from:420, hp:1.2, spd:1.1,  dmg:1.8, scale:1.1,  tint:30},
  {id:'necro3',   name:'疫病の死霊術師',   art:'elite_necro',    beh:'poison',  from:480, hp:1.3, spd:0.85, dmg:1.5, scale:1.1,  tint:120},
  {id:'eye3',     name:'星喰いの魔眼',     art:'elite_eye',      beh:'teleport',from:480, hp:1.1, spd:0.95, dmg:1.6, scale:1.15, tint:260},
  {id:'golem3',   name:'熔岩核ゴーレム',   art:'elite_golem',    beh:'explode', from:480, hp:2.0, spd:0.6,  dmg:1.9, scale:1.3,  tint:320},
  {id:'vampire3', name:'真祖ヴァルキリア', art:'elite_vampire',  beh:'summon',  from:480, hp:1.4, spd:1.15, dmg:1.7, scale:1.15, tint:20},
  {id:'ogreking', name:'魔群の王',         art:'ogre',           beh:'tank',    from:170, hp:2.2, spd:0.7,  dmg:2.0, scale:1.5,  tint:0, boss:true},
  {id:'batqueen', name:'夜魔の女王',       art:'bat',            beh:'spiral',  from:290, hp:1.6, spd:1.2,  dmg:1.7, scale:1.6,  tint:280, boss:true},
  {id:'skellord', name:'骸骨大公',         art:'skeleton',       beh:'summon',  from:350, hp:1.9, spd:0.85, dmg:1.8, scale:1.6,  tint:40, boss:true},
  {id:'impking',  name:'小悪魔大王',       art:'imp',            beh:'charge',  from:410, hp:1.7, spd:1.25, dmg:1.9, scale:1.6,  tint:320, boss:true},
  {id:'slimegod', name:'原初のスライム神', art:'slime',          beh:'split',   from:470, hp:2.4, spd:0.75, dmg:1.8, scale:1.9,  tint:200, boss:true},
  {id:'finalboss',name:'終焉の魔王ネオンロード',art:'elite_vampire',beh:'spiral',from:540,hp:2.8, spd:1.0,  dmg:2.2, scale:1.45, tint:190, boss:true},
];
const FINAL_BOSS_TIME = 540; /* 9:00に最終ボス出現、撃破でクリア */
const WEAPON_SLOTS = 6, PASSIVE_SLOTS = 6;
/* ステージ: 地面の色調・敵構成・倍率・最終ボスが変わる */
const STAGES = {
  neon:{icon:'🌆', name:'ネオン廃墟', desc:'標準', cost:0,
    tint:'rgba(80,40,180,0.10)', fog:'rgba(124,77,255,', mote:['#8be9ff','#ffe082'],
    mixMod:{}, hpMul:1, xpMul:1, soulMul:1, dmgMul:1, finalId:'finalboss', finalName:'終焉の魔王ネオンロード', finalTint:190},
  frost:{icon:'❄️', name:'氷結神殿', desc:'高速敵・易しめ', cost:500,
    tint:'rgba(40,160,255,0.34)', fog:'rgba(120,210,255,', mote:['#b3e5fc','#ffffff'],
    mixMod:{slime:-12,imp:-8,bat:10,skeleton:10}, hpMul:1.08, xpMul:1.08, soulMul:1.05, dmgMul:1.05,
    finalId:'golem3', finalName:'氷獄の熔岩核ゴーレム', finalTint:170},
  abyss:{icon:'🌋', name:'深淵回廊', desc:'重装・高報酬', cost:1200,
    tint:'rgba(255,60,40,0.30)', fog:'rgba(255,110,80,', mote:['#ffab91','#ffe082'],
    mixMod:{slime:-12,imp:-8,skeleton:10,ogre:10}, hpMul:1.32, xpMul:1.10, soulMul:1.5, dmgMul:1.18,
    finalId:'finalboss', finalName:'終焉の魔王ネオンロード・真', finalTint:320},
};
/* キャラ: 初期武器と特性が変わる */
const CHARS = {
  ronin:{icon:'🗡️', name:'蒼刃の浪人', weapon:'blade', desc:'蒼刃・会心+5%', cost:0},
  mage:{icon:'🔮', name:'星屑の魔導士', weapon:'bolt', desc:'ボルト・経験+10%', cost:300},
  warden:{icon:'✨', name:'聖域の守護者', weapon:'aura', desc:'オーラ・HP+25', cost:300},
};
/* ソウルで解放する武器（未解放は3択に出ない） */
const LOCKED_WEAPONS = {meteor:150, laser:150, turret:200, tornado:200, blackhole:250, wolf:250};
/* 難易度: クリアで次が解放。敵HP/ダメージとソウル倍率が上がる */
const DIFFS = [
  {name:'通常', hp:1, dmg:1, soul:1},
  {name:'ハード', hp:1.35, dmg:1.2, soul:1.4},
  {name:'ナイトメア', hp:1.8, dmg:1.45, soul:1.9},
  {name:'インフェルノ', hp:2.4, dmg:1.7, soul:2.6},
];
/* 実績: 条件達成でソウル報酬。check はラン終了時＋累計値で判定 */
const ACHS = [
  {id:'clear1', icon:'🏆', name:'初クリア', desc:'最終ボスを倒す', soul:200, check:(S,L)=>L.clears>=1},
  {id:'clear_frost', icon:'❄️', name:'氷結神殿制覇', desc:'氷結神殿をクリア', soul:300, check:(S,L)=>!!L.stageClears?.frost},
  {id:'clear_abyss', icon:'🌋', name:'深淵踏破', desc:'深淵回廊をクリア', soul:500, check:(S,L)=>!!L.stageClears?.abyss},
  {id:'clear_hard', icon:'🔥', name:'ハード制覇', desc:'ハード以上をクリア', soul:400, check:(S,L)=>(L.maxClearDiff||0)>=1},
  {id:'clear_nightmare', icon:'👹', name:'悪夢制覇', desc:'ナイトメア以上をクリア', soul:800, check:(S,L)=>(L.maxClearDiff||0)>=2},
  {id:'kills5000', icon:'💀', name:'累計5000撃破', desc:'累計撃破数5000', soul:300, check:(S,L)=>L.kills>=5000},
  {id:'kills20000', icon:'☠️', name:'累計20000撃破', desc:'累計撃破数20000', soul:800, check:(S,L)=>L.kills>=20000},
  {id:'boss50', icon:'👑', name:'ボスハンター', desc:'累計ボス撃破50体', soul:500, check:(S,L)=>L.bossKills>=50},
  {id:'evo3', icon:'🌟', name:'進化の達人', desc:'1ランで進化3種', soul:300, check:S=>Object.keys(S.evos).length>=3},
  {id:'evo5', icon:'🌌', name:'進化の極み', desc:'1ランで進化5種', soul:600, check:S=>Object.keys(S.evos).length>=5},
  {id:'combo200', icon:'🔥', name:'コンボ200', desc:'最大コンボ200', soul:300, check:S=>S.maxCombo>=200},
  {id:'lv40', icon:'📈', name:'レベル40到達', desc:'1ランでLv40', soul:300, check:S=>S.level>=40},
  {id:'nodmg', icon:'🛡️', name:'無傷の勝利', desc:'被ダメージ30以下でクリア', soul:600, check:S=>S.cleared && (S.dmgTaken||0)<=30},
  {id:'souls5000', icon:'💎', name:'ソウル長者', desc:'累計獲得ソウル5000', soul:500, check:(S,L)=>L.souls>=5000},
];
/* 1分ごとの章: スポーン率（体/秒）と敵構成（slime/imp/bat/skeleton/ogre の重み）。
   流入HP/秒が想定DPSを大きく超えないよう設計し、山場と静寂の起伏を付ける */
const CHAPTERS = [
  {name:'第1章 静かな廃墟', rate:1.5, mix:[55,45,0,0,0]},
  {name:'第2章 蠢く影',     rate:2.0, mix:[50,35,15,0,0]},
  {name:'第3章 包囲の兆し', rate:3.0, mix:[40,30,20,10,0], pattern:'ring'},
  {name:'第4章 骸骨の行進', rate:2.6, mix:[35,25,20,20,0]},
  {name:'第5章 敵の壁',     rate:3.8, mix:[30,25,20,20,5], pattern:'wall'},
  {name:'第6章 小休止',     rate:3.2, mix:[25,20,20,25,10]},
  {name:'第7章 突進隊列',   rate:4.6, mix:[20,20,20,30,10], pattern:'line'},
  {name:'第8章 深まる闇',   rate:4.3, mix:[15,20,20,35,10]},
  {name:'第9章 大群の奔流', rate:5.9, mix:[10,15,20,40,15], pattern:'rush'},
  {name:'最終章 終焉の魔王', rate:5.6, mix:[10,15,20,40,15]},
];
const MID_BOSS_TIMES = [180,300,420,480];
const chapterAt = t => CHAPTERS[Math.min(CHAPTERS.length-1, Math.floor(t/60))];

/* ============ メタ進行（恒久強化） ============ */
const META_KEY = 'neon_survivor_meta_v1';
const META_DEFS = {
  mhp:{icon:'❤️',name:'体力',max:10,cost:30,desc:'最大HP+12/Lv'}, matk:{icon:'💪',name:'攻撃',max:10,cost:40,desc:'攻撃+5%/Lv'},
  mspd:{icon:'👟',name:'速度',max:5,cost:40,desc:'速度+3%/Lv'}, mmag:{icon:'🧲',name:'磁石',max:5,cost:30,desc:'吸引+22/Lv'},
  mreroll:{icon:'🎲',name:'リロール',max:3,cost:80,desc:'リロール+1/Lv'}, mrevive:{icon:'🕊️',name:'復活',max:1,cost:300,desc:'1回だけ復活'},
};
let meta = {souls:0, up:{}, unlocks:{}, selStage:'neon', selChar:'ronin', diff:0, ach:{},
  life:{kills:0,bossKills:0,clears:0,souls:0,stageClears:{},maxClearDiff:-1},
  sound:true, vibe:true, quality:'high', seenHint:{}};
try{ const raw=JSON.parse(localStorage.getItem(META_KEY) || '{}');
  if(raw && typeof raw==='object' && !Array.isArray(raw)) meta = Object.assign(meta, raw); }catch(_){}
/* 壊れた/旧形式metaの型検証と上限クランプ */
{ const num=(v,d=0)=>Number.isFinite(+v)?+v:d;
  meta.souls=Math.max(0,Math.floor(num(meta.souls)));
  meta.up=(meta.up&&typeof meta.up==='object'&&!Array.isArray(meta.up))?meta.up:{};
  for(const [k,d] of Object.entries(META_DEFS)) meta.up[k]=Math.max(0,Math.min(d.max,Math.floor(num(meta.up[k]))));
  for(const k of Object.keys(meta.up)) if(!META_DEFS[k]) delete meta.up[k];
  const validUnlocks=new Set([...Object.keys(STAGES).map(id=>'stage_'+id),
    ...Object.keys(CHARS).map(id=>'char_'+id), ...Object.keys(LOCKED_WEAPONS).map(id=>'weapon_'+id)]);
  meta.unlocks=(meta.unlocks&&typeof meta.unlocks==='object'&&!Array.isArray(meta.unlocks))?meta.unlocks:{};
  for(const k of Object.keys(meta.unlocks)){ if(!validUnlocks.has(k)||!meta.unlocks[k]) delete meta.unlocks[k]; else meta.unlocks[k]=1; }
  meta.ach=(meta.ach&&typeof meta.ach==='object'&&!Array.isArray(meta.ach))?meta.ach:{};
  for(const k of Object.keys(meta.ach)) if(!ACHS.some(a=>a.id===k)) delete meta.ach[k];
  const L=(meta.life&&typeof meta.life==='object'&&!Array.isArray(meta.life))?meta.life:{};
  meta.life={kills:Math.max(0,Math.floor(num(L.kills))),bossKills:Math.max(0,Math.floor(num(L.bossKills))),
    clears:Math.max(0,Math.floor(num(L.clears))),souls:Math.max(0,Math.floor(num(L.souls))),
    stageClears:(L.stageClears&&typeof L.stageClears==='object')?Object.fromEntries(Object.keys(STAGES).filter(id=>L.stageClears[id]).map(id=>[id,1])):{},
    maxClearDiff:Math.max(-1,Math.min(DIFFS.length-1,Math.floor(num(L.maxClearDiff,-1))))};
  meta.diff=Math.max(0,Math.min(DIFFS.length-1,Math.floor(num(meta.diff))));
  if(meta.diff>meta.life.maxClearDiff+1) meta.diff=Math.max(0,meta.life.maxClearDiff+1);
  meta.sound=meta.sound!==false; meta.vibe=meta.vibe!==false;
  meta.quality=meta.quality==='low'?'low':'high';
  meta.seenHint=(meta.seenHint&&typeof meta.seenHint==='object')?meta.seenHint:{};
}
if(!Object.prototype.hasOwnProperty.call(STAGES,meta.selStage) || (STAGES[meta.selStage].cost>0 && !meta.unlocks['stage_'+meta.selStage])) meta.selStage='neon';
if(!Object.prototype.hasOwnProperty.call(CHARS,meta.selChar) || (CHARS[meta.selChar].cost>0 && !meta.unlocks['char_'+meta.selChar])) meta.selChar='ronin';
metaReady = true;
const diffUnlocked = i => i===0 || meta.life.maxClearDiff>=i-1;
const stageUnlocked = id => STAGES[id].cost===0 || !!meta.unlocks['stage_'+id];
const charUnlocked = id => CHARS[id].cost===0 || !!meta.unlocks['char_'+id];
const weaponUnlocked = id => !(id in LOCKED_WEAPONS) || !!meta.unlocks['weapon_'+id];
function buyUnlock(key, cost){ if(meta.unlocks[key] || meta.souls<cost) return false;
  meta.souls-=cost; meta.unlocks[key]=1; saveMeta(); beep(1318,0.16,'triangle',0.05); return true; }
/* 誤購入防止: 1回目のタップで確認状態にし、2回目で購入 */
let armedBtn=null, armedTimer=0;
function armOrBuy(btn, label, exec){
  if(armedBtn===btn){ armedBtn=null; clearTimeout(armedTimer); exec(); return; }
  disarm(); armedBtn=btn; btn.classList.add('armed');
  btn.dataset.orig=btn.innerHTML; btn.innerHTML=`⚠ もう一度タップで${label}`;
  beep(660,0.08,'triangle',0.03);
  armedTimer=setTimeout(disarm, 3200);
}
function disarm(){ if(armedBtn){ armedBtn.classList.remove('armed');
    if(armedBtn.dataset.orig) armedBtn.innerHTML=armedBtn.dataset.orig; armedBtn=null; }
  clearTimeout(armedTimer); }
function renderSelect(){
  const sr=$('stageRow'), cr=$('charRow'); if(!sr||!cr) return;
  sr.innerHTML = Object.entries(STAGES).map(([id,st])=>{ const un=stageUnlocked(id), sel=meta.selStage===id;
    return `<button class="selCard${sel?' sel':''}${un?'':' locked'}" data-stage="${id}" type="button">
      <div class="sic">${st.icon}</div><div class="snm">${st.name}</div><div class="sds">${st.desc}</div>
      <div class="scost">${un?(sel?'選択中':'タップで選択'):'🔒 💎'+st.cost+'で解放'}</div></button>`; }).join('');
  cr.innerHTML = Object.entries(CHARS).map(([id,ch])=>{ const un=charUnlocked(id), sel=meta.selChar===id;
    return `<button class="selCard${sel?' sel':''}${un?'':' locked'}" data-char="${id}" type="button">
      <div class="sic">${iconHtml(WICON[ch.weapon], ch.icon)}</div><div class="snm">${ch.name}</div><div class="sds">${ch.desc}</div>
      <div class="scost">${un?(sel?'選択中':'タップで選択'):'🔒 💎'+ch.cost+'で解放'}</div></button>`; }).join('');
  sr.querySelectorAll('[data-stage]').forEach(b=>b.onclick=()=>{ const id=b.dataset.stage;
    if(stageUnlocked(id)){ disarm(); meta.selStage=id; saveMeta(); renderSelect(); renderMeta(); drawBackdrop(); }
    else if(meta.souls<STAGES[id].cost){ beep(220,0.12,'square',0.03); banner(`💎 ソウルが足りない（必要${STAGES[id].cost}）`); }
    else armOrBuy(b, `解放 💎${STAGES[id].cost}`, ()=>{
      if(buyUnlock('stage_'+id, STAGES[id].cost)){ meta.selStage=id; saveMeta(); banner(`🔓 ${STAGES[id].name} 解放！`); }
      renderSelect(); renderMeta(); drawBackdrop(); }); });
  cr.querySelectorAll('[data-char]').forEach(b=>b.onclick=()=>{ const id=b.dataset.char;
    if(charUnlocked(id)){ disarm(); meta.selChar=id; saveMeta(); renderSelect(); renderMeta(); }
    else if(meta.souls<CHARS[id].cost){ beep(220,0.12,'square',0.03); banner(`💎 ソウルが足りない（必要${CHARS[id].cost}）`); }
    else armOrBuy(b, `解放 💎${CHARS[id].cost}`, ()=>{
      if(buyUnlock('char_'+id, CHARS[id].cost)){ meta.selChar=id; saveMeta(); banner(`🔓 ${CHARS[id].name} 解放！`); }
      renderSelect(); renderMeta(); }); });
  const dr=$('diffRow');
  if(dr){ dr.innerHTML=DIFFS.map((d,i)=>{ const un=diffUnlocked(i), sel=meta.diff===i;
      return `<button class="diffBtn${sel?' sel':''}${un?'':' locked'}" data-diff="${i}" type="button">${un?'':'🔒 '}${d.name}<small>💎×${d.soul}</small></button>`; }).join('');
    dr.querySelectorAll('[data-diff]').forEach(b=>b.onclick=()=>{ const i=+b.dataset.diff;
      if(diffUnlocked(i)){ meta.diff=i; saveMeta(); renderSelect(); }
      else { beep(220,0.12,'square',0.03); banner(`🔒 ${DIFFS[i-1].name}をクリアで解放`); } }); }
}
function renderUnlocks(){
  const box=$('unlockBox'); if(!box) return;
  const locked=Object.entries(LOCKED_WEAPONS).filter(([id])=>!weaponUnlocked(id));
  if(!locked.length){ box.innerHTML='<div class="uTitle">🔓 武器は全て解放済み</div>'; return; }
  box.innerHTML='<details class="unlockDetails"><summary class="uTitle">🔒 武器解放（ソウルで3択に追加）▸</summary><div class="metaRow">'+
    locked.map(([id,cost])=>`<button class="metaBtn" data-unlock="${id}" ${meta.souls<cost?'disabled':''}>${iconHtml(WICON[id],WEAPONS[id].icon)}${WEAPONS[id].name}<small>💎${cost}・${WEAPONS[id].desc}</small></button>`).join('')+'</div></details>';
  box.querySelectorAll('[data-unlock]').forEach(b=>b.onclick=()=>{ const id=b.dataset.unlock;
    armOrBuy(b, `解放 💎${LOCKED_WEAPONS[id]}`, ()=>{
      if(buyUnlock('weapon_'+id, LOCKED_WEAPONS[id])){ banner(`🔓 ${WEAPONS[id].name} 解放！`); renderMeta(); } }); });
}
function saveMeta(){ try{ localStorage.setItem(META_KEY, JSON.stringify(meta)); }catch(_){} }
function renderMeta(){
  const box = $('metaBox'); if(!box) return;
  box.innerHTML = `<div class="souls">💎 ソウル ${meta.souls}</div><div class="metaRow">` +
    Object.entries(META_DEFS).map(([k,d])=>{ const lv = meta.up[k]||0, cost = d.cost*(lv+1), maxed = lv>=d.max;
      return `<button class="metaBtn" data-meta="${k}" ${maxed||meta.souls<cost?'disabled':''}>${d.icon}${d.name} Lv${lv}${maxed?' MAX':' 💎'+cost}<small>${d.desc}</small></button>`; }).join('') + '</div>';
  box.querySelectorAll('[data-meta]').forEach(b => b.onclick = () => { const k=b.dataset.meta, d=META_DEFS[k], lv=meta.up[k]||0, cost=d.cost*(lv+1);
    if(lv<d.max && meta.souls>=cost) armOrBuy(b, `強化 💎${cost}`, ()=>{
      meta.souls-=cost; meta.up[k]=lv+1; saveMeta(); renderMeta(); beep(1046,0.12,'triangle',0.04); }); });
  renderUnlocks();
}

let S = null, raf = 0, lastT = 0, soundOn = meta.sound!==false, audio = null, bgmT = 0, bgmStep = 0, runGen = 0;
qualityLow = meta.quality==='low';
function beep(f, d=0.07, type='square', v=0.03){ if(!soundOn) return; try{ audio ||= new (window.AudioContext||window.webkitAudioContext)();
  if(audio.state==='suspended') audio.resume(); const o=audio.createOscillator(), g=audio.createGain(); o.type=type; o.frequency.value=f; g.gain.setValueAtTime(v,audio.currentTime); g.gain.exponentialRampToValueAtTime(0.0001,audio.currentTime+d); o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime+d);}catch(_){} }
const BGM_NOTES = [220,0,261.6,0,329.6,0,261.6,0,196,0,246.9,0,293.7,0,246.9,0,174.6,0,220,0,261.6,0,220,0,164.8,0,196,0,246.9,0,0,0];
function vibrate(ms){ if(meta.vibe && navigator.vibrate) try{ navigator.vibrate(ms); }catch(_){} }
/* ラン世代管理: 旧ランのタイマーが新ラン/ポーズに漏れない */
function later(fn, ms){ const gen=runGen, st=S;
  setTimeout(()=>{ if(gen===runGen && S===st) fn(); }, ms); }
function bgm(dt){ if(!soundOn || !S || S.mode!=='play') return; bgmT -= dt; if(bgmT<=0){ bgmT = 0.21; const n = BGM_NOTES[bgmStep++ % BGM_NOTES.length]; if(n) beep(n,0.19,'triangle',0.016); if(bgmStep%8===0) beep(55,0.3,'sine',0.03); } }

function newState(){
  const up = meta.up, stage = STAGES[meta.selStage], char = CHARS[meta.selChar];
  const maxHp = 100+(up.mhp||0)*12+(meta.selChar==='warden'?25:0);
  return { mode:'play', t:0, kills:0, level:1, xp:0, xpNext:5, pendingLevels:0, cleared:false, endless:false, recorded:false,
    stageId:meta.selStage, charId:meta.selChar, stage, diff:meta.diff, diffDef:DIFFS[meta.diff], dmgTaken:0,
    px:0, py:0, hp:maxHp, maxHp, face:1, hurtCd:0, orbitA:0, laserA:0, walkT:0, moving:false,
    stats:{power:1+(up.matk||0)*0.05, speed:1+(up.mspd||0)*0.03, magnet:125+(up.mmag||0)*22, haste:1, area:meta.selChar==='warden'?1.15:1,
      regen:meta.selChar==='warden'?0.4:0, armor:0,
      crit:0.05+(meta.selChar==='ronin'?0.05:0), critdmg:1.6, lifesteal:0, dodge:0,
      xpgain:meta.selChar==='mage'?1.10:1, luck:0, duration:1, multi:0, knock:1, thorns:0, shieldCd:0, shieldMax:0,
      healup:1, greed:1, proj:1, growth:0},
    weapons:{[char.weapon]:1}, statLv:{}, evos:{}, cds:{},
    enemies:[], projs:[], gems:[], parts:[], texts:[], strikes:[], booms:[], zones:[], pickups:[], eprojs:[], turrets:[], wolves:[], chests:[],
    spawnAcc:0, chapter:-1, eliteT:40, bossIdx:0, pendingPattern:null, pendingBooms:[], finalWarned:false, finalSpawned:false, finalEnraged:false, clearT:0,
    patternDone:{}, pickupT:38, boss:null, shake:0, hitstop:0, combo:0, comboT:0, maxCombo:0,
    rerolls:2+(up.mreroll||0), revives:Math.min(1,up.mrevive||0), soulsEarned:0, eliteCount:0, bossKills:0, chestQueue:0, newAchs:[], prevBest:null,
    gemMergeT:0, lsUsed:0, lsSec:-1,
    pvx:0, pvy:0, lean:0, atkT:0, hurtVisT:0, shieldPopT:0, shieldHitT:0, shieldHitA:0, shieldDeployT:0, shieldWasReady:false,
    reviveT:0, dodgeT:0, thornT:0, thornA:0, droneFireT:0, levelPopAt:-9, trailT:0, ghosts:[], after:[] };
}
const keys = {}; let joy = null;
addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; if(e.key === 'Escape' && S && S.mode === 'play') pauseGame(); });
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
cv.addEventListener('pointerdown', e => { if(joy) return; if(audio && audio.state==='suspended') audio.resume(); joy = {id:e.pointerId, sx:e.clientX, sy:e.clientY, dx:0, dy:0}; showStick(e.clientX, e.clientY, 0, 0); try{cv.setPointerCapture(e.pointerId);}catch(_){} });
cv.addEventListener('pointermove', e => { if(!joy || e.pointerId !== joy.id) return; let dx = e.clientX - joy.sx, dy = e.clientY - joy.sy; const d = Math.hypot(dx, dy); if(d > 55){ dx = dx/d*55; dy = dy/d*55; } joy.dx = dx/55; joy.dy = dy/55; showStick(joy.sx, joy.sy, dx, dy); });
const endJoy = e => { if(joy && e.pointerId === joy.id){ joy = null; $('stick').classList.add('hidden'); } };
cv.addEventListener('pointerup', endJoy); cv.addEventListener('pointercancel', endJoy);
function showStick(x, y, dx, dy){ const st = $('stick'); st.classList.remove('hidden'); st.style.left = x+'px'; st.style.top = y+'px'; $('stickKnob').style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; }

function fmt(t){ const m = Math.floor(t/60), s = Math.floor(t%60); return m + ':' + String(s).padStart(2,'0'); }
let bannerTimer = 0;
function banner(txt, warn=false){ const b = $('banner'); b.textContent = txt; b.classList.toggle('warn', warn); b.classList.remove('hidden');
  try{ b.animate([{transform:'scale(0.6)',opacity:0},{transform:'scale(1.12)',opacity:1,offset:0.55},{transform:'scale(1)',opacity:1}],{duration:420,easing:'cubic-bezier(.2,1.4,.4,1)'}); }catch(_){}
  clearTimeout(bannerTimer); const gen=runGen;
  bannerTimer = setTimeout(() => { if(gen===runGen) b.classList.add('hidden'); }, 2200); }
function bestText(){ try{ const g = globalThis.MiniGamePortalPlayerStore?.load()?.games?.['neon-survivor']; const r = g?.records || {};
  if(r.bestTime) return `最高生存 ${fmt(r.bestTime.value)} ／ 最高Lv ${r.bestLevel?.value||0} ／ 総撃破 ${r.totalKills?.value||0}` +
    (r.clearCount?.value?` ／ クリア ${r.clearCount.value}回`:''); }catch(_){} return ''; }
$('bestRecord').textContent = bestText(); renderMeta(); renderSelect();

function startGame(){ runGen++; disarm(); S = newState();
  try{ const g=globalThis.MiniGamePortalPlayerStore?.load()?.games?.['neon-survivor'];
    S.prevBest={time:g?.records?.bestTime?.value||0, level:g?.records?.bestLevel?.value||0}; }catch(_){ S.prevBest={time:0,level:0}; }
  $('startScreen').classList.add('hidden'); $('resultScreen').classList.add('hidden'); $('pauseScreen').classList.add('hidden'); $('levelScreen').classList.add('hidden'); $('dexScreen')?.classList.add('hidden'); $('hud').classList.remove('hidden');
  $('bossWrap').classList.add('hidden'); joy=null; $('stick').classList.add('hidden');
  for(let i=0;i<6;i++){ const a=i/6*TAU+rnd(-0.3,0.3), d=rnd(250,330);
    spawnEnemy(i<4?'slime':'imp',{x:S.px+Math.cos(a)*d,y:S.py+Math.sin(a)*d}); }
  updateHud(true); updateWeaponIcons(); lastT = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  S.chapter=0; banner(CHAPTERS[0].name);
  if(!meta.seenHint.move){ showHint('👆 ドラッグで移動！攻撃は自動だよ'); } }
let hintTimer=0;
function showHint(txt){ const h=$('hint'); if(!h) return; h.textContent=txt; h.classList.remove('hidden');
  clearTimeout(hintTimer); const gen=runGen;
  hintTimer=setTimeout(()=>{ if(gen===runGen) h.classList.add('hidden'); }, 4200); }
function hideHint(){ $('hint')?.classList.add('hidden'); clearTimeout(hintTimer); }
function pauseGame(){ if(!S || S.mode !== 'play') return; S.mode = 'pause'; needsDraw=true; renderSettings(); $('buildList').innerHTML = buildHtml(); $('pauseScreen').classList.remove('hidden'); }
function evoForWeapon(id){ return Object.entries(EVOS).find(([,ev])=>ev.base===id); }
function recipeText(weaponId){ const f=evoForWeapon(weaponId); if(!f) return '';
  const [eid,ev]=f; if(S.evos[eid]) return `🌟 ${ev.name} 進化済み`;
  const wlv=S.weapons[weaponId]||0, plv=S.statLv[ev.need]||0;
  return `進化「${ev.name.replace('進化：','')}」：武器Lv5（${wlv}）＋${STATS[ev.need].name}Lv3（${plv}）`; }
function buildHtml(compact=false){
  const wEntries=Object.entries(S.weapons), sEntries=Object.entries(S.statLv);
  let h=`<div class="slotHead">武器 ${wEntries.length}/${WEAPON_SLOTS}</div>`;
  h+=wEntries.map(([k,v])=>{ const r=compact?'':recipeText(k);
    return `${iconHtml(WICON[k],WEAPONS[k].icon)} ${WEAPONS[k].name} Lv${v}`+(r?`<br><span class="recipe">　${r}</span>`:''); }).join(compact?' ／ ':'<br>');
  const ev=Object.keys(S.evos);
  if(ev.length) h+=`<div class="slotHead">進化 ${ev.length}種</div>`+ev.map(k=>`${iconHtml(EICON[k],EVOS[k].icon)} ${EVOS[k].name}`).join('<br>');
  h+=`<div class="slotHead">パッシブ ${sEntries.length}/${PASSIVE_SLOTS}</div>`;
  h+=sEntries.length?sEntries.map(([k,v])=>`${iconHtml(PASSIVE_ICON[k],STATS[k].icon)} ${STATS[k].name} Lv${v}`).join(compact?' ／ ':'<br>'):'（なし）';
  if(compact) return h;
  const st=S.stats;
  h+=`<div class="slotHead">合計ステータス</div><div class="dex">`+
    `攻撃×${st.power.toFixed(2)}／速度×${st.speed.toFixed(2)}／範囲×${st.area.toFixed(2)}／間隔×${st.haste.toFixed(2)}<br>`+
    `会心${Math.round(st.crit*100)}%（×${st.critdmg.toFixed(2)}）／防御-${st.armor}／回避${Math.round(st.dodge*100)}%／再生${st.regen.toFixed(1)}/秒<br>`+
    `磁石${Math.round(st.magnet)}／経験値×${st.xpgain.toFixed(2)}／ソウル×${(st.greed*(1+st.luck*0.1)).toFixed(2)}／被ダメ計${Math.round(S.dmgTaken||0)}</div>`;
  h+=`<details><summary>📖 進化レシピ図鑑（全${Object.keys(EVOS).length}種）</summary><div class="dex">`+
    Object.entries(EVOS).map(([eid,ev])=>{ const got=!!S.evos[eid];
      return `<span class="${got?'got':''}">${got?'🌟':'・'}${ev.name.replace('進化：','')}＝${WEAPONS[ev.base].name}Lv5＋${STATS[ev.need].name}Lv3</span>`; }).join('<br>')+
    '</div></details>';
  return h;
}
$('startBtn').onclick = startGame; $('retryBtn').onclick = startGame;
$('resumeBtn').onclick = () => { if(!S || S.mode!=='pause') return; $('pauseScreen').classList.add('hidden'); S.mode = 'play'; lastT = performance.now(); };
$('pauseBtn').onclick = pauseGame;
function renderSettings(){ $('soundBtn').textContent = soundOn ? '🔊 サウンド ON' : '🔇 サウンド OFF';
  const vb=$('vibeBtn'); if(vb) vb.textContent = meta.vibe ? '📳 振動 ON' : '📴 振動 OFF';
  const qb=$('qualityBtn'); if(qb) qb.textContent = meta.quality==='low' ? '🎨 画質 軽量' : '🎨 画質 高'; }
$('soundBtn').onclick = () => { soundOn = !soundOn; meta.sound=soundOn; saveMeta(); renderSettings(); if(soundOn) beep(880,0.1,'triangle',0.04); };
if($('vibeBtn')) $('vibeBtn').onclick = () => { meta.vibe=!meta.vibe; saveMeta(); renderSettings(); vibrate(30); };
if($('qualityBtn')) $('qualityBtn').onclick = () => { meta.quality=meta.quality==='low'?'high':'low'; qualityLow=meta.quality==='low'; saveMeta(); renderSettings(); resize(); needsDraw=true; };
renderSettings();
const toStart = () => { recordRun(); runGen++; S = null; joy=null; $('stick').classList.add('hidden');
  for(const k of Object.keys(keys)) keys[k]=false; hideHint(); disarm();
  cancelAnimationFrame(raf); $('hud').classList.add('hidden'); $('bossWrap').classList.add('hidden');
  $('pauseScreen').classList.add('hidden'); $('resultScreen').classList.add('hidden'); $('levelScreen').classList.add('hidden');
  $('startScreen').classList.remove('hidden'); $('bestRecord').textContent = bestText(); renderMeta(); renderSelect(); drawBackdrop(); };
$('quitBtn').onclick = toStart; $('backBtn').onclick = toStart;
$('endlessBtn').onclick = () => { if(!S || S.mode!=='result' || !S.cleared) return;
  $('resultScreen').classList.add('hidden'); S.endless = true; S.mode = 'play'; S.recorded = false;
  S.hurtCd = 1.0; S.clearT = 0; S.eliteT = S.t + 30; S.nextEndlessBossT = S.t + 180;
  lastT = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); banner('エンドレス開始！'); };

function checkAchievements(){ if(!S) return;
  for(const a of ACHS){ if(meta.ach[a.id]) continue;
    let ok=false; try{ ok=a.check(S, meta.life); }catch(_){}
    if(ok){ meta.ach[a.id]=1; meta.souls+=a.soul; S.soulsEarned+=a.soul; meta.life.souls+=a.soul;
      S.newAchs.push(a); } } }
function recordRun(){ if(!S || S.recorded) return;
  if(S.t < 3 && S.kills===0 && S.soulsEarned===0) return;
  S.recorded = true;
  const prev = S._rec || {t:0,kills:0,eliteCount:0,bossKills:0,clearCounted:false};
  const clearBonus = (S.cleared && !prev.clearCounted) ? 120 : 0;
  const soulMul = S.stats.greed * (1+S.stats.luck*0.1) * S.stage.soulMul * S.diffDef.soul;
  const earned = Math.round(((S.t-prev.t)/5 + (S.kills-prev.kills)*0.05 +
    (S.eliteCount-prev.eliteCount)*8 + (S.bossKills-(prev.bossKills||0))*25 + clearBonus) * soulMul);
  const firstRecord = !S._rec;
  S._rec = {t:S.t, kills:S.kills, eliteCount:S.eliteCount, bossKills:S.bossKills, clearCounted:prev.clearCounted||S.cleared};
  S.soulsEarned += earned; meta.souls += earned;
  meta.life.kills += S.kills-prev.kills;
  meta.life.bossKills += S.bossKills-(prev.bossKills||0);
  meta.life.souls += earned;
  if(clearBonus){ meta.life.clears++;
    meta.life.stageClears[S.stageId]=1;
    if(S.diff>meta.life.maxClearDiff) meta.life.maxClearDiff=S.diff; }
  checkAchievements(); saveMeta();
  const store = globalThis.MiniGamePortalPlayerStore; if(!store?.recordPlay) return;
  const mutate = g => { const rv = (k) => store.recordValue(g, k);
    store.setRecord(g, 'bestTime', '最高生存時間（秒）', Math.max(rv('bestTime'), Math.floor(S.t)), 'number');
    store.setRecord(g, 'bestLevel', '最高レベル', Math.max(rv('bestLevel'), S.level), 'number');
    store.setRecord(g, 'totalKills', '総撃破数', rv('totalKills') + (S.kills-prev.kills), 'number');
    store.setRecord(g, 'clearCount', 'クリア回数', rv('clearCount') + (clearBonus?1:0), 'number');
    store.setRecord(g, 'bestEvos', '最大進化数', Math.max(rv('bestEvos'), Object.keys(S.evos).length), 'number');
    store.setRecord(g, 'totalBossKills', '総ボス撃破数', rv('totalBossKills') + (S.bossKills-(prev.bossKills||0)), 'number');
    store.setRecord(g, 'bestCombo', '最大コンボ', Math.max(rv('bestCombo'), S.maxCombo), 'number');
    store.setRecord(g, 'totalTime', '総プレイ時間（秒）', rv('totalTime') + Math.floor(S.t-prev.t), 'number');
  };
  try{ if(firstRecord) store.recordPlay('neon-survivor', 'ネオンサバイバー', mutate);
    else { /* エンドレス継続分はプレイ回数を増やさず記録だけ差分更新 */
      const data=store.load(); const g=data.games['neon-survivor'];
      if(g){ mutate(g); store.save(data); } else store.recordPlay('neon-survivor','ネオンサバイバー',mutate); }
  }catch(_){} }

function spawnPos(){ const ang = Math.random()*TAU, dx=Math.cos(ang), dy=Math.sin(ang);
  const edge=Math.min((W/2)/Math.max(0.12,Math.abs(dx)), (H/2)/Math.max(0.12,Math.abs(dy)));
  const dist = edge + (S.t<60?36:74);
  return {x:S.px + dx*dist, y:S.py + dy*dist}; }
function pickAlive(){ const alive=S.enemies.filter(e=>!e.dead);
  return alive.length?alive[Math.floor(Math.random()*alive.length)]:null; }
function spawnEnemy(kind, opts={}){
  const base = ETYPES[kind]; const mins = S.t/60;
  const late = Math.max(0, mins-7);
  const hpMul = (1 + mins*0.34 + Math.pow(mins,1.7)*0.045 + late*0.14) * S.stage.hpMul * S.diffDef.hp;
  const p = opts.x!==undefined ? {x:opts.x,y:opts.y} : spawnPos();
  const e = { kind, art:kind, x:p.x, y:p.y, hp:base.hp*hpMul, maxHp:base.hp*hpMul,
    spd:base.spd*rnd(0.9,1.15)*(1+mins*0.015+late*0.02), dmg:base.dmg*(1+mins*0.07+late*0.07)*S.stage.dmgMul*S.diffDef.dmg, r:base.r, xp:Math.round(base.xp*S.stage.xpMul), size:base.size,
    elite:false, boss:false, flash:0, touchCd:0, wob:Math.random()*6.28, kx:0, ky:0,
    slowT:0, slowF:1, burnT:0, burnDps:0, poisonT:0, poisonDps:0, frozenT:0, beh:null, behT:rnd(1,2.5), state:0, shieldHp:0, bornT:S.t, squashT:0, enterT:0 };
  S.enemies.push(e); return e;
}
function spawnElite(def, boss=false, final=false){
  const mins = S.t/60, baseHp = (260 + mins*110 + Math.pow(mins,1.8)*14) * S.diffDef.hp;
  /* ボスHP: 後半ほど相対的に弱くならないよう時間で引き上げ（撃破30〜45秒目安） */
  const bossTimeMul = 1 + Math.max(0, mins-3)*0.38;
  const bossHp = (900 + mins*420) * (def.hp/2) * bossTimeMul * S.diffDef.hp;
  const p = spawnPos();
  const name = final ? S.stage.finalName : def.name;
  const tint = final ? S.stage.finalTint : (def.tint||0);
  const e = { kind:def.art, art:def.art, name, beh:def.beh, tint,
    x:p.x, y:p.y, hp:(boss?bossHp:baseHp*def.hp)*S.stage.hpMul, maxHp:(boss?bossHp:baseHp*def.hp)*S.stage.hpMul,
    spd:58*def.spd*(final?1.05:1), dmg:(10+mins*1.2)*(0.7+def.dmg*0.3)*(final?1.35:boss?1.25:1)*S.stage.dmgMul*S.diffDef.dmg, r:34*def.scale*(boss?1.35:1)*(final?1.0:1),
    xp:final?300:boss?160:40, size:104*def.scale*(boss?1.35:1)*(final?1.0:1), elite:!boss, boss, final, flash:0, touchCd:0,
    wob:Math.random()*6.28, kx:0, ky:0, slowT:0, slowF:1, burnT:0, burnDps:0, poisonT:0, poisonDps:0, frozenT:0,
    behT:2, state:0, vx:0, vy:0, bornT:S.t, squashT:0, enterT:0.9, phase:0,
    shieldHp:def.beh==='shield' ? baseHp*def.hp*0.45*S.stage.hpMul : 0, shieldMaxHp:def.beh==='shield' ? baseHp*def.hp*0.45*S.stage.hpMul : 0 };
  S.enemies.push(e); if(!boss) S.eliteCount++;
  banner(final ? `⚠ 最終ボス「${name}」出現！倒せばクリア！` : boss ? `⚠ ボス「${name}」出現！` : `⚠ エリート「${name}」接近！`, true);
  beep(boss?110:196, 0.45, 'sawtooth', 0.05); S.shake = Math.max(S.shake, boss?9:5); vibrate(boss?60:25);
  if(boss){ S.boss = e; $('bossName').textContent = '👹 ' + name; $('bossWrap').classList.remove('hidden');
    try{ $('bossWrap').animate([{transform:'translateY(-26px) scale(0.9)',opacity:0},{transform:'translateY(0) scale(1)',opacity:1}],{duration:480,easing:'cubic-bezier(.2,1.4,.4,1)'}); }catch(_){} }
  return e;
}
function spawnFinalBoss(){ const def = ELITES.find(d=>d.id===S.stage.finalId) || ELITES[ELITES.length-1];
  S.finalSpawned = true; return spawnElite(def, true, true); }
function elitePool(boss=false){ return ELITES.filter(d => S.t >= d.from && !!d.boss === boss && d.id!=='finalboss'); }
function pickKind(){ const kinds=['slime','imp','bat','skeleton','ogre'];
  const useMod=S.t>=120; /* 序盤はステージ補正で重装敵を出さない */
  const mix=chapterAt(S.t).mix.map((w,i)=>Math.max(0, w+(useMod?(S.stage.mixMod[kinds[i]]||0):0)));
  if(S.t<180) mix[4]=0;
  if(S.t<60) mix[3]=0;
  let total=0; for(const w of mix) total+=w;
  let r=Math.random()*total;
  for(let i=0;i<kinds.length;i++){ r-=mix[i]; if(r<=0) return kinds[i]; }
  return 'slime'; }
function nearest(x, y, maxD2=1e18, exclude=null){ let best=null, bd=maxD2;
  for(const e of S.enemies){ if(e.dead || e===exclude) continue; const d=(e.x-x)**2+(e.y-y)**2; if(d<bd){bd=d;best=e;} } return best; }
function burst(x,y,c,n=8,sp=220){ for(let i=0;i<n && S.parts.length<320;i++){ const a=Math.random()*TAU;
  S.parts.push({x,y,vx:Math.cos(a)*rnd(40,sp),vy:Math.sin(a)*rnd(40,sp),t:rnd(0.25,0.55),c}); } }
function heal(v){ S.hp = Math.min(S.maxHp, S.hp + v*S.stats.healup);
  if(S.parts && S.parts.length<300 && (v>2 || Math.random()<0.08))
    S.parts.push({x:S.px+rnd(-20,20),y:S.py+rnd(-6,20),vx:rnd(-12,12),vy:rnd(-70,-44),t:0.55,max:0.55,r:3,c:'#69f0ae'}); }

function damage(e, dmg, kx=0, ky=0, opts={}){
  if(!e || e.dead) return;
  let crit = false;
  if(!opts.noCrit && Math.random() < S.stats.crit){ crit = true; dmg *= S.stats.critdmg; }
  if(e.shieldHp > 0){ const absorbed = Math.min(e.shieldHp, dmg); e.shieldHp -= absorbed; dmg -= absorbed;
    if(S.texts.length<32) S.texts.push({x:e.x,y:e.y-e.r-8,v:'🛡',t:0.4,c:'#80d8ff',big:false});
    if(dmg<=0){ e.flash=0.06; return; } }
  e.hp -= dmg; e.flash = 0.09; e.squashT = 0.16;
  const kb = (e.elite||e.boss) ? 0.25 : 1;
  e.kx += kx * S.stats.knock * kb; e.ky += ky * S.stats.knock * kb;
  if(S.stats.lifesteal>0){ const amt=Math.min(dmg*S.stats.lifesteal, Math.max(0,3-S.lsUsed));
    if(amt>0){ S.lsUsed+=amt; heal(amt); } }
  if(S.texts.length < 32) S.texts.push({x:e.x+rnd(-10,10), y:e.y-e.r-6, v:Math.max(1,Math.round(dmg)), t:crit?0.75:0.55, age:0, c:crit?'#ffd740':'#fff', big:crit});
  if(crit) S.hitstop = Math.max(S.hitstop, 0.028);
  if(e.hp <= 0 && !e.dead){ e.dead = true; S.kills++; S.combo++; S.comboT = 2.2; S.maxCombo = Math.max(S.maxCombo, S.combo);
    if(S.ghosts && S.ghosts.length<36) S.ghosts.push({art:e.art, tint:e.tint||0, x:e.x, y:e.y, size:e.size,
      t:0.34, max:0.34, face:S.px>=e.x?1:-1, elite:!!(e.elite||e.boss)});
    burst(e.x, e.y, e.elite||e.boss ? '#ffd740' : '#b388ff', e.elite||e.boss?26:7, e.elite||e.boss?340:220);
    const isFinalClear = e.final && !S.endless;
    if(isFinalClear){ /* 爆発ダメージより先にクリア確定（同時死でGAME OVERにしない） */
      S.cleared = true; S.clearT = 1.6; S.hurtCd = 999; }
    if(e.beh==='split' && !opts.noSplit){ const n = e.boss?5:3;
      for(let i=0;i<n;i++){ const c = spawnEnemy('slime',{x:e.x+rnd(-40,40),y:e.y+rnd(-40,40)});
        c.hp = c.maxHp = e.maxHp*0.06; c.size = 58; c.r = 26; c.xp = 4; c.art = e.art; c.tint = e.tint; } }
    if(e.beh==='explode'){ S.booms.push({x:e.x,y:e.y,rad:110,t:0.35}); S.shake = Math.max(S.shake,7);
      if(Math.hypot(S.px-e.x,S.py-e.y) < 120) hurtPlayer(e.dmg*0.9, e.x, e.y); }
    S.gems.push({x:e.x, y:e.y, v:e.xp, vx:rnd(-40,40), vy:rnd(-40,40), pop:0.35});
    if(Math.random() < 0.012 + S.stats.luck*0.006) dropPickup(e.x, e.y);
    if(e.boss) S.bossKills++;
    if(isFinalClear){ /* 最終ボス撃破＝クリア。余韻のあと結果画面へ */
      banner(`🎉 最終ボス「${e.name}」撃破！`);
      beep(880,0.3,'triangle',0.06); later(()=>beep(1318,0.4,'triangle',0.06),160); vibrate(90);
      for(const g of S.gems) g.vacuum = true;
      S.hitstop = Math.max(S.hitstop, 0.09); S.shake = Math.max(S.shake,10);
    } else if(e.elite || e.boss){ banner(`🎁 ${e.name} 撃破！宝箱出現`);
      dropPickup(e.x, e.y); /* エリート/ボス撃破で拾い物確定 */
      beep(880,0.2,'triangle',0.05); later(()=>beep(1174,0.25,'triangle',0.05),110);
      S.chests.push({x:e.x, y:e.y, boss:e.boss, t:0}); S.hitstop = Math.max(S.hitstop, 0.07); S.shake = Math.max(S.shake,6); }
    if(e.boss && S.boss===e){ S.boss = null; $('bossWrap').classList.add('hidden'); }
  }
}
function handleDeath(){ if(S.revives>0){ S.revives--; S.hp = S.maxHp*0.5; S.hurtCd = 2.5;
    S.levelPopAt = AT; S.reviveT = 1.1; banner('🕊️ 復活！'); vibrate(70);
    S.booms.push({x:S.px,y:S.py,rad:190,t:0.4});
    for(const e of [...S.enemies]) if(Math.hypot(e.x-S.px,e.y-S.py)<200)
      damage(e, 120*S.stats.power, (e.x-S.px)*0.6, (e.y-S.py)*0.6);
  } else { S.hp = 0; endRun(S.cleared); } }
function hurtPlayer(dmg, sx, sy){
  if(S.hurtCd > 0 || S.mode!=='play' || (S.cleared && S.clearT>0)) return;
  if(Math.random() < S.stats.dodge){ if(S.texts.length<32) S.texts.push({x:S.px,y:S.py-44,v:'MISS',t:0.6,c:'#80d8ff',big:true});
    S.hurtCd = 0.3; S.dodgeT = 0.32; /* 回避: 残像を残して横へ滑る見た目 */
    for(let i=0;i<3;i++) S.after.push({x:S.px-S.face*(10+i*16),y:S.py,face:S.face,t:0.3-i*0.06,max:0.3});
    burst(S.px,S.py+14,'#80d8ff',6,150); return; }
  if(S.stats.shieldMax>0 && S.stats.shieldCd<=0){ S.stats.shieldCd = 16 - S.statLv.shield*2; S.hurtCd = 0.6; S.shieldPopT = 0.5;
    /* 衝撃点（攻撃してきた方向）を記録し、そこから波紋を広げる */
    S.shieldHitA = (sx!==undefined) ? Math.atan2(sy-S.py, sx-S.px) : rnd(0,TAU); S.shieldHitT = 0.55;
    const ix=S.px+Math.cos(S.shieldHitA)*46, iy=S.py+Math.sin(S.shieldHitA)*46;
    burst(ix,iy,'#aee9ff',16,240); beep(740,0.15,'sine',0.04); return; }
  S.hurtCd = 0.45; S.hurtVisT = 0.34; const real = Math.max(1, dmg - S.stats.armor); S.hp -= real; S.dmgTaken=(S.dmgTaken||0)+real; S.shake = Math.max(S.shake,6); vibrate(35);
  S.combo = 0; beep(140,0.15,'sawtooth',0.045); burst(S.px,S.py,'#ff5252',8,180);
  if(S.hp <= 0) handleDeath();
}
function gainXp(v){ S.xp += v * S.stats.xpgain;
  while(S.xp >= S.xpNext){ S.xp -= S.xpNext; S.level++; S.pendingLevels++;
    if(S.stats.growth>0) S.stats.power *= Math.pow(1.015, S.stats.growth);
    S.xpNext = Math.round(6 + S.level*3.6 + Math.pow(S.level,1.55)); } }
function dropPickup(x,y){ const kinds = ['heal','magnet','bomb','haste'];
  S.pickups.push({x,y,kind:pick(kinds),t:14}); }
function aoe(x,y,rad,dmg,kb=10,opts={}){ for(const e of [...S.enemies])
  if(!e.dead && Math.hypot(e.x-x,e.y-y) < rad+e.r) damage(e,dmg,(e.x-x)*kb*0.06,(e.y-y)*kb*0.06,opts); }
function extraProj(){ return Math.random() < S.stats.multi*0.15 ? 1 : 0; }
function evoLv(id){ return S.evos[id] ? 1 : 0; }

/* ============ 武器発射 ============ */
function fireWeapons(dt){
  const st = S.stats;
  if(S.projs.length>280) S.projs.splice(0,S.projs.length-280);
  if(S.zones.length>100) S.zones.splice(0,S.zones.length-100);
  const _projBefore = S.projs.length + S.strikes.length;
  for(const [id, lv] of Object.entries(S.weapons)){
    S.cds[id] = (S.cds[id] || 0) - dt;
    const ev = evoLv('evo_'+id);
    if(id==='orbit'){ S.orbitA += dt*(2.2+lv*0.25); const n=1+lv+(ev?2:0), rad=74*st.area;
      for(let i=0;i<n;i++){ const a=S.orbitA+i/n*TAU, bx=S.px+Math.cos(a)*rad, by=S.py+Math.sin(a)*rad;
        for(const e of S.enemies){ if(!e.dead && (e.orbitCd||0)<=0 && Math.hypot(e.x-bx,e.y-by)<e.r+20){
          e.orbitCd=0.45; if(ev){ e.burnT=2; e.burnDps=14*st.power; }
          damage(e,(14+lv*9)*(ev?1.6:1)*st.power,Math.cos(a)*16,Math.sin(a)*16); } } }
      continue; }
    if(id==='aura'){ const rad=(78+lv*13)*st.area*(ev?1.35:1);
      for(const e of S.enemies) if(!e.dead && Math.hypot(e.x-S.px,e.y-S.py)<rad+e.r) damage(e,(10+lv*8)*(ev?1.7:1)*st.power*dt,0,0,{noCrit:true});
      if(ev) heal(1.6*dt);
      continue; }
    if(id==='laser'){ S.laserA += dt*(0.9+lv*0.16); const n=1+Math.floor(lv/2)+(ev?1:0), len=340*st.area;
      for(let i=0;i<n;i++){ const a=S.laserA+i/n*TAU;
        for(const e of S.enemies){ if(e.dead) continue;
          const dx=e.x-S.px, dy=e.y-S.py, along=dx*Math.cos(a)+dy*Math.sin(a), perp=Math.abs(-dx*Math.sin(a)+dy*Math.cos(a));
          if(along>0 && along<len && perp<e.r+16) damage(e,(30+lv*20)*st.power*dt,0,0,{noCrit:true}); } }
      continue; }
    if(id==='drone'){ const n=1+Math.floor((lv-1)/2);
      S.droneT=(S.droneT||0)-dt;
      if(S.droneT<=0){ S.droneT=0.55*st.haste; S.droneFireT=0.18;
        for(let i=0;i<n;i++){ const side=i%2?1:-1, row=Math.floor(i/2);
          const dx=S.px-S.face*(48+row*38)-S.pvx*0.16, dy=S.py-46+side*(row?42:0)-S.pvy*0.12;
          const tgt=nearest(dx,dy,460**2); if(!tgt) continue;
          const ang=Math.atan2(tgt.y-dy,tgt.x-dx);
          S.projs.push({kind:'bolt',src:'drone',x:dx,y:dy,vx:Math.cos(ang)*560*st.proj,vy:Math.sin(ang)*560*st.proj,dmg:(9+lv*6)*st.power,r:8,t:1.0,pierce:0,c:'#69f0ae'}); } }
      continue; }
    if(id==='wolf'){ const want=(ev?2:1)+(lv>=4?1:0);
      while(S.wolves.length<want) S.wolves.push({x:S.px+rnd(-30,30),y:S.py+rnd(-30,30),atkT:0,face:1});
      for(const w of S.wolves){ const tgt=nearest(w.x,w.y,700**2) || {x:S.px+50,y:S.py};
        const dx=tgt.x-w.x, dy=tgt.y-w.y, d=Math.hypot(dx,dy)||1, sp=300*st.speed*(ev?1.2:1);
        if(d>26){ w.x+=dx/d*sp*dt; w.y+=dy/d*sp*dt; w.face=dx>0?1:-1; }
        w.atkT-=dt;
        w.lungeT=Math.max(0,(w.lungeT||0)-dt);
        if(tgt.hp!==undefined && d<52 && w.atkT<=0){ w.atkT=0.5; w.lungeT=0.22; damage(tgt,(15+lv*10)*(ev?1.6:1)*st.power,dx/d*20,dy/d*20); burst(tgt.x,tgt.y,'#80d8ff',4,140); } }
      continue; }
    if(S.cds[id] > 0) continue;
    const cd = (WEAPONS[id]?.cd||1) * st.haste;
    const tgt = nearest(S.px,S.py,620**2);
    switch(id){
      case 'bolt': { if(!tgt) continue; S.cds[id]=cd*(1-0.06*(lv-1))*(ev?0.75:1);
        const n=(lv>=4?2:1)+(ev?2:0)+extraProj();
        for(let i=0;i<n;i++){ const a=Math.atan2(tgt.y-S.py,tgt.x-S.px)+(i-(n-1)/2)*0.16;
          S.projs.push({kind:'bolt',ev,x:S.px,y:S.py,vx:Math.cos(a)*540*st.proj,vy:Math.sin(a)*540*st.proj,dmg:(12+lv*7)*(ev?1.3:1)*st.power,r:9,t:1.15*st.proj,pierce:lv>=5||ev?2:0}); }
        beep(660,0.05,'square',0.01); break; }
      case 'blade': { const near=nearest(S.px,S.py,260**2); if(!near) continue; S.cds[id]=cd*(ev?0.7:1);
        const a=Math.atan2(near.y-S.py,near.x-S.px), rad=(100+lv*15)*st.area*(ev?1.5:1);
        S.strikes.push({kind:'slash',x:S.px,y:S.py,a,rad,t:0.18,full:ev});
        for(const e of [...S.enemies]){ const d=Math.hypot(e.x-S.px,e.y-S.py);
          let da=Math.abs(((Math.atan2(e.y-S.py,e.x-S.px)-a+Math.PI*3)%TAU)-Math.PI);
          if(d<rad+e.r && (ev || da<1.15)) damage(e,(22+lv*15)*(ev?1.7:1)*st.power,Math.cos(a)*20,Math.sin(a)*20); }
        beep(320,0.08,'sawtooth',0.018); break; }
      case 'thunder': { if(!S.enemies.length) continue; S.cds[id]=cd*(ev?0.7:1);
        const n=lv+(ev?2:0);
        for(let i=0;i<n;i++){ const e=pickAlive(); if(!e) continue;
          S.strikes.push({kind:'bolt2',ev,x:e.x,y:e.y,t:0.22});
          aoe(e.x,e.y,46*st.area,(20+lv*12)*(ev?1.35:1)*st.power,6); }
        beep(1200,0.1,'sawtooth',0.022); break; }
      case 'bomb': { if(!tgt) continue; S.cds[id]=cd;
        const n=1+Math.floor(lv/3)+extraProj();
        for(let i=0;i<n;i++){ const t2=i?(pickAlive()||tgt):tgt; if(!t2) continue;
          S.projs.push({kind:'bomb',x:S.px,y:S.py-10,tx:t2.x+rnd(-24,24),ty:t2.y+rnd(-24,24),t:0,fly:0.75,
            dmg:(34+lv*22)*(ev?1.7:1)*st.power,rad:(74+lv*12)*st.area*(ev?1.4:1),chain:ev?2:0}); } break; }
      case 'missile': { if(!S.enemies.length) continue; S.cds[id]=cd;
        const n=lv*(ev?2:1)+extraProj();
        for(let i=0;i<n;i++) S.projs.push({kind:'missile',ev,x:S.px,y:S.py,vx:rnd(-140,140),vy:-280,dmg:(16+lv*10)*st.power,r:10,t:3.2,rad:42*st.area});
        beep(440,0.08,'triangle',0.018); break; }
      case 'boomer': { if(!tgt) continue; S.cds[id]=cd*(ev?0.7:1);
        const n=1+Math.floor(lv/2)+(ev?2:0)+extraProj();
        for(let i=0;i<n;i++){ const a=Math.atan2(tgt.y-S.py,tgt.x-S.px)+(i-(n-1)/2)*0.35;
          S.projs.push({kind:'boomer',ev,x:S.px,y:S.py,vx:Math.cos(a)*470*st.proj,vy:Math.sin(a)*470*st.proj,dmg:(20+lv*14)*(ev?1.4:1)*st.power,r:14,t:1.5,pierce:99,phase:0}); }
        break; }
      case 'chain': { if(!tgt) continue; S.cds[id]=cd;
        let cur=tgt, from={x:S.px,y:S.py}; const jumps=3+lv, hit=new Set();
        for(let i=0;i<jumps && cur;i++){ S.strikes.push({kind:'chain',x:from.x,y:from.y,x2:cur.x,y2:cur.y,t:0.18});
          hit.add(cur); damage(cur,(17+lv*11)*st.power*Math.pow(0.85,i));
          from=cur; cur=null; { let bd=240**2;
          for(const e of S.enemies){ if(e.dead||hit.has(e)) continue;
            const d=(e.x-from.x)**2+(e.y-from.y)**2; if(d<bd){ bd=d; cur=e; } } } }
        beep(1500,0.09,'sawtooth',0.02); break; }
      case 'poison': { S.cds[id]=cd;
        S.zones.push({kind:'poison',x:S.px+rnd(-50,50),y:S.py+rnd(-50,50),rad:(72+lv*13)*st.area,t:4.5*st.duration,dps:(20+lv*14)*st.power});
        break; }
      case 'meteor': { if(!S.enemies.length) continue; S.cds[id]=cd;
        const n=2+lv+extraProj();
        for(let i=0;i<n;i++){ const e=pickAlive(); const x=(e?e.x:S.px)+rnd(-90,90), y=(e?e.y:S.py)+rnd(-90,90);
          S.strikes.push({kind:'meteorWarn',x,y,rad:(58+lv*8)*st.area,t:0.65,dmg:(30+lv*16)*st.power}); }
        break; }
      case 'wave': { if(!tgt) continue; S.cds[id]=cd;
        const n=1+Math.floor(lv/3)+extraProj(), base=Math.atan2(tgt.y-S.py,tgt.x-S.px);
        for(let i=0;i<n;i++){ const a=base+(i-(n-1)/2)*0.3;
          S.projs.push({kind:'wave',x:S.px,y:S.py,vx:Math.cos(a)*430*st.proj,vy:Math.sin(a)*430*st.proj,dmg:(24+lv*16)*st.power,r:22,t:1.0,pierce:99}); }
        beep(240,0.12,'sawtooth',0.02); break; }
      case 'frost': { S.cds[id]=cd*(ev?0.85:1); const rad=(120+lv*22)*st.area*(ev?1.4:1);
        S.booms.push({x:S.px,y:S.py,rad,t:0.35,kind:ev?'evo_frost':'frost'});
        for(const e of [...S.enemies]) if(Math.hypot(e.x-S.px,e.y-S.py)<rad+e.r){
          if(ev){ e.frozenT=Math.max(e.frozenT,1.1); } else { e.slowT=2.2*st.duration; e.slowF=0.45; }
          damage(e,(26+lv*20)*(ev?1.8:1)*st.power); }
        beep(1800,0.14,'sine',0.03); break; }
      case 'flame': { S.cds[id]=cd;
        if(S.moving) S.zones.push({kind:'flame',ev,x:S.px,y:S.py+16,rad:(38+lv*7)*st.area*(ev?1.6:1),t:2.6*st.duration,dps:(20+lv*13)*(ev?1.8:1)*st.power});
        break; }
      case 'axe': { S.cds[id]=cd;
        const n=1+Math.floor(lv/2)+extraProj();
        for(let i=0;i<n;i++){ const a=rnd(0,TAU);
          S.projs.push({kind:'axe',x:S.px,y:S.py,vx:Math.cos(a)*300,vy:-380,dmg:(26+lv*16)*st.power,r:18,t:1.7,pierce:99,grav:620}); }
        break; }
      case 'shuriken': { S.cds[id]=cd;
        const n=6+lv*2+extraProj()*3, off=rnd(0,TAU);
        for(let i=0;i<n;i++){ const a=off+i/n*TAU;
          S.projs.push({kind:'shuriken',x:S.px,y:S.py,vx:Math.cos(a)*500*st.proj,vy:Math.sin(a)*500*st.proj,dmg:(9+lv*6)*st.power,r:10,t:0.8,pierce:1}); }
        beep(900,0.06,'square',0.014); break; }
      case 'spear': { if(!tgt) continue; S.cds[id]=cd;
        const n=1+Math.floor(lv/3)+extraProj(), base=Math.atan2(tgt.y-S.py,tgt.x-S.px);
        for(let i=0;i<n;i++){ const a=base+(i-(n-1)/2)*0.14;
          S.projs.push({kind:'spear',x:S.px,y:S.py,vx:Math.cos(a)*780*st.proj,vy:Math.sin(a)*780*st.proj,dmg:(32+lv*20)*st.power,r:11,t:0.85,pierce:99}); }
        break; }
      case 'cross': { S.cds[id]=cd;
        const n=1+Math.floor(lv/3);
        for(let i=0;i<n;i++){ const a=S.t*2+i/n*TAU;
          S.projs.push({kind:'cross',x:S.px,y:S.py,vx:Math.cos(a)*470,vy:Math.sin(a)*470,dmg:(30+lv*20)*st.power,r:18,t:1.6,pierce:99,phase:0}); }
        break; }
      case 'blackhole': { if(!tgt) continue; S.cds[id]=cd;
        S.zones.push({kind:'blackhole',ev,x:tgt.x,y:tgt.y,rad:(118+lv*19)*st.area*(ev?1.6:1),t:3.2*st.duration,dps:(34+lv*22)*(ev?1.6:1)*st.power});
        beep(80,0.4,'sine',0.05); break; }
      case 'turret': { S.cds[id]=cd;
        S.turrets.push({x:S.px+rnd(-40,40),y:S.py+rnd(-40,40),t:18*st.duration,atkT:0,lv});
        if(S.turrets.length>3) S.turrets.shift();
        break; }
      case 'mine': { S.cds[id]=cd;
        S.zones.push({kind:'mine',x:S.px+rnd(-70,70),y:S.py+rnd(-70,70),rad:52*st.area,t:16,dps:(36+lv*22)*st.power});
        break; }
      case 'tornado': { S.cds[id]=cd;
        const n=1+Math.floor(lv/3);
        for(let i=0;i<n;i++){ const a=rnd(0,TAU);
          S.zones.push({kind:'tornado',x:S.px,y:S.py,vx:Math.cos(a)*150,vy:Math.sin(a)*150,rad:(64+lv*11)*st.area,t:4.5*st.duration,dps:(26+lv*16)*st.power,turn:rnd(1,2)}); }
        break; }
    }
  }
  if(S.projs.length + S.strikes.length > _projBefore) S.atkT = 0.14; /* 発射の反動（見た目のみ） */
  /* タレット射撃 */
  for(const t of S.turrets){ t.atkT-=dt; t.recoilT=Math.max(0,(t.recoilT||0)-dt);
    if(t.atkT<=0){ const tgt=nearest(t.x,t.y,500**2); if(tgt){ t.atkT=0.42; t.recoilT=0.16; t.ang=Math.atan2(tgt.y-t.y,tgt.x-t.x);
      const a=Math.atan2(tgt.y-t.y,tgt.x-t.x);
      S.projs.push({kind:'bolt',src:'turret',x:t.x,y:t.y-14,vx:Math.cos(a)*600,vy:Math.sin(a)*600,dmg:(15+t.lv*9)*st.power,r:8,t:0.9,pierce:0,c:'#ffe082'}); } } }
}

/* ============ 敵行動 ============ */
function enemyShoot(e, speed, dmgMul=1, spread=0){ if(S.eprojs.length>240) return; const a=Math.atan2(S.py-e.y,S.px-e.x)+spread;
  S.eprojs.push({x:e.x,y:e.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,dmg:e.dmg*0.75*dmgMul,r:10,t:4}); }
function updateEnemy(e, dt){
  e.flash-=dt; e.touchCd-=dt; e.orbitCd=(e.orbitCd||0)-dt; e.wob+=dt*6;
  e.squashT=Math.max(0,(e.squashT||0)-dt); e.enterT=Math.max(0,(e.enterT||0)-dt);
  if(e.burnT>0){ e.burnT-=dt; damage(e,e.burnDps*dt,0,0,{noCrit:true}); if(e.dead) return; }
  if(e.poisonT>0){ e.poisonT-=dt; damage(e,e.poisonDps*dt,0,0,{noCrit:true}); if(e.dead) return; }
  if(e.slowT>0) e.slowT-=dt; if(e.frozenT>0){ e.frozenT-=dt; return; }
  const dx=S.px-e.x, dy=S.py-e.y, d=Math.hypot(dx,dy)||1, ux=dx/d, uy=dy/d;
  let sp=e.spd*(e.slowT>0?e.slowF:1), mvx=ux, mvy=uy, hold=false;
  if(e.beh){
    e.behT-=dt;
    switch(e.beh){
      case 'charge':
        if(e.state===0){ if(d<380 && e.behT<=0){ e.state=1; e.behT=0.55; } }
        else if(e.state===1){ hold=true; e.flash=Math.max(e.flash,0.03);
          if(e.behT<=0){ e.state=2; e.behT=0.62; e.vx=ux*560; e.vy=uy*560; beep(180,0.2,'sawtooth',0.03); } }
        else { e.x+=e.vx*dt; e.y+=e.vy*dt; hold=true;
          if(e.behT<=0){ e.state=0; e.behT=rnd(1.6,2.6); } }
        break;
      case 'shooter':
        if(d<300){ mvx=-ux; mvy=-uy; } else if(d<380) hold=true;
        if(e.behT<=0 && d<560){ e.behT=rnd(1.8,2.6); enemyShoot(e,300); beep(520,0.1,'square',0.02); }
        break;
      case 'spiral':
        if(d<330){ mvx=-ux*0.6-uy*0.8; mvy=-uy*0.6+ux*0.8; }
        if(e.behT<=0){ e.behT=0.42; e.state=(e.state+1)%12;
          for(let i=0;i<3;i++){ const a=e.state/12*TAU+i/3*TAU;
            S.eprojs.push({x:e.x,y:e.y,vx:Math.cos(a)*215,vy:Math.sin(a)*215,dmg:e.dmg*0.6,r:10,t:4.5}); } }
        break;
      case 'summon':
        if(d<340){ mvx=-ux; mvy=-uy; }
        if(e.behT<=0){ e.behT=rnd(3.2,4.4);
          for(let i=0;i<3 && S.enemies.length<230;i++){ const c=spawnEnemy(pick(['skeleton','imp','bat']),{x:e.x+rnd(-70,70),y:e.y+rnd(-70,70)});
            burst(c.x,c.y,'#b388ff',6,140); }
          beep(330,0.2,'triangle',0.03); }
        break;
      case 'healer':
        if(e.behT<=0){ e.behT=2.4; let healed=0;
          for(const o of S.enemies) if(o!==e && !o.dead && Math.hypot(o.x-e.x,o.y-e.y)<260){ o.hp=Math.min(o.maxHp,o.hp+o.maxHp*0.05); healed++; }
          if(healed) burst(e.x,e.y,'#69f0ae',12,160); }
        break;
      case 'teleport':
        if(e.behT<=0){ e.behT=rnd(2.4,3.4); burst(e.x,e.y,'#80d8ff',14,220);
          const a=rnd(0,TAU); e.x=S.px+Math.cos(a)*rnd(150,220); e.y=S.py+Math.sin(a)*rnd(150,220);
          burst(e.x,e.y,'#80d8ff',14,220); }
        break;
      case 'poison':
        if(e.behT<=0){ e.behT=0.7;
          S.zones.push({kind:'epoison',x:e.x,y:e.y,rad:56,t:3.5,dps:e.dmg*0.55}); }
        break;
      case 'frost':
        if(e.behT<=0 && d<300){ e.behT=3.4; S.booms.push({x:e.x,y:e.y,rad:170,t:0.35,kind:'frost'});
          if(d<180){ S.slowPlayerT=1.4; banner('❄️ 鈍足！'); } }
        break;
      case 'fast': sp*=1+0.25*Math.sin(S.t*3+e.wob); break;
    }
  }
  if(d>860 && !e.elite && !e.boss){ const p=spawnPos(); e.x=p.x; e.y=p.y; return; }
  if(d>520) sp*=1.6; /* 遠い敵は追いつく（逃げ切り停滞と画面外飽和の防止） */
  if(!hold && d>e.r+14){ e.x+=mvx*sp*dt; e.y+=mvy*sp*dt; }
  e.x+=e.kx; e.y+=e.ky; e.kx*=0.72; e.ky*=0.72;
  if(d<e.r+18 && e.touchCd<=0){ e.touchCd=0.7; hurtPlayer(e.dmg, e.x, e.y);
    if(S.stats.thorns>0){ damage(e,S.stats.thorns*S.stats.power,-ux*14,-uy*14);
      S.thornT=0.3; S.thornA=Math.atan2(e.y-S.py,e.x-S.px); burst(e.x,e.y,'#69f0ae',6,170); } }
}

/* ============ 出現パターン ============ */
function spawnPattern(type){
  const kind=pickKind(), n=10+Math.floor(S.t/60)*2;
  type = type || pick(['ring','wall','line','rush']);
  if(type==='ring'){ banner('⚠ 包囲されている！',true);
    for(let i=0;i<n && S.enemies.length<210;i++){ const a=i/n*TAU;
      spawnEnemy(kind,{x:S.px+Math.cos(a)*400,y:S.py+Math.sin(a)*400}); } }
  else if(type==='wall'){ banner('⚠ 敵の壁が迫る！',true);
    const a=rnd(0,TAU), px=-Math.sin(a), py=Math.cos(a);
    for(let i=0;i<n && S.enemies.length<210;i++){ const off=(i-(n-1)/2)*52;
      spawnEnemy(kind,{x:S.px+Math.cos(a)*480+px*off,y:S.py+Math.sin(a)*480+py*off}); } }
  else if(type==='line'){ banner('⚠ 突進隊列！',true);
    const a=rnd(0,TAU);
    for(let i=0;i<n && S.enemies.length<210;i++)
      spawnEnemy('bat',{x:S.px+Math.cos(a)*(420+i*46),y:S.py+Math.sin(a)*(420+i*46)}); }
  else { banner('⚠ ラッシュ！',true);
    for(let i=0;i<n+8 && S.enemies.length<210;i++) spawnEnemy(pickKind()); }
  beep(196,0.35,'sawtooth',0.04);
}

/* ============ メイン更新 ============ */
function update(dt){
  if(S.hitstop>0){ S.hitstop-=dt; dt*=0.12; }
  S.t+=dt; const st=S.stats; bgm(dt);
  let mx=(keys['d']||keys['arrowright']?1:0)-(keys['a']||keys['arrowleft']?1:0);
  let my=(keys['s']||keys['arrowdown']?1:0)-(keys['w']||keys['arrowup']?1:0);
  if(joy && (Math.abs(joy.dx)>0.12||Math.abs(joy.dy)>0.12)){ mx=joy.dx; my=joy.dy; }
  const md=Math.hypot(mx,my); if(md>1){ mx/=md; my/=md; }
  S.moving = md>0.15;
  const slowF=(S.slowPlayerT>0)?0.5:1; if(S.slowPlayerT>0) S.slowPlayerT-=dt;
  const spd=215*st.speed*slowF; S.px+=mx*spd*dt; S.py+=my*spd*dt;
  S.pvx += (mx*spd - S.pvx)*Math.min(1,dt*10); S.pvy += (my*spd - S.pvy)*Math.min(1,dt*10);
  S.lean += ((S.moving?mx*0.17:0) - S.lean)*Math.min(1,dt*9);
  S.atkT=Math.max(0,S.atkT-dt); S.hurtVisT=Math.max(0,S.hurtVisT-dt); S.shieldPopT=Math.max(0,S.shieldPopT-dt);
  S.shieldHitT=Math.max(0,S.shieldHitT-dt); S.shieldDeployT=Math.max(0,S.shieldDeployT-dt);
  S.reviveT=Math.max(0,S.reviveT-dt); S.dodgeT=Math.max(0,S.dodgeT-dt); S.thornT=Math.max(0,S.thornT-dt);
  S.droneFireT=Math.max(0,S.droneFireT-dt);
  const shieldReadyNow = st.shieldMax>0 && st.shieldCd<=0;
  if(shieldReadyNow && !S.shieldWasReady && S.t>0.5) S.shieldDeployT=0.45; /* バリア展開アニメーション開始 */
  S.shieldWasReady = shieldReadyNow;
  S.trailT-=dt;
  if(S.moving && S.trailT<=0){ S.trailT=0.055; S.after.push({x:S.px,y:S.py,face:S.face,t:0.26,max:0.26});
    if(S.after.length>14) S.after.shift(); }
  for(const a of S.after) a.t-=dt; S.after=S.after.filter(a=>a.t>0);
  for(const g of S.ghosts) g.t-=dt; S.ghosts=S.ghosts.filter(g=>g.t>0);
  if(Math.abs(mx)>0.1) S.face=mx>0?1:-1;
  if(S.moving && !meta.seenHint.move){ meta.seenHint.move=1; saveMeta(); hideHint(); }
  if(S.moving){ S.walkT+=dt*11;
    if(Math.random()<0.35 && S.parts.length<320) S.parts.push({x:S.px+rnd(-8,8),y:S.py+26,vx:-mx*40,vy:20,t:0.35,c:'#37e0ff'}); }
  S.hp=Math.min(S.maxHp,S.hp+st.regen*dt); S.hurtCd-=dt;
  if(st.shieldCd>0) st.shieldCd-=dt;
  if(S.comboT>0){ S.comboT-=dt; if(S.comboT<=0) S.combo=0; }

  /* 章の進行（1分ごと）と章頭パターン */
  const chIdx=Math.min(CHAPTERS.length-1, Math.floor(S.t/60));
  if(chIdx!==S.chapter){ S.chapter=chIdx;
    if(S.t>5 && !(chIdx===9 && !S.endless)) banner(CHAPTERS[chIdx].name);
    const pat=CHAPTERS[chIdx].pattern;
    if(pat && !S.patternDone[chIdx]){ S.patternDone[chIdx]=1;
      S.pendingPattern={type:pat, at:S.t+2.6}; } }
  if(S.pendingPattern && S.t>=S.pendingPattern.at){
    const pat=S.pendingPattern.type; S.pendingPattern=null; spawnPattern(pat); }
  if(S.pendingBooms.length){ const due=S.pendingBooms.filter(b=>S.t>=b.at);
    S.pendingBooms=S.pendingBooms.filter(b=>S.t<b.at);
    for(const b of due) explode(b.x,b.y,b.rad,b.dmg,b.chain,b.evo); }
  /* スポーン: 章のレート（体/秒）で蓄積し、同時敵数キャップで飽和させない */
  const ch=chapterAt(S.t);
  const rate=S.endless ? ch.rate+Math.max(0,S.t/60-10)*0.35 : ch.rate;
  S.spawnAcc=Math.min(2.5, S.spawnAcc+rate*dt);
  while(S.spawnAcc>=1 && S.enemies.length<200){ S.spawnAcc-=1; spawnEnemy(pickKind()); }
  /* エリート: 45秒間隔（深淵は40秒）で30種をまんべんなく */
  if(S.t>=S.eliteT && !(S.cleared && S.clearT>0)){
    const nextBossT = S.endless ? (S.nextEndlessBossT||1e9)
      : (S.bossIdx<MID_BOSS_TIMES.length ? MID_BOSS_TIMES[S.bossIdx]
        : (!S.finalSpawned ? FINAL_BOSS_TIME : 1e9));
    if(S.boss || nextBossT-S.t<16){ S.eliteT=S.t+18; } /* ボス戦・ボス直前は重ねない */
    else { S.eliteT+=S.t>=420?42:(S.stageId==='abyss'?40:45);
      const pool=elitePool(false); if(pool.length) spawnElite(pick(pool)); } }
  /* 中ボス 3:00/5:00/7:00、最終ボス 9:00 */
  if(!S.endless && S.t<FINAL_BOSS_TIME && S.bossIdx<MID_BOSS_TIMES.length && S.t>=MID_BOSS_TIMES[S.bossIdx] && !S.boss){
    S.bossIdx++; const pool=elitePool(true);
    spawnElite(pool.length?pick(pool):ELITES.find(d=>d.boss&&d.id!=='finalboss'), true); }
  if(!S.endless && !S.finalSpawned && S.t>=FINAL_BOSS_TIME){
    if(S.boss){ if(!S.finalWarned){ S.finalWarned=true;
      banner('⚠ 最終ボスが接近中…中ボスを倒せ！',true); } }
    else spawnFinalBoss(); }
  if(S.endless && S.t>=(S.nextEndlessBossT||1e9) && !S.boss){ S.nextEndlessBossT=S.t+180;
    const pool=elitePool(true); spawnElite(pool.length?pick(pool):ELITES.find(d=>d.boss&&d.id!=='finalboss'), true); }
  /* 最終ボスの段階変化と10分超過の激昂 */
  if(S.boss && S.boss.final){ const b=S.boss, frac=b.hp/b.maxHp;
    const ph=frac<0.33?2:frac<0.66?1:0;
    if(ph>b.phase){ b.phase=ph; banner(ph===2?'⚠ 最終ボスが追い詰められている！':'⚠ 最終ボスが怒り出した！',true);
      S.shake=Math.max(S.shake,8); beep(98,0.5,'sawtooth',0.06);
      for(let i=0;i<8 && S.enemies.length<210;i++){ const a=i/8*TAU;
        spawnEnemy(pickKind(),{x:b.x+Math.cos(a)*180,y:b.y+Math.sin(a)*180}); } }
    if(!S.endless && !S.finalEnraged && S.t>=600){ S.finalEnraged=true;
      banner('⚠ 終焉の魔王が激昂！急いで倒せ！',true);
      b.spd*=1.35; b.dmg*=1.3; S.shake=Math.max(S.shake,9); } }
  if(S.t>=S.pickupT){ S.pickupT+=rnd(26,40); const a=rnd(0,TAU);
    dropPickup(S.px+Math.cos(a)*rnd(160,320), S.py+Math.sin(a)*rnd(160,320)); }
  /* 吸血の秒間上限リセット */
  const sec=Math.floor(S.t); if(sec!==S.lsSec){ S.lsSec=sec; S.lsUsed=0; }
  /* クリア余韻 → 結果画面 */
  if(S.clearT>0){ S.clearT-=dt; if(S.clearT<=0){ endRun(true); return; } }

  fireWeapons(dt);
  for(const e of [...S.enemies]) updateEnemy(e,dt);
  const es=S.enemies;
  for(let i=0;i<es.length;i++){ const a=es[i]; for(let j=i+1;j<Math.min(es.length,i+9);j++){ const b=es[j];
    const dx=b.x-a.x, dy=b.y-a.y, d2=dx*dx+dy*dy, min=(a.r+b.r)*0.8;
    if(d2>0.01&&d2<min*min){ const d=Math.sqrt(d2), push=(min-d)/d*0.32;
      a.x-=dx*push; a.y-=dy*push; b.x+=dx*push; b.y+=dy*push; } } }
  S.enemies=es.filter(e=>!e.dead);

  for(const p of S.projs){
    if(p.kind==='bomb'){ p.t+=dt; const k=Math.min(1,p.t/p.fly);
      p.x+=(p.tx-p.x)*Math.min(1,dt*4); p.y+=(p.ty-p.y)*Math.min(1,dt*4); p.h=Math.sin(k*Math.PI)*70;
      if(k>=1){ p.done=true; explode(p.tx,p.ty,p.rad,p.dmg,p.chain,p.chain>0); } continue; }
    if(p.kind==='missile'){ const tgt=nearest(p.x,p.y,700**2);
      if(tgt){ const a=Math.atan2(tgt.y-p.y,tgt.x-p.x), cur=Math.atan2(p.vy,p.vx);
        let da=((a-cur+Math.PI*3)%TAU)-Math.PI; const na=cur+Math.max(-4.6*dt,Math.min(4.6*dt,da));
        const sp=Math.min(580,Math.hypot(p.vx,p.vy)+720*dt); p.vx=Math.cos(na)*sp; p.vy=Math.sin(na)*sp; } }
    if(p.kind==='boomer'||p.kind==='cross'){ p.phase+=dt;
      if(p.phase>0.62){ const dx=S.px-p.x, dy=S.py-p.y, d=Math.hypot(dx,dy)||1;
        p.vx+=dx/d*2600*dt; p.vy+=dy/d*2600*dt;
        if(d<34 && p.phase>0.8) p.done=true; } }
    if(p.kind==='axe') p.vy+=p.grav*dt;
    p.x+=p.vx*dt; p.y+=p.vy*dt; p.t-=dt; p.rot=(p.rot||0)+dt*14; p.age=(p.age||0)+dt;
    if(S.parts.length<300 && (p.kind==='missile' || Math.random()<0.55))
      S.parts.push({x:p.x,y:p.y-(p.h||0),vx:-(p.vx||0)*0.06,vy:-(p.vy||0)*0.06,t:0.3,max:0.3,
        r:p.kind==='missile'?4.2:2.6,c:p.kind==='missile'?'#ffb74d':p.kind==='wave'?'#80d8ff':'#b39ddb'});
    for(const e of S.enemies){ if(e.dead||p.hitSet?.has(e)) continue;
      if(Math.hypot(e.x-p.x,e.y-p.y)<e.r+p.r){ (p.hitSet||=new Set()).add(e);
        if(p.kind==='missile'){ p.done=true; explode(p.x,p.y,p.rad,p.dmg,0); }
        else { damage(e,p.dmg,p.vx*0.03,p.vy*0.03); if(p.pierce>0) p.pierce--; else p.done=true; }
        break; } }
    if(p.t<=0) p.done=true;
  }
  S.projs=S.projs.filter(p=>!p.done);

  for(const p of S.eprojs){ p.x+=p.vx*dt; p.y+=p.vy*dt; p.t-=dt;
    if(Math.hypot(S.px-p.x,S.py-p.y)<24){ p.done=true; hurtPlayer(p.dmg, p.x-p.vx*0.1, p.y-p.vy*0.1); }
    if(p.t<=0) p.done=true; }
  S.eprojs=S.eprojs.filter(p=>!p.done);

  for(const z of S.zones){ z.t-=dt;
    if(z.kind==='tornado'){ z.turn-=dt; if(z.turn<=0){ z.turn=rnd(0.8,1.6); const a=rnd(0,TAU); z.vx=Math.cos(a)*140; z.vy=Math.sin(a)*140; }
      z.x+=z.vx*dt; z.y+=z.vy*dt; }
    if(z.kind==='epoison'){ if(Math.hypot(S.px-z.x,S.py-z.y)<z.rad && !(S.cleared&&S.clearT>0)){
        const pd=Math.max(0,z.dps-S.stats.armor*0.5)*dt;
        S.hp-=pd; S.dmgTaken=(S.dmgTaken||0)+pd; S.hurtVisT=Math.max(S.hurtVisT,0.12);
        if(S.hp<=0) handleDeath(); } }
    else if(z.kind==='mine'){ const e=nearest(z.x,z.y,(z.rad+16)**2);
      if(e){ z.done=true; explode(z.x,z.y,z.rad+26,z.dps,0); } }
    else { if(z.kind==='blackhole' && S.parts.length<300 && Math.random()<0.8){ const a=rnd(0,TAU);
        S.parts.push({x:z.x+Math.cos(a)*z.rad,y:z.y+Math.sin(a)*z.rad,vx:-Math.cos(a)*190,vy:-Math.sin(a)*190,
          t:0.55,max:0.55,r:3,c:'#b388ff'}); }
      for(const e of [...S.enemies]){ const d=Math.hypot(e.x-z.x,e.y-z.y);
        if(d<z.rad+e.r){ damage(e,z.dps*dt,0,0,{noCrit:true});
          if(z.kind==='poison'){ e.poisonT=1.2; e.poisonDps=z.dps*0.6; }
          if(z.kind==='flame'){ e.burnT=1.4; e.burnDps=z.dps*0.7; }
          if(z.kind==='blackhole' && d>10){ e.x+=(z.x-e.x)/d*230*dt; e.y+=(z.y-e.y)/d*230*dt; }
          if(z.kind==='tornado'){ e.x+=-(e.y-z.y)*1.6*dt; e.y+=(e.x-z.x)*1.6*dt; } } } }
    if(z.t<=0) z.done=true; }
  S.zones=S.zones.filter(z=>!z.done);
  S.turrets=S.turrets.filter(t=>(t.t-=dt)>0);

  for(const s of S.strikes){ s.t-=dt;
    if(s.kind==='meteorWarn' && s.t<=0 && !s.fired){ s.fired=true;
      S.booms.push({x:s.x,y:s.y,rad:s.rad,t:0.32,kind:'meteor'}); S.shake=Math.max(S.shake,4);
      burst(s.x,s.y,'#ff9100',16,300); aoe(s.x,s.y,s.rad,s.dmg,16); beep(90,0.2,'triangle',0.045); } }
  S.strikes=S.strikes.filter(s=>s.t>0||(s.kind==='meteorWarn'&&!s.fired));

  /* ジェム合体: 遠くの小ジェムをまとめて大ジェム化し、死蔵と描画負荷を防ぐ */
  S.gemMergeT-=dt;
  if(S.gemMergeT<=0){ S.gemMergeT=0.5;
    if(S.gems.length>80){ const cell=170, buckets=new Map();
      for(const g of S.gems){ if(g.vacuum) continue;
        const key=Math.floor(g.x/cell)+':'+Math.floor(g.y/cell);
        if(!buckets.has(key)) buckets.set(key,[]);
        buckets.get(key).push(g); }
      for(const arr of buckets.values()){ if(arr.length<=5) continue;
        arr.sort((a,b)=>b.v-a.v); const keep=arr[0];
        for(let i=1;i<arr.length;i++){ keep.v+=arr[i].v; arr[i].done=true; } }
      S.gems=S.gems.filter(g=>!g.done); } }
  for(const g of S.gems){ if(g.pop>0){ g.pop-=dt; g.x+=g.vx*dt; g.y+=g.vy*dt; }
    const dx=S.px-g.x, dy=S.py-g.y, d=Math.hypot(dx,dy);
    if(g.vacuum || d<st.magnet){ const sp=g.vacuum?980:460*(1-d/(st.magnet+1))+200;
      g.x+=dx/(d||1)*sp*dt; g.y+=dy/(d||1)*sp*dt; }
    if(d<32){ g.done=true; gainXp(g.v); beep(990+Math.min(600,S.combo*4),0.04,'sine',0.011); } }
  S.gems=S.gems.filter(g=>!g.done);

  for(const p of S.pickups){ p.t-=dt;
    if(Math.hypot(S.px-p.x,S.py-p.y)<38){ p.done=true; applyPickup(p.kind); }
    if(p.t<=0) p.done=true; }
  S.pickups=S.pickups.filter(p=>!p.done);

  for(const c of S.chests){ c.t+=dt;
    if(S.parts.length<300 && Math.random()<dt*7)
      S.parts.push({x:c.x+rnd(-26,26),y:c.y+rnd(-20,10),vx:rnd(-14,14),vy:rnd(-56,-30),t:0.6,max:0.6,r:3,c:'#ffe082'});
    if(Math.hypot(S.px-c.x,S.py-c.y)<46){ c.done=true; S.chestQueue++; } }
  S.chests=S.chests.filter(c=>!c.done);

  for(const p of S.parts){ p.x+=p.vx*dt; p.y+=p.vy*dt; p.vx*=0.92; p.vy*=0.92; p.t-=dt; }
  S.parts=S.parts.filter(p=>p.t>0);
  for(const t of S.texts){ t.y-=46*dt; t.t-=dt; t.age=(t.age||0)+dt; } S.texts=S.texts.filter(t=>t.t>0);
  for(const b of S.booms) b.t-=dt; S.booms=S.booms.filter(b=>b.t>0);
  S.shake=Math.max(0,S.shake-dt*24);
  if(S.boss) $('bossBar').style.width=Math.max(0,S.boss.hp/S.boss.maxHp*100)+'%';
  updateHud();
  if(S.clearT>0){ /* クリア余韻中は選択画面を開かない */ }
  else if(S.mode==='play' && S.chestQueue>0) openChest();
  else if(S.pendingLevels>0 && S.mode==='play') openLevelUp();
}
function explode(x,y,rad,dmg,chain,evo=false){ S.booms.push({x,y,rad,t:0.32,kind:evo?'evo_boom':'boom'}); S.shake=Math.max(S.shake,3.5);
  burst(x,y,'#ff9100',14,320); beep(90,0.2,'triangle',0.045); aoe(x,y,rad,dmg,18);
  if(chain>0){ const e=nearest(x,y,320**2); if(e) S.pendingBooms.push({x:e.x,y:e.y,rad:rad*0.85,dmg:dmg*0.7,chain:chain-1,evo,at:S.t+0.13}); } }
function applyPickup(kind){
  if(kind==='heal'){ heal(50); banner('💖 HP回復！'); }
  else if(kind==='magnet'){ for(const g of S.gems) g.vacuum=true; banner('🧲 ジェム全吸引！'); }
  else if(kind==='bomb'){ banner('💥 全画面爆発！'); S.shake=12; S.hitstop=Math.max(S.hitstop,0.06);
    for(const e of [...S.enemies]) damage(e,(60+S.level*6)*S.stats.power,(e.x-S.px)*0.25,(e.y-S.py)*0.25); }
  else if(kind==='haste'){ S.cds={}; banner('⏩ 全スキル再使用可能！'); }
  beep(1174,0.16,'triangle',0.04);
}
function updateHud(force=false){
  const c=S._hudCache||(S._hudCache={});
  const set=(k,v,fn)=>{ if(force||c[k]!==v){ c[k]=v; fn(v); } };
  const hpPct=Math.round(S.hp/S.maxHp*1000)/10;
  set('hp',hpPct,v=>{ $('hpBar').style.width=v+'%';
    const hg=$('hpGhost'); if(hg) hg.style.width=v+'%'; });
  set('hpLabel',`${Math.ceil(S.hp)}/${S.maxHp}`,v=>$('hpLabel').textContent='HP '+v);
  set('xp',Math.round(Math.min(100,S.xp/S.xpNext*100)*2)/2,v=>$('xpBar').style.width=v+'%');
  set('lv',S.level,v=>$('lvLabel').textContent='Lv '+v);
  set('timer',Math.floor(S.t),v=>$('timer').textContent=fmt(v));
  set('kills',S.kills,v=>$('kills').textContent='撃破 '+v);
  if(!S.boss) $('bossWrap').classList.add('hidden');
  const goal=$('goal');
  if(goal){ let g='';
    if(S.cleared && !S.endless) g='🎉 クリア！';
    else if(S.endless) g=`∞ エンドレス ${fmt(S.t)}`;
    else if(S.boss && S.boss.final) g='⚔️ 最終ボスを倒せ！';
    else if(S.boss) g='⚔️ ボスを倒せ！';
    else if(S.bossIdx<MID_BOSS_TIMES.length) g=`次のボスまで ${fmt(Math.max(0,MID_BOSS_TIMES[S.bossIdx]-S.t))}`;
    else if(!S.finalSpawned) g=`最終ボスまで ${fmt(Math.max(0,FINAL_BOSS_TIME-S.t))}`;
    else g='⚔️ 最終ボスを倒せ！';
    set('goal',g,v=>goal.textContent=v); }
  const cb=$('combo');
  if(S.combo>=10){ cb.classList.remove('hidden');
    set('combo',S.combo,v=>cb.textContent=`${v} COMBO${v>=50?' 🔥':''}`);
    if(S._comboShown!==S.combo && AT-(S._comboPopAt||0)>0.28){ S._comboShown=S.combo; S._comboPopAt=AT;
      try{ cb.animate([{transform:'scale(1.45) rotate(-3deg)'},{transform:'scale(1) rotate(0deg)'}],{duration:190,easing:'cubic-bezier(.2,1.6,.4,1)'}); }catch(_){} } }
  else { cb.classList.add('hidden'); S._comboShown=0; c.combo=0; } }
function updateWeaponIcons(){
  const w=Object.entries(S.weapons).map(([k,v])=>
    `<div class="wicon" style="${S.evos['evo_'+k]?'border-color:#ffd740':''}">${iconHtml(WICON[k],WEAPONS[k].icon)}<small>${v}</small></div>`);
  while(w.length<WEAPON_SLOTS) w.push('<div class="wicon empty"></div>');
  $('weaponIcons').innerHTML=w.join('');
  const ps=Object.entries(S.statLv).map(([k,v])=>
    `<div class="picon">${STATS[k].icon}<small>${v}</small></div>`);
  while(ps.length<PASSIVE_SLOTS) ps.push('<div class="picon empty"></div>');
  const pel=$('passiveIcons'); if(pel) pel.innerHTML=ps.join('');
}

/* 武器の数値情報（3択で次Lvの目安を表示） */
const WEAPON_DMG = {blade:[37,52,67,82,97],bolt:[19,26,33,40,47],orbit:[23,32,41,50,59],
  thunder:[32,44,56,68,80],bomb:[56,78,100,122,144],missile:[26,36,46,56,66],aura:[18,26,34,42,50],
  boomer:[34,48,62,76,90],chain:[28,39,50,61,72],poison:[34,48,62,76,90],meteor:[46,62,78,94,110],
  laser:[50,70,90,110,130],drone:[15,21,27,33,39],wave:[40,56,72,88,104],frost:[46,66,86,106,126],
  flame:[33,46,59,72,85],axe:[42,58,74,90,106],shuriken:[15,21,27,33,39],spear:[52,72,92,112,132],
  cross:[50,70,90,110,130],blackhole:[56,78,100,122,144],turret:[24,33,42,51,60],wolf:[25,35,45,55,65],
  mine:[58,80,102,124,146],tornado:[42,58,74,90,106]};
function weaponInfo(id, lv, evo=false){ const d=WEAPON_DMG[id]; if(!d) return '';
  const cur=lv>0?d[Math.min(4,lv-1)]:0, nxt=d[Math.min(4,lv)];
  const cd=WEAPONS[id].cd?`間隔${WEAPONS[id].cd}秒`:'常時発動';
  return evo?`威力目安 ${nxt}→進化で大幅強化・${cd}`
    : lv?`威力目安 ${cur}→${nxt}・${cd}`:`威力目安 ${nxt}・${cd}`; }
/* ============ レベルアップ / 宝箱 ============ */
function skillPool(){
  const pool=[];
  const wCount=Object.keys(S.weapons).length, sCount=Object.keys(S.statLv).length;
  const needPassives=new Set(); /* 所持武器の進化に必要なパッシブ */
  for(const ev of Object.values(EVOS)) if(S.weapons[ev.base]) needPassives.add(ev.need);
  for(const [id,w] of Object.entries(WEAPONS)){ const lv=S.weapons[id]||0;
    if(lv>=5) continue;
    if(lv===0 && (wCount>=WEAPON_SLOTS || !weaponUnlocked(id))) continue;
    const f=evoForWeapon(id);
    let recipe='';
    if(f){ const [eid,ev]=f;
      recipe=S.evos[eid] ? `🌟 ${ev.name} 進化済み`
        : `進化「${ev.name.replace('進化：','')}」条件：武器Lv5＋${STATS[ev.need].name}Lv3（現在 ${STATS[ev.need].name}Lv${S.statLv[ev.need]||0}）`; }
    pool.push({type:'weapon',id,lv:lv+1,icon:iconHtml(WICON[id],w.icon),name:w.name,
      desc:lv?w.desc+'（強化）':'NEW! '+w.desc, recipe, info:weaponInfo(id,lv),
      w:lv?(lv===4?14:11):(S.t<120?6:3.5)}); }
  for(const [id,st] of Object.entries(STATS)){ const lv=S.statLv[id]||0, max=st.max||5;
    if(lv>=max) continue;
    if(lv===0 && sCount>=PASSIVE_SLOTS) continue;
    const needFor=Object.values(EVOS).find(ev=>ev.need===id && S.weapons[ev.base] && !S.evos['evo_'+ev.base]);
    const recipe=needFor?`進化条件：${WEAPONS[needFor.base].name}Lv5（現在Lv${S.weapons[needFor.base]}）＋このパッシブLv3（現在Lv${lv}）`:'';
    let w=needPassives.has(id)?(lv?12:9):(lv?7:3.5);
    if(needFor && S.weapons[needFor.base]>=4) w*=1.9;
    if(needFor && lv===2) w*=1.5;
    pool.push({type:'stat',id,lv:lv+1,icon:iconHtml(PASSIVE_ICON[id],st.icon),name:st.name,desc:st.desc,recipe,w:w*(needFor?1+S.stats.luck*0.08:1)}); }
  for(const [id,ev] of Object.entries(EVOS)){
    if(!S.evos[id] && (S.weapons[ev.base]||0)>=5 && (S.statLv[ev.need]||0)>=3)
      pool.push({type:'evo',id,lv:1,icon:iconHtml(EICON[id],ev.icon),name:ev.name,
        desc:ev.desc, recipe:'🌟 進化条件達成！', info:weaponInfo(ev.base,5,true), w:60+S.stats.luck*12}); }
  return pool;
}
function fallbackPicks(){ const amt=Math.round(60*(1+S.stats.luck*0.1));
  return [
  {type:'heal',id:'heal',lv:0,icon:'💖',name:'HP回復',desc:'HPを60回復する',w:1},
  {type:'souls',id:'souls',lv:0,icon:'💎',name:'ソウル獲得',amount:amt,desc:`ソウル +${amt}（メタ強化・解放に使用）`,w:1},
  {type:'reroll',id:'reroll',lv:0,icon:'🎲',name:'リロール補充',desc:'リロール回数 +2',w:1},
  ]; }
function drawPicks(n=3){ const pool=skillPool(), picks=[];
  while(picks.length<n && pool.length){
    let total=0; for(const p of pool) total+=p.w;
    let r=Math.random()*total, idx=0;
    for(let i=0;i<pool.length;i++){ r-=pool[i].w; if(r<=0){ idx=i; break; } }
    picks.push(pool.splice(idx,1)[0]); }
  for(const f of fallbackPicks()){ if(picks.length>=n) break;
    picks.push({...f, icon:f.type==='souls'?iconHtml('fx_gem3','💎'):f.icon}); }
  return picks; }
function showChoices(title, picks, onPick){
  S._picks=picks; S._choiceAt=performance.now(); let picked=false;
  $('levelTitle').textContent=title;
  $('choices').innerHTML='';
  picks.forEach((p,idx)=>{ const b=document.createElement('button');
    b.className='choice'+(p.type==='evo'?' evo':''); b.type='button';
    b.style.animationDelay=(idx*0.09)+'s';
    b.innerHTML=`<div class="ic">${p.icon}</div><div><div class="nm">${p.name} <span class="lv">${p.type==='evo'?'EVOLUTION':p.lv?'Lv'+p.lv:''}</span></div><div class="ds">${p.desc}</div>${p.info?`<div class="info">${p.info}</div>`:''}${p.recipe?`<div class="recipe${p.type==='evo'?' done':''}">${p.recipe}</div>`:''}</div>`;
    b.onclick=()=>{ if(picked || performance.now()-S._choiceAt<320) return; picked=true;
      $('choices').querySelectorAll('button').forEach(x=>x.disabled=true); onPick(p); };
    $('choices').appendChild(b); });
  $('levelScreen').classList.remove('hidden');
}
function openLevelUp(){ S.mode='level'; needsDraw=true; S.levelPopAt=AT; beep(784,0.15,'triangle',0.04);
  const sub=$('levelSub');
  if(sub) sub.textContent = meta.seenHint.level ? 'スキルを1つ選んでね'
    : '武器6枠・パッシブ6枠。進化条件（武器Lv5＋対応パッシブLv3）を狙おう！';
  if(!meta.seenHint.level){ meta.seenHint.level=1; saveMeta(); }
  burst(S.px,S.py,'#ffe082',22,260);
  for(const g of S.gems) g.vacuum=true; /* レベルアップで全ジェム吸引 */
  const picks=drawPicks(3);
  const rb=$('rerollBtn'); rb.classList.remove('hidden');
  rb.textContent=`🎲 リロール（残り${S.rerolls}）`; rb.disabled=S.rerolls<=0;
  rb.onclick=()=>{ if(S.rerolls>0){ S.rerolls--; openLevelUp(); } };
  showChoices('LEVEL UP!', picks, p=>{ applyPick(p); S.pendingLevels--;
    $('levelScreen').classList.add('hidden');
    if(S.chestQueue>0) openChest();
    else if(S.pendingLevels>0) openLevelUp();
    else { S.mode='play'; lastT=performance.now(); } });
}
function openChest(){ S.mode='level'; needsDraw=true; S.chestQueue--; beep(1046,0.2,'triangle',0.05);
  const pool=skillPool();
  const evoPicks=pool.filter(p=>p.type==='evo');
  const picks=[], seen=new Set();
  const add=p=>{ const k=p.type+':'+p.id;
    if(!seen.has(k) && picks.length<3){ seen.add(k); picks.push(p); } };
  if(evoPicks.length) add(pick(evoPicks)); /* 進化可能なら確定枠 */
  else { const upgrades=pool.filter(p=>p.type==='weapon' && S.weapons[p.id]);
    if(upgrades.length) add(pick(upgrades)); } /* なければ所持武器強化を保証 */
  let guard=0;
  while(picks.length<3 && guard++<12) for(const p of drawPicks(3))
    if(p.type!=='souls') add(p); /* 固定ソウル枠と重複させない */
  for(const f of fallbackPicks()){ if(picks.length>=3) break;
    if(f.type!=='souls') add({...f,icon:f.icon}); }
  const chestAmt=Math.round(80*(1+S.stats.luck*0.1));
  picks.push({type:'souls',id:'souls',lv:0,amount:chestAmt,icon:iconHtml('fx_gem3','💎'),name:'ソウル大量獲得',
    desc:`ソウル +${chestAmt}（メタ強化・解放に使用）`});
  const rb=$('rerollBtn'); rb.classList.add('hidden'); rb.onclick=null;
  showChoices('🎁 宝箱！', picks, p=>{ applyPick(p);
    $('levelScreen').classList.add('hidden');
    if(S.chestQueue>0) openChest();
    else if(S.pendingLevels>0) openLevelUp();
    else { S.mode='play'; lastT=performance.now(); } });
}
function applyPick(p){ S.levelPopAt=AT;
  if(p.type==='heal'){ heal(60); banner('💖 HP回復！'); }
  else if(p.type==='reroll'){ S.rerolls+=2; banner('🎲 リロール+2'); }
  else if(p.type==='weapon'){ S.weapons[p.id]=p.lv; updateWeaponIcons(); }
  else if(p.type==='evo'){ S.evos[p.id]=1; banner(`🌟 ${EVOS[p.id].name}！`); S.shake=Math.max(S.shake,5);
    burst(S.px,S.py,'#ffd740',36,360); updateWeaponIcons(); }
  else if(p.type==='souls'){ const amt=p.amount||80; meta.souls+=amt; S.soulsEarned+=amt; meta.life.souls+=amt; saveMeta(); banner(`💎 ソウル+${amt}`); }
  else { S.statLv[p.id]=p.lv; const st=S.stats;
    if(p.id==='power') st.power*=1.10; if(p.id==='speed') st.speed*=1.08;
    if(p.id==='magnet') st.magnet*=1.40; if(p.id==='haste') st.haste*=0.92;
    if(p.id==='area') st.area*=1.10; if(p.id==='regen') st.regen+=0.6;
    if(p.id==='armor') st.armor+=2; if(p.id==='vital'){ S.maxHp+=25; heal(30); }
    if(p.id==='crit') st.crit+=0.06; if(p.id==='critdmg') st.critdmg+=0.35;
    if(p.id==='lifesteal') st.lifesteal+=0.002; if(p.id==='dodge') st.dodge+=0.04;
    if(p.id==='xpgain') st.xpgain*=1.12; if(p.id==='luck') st.luck+=1;
    if(p.id==='duration') st.duration*=1.15; if(p.id==='multi') st.multi+=1;
    if(p.id==='knock') st.knock*=1.25; if(p.id==='thorns') st.thorns+=18;
    if(p.id==='shield'){ st.shieldMax=p.lv; st.shieldCd=0; }
    if(p.id==='healup') st.healup*=1.3; if(p.id==='greed') st.greed=Math.min(2, Math.round((st.greed+0.2)*100)/100);
    if(p.id==='proj') st.proj*=1.15; if(p.id==='growth') st.growth+=1;
    if(p.id==='revive') S.revives+=1;
    updateWeaponIcons(); }
  beep(1046,0.12,'triangle',0.04); updateHud();
}
function titleOf(){ if(S.cleared && S.t<600) return '👑 終焉を討ちし者';
  if(S.cleared) return '👑 激昂の魔王を討ちし者';
  if(S.maxCombo>=200) return '🔥 コンボマスター';
  if(S.kills>=1500) return '💀 千人斬り';
  if(Object.keys(S.evos).length>=3) return '🌟 進化の達人';
  if(S.level>=30) return '📈 成長の鬼';
  if(S.eliteCount>=8) return '⚔️ エリートハンター';
  return '🌙 夜を駆ける者'; }
function nextUnlockText(){ const cands=[];
  for(const [id,st] of Object.entries(STAGES)) if(!stageUnlocked(id)) cands.push([st.cost,st.name]);
  for(const [id,ch] of Object.entries(CHARS)) if(!charUnlocked(id)) cands.push([ch.cost,ch.name]);
  for(const [id,cost] of Object.entries(LOCKED_WEAPONS)) if(!weaponUnlocked(id)) cands.push([cost,WEAPONS[id].name]);
  if(!cands.length) return '🔓 解放要素は全て解放済み！';
  cands.sort((a,b)=>a[0]-b[0]); const [cost,name]=cands[0];
  return meta.souls>=cost ? `🔓 「${name}」を解放できるよ！（💎${cost}）`
    : `次の解放「${name}」まであと 💎${cost-meta.souls}`; }
function endRun(cleared){ if(!S || S.mode==='result') return;
  if(S.cleared) cleared=true;
  S.mode='result'; needsDraw=true; hideHint(); updateHud(); recordRun();
  $('bossWrap').classList.add('hidden');
  $('resultTitle').textContent=cleared?'🎉 最終ボス撃破クリア！':'💀 GAME OVER';
  const newRec=[];
  if(S.prevBest){ if(Math.floor(S.t)>S.prevBest.time && S.prevBest.time>0) newRec.push('最高生存時間');
    if(S.level>S.prevBest.level && S.prevBest.level>0) newRec.push('最高レベル'); }
  const achHtml=S.newAchs.length?`<div class="achGot">🏆 実績解放！ ${S.newAchs.map(a=>`${a.icon}${a.name}（💎+${a.soul}）`).join('／')}</div>`:'';
  $('resultStats').innerHTML=`生存時間 <b data-count-time="${Math.floor(S.t)}">${fmt(0)}</b>${S.prevBest?.time?`（ベスト ${fmt(S.prevBest.time)}）`:''}<br>レベル <b>Lv <span data-count="${S.level}">0</span></b> ／ 撃破数 <b data-count="${S.kills}">0</b><br>`+
    `最大コンボ <b data-count="${S.maxCombo}">0</b> ／ ボス撃破 <b data-count="${S.bossKills}">0</b> ／ 進化 <b data-count="${Object.keys(S.evos).length}">0</b>種<br>獲得ソウル <b>💎<span data-count="${S.soulsEarned}">0</span></b>（所持 💎${meta.souls}）<br>`+
    (newRec.length?`<div class="newRec">✨ 新記録：${newRec.join('・')}！</div>`:'')+achHtml+
    `<div class="nextUnlock">${nextUnlockText()}</div>`+
    `<b>${titleOf()}</b><br>${buildHtml(true)}`;
  { const t0=performance.now(), els=$('resultStats').querySelectorAll('[data-count],[data-count-time]');
    const gen=runGen; const tick=now=>{ if(!S || S.mode!=='result' || gen!==runGen) return;
      const k=easeOutCubic((now-t0)/950);
      els.forEach(el=>{ if(el.dataset.countTime!==undefined) el.textContent=fmt(Math.floor(+el.dataset.countTime*k));
        else el.textContent=Math.floor(+el.dataset.count*k); });
      if(k<1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick); }
  $('endlessBtn').classList.toggle('hidden',!cleared);
  $('resultScreen').classList.remove('hidden'); beep(cleared?880:160,0.4,'triangle',0.05); }

/* ============ 描画 ============ */
function stageGround(stageId){ const st=STAGES[stageId]||STAGES.neon;
  if(drawBackdrop._cache && drawBackdrop._cache.id===stageId) return drawBackdrop._cache.cv;
  if(!imgs.ground.complete||!imgs.ground.naturalWidth) return null;
  const c=document.createElement('canvas'); c.width=c.height=512;
  const g=c.getContext('2d'); g.drawImage(imgs.ground,0,0,512,512);
  g.globalCompositeOperation='overlay'; g.fillStyle=st.tint; g.fillRect(0,0,512,512);
  g.globalCompositeOperation='source-over';
  drawBackdrop._cache={id:stageId,cv:c}; return c; }
function drawBackdrop(){ ctx.setTransform(DPR,0,0,DPR,0,0); ctx.fillStyle='#12082b'; ctx.fillRect(0,0,W,H);
  const g=stageGround(meta.selStage);
  if(g){ const s=512;
    for(let x=0;x<W;x+=s) for(let y=0;y<H;y+=s) ctx.drawImage(g,x,y,s,s); } }
function draw(){
  ctx.setTransform(DPR,0,0,DPR,0,0);
  const shx=S.shake?(Math.random()-0.5)*S.shake:0, shy=S.shake?(Math.random()-0.5)*S.shake:0;
  const camX=S.px-W/2+shx, camY=S.py-H/2+shy;
  ctx.fillStyle='#1a0b3d'; ctx.fillRect(0,0,W,H);
  const groundCv=stageGround(S.stageId);
  if(groundCv){ const s=512, ox=-(((camX%s)+s)%s), oy=-(((camY%s)+s)%s);
    for(let x=ox-s;x<W;x+=s) for(let y=oy-s;y<H;y+=s) ctx.drawImage(groundCv,x,y,s,s); }
  /* 空気感: 霧のパララックス＋漂う光の粒子（霧は事前描画スプライト） */
  if(!draw._fog || draw._fogStage!==S.stageId){ const c=document.createElement('canvas'); c.width=c.height=256;
    const g=c.getContext('2d'), fg=g.createRadialGradient(128,128,8,128,128,128);
    fg.addColorStop(0,S.stage.fog+'0.13)'); fg.addColorStop(1,S.stage.fog+'0)');
    g.fillStyle=fg; g.fillRect(0,0,256,256); draw._fog=c; draw._fogStage=S.stageId; }
  for(let i=0;i<3;i++){ const fx=((i*397-camX*0.32+AT*9*(i%2?1:-1))%(W+520)+(W+520))%(W+520)-260;
    const fy=((i*281-camY*0.32)%(H+420)+(H+420))%(H+420)-210+Math.sin(AT*0.24+i*1.7)*22;
    ctx.drawImage(draw._fog,fx-230,fy-230,460,460); }
  ctx.save(); ctx.globalCompositeOperation='lighter';
  for(let i=0;i<28;i++){ const mx=((i*173.3-camX*0.55+AT*(7+(i%3)*4))%(W+40)+(W+40))%(W+40)-20;
    const my=((i*269.7-camY*0.55-AT*5)%(H+40)+(H+40))%(H+40)-20+Math.sin(AT*0.9+i*2.1)*7;
    ctx.globalAlpha=0.10+0.13*(0.5+0.5*Math.sin(AT*1.7+i*2.7));
    ctx.fillStyle=i%4?S.stage.mote[0]:S.stage.mote[1];
    ctx.beginPath(); ctx.arc(mx,my,i%5?1.7:2.7,0,TAU); ctx.fill(); }
  ctx.restore(); ctx.globalAlpha=1;
  ctx.save(); ctx.translate(-camX,-camY);
  const inView=(x,y,m=260)=>x>camX-m&&x<camX+W+m&&y>camY-m&&y<camY+H+m;
  /* ゾーン（毒沼・炎・ブラックホール・竜巻・地雷） */
  for(const z of S.zones){ if(!inView(z.x,z.y,z.rad+80)) continue;
    const fade=Math.min(1,z.t/0.6);
    ctx.save(); ctx.translate(z.x,z.y);
    const cols={poison:'rgba(105,240,174,',flame:'rgba(255,110,0,',epoison:'rgba(174,234,0,',blackhole:'rgba(124,77,255,',tornado:'rgba(128,216,255,',mine:'rgba(255,82,82,'};
    ctx.beginPath(); ctx.arc(0,0,z.rad,0,TAU);
    ctx.fillStyle=(cols[z.kind]||'rgba(255,255,255,')+'0.08)'; ctx.fill();
    /* 沼・雲そのものは脈動させない。動きは泡の発生と消滅・漂う粉で出す */
    if(z.kind==='poison'){ drawAnim('an_poison',cycFrame(AT+z.x*0.01,5,4,true),z.rad*2.5,0,0.95*fade);
      /* 毒の泡が膨らんで弾ける（回転ではなく発生と消滅） */
      for(let i=0;i<7;i++){ const ph=((AT*0.8+i/7+z.x*0.013)%1+1)%1;
        const bx=Math.sin(i*2.399+z.y)*z.rad*0.62, by=Math.cos(i*1.7+z.x)*z.rad*0.4-ph*16;
        ctx.globalAlpha=(1-ph)*0.8*fade; ctx.strokeStyle='#a7ffcb'; ctx.lineWidth=1.8;
        ctx.beginPath(); ctx.arc(bx,by,2+ph*7,0,TAU); ctx.stroke(); }
      ctx.globalAlpha=1; }
    else if(z.kind==='epoison'){ /* 毒雲は漂って広がる。回さない */
      drawFx('fx_poisoncloud',z.rad*2.2,Math.sin(AT*0.5+z.x)*0.06,0.8*fade,1.06,0.94);
      risingMotes(0,6,z.rad*0.7,6,'#c6ff7a',z.x*0.01,40); }
    else if(z.kind==='flame'){ const fl=1+Math.sin(AT*11+z.x*0.09)*0.09;
      drawAnim('an_flame',cycFrame(AT+z.y*0.013,9),z.rad*(z.ev?3.1:2.6),0,(0.88+0.12*Math.sin(AT*13+z.y*0.07))*fade,1,fl);
      if(z.ev) drawAnim('an_flame',cycFrame(AT+z.y*0.013+0.22,9),z.rad*2.2,0,0.4*fade,0.9,fl*1.12);
      risingMotes(0,4,z.rad*0.65,7,'#ffb74d',z.y*0.01,58); }
    else if(z.kind==='blackhole'){
      /* 主役は吸い込みの流れ。渦素材はゆっくり、光の筋が中心へ落ちていく */
      drawAnim('an_blackhole',cycFrame(AT,7),z.rad*2.15,AT*0.22,0.9*fade);
      ctx.save(); ctx.globalCompositeOperation='lighter';
      for(let i=0;i<16;i++){ const ph=(AT*0.9+i/16)%1; /* 外→内へ加速しながら落ちる */
        const rr2=z.rad*(1.25-ph*1.12), a=i*2.399+ph*2.6;
        const x1=Math.cos(a)*rr2, y1=Math.sin(a)*rr2*0.82;
        const a2=a+0.35, rr3=z.rad*(1.25-Math.min(1,ph+0.09)*1.12);
        ctx.globalAlpha=Math.sin(ph*Math.PI)*0.85*fade;
        ctx.strokeStyle=i%3?'#b388ff':'#e1bee7'; ctx.lineWidth=1.6+ph*1.8;
        ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(Math.cos(a2)*rr3,Math.sin(a2)*rr3*0.82); ctx.stroke(); }
      ctx.restore(); ctx.globalAlpha=1;
      /* 降着円盤（楕円の輪）と事象の地平線（黒い核＋縁の光） */
      ctx.beginPath(); ctx.ellipse(0,0,z.rad*0.5,z.rad*0.16,0,0,TAU);
      ctx.strokeStyle=`rgba(255,190,120,${0.65*fade})`; ctx.lineWidth=3.2; ctx.stroke();
      ctx.beginPath(); ctx.arc(0,0,z.rad*0.16,0,TAU); ctx.fillStyle=`rgba(2,0,10,${0.96*fade})`; ctx.fill();
      ctx.beginPath(); ctx.arc(0,0,z.rad*0.16,Math.PI*0.9,Math.PI*1.9);
      ctx.strokeStyle=`rgba(255,235,200,${0.9*fade})`; ctx.lineWidth=2.4; ctx.stroke(); }
    else if(z.kind==='tornado'){
      /* 竜巻は回転＋上下のうねり＋巻き上げられる瓦礫と裾の砂塵 */
      const sway=Math.sin(AT*3.1+z.x)*9, stretch=1+Math.sin(AT*4.3+z.y)*0.1;
      ctx.beginPath(); ctx.ellipse(0,z.rad*0.78,z.rad*(0.85+Math.sin(AT*6+z.x)*0.12),z.rad*0.2,0,0,TAU);
      ctx.fillStyle=`rgba(180,225,255,${0.16*fade})`; ctx.fill();
      ctx.save(); ctx.translate(sway*0.4,-z.rad*0.12);
      drawAnim('an_tornado',cycFrame(AT+z.x*0.01,10),z.rad*2.6,Math.sin(AT*2.6+z.x)*0.07,0.95*fade,1,stretch);
      ctx.restore();
      for(let i=0;i<9;i++){ const ph=((AT*1.15+i/9+z.x*0.01)%1+1)%1; /* 下から上へ巻き上がる */
        const a=ph*TAU*2.2+i*2.399, rr2=z.rad*(0.72-ph*0.34);
        ctx.globalAlpha=Math.sin(ph*Math.PI)*0.9*fade;
        ctx.fillStyle=i%3?'#cfd8dc':'#ffe082';
        ctx.beginPath(); ctx.arc(Math.cos(a)*rr2+sway*ph,z.rad*0.8-ph*z.rad*1.9,2.2+(i%3),0,TAU); ctx.fill(); }
      ctx.globalAlpha=1; }
    else if(z.kind==='mine'){
      /* 地雷は脈動ではなくセンサー。敵が近いほど警告灯が速く点滅し探知リングが縮む */
      let nd=1e9; for(const e of S.enemies){ const d=Math.hypot(e.x-z.x,e.y-z.y); if(d<nd) nd=d; }
      const near=clamp01(1-(nd-z.rad)/190);
      const blinkHz=1.2+near*9, on=((AT*blinkHz+z.x*0.37)%1+1)%1<0.5;
      ctx.beginPath(); ctx.arc(0,0,z.rad*(1.15-near*0.3),0,TAU);
      ctx.strokeStyle=`rgba(255,82,82,${0.18+near*0.5})`; ctx.lineWidth=1.6; ctx.stroke();
      drawFx('fx_mine',56,0,fade);
      if(on){ ctx.save(); ctx.globalCompositeOperation='lighter';
        const lg=ctx.createRadialGradient(0,-12,0,0,-12,20);
        lg.addColorStop(0,'rgba(255,120,120,0.95)'); lg.addColorStop(1,'rgba(255,60,60,0)');
        ctx.fillStyle=lg; ctx.beginPath(); ctx.arc(0,-12,20,0,TAU); ctx.fill(); ctx.restore();
        ctx.fillStyle='#ffebee'; ctx.beginPath(); ctx.arc(0,-12,3.4,0,TAU); ctx.fill(); } }
    ctx.restore(); }
  /* ジェム */
  for(const g of S.gems){ if(!inView(g.x,g.y,60)) continue;
    /* ジェム本体は脈動・首振りさせない。浮遊と、面が光を拾う閃きだけで見せる */
    const bob=Math.sin(AT*5+g.x*0.05)*3;
    const gd=Math.hypot(S.px-g.x,S.py-g.y), suck=g.vacuum||gd<S.stats.magnet;
    const gemFx=g.v>=15?'fx_gem3':g.v>=5?'fx_gem2':'fx_gem1';
    const gemSize=g.v>=60?56:g.v>=15?44:g.v>=5?34:27;
    if(suck) fxAt(gemFx,g.x,g.y,gemSize,
      Math.atan2(S.py-g.y,S.px-g.x),1,1.45,0.78);
    else { fxAt(gemFx,g.x,g.y+bob,gemSize,
        Math.sin(AT*3+g.y*0.05)*0.08);
      const gl=0.5+0.5*Math.sin(AT*4.4+g.x*0.31);
      if(gl>0.82) fxAt('fx_star',g.x+8,g.y+bob-9,17+gl*7,0,(gl-0.82)*3.2); } }
  /* 拾い物 */
  const pickFx={heal:'fx_pick_heal',magnet:'fx_pick_magnet',bomb:'fx_pick_bomb',haste:'fx_pick_haste'};
  for(const p of S.pickups){ if(!inView(p.x,p.y,80)) continue;
    const hop=Math.abs(Math.sin(AT*3.6+p.x*0.05)), bob=-hop*9;
    const blink=p.t<2.5?(Math.sin(AT*14)>0?1:0.35):1;
    ctx.save(); ctx.translate(p.x,p.y+16);
    ctx.beginPath(); ctx.ellipse(0,0,20+hop*7,6+hop*2,0,0,TAU);
    ctx.strokeStyle=`rgba(255,224,130,${0.55*blink})`; ctx.lineWidth=2.4; ctx.stroke(); ctx.restore();
    risingMotes(p.x,p.y+14,20,5,'#ffe082',p.x*0.01,44);
    fxAt('fx_star',p.x,p.y+bob-16,26,0,0.5*blink*(0.6+0.4*Math.sin(AT*5+p.x)));
    fxAt(pickFx[p.kind],p.x,p.y+bob,50,Math.sin(AT*3+p.x)*0.1,blink,1+hop*0.06,1-hop*0.05); }
  /* 宝箱 */
  for(const c of S.chests){ const hop=Math.abs(Math.sin(c.t*4.2)), bob=-hop*11;
    const land=1-hop, csx=1+land*0.13, csy=1-land*0.15;
    ctx.save(); ctx.translate(c.x,c.y+(c.boss?34:27));
    ctx.beginPath(); ctx.ellipse(0,0,(c.boss?34:27)+hop*6,8,0,0,TAU);
    ctx.fillStyle='rgba(0,0,0,0.38)'; ctx.fill(); ctx.restore();
    { const cg=ctx.createRadialGradient(c.x,c.y+bob,4,c.x,c.y+bob,c.boss?74:60);
      cg.addColorStop(0,'rgba(255,224,130,0.34)'); cg.addColorStop(1,'rgba(255,224,130,0)');
      ctx.fillStyle=cg; ctx.beginPath(); ctx.arc(c.x,c.y+bob,c.boss?74:60,0,TAU); ctx.fill(); }
    risingMotes(c.x,c.y+bob+16,26,7,'#ffe082',c.x*0.01,62);
    fxAt('fx_chest',c.x,c.y+bob,c.boss?80:64,Math.sin(c.t*4.2)*0.07,1,csx,csy); }
  /* 聖域オーラ（魔法陣2層逆回転＋光の柱＋羽根バースト＋波紋＋周回粒子） */
  const auraLv=S.weapons.aura;
  if(auraLv){ const evo=!!S.evos.evo_aura;
    const rad=(78+auraLv*13)*S.stats.area*(evo?1.35:1);
    ctx.save(); ctx.globalCompositeOperation='lighter';
    /* 地面の光 */
    const grd=ctx.createRadialGradient(S.px,S.py,rad*0.1,S.px,S.py,rad);
    grd.addColorStop(0,evo?'rgba(255,240,180,0.20)':'rgba(255,224,130,0.15)');
    grd.addColorStop(0.75,'rgba(255,200,90,0.07)'); grd.addColorStop(1,'rgba(255,200,90,0)');
    ctx.beginPath(); ctx.arc(S.px,S.py,rad,0,TAU); ctx.fillStyle=grd; ctx.fill();
    /* 広がる波紋 */
    for(let i=0;i<2;i++){ const ph=(AT*0.55+i*0.5)%1;
      ctx.beginPath(); ctx.ellipse(S.px,S.py+8,rad*(0.25+ph*0.78),rad*(0.25+ph*0.78)*0.42,0,0,TAU);
      ctx.strokeStyle=`rgba(255,224,130,${(1-ph)*0.5})`; ctx.lineWidth=3*(1-ph)+1; ctx.stroke(); }
    /* 魔法陣：外輪と内輪が逆回転（楕円で地面に寝かせる） */
    ctx.save(); ctx.translate(S.px,S.py+10); ctx.scale(1,0.46);
    drawAnim('an_aura_out',0,rad*2.12,AT*0.16,0.66);
    drawAnim('an_aura_in',0,rad*1.52,-AT*0.26,0.6);
    if(evo) drawAnim('an_aura_out',0,rad*1.05,AT*0.4,0.62);
    ctx.restore();
    /* 立ち上る光の柱（フレームアニメーション、往復再生） */
    const pillarH=rad*(evo?2.5:1.95);
    animAt('an_aura_pillar',cycFrame(AT,7,4,true),S.px,S.py+14-pillarH*0.32,pillarH,0,evo?0.55:0.46,0.62,1);
    /* 羽根バーストが周期的に広がる */
    const fph=(AT*0.8)%1;
    animAt('an_aura_feather',Math.min(3,Math.floor(fph*4)),S.px,S.py-fph*22,rad*(1.1+fph*1.15),0,(1-fph)*0.5);
    if(evo){ const fph2=(AT*0.8+0.5)%1;
      animAt('an_aura_feather',Math.min(3,Math.floor(fph2*4)),S.px,S.py-fph2*22,rad*(1.1+fph2*1.15),0,(1-fph2)*0.42); }
    /* 光の粒子は周回させず、地面から立ち上って消える（主役は上昇） */
    const np=evo?24:16;
    for(let i=0;i<np;i++){ const ph=(AT*0.5+i/np)%1;
      const px2=S.px+Math.sin(i*2.399)*rad*0.88+Math.sin(AT*2.1+i*1.9)*6;
      const py2=S.py+rad*0.4-ph*(rad*1.25);
      ctx.globalAlpha=Math.sin(ph*Math.PI)*0.9;
      ctx.fillStyle=i%3?'#ffe082':'#fff8e1';
      ctx.beginPath(); ctx.arc(px2,py2,(i%4?2.2:3.4)*(1-ph*0.4),0,TAU); ctx.fill();
      ctx.globalAlpha*=0.4; ctx.fillRect(px2-0.8,py2,1.6,10+ph*14); }
    ctx.globalAlpha=1; ctx.restore(); }
  /* タレット */
  for(const t of S.turrets){ if(!inView(t.x,t.y,90)) continue;
    ctx.beginPath(); ctx.ellipse(t.x,t.y+20,24,8,0,0,TAU); ctx.fillStyle='rgba(0,0,0,0.35)'; ctx.fill();
    const rk=(t.recoilT||0)/0.16;
    /* 砲台本体は回さない。照準方向へわずかに傾き、反動は射線の逆向き、銃口が光る */
    const aim=t.ang!==undefined?t.ang:Math.sin(AT*1.6+t.x)*0.7;
    const leanX=Math.cos(aim)*0.07, recX=-Math.cos(aim)*rk*4, recY=-Math.sin(aim)*rk*2.4;
    fxAt('fx_turret',t.x+recX,t.y+recY,62,leanX,Math.min(1,t.t),1+rk*0.06,1-rk*0.09);
    if(rk>0.25){ const mx2=t.x+Math.cos(aim)*26, my2=t.y-12+Math.sin(aim)*18;
      ctx.save(); ctx.globalCompositeOperation='lighter';
      const mg=ctx.createRadialGradient(mx2,my2,0,mx2,my2,20*rk);
      mg.addColorStop(0,`rgba(255,240,180,${0.9*rk})`); mg.addColorStop(1,'rgba(255,160,60,0)');
      ctx.fillStyle=mg; ctx.beginPath(); ctx.arc(mx2,my2,20*rk,0,TAU); ctx.fill(); ctx.restore(); } }
  /* 敵 */
  const sorted=[...S.enemies].sort((a,b)=>a.y-b.y);
  for(const e of sorted){ if(!inView(e.x,e.y,160)) continue;
    /* 種類別の手続きアニメーション（見た目のみ） */
    const age=S.t-(e.bornT??S.t), popK=clamp01(age/0.3);
    let bob=0, tilt=0, esx=1, esy=1, jx=0;
    const w=e.wob, kind=e.elite||e.boss?'elite':e.kind;
    if(kind==='slime'){ const q=Math.sin(w*1.5); esy=1-q*0.17; esx=1+q*0.17; bob=-Math.max(0,q)*5; }
    else if(kind==='bat'){ const q=Math.sin(w*3.1); esy=1+q*0.2; esx=1-q*0.07; bob=q*6-3; tilt=Math.sin(w*1.55)*0.24; }
    else if(kind==='skeleton'){ tilt=Math.sin(w*3.6)*0.065; jx=Math.sin(w*7.2)*1.4; bob=Math.abs(Math.sin(w*1.8))*-3; }
    else if(kind==='imp'){ const q=Math.abs(Math.sin(w*1.9)); bob=-q*8; esy=1+(q-0.5)*0.14; tilt=Math.sin(w*1.9)*0.1; }
    else if(kind==='ogre'){ bob=Math.sin(w*0.62)*3.4; const br=1+Math.sin(w*0.62+1.2)*0.028; esx=br; esy=2-br; tilt=Math.sin(w*0.62)*0.035; }
    else { const rage=e.hp<e.maxHp*0.35, q=Math.sin(AT*(rage?5.2:2.7)+w);
      esx=1+q*0.045; esy=1-q*0.045; bob=q*3.4; tilt=Math.sin(AT*1.9+w)*0.04;
      if(rage) jx=(Math.random()-0.5)*3.2; }
    if(e.beh==='charge' && e.state===1){ esy*=0.82; esx*=1.16; jx+=(Math.random()-0.5)*3; }
    if(e.beh==='charge' && e.state===2){ esx*=1.14; esy*=0.9; tilt+=0.12*(S.px>=e.x?1:-1); }
    const sq=(e.squashT||0)/0.16; if(sq>0){ esx*=1+sq*0.24; esy*=1-sq*0.24; }
    const enterK=e.enterT>0?clamp01(1-e.enterT/0.9):1;
    const popScale=(0.25+0.75*easeOutBack(popK))*(e.enterT>0?1.55-0.55*easeOutCubic(enterK):1);
    const face=S.px>=e.x?1:-1;
    ctx.beginPath(); ctx.ellipse(e.x,e.y+e.r*0.85,e.r*0.9*esx*popScale,e.r*0.35,0,0,TAU);
    ctx.fillStyle='rgba(0,0,0,0.35)'; ctx.fill();
    if(age<0.32){ ctx.beginPath(); ctx.ellipse(e.x,e.y+e.r*0.8,e.r*(0.4+age*2.6),e.r*0.36*(0.4+age*2.6),0,0,TAU);
      ctx.strokeStyle=`rgba(139,233,255,${0.65*(1-age/0.32)})`; ctx.lineWidth=2.6; ctx.stroke(); }
    if(e.enterT>0 && (e.elite||e.boss)){ const ek=1-enterK;
      ctx.beginPath(); ctx.arc(e.x,e.y,e.r+16+ek*120,0,TAU);
      ctx.strokeStyle=e.boss?`rgba(255,46,99,${ek*0.8})`:`rgba(255,215,64,${ek*0.8})`;
      ctx.lineWidth=4; ctx.stroke(); }
    const im=imgs[e.art]||imgs[e.kind];
    ctx.save(); ctx.translate(e.x+jx,e.y+bob); ctx.rotate(tilt);
    ctx.scale(face*esx*popScale,esy*popScale);
    ctx.globalAlpha=clamp01(age/0.16)*(e.enterT>0?0.35+0.65*enterK:1);
    const filters=[];
    if(e.tint) filters.push(`hue-rotate(${e.tint}deg)`);
    if((e.elite||e.boss) && e.hp<e.maxHp*0.35) filters.push('saturate(1.9) hue-rotate(-28deg) brightness(1.12)');
    if(e.flash>0) filters.push('brightness(2.4)');
    if(e.frozenT>0) filters.push('brightness(1.5) saturate(0.4)');
    if(filters.length) ctx.filter=filters.join(' ');
    if(im&&im.complete&&im.naturalWidth) ctx.drawImage(im,-e.size/2,-e.size/2,e.size,e.size);
    ctx.restore(); ctx.globalAlpha=1;
    if(e.shieldHp>0){ const ratio=e.shieldMaxHp?e.shieldHp/e.shieldMaxHp:1;
      drawBarrier(e.x,e.y,e.r+17,{charge:0.35+0.65*ratio,crack:ratio<0.45?1-ratio/0.45:0,
        hitT:e.flash>0?Math.min(0.55,e.flash*2.2):0,hitA:Math.atan2(S.py-e.y,S.px-e.x)}); }
    if(e.elite||e.boss){ /* 脈動する輪ではなく、四方の菱形マーカーが寄って離れる */
      ctx.strokeStyle=e.boss?'rgba(255,46,99,0.55)':'rgba(255,215,64,0.55)'; ctx.lineWidth=2;
      ctx.beginPath(); ctx.arc(e.x,e.y,e.r+9,0,TAU); ctx.stroke();
      const mk=e.r+13+Math.sin(AT*3.2+e.wob)*3;
      ctx.fillStyle=e.boss?'#ff2e63':'#ffd740';
      for(let i=0;i<4;i++){ const a=i*Math.PI/2+Math.PI/4;
        const mx2=e.x+Math.cos(a)*mk, my2=e.y+Math.sin(a)*mk;
        ctx.save(); ctx.translate(mx2,my2); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(7,0); ctx.lineTo(0,-4.5); ctx.lineTo(-7,0); ctx.lineTo(0,4.5);
        ctx.closePath(); ctx.fill(); ctx.restore(); }
      ctx.fillStyle='rgba(0,0,0,0.65)'; ctx.fillRect(e.x-30,e.y-e.r-24,60,7);
      ctx.fillStyle='#ff5252'; ctx.fillRect(e.x-30,e.y-e.r-24,60*Math.max(0,e.hp/e.maxHp),7);
      if(!e.boss){ ctx.font='bold 11px system-ui'; ctx.textAlign='center'; ctx.fillStyle='#ffe082';
        ctx.strokeStyle='rgba(0,0,0,0.8)'; ctx.lineWidth=3;
        ctx.strokeText(e.name||'',e.x,e.y-e.r-30); ctx.fillText(e.name||'',e.x,e.y-e.r-30); } } }
  /* 死亡ゴースト（弾けて消える） */
  for(const g of S.ghosts||[]){ if(!inView(g.x,g.y,160)) continue;
    const k=1-g.t/g.max, im=imgs[g.art];
    if(!im||!im.complete||!im.naturalWidth) continue;
    ctx.save(); ctx.translate(g.x,g.y-k*16); ctx.rotate((g.face>0?1:-1)*k*0.35);
    ctx.scale(g.face*(1+k*0.55),1+k*0.55); ctx.globalAlpha=(1-k)*0.85;
    if(g.tint) ctx.filter=`hue-rotate(${g.tint}deg)`;
    ctx.drawImage(im,-g.size/2,-g.size/2,g.size,g.size); ctx.restore(); }
  ctx.globalAlpha=1;
  /* 霊狼 */
  for(const w of S.wolves){ const gallop=Math.sin(AT*13+w.x*0.05), lk=(w.lungeT||0)/0.22;
    ctx.save(); ctx.translate(w.x+w.face*lk*17,w.y-Math.abs(gallop)*6-lk*4);
    ctx.rotate(w.face*gallop*0.06); ctx.scale(w.face*(1+gallop*0.1+lk*0.16),1-gallop*0.07);
    drawFx(S.evos.evo_wolf?'fx_evo_wolf':'fx_wolf',S.evos.evo_wolf?92:72,0,0.96); ctx.restore(); }
  /* 回転刃オービット */
  const orbitLv=S.weapons.orbit;
  if(orbitLv){ const n=1+orbitLv+(S.evos.evo_orbit?2:0), rad=74*S.stats.area;
    const evoO=!!S.evos.evo_orbit;
    for(let i=0;i<n;i++){ const a=S.orbitA+i/n*TAU, x=S.px+Math.cos(a)*rad, y=S.py+Math.sin(a)*rad;
      /* 刃は自転させず、進行方向（接線）を向く。軌跡は弧の残光で描く */
      ctx.save(); ctx.globalCompositeOperation='lighter';
      ctx.beginPath(); ctx.arc(S.px,S.py,rad,a-0.62,a);
      ctx.strokeStyle=evoO?'rgba(255,150,60,0.5)':'rgba(120,225,255,0.45)';
      ctx.lineWidth=evoO?13:9; ctx.lineCap='round'; ctx.stroke();
      ctx.beginPath(); ctx.arc(S.px,S.py,rad,a-0.34,a);
      ctx.strokeStyle=evoO?'rgba(255,220,150,0.65)':'rgba(220,250,255,0.6)';
      ctx.lineWidth=4; ctx.stroke(); ctx.restore();
      fxAt(evoO?'fx_evo_orbit':'fx_orbit',x,y,evoO?54:52,a+Math.PI/2,0.94);
      if(evoO) risingMotes(x,y+8,12,3,'#ffb74d',i*0.37,34); } }
  /* 回転レーザー */
  const laserLv=S.weapons.laser;
  if(laserLv){ const n=1+Math.floor(laserLv/2), len=300*S.stats.area, im=imgs.fx_laser;
    ctx.save(); ctx.translate(S.px,S.py);
    for(let i=0;i<n;i++){ const a=S.laserA+i/n*TAU;
      ctx.save(); ctx.rotate(a);
      /* 脈動ではなく照射の揺らぎ: 不規則な明滅＋熱で歪む二重像＋芯の白線 */
      const flick=0.78+0.22*Math.abs(Math.sin(AT*31+i*7.3)*Math.sin(AT*13.7+i*2.9));
      const lw=54*flick, wob=Math.sin(AT*24+i*3.1)*2.2;
      ctx.globalCompositeOperation='lighter';
      if(im&&im.complete&&im.naturalWidth){
        ctx.globalAlpha=0.35*flick; ctx.drawImage(im,8,-lw/2+wob,len,lw);
        ctx.globalAlpha=0.9*flick; ctx.drawImage(im,8,-lw/2,len,lw); }
      ctx.globalAlpha=flick; ctx.strokeStyle='rgba(255,255,255,0.9)'; ctx.lineWidth=2.4;
      ctx.beginPath(); ctx.moveTo(10,0); ctx.lineTo(len,0); ctx.stroke();
      /* 着弾点の火花と閃光 */
      const eg=ctx.createRadialGradient(len,0,0,len,0,30);
      eg.addColorStop(0,`rgba(255,255,230,${0.85*flick})`); eg.addColorStop(1,'rgba(255,120,60,0)');
      ctx.fillStyle=eg; ctx.beginPath(); ctx.arc(len,0,30,0,TAU); ctx.fill();
      ctx.strokeStyle='rgba(255,210,130,0.9)'; ctx.lineWidth=1.8;
      for(let j=0;j<5;j++){ const sa=(j*2.399+Math.floor(AT*18+i*5)*1.37)%TAU, sl=9+((j*37+Math.floor(AT*18))%13);
        ctx.beginPath(); ctx.moveTo(len,0);
        ctx.lineTo(len+Math.cos(sa)*sl,Math.sin(sa)*sl); ctx.stroke(); }
      ctx.restore(); }
    ctx.restore(); }
  /* ドローン */
  const droneLv=S.weapons.drone;
  if(droneLv){ const n=1+Math.floor((droneLv-1)/2);
    for(let i=0;i<n;i++){
      /* ぐるぐる回さず、プレイヤーの斜め後方に遅れて追従するホバー位置を保つ */
      const side=i%2?1:-1, row=Math.floor(i/2);
      const hx=S.px-S.face*(48+row*38)-S.pvx*0.16, hy=S.py-46+side*(row?42:0)-S.pvy*0.12;
      const bobY=Math.sin(AT*5.2+i*2.1)*4.5;
      const tgt=nearest(hx,hy,460**2);
      const aimTilt=tgt?Math.max(-0.32,Math.min(0.32,(tgt.x-hx)/420)):0;
      const rk=S.droneFireT/0.18;
      ctx.beginPath(); ctx.ellipse(hx,S.py+26,17,5.5,0,0,TAU);
      ctx.fillStyle='rgba(0,0,0,0.3)'; ctx.fill();
      /* 下向きの推進光 */
      ctx.save(); ctx.globalCompositeOperation='lighter';
      const tg=ctx.createRadialGradient(hx,hy+bobY+16,0,hx,hy+bobY+16,17);
      tg.addColorStop(0,`rgba(120,240,255,${0.5+rk*0.3})`); tg.addColorStop(1,'rgba(120,240,255,0)');
      ctx.fillStyle=tg; ctx.beginPath(); ctx.arc(hx,hy+bobY+16,17,0,TAU); ctx.fill(); ctx.restore();
      fxAt('fx_drone',hx,hy+bobY-rk*3,54,aimTilt+Math.sin(AT*3+i)*0.04,1,1+rk*0.08,1-rk*0.1); } }
  /* ストライク（斬撃・雷・連鎖・隕石） */
  for(const s of S.strikes){
    if(s.kind==='slash'){ const al=Math.max(0,s.t/0.18), prog=1-al, grow=0.68+prog*0.55;
      const fr=Math.min(3,Math.floor(prog*4));
      if(s.full){ for(let i=0;i<4;i++) animAt('an_evoslash',fr,s.x,s.y,s.rad*2.0*grow,s.a+i*Math.PI/2+prog*0.85,Math.min(1,al*1.6)*0.92); }
      else { animAt('an_slash',fr,s.x,s.y,s.rad*2.15*grow,s.a-0.55+prog*1.05,Math.min(1,al*1.7));
        animAt('an_slash',Math.max(0,fr-1),s.x,s.y,s.rad*1.85*grow,s.a-0.9+prog*1.05,al*0.4); } }
    else if(s.kind==='chain'){ const dx=s.x2-s.x, dy=s.y2-s.y, len=Math.hypot(dx,dy), im=imgs.fx_chain;
      ctx.save(); ctx.translate((s.x+s.x2)/2,(s.y+s.y2)/2); ctx.rotate(Math.atan2(dy,dx));
      const flick=0.55+0.45*Math.abs(Math.sin(AT*46+s.x));
      ctx.globalAlpha=Math.max(0,s.t/0.18)*flick;
      const cw=64*(0.75+flick*0.45);
      const cim=imgs.an_chain;
      if(cim&&cim.complete&&cim.naturalWidth){ const fw=cim.naturalWidth/4, fi=cycFrame(AT+s.x*0.01,16);
        ctx.drawImage(cim,fi*fw,0,fw,cim.naturalHeight,-len/2,-cw/2,len,cw); }
      else if(im&&im.complete&&im.naturalWidth) ctx.drawImage(im,-len/2,-cw/2,len,cw);
      ctx.restore(); }
    else if(s.kind==='meteorWarn'){ const k=Math.max(0,1-s.t/0.65);
      ctx.save(); ctx.translate(s.x,s.y);
      ctx.beginPath(); ctx.arc(0,0,s.rad,0,TAU); ctx.strokeStyle='rgba(255,145,0,0.9)'; ctx.lineWidth=3; ctx.stroke();
      ctx.beginPath(); ctx.arc(0,0,s.rad*k,0,TAU); ctx.fillStyle='rgba(255,145,0,0.22)'; ctx.fill();
      ctx.restore();
      for(let tr=2;tr>=0;tr--){ const kk=Math.max(0,k-tr*0.09);
        animAt('an_meteor',Math.min(3,Math.floor(kk*4)),s.x+(1-kk)*-130,s.y+(1-kk)*-170,86+kk*76,-0.55,(0.35+kk*0.65)*(tr?0.28:1)); } }
    else { const prog=1-Math.max(0,s.t/0.22);
      const al=Math.max(0,s.t/0.22)*(0.65+0.35*Math.abs(Math.sin(AT*52+s.x)));
      const fr=Math.min(3,Math.floor(prog*4));
      const wdt=(s.ev?190:150)*(0.9+0.18*Math.sin(AT*44+s.y)), hgt=s.ev?330:270;
      const tim=imgs.an_thunder;
      if(tim&&tim.complete&&tim.naturalWidth){ ctx.save(); ctx.globalAlpha=Math.min(1,al*1.5);
        ctx.globalCompositeOperation='lighter';
        const fw=tim.naturalWidth/4;
        ctx.drawImage(tim,fr*fw,0,fw,tim.naturalHeight,s.x-wdt/2,s.y+14-hgt,wdt,hgt);
        if(s.ev) ctx.drawImage(tim,fr*fw,0,fw,tim.naturalHeight,s.x-wdt*0.32,s.y+14-hgt*0.8,wdt*0.64,hgt*0.8);
        ctx.restore(); }
      animAt('an_boom',Math.min(3,Math.floor(prog*4)),s.x,s.y,s.ev?120:88,0,al*0.55);
      fxAt('fx_impact',s.x,s.y,(s.ev?110:82)*(0.7+prog*0.55),0,al*0.9); } }
  /* 爆発・ノヴァ */
  for(const b of S.booms){ const al=Math.min(1,b.t/0.32*1.7), grow=1.25-b.t/0.32*0.45;
    const bk0=1-b.t/0.32, fr=Math.min(3,Math.floor(bk0*4));
    if(b.kind==='frost'||b.kind==='evo_frost'){
      animAt('an_frost',fr,b.x,b.y,b.rad*2.15*grow,(b.x*0.37+b.y*0.11)%TAU,Math.min(al,0.95));
      if(b.kind==='evo_frost') animAt('an_frost',Math.min(3,fr+1),b.x,b.y,b.rad*1.75*grow,0,al*0.45);
    } else {
      animAt('an_boom',fr,b.x,b.y,b.rad*2.1*grow,(b.x*0.37+b.y*0.11)%TAU,Math.min(al,0.95));
      if(b.kind==='evo_boom') animAt('an_boom',Math.min(3,fr+1),b.x,b.y,b.rad*1.85*grow,0.6,al*0.5);
      if(b.kind==='meteor') fxAt('fx_fireburst',b.x,b.y,b.rad*1.6*grow,0,al*0.4);
    }
    const bk=1-b.t/0.32;
    ctx.save(); ctx.translate(b.x,b.y);
    ctx.beginPath(); ctx.arc(0,0,b.rad*(0.35+bk*0.85),0,TAU);
    ctx.strokeStyle=b.kind&&b.kind.includes('frost')?`rgba(128,216,255,${(1-bk)*0.75})`:`rgba(255,183,77,${(1-bk)*0.75})`;
    ctx.lineWidth=5*(1-bk)+1; ctx.stroke(); ctx.restore(); }
  /* 投射物 */
  for(const p of S.projs){ if(!inView(p.x,p.y,120)) continue;
    ctx.save(); ctx.translate(p.x,p.y-(p.h||0));
    const va=Math.atan2(p.vy||0,p.vx||0);
    const spawnPop=0.55+0.45*easeOutBack(clamp01((p.age||0.1)/0.12));
    /* 固体（ミサイル・ブーメラン・十字架・斧・手裏剣）は脈動させない。
       エネルギー弾だけ、進行方向への伸び縮みとして不規則に明滅させる */
    const flick=1+Math.sin(AT*23+p.x*0.05+p.y*0.03)*Math.sin(AT*9.7+p.y*0.04)*0.09;
    if(p.kind==='bolt'){ ctx.rotate(va);
      if(p.ev){ drawAnim('an_bolt',cycFrame(AT+(p.age||0),12,4,true),78*spawnPop,0,1,1.25*flick,0.95);
        drawFx('fx_evo_bolt',52*spawnPop,0,0.55,1.3*flick,0.88); }
      else if(p.src==='drone') drawFx('fx_nature',44*spawnPop,0,1,1.25*flick,0.9);
      else if(p.src==='turret') drawFx('fx_goldbolt',46*spawnPop,0,1,1.3*flick,0.88);
      else drawAnim('an_bolt',cycFrame(AT+(p.age||0),12,4,true),58*spawnPop,0,1,1.3*flick,0.92); }
    else if(p.kind==='bomb'){
      ctx.beginPath(); ctx.ellipse(0,(p.h||0)+14,16,6,0,0,TAU); ctx.fillStyle='rgba(0,0,0,0.4)'; ctx.fill();
      const bk2=p.t/(p.fly||0.75), bsy=1+Math.sin(bk2*Math.PI)*0.12;
      /* 放物線に沿って傾く。導火線の火花がパチパチ */
      const tilt=((p.tx-p.x)>=0?1:-1)*(bk2-0.5)*0.9;
      drawFx('fx_bomb',50,tilt,1,2-bsy,bsy);
      if(Math.sin(AT*40+p.x)>0.2) fxAt('fx_star',Math.sin(tilt)*-8,-24,15,0,0.9); }
    else if(p.kind==='missile'){ ctx.rotate(va);
      /* 本体は固定。噴射炎だけが不規則に伸び縮みする */
      const jet=0.75+0.45*Math.abs(Math.sin(AT*29+p.x*0.07)*Math.sin(AT*11.3+p.y*0.05));
      ctx.save(); ctx.globalCompositeOperation='lighter';
      const jg=ctx.createRadialGradient(-26*spawnPop,0,0,-26*spawnPop,0,20*jet);
      jg.addColorStop(0,'rgba(255,220,150,0.85)'); jg.addColorStop(1,'rgba(255,110,40,0)');
      ctx.fillStyle=jg; ctx.beginPath(); ctx.ellipse(-26*spawnPop,0,20*jet,7.5*jet,0,0,TAU); ctx.fill();
      ctx.restore();
      drawFx(p.ev?'fx_evo_missile':'fx_missile',(p.ev?72:56)*spawnPop,0,1,1.16,0.94); }
    else if(p.kind==='boomer') drawFx(p.ev?'fx_evo_boomer':'fx_boomer',(p.ev?62:54)*spawnPop,p.rot||0);
    else if(p.kind==='cross') drawFx('fx_cross',52*spawnPop,p.rot||0);
    else if(p.kind==='axe') drawFx('fx_axe',60*spawnPop,p.rot||0);
    else if(p.kind==='shuriken') drawFx('fx_shuriken',46*spawnPop,(p.rot||0)*1.6);
    else if(p.kind==='wave'){ ctx.rotate(va); drawAnim('an_slash',cycFrame(AT+(p.age||0),10,4,true),88*spawnPop,0,1,1.22*flick,0.94); }
    else if(p.kind==='spear'){ ctx.rotate(va); drawFx('fx_spear',68*spawnPop,0,1,1.3,0.88); }
    else { ctx.rotate(va); drawFx('fx_bolt',46*spawnPop,0,1,1.25*flick,0.9); }
    ctx.restore(); }
  /* 敵弾 */
  for(const p of S.eprojs){ if(!inView(p.x,p.y,80)) continue;
    /* 敵弾も均一な脈動ではなく、進行方向へ尾を引く明滅にする */
    const ef=1+Math.sin(AT*21+p.x*0.06)*Math.sin(AT*8.9+p.y*0.05)*0.16;
    fxAt('fx_eproj',p.x,p.y,42,Math.atan2(p.vy,p.vx),1,1.25*ef,0.88); }
  /* player */
  const popAge=AT-S.levelPopAt, popK=popAge<0.55?clamp01(popAge/0.55):1;
  const jumpY=popK<1?-Math.sin(popK*Math.PI)*30:0;
  const speedRatio=Math.min(1,Math.hypot(S.pvx,S.pvy)/215);
  ctx.beginPath(); ctx.ellipse(S.px,S.py+26,22*(1+jumpY/90),8,0,0,TAU);
  ctx.fillStyle=`rgba(0,0,0,${0.4+jumpY/160})`; ctx.fill();
  for(const a of S.after||[]){ if(!imgs.hero.complete||!imgs.hero.naturalWidth) break;
    ctx.save(); ctx.translate(a.x,a.y); ctx.scale(a.face,1);
    ctx.globalAlpha=(a.t/a.max)*0.2; ctx.globalCompositeOperation='lighter';
    ctx.drawImage(imgs.hero,-34,-40,68,68); ctx.restore(); }
  ctx.globalAlpha=1; ctx.globalCompositeOperation='source-over';
  if(popK<1){ risingMotes(S.px,S.py+20,30,9,'#ffe082',0.3,86); }
  if(S.stats.shieldMax>0){
    /* バリア: 展開→薄いドームで待機→被弾で衝撃波紋→割れて充填し直す */
    const ready=S.stats.shieldCd<=0;
    const cdMax=16-(S.statLv.shield||0)*2;
    const charge=ready?1:clamp01(1-S.stats.shieldCd/cdMax);
    const deploy=S.shieldDeployT>0?1-S.shieldDeployT/0.45:1;
    if(ready || S.shieldPopT>0 || charge>0.55){
      /* 被弾直後は充填がリセットされても、割れていくドームとして強く見せる */
      const breaking=S.shieldHitT>0;
      drawBarrier(S.px,S.py+jumpY-4,56,{deploy,charge:breaking?1:charge,
        hitT:S.shieldHitT,hitA:S.shieldHitA,
        crack:breaking?(0.55-S.shieldHitT)/0.55*0.85:(ready?0:0.55*(1-charge))}); } }
  if(S.reviveT>0){ /* 復活: 羽根が舞い上がり光の柱が立つ（回さない） */
    const rk2=1-S.reviveT/1.1;
    animAt('an_aura_pillar',cycFrame(AT,7,4,true),S.px,S.py-56,190,0,0.6*(1-rk2*0.5),0.7,1);
    animAt('an_aura_feather',Math.min(3,Math.floor(rk2*4)),S.px,S.py-rk2*46,150+rk2*90,0,(1-rk2)*0.85);
    risingMotes(S.px,S.py+24,34,12,'#fff3c4',0.7,120); }
  if(S.thornT>0){ /* 棘の反撃: 接触方向へ棘が突き出る */
    const tk=S.thornT/0.3;
    ctx.save(); ctx.translate(S.px,S.py); ctx.rotate(S.thornA);
    ctx.strokeStyle=`rgba(105,240,174,${tk})`; ctx.lineWidth=3; ctx.lineCap='round';
    for(let i=-2;i<=2;i++){ const a2=i*0.34, len2=(30-Math.abs(i)*6)*(1.15-tk*0.5);
      ctx.beginPath(); ctx.moveTo(Math.cos(a2)*16,Math.sin(a2)*16);
      ctx.lineTo(Math.cos(a2)*len2,Math.sin(a2)*len2); ctx.stroke(); }
    ctx.restore(); }
  const atkK=S.atkT/0.14, hurtK=S.hurtVisT/0.34;
  const walkBob=S.moving?Math.abs(Math.sin(S.walkT))*-5.5:Math.sin(AT*2.4)*1.7;
  const breathe=S.moving?0:Math.sin(AT*2.4)*0.022;
  let psx=1-speedRatio*0.05+breathe+atkK*0.07+hurtK*0.16;
  let psy=1+speedRatio*0.07-breathe+atkK*0.05-hurtK*0.18;
  if(popK<1){ const pp=Math.sin(popK*Math.PI); psx*=1-pp*0.08; psy*=1+pp*0.12; }
  ctx.save();
  ctx.translate(S.px-S.face*atkK*3.4,S.py+walkBob+jumpY);
  ctx.rotate(S.lean+(S.moving?Math.sin(S.walkT)*0.045:Math.sin(AT*2.4)*0.012)-hurtK*0.14*S.face);
  ctx.scale(S.face*psx,psy);
  if(S.hurtCd>0.12){ ctx.globalAlpha=Math.sin(AT*46)>0?1:0.42; ctx.filter='brightness(2.1) saturate(0.55)'; }
  if(imgs.hero.complete&&imgs.hero.naturalWidth) ctx.drawImage(imgs.hero,-34,-40,68,68);
  ctx.restore(); ctx.globalAlpha=1;
  /* 粒子（発光ドット） */
  ctx.save(); ctx.globalCompositeOperation='lighter';
  for(const p of S.parts){ if(!inView(p.x,p.y,40)) continue;
    const pk=Math.max(0,p.t/(p.max||0.5));
    ctx.globalAlpha=pk*0.85; ctx.fillStyle=p.c;
    ctx.beginPath(); ctx.arc(p.x,p.y,(p.r||3.4)*(0.45+pk*0.75),0,TAU); ctx.fill(); }
  ctx.restore();
  ctx.globalAlpha=1; ctx.textAlign='center';
  for(const t of S.texts){ ctx.globalAlpha=Math.min(1,t.t/0.3);
    const pop=easeOutBack(clamp01((t.age||0)/0.13));
    ctx.save(); ctx.translate(t.x,t.y); ctx.scale(pop,pop);
    if(t.big) ctx.rotate(Math.sin((t.age||0)*22)*0.05);
    ctx.font=`900 ${t.big?22:14}px system-ui`; ctx.fillStyle=t.c||'#fff';
    ctx.strokeStyle='rgba(0,0,0,0.75)'; ctx.lineWidth=3.5;
    ctx.strokeText(t.v,0,0); ctx.fillText(t.v,0,0); ctx.restore(); }
  ctx.globalAlpha=1; ctx.restore();
  /* エリート方向矢印 */
  for(const e of S.enemies){ if(!e.elite&&!e.boss) continue;
    const sx=e.x-camX, sy=e.y-camY;
    if(sx>-40&&sx<W+40&&sy>-40&&sy<H+40) continue;
    const cx=Math.max(34,Math.min(W-34,sx)), cy=Math.max(120,Math.min(H-34,sy));
    const a=Math.atan2(sy-H/2,sx-W/2);
    ctx.save(); ctx.translate(cx+Math.cos(a)*Math.sin(AT*6)*4,cy+Math.sin(a)*Math.sin(AT*6)*4);
    ctx.rotate(a); const asc=1+Math.sin(AT*6)*0.16; ctx.scale(asc,asc);
    ctx.fillStyle=e.boss?'#ff2e63':'#ffd740'; ctx.shadowColor=ctx.fillStyle; ctx.shadowBlur=10;
    ctx.beginPath(); ctx.moveTo(16,0); ctx.lineTo(-8,-10); ctx.lineTo(-8,10); ctx.closePath(); ctx.fill();
    ctx.restore(); }
  if(!draw._vg || draw._vgW!==W || draw._vgH!==H){
    const vg=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*0.42,W/2,H/2,Math.max(W,H)*0.75);
    vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(5,0,20,0.55)');
    draw._vg=vg; draw._vgW=W; draw._vgH=H; }
  ctx.fillStyle=draw._vg; ctx.fillRect(0,0,W,H);
  if(S.hurtVisT>0){ ctx.fillStyle=`rgba(255,0,60,${0.16*(S.hurtVisT/0.34)})`; ctx.fillRect(0,0,W,H); }
  if(S.hp<S.maxHp*0.3 && S.mode==='play'){ ctx.fillStyle=`rgba(255,0,40,${0.05+0.04*Math.sin(S.t*6)})`; ctx.fillRect(0,0,W,H); }
}
function loop(now){ raf=requestAnimationFrame(loop); if(!S) return;
  const dt=Math.min(0.05,(now-lastT)/1000); lastT=now;
  if(S.mode==='play'){ AT+=dt; update(dt); if(S) draw(); }
  else if(needsDraw){ needsDraw=false; draw(); } /* ポーズ/選択/結果中は描画を止めて電池を節約 */ }
document.addEventListener('visibilitychange',()=>{ if(document.hidden){
  if(S && S.mode==='play') pauseGame();
  for(const k of Object.keys(keys)) keys[k]=false; joy=null; $('stick').classList.add('hidden');
  recordRun(); saveMeta(); } });
addEventListener('blur',()=>{ for(const k of Object.keys(keys)) keys[k]=false; });
addEventListener('pagehide',()=>{ recordRun(); saveMeta(); });
function dexHtml(tab){
  if(tab==='ach'){ const got=ACHS.filter(a=>meta.ach[a.id]).length;
    return `<div class="dexHead">実績 ${got}/${ACHS.length}（累計撃破${meta.life.kills}・ボス${meta.life.bossKills}・クリア${meta.life.clears}回）</div>`+
      ACHS.map(a=>`<div class="dexRow${meta.ach[a.id]?' got':''}"><span class="dic">${a.icon}</span><div><b>${a.name}</b> <span class="lv">💎${a.soul}</span><div class="ds">${a.desc}${meta.ach[a.id]?'':'（未達成）'}</div></div></div>`).join(''); }
  if(tab==='enemy'){ return `<div class="dexHead">エリート/ボス ${ELITES.length}種</div>`+
      ELITES.map(e=>`<div class="dexRow"><span class="dic">${iconHtml(e.art,'👹')}</span><div><b>${e.name}</b>${e.boss?' <span class="lv">BOSS</span>':''}<div class="ds">行動：${e.beh}／${Math.floor(e.from/60)}分〜出現</div></div></div>`).join(''); }
  if(tab==='passive'){ return `<div class="dexHead">パッシブ ${Object.keys(STATS).length}種</div>`+
      Object.entries(STATS).map(([id,st])=>`<div class="dexRow"><span class="dic">${iconHtml(PASSIVE_ICON[id],st.icon)}</span><div><b>${st.name}</b><div class="ds">${st.desc}</div></div></div>`).join(''); }
  return `<div class="dexHead">武器 ${Object.keys(WEAPONS).length}種・進化 ${Object.keys(EVOS).length}種</div>`+
    Object.entries(WEAPONS).map(([id,w])=>{ const locked=!weaponUnlocked(id);
      const f=evoForWeapon(id);
      return `<div class="dexRow${locked?' locked':''}"><span class="dic">${iconHtml(WICON[id],w.icon)}</span><div><b>${w.name}</b>${locked?` <span class="lv">🔒💎${LOCKED_WEAPONS[id]}</span>`:''}<div class="ds">${w.desc}・${weaponInfo(id,0)}</div>${f?`<div class="recipe">進化「${f[1].name.replace('進化：','')}」＝Lv5＋${STATS[f[1].need].name}Lv3</div>`:''}</div></div>`; }).join('');
}
let dexTab='weapon';
function openDex(tab){ dexTab=tab||dexTab;
  $('dexBody').innerHTML=dexHtml(dexTab);
  document.querySelectorAll('[data-dex]').forEach(b=>b.classList.toggle('sel',b.dataset.dex===dexTab));
  $('dexScreen').classList.remove('hidden'); }
if($('dexBtn')) $('dexBtn').onclick=()=>openDex('weapon');
if($('achBtn')) $('achBtn').onclick=()=>openDex('ach');
if($('pauseDexBtn')) $('pauseDexBtn').onclick=()=>openDex('weapon');
if($('dexCloseBtn')) $('dexCloseBtn').onclick=()=>$('dexScreen').classList.add('hidden');
document.querySelectorAll('[data-dex]').forEach(b=>b.onclick=()=>openDex(b.dataset.dex));
drawBackdrop();
if('serviceWorker' in navigator){ try{ navigator.serviceWorker.register('../../../sw.js',{scope:'../../../'}).catch(()=>{}); }catch(_){} }
globalThis.__neonSurvivor={ get state(){return S;}, start:startGame,
  counts:{weapons:Object.keys(WEAPONS).length, stats:Object.keys(STATS).length,
    evos:Object.keys(EVOS).length, elites:ELITES.length,
    stages:Object.keys(STAGES).length, chars:Object.keys(CHARS).length},
  spawnEliteById(id,boss=false){ const d=ELITES.find(e=>e.id===id); return d?spawnElite(d,boss):null; },
  openChest, gainXp,
  debug:{ update, endRun, skillPool, drawPicks, applyPick, spawnFinalBoss, renderSelect, renderMeta,
    hurtPlayer, spawnEnemy, spawnPattern, recordRun, openLevelUp, checkAchievements, dexHtml,
    get meta(){return meta;}, get runGen(){return runGen;}, defs:{WEAPONS,STATS,EVOS,STAGES,CHARS,CHAPTERS,LOCKED_WEAPONS,DIFFS,ACHS,ELITES} } };
})();
