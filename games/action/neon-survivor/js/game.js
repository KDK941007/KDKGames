(() => {
'use strict';
const A = globalThis.NEON_SURVIVOR_ASSETS || {};
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);
/* 素材は2分割: assets.js=コア（キャラ/敵/地面/キーアート、起動時必須）、
   assets-fx.js=fx/an（攻撃・演出、遅延読み込み）。fx未着でも描画は素通りし、
   アイコンは絵文字にフォールバックする。到着後に再描画して差し替える。 */
const CORE_ARTKEYS = ['hero','slime','imp','skeleton','bat','ogre','ground',
  'elite_tanker','elite_wolf','elite_necro','elite_slimeking','elite_boar','elite_eye','elite_golem','elite_vampire'];
const imgs = {};
let fxAssetsLoaded = false, fxLoading = false, fxRetries = 0;
function registerArt(keys){ for (const k of keys) { if (imgs[k] || !A[k]) continue;
  const im = new Image(); im.src = A[k]; imgs[k] = im; } }
registerArt([...CORE_ARTKEYS, ...Object.keys(A).filter(k => k.startsWith('fx_')||k.startsWith('an_'))]);
function loadFxAssets(){
  if (fxAssetsLoaded) return;
  if (globalThis.NEON_SURVIVOR_ASSETS_FX) { onFxAssets(); return; }
  if (fxLoading) return;
  fxLoading = true;
  try { const sc = document.createElement('script');
    sc.src = './js/assets-fx.js'; sc.async = true;
    sc.onload = onFxAssets;
    /* 読み込み失敗（オフライン・キャッシュ不整合等）で攻撃イラストが
       セッション中ずっと欠けたままにならないよう、間隔を空けて再試行する。
       出撃時（startGame）にも loadFxAssets を呼び直す。 */
    sc.onerror = () => { fxLoading = false; sc.remove?.();
      if (fxRetries++ < 5) setTimeout(loadFxAssets, 4000); };
    (document.head || document.body).appendChild(sc);
  } catch (_) { fxLoading = false; } }
function onFxAssets(){
  const fx = globalThis.NEON_SURVIVOR_ASSETS_FX || {};
  if (!Object.keys(fx).length) { /* 空・別内容が返った場合も失敗として再試行 */
    fxLoading = false;
    if (fxRetries++ < 5) setTimeout(loadFxAssets, 4000);
    return; }
  Object.assign(A, fx); registerArt(Object.keys(fx));
  fxAssetsLoaded = true; fxLoading = false;
  try { renderMeta(); renderSelect(); drawBackdrop();
    if (S) { updateWeaponIcons(); needsDraw = true; } } catch (_) {} }
$('startScreen').style.backgroundImage = `url(${A.keyart || ''})`;
/* 攻撃イラスト（生成スプライト）対応表 */
const WICON = {blade:'fx_slash',bolt:'fx_bolt',orbit:'fx_orbit',thunder:'fx_thunder',bomb:'fx_bomb',missile:'fx_missile',
  aura:'fx_aura',boomer:'fx_boomer',chain:'fx_chain',poison:'fx_poison',meteor:'fx_meteor',laser:'fx_laser',drone:'fx_drone',
  wave:'fx_wave',frost:'fx_frost',flame:'fx_flame',axe:'fx_axe',shuriken:'fx_shuriken',spear:'fx_spear',cross:'fx_cross',
  blackhole:'fx_blackhole',turret:'fx_turret',wolf:'fx_wolf',mine:'fx_mine',tornado:'fx_tornado'};
const EICON = {evo_blade:'fx_evo_slash',evo_bolt:'fx_evo_bolt',evo_orbit:'fx_evo_orbit',evo_thunder:'fx_evo_thunder',
  evo_bomb:'fx_evo_boom',evo_missile:'fx_evo_missile',evo_aura:'fx_evo_aura',evo_boomer:'fx_evo_boomer',
  evo_frost:'fx_evo_frost',evo_flame:'fx_evo_flame',evo_blackhole:'fx_evo_blackhole',evo_wolf:'fx_evo_wolf',
  /* 追加13進化も専用イラスト（通常版と同一絵にしない） */
  evo_chain:'fx_evo_chain',evo_poison:'fx_evo_poison',evo_meteor:'fx_evo_meteor',evo_laser:'fx_evo_laser',
  evo_drone:'fx_evo_drone',evo_wave:'fx_evo_wave',evo_axe:'fx_evo_axe',evo_shuriken:'fx_evo_shuriken',
  evo_spear:'fx_evo_spear',evo_cross:'fx_evo_cross',evo_turret:'fx_evo_turret',evo_mine:'fx_evo_mine',
  evo_tornado:'fx_evo_tornado'};
/* 契約・ルーン・ペットの専用イラスト（絵文字表示にしない） */
const CICON = {swift:'fx_ic_contract_swift',noheal:'fx_ic_contract_noheal',slot:'fx_ic_contract_slot',
  elite2:'fx_ic_contract_elite2',frail:'fx_ic_contract_frail'};
const RICON = {reroll:'fx_ic_rune_reroll',gem:'fx_ic_rune_gem',swift:'fx_ic_rune_swift',crit:'fx_ic_rune_crit',
  heal:'fx_ic_rune_heal',chest:'fx_ic_rune_chest',soul:'fx_ic_rune_soul',shield:'fx_ic_rune_shield'};
const PETICON = {pup:'fx_ic_pet_pup',drone:'fx_ic_pet_drone'};
function iconHtml(key, emoji){ return A[key] ? `<img class="skIcon" src="${A[key]}" alt="">` : emoji; }
/* 現在の変換原点にスプライトを描く（size=表示幅px、rot=回転rad） */
function drawFx(name, size, rot=0, alpha=1, sx=1, sy=1){ const im = imgs[name];
  if(!im || !im.complete || !im.naturalWidth) return false;
  alpha*=fxAlphaFactor();
  if(!rot && alpha>=1 && sx===1 && sy===1){ /* 高速路: save/restoreなし */
    ctx.drawImage(im, -size/2, -size/2, size, size); return true; }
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
  alpha*=fxAlphaFactor();
  if(!rot && alpha>=1 && sx===1 && sy===1){
    ctx.drawImage(im, fi*fw, 0, fw, fh, -size/2, -size/2, size, size); return true; }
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
  const prevComp=ctx.globalCompositeOperation;
  ctx.globalCompositeOperation='lighter';
  for(let i=0;i<n;i++){ const ph=((AT*0.55+i/n+seed)%1+1)%1;
    const mx=x+Math.sin(i*2.399+seed*7)*rad*0.85+Math.sin(AT*2.2+i*1.7)*5;
    const my=y+rad*0.35-ph*up;
    ctx.globalAlpha=Math.sin(ph*Math.PI)*0.75; ctx.fillStyle=color;
    ctx.beginPath(); ctx.arc(mx,my,1.6+(i%3),0,TAU); ctx.fill(); }
  ctx.globalCompositeOperation=prevComp; ctx.globalAlpha=1;
}
let W = 0, H = 0, DPR = 1;
let needsDraw = true, qualityLow = false, metaReady = false;
let settingsReady = false, autoQLevel = 0, fpsEma = 60, fpsCheckT = 0;
let lateFxDim = 1; /* 後半章で自軍エフェクトを少し落として敵弾・予告を見せる */
function resize(){ DPR = Math.min(effDprCap(), devicePixelRatio || 1);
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

/* ============ スキル定義（武器25 + パッシブ24 + 進化25 = 74種） ============ */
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
/* パッシブは効果を表す専用イラスト。武器素材の流用はスキルと絵が合わないため禁止 */
const PASSIVE_ICON = {power:'fx_ic_power', speed:'fx_ic_speed', magnet:'fx_pick_magnet', haste:'fx_pick_haste',
  area:'fx_ic_area', vital:'fx_pick_heal', regen:'fx_ic_regen', armor:'fx_ic_armor', crit:'fx_ic_crit',
  critdmg:'fx_ic_critdmg', lifesteal:'fx_ic_lifesteal', dodge:'fx_ic_dodge', xpgain:'fx_gem2', luck:'fx_ic_luck',
  duration:'fx_ic_duration', multi:'fx_ic_multi', knock:'fx_ic_knock', thorns:'fx_ic_thorns', shield:'fx_ic_barrier',
  healup:'fx_healburst', greed:'fx_gem3', proj:'fx_ic_proj', growth:'fx_ic_growth', revive:'fx_ic_revive'};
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
  evo_chain:  {icon:'🌩️', name:'進化：雷神の鎖', desc:'連鎖が跳躍+4・減衰なし', base:'chain', need:'haste'},
  evo_poison: {icon:'🧪', name:'進化：瘴気の王国', desc:'毒沼が巨大化し猛毒化', base:'poison', need:'duration'},
  evo_meteor: {icon:'🌠', name:'進化：隕星雨', desc:'隕石が増えて巨大化', base:'meteor', need:'area'},
  evo_laser:  {icon:'🌈', name:'進化：極光レーザー', desc:'光線が増えて高速回転', base:'laser', need:'proj'},
  evo_drone:  {icon:'🐝', name:'進化：蜂群ドローン', desc:'ドローンが増えて連射', base:'drone', need:'multi'},
  evo_wave:   {icon:'🌀', name:'進化：断空波', desc:'斬撃波が3方向に巨大化', base:'wave', need:'power'},
  evo_axe:    {icon:'🪓', name:'進化：処刑の大斧', desc:'大斧が増えて巨大化', base:'axe', need:'crit'},
  evo_shuriken:{icon:'✴️', name:'進化：千手裏剣', desc:'手裏剣が倍増し貫通', base:'shuriken', need:'speed'},
  evo_spear:  {icon:'☄️', name:'進化：流星槍', desc:'槍が増えて高速貫通', base:'spear', need:'proj'},
  evo_cross:  {icon:'⛪', name:'進化：聖十字の審判', desc:'十字架が増えて回復も与える', base:'cross', need:'regen'},
  evo_turret: {icon:'🏰', name:'進化：要塞タレット', desc:'設置上限5・高速射撃', base:'turret', need:'haste'},
  evo_mine:   {icon:'💥', name:'進化：連鎖地雷', desc:'爆発が連鎖する地雷', base:'mine', need:'magnet'},
  evo_tornado:{icon:'🌪️', name:'進化：大竜巻', desc:'竜巻が増えて巨大化・吸引', base:'tornado', need:'area'},
};
/* 属性タグ: 同属性（武器＋タグ付きパッシブ）3種で与ダメ+10%、5種で+25% */
const ELEMENTS = {fire:{name:'炎',icon:'🔥',c:'#ff9100'},ice:{name:'氷',icon:'❄️',c:'#80d8ff'},
  thunder:{name:'雷',icon:'⚡',c:'#ffee58'},holy:{name:'聖',icon:'✨',c:'#ffe082'},
  dark:{name:'闇',icon:'🌑',c:'#b388ff'},phys:{name:'物理',icon:'🗡️',c:'#cfd8dc'}};
const WEAPON_ELEMENT = {blade:'phys',bolt:'thunder',orbit:'holy',thunder:'thunder',bomb:'fire',
  missile:'phys',aura:'holy',boomer:'ice',chain:'thunder',poison:'dark',meteor:'fire',laser:'fire',
  drone:'thunder',wave:'ice',frost:'ice',flame:'fire',axe:'phys',shuriken:'phys',spear:'ice',
  cross:'holy',blackhole:'dark',turret:'phys',wolf:'holy',mine:'fire',tornado:'dark'};
const PASSIVE_ELEMENT = {power:'fire',area:'fire',critdmg:'fire',duration:'ice',dodge:'ice',
  haste:'thunder',proj:'thunder',multi:'thunder',regen:'holy',healup:'holy',shield:'holy',
  revive:'holy',growth:'holy',lifesteal:'dark',greed:'dark',luck:'dark',xpgain:'dark',magnet:'dark',
  armor:'phys',vital:'phys',thorns:'phys',speed:'phys',crit:'phys',knock:'phys'};
function elementCounts(weapons, statLv){
  const c={}; for(const k of Object.keys(ELEMENTS)) c[k]=0;
  for(const id of Object.keys(weapons||{})) if(WEAPON_ELEMENT[id]) c[WEAPON_ELEMENT[id]]++;
  for(const id of Object.keys(statLv||{})) if(PASSIVE_ELEMENT[id]) c[PASSIVE_ELEMENT[id]]++;
  return c; }
const synergyMulFor = n => n>=5?1.25:n>=3?1.10:1;
function elemTagHtml(elem, counts, adding){
  if(!elem) return '';
  const e=ELEMENTS[elem], cur=counts[elem]||0, after=cur+(adding?1:0);
  const note = after>=5 ? 'シナジー大 与ダメ+25%'
    : after>=3 ? `シナジー小 与ダメ+10%（あと${5-after}で大）`
    : `あと${3-after}でシナジー小`;
  return `<span class="elemTag" style="border-color:${e.c};color:${e.c}">${e.icon}${e.name} ${after}/5</span> ${note}`; }

/* ============ 敵・エリート/ボス30種 ============ */
const ETYPES = {
  slime:   {hp:14, spd:52, dmg:8,  r:20, xp:1, size:46, name:'スライム', desc:'跳ねて近づく基本の敵'},
  imp:     {hp:22, spd:74, dmg:10, r:18, xp:2, size:44, name:'インプ', desc:'すばやい小悪魔'},
  bat:     {hp:16, spd:112,dmg:9,  r:16, xp:2, size:46, name:'コウモリ', desc:'高速で飛び回る'},
  skeleton:{hp:55, spd:58, dmg:14, r:20, xp:3, size:50, name:'スケルトン', desc:'硬い骸骨兵'},
  ogre:    {hp:190,spd:40, dmg:22, r:30, xp:10, size:72, name:'オーガ', desc:'鈍重だが強力な巨漢'},
  /* 追加4種: 既存素材の色替え＋エリート行動の格下げ流用 */
  archer:  {hp:26, spd:66, dmg:11, r:17, xp:3, size:46, art:'imp', tint:140, beh:'shooter',
            name:'呪術インプ', desc:'距離を取って弾を撃つ遠距離型'},
  aegis:   {hp:80, spd:50, dmg:15, r:21, xp:4, size:52, art:'skeleton', tint:200, beh:'aegis',
            name:'盾骸骨', desc:'前面からの攻撃を8割軽減。背後・範囲が有効'},
  splitter:{hp:30, spd:60, dmg:9,  r:19, xp:2, size:48, art:'slime', tint:90, beh:'split',
            name:'分裂スライム', desc:'倒すと小型2体に分裂する'},
  medic:   {hp:34, spd:78, dmg:8,  r:17, xp:4, size:46, art:'bat', tint:60, beh:'healer',
            name:'癒しコウモリ', desc:'周囲の敵を回復する。優先して倒そう'},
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
/* mix の並び: slime/imp/bat/skeleton/ogre/archer/aegis/splitter/medic */
const CHAPTERS = [
  {name:'第1章 静かな廃墟', rate:1.5, mix:[55,45,0,0,0,0,0,0,0]},
  {name:'第2章 蠢く影',     rate:2.0, mix:[42,30,15,0,0,0,0,13,0]},
  {name:'第3章 包囲の兆し', rate:3.0, mix:[34,24,18,10,0,8,0,6,0], pattern:'ring'},
  {name:'第4章 骸骨の行進', rate:2.6, mix:[28,20,16,18,0,8,10,0,0]},
  {name:'第5章 敵の壁',     rate:3.8, mix:[24,18,16,16,5,7,8,0,6], pattern:'wall'},
  {name:'第6章 小休止',     rate:3.2, mix:[20,16,16,20,10,6,6,0,6]},
  {name:'第7章 突進隊列',   rate:4.6, mix:[16,16,16,24,10,6,6,0,6], pattern:'line'},
  {name:'第8章 深まる闇',   rate:4.3, mix:[12,16,16,28,10,6,6,0,6]},
  {name:'第9章 大群の奔流', rate:5.9, mix:[8,12,16,32,15,6,5,0,6], pattern:'rush'},
  {name:'最終章 終焉の魔王', rate:5.6, mix:[8,12,16,32,15,6,5,0,6]},
];
const MID_BOSS_TIMES = [180,300,420,480];
const chapterAt = t => CHAPTERS[Math.max(0,Math.min(CHAPTERS.length-1, Math.floor(t/60)||0))];
/* 短縮モードは実時間の2倍速で章・ボス・敵スケーリングが進む（最終ボス4:30） */
const effSec = () => S.t*S.timeMul;
const finalBossTime = () => FINAL_BOSS_TIME/S.timeMul;
const midBossTimes = () => MID_BOSS_TIMES.map(t=>t/S.timeMul);
function refreshSynergy(){ S.synCounts=elementCounts(S.weapons,S.statLv); }
/* モード: 通常10分 / 短縮5分（章圧縮・最終ボス4:30）/ ボスラッシュ */
const MODES = {
  normal:{name:'通常', desc:'10分・最終ボス9:00', icon:'⚔️'},
  short:{name:'短縮', desc:'5分・最終ボス4:30', icon:'⏱️'},
  rush:{name:'ボスラッシュ', desc:'エリート/ボス12連戦', icon:'👹'},
};
const RUSH_GOAL = 12;
/* ラン修飾子「契約」: 自分で縛って報酬倍率アップ（合計上限2倍） */
const CONTRACTS = {
  swift:  {icon:'💨', name:'疾風の契約', desc:'敵速度+20%', reward:0.15},
  noheal: {icon:'🚫', name:'断食の契約', desc:'回復なし', reward:0.20},
  slot:   {icon:'🎒', name:'軽装の契約', desc:'武器枠-1', reward:0.20},
  elite2: {icon:'👹', name:'群雄の契約', desc:'エリート2倍', reward:0.25},
  frail:  {icon:'💔', name:'脆弱の契約', desc:'被ダメ2倍', reward:0.40},
};
const contractMulOf = cs => Math.min(2, 1 + Object.keys(cs||{})
  .reduce((a,k)=>a+(CONTRACTS[k]?.reward||0),0));
/* デイリー/ウィークリー: 日付シードでステージ/キャラ/モード/契約を固定。再挑戦可、報酬は初回クリアのみ */
function mulberry32(seed){ let a=seed>>>0; return ()=>{ a|=0; a=a+0x6D2B79F5|0;
  let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t;
  return ((t^t>>>14)>>>0)/4294967296; }; }
function challengeDef(kind){
  const now=new Date(), y=now.getFullYear(), m=now.getMonth()+1, d=now.getDate();
  let key, seed;
  if(kind==='daily'){ key=`${y}${String(m).padStart(2,'0')}${String(d).padStart(2,'0')}`;
    seed=y*10000+m*100+d; }
  else { const t=new Date(Date.UTC(y,now.getMonth(),d));
    const day=(t.getUTCDay()+6)%7; t.setUTCDate(t.getUTCDate()-day+3);
    const week=1+Math.round((t-new Date(Date.UTC(t.getUTCFullYear(),0,4)))/604800000);
    key=`${t.getUTCFullYear()}-W${String(week).padStart(2,'0')}`;
    seed=t.getUTCFullYear()*100+week; }
  const rng=mulberry32(seed*7919+(kind==='weekly'?104729:0));
  const stages=Object.keys(STAGES).filter(id=>stageUnlocked(id));
  const chars=Object.keys(CHARS).filter(id=>charUnlocked(id));
  const stageId=stages[Math.floor(rng()*stages.length)];
  const charId=chars[Math.floor(rng()*chars.length)];
  const mode=kind==='weekly'?'normal':(rng()<0.5?'normal':'short');
  const ckeys=Object.keys(CONTRACTS);
  for(let i=ckeys.length-1;i>0;i--){ const j=Math.floor(rng()*(i+1)); [ckeys[i],ckeys[j]]=[ckeys[j],ckeys[i]]; }
  const nC=kind==='weekly'?2+Math.floor(rng()*2):1+Math.floor(rng()*2);
  const contracts={}; for(const k of ckeys.slice(0,nC)) contracts[k]=1;
  return {kind, key, stageId, charId, mode, contracts,
    reward:kind==='weekly'?500:150,
    done:meta.challengeDone[kind]===key};
}
function challengeText(def){
  const cs=Object.keys(def.contracts).map(k=>CONTRACTS[k].name).join('＋')||'契約なし';
  return `${STAGES[def.stageId].name}／${CHARS[def.charId].name}／${MODES[def.mode].name}／${cs}`; }


/* ============ アップグレード第2段階: 設定・ルーン・ペット・コード・記録 ============ */
const SETTINGS_DEFAULT = {joySens:1, joyDead:0.12, stickMode:'float', leftHand:false,
  vibe:true, quality:'high', dprCap:2, particle:1, fxAlpha:1,
  dmgNum:true, dmgSize:1, dmgMerge:false, shake:1, hitstop:1,
  bgmVol:0.8, seVol:0.8, playerMark:true, fontScale:1, reducedMotion:'auto'};
function sanitizeSettings(raw){
  const s=Object.assign({}, SETTINGS_DEFAULT,
    (raw&&typeof raw==='object'&&!Array.isArray(raw))?raw:{});
  const cl=(v,a,b,d)=>{ v=+v; return Number.isFinite(v)?Math.max(a,Math.min(b,v)):d; };
  s.joySens=cl(s.joySens,0.6,1.8,1); s.joyDead=cl(s.joyDead,0,0.35,0.12);
  s.dprCap=cl(s.dprCap,1,2,2); s.particle=cl(s.particle,0.3,1.5,1);
  s.fxAlpha=cl(s.fxAlpha,0.4,1,1); s.dmgSize=cl(s.dmgSize,0.7,1.6,1);
  s.shake=cl(s.shake,0,1.5,1); s.hitstop=cl(s.hitstop,0,1.5,1);
  s.bgmVol=cl(s.bgmVol,0,1,0.8); s.seVol=cl(s.seVol,0,1,0.8);
  s.fontScale=[0.9,1,1.15].includes(+s.fontScale)?+s.fontScale:1;
  if(!['float','fixed','follow'].includes(s.stickMode)) s.stickMode='float';
  if(!['high','mid','low','auto','custom'].includes(s.quality)) s.quality='high';
  if(!['auto','on','off'].includes(s.reducedMotion)) s.reducedMotion='auto';
  for(const k of ['leftHand','vibe','dmgNum','dmgMerge','playerMark']) s[k]=!!s[k];
  return s; }
const QUALITY_PRESETS = {high:{dprCap:2,particle:1,fxAlpha:1},
  mid:{dprCap:1.5,particle:0.7,fxAlpha:0.85}, low:{dprCap:1.25,particle:0.4,fxAlpha:0.7},
  auto:{dprCap:2,particle:1,fxAlpha:1}};
function effDprCap(){ if(!settingsReady) return qualityLow?1.25:2;
  let cap=meta.settings.dprCap;
  if(meta.settings.quality==='auto') cap=Math.min(cap,[2,1.5,1.25][autoQLevel]);
  return cap; }
function particleFactor(){ if(!settingsReady) return 1;
  let f=meta.settings.particle;
  if(meta.settings.quality==='auto') f*=[1,0.7,0.45][autoQLevel];
  return f; }
function fxAlphaFactor(){ if(!settingsReady) return lateFxDim;
  let f=meta.settings.fxAlpha*lateFxDim;
  if(meta.settings.quality==='auto') f*=[1,0.88,0.75][autoQLevel];
  return f; }
function reducedMotionOn(){ if(!settingsReady) return false;
  const m=meta.settings.reducedMotion;
  if(m==='on') return true; if(m==='off') return false;
  try{ return matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(_){ return false; } }
function applySettings(){
  if(!settingsReady) return;
  const s=meta.settings;
  meta.vibe=s.vibe; meta.quality=s.quality==='low'?'low':'high';
  qualityLow=s.quality==='low'||(s.quality==='auto'&&autoQLevel>0);
  document.body.classList.toggle('leftHand',s.leftHand);
  document.body.classList.toggle('reducedMotion',s.reducedMotion==='on');
  document.body.classList.toggle('motionOn',s.reducedMotion==='off');
  document.documentElement.style.setProperty('--fs',s.fontScale);
  resize(); needsDraw=true;
  if(typeof renderSettings==='function') renderSettings();
  updateFixedStick(); }
function fixedStickPos(){ return meta.settings.leftHand
  ? {x:86,y:innerHeight-124} : {x:innerWidth-86,y:innerHeight-124}; }
function updateFixedStick(){
  if(!settingsReady) return;
  if(S && S.mode==='play' && meta.settings.stickMode==='fixed' && !joy){
    const p=fixedStickPos(); showStick(p.x,p.y,0,0); }
  else if(!joy) $('stick').classList.add('hidden'); }

/* ルーン: 出撃前に1つ装着する恒久アイテム。一部は実績条件解放 */
const RUNES = {
  reroll:{icon:'🎲',name:'リロールのルーン',desc:'開始時リロール+2',cost:300},
  gem:{icon:'💠',name:'ジェムのルーン',desc:'ジェム価値（経験値）+20%',cost:350},
  swift:{icon:'🪶',name:'疾風のルーン',desc:'移動速度+6%・回避+3%',cost:300},
  crit:{icon:'🎯',name:'会心のルーン',desc:'会心率+8%',cost:400},
  heal:{icon:'💚',name:'再生のルーン',desc:'再生+0.3/秒・回復量+30%',cost:350},
  chest:{icon:'🌟',name:'進化のルーン',desc:'宝箱の選択肢+1・進化候補を必ず含む',
    cond:'evo3',condText:'1ランで進化3種同時所持で解放'},
  soul:{icon:'💎',name:'強欲のルーン',desc:'獲得ソウル+15%',
    cond:'abyss',condText:'深淵回廊クリアで解放'},
  shield:{icon:'🔰',name:'守護のルーン',desc:'開始時からバリアLv1',
    cond:'rush',condText:'ボスラッシュクリアで解放'},
};
/* ペット: 霊狼/ドローン仕組み流用の相棒。ジェム回収補助＋小攻撃 */
const PETS = {
  pup:{icon:'🐺',name:'霊狼の子',defName:'ポチ',desc:'ジェムを広く集め、敵に噛みつく',cost:500},
  drone:{icon:'🛸',name:'相棒ドローン',defName:'ピコ',desc:'ジェムを集め、小弾で援護射撃',
    cond:'rushStreak3',condText:'ボスラッシュ3連勝で解放'},
};
function condMet(cond){
  if(cond==='evo3') return !!meta.ach.evo3;
  if(cond==='abyss') return !!meta.life.stageClears?.abyss;
  if(cond==='rush') return (meta.life.rushWins||0)>=1;
  if(cond==='rushStreak3') return (meta.life.bestRushStreak||0)>=3;
  return false; }
const runeOwned = id => !!meta.runes?.[id];
const petOwned = id => !!meta.pets?.[id];
function petDisplayName(id){ return (meta.petName||'').trim() || PETS[id]?.defName || ''; }

/* キャラマスタリー: クリア回数で特性強化＋称号 */
const MASTERY_TIERS = [0,1,3,5,10];
const MASTERY_TITLES = ['','見習い','一人前','達人','伝説'];
function masteryOf(charId){ return meta.mastery?.[charId]||{clears:0,runs:0,kills:0}; }
function masteryTier(charId){ const c=masteryOf(charId).clears||0;
  let t=0; for(let i=1;i<MASTERY_TIERS.length;i++) if(c>=MASTERY_TIERS[i]) t=i; return t; }
const CHAR_PASSIVE = {
  ronin:'固有：会心時に斬撃波を放つ',
  mage:'固有：レベルアップ時に全方位弾',
  warden:'固有：バリア再展開が速い'};

/* シーズン制: 月替わりで属性の出やすさ（修飾子傾向）と限定称号が変わる */
const SEASONS = [
  {name:'氷雪の季節',elem:'ice',title:'氷雪の覇者'},
  {name:'闇夜の季節',elem:'dark',title:'闇夜の支配者'},
  {name:'桜嵐の季節',elem:'phys',title:'桜嵐の剣士'},
  {name:'聖光の季節',elem:'holy',title:'聖光の使者'},
  {name:'新緑の季節',elem:'holy',title:'新緑の守護者'},
  {name:'雷雨の季節',elem:'thunder',title:'雷雨の申し子'},
  {name:'炎夏の季節',elem:'fire',title:'炎夏の王者'},
  {name:'星祭の季節',elem:'holy',title:'星祭の巫女'},
  {name:'疾風の季節',elem:'thunder',title:'疾風の狩人'},
  {name:'黄昏の季節',elem:'dark',title:'黄昏の旅人'},
  {name:'霜月の季節',elem:'ice',title:'霜月の騎士'},
  {name:'聖夜の季節',elem:'phys',title:'聖夜の英雄'},
];
function seasonDef(d=new Date()){ const m=d.getMonth();
  return {...SEASONS[m], month:m+1,
    key:`${d.getFullYear()}-${String(m+1).padStart(2,'0')}`}; }

/* スコアと部門別自己ベスト（ステージ×キャラ×モード） */
function scoreOf(s){
  if(!s) return {total:0,parts:{}};
  const evos=Object.keys(s.evos||{}).length;
  const parts={kills:s.kills*10, level:s.level*150, evos:evos*800,
    boss:(s.bossKills||0)*600, elite:(s.eliteCount||0)*120,
    clear:s.cleared?5000:0,
    time:s.cleared?Math.max(0,Math.round((600-effSecOf(s))*5)):Math.floor(s.t)*2,
    dmg:-Math.round(s.dmgTaken||0)*2};
  const total=Math.max(0,Object.values(parts).reduce((a,b)=>a+b,0));
  return {total,parts}; }
const effSecOf = s => s.t*(s.timeMul||1);
const bestKeyOf = s => `${s.stageId}|${s.charId}|${s.runMode}`;

/* コード共有: ビルドコード／セーブコード（チェックサム付きbase64url） */
function codeChecksum(str){ let h=5381;
  for(let i=0;i<str.length;i++) h=((h*33)^str.charCodeAt(i))>>>0;
  return h.toString(36).padStart(4,'0').slice(-4); }
function encodeCode(prefix,obj){
  const json=JSON.stringify(obj);
  const b64=btoa(unescape(encodeURIComponent(json)))
    .replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  return `${prefix}.${b64}.${codeChecksum(b64)}`; }
function decodeCode(str,prefix){
  try{ const parts=String(str||'').trim().split('.');
    if(parts.length!==3||parts[0]!==prefix) return null;
    if(codeChecksum(parts[1])!==parts[2]) return null;
    const b64=parts[1].replace(/-/g,'+').replace(/_/g,'/');
    const obj=JSON.parse(decodeURIComponent(escape(atob(b64))));
    return (obj&&typeof obj==='object'&&!Array.isArray(obj))?obj:null;
  }catch(_){ return null; } }
function buildPayload(){
  return {v:1,stage:S.stageId,char:S.charId,mode:S.runMode,diff:S.diff,
    contracts:{...S.contracts},weapons:{...S.weapons},statLv:{...S.statLv},
    evos:Object.keys(S.evos),level:S.level,rune:S.rune||null,pet:S.pet?.id||null,
    score:scoreOf(S).total}; }
const buildCodeOf = () => encodeCode('NSB1',buildPayload());
function validBuildPayload(p){
  if(!p||p.v!==1||!STAGES[p.stage]||!CHARS[p.char]||!MODES[p.mode]) return null;
  const weapons={},statLv={};
  for(const [id,lv] of Object.entries(p.weapons||{}))
    if(WEAPONS[id]) weapons[id]=Math.max(1,Math.min(5,Math.floor(+lv)||1));
  for(const [id,lv] of Object.entries(p.statLv||{}))
    if(STATS[id]) statLv[id]=Math.max(1,Math.min(STATS[id].max||5,Math.floor(+lv)||1));
  const evos=(Array.isArray(p.evos)?p.evos:[]).filter(id=>EVOS[id]);
  const contracts={};
  for(const k of Object.keys(p.contracts||{})) if(CONTRACTS[k]) contracts[k]=1;
  return {stage:p.stage,char:p.char,mode:p.mode,
    diff:Math.max(0,Math.min(DIFFS.length-1,Math.floor(+p.diff)||0)),
    contracts,weapons,statLv,evos,
    level:Math.max(1,Math.min(99,Math.floor(+p.level)||1)),
    rune:RUNES[p.rune]?p.rune:null, pet:PETS[p.pet]?p.pet:null}; }
async function copyText(txt,btn){
  let ok=false;
  try{ await navigator.clipboard.writeText(txt); ok=true; }catch(_){}
  if(!ok){ const ta=document.createElement('textarea');
    ta.value=txt; ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.select();
    try{ ok=document.execCommand('copy'); }catch(_){}
    ta.remove(); }
  if(btn){ const orig=btn.textContent;
    btn.textContent=ok?'✅ コピーした！':'⚠ コピー失敗（長押しで選択）';
    setTimeout(()=>{ btn.textContent=orig; },1800); }
  return ok; }

/* ラン中断保存: 敵・弾は保存せず、章とビルドと時刻を復元する */
const RUN_SAVE_KEY='neon_survivor_run_v1';
function saveRunSnapshot(){
  if(!S||S.endless||S.t<15) return;
  /* クリア余韻中に記録済み（visibility/pagehide の recordRun 後）なら、
     古い中断データで再開してクリア・報酬を二重計上しないよう破棄する。
     未記録なら再開してクリアし直せるよう残す。 */
  if(S.mode==='result'||(S.cleared&&S.clearT>0&&S._rec?.clearCounted)){
    clearRunSnapshot(); return; }
  if(S.cleared&&S.clearT>0) return;
  const snap={v:1,savedAt:Date.now(),stageId:S.stageId,charId:S.charId,
    mode:S.runMode,diff:S.diff,contracts:{...S.contracts},
    challenge:S.challenge?{kind:S.challenge.kind,key:S.challenge.key,
      stageId:S.challenge.stageId,charId:S.challenge.charId,mode:S.challenge.mode,
      contracts:{...S.challenge.contracts},reward:S.challenge.reward}:null,
    rune:S.rune||null,pet:S.pet?.id||null,
    t:S.t,level:S.level,xp:S.xp,xpNext:S.xpNext,pendingLevels:S.pendingLevels,
    /* 選択画面で中断しても失わない: 開いている宝箱は未開封として数え直し、
       祭壇/商人の選択は再開時に開き直す（レベル選択は pendingLevels で保持） */
    chestQueue:S.chestQueue+(S._choiceKind==='chest'?1:0),
    pendingEvent:S._choiceKind==='event'?S._eventKind:null,
    hp:S.hp,maxHp:S.maxHp,weapons:{...S.weapons},statLv:{...S.statLv},
    evos:{...S.evos},stats:{...S.stats},kills:S.kills,eliteCount:S.eliteCount,
    bossKills:S.bossKills,rushIdx:S.rushIdx,rushKills:S.rushKills,
    dmgTaken:S.dmgTaken||0,maxCombo:S.maxCombo,rerolls:S.rerolls,revives:S.revives,
    soulsEarned:S.soulsEarned,bossIdx:S.bossIdx,finalSpawned:S.finalSpawned,
    chapter:S.chapter,patternDone:{...S.patternDone},
    eliteIn:Math.max(5,S.eliteT-S.t),eventIn:Math.max(10,S.eventT-S.t),
    rec:S._rec?{...S._rec}:null};
  try{ localStorage.setItem(RUN_SAVE_KEY,JSON.stringify(snap)); }catch(_){} }
function loadRunSnapshot(){
  try{ const snap=JSON.parse(localStorage.getItem(RUN_SAVE_KEY)||'null');
    if(!snap||snap.v!==1||!STAGES[snap.stageId]||!CHARS[snap.charId]||
       !MODES[snap.mode]||!(snap.t>=15)) return null;
    /* 壊れた中断データで報酬が NaN 化してソウルが消えないよう型を検証する */
    if(!snap.contracts||typeof snap.contracts!=='object'||Array.isArray(snap.contracts))
      snap.contracts={};
    const ch=snap.challenge;
    snap.challenge=(ch&&typeof ch==='object'&&['daily','weekly'].includes(ch.kind)&&
      typeof ch.key==='string'&&STAGES[ch.stageId]&&CHARS[ch.charId]&&MODES[ch.mode]&&
      Number.isFinite(+ch.reward))
      ? {kind:ch.kind,key:ch.key,stageId:ch.stageId,charId:ch.charId,mode:ch.mode,
         contracts:(ch.contracts&&typeof ch.contracts==='object'&&!Array.isArray(ch.contracts))
           ? {...ch.contracts} : {},
         reward:Math.max(0,Math.min(1000,Math.floor(+ch.reward)))}
      : null;
    return snap; }catch(_){ return null; } }
function clearRunSnapshot(){ try{ localStorage.removeItem(RUN_SAVE_KEY); }catch(_){} }
function renderContinue(){
  const bar=$('continueBar'); if(!bar) return;
  const snap=loadRunSnapshot();
  document.body.classList.toggle('hasContinue',!!snap);
  if(!snap){ bar.classList.add('hidden'); bar.innerHTML=''; return; }
  bar.classList.remove('hidden');
  bar.innerHTML=`<button id="continueBtn" class="continueBtn" type="button">
    ▶ 続きから <small>${STAGES[snap.stageId].name}／${CHARS[snap.charId].name}／
    ${MODES[snap.mode].name}・${fmt(snap.t)}・Lv${snap.level}</small></button>
    <button id="discardRunBtn" class="discardBtn" type="button" aria-label="中断データを破棄">🗑</button>`;
  $('continueBtn').onclick=()=>startGame({stageId:snap.stageId,charId:snap.charId,
    mode:snap.mode,contracts:{...snap.contracts},challenge:snap.challenge,
    rune:snap.rune,pet:snap.pet,diff:snap.diff,resume:snap});
  $('discardRunBtn').onclick=e=>armOrBuy(e.currentTarget,'破棄',()=>{
    clearRunSnapshot(); renderContinue(); banner('🗑 中断データを破棄した'); }); }
function applySnapshot(snap){
  const num=(v,d=0)=>Number.isFinite(+v)?+v:d;
  S.t=Math.max(0,num(snap.t)); S.level=Math.max(1,Math.floor(num(snap.level,1)));
  S.xp=Math.max(0,num(snap.xp)); S.xpNext=Math.max(1,num(snap.xpNext,5));
  S.pendingLevels=Math.max(0,Math.min(9,Math.floor(num(snap.pendingLevels))));
  S.chestQueue=Math.max(0,Math.min(9,Math.floor(num(snap.chestQueue))));
  S._pendingEvent=['altar','merchant'].includes(snap.pendingEvent)?snap.pendingEvent:null;
  S.maxHp=Math.max(30,num(snap.maxHp,S.maxHp));
  S.hp=Math.max(1,Math.min(S.maxHp,num(snap.hp,S.maxHp)));
  S.weapons={}; for(const [id,lv] of Object.entries(snap.weapons||{}))
    if(WEAPONS[id]) S.weapons[id]=Math.max(1,Math.min(5,Math.floor(num(lv,1))));
  if(!Object.keys(S.weapons).length) S.weapons[CHARS[S.charId].weapon]=1;
  S.statLv={}; for(const [id,lv] of Object.entries(snap.statLv||{}))
    if(STATS[id]) S.statLv[id]=Math.max(1,Math.min(STATS[id].max||5,Math.floor(num(lv,1))));
  S.evos={}; for(const id of Object.keys(snap.evos||{})) if(EVOS[id]) S.evos[id]=1;
  if(snap.stats&&typeof snap.stats==='object')
    for(const k of Object.keys(S.stats))
      if(Number.isFinite(+snap.stats[k])) S.stats[k]=+snap.stats[k];
  S.kills=Math.max(0,Math.floor(num(snap.kills)));
  S.eliteCount=Math.max(0,Math.floor(num(snap.eliteCount)));
  S.bossKills=Math.max(0,Math.floor(num(snap.bossKills)));
  S.rushIdx=Math.max(0,Math.floor(num(snap.rushIdx)));
  S.rushKills=Math.max(0,Math.floor(num(snap.rushKills)));
  S.dmgTaken=Math.max(0,num(snap.dmgTaken));
  S.maxCombo=Math.max(0,Math.floor(num(snap.maxCombo)));
  S.rerolls=Math.max(0,Math.floor(num(snap.rerolls,2)));
  S.revives=Math.max(0,Math.min(2,Math.floor(num(snap.revives))));
  S.soulsEarned=Math.max(0,Math.floor(num(snap.soulsEarned)));
  S.bossIdx=Math.max(0,Math.min(MID_BOSS_TIMES.length,Math.floor(num(snap.bossIdx))));
  /* 最終ボスは保存しないので、出現済みだった場合は再出現させる */
  S.finalSpawned=false; S.finalWarned=false;
  S.chapter=Math.max(0,Math.min(CHAPTERS.length-1,Math.floor(num(snap.chapter))));
  S.patternDone=(snap.patternDone&&typeof snap.patternDone==='object')?{...snap.patternDone}:{};
  S.eliteT=S.t+Math.max(5,num(snap.eliteIn,40));
  S.eventT=S.runMode==='rush'?1e9:S.t+Math.max(10,num(snap.eventIn,80));
  S.rushNextT=S.t+1.5;
  S._rec=(snap.rec&&typeof snap.rec==='object')
    ? {t:num(snap.rec.t),kills:num(snap.rec.kills),eliteCount:num(snap.rec.eliteCount),
       bossKills:num(snap.rec.bossKills),clearCounted:!!snap.rec.clearCounted} : null;
  S.recorded=false; S.hurtCd=1.2; }

/* 育成タブ: ルーン／ペット／マスタリー */
function renderRunes(){
  const box=$('runeBox'); if(!box) return;
  box.innerHTML=`<div class="souls">装着中：${meta.selRune?iconHtml(RICON[meta.selRune],RUNES[meta.selRune].icon)+RUNES[meta.selRune].name:'なし'}（1枠）</div><div class="metaRow">`+
    Object.entries(RUNES).map(([id,r])=>{ const owned=runeOwned(id), sel=meta.selRune===id;
      const lock=r.cond?(condMet(r.cond)?'🎁 条件達成！タップで解放':'🔒 '+r.condText)
        :'💎'+r.cost+'で解放';
      return `<button class="metaBtn${sel?' selEquip':''}" data-rune="${id}" type="button">
        ${iconHtml(RICON[id],r.icon)}${r.name}${owned?(sel?' 装着中':''):' 🔒'}<small>${r.desc}</small>
        <small>${owned?(sel?'タップで外す':'タップで装着'):lock}</small></button>`; }).join('')+'</div>';
  box.querySelectorAll('[data-rune]').forEach(b=>b.onclick=()=>{ const id=b.dataset.rune,r=RUNES[id];
    if(runeOwned(id)){ meta.selRune=meta.selRune===id?null:id; saveMeta(); renderMeta();
      beep(880,0.1,'triangle',0.04); return; }
    if(r.cond){ if(condMet(r.cond)){ meta.runes[id]=1; meta.selRune=id; saveMeta();
        banner(`🔓 ${r.name} 解放！`); renderMeta(); }
      else { beep(220,0.12,'square',0.03); banner(`🔒 ${r.condText}`); } return; }
    if(meta.souls<r.cost){ beep(220,0.12,'square',0.03);
      banner(`💎 ソウルが足りない（必要${r.cost}）`); return; }
    armOrBuy(b,`解放 💎${r.cost}`,()=>{ if(meta.souls<r.cost) return;
      meta.souls-=r.cost; meta.runes[id]=1; meta.selRune=id; saveMeta();
      banner(`🔓 ${r.name} 解放・装着！`); renderMeta(); }); }); }
function renderPets(){
  const box=$('petBox'); if(!box) return;
  const nameEsc=String(meta.petName||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;')
    .replace(/</g,'&lt;');
  box.innerHTML=`<div class="souls">同行中：${meta.selPet?iconHtml(PETICON[meta.selPet],PETS[meta.selPet].icon)+petDisplayName(meta.selPet)+'（'+PETS[meta.selPet].name+'）':'なし'}</div><div class="metaRow">`+
    Object.entries(PETS).map(([id,p])=>{ const owned=petOwned(id), sel=meta.selPet===id;
      const lock=p.cond?(condMet(p.cond)?'🎁 条件達成！タップで解放':'🔒 '+p.condText)
        :'💎'+p.cost+'で解放';
      return `<button class="metaBtn${sel?' selEquip':''}" data-pet="${id}" type="button">
        ${iconHtml(PETICON[id],p.icon)}${p.name}${owned?(sel?' 同行中':''):' 🔒'}<small>${p.desc}</small>
        <small>${owned?(sel?'タップで休ませる':'タップで連れて行く'):lock}</small></button>`; }).join('')+
    `</div><div class="petNameRow"><label for="petNameInput">ペットの名前</label>
     <input id="petNameInput" type="text" maxlength="8" placeholder="例：ポチ" value="${nameEsc}">
     <button id="petNameBtn" class="subBtn nameBtn" type="button">決定</button></div>`;
  box.querySelectorAll('[data-pet]').forEach(b=>b.onclick=()=>{ const id=b.dataset.pet,p=PETS[id];
    if(petOwned(id)){ meta.selPet=meta.selPet===id?null:id; saveMeta(); renderMeta();
      beep(880,0.1,'triangle',0.04); return; }
    if(p.cond){ if(condMet(p.cond)){ meta.pets[id]=1; meta.selPet=id; saveMeta();
        banner(`🔓 ${p.name} 解放！`); renderMeta(); }
      else { beep(220,0.12,'square',0.03); banner(`🔒 ${p.condText}`); } return; }
    if(meta.souls<p.cost){ beep(220,0.12,'square',0.03);
      banner(`💎 ソウルが足りない（必要${p.cost}）`); return; }
    armOrBuy(b,`解放 💎${p.cost}`,()=>{ if(meta.souls<p.cost) return;
      meta.souls-=p.cost; meta.pets[id]=1; meta.selPet=id; saveMeta();
      banner(`🔓 ${p.name} 解放・同行！`); renderMeta(); }); });
  const nb=$('petNameBtn');
  if(nb) nb.onclick=()=>{ meta.petName=($('petNameInput').value||'').trim().slice(0,8);
    saveMeta(); renderMeta(); banner(meta.petName?`🐾 名前は「${meta.petName}」！`:'🐾 名前を初期に戻した'); }; }
function renderMastery(){
  const box=$('masteryBox'); if(!box) return;
  box.innerHTML=Object.entries(CHARS).map(([id,ch])=>{ const m=masteryOf(id),
      tier=masteryTier(id), next=MASTERY_TIERS[tier+1];
    return `<div class="masteryRow"><b>${ch.icon} ${ch.name}</b>
      <span class="lv">${tier?MASTERY_TITLES[tier]+' ':' '}${'★'.repeat(tier)}${'☆'.repeat(4-tier)}</span>
      <div class="ds">${CHAR_PASSIVE[id]}（マスタリーで強化）</div>
      <div class="ds">クリア${m.clears||0}回／出撃${m.runs||0}回／撃破${m.kills||0}
      ${next?`・次の称号まであと${next-(m.clears||0)}クリア`:'・最高称号！'}</div></div>`; }).join(''); }

/* 記録タブ: コレクション・部門別ベスト・シーズン称号 */
function renderCollection(){
  const box=$('collectionBox'); if(!box) return;
  const c=meta.collection||{};
  const evoN=Object.keys(c.evoGot||{}).length, evoAll=Object.keys(EVOS).length;
  const wUsed=Object.keys(c.weaponUse||{}).length;
  const eSeen=Object.keys(c.enemySeen||{}).length;
  const elSeen=Object.keys(c.eliteSeen||{}).length;
  const matrix=c.clearMatrix||{};
  let mx=`<div class="matrix"><div class="mxHead"></div>`+
    Object.values(CHARS).map(ch=>`<div class="mxHead">${ch.icon}</div>`).join('');
  for(const [sid,st] of Object.entries(STAGES)){
    mx+=`<div class="mxHead">${st.icon}${st.name}</div>`;
    for(const cid of Object.keys(CHARS)){
      let total=0,maxDiff=-1;
      for(let d=0;d<DIFFS.length;d++){ const n=matrix[`${sid}|${cid}|${d}`]||0;
        total+=n; if(n) maxDiff=d; }
      mx+=`<div class="mxCell${total?' got':''}">${total?`×${total}<small>${DIFFS[maxDiff].name}</small>`:'—'}</div>`; } }
  mx+='</div>';
  const bests=Object.entries(meta.bests||{})
    .sort((a,b)=>(b[1].score||0)-(a[1].score||0)).slice(0,9);
  const bestHtml=bests.length?bests.map(([k,v])=>{ const [sid,cid,mode]=k.split('|');
      return `<div class="bestRow"><span>${STAGES[sid]?.icon||''}${STAGES[sid]?.name||sid}／${CHARS[cid]?.name||cid}／${MODES[mode]?.name||mode}</span><b>${(v.score||0).toLocaleString()}</b></div>`; }).join('')
    :'<div class="ds">まだ記録がない。出撃してスコアを残そう！</div>';
  const titles=Object.entries(meta.seasonTitles||{}).sort().reverse();
  const season=seasonDef();
  box.innerHTML=`
    <div class="recGrid">
      <div>進化コンプ<b>${evoN}/${evoAll}（${Math.round(evoN/evoAll*100)}%）</b></div>
      <div>武器使用<b>${wUsed}/${Object.keys(WEAPONS).length}種</b></div>
      <div>敵遭遇<b>${eSeen}/${Object.keys(ETYPES).length}種</b></div>
      <div>エリート/ボス遭遇<b>${elSeen}/${ELITES.length}種</b></div>
    </div>
    <div class="selLabel">クリアマトリクス（ステージ×キャラ・最高難易度）</div>${mx}
    <div class="selLabel">部門別自己ベスト（スコア）</div>${bestHtml}
    <div class="selLabel">シーズン（${season.month}月：${season.name}）</div>
    <div class="ds">${ELEMENTS[season.elem].icon}${ELEMENTS[season.elem].name}属性が出やすい月。
    今月クリアで限定称号「${season.title}」${meta.seasonTitles?.[season.key]?'（取得済）':''}</div>
    ${titles.length?`<div class="ds">取得済み称号：${titles.map(([k,t])=>`${t}（${k}）`).join('／')}</div>`:''}`; }

/* 設定タブ */
function renderSettingsTab(){
  const box=$('settingsBox'); if(!box) return;
  const s=meta.settings;
  const range=(key,label,min,max,step,fmtFn)=>`
    <div class="setRow"><label>${label}</label>
    <input type="range" data-set="${key}" min="${min}" max="${max}" step="${step}" value="${s[key]}">
    <span class="setVal" data-val="${key}">${fmtFn(s[key])}</span></div>`;
  const pct=v=>Math.round(v*100)+'%';
  const sel=(key,label,opts)=>`
    <div class="setRow"><label>${label}</label>
    <select data-set="${key}">${opts.map(([v,t])=>
      `<option value="${v}"${String(s[key])===String(v)?' selected':''}>${t}</option>`).join('')}</select></div>`;
  const tog=(key,label)=>`
    <div class="setRow"><label>${label}</label>
    <button class="togBtn${s[key]?' on':''}" data-tog="${key}" type="button">${s[key]?'ON':'OFF'}</button></div>`;
  const canVibrate='vibrate' in navigator;
  box.innerHTML=`
    <div class="selLabel">操作</div>
    ${range('joySens','ジョイスティック感度',0.6,1.8,0.05,pct)}
    ${range('joyDead','デッドゾーン',0,0.35,0.01,v=>v.toFixed(2))}
    ${sel('stickMode','スティック方式',[['float','フローティング'],['fixed','固定位置'],['follow','追従式']])}
    ${tog('leftHand','左手モード（HUD左右反転）')}
    <div class="selLabel">画質・演出</div>
    ${sel('quality','画質プリセット',[['high','高'],['mid','中'],['low','軽量'],['auto','自動調整（FPS）'],['custom','カスタム']])}
    ${range('dprCap','解像度上限（DPR）',1,2,0.25,v=>v.toFixed(2))}
    ${range('particle','粒子量',0.3,1.5,0.1,pct)}
    ${range('fxAlpha','エフェクト濃さ',0.4,1,0.05,pct)}
    ${range('shake','画面シェイク',0,1.5,0.1,pct)}
    ${range('hitstop','ヒットストップ',0,1.5,0.1,pct)}
    ${tog('playerMark','プレイヤー強調（足元リング）')}
    ${sel('reducedMotion','動きを減らす',[['auto','端末設定に従う'],['on','常に減らす'],['off','減らさない']])}
    <div class="selLabel">ダメージ数字</div>
    ${tog('dmgNum','ダメージ数字を表示')}
    ${range('dmgSize','ダメージ数字の大きさ',0.7,1.6,0.1,pct)}
    ${tog('dmgMerge','ダメージ合算表示')}
    <div class="selLabel">サウンド・振動</div>
    <div class="setRow"><label>サウンド全体</label>
      <button class="togBtn${soundOn?' on':''}" id="setSoundTog" type="button">${soundOn?'ON':'OFF'}</button></div>
    ${range('bgmVol','BGM音量',0,1,0.05,pct)}
    ${range('seVol','SE音量',0,1,0.05,pct)}
    ${canVibrate?tog('vibe','振動')
      :'<div class="setRow"><label>振動</label><span class="setNote">この端末は非対応</span></div>'}
    <div class="selLabel">表示</div>
    ${sel('fontScale','文字サイズ',[['0.9','小'],['1','標準'],['1.15','大']])}
    <button id="setResetBtn" class="subBtn" type="button">↺ 設定を初期値に戻す</button>
    <div class="selLabel">セーブコード（引き継ぎ）</div>
    <div class="codeRow"><input id="saveCodeOut" type="text" readonly placeholder="発行ボタンでコード表示">
      <button id="saveCodeGenBtn" class="subBtn codeBtn" type="button">発行</button>
      <button id="saveCodeCopyBtn" class="subBtn codeBtn" type="button">コピー</button></div>
    <div class="selLabel">コード入力（ビルド再現／セーブ復元）</div>
    <div class="codeRow"><input id="codeIn" type="text" placeholder="NSB1.… / NSS1.… を貼り付け">
      <button id="codeRunBtn" class="subBtn codeBtn" type="button">実行</button></div>
    <p class="howto">ビルドコード（NSB1）で同じビルドの再現ラン開始。
    セーブコード（NSS1）はメタデータを上書き復元する（2回タップで確定）。</p>`;
  const fmtMap={joySens:pct,joyDead:v=>(+v).toFixed(2),dprCap:v=>(+v).toFixed(2),
    particle:pct,fxAlpha:pct,shake:pct,hitstop:pct,dmgSize:pct,bgmVol:pct,seVol:pct};
  box.querySelectorAll('input[type=range][data-set]').forEach(inp=>{
    inp.oninput=()=>{ const k=inp.dataset.set;
      meta.settings[k]=+inp.value;
      if(['dprCap','particle','fxAlpha'].includes(k)&&meta.settings.quality!=='auto')
        meta.settings.quality='custom';
      const val=box.querySelector(`[data-val="${k}"]`);
      if(val) val.textContent=fmtMap[k](+inp.value);
      saveMeta(); applySettings(); };
    inp.onchange=()=>{ if(inp.dataset.set==='seVol') beep(880,0.12,'triangle',0.05);
      if(inp.dataset.set==='bgmVol') beep(440,0.25,'triangle',0.05,true); }; });
  box.querySelectorAll('select[data-set]').forEach(selEl=>{
    selEl.onchange=()=>{ const k=selEl.dataset.set;
      if(k==='fontScale') meta.settings.fontScale=+selEl.value;
      else meta.settings[k]=selEl.value;
      if(k==='quality'&&QUALITY_PRESETS[selEl.value]){
        Object.assign(meta.settings,QUALITY_PRESETS[selEl.value]); autoQLevel=0; }
      saveMeta(); applySettings(); renderSettingsTab(); }; });
  box.querySelectorAll('[data-tog]').forEach(b=>b.onclick=()=>{
    const k=b.dataset.tog; meta.settings[k]=!meta.settings[k];
    saveMeta(); applySettings(); renderSettingsTab();
    if(k==='vibe'&&meta.settings.vibe) vibrate(30); });
  const st=$('setSoundTog');
  if(st) st.onclick=()=>{ soundOn=!soundOn; meta.sound=soundOn; saveMeta();
    applySettings(); renderSettingsTab(); if(soundOn) beep(880,0.1,'triangle',0.04); };
  const rb=$('setResetBtn');
  if(rb) rb.onclick=e=>armOrBuy(e.currentTarget,'初期化',()=>{
    meta.settings=sanitizeSettings(null); autoQLevel=0; saveMeta();
    applySettings(); renderSettingsTab(); banner('↺ 設定を初期値に戻した'); });
  const gen=$('saveCodeGenBtn');
  if(gen) gen.onclick=()=>{ $('saveCodeOut').value=encodeCode('NSS1',{v:1,meta});
    beep(1046,0.12,'triangle',0.04); };
  const cp=$('saveCodeCopyBtn');
  if(cp) cp.onclick=()=>{ if(!$('saveCodeOut').value)
      $('saveCodeOut').value=encodeCode('NSS1',{v:1,meta});
    copyText($('saveCodeOut').value,cp); };
  const run=$('codeRunBtn');
  if(run) run.onclick=()=>{ const txt=($('codeIn').value||'').trim();
    const bp=validBuildPayload(decodeCode(txt,'NSB1'));
    if(bp){ banner('📋 ビルド再現ラン開始！');
      startGame({stageId:bp.stage,charId:bp.char,mode:bp.mode,diff:bp.diff,
        contracts:bp.contracts,rune:bp.rune,pet:bp.pet,build:bp}); return; }
    const sp=decodeCode(txt,'NSS1');
    if(sp&&sp.v===1&&sp.meta&&typeof sp.meta==='object'){
      armOrBuy(run,'復元（上書き）',()=>{
        try{ localStorage.setItem(META_KEY,JSON.stringify(sp.meta)); }catch(_){}
        banner('💾 セーブを復元した。再読み込みするね');
        setTimeout(()=>location.reload(),700); }); return; }
    beep(220,0.15,'square',0.04); banner('⚠ コードが正しくない'); }; }

/* ============ メタ進行（恒久強化） ============ */
const META_KEY = 'neon_survivor_meta_v1';
const META_DEFS = {
  mhp:{icon:'❤️',name:'体力',max:10,cost:30,desc:'最大HP+12/Lv'}, matk:{icon:'💪',name:'攻撃',max:10,cost:40,desc:'攻撃+5%/Lv'},
  mspd:{icon:'👟',name:'速度',max:5,cost:40,desc:'速度+3%/Lv'}, mmag:{icon:'🧲',name:'磁石',max:5,cost:30,desc:'吸引+22/Lv'},
  mreroll:{icon:'🎲',name:'リロール',max:3,cost:80,desc:'リロール+1/Lv'}, mrevive:{icon:'🕊️',name:'復活',max:1,cost:300,desc:'1回だけ復活'},
};
let meta = {souls:0, up:{}, unlocks:{}, selStage:'neon', selChar:'ronin', diff:0, ach:{},
  life:{kills:0,bossKills:0,clears:0,souls:0,stageClears:{},maxClearDiff:-1,
    rushWins:0,rushStreak:0,bestRushStreak:0},
  sound:true, vibe:true, quality:'high', seenHint:{},
  mode:'normal', contracts:{}, challengeDone:{},
  settings:sanitizeSettings(null), runes:{}, selRune:null,
  pets:{}, selPet:null, petName:'', bests:{}, collection:{},
  mastery:{}, seasonTitles:{}};
let legacyMeta=null;
try{ const raw=JSON.parse(localStorage.getItem(META_KEY) || '{}');
  if(raw && typeof raw==='object' && !Array.isArray(raw)){ meta = Object.assign(meta, raw); legacyMeta=raw; } }catch(_){}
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
    maxClearDiff:Math.max(-1,Math.min(DIFFS.length-1,Math.floor(num(L.maxClearDiff,-1)))),
    rushWins:Math.max(0,Math.floor(num(L.rushWins))),
    rushStreak:Math.max(0,Math.floor(num(L.rushStreak))),
    bestRushStreak:Math.max(0,Math.floor(num(L.bestRushStreak)))};
  meta.diff=Math.max(0,Math.min(DIFFS.length-1,Math.floor(num(meta.diff))));
  if(meta.diff>meta.life.maxClearDiff+1) meta.diff=Math.max(0,meta.life.maxClearDiff+1);
  meta.sound=meta.sound!==false; meta.vibe=meta.vibe!==false;
  meta.quality=meta.quality==='low'?'low':'high';
  meta.seenHint=(meta.seenHint&&typeof meta.seenHint==='object')?meta.seenHint:{};
  meta.mode=MODES[meta.mode]?meta.mode:'normal';
  meta.contracts=(meta.contracts&&typeof meta.contracts==='object'&&!Array.isArray(meta.contracts))?meta.contracts:{};
  for(const k of Object.keys(meta.contracts)){ if(!CONTRACTS[k]||!meta.contracts[k]) delete meta.contracts[k]; else meta.contracts[k]=1; }
  meta.challengeDone=(meta.challengeDone&&typeof meta.challengeDone==='object')?meta.challengeDone:{};
  for(const k of Object.keys(meta.challengeDone))
    if(!['daily','weekly'].includes(k)||typeof meta.challengeDone[k]!=='string') delete meta.challengeDone[k];
  /* 第2段階: 設定・ルーン・ペット・ベスト・コレクション・マスタリー */
  meta.settings=sanitizeSettings(meta.settings);
  if(legacyMeta && legacyMeta.vibe===false && !(legacyMeta.settings&&'vibe' in legacyMeta.settings)) meta.settings.vibe=false;
  if(legacyMeta && legacyMeta.quality==='low' && !(legacyMeta.settings&&legacyMeta.settings.quality)){
    meta.settings.quality='low'; Object.assign(meta.settings,QUALITY_PRESETS.low); }
  meta.vibe=meta.settings.vibe;
  const objOf=v=>(v&&typeof v==='object'&&!Array.isArray(v))?v:{};
  meta.runes=objOf(meta.runes);
  for(const k of Object.keys(meta.runes)){ if(!RUNES[k]||!meta.runes[k]) delete meta.runes[k]; else meta.runes[k]=1; }
  meta.selRune=meta.runes[meta.selRune]?meta.selRune:null;
  meta.pets=objOf(meta.pets);
  for(const k of Object.keys(meta.pets)){ if(!PETS[k]||!meta.pets[k]) delete meta.pets[k]; else meta.pets[k]=1; }
  meta.selPet=meta.pets[meta.selPet]?meta.selPet:null;
  meta.petName=typeof meta.petName==='string'?meta.petName.slice(0,8):'';
  meta.bests=objOf(meta.bests);
  for(const [k,v] of Object.entries(meta.bests)){
    const [sid,cid,mode]=String(k).split('|');
    if(!STAGES[sid]||!CHARS[cid]||!MODES[mode]||!v||typeof v!=='object'){ delete meta.bests[k]; continue; }
    meta.bests[k]={score:Math.max(0,Math.floor(num(v.score))),kills:Math.max(0,Math.floor(num(v.kills))),
      level:Math.max(0,Math.floor(num(v.level))),t:Math.max(0,num(v.t)),cleared:!!v.cleared,
      diff:Math.max(0,Math.min(DIFFS.length-1,Math.floor(num(v.diff))))}; }
  meta.collection=objOf(meta.collection);
  for(const key of ['enemySeen','enemyKills','eliteSeen','eliteKills','weaponUse','weaponMaxLv','evoGot','clearMatrix']){
    meta.collection[key]=objOf(meta.collection[key]);
    for(const [k,v] of Object.entries(meta.collection[key])){
      const n=Math.max(0,Math.floor(num(v)));
      if(n>0) meta.collection[key][k]=n; else delete meta.collection[key][k]; } }
  meta.mastery=objOf(meta.mastery);
  for(const k of Object.keys(meta.mastery)){
    if(!CHARS[k]){ delete meta.mastery[k]; continue; }
    const m=objOf(meta.mastery[k]);
    meta.mastery[k]={clears:Math.max(0,Math.floor(num(m.clears))),
      runs:Math.max(0,Math.floor(num(m.runs))),kills:Math.max(0,Math.floor(num(m.kills)))}; }
  meta.seasonTitles=objOf(meta.seasonTitles);
  for(const [k,v] of Object.entries(meta.seasonTitles))
    if(typeof v!=='string'||!/^\d{4}-\d{2}$/.test(k)) delete meta.seasonTitles[k];
}
settingsReady = true;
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
    const mt=masteryTier(id);
    return `<button class="selCard${sel?' sel':''}${un?'':' locked'}" data-char="${id}" type="button">
      <div class="sic">${iconHtml(WICON[ch.weapon], ch.icon)}</div><div class="snm">${ch.name}${mt?' '+'★'.repeat(mt):''}</div><div class="sds">${ch.desc}</div>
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
  const mr=$('modeRow');
  if(mr){ mr.innerHTML=Object.entries(MODES).map(([id,md])=>
      `<button class="diffBtn${meta.mode===id?' sel':''}" data-mode="${id}" type="button">${md.icon} ${md.name}<small>${md.desc}</small></button>`).join('');
    mr.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
      meta.mode=b.dataset.mode; saveMeta(); renderSelect(); }); }
  const ctr=$('contractRow');
  if(ctr){ const mul=contractMulOf(meta.contracts);
    ctr.innerHTML=Object.entries(CONTRACTS).map(([id,c])=>
      `<button class="contractBtn${meta.contracts[id]?' sel':''}" data-contract="${id}" type="button">${iconHtml(CICON[id],c.icon)} ${c.name}<small>${c.desc}・+${Math.round(c.reward*100)}%</small></button>`).join('')+
      `<div class="contractMul">契約報酬 💎×${mul.toFixed(2)}（上限×2.00）</div>`;
    ctr.querySelectorAll('[data-contract]').forEach(b=>b.onclick=()=>{ const id=b.dataset.contract;
      if(meta.contracts[id]) delete meta.contracts[id]; else meta.contracts[id]=1;
      saveMeta(); renderSelect(); }); }
  const chr=$('challengeRow');
  if(chr){ chr.innerHTML=['daily','weekly'].map(kind=>{ const def=challengeDef(kind);
      return `<button class="challengeBtn" data-challenge="${kind}" type="button">
        <b>${kind==='daily'?'📅 デイリー':'🗓️ ウィークリー'}</b>
        <small>${challengeText(def)}</small>
        <small>${def.done?'✅ 報酬受取済（再挑戦可）':`初クリア報酬 💎${def.reward}`}</small></button>`; }).join('');
    chr.querySelectorAll('[data-challenge]').forEach(b=>b.onclick=()=>{
      const def=challengeDef(b.dataset.challenge);
      startGame({stageId:def.stageId, charId:def.charId, mode:def.mode,
        contracts:{...def.contracts}, challenge:def}); }); }
  const rb2=$('recordBox');
  if(rb2){ const L=meta.life;
    rb2.innerHTML=`<div class="recGrid">
      <div>累計撃破<b>${L.kills}</b></div><div>ボス撃破<b>${L.bossKills}</b></div>
      <div>クリア<b>${L.clears}回</b></div><div>累計ソウル<b>💎${L.souls}</b></div>
      <div>通常ベスト<b>${modeBestText('normal')||'—'}</b></div>
      <div>短縮ベスト<b>${modeBestText('short')||'—'}</b></div>
      <div>ラッシュ最高<b>${modeBestText('rush')||'—'}</b></div>
      <div>実績<b>${Object.keys(meta.ach).length}/${ACHS.length}</b></div></div>`; }
  const bt=$('bestRecord'); if(bt) bt.textContent=bestText();
  renderContinue();
  const sl=$('seasonLine');
  if(sl){ const season=seasonDef(), el=ELEMENTS[season.elem];
    sl.textContent=`${season.month}月 ${season.name}：${el.icon}${el.name}属性が出やすい／クリアで称号「${season.title}」${meta.seasonTitles?.[season.key]?'（取得済）':''}`; }
  renderCollection();
}
function modeBestText(mode){
  try{ const r=globalThis.MiniGamePortalPlayerStore?.load()?.games?.['neon-survivor']?.records||{};
    if(mode==='rush') return r.bestRushKills?.value?`${r.bestRushKills.value}体撃破`:'';
    const v=r[mode==='short'?'bestTime_short':'bestTime']?.value;
    return v?fmt(v):''; }catch(_){ return ''; } }
/* スタート画面タブ（出撃/育成/記録/設定） */
function initStartTabs(){
  const tabs=document.querySelectorAll('.startTab');
  tabs.forEach(b=>b.onclick=()=>{ const t=b.dataset.tab;
    tabs.forEach(x=>x.classList.toggle('sel',x===b));
    document.querySelectorAll('.tabPanel').forEach(pn=>
      pn.classList.toggle('hidden',pn.dataset.panel!==t));
    if(t==='settings') renderSettingsTab();
    if(t==='grow') renderMeta();
    if(t==='record'){ renderSelect(); }
    disarm(); }); }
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
  renderUnlocks(); renderRunes(); renderPets(); renderMastery();
}

let S = null, raf = 0, lastT = 0, soundOn = meta.sound!==false, audio = null, bgmT = 0, bgmStep = 0, runGen = 0;
qualityLow = meta.quality==='low';
function beep(f, d=0.07, type='square', v=0.03, isBgm=false){ if(!soundOn) return;
  const vol=settingsReady?(isBgm?meta.settings.bgmVol:meta.settings.seVol):0.8;
  if(vol<=0) return; v*=vol/0.8;
  try{ audio ||= new (window.AudioContext||window.webkitAudioContext)();
  if(audio.state==='suspended') audio.resume(); const o=audio.createOscillator(), g=audio.createGain(); o.type=type; o.frequency.value=f; g.gain.setValueAtTime(v,audio.currentTime); g.gain.exponentialRampToValueAtTime(0.0001,audio.currentTime+d); o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime+d);}catch(_){} }
const BGM_NOTES = [220,0,261.6,0,329.6,0,261.6,0,196,0,246.9,0,293.7,0,246.9,0,174.6,0,220,0,261.6,0,220,0,164.8,0,196,0,246.9,0,0,0];
/* ステージ別: 移調（半音）とテンポ。氷結=高く速く、深淵=低く重く */
const BGM_STAGE = {neon:{semi:0,tempo:0.21,wave:'triangle'},
  frost:{semi:5,tempo:0.175,wave:'sine'}, abyss:{semi:-4,tempo:0.24,wave:'triangle'}};
function vibrate(ms){ if(meta.settings.vibe && navigator.vibrate &&
  navigator.userActivation?.hasBeenActive) try{ navigator.vibrate(ms); }catch(_){} }
/* ラン世代管理: 旧ランのタイマーが新ラン/ポーズに漏れない */
function later(fn, ms){ const gen=runGen, st=S;
  setTimeout(()=>{ if(gen===runGen && S===st) fn(); }, ms); }
function bgm(dt){ if(!soundOn || !S || S.mode!=='play') return; bgmT -= dt; if(bgmT>0) return;
  const bs=BGM_STAGE[S.stageId]||BGM_STAGE.neon, boss=!!S.boss;
  bgmT=bs.tempo*(boss?0.82:1);
  const mul=Math.pow(2,bs.semi/12), step=bgmStep++;
  const n=BGM_NOTES[step%BGM_NOTES.length];
  if(n) beep(n*mul,0.19,bs.wave,0.016,true);
  const ch=S.chapter||0;
  if(step%8===0) beep(55*mul,0.3,'sine',0.03,true);               /* 低音（常時） */
  if(ch>=3 && step%4===2) beep(82.4*mul,0.22,'sine',0.022,true);  /* 章進行レイヤー1: ベース刻み */
  if(ch>=6 && n && step%2===0) beep(n*2*mul,0.12,'sine',0.008,true); /* 章進行レイヤー2: 高音アルペジオ */
  if(boss && step%2===0) beep(49*mul,0.26,'sawtooth',0.02,true);  /* ボスレイヤー: 低い鼓動 */
  if(boss && S.boss.final && step%4===0) beep(65.4*mul,0.34,'sawtooth',0.024,true); }

function newState(cfg={}){
  const up = meta.up;
  const stageId=cfg.stageId||meta.selStage, charId=cfg.charId||meta.selChar;
  const runMode=MODES[cfg.mode]?cfg.mode:meta.mode;
  const contracts=cfg.contracts?{...cfg.contracts}:{...meta.contracts};
  const stage = STAGES[stageId], char = CHARS[charId];
  const maxHp = 100+(up.mhp||0)*12+(charId==='warden'?25:0);
  const diff=cfg.diff!==undefined?Math.max(0,Math.min(DIFFS.length-1,Math.floor(+cfg.diff)||0)):meta.diff;
  const rune=RUNES[cfg.rune!==undefined?cfg.rune:meta.selRune]
    ?(cfg.rune!==undefined?cfg.rune:meta.selRune):null;
  const petId=PETS[cfg.pet!==undefined?cfg.pet:meta.selPet]
    ?(cfg.pet!==undefined?cfg.pet:meta.selPet):null;
  const S0={ mode:'play', t:0, kills:0, level:1, xp:0, xpNext:5, pendingLevels:0, cleared:false, endless:false, recorded:false,
    stageId, charId, stage, diff, diffDef:DIFFS[diff], dmgTaken:0, rune,
    season:seasonDef(), masteryTier:masteryTier(charId), charPassiveCd:0, saveT:30,
    pet:petId?{id:petId,x:-52,y:34,face:1,atkT:1.2,lungeT:0,tx:0,ty:0}:null,
    _seenKinds:{}, _seenElites:{}, _choiceKind:null, _eventKind:null, _pendingEvent:null,
    runMode, timeMul:runMode==='short'?2:1, contracts, contractMul:contractMulOf(contracts),
    challenge:cfg.challenge||null,
    weaponSlots:WEAPON_SLOTS-(contracts.slot?1:0),
    rushIdx:0, rushKills:0, rushNextT:1.2,
    events:[], eventT:runMode==='rush'?1e9:70, eventSeq:0,
    floorZones:[], hazards:[], hazardT:5, mvx:0, mvy:0,
    px:0, py:0, hp:maxHp, maxHp, face:1, hurtCd:0, orbitA:0, laserA:0, walkT:0, moving:false,
    stats:{power:1+(up.matk||0)*0.05, speed:1+(up.mspd||0)*0.03, magnet:125+(up.mmag||0)*22, haste:1, area:charId==='warden'?1.15:1,
      regen:charId==='warden'?0.4:0, armor:0,
      crit:0.05+(charId==='ronin'?0.05:0), critdmg:1.6, lifesteal:0, dodge:0,
      xpgain:charId==='mage'?1.10:1, luck:0, duration:1, multi:0, knock:1, thorns:0, shieldCd:0, shieldMax:0,
      healup:1, greed:1, proj:1, growth:0},
    weapons:{[char.weapon]:1}, statLv:{}, evos:{}, cds:{},
    enemies:[], projs:[], gems:[], parts:[], texts:[], strikes:[], booms:[], zones:[], pickups:[], eprojs:[], turrets:[], wolves:[], chests:[],
    spawnAcc:0, chapter:-1, eliteT:40, bossIdx:0, pendingPattern:null, pendingBooms:[], finalWarned:false, finalSpawned:false, finalEnraged:false, clearT:0,
    patternDone:{}, pickupT:38, boss:null, shake:0, hitstop:0, combo:0, comboT:0, maxCombo:0,
    rerolls:2+(up.mreroll||0), revives:Math.min(1,up.mrevive||0), soulsEarned:0, eliteCount:0, bossKills:0, chestQueue:0, newAchs:[], prevBest:null,
    gemMergeT:0, lsUsed:0, lsSec:-1,
    pvx:0, pvy:0, lean:0, atkT:0, hurtVisT:0, shieldPopT:0, shieldHitT:0, shieldHitA:0, shieldDeployT:0, shieldWasReady:false,
    reviveT:0, dodgeT:0, thornT:0, thornA:0, droneFireT:0, levelPopAt:-9, trailT:0, ghosts:[], after:[] };
  /* ルーン効果 */
  if(rune==='reroll') S0.rerolls+=2;
  if(rune==='gem') S0.stats.xpgain*=1.20;
  if(rune==='swift'){ S0.stats.speed*=1.06; S0.stats.dodge+=0.03; }
  if(rune==='crit') S0.stats.crit+=0.08;
  if(rune==='heal'){ S0.stats.regen+=0.3; S0.stats.healup*=1.3; }
  if(rune==='shield'){ S0.stats.shieldMax=1; S0.stats.shieldCd=0; }
  return S0;
}
const keys = {}; let joy = null;
addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; if(e.key === 'Escape' && S && S.mode === 'play') pauseGame(); });
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
cv.addEventListener('pointerdown', e => { if(joy) return; if(audio && audio.state==='suspended') audio.resume();
  const mode=meta.settings.stickMode;
  const base=mode==='fixed'?fixedStickPos():{x:e.clientX,y:e.clientY};
  joy = {id:e.pointerId, sx:base.x, sy:base.y, dx:0, dy:0};
  showStick(joy.sx, joy.sy, 0, 0); try{cv.setPointerCapture(e.pointerId);}catch(_){} });
cv.addEventListener('pointermove', e => { if(!joy || e.pointerId !== joy.id) return;
  let dx = e.clientX - joy.sx, dy = e.clientY - joy.sy; const d = Math.hypot(dx, dy);
  if(meta.settings.stickMode==='follow' && d > 55){
    joy.sx += dx/d*(d-55); joy.sy += dy/d*(d-55);
    dx = e.clientX - joy.sx; dy = e.clientY - joy.sy; }
  const d2 = Math.hypot(dx, dy);
  if(d2 > 55){ dx = dx/d2*55; dy = dy/d2*55; }
  const sens=meta.settings.joySens;
  joy.dx = Math.max(-1,Math.min(1,dx/55*sens));
  joy.dy = Math.max(-1,Math.min(1,dy/55*sens));
  showStick(joy.sx, joy.sy, dx, dy); });
const endJoy = e => { if(joy && e.pointerId === joy.id){ joy = null; updateFixedStick(); } };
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
$('bestRecord').textContent = bestText(); renderMeta(); renderSelect(); initStartTabs();

let lastRunCfg=null;
function startGame(cfg={}){ runGen++; disarm(); loadFxAssets(); S = newState(cfg);
  if(!cfg.resume) clearRunSnapshot();
  if(cfg.resume) applySnapshot(cfg.resume);
  if(cfg.build){ const bp=cfg.build;
    S.weapons={}; for(const [id,lv] of Object.entries(bp.weapons)) S.weapons[id]=lv;
    if(!Object.keys(S.weapons).length) S.weapons[CHARS[S.charId].weapon]=1;
    for(const [id,lv] of Object.entries(bp.statLv))
      for(let i=1;i<=lv;i++) applyPick({type:'stat',id,lv:i});
    for(const id of bp.evos) S.evos[id]=1;
    S.level=bp.level; S.xp=0;
    S.xpNext=Math.round(6+S.level*3.6+Math.pow(S.level,1.55));
    S.hp=S.maxHp; }
  S._prevBestScore=meta.bests[bestKeyOf(S)]?.score||0;
  { const c=meta.collection;
    for(const [id,lv] of Object.entries(S.weapons)){
      c.weaponUse[id]=(c.weaponUse[id]||0)+1;
      c.weaponMaxLv[id]=Math.max(c.weaponMaxLv[id]||0,lv); }
    for(const id of Object.keys(S.evos)) c.evoGot[id]=1; }
  lastRunCfg={stageId:S.stageId, charId:S.charId, mode:S.runMode,
    contracts:{...S.contracts}, challenge:S.challenge,
    rune:S.rune, pet:S.pet?.id||null, diff:S.diff};
  try{ const g=globalThis.MiniGamePortalPlayerStore?.load()?.games?.['neon-survivor'];
    const tk=S.runMode==='short'?'bestTime_short':S.runMode==='rush'?'bestTime_rush':'bestTime';
    S.prevBest={time:g?.records?.[tk]?.value||0, level:g?.records?.bestLevel?.value||0}; }catch(_){ S.prevBest={time:0,level:0}; }
  if(S.runMode==='rush' && !cfg.resume && !cfg.build) grantRushBuild();
  refreshSynergy();
  $('startScreen').classList.add('hidden'); $('resultScreen').classList.add('hidden'); $('pauseScreen').classList.add('hidden'); $('levelScreen').classList.add('hidden'); $('dexScreen')?.classList.add('hidden'); $('hud').classList.remove('hidden');
  $('bossWrap').classList.add('hidden'); joy=null; $('stick').classList.add('hidden');
  if(cfg.resume && S.t>20){ for(let i=0;i<8;i++){ const a=i/8*TAU+rnd(-0.3,0.3), d=rnd(380,470);
      spawnEnemy(pickKind(),{x:S.px+Math.cos(a)*d,y:S.py+Math.sin(a)*d}); } }
  else for(let i=0;i<6;i++){ const a=i/6*TAU+rnd(-0.3,0.3), d=rnd(250,330);
    spawnEnemy(i<4?'slime':'imp',{x:S.px+Math.cos(a)*d,y:S.py+Math.sin(a)*d}); }
  if(cfg.resume) saveRunSnapshot();
  updateHud(true); updateWeaponIcons(); updateFixedStick();
  lastT = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  S.chapter=0;
  banner(cfg.resume?`▶ 続きから再開！ ${fmt(S.t)}・Lv${S.level}`
    : cfg.build?'📋 ビルド再現ラン！'
    : S.challenge?`${S.challenge.kind==='daily'?'📅 デイリー':'🗓️ ウィークリー'}挑戦！`
    : S.runMode==='rush'?`👹 ボスラッシュ！${RUSH_GOAL}体撃破でクリア`
    : S.runMode==='short'?'⏱️ 短縮モード：最終ボスは4:30！'
    : CHAPTERS[0].name);
  if(Object.keys(S.contracts).length)
    later(()=>banner(`📜 契約 ${Object.keys(S.contracts).length}件・報酬💎×${S.contractMul.toFixed(2)}`),2300);
  /* 祭壇/商人の選択中に中断していたら、その選択を開き直す */
  if(cfg.resume && S._pendingEvent){ const kind=S._pendingEvent; S._pendingEvent=null;
    triggerEvent({kind,x:S.px,y:S.py}); }
  if(!meta.seenHint.move){ showHint('👆 ドラッグで移動！攻撃は自動だよ'); } }
/* ボスラッシュ開始時ビルド付与: 初期武器Lv3＋武器2種Lv2＋パッシブ3種Lv2、Lv10相当 */
function grantRushBuild(){
  const charW=CHARS[S.charId].weapon;
  S.weapons[charW]=3;
  const wpool=Object.keys(WEAPONS).filter(id=>id!==charW && weaponUnlocked(id));
  for(let i=0;i<2 && wpool.length;i++)
    S.weapons[wpool.splice(Math.floor(Math.random()*wpool.length),1)[0]]=2;
  const ppool=Object.keys(STATS).filter(id=>id!=='revive');
  for(let i=0;i<3 && ppool.length;i++){ const id=ppool.splice(Math.floor(Math.random()*ppool.length),1)[0];
    applyPick({type:'stat',id,lv:1}); applyPick({type:'stat',id,lv:2}); }
  S.level=10; S.xpNext=Math.round(6+S.level*3.6+Math.pow(S.level,1.55));
  updateWeaponIcons(); }
let hintTimer=0;
function showHint(txt){ const h=$('hint'); if(!h) return; h.textContent=txt; h.classList.remove('hidden');
  clearTimeout(hintTimer); const gen=runGen;
  hintTimer=setTimeout(()=>{ if(gen===runGen) h.classList.add('hidden'); }, 4200); }
function hideHint(){ $('hint')?.classList.add('hidden'); clearTimeout(hintTimer); }
function pauseGame(){ if(!S || S.mode !== 'play' || S.clearT>0) return; /* クリア余韻中は結果画面まで進める */
  S.mode = 'pause'; needsDraw=true;
  saveRunSnapshot(); renderSettings(); $('buildList').innerHTML = buildHtml();
  $('pauseScreen').classList.remove('hidden'); }
function evoForWeapon(id){ return Object.entries(EVOS).find(([,ev])=>ev.base===id); }
function recipeText(weaponId){ const f=evoForWeapon(weaponId); if(!f) return '';
  const [eid,ev]=f; if(S.evos[eid]) return `🌟 ${ev.name} 進化済み`;
  const wlv=S.weapons[weaponId]||0, plv=S.statLv[ev.need]||0;
  return `進化「${ev.name.replace('進化：','')}」：武器Lv5（${wlv}）＋${STATS[ev.need].name}Lv3（${plv}）`; }
function buildHtml(compact=false){
  const wEntries=Object.entries(S.weapons), sEntries=Object.entries(S.statLv);
  let h=`<div class="slotHead">武器 ${wEntries.length}/${S.weaponSlots}</div>`;
  h+=wEntries.map(([k,v])=>{ const r=compact?'':recipeText(k);
    return `${iconHtml(WICON[k],WEAPONS[k].icon)} ${WEAPONS[k].name} Lv${v}`+(r?`<br><span class="recipe">　${r}</span>`:''); }).join(compact?' ／ ':'<br>');
  const ev=Object.keys(S.evos);
  if(ev.length) h+=`<div class="slotHead">進化 ${ev.length}種</div>`+ev.map(k=>`${iconHtml(EICON[k],EVOS[k].icon)} ${EVOS[k].name}`).join('<br>');
  const syn=Object.entries(elementCounts(S.weapons,S.statLv)).filter(([,n])=>n>=2);
  if(syn.length) h+=`<div class="slotHead">属性シナジー</div>`+syn.map(([k,n])=>{
    const e=ELEMENTS[k]; return `${e.icon}${e.name} ${n}/5${n>=5?'（大 与ダメ+25%）':n>=3?'（小 与ダメ+10%）':''}`; }).join(' ／ ');
  const cks=Object.keys(S.contracts||{});
  if(cks.length) h+=`<div class="slotHead">契約（報酬💎×${S.contractMul.toFixed(2)}）</div>`+
    cks.map(k=>`${iconHtml(CICON[k],CONTRACTS[k].icon)}${CONTRACTS[k].name}`).join(' ／ ');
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
$('startBtn').onclick = () => startGame();
$('retryBtn').onclick = () => startGame(lastRunCfg||{});
$('resumeBtn').onclick = () => { if(!S || S.mode!=='pause') return; $('pauseScreen').classList.add('hidden'); S.mode = 'play'; updateFixedStick(); lastT = performance.now(); };
$('pauseBtn').onclick = pauseGame;
const QUALITY_LABEL={high:'高',mid:'中',low:'軽量',auto:'自動',custom:'カスタム'};
function renderSettings(){ $('soundBtn').textContent = soundOn ? '🔊 サウンド ON' : '🔇 サウンド OFF';
  const vb=$('vibeBtn');
  if(vb){ vb.classList.toggle('hidden',!('vibrate' in navigator));
    vb.textContent = meta.settings.vibe ? '📳 振動 ON' : '📴 振動 OFF'; }
  const qb=$('qualityBtn');
  if(qb) qb.textContent = '🎨 画質 '+(QUALITY_LABEL[meta.settings.quality]||'高'); }
$('soundBtn').onclick = () => { soundOn = !soundOn; meta.sound=soundOn; saveMeta(); renderSettings(); if(soundOn) beep(880,0.1,'triangle',0.04); };
if($('vibeBtn')) $('vibeBtn').onclick = () => { meta.settings.vibe=!meta.settings.vibe; saveMeta(); applySettings(); vibrate(30); };
if($('qualityBtn')) $('qualityBtn').onclick = () => {
  const order=['high','mid','low','auto'];
  const cur=order.includes(meta.settings.quality)?meta.settings.quality:'high';
  const next=order[(order.indexOf(cur)+1)%order.length];
  meta.settings.quality=next; Object.assign(meta.settings,QUALITY_PRESETS[next]);
  autoQLevel=0; saveMeta(); applySettings(); banner('🎨 画質 '+QUALITY_LABEL[next]); };
applySettings();
const toStart = () => { recordRun(); clearRunSnapshot(); runGen++; S = null; joy=null; $('stick').classList.add('hidden');
  for(const k of Object.keys(keys)) keys[k]=false; hideHint(); disarm();
  cancelAnimationFrame(raf); $('hud').classList.add('hidden'); $('bossWrap').classList.add('hidden');
  $('pauseScreen').classList.add('hidden'); $('resultScreen').classList.add('hidden'); $('levelScreen').classList.add('hidden');
  $('startScreen').classList.remove('hidden'); $('bestRecord').textContent = bestText(); renderMeta(); renderSelect(); drawBackdrop(); };
$('quitBtn').onclick = toStart; $('backBtn').onclick = toStart;
$('endlessBtn').onclick = () => { if(!S || S.mode!=='result' || !S.cleared) return;
  $('resultScreen').classList.add('hidden'); clearRunSnapshot();
  S.endless = true; S.mode = 'play'; S.recorded = false;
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
  /* 差分は負にしない（壊れた中断データの _rec で累計が減らないように） */
  const dT=Math.max(0,S.t-(+prev.t||0)), dKills=Math.max(0,S.kills-(+prev.kills||0)),
    dElite=Math.max(0,S.eliteCount-(+prev.eliteCount||0)),
    dBoss=Math.max(0,S.bossKills-(+prev.bossKills||0));
  const clearBonus = (S.cleared && !prev.clearCounted) ? 120 : 0;
  const soulMul = S.stats.greed * (1+S.stats.luck*0.1) * S.stage.soulMul * S.diffDef.soul
    * S.contractMul * (S.runMode==='short'?1.6:S.runMode==='rush'?1.2:1)
    * (S.rune==='soul'?1.15:1);
  let earned = Math.round((dT/5 + dKills*0.05 + dElite*8 + dBoss*25 + clearBonus) * soulMul);
  if(!Number.isFinite(earned)) earned=0;
  earned=Math.max(0,Math.min(100000,earned));
  const firstRecord = !S._rec;
  S._rec = {t:S.t, kills:S.kills, eliteCount:S.eliteCount, bossKills:S.bossKills, clearCounted:prev.clearCounted||S.cleared};
  S.soulsEarned += earned; meta.souls += earned;
  meta.life.kills += dKills;
  meta.life.bossKills += dBoss;
  meta.life.souls += earned;
  if(firstRecord){ const m=meta.mastery[S.charId]||(meta.mastery[S.charId]={clears:0,runs:0,kills:0});
    m.runs++; }
  { const m=meta.mastery[S.charId]||(meta.mastery[S.charId]={clears:0,runs:0,kills:0});
    m.kills+=dKills; }
  if(clearBonus){ meta.life.clears++;
    const m=meta.mastery[S.charId]||(meta.mastery[S.charId]={clears:0,runs:0,kills:0});
    m.clears++;
    if(S.runMode==='rush') meta.life.rushWins=(meta.life.rushWins||0)+1;
    if(S.runMode!=='rush'){ meta.life.stageClears[S.stageId]=1;
      const mk=`${S.stageId}|${S.charId}|${S.diff}`;
      meta.collection.clearMatrix[mk]=(meta.collection.clearMatrix[mk]||0)+1;
      if(S.diff>meta.life.maxClearDiff) meta.life.maxClearDiff=S.diff; } }
  /* デイリー/ウィークリー報酬は初回クリアのみ（再挑戦可） */
  if(S.challenge && S.cleared && meta.challengeDone[S.challenge.kind]!==S.challenge.key){
    meta.challengeDone[S.challenge.kind]=S.challenge.key;
    const reward=Math.max(0,Math.min(1000,Math.floor(+S.challenge.reward)||0));
    meta.souls+=reward; S.soulsEarned+=reward;
    meta.life.souls+=reward; S.challengeReward=reward; }
  checkAchievements(); saveMeta();
  const store = globalThis.MiniGamePortalPlayerStore; if(!store?.recordPlay) return;
  const mutate = g => { const rv = (k) => store.recordValue(g, k);
    store.setRecord(g, 'bestTime', '最高生存時間（秒）', Math.max(rv('bestTime'), S.runMode==='normal'?Math.floor(S.t):0), 'number');
    if(S.runMode==='short') store.setRecord(g, 'bestTime_short', '短縮モード最高生存時間（秒）', Math.max(rv('bestTime_short'), Math.floor(S.t)), 'number');
    if(S.runMode==='rush'){ store.setRecord(g, 'bestTime_rush', 'ボスラッシュ最高生存時間（秒）', Math.max(rv('bestTime_rush'), Math.floor(S.t)), 'number');
      store.setRecord(g, 'bestRushKills', 'ボスラッシュ最高撃破数', Math.max(rv('bestRushKills'), S.rushKills), 'number'); }
    store.setRecord(g, 'bestLevel', '最高レベル', Math.max(rv('bestLevel'), S.level), 'number');
    store.setRecord(g, 'totalKills', '総撃破数', rv('totalKills') + dKills, 'number');
    store.setRecord(g, 'clearCount', 'クリア回数', rv('clearCount') + (clearBonus?1:0), 'number');
    store.setRecord(g, 'bestEvos', '最大進化数', Math.max(rv('bestEvos'), Object.keys(S.evos).length), 'number');
    store.setRecord(g, 'totalBossKills', '総ボス撃破数', rv('totalBossKills') + dBoss, 'number');
    store.setRecord(g, 'bestCombo', '最大コンボ', Math.max(rv('bestCombo'), S.maxCombo), 'number');
    store.setRecord(g, 'totalTime', '総プレイ時間（秒）', rv('totalTime') + Math.floor(dT), 'number');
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
  const base = ETYPES[kind]; const mins = effSec()/60;
  const late = Math.max(0, mins-7);
  const hpMul = (1 + mins*0.34 + Math.pow(mins,1.7)*0.045 + late*0.14) * S.stage.hpMul * S.diffDef.hp;
  const p = opts.x!==undefined ? {x:opts.x,y:opts.y} : spawnPos();
  const e = { kind, art:base.art||kind, tint:base.tint||0, x:p.x, y:p.y, hp:base.hp*hpMul, maxHp:base.hp*hpMul,
    spd:base.spd*rnd(0.9,1.15)*(1+mins*0.015+late*0.02)*(S.contracts.swift?1.2:1), dmg:base.dmg*(1+mins*0.07+late*0.07)*S.stage.dmgMul*S.diffDef.dmg, r:base.r, xp:Math.round(base.xp*S.stage.xpMul), size:base.size,
    elite:false, boss:false, flash:0, touchCd:0, wob:Math.random()*6.28, kx:0, ky:0,
    slowT:0, slowF:1, burnT:0, burnDps:0, poisonT:0, poisonDps:0, frozenT:0, beh:base.beh||null, behT:rnd(1,2.5), state:0, shieldHp:0, bornT:S.t, squashT:0, enterT:0 };
  if(!S._seenKinds[kind]){ S._seenKinds[kind]=1;
    meta.collection.enemySeen[kind]=(meta.collection.enemySeen[kind]||0)+1; }
  S.enemies.push(e); return e;
}
function spawnElite(def, boss=false, final=false, opts={}){
  /* ラッシュは仮想経過分でHPを決める（開始時ビルドでも歯応えが出る専用倍率） */
  const mins = S.runMode==='rush' ? 2.5+S.rushIdx*0.8 : effSec()/60;
  const rushHpMul = S.runMode==='rush' ? 0.8+S.rushIdx*0.16 : 1;
  const baseHp = (260 + mins*110 + Math.pow(mins,1.8)*14) * S.diffDef.hp * rushHpMul * (opts.hpMul||1);
  /* ボスHP: 後半ほど相対的に弱くならないよう時間で引き上げ（撃破30〜45秒目安） */
  const bossTimeMul = 1 + Math.max(0, mins-3)*0.38;
  const bossHp = (900 + mins*420) * (def.hp/2) * bossTimeMul * S.diffDef.hp * rushHpMul * (opts.hpMul||1);
  const p = opts.x!==undefined ? {x:opts.x,y:opts.y} : spawnPos();
  const name = final ? S.stage.finalName : def.name;
  const tint = final ? S.stage.finalTint : (def.tint||0);
  const e = { kind:def.art, art:def.art, defId:def.id, name, beh:def.beh, tint,
    x:p.x, y:p.y, hp:(boss?bossHp:baseHp*def.hp)*S.stage.hpMul, maxHp:(boss?bossHp:baseHp*def.hp)*S.stage.hpMul,
    spd:58*def.spd*(final?1.05:1)*(S.contracts.swift?1.2:1), dmg:(10+mins*1.2)*(0.7+def.dmg*0.3)*(final?1.35:boss?1.25:1)*S.stage.dmgMul*S.diffDef.dmg, r:34*def.scale*(boss?1.35:1)*(final?1.0:1),
    xp:final?300:boss?160:40, size:104*def.scale*(boss?1.35:1)*(final?1.0:1), elite:!boss, boss, final, flash:0, touchCd:0,
    wob:Math.random()*6.28, kx:0, ky:0, slowT:0, slowF:1, burnT:0, burnDps:0, poisonT:0, poisonDps:0, frozenT:0,
    behT:2, state:0, vx:0, vy:0, bornT:S.t, squashT:0, enterT:0.9, phase:0,
    shieldHp:def.beh==='shield' ? baseHp*def.hp*0.45*S.stage.hpMul : 0, shieldMaxHp:def.beh==='shield' ? baseHp*def.hp*0.45*S.stage.hpMul : 0,
    guardian:!!opts.guardian };
  if(!S._seenElites[def.id]){ S._seenElites[def.id]=1;
    meta.collection.eliteSeen[def.id]=(meta.collection.eliteSeen[def.id]||0)+1; }
  S.enemies.push(e); if(!boss) S.eliteCount++;
  banner(final ? `⚠ 最終ボス「${name}」出現！倒せばクリア！` : boss ? `⚠ ボス「${name}」出現！` : `⚠ エリート「${name}」接近！`, true);
  beep(boss?110:196, 0.45, 'sawtooth', 0.05); S.shake = Math.max(S.shake, boss?9:5); vibrate(boss?60:25);
  if(boss){ S.boss = e; $('bossName').textContent = '👹 ' + name; $('bossWrap').classList.remove('hidden');
    try{ $('bossWrap').animate([{transform:'translateY(-26px) scale(0.9)',opacity:0},{transform:'translateY(0) scale(1)',opacity:1}],{duration:480,easing:'cubic-bezier(.2,1.4,.4,1)'}); }catch(_){} }
  return e;
}
function spawnFinalBoss(){ const def = ELITES.find(d=>d.id===S.stage.finalId) || ELITES[ELITES.length-1];
  S.finalSpawned = true; return spawnElite(def, true, true); }
function elitePool(boss=false){ const et=S.runMode==='rush'?9999:effSec();
  return ELITES.filter(d => et >= d.from && !!d.boss === boss && d.id!=='finalboss'); }
function pickKind(){ const kinds=['slime','imp','bat','skeleton','ogre','archer','aegis','splitter','medic'];
  const et=effSec();
  const useMod=et>=120; /* 序盤はステージ補正で重装敵を出さない */
  const mix=chapterAt(et).mix.map((w,i)=>Math.max(0, w+(useMod?(S.stage.mixMod[kinds[i]]||0):0)));
  if(et<180) mix[4]=0;
  if(et<60) mix[3]=0;
  let total=0; for(const w of mix) total+=w;
  let r=Math.random()*total;
  for(let i=0;i<kinds.length;i++){ r-=mix[i]; if(r<=0) return kinds[i]; }
  return 'slime'; }
function nearest(x, y, maxD2=1e18, exclude=null){ let best=null, bd=maxD2;
  for(const e of S.enemies){ if(e.dead || e===exclude) continue; const d=(e.x-x)**2+(e.y-y)**2; if(d<bd){bd=d;best=e;} } return best; }
/* 粒子プール: 生成/破棄の繰り返しを避け、上限は画質設定（FPS自動調整含む）に連動 */
const partPool = [];
const maxParts = () => Math.round(320*particleFactor())+40;
function spawnPart(x,y,vx,vy,t,c,r){
  if(S.parts.length>=maxParts()) return;
  const pt = partPool.pop() || {};
  pt.x=x; pt.y=y; pt.vx=vx; pt.vy=vy; pt.t=t; pt.max=t; pt.c=c; pt.r=r||3.4;
  S.parts.push(pt); }
function burst(x,y,c,n=8,sp=220){ n=Math.round(n*particleFactor());
  for(let i=0;i<n;i++){ const a=Math.random()*TAU;
    spawnPart(x,y,Math.cos(a)*rnd(40,sp),Math.sin(a)*rnd(40,sp),rnd(0.25,0.55),c); } }
function heal(v){ if(S.contracts.noheal) return; /* 断食の契約: 回復なし */
  S.hp = Math.min(S.maxHp, S.hp + v*S.stats.healup);
  if(S.parts && (v>2 || Math.random()<0.08))
    spawnPart(S.px+rnd(-20,20),S.py+rnd(-6,20),rnd(-12,12),rnd(-70,-44),0.55,'#69f0ae',3); }

function damage(e, dmg, kx=0, ky=0, opts={}){
  if(!e || e.dead) return;
  if(e.beh==='aegis' && (kx||ky)){ /* 前面シールド: プレイヤー側からの攻撃を8割軽減 */
    const fx=S.px-e.x, fy=S.py-e.y, fd=Math.hypot(fx,fy)||1, kd=Math.hypot(kx,ky)||1;
    if((kx/kd)*(fx/fd)+(ky/kd)*(fy/fd) < -0.45){ dmg*=0.2;
      if(S.texts.length<32 && Math.random()<0.3)
        S.texts.push({x:e.x,y:e.y-e.r-8,v:'🛡',t:0.4,c:'#80d8ff',big:false}); } }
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
  if(meta.settings.dmgNum){
    const dv=Math.max(1,Math.round(dmg));
    if(meta.settings.dmgMerge && e._dmgText && e._dmgText.t>0.18){
      e._dmgText.v+=dv; e._dmgText.t=crit?0.75:0.55;
      e._dmgText.x=e.x; e._dmgText.y=e.y-e.r-6;
      if(crit){ e._dmgText.big=true; e._dmgText.c='#ffd740'; } }
    else if(S.texts.length < (S.chapter>=7 ? 20 : 32)){
      const tx={x:e.x+rnd(-10,10), y:e.y-e.r-6, v:dv, t:crit?0.75:0.55, age:0,
        c:crit?'#ffd740':'#fff', big:crit};
      S.texts.push(tx); e._dmgText=tx; } }
  if(crit){ S.hitstop = Math.max(S.hitstop, 0.028);
    /* 浪人固有: 会心時に斬撃波（マスタリーで強化） */
    if(S.charId==='ronin' && S.charPassiveCd<=0 && !e.dead){
      S.charPassiveCd=Math.max(0.6,1.2-S.masteryTier*0.12);
      const a=Math.atan2(e.y-S.py,e.x-S.px);
      S.projs.push({kind:'wave',x:S.px,y:S.py,vx:Math.cos(a)*470,vy:Math.sin(a)*470,
        dmg:(26+S.level*2)*(1+S.masteryTier*0.25)*S.stats.power,r:24,t:0.85,pierce:99});
      beep(280,0.1,'sawtooth',0.02); } }
  if(e.hp <= 0 && !e.dead){ e.dead = true; S.kills++; S.combo++; S.comboT = 2.2; S.maxCombo = Math.max(S.maxCombo, S.combo);
    if(e.elite||e.boss){ if(e.defId) meta.collection.eliteKills[e.defId]=(meta.collection.eliteKills[e.defId]||0)+1; }
    else if(ETYPES[e.kind]) meta.collection.enemyKills[e.kind]=(meta.collection.enemyKills[e.kind]||0)+1;
    if(S.ghosts && S.ghosts.length<36) S.ghosts.push({art:e.art, tint:e.tint||0, x:e.x, y:e.y, size:e.size,
      t:0.34, max:0.34, face:S.px>=e.x?1:-1, elite:!!(e.elite||e.boss)});
    burst(e.x, e.y, e.elite||e.boss ? '#ffd740' : '#b388ff', e.elite||e.boss?26:7, e.elite||e.boss?340:220);
    const isFinalClear = e.final && !S.endless;
    if(isFinalClear){ /* 爆発ダメージより先にクリア確定（同時死でGAME OVERにしない） */
      S.cleared = true; S.clearT = 1.6; S.hurtCd = 999; }
    if(e.beh==='split' && !opts.noSplit){ const normal=!e.elite&&!e.boss;
      const n = e.boss?5:normal?2:3;
      for(let i=0;i<n;i++){ const c = spawnEnemy('slime',{x:e.x+rnd(-40,40),y:e.y+rnd(-40,40)});
        c.hp = c.maxHp = normal?e.maxHp*0.35:e.maxHp*0.06;
        c.size = normal?36:58; c.r = normal?15:26; c.xp = normal?1:4; c.art = e.art; c.tint = e.tint; } }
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
      S.chests.push({x:e.x, y:e.y, boss:e.boss, t:0});
      if(e.guardian) S.chests.push({x:e.x+44, y:e.y+20, boss:true, t:0}); /* 宝箱守護者は宝箱2個 */
      S.hitstop = Math.max(S.hitstop, 0.07); S.shake = Math.max(S.shake,6);
      if(S.runMode==='rush'){ S.rushKills++; S.rushNextT=S.t+2.2;
        if(S.rushKills>=RUSH_GOAL && !S.cleared){ S.cleared=true; S.clearT=1.6; S.hurtCd=999;
          banner(`🎉 ボスラッシュ ${RUSH_GOAL}体撃破クリア！`); } } }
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
  if(S.stats.shieldMax>0 && S.stats.shieldCd<=0){
    S.stats.shieldCd = (16 - (S.statLv.shield||0)*2)
      *(S.charId==='warden'?Math.max(0.45,0.7-S.masteryTier*0.05):1);
    S.hurtCd = 0.6; S.shieldPopT = 0.5;
    /* 衝撃点（攻撃してきた方向）を記録し、そこから波紋を広げる */
    S.shieldHitA = (sx!==undefined) ? Math.atan2(sy-S.py, sx-S.px) : rnd(0,TAU); S.shieldHitT = 0.55;
    const ix=S.px+Math.cos(S.shieldHitA)*46, iy=S.py+Math.sin(S.shieldHitA)*46;
    burst(ix,iy,'#aee9ff',16,240); beep(740,0.15,'sine',0.04); return; }
  S.hurtCd = 0.45; S.hurtVisT = 0.34; const real = Math.max(1, dmg - S.stats.armor)*(S.contracts.frail?2:1); /* 脆弱の契約: 被ダメ2倍 */ S.hp -= real; S.dmgTaken=(S.dmgTaken||0)+real; S.shake = Math.max(S.shake,6); vibrate(35);
  S.combo = 0; beep(140,0.15,'sawtooth',0.045); burst(S.px,S.py,'#ff5252',8,180);
  if(S.hp <= 0) handleDeath();
}
function gainXp(v){ S.xp += v * S.stats.xpgain
    * (S.runMode==='short'?1.7:S.runMode==='rush'?1.3:1)
    * (1+(S.contractMul-1)*0.5); /* 短縮は経験値圧縮、契約は経験値にも半分効く */
  while(S.xp >= S.xpNext){ S.xp -= S.xpNext; S.level++; S.pendingLevels++;
    if(S.stats.growth>0) S.stats.power *= Math.pow(1.015, S.stats.growth);
    S.xpNext = Math.round(6 + S.level*3.6 + Math.pow(S.level,1.55)); } }
function dropPickup(x,y){ const kinds = S.contracts.noheal
    ? ['magnet','bomb','haste'] : ['heal','magnet','bomb','haste'];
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
    const sm = synergyMulFor((S.synCounts||{})[WEAPON_ELEMENT[id]]||0); /* 属性シナジー */
    if(id==='orbit'){ S.orbitA += dt*(2.2+lv*0.25); const n=1+lv+(ev?2:0), rad=74*st.area;
      for(let i=0;i<n;i++){ const a=S.orbitA+i/n*TAU, bx=S.px+Math.cos(a)*rad, by=S.py+Math.sin(a)*rad;
        for(const e of S.enemies){ if(!e.dead && (e.orbitCd||0)<=0 && Math.hypot(e.x-bx,e.y-by)<e.r+20){
          e.orbitCd=0.45; if(ev){ e.burnT=2; e.burnDps=14*st.power*sm; }
          damage(e,(14+lv*9)*(ev?1.6:1)*st.power*sm,Math.cos(a)*16,Math.sin(a)*16); } } }
      continue; }
    if(id==='aura'){ const rad=(78+lv*13)*st.area*(ev?1.35:1);
      for(const e of S.enemies) if(!e.dead && Math.hypot(e.x-S.px,e.y-S.py)<rad+e.r) damage(e,(10+lv*8)*(ev?1.7:1)*st.power*sm*dt,0,0,{noCrit:true});
      if(ev) heal(1.6*dt);
      continue; }
    if(id==='laser'){ S.laserA += dt*(0.9+lv*0.16)*(ev?1.5:1); const n=1+Math.floor(lv/2)+(ev?1:0), len=340*st.area;
      for(let i=0;i<n;i++){ const a=S.laserA+i/n*TAU;
        for(const e of S.enemies){ if(e.dead) continue;
          const dx=e.x-S.px, dy=e.y-S.py, along=dx*Math.cos(a)+dy*Math.sin(a), perp=Math.abs(-dx*Math.sin(a)+dy*Math.cos(a));
          if(along>0 && along<len && perp<e.r+16) damage(e,(30+lv*20)*(ev?1.6:1)*st.power*sm*dt,0,0,{noCrit:true}); } }
      continue; }
    if(id==='drone'){ const n=1+Math.floor((lv-1)/2)+(ev?2:0);
      S.droneT=(S.droneT||0)-dt;
      if(S.droneT<=0){ S.droneT=(ev?0.38:0.55)*st.haste; S.droneFireT=0.18;
        for(let i=0;i<n;i++){ const side=i%2?1:-1, row=Math.floor(i/2);
          const dx=S.px-S.face*(48+row*38)-S.pvx*0.16, dy=S.py-46+side*(row?42:0)-S.pvy*0.12;
          const tgt=nearest(dx,dy,460**2); if(!tgt) continue;
          const ang=Math.atan2(tgt.y-dy,tgt.x-dx);
          S.projs.push({kind:'bolt',src:'drone',x:dx,y:dy,vx:Math.cos(ang)*560*st.proj,vy:Math.sin(ang)*560*st.proj,dmg:(9+lv*6)*(ev?1.4:1)*st.power*sm,r:8,t:1.0,pierce:0,c:'#69f0ae'}); } }
      continue; }
    if(id==='wolf'){ const want=(ev?2:1)+(lv>=4?1:0);
      while(S.wolves.length<want) S.wolves.push({x:S.px+rnd(-30,30),y:S.py+rnd(-30,30),atkT:0,face:1});
      for(const w of S.wolves){ const tgt=nearest(w.x,w.y,700**2) || {x:S.px+50,y:S.py};
        const dx=tgt.x-w.x, dy=tgt.y-w.y, d=Math.hypot(dx,dy)||1, sp=300*st.speed*(ev?1.2:1);
        if(d>26){ w.x+=dx/d*sp*dt; w.y+=dy/d*sp*dt; w.face=dx>0?1:-1; }
        w.atkT-=dt;
        w.lungeT=Math.max(0,(w.lungeT||0)-dt);
        if(tgt.hp!==undefined && d<52 && w.atkT<=0){ w.atkT=0.5; w.lungeT=0.22; damage(tgt,(15+lv*10)*(ev?1.6:1)*st.power*sm,dx/d*20,dy/d*20); burst(tgt.x,tgt.y,'#80d8ff',4,140); } }
      continue; }
    if(S.cds[id] > 0) continue;
    const cd = (WEAPONS[id]?.cd||1) * st.haste;
    const tgt = nearest(S.px,S.py,620**2);
    switch(id){
      case 'bolt': { if(!tgt) continue; S.cds[id]=cd*(1-0.06*(lv-1))*(ev?0.75:1);
        const n=(lv>=4?2:1)+(ev?2:0)+extraProj();
        for(let i=0;i<n;i++){ const a=Math.atan2(tgt.y-S.py,tgt.x-S.px)+(i-(n-1)/2)*0.16;
          S.projs.push({kind:'bolt',ev,x:S.px,y:S.py,vx:Math.cos(a)*540*st.proj,vy:Math.sin(a)*540*st.proj,dmg:(12+lv*7)*(ev?1.3:1)*st.power*sm,r:9,t:1.15*st.proj,pierce:lv>=5||ev?2:0}); }
        beep(660,0.05,'square',0.01); break; }
      case 'blade': { const near=nearest(S.px,S.py,260**2); if(!near) continue; S.cds[id]=cd*(ev?0.7:1);
        const a=Math.atan2(near.y-S.py,near.x-S.px), rad=(100+lv*15)*st.area*(ev?1.5:1);
        S.strikes.push({kind:'slash',x:S.px,y:S.py,a,rad,t:0.18,full:ev});
        for(const e of [...S.enemies]){ const d=Math.hypot(e.x-S.px,e.y-S.py);
          let da=Math.abs(((Math.atan2(e.y-S.py,e.x-S.px)-a+Math.PI*3)%TAU)-Math.PI);
          if(d<rad+e.r && (ev || da<1.15)) damage(e,(22+lv*15)*(ev?1.7:1)*st.power*sm,Math.cos(a)*20,Math.sin(a)*20); }
        beep(320,0.08,'sawtooth',0.018); break; }
      case 'thunder': { if(!S.enemies.length) continue; S.cds[id]=cd*(ev?0.7:1);
        const n=lv+(ev?2:0);
        for(let i=0;i<n;i++){ const e=pickAlive(); if(!e) continue;
          S.strikes.push({kind:'bolt2',ev,x:e.x,y:e.y,t:0.22});
          aoe(e.x,e.y,46*st.area,(20+lv*12)*(ev?1.35:1)*st.power*sm,6); }
        beep(1200,0.1,'sawtooth',0.022); break; }
      case 'bomb': { if(!tgt) continue; S.cds[id]=cd;
        const n=1+Math.floor(lv/3)+extraProj();
        for(let i=0;i<n;i++){ const t2=i?(pickAlive()||tgt):tgt; if(!t2) continue;
          S.projs.push({kind:'bomb',x:S.px,y:S.py-10,tx:t2.x+rnd(-24,24),ty:t2.y+rnd(-24,24),t:0,fly:0.75,
            dmg:(34+lv*22)*(ev?1.7:1)*st.power*sm,rad:(74+lv*12)*st.area*(ev?1.4:1),chain:ev?2:0}); } break; }
      case 'missile': { if(!S.enemies.length) continue; S.cds[id]=cd;
        const n=lv*(ev?2:1)+extraProj();
        for(let i=0;i<n;i++) S.projs.push({kind:'missile',ev,x:S.px,y:S.py,vx:rnd(-140,140),vy:-280,dmg:(16+lv*10)*st.power*sm,r:10,t:3.2,rad:42*st.area});
        beep(440,0.08,'triangle',0.018); break; }
      case 'boomer': { if(!tgt) continue; S.cds[id]=cd*(ev?0.7:1);
        const n=1+Math.floor(lv/2)+(ev?2:0)+extraProj();
        for(let i=0;i<n;i++){ const a=Math.atan2(tgt.y-S.py,tgt.x-S.px)+(i-(n-1)/2)*0.35;
          S.projs.push({kind:'boomer',ev,x:S.px,y:S.py,vx:Math.cos(a)*470*st.proj,vy:Math.sin(a)*470*st.proj,dmg:(20+lv*14)*(ev?1.4:1)*st.power*sm,r:14,t:1.5,pierce:99,phase:0}); }
        break; }
      case 'chain': { if(!tgt) continue; S.cds[id]=cd*(ev?0.8:1);
        let cur=tgt, from={x:S.px,y:S.py}; const jumps=3+lv+(ev?4:0), hit=new Set();
        for(let i=0;i<jumps && cur;i++){ S.strikes.push({kind:'chain',x:from.x,y:from.y,x2:cur.x,y2:cur.y,t:0.18});
          hit.add(cur); damage(cur,(17+lv*11)*(ev?1.5:1)*st.power*sm*Math.pow(ev?1:0.85,i));
          from=cur; cur=null; { let bd=240**2;
          for(const e of S.enemies){ if(e.dead||hit.has(e)) continue;
            const d=(e.x-from.x)**2+(e.y-from.y)**2; if(d<bd){ bd=d; cur=e; } } } }
        beep(1500,0.09,'sawtooth',0.02); break; }
      case 'poison': { S.cds[id]=cd;
        S.zones.push({kind:'poison',ev,x:S.px+rnd(-50,50),y:S.py+rnd(-50,50),rad:(72+lv*13)*st.area*(ev?1.55:1),t:4.5*st.duration*(ev?1.4:1),dps:(20+lv*14)*(ev?1.7:1)*st.power*sm});
        break; }
      case 'meteor': { if(!S.enemies.length) continue; S.cds[id]=cd*(ev?0.85:1);
        const n=2+lv+(ev?3:0)+extraProj();
        for(let i=0;i<n;i++){ const e=pickAlive(); const x=(e?e.x:S.px)+rnd(-90,90), y=(e?e.y:S.py)+rnd(-90,90);
          S.strikes.push({kind:'meteorWarn',ev,x,y,rad:(58+lv*8)*st.area*(ev?1.45:1),t:0.65,dmg:(30+lv*16)*(ev?1.5:1)*st.power*sm}); }
        break; }
      case 'wave': { if(!tgt) continue; S.cds[id]=cd*(ev?0.8:1);
        const n=1+Math.floor(lv/3)+(ev?2:0)+extraProj(), base=Math.atan2(tgt.y-S.py,tgt.x-S.px);
        for(let i=0;i<n;i++){ const a=base+(i-(n-1)/2)*0.3;
          S.projs.push({kind:'wave',ev,x:S.px,y:S.py,vx:Math.cos(a)*430*st.proj,vy:Math.sin(a)*430*st.proj,dmg:(24+lv*16)*(ev?1.6:1)*st.power*sm,r:ev?34:22,t:1.0,pierce:99}); }
        beep(240,0.12,'sawtooth',0.02); break; }
      case 'frost': { S.cds[id]=cd*(ev?0.85:1); const rad=(120+lv*22)*st.area*(ev?1.4:1);
        S.booms.push({x:S.px,y:S.py,rad,t:0.35,kind:ev?'evo_frost':'frost'});
        for(const e of [...S.enemies]) if(Math.hypot(e.x-S.px,e.y-S.py)<rad+e.r){
          if(ev){ e.frozenT=Math.max(e.frozenT,1.1); } else { e.slowT=2.2*st.duration; e.slowF=0.45; }
          damage(e,(26+lv*20)*(ev?1.8:1)*st.power*sm); }
        beep(1800,0.14,'sine',0.03); break; }
      case 'flame': { S.cds[id]=cd;
        if(S.moving) S.zones.push({kind:'flame',ev,x:S.px,y:S.py+16,rad:(38+lv*7)*st.area*(ev?1.6:1),t:2.6*st.duration,dps:(20+lv*13)*(ev?1.8:1)*st.power*sm});
        break; }
      case 'axe': { S.cds[id]=cd;
        const n=1+Math.floor(lv/2)+(ev?2:0)+extraProj();
        for(let i=0;i<n;i++){ const a=rnd(0,TAU);
          S.projs.push({kind:'axe',ev,x:S.px,y:S.py,vx:Math.cos(a)*300,vy:-380,dmg:(26+lv*16)*(ev?1.7:1)*st.power*sm,r:ev?26:18,t:1.7,pierce:99,grav:620}); }
        break; }
      case 'shuriken': { S.cds[id]=cd*(ev?0.8:1);
        const n=(6+lv*2)*(ev?2:1)+extraProj()*3, off=rnd(0,TAU);
        for(let i=0;i<n;i++){ const a=off+i/n*TAU;
          S.projs.push({kind:'shuriken',ev,x:S.px,y:S.py,vx:Math.cos(a)*500*st.proj,vy:Math.sin(a)*500*st.proj,dmg:(9+lv*6)*(ev?1.35:1)*st.power*sm,r:10,t:0.8,pierce:ev?3:1}); }
        beep(900,0.06,'square',0.014); break; }
      case 'spear': { if(!tgt) continue; S.cds[id]=cd*(ev?0.8:1);
        const n=1+Math.floor(lv/3)+(ev?2:0)+extraProj(), base=Math.atan2(tgt.y-S.py,tgt.x-S.px);
        for(let i=0;i<n;i++){ const a=base+(i-(n-1)/2)*0.14;
          S.projs.push({kind:'spear',ev,x:S.px,y:S.py,vx:Math.cos(a)*780*st.proj*(ev?1.25:1),vy:Math.sin(a)*780*st.proj*(ev?1.25:1),dmg:(32+lv*20)*(ev?1.6:1)*st.power*sm,r:11,t:0.85,pierce:99}); }
        break; }
      case 'cross': { S.cds[id]=cd;
        const n=1+Math.floor(lv/3)+(ev?2:0);
        if(ev) heal(1.2);
        for(let i=0;i<n;i++){ const a=S.t*2+i/n*TAU;
          S.projs.push({kind:'cross',ev,x:S.px,y:S.py,vx:Math.cos(a)*470,vy:Math.sin(a)*470,dmg:(30+lv*20)*(ev?1.6:1)*st.power*sm,r:ev?24:18,t:1.6,pierce:99,phase:0}); }
        break; }
      case 'blackhole': { if(!tgt) continue; S.cds[id]=cd;
        S.zones.push({kind:'blackhole',ev,x:tgt.x,y:tgt.y,rad:(118+lv*19)*st.area*(ev?1.6:1),t:3.2*st.duration,dps:(34+lv*22)*(ev?1.6:1)*st.power*sm});
        beep(80,0.4,'sine',0.05); break; }
      case 'turret': { S.cds[id]=cd;
        S.turrets.push({x:S.px+rnd(-40,40),y:S.py+rnd(-40,40),t:18*st.duration,atkT:0,lv});
        if(S.turrets.length>(ev?5:3)) S.turrets.shift();
        break; }
      case 'mine': { S.cds[id]=cd*(ev?0.75:1);
        S.zones.push({kind:'mine',ev,x:S.px+rnd(-70,70),y:S.py+rnd(-70,70),rad:52*st.area*(ev?1.3:1),t:16,dps:(36+lv*22)*(ev?1.6:1)*st.power*sm});
        break; }
      case 'tornado': { S.cds[id]=cd;
        const n=1+Math.floor(lv/3)+(ev?1:0);
        for(let i=0;i<n;i++){ const a=rnd(0,TAU);
          S.zones.push({kind:'tornado',ev,x:S.px,y:S.py,vx:Math.cos(a)*150,vy:Math.sin(a)*150,rad:(64+lv*11)*st.area*(ev?1.5:1),t:4.5*st.duration,dps:(26+lv*16)*(ev?1.6:1)*st.power*sm,turn:rnd(1,2)}); }
        break; }
    }
  }
  if(S.projs.length + S.strikes.length > _projBefore) S.atkT = 0.14; /* 発射の反動（見た目のみ） */
  /* タレット射撃 */
  const tsm=synergyMulFor((S.synCounts||{})[WEAPON_ELEMENT.turret]||0);
  const turretEv=evoLv('evo_turret');
  for(const t of S.turrets){ t.atkT-=dt; t.recoilT=Math.max(0,(t.recoilT||0)-dt);
    if(t.atkT<=0){ const tgt=nearest(t.x,t.y,500**2); if(tgt){ t.atkT=turretEv?0.26:0.42; t.recoilT=0.16; t.ang=Math.atan2(tgt.y-t.y,tgt.x-t.x);
      const a=Math.atan2(tgt.y-t.y,tgt.x-t.x);
      S.projs.push({kind:'bolt',src:'turret',x:t.x,y:t.y-14,vx:Math.cos(a)*600,vy:Math.sin(a)*600,dmg:(15+t.lv*9)*(turretEv?1.5:1)*st.power*tsm,r:8,t:0.9,pierce:0,c:'#ffe082'}); } } }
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
        if(e.state===0){ if(d<380 && e.behT<=0){ e.state=1; e.behT=0.55; e.chargeA=Math.atan2(uy,ux); } }
        else if(e.state===1){ hold=true; e.flash=Math.max(e.flash,0.03);
          e.chargeA=Math.atan2(uy,ux); /* 予告レーンは現在の照準＝発射方向 */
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
          for(let i=0;i<3 && S.eprojs.length<240;i++){ const a=e.state/12*TAU+i/3*TAU;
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
        if(!e.elite && !e.boss && d<270){ mvx=-ux; mvy=-uy; }
        if(e.behT<=0){ e.behT=2.4; let healed=0;
          const frac=(e.elite||e.boss)?0.05:0.03;
          for(const o of S.enemies) if(o!==e && !o.dead && Math.hypot(o.x-e.x,o.y-e.y)<260){ o.hp=Math.min(o.maxHp,o.hp+o.maxHp*frac); healed++; }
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

/* ============ フィールドイベント（祭壇・商人・宝箱守護者） ============ */
const EVENT_DEFS = {
  altar:{icon:'⛩️', name:'呪いの祭壇', fx:'fx_circle'},
  merchant:{icon:'🧙', name:'流浪の商人', fx:'fx_chest'},
  guardian:{icon:'🗿', name:'宝箱守護者', fx:'fx_star'},
};
function spawnEvent(kind){
  const a=rnd(0,TAU), d=rnd(540,700);
  const ev={kind:kind||['altar','merchant','guardian'][S.eventSeq%3],
    x:S.px+Math.cos(a)*d, y:S.py+Math.sin(a)*d, t:80, bornT:S.t};
  S.eventSeq++; S.events.push(ev);
  banner(`${EVENT_DEFS[ev.kind].icon} ${EVENT_DEFS[ev.kind].name}が現れた！（矢印の先）`);
  beep(880,0.18,'triangle',0.04); return ev; }
function updateEvents(dt){
  if(S.runMode!=='rush' && !S.cleared && S.t>=S.eventT){
    S.eventT=S.t+rnd(85,125)/S.timeMul; spawnEvent(); }
  for(const ev of S.events){ ev.t-=dt;
    if(Math.hypot(S.px-ev.x,S.py-ev.y)<48 && S.mode==='play' && !(S.cleared&&S.clearT>0)){
      ev.done=true; triggerEvent(ev); } }
  S.events=S.events.filter(ev=>!ev.done && ev.t>0); }
function triggerEvent(ev){
  if(ev.kind==='guardian'){
    const pool=elitePool(false);
    const def=pool.length?pick(pool):ELITES[0];
    spawnElite(def,false,false,{x:ev.x,y:ev.y,hpMul:1.35,guardian:true});
    banner('🗿 守護者が目覚めた！倒せば宝箱2個！',true); return; }
  S.mode='level'; S._choiceKind='event'; S._eventKind=ev.kind;
  needsDraw=true; joy=null; $('stick').classList.add('hidden');
  const close=()=>{ $('levelScreen').classList.add('hidden');
    S._choiceKind=null; S._eventKind=null;
    saveRunSnapshot();
    if(S.chestQueue>0) openChest();
    else if(S.pendingLevels>0) openLevelUp();
    else { S.mode='play'; lastT=performance.now(); } };
  const rb=$('rerollBtn'); rb.classList.add('hidden'); rb.onclick=null;
  const sub=$('levelSub');
  let picks;
  if(ev.kind==='altar'){
    if(sub) sub.textContent='力を得る代償を払うか、立ち去るか';
    picks=[
      {type:'event',icon:'⛩️',name:'捧げものをする',lv:0,
       desc:'最大HP-10% ／ 所持武器ランダム1つ Lv+2',
       act(){ S.maxHp=Math.max(30,Math.floor(S.maxHp*0.9)); S.hp=Math.min(S.hp,S.maxHp);
         const cand=Object.keys(S.weapons).filter(id=>S.weapons[id]<5);
         if(cand.length){ const id=pick(cand); S.weapons[id]=Math.min(5,S.weapons[id]+2);
           banner(`⛩️ ${WEAPONS[id].name} Lv${S.weapons[id]}！`); }
         else { meta.souls+=100; S.soulsEarned+=100; banner('⛩️ ソウル+100'); }
         updateWeaponIcons(); refreshSynergy(); }},
      {type:'event',icon:'🩸',name:'血の契約',lv:0,
       desc:'現在HPの30%を失う ／ リロール+3・ソウル+80',
       act(){ S.hp=Math.max(1,S.hp-S.maxHp*0.3); S.rerolls+=3;
         meta.souls+=80; S.soulsEarned+=80; meta.life.souls+=80; saveMeta();
         banner('🩸 リロール+3・ソウル+80'); }},
      {type:'event',icon:'🚶',name:'立ち去る',lv:0,desc:'何もしない',act(){}},
    ];
  } else { /* merchant */
    if(sub) sub.textContent=`所持ソウル 💎${meta.souls} で買い物ができる`;
    picks=[];
    const buy=(icon,name,desc,cost,act)=>{ if(meta.souls>=cost) picks.push(
      {type:'event',icon,name,lv:0,desc:`${desc}（💎${cost}）`,
       act(){ meta.souls-=cost; saveMeta(); act(); }}); };
    if(!S.contracts.noheal) buy('💖','全回復','HPを全回復',80,
      ()=>{ heal(S.maxHp); banner('💖 HP全回復！'); });
    buy('🎲','リロール+2','リロール回数+2',60,
      ()=>{ S.rerolls+=2; banner('🎲 リロール+2'); });
    const cand=Object.keys(S.weapons).filter(id=>S.weapons[id]<5);
    if(cand.length) buy('⚔️','武器強化','所持武器ランダム1つ Lv+1',120,
      ()=>{ const id=pick(cand); S.weapons[id]++;
        banner(`⚔️ ${WEAPONS[id].name} Lv${S.weapons[id]}！`);
        updateWeaponIcons(); refreshSynergy(); });
    picks.push({type:'event',icon:'🚶',name:'立ち去る',lv:0,
      desc:picks.length?'何も買わない':'💎が足りない…',act(){}});
  }
  showChoices(`${EVENT_DEFS[ev.kind].icon} ${EVENT_DEFS[ev.kind].name}`, picks,
    p=>{ if(p.act) p.act(); updateHud(); close(); }); }

/* ============ ステージ床ギミック ============ */
function updateGimmicks(dt){
  const kind=S.stageId==='frost'?'ice':S.stageId==='abyss'?'lava':null;
  if(kind){
    S.floorZones=S.floorZones.filter(z=>Math.hypot(z.x-S.px,z.y-S.py)<1500);
    while(S.floorZones.length<6){ const a=rnd(0,TAU), d=rnd(420,860);
      S.floorZones.push({kind,x:S.px+Math.cos(a)*d,y:S.py+Math.sin(a)*d,rad:rnd(95,150),seed:rnd(0,9)}); }
    if(kind==='lava'){
      for(const z of S.floorZones){
        if(Math.hypot(S.px-z.x,S.py-z.y)<z.rad && !(S.cleared&&S.clearT>0)){
          const pd=9*(S.contracts.frail?2:1)*dt;
          S.hp-=pd; S.dmgTaken=(S.dmgTaken||0)+pd; S.hurtVisT=Math.max(S.hurtVisT,0.12);
          if(S.hp<=0){ handleDeath(); return; } }
        for(const e of [...S.enemies])
          if(!e.dead && Math.hypot(e.x-z.x,e.y-z.y)<z.rad){
            e.burnT=Math.max(e.burnT,0.4); e.burnDps=Math.max(e.burnDps,14*S.stats.power);
            damage(e,10*S.stats.power*dt,0,0,{noCrit:true}); } } }
  }
  /* 氷結神殿: 氷柱の落下予告 */
  if(S.stageId==='frost' && effSec()>90 && !S.cleared){
    S.hazardT-=dt;
    if(S.hazardT<=0){ S.hazardT=rnd(3.6,5.2);
      S.hazards.push({x:S.px+rnd(-190,190),y:S.py+rnd(-190,190),rad:64,t:0.95}); } }
  for(const hz of S.hazards){ hz.t-=dt;
    if(hz.t<=0 && !hz.done){ hz.done=true;
      S.booms.push({x:hz.x,y:hz.y,rad:hz.rad,t:0.35,kind:'frost'});
      burst(hz.x,hz.y,'#b3e5fc',14,260); beep(1500,0.12,'sine',0.03);
      if(Math.hypot(S.px-hz.x,S.py-hz.y)<hz.rad) hurtPlayer(16*S.stage.dmgMul,hz.x,hz.y); } }
  S.hazards=S.hazards.filter(hz=>!hz.done); }
const onIce = () => S.stageId==='frost' && S.floorZones.some(
  z=>z.kind==='ice' && Math.hypot(S.px-z.x,S.py-z.y)<z.rad);


/* ペット: 追従＋ジェム回収補助（gemループ側）＋小攻撃 */
function updatePet(dt){
  const pet=S.pet; if(!pet) return;
  pet.atkT-=dt; pet.lungeT=Math.max(0,pet.lungeT-dt);
  const hover=pet.id==='drone';
  const tx=S.px-S.face*54, ty=S.py+(hover?-52:36);
  const dx=tx-pet.x, dy=ty-pet.y, d=Math.hypot(dx,dy);
  if(d>460){ pet.x=tx; pet.y=ty; }
  else if(pet.lungeT>0){ pet.x+=(pet.tx-pet.x)*Math.min(1,dt*14);
    pet.y+=(pet.ty-pet.y)*Math.min(1,dt*14); }
  else if(d>8){ const sp=Math.min(d*4.2,380);
    pet.x+=dx/d*sp*dt; pet.y+=dy/d*sp*dt; }
  if(Math.abs(dx)>6) pet.face=dx>0?1:-1;
  if(pet.atkT<=0){
    const tgt=nearest(pet.x,pet.y,(hover?430:350)**2);
    if(tgt){ pet.face=tgt.x>=pet.x?1:-1;
      if(hover){ pet.atkT=1.1;
        const a=Math.atan2(tgt.y-pet.y,tgt.x-pet.x);
        S.projs.push({kind:'bolt',src:'pet',x:pet.x,y:pet.y,
          vx:Math.cos(a)*560,vy:Math.sin(a)*560,
          dmg:(8+S.level*1.4)*S.stats.power,r:8,t:0.95,pierce:0,c:'#8be9ff'});
        beep(1150,0.05,'square',0.008); }
      else { pet.atkT=0.9; pet.lungeT=0.24; pet.tx=tgt.x; pet.ty=tgt.y;
        damage(tgt,(11+S.level*1.7)*S.stats.power,
          (tgt.x-pet.x)*0.08,(tgt.y-pet.y)*0.08);
        burst(tgt.x,tgt.y,'#a7ffcb',4,150); } }
    else pet.atkT=0.25; }
  if(Math.random()<dt*2.2)
    spawnPart(pet.x+rnd(-12,12),pet.y-14,rnd(-8,8),rnd(-38,-22),0.6,'#ffb3c6',2.6); }

/* ============ メイン更新 ============ */
function update(dt){
  if(S.hitstop>0){ S.hitstop-=dt;
    dt*=1-0.88*Math.min(1,meta.settings.hitstop); }
  S.t+=dt; const st=S.stats; bgm(dt);
  let mx=(keys['d']||keys['arrowright']?1:0)-(keys['a']||keys['arrowleft']?1:0);
  let my=(keys['s']||keys['arrowdown']?1:0)-(keys['w']||keys['arrowup']?1:0);
  if(joy && Math.hypot(joy.dx,joy.dy)>meta.settings.joyDead){ mx=joy.dx; my=joy.dy; }
  const md=Math.hypot(mx,my); if(md>1){ mx/=md; my/=md; }
  S.moving = md>0.15;
  const slowF=(S.slowPlayerT>0)?0.5:1; if(S.slowPlayerT>0) S.slowPlayerT-=dt;
  const spd=215*st.speed*slowF;
  const accel=onIce()?1.7:16; /* 氷結神殿の氷床では慣性で滑る */
  S.mvx += (mx*spd - S.mvx)*Math.min(1,dt*accel);
  S.mvy += (my*spd - S.mvy)*Math.min(1,dt*accel);
  S.px+=S.mvx*dt; S.py+=S.mvy*dt;
  S.pvx=S.mvx; S.pvy=S.mvy;
  if(Math.hypot(S.mvx,S.mvy)>46) S.moving=true;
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
    if(Math.random()<0.35) spawnPart(S.px+rnd(-8,8),S.py+26,-mx*40,20,0.35,'#37e0ff'); }
  if(!S.contracts.noheal) S.hp=Math.min(S.maxHp,S.hp+st.regen*dt); S.hurtCd-=dt;
  if(st.shieldCd>0) st.shieldCd-=dt;
  if(S.comboT>0){ S.comboT-=dt; if(S.comboT<=0) S.combo=0; }
  S.charPassiveCd=Math.max(0,(S.charPassiveCd||0)-dt);
  S.saveT-=dt; if(S.saveT<=0){ S.saveT=30; saveRunSnapshot(); }
  updatePet(dt);

  /* 章の進行（1分ごと）と章頭パターン */
  const chIdx=Math.max(0,Math.min(CHAPTERS.length-1,
    S.runMode==='rush' ? (S.rushKills||0) : Math.floor(effSec()/60)||0));
  if(chIdx!==S.chapter){ S.chapter=chIdx;
    if(S.runMode!=='rush' && S.t>5 && !(chIdx===9 && !S.endless)) banner(CHAPTERS[chIdx].name);
    const pat=CHAPTERS[chIdx]?.pattern;
    if(pat && !S.patternDone[chIdx]){ S.patternDone[chIdx]=1;
      S.pendingPattern={type:pat, at:S.t+2.6}; } }
  if(S.pendingPattern && S.t>=S.pendingPattern.at){
    const pat=S.pendingPattern.type; S.pendingPattern=null; spawnPattern(pat); }
  if(S.pendingBooms.length){ const due=S.pendingBooms.filter(b=>S.t>=b.at);
    S.pendingBooms=S.pendingBooms.filter(b=>S.t<b.at);
    for(const b of due) explode(b.x,b.y,b.rad,b.dmg,b.chain,b.evo); }
  /* スポーン: 章のレート（体/秒）で蓄積し、同時敵数キャップで飽和させない */
  const ch=chapterAt(effSec());
  const rate=S.runMode==='rush' ? 0.5 /* ラッシュは雑魚は少量だけ */
    : (S.endless ? ch.rate+Math.max(0,effSec()/60-10)*0.35 : ch.rate)
      *(S.runMode==='short'?1.25:1);
  S.spawnAcc=Math.min(2.5, S.spawnAcc+rate*dt);
  while(S.spawnAcc>=1 && S.enemies.length<200){ S.spawnAcc-=1; spawnEnemy(pickKind()); }
  /* エリート: 45秒間隔（深淵は40秒）で30種をまんべんなく */
  if(S.runMode!=='rush' && S.t>=S.eliteT && !(S.cleared && S.clearT>0)){
    const nextBossT = S.endless ? (S.nextEndlessBossT||1e9)
      : (S.bossIdx<MID_BOSS_TIMES.length ? midBossTimes()[S.bossIdx]
        : (!S.finalSpawned ? finalBossTime() : 1e9));
    if(S.boss || nextBossT-S.t<16/S.timeMul){ S.eliteT=S.t+18/S.timeMul; } /* ボス戦・ボス直前は重ねない */
    else { S.eliteT+=(effSec()>=420?42:(S.stageId==='abyss'?40:45))
        /S.timeMul/(S.contracts.elite2?2:1); /* 群雄の契約: エリート2倍 */
      const pool=elitePool(false); if(pool.length) spawnElite(pick(pool)); } }
  /* 中ボス 3:00/5:00/7:00、最終ボス 9:00 */
  if(S.runMode!=='rush' && !S.endless && S.t<finalBossTime() && S.bossIdx<MID_BOSS_TIMES.length && S.t>=midBossTimes()[S.bossIdx] && !S.boss){
    S.bossIdx++; const pool=elitePool(true);
    spawnElite(pool.length?pick(pool):ELITES.find(d=>d.boss&&d.id!=='finalboss'), true); }
  if(S.runMode!=='rush' && !S.endless && !S.finalSpawned && S.t>=finalBossTime()){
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
    if(!S.endless && !S.finalEnraged && effSec()>=600){ S.finalEnraged=true;
      banner('⚠ 終焉の魔王が激昂！急いで倒せ！',true);
      b.spd*=1.35; b.dmg*=1.3; S.shake=Math.max(S.shake,9); } }
  /* ボスラッシュ: 前の1体を倒したら次が来る（3体ごとにボス） */
  if(S.runMode==='rush' && !S.cleared && S.t>=S.rushNextT
      && !S.enemies.some(e=>(e.elite||e.boss)&&!e.dead)){
    const isBoss=S.rushIdx%3===2;
    const pool=elitePool(isBoss);
    if(pool.length){ spawnElite(pick(pool),isBoss); S.rushIdx++; S.rushNextT=1e9; } }
  updateEvents(dt); updateGimmicks(dt);
  if(S.mode!=='play') return; /* イベント選択画面を開いたらここで止める */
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
    if(p.kind==='missile' || Math.random()<0.55)
      spawnPart(p.x,p.y-(p.h||0),-(p.vx||0)*0.06,-(p.vy||0)*0.06,0.3,
        p.kind==='missile'?'#ffb74d':p.kind==='wave'?'#80d8ff':'#b39ddb',
        p.kind==='missile'?4.2:2.6);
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
      if(e){ z.done=true; explode(z.x,z.y,z.rad+26,z.dps,z.ev?2:0,z.ev); } }
    else { if(z.kind==='blackhole' && Math.random()<0.8){ const a=rnd(0,TAU);
        spawnPart(z.x+Math.cos(a)*z.rad,z.y+Math.sin(a)*z.rad,-Math.cos(a)*190,-Math.sin(a)*190,
          0.55,'#b388ff',3); }
      for(const e of [...S.enemies]){ const d=Math.hypot(e.x-z.x,e.y-z.y);
        if(d<z.rad+e.r){ damage(e,z.dps*dt,0,0,{noCrit:true});
          if(z.kind==='poison'){ e.poisonT=z.ev?2.2:1.2; e.poisonDps=z.dps*(z.ev?0.9:0.6); }
          if(z.kind==='flame'){ e.burnT=1.4; e.burnDps=z.dps*0.7; }
          if(z.kind==='blackhole' && d>10){ e.x+=(z.x-e.x)/d*230*dt; e.y+=(z.y-e.y)/d*230*dt; }
          if(z.kind==='tornado'){ e.x+=-(e.y-z.y)*1.6*dt; e.y+=(e.x-z.x)*1.6*dt;
            if(z.ev && d>14){ e.x+=(z.x-e.x)/d*130*dt; e.y+=(z.y-e.y)/d*130*dt; } } } } }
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
  const petRad=S.pet?(S.pet.id==='pup'?250:180):0;
  for(const g of S.gems){ if(g.pop>0){ g.pop-=dt; g.x+=g.vx*dt; g.y+=g.vy*dt; }
    const dx=S.px-g.x, dy=S.py-g.y, d=Math.hypot(dx,dy);
    const petPull=S.pet && Math.hypot(g.x-S.pet.x,g.y-S.pet.y)<petRad;
    if(g.vacuum || d<st.magnet || petPull){
      const sp=g.vacuum?980:d<st.magnet?460*(1-d/(st.magnet+1))+200:430;
      g.x+=dx/(d||1)*sp*dt; g.y+=dy/(d||1)*sp*dt; }
    if(d<32){ g.done=true; gainXp(g.v); beep(990+Math.min(600,S.combo*4),0.04,'sine',0.011); } }
  S.gems=S.gems.filter(g=>!g.done);

  for(const p of S.pickups){ p.t-=dt;
    if(Math.hypot(S.px-p.x,S.py-p.y)<38){ p.done=true; applyPickup(p.kind); }
    if(p.t<=0) p.done=true; }
  S.pickups=S.pickups.filter(p=>!p.done);

  for(const c of S.chests){ c.t+=dt;
    if(Math.random()<dt*7)
      spawnPart(c.x+rnd(-26,26),c.y+rnd(-20,10),rnd(-14,14),rnd(-56,-30),0.6,'#ffe082',3);
    if(Math.hypot(S.px-c.x,S.py-c.y)<46){ c.done=true; S.chestQueue++; } }
  S.chests=S.chests.filter(c=>!c.done);

  for(const p of S.parts){ p.x+=p.vx*dt; p.y+=p.vy*dt; p.vx*=0.92; p.vy*=0.92; p.t-=dt;
    if(p.t<=0 && partPool.length<420) partPool.push(p); }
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
    else if(S.runMode==='rush') g=`👹 ラッシュ ${S.rushKills}/${RUSH_GOAL}体撃破`;
    else if(S.boss && S.boss.final) g='⚔️ 最終ボスを倒せ！';
    else if(S.boss) g='⚔️ ボスを倒せ！';
    else if(S.bossIdx<MID_BOSS_TIMES.length) g=`次のボスまで ${fmt(Math.max(0,midBossTimes()[S.bossIdx]-S.t))}`;
    else if(!S.finalSpawned) g=`最終ボスまで ${fmt(Math.max(0,finalBossTime()-S.t))}`;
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
  while(w.length<S.weaponSlots) w.push('<div class="wicon empty"></div>');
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
  const eCounts=elementCounts(S.weapons,S.statLv);
  const needPassives=new Set(); /* 所持武器の進化に必要なパッシブ */
  for(const ev of Object.values(EVOS)) if(S.weapons[ev.base]) needPassives.add(ev.need);
  for(const [id,w] of Object.entries(WEAPONS)){ const lv=S.weapons[id]||0;
    if(lv>=5) continue;
    if(lv===0 && (wCount>=S.weaponSlots || !weaponUnlocked(id))) continue;
    const f=evoForWeapon(id);
    let recipe='';
    if(f){ const [eid,ev]=f;
      recipe=S.evos[eid] ? `🌟 ${ev.name} 進化済み`
        : `進化「${ev.name.replace('進化：','')}」条件：武器Lv5＋${STATS[ev.need].name}Lv3（現在 ${STATS[ev.need].name}Lv${S.statLv[ev.need]||0}）`; }
    pool.push({type:'weapon',id,lv:lv+1,icon:iconHtml(WICON[id],w.icon),name:w.name,
      desc:lv?w.desc+'（強化）':'NEW! '+w.desc, recipe, info:weaponInfo(id,lv),
      elem:elemTagHtml(WEAPON_ELEMENT[id],eCounts,lv===0),
      w:(lv?(lv===4?14:11):(S.t<120?6:3.5))
        *(WEAPON_ELEMENT[id]===S.season?.elem?1.3:1)}); }
  for(const [id,st] of Object.entries(STATS)){ const lv=S.statLv[id]||0, max=st.max||5;
    if(lv>=max) continue;
    if(lv===0 && sCount>=PASSIVE_SLOTS) continue;
    const needFor=Object.values(EVOS).find(ev=>ev.need===id && S.weapons[ev.base] && !S.evos['evo_'+ev.base]);
    const recipe=needFor?`進化条件：${WEAPONS[needFor.base].name}Lv5（現在Lv${S.weapons[needFor.base]}）＋このパッシブLv3（現在Lv${lv}）`:'';
    let w=needPassives.has(id)?(lv?12:9):(lv?7:3.5);
    if(needFor && S.weapons[needFor.base]>=4) w*=1.9;
    if(needFor && lv===2) w*=1.5;
    pool.push({type:'stat',id,lv:lv+1,icon:iconHtml(PASSIVE_ICON[id],st.icon),name:st.name,desc:st.desc,recipe,
      elem:elemTagHtml(PASSIVE_ELEMENT[id],eCounts,lv===0),
      w:w*(needFor?1+S.stats.luck*0.08:1)
        *(PASSIVE_ELEMENT[id]===S.season?.elem?1.3:1)}); }
  for(const [id,ev] of Object.entries(EVOS)){
    if(!S.evos[id] && (S.weapons[ev.base]||0)>=5 && (S.statLv[ev.need]||0)>=3)
      pool.push({type:'evo',id,lv:1,icon:iconHtml(EICON[id],ev.icon),name:ev.name,
        desc:ev.desc, recipe:'🌟 進化条件達成！', info:weaponInfo(ev.base,5,true),
        elem:elemTagHtml(WEAPON_ELEMENT[ev.base],eCounts,false), w:60+S.stats.luck*12}); }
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
  $('banner').classList.add('hidden'); clearTimeout(bannerTimer);
  $('levelTitle').textContent=title;
  $('choices').innerHTML='';
  picks.forEach((p,idx)=>{ const b=document.createElement('button');
    b.className='choice'+(p.type==='evo'?' evo':''); b.type='button';
    b.style.animationDelay=(idx*0.09)+'s';
    b.innerHTML=`<div class="ic">${p.icon}</div><div><div class="nm">${p.name} <span class="lv">${p.type==='evo'?'EVOLUTION':p.lv?'Lv'+p.lv:''}</span></div><div class="ds">${p.desc}</div>${p.elem?`<div class="elemLine">${p.elem}</div>`:''}${p.info?`<div class="info">${p.info}</div>`:''}${p.recipe?`<div class="recipe${p.type==='evo'?' done':''}">${p.recipe}</div>`:''}</div>`;
    b.onclick=()=>{ if(picked || performance.now()-S._choiceAt<320) return; picked=true;
      $('choices').querySelectorAll('button').forEach(x=>x.disabled=true); onPick(p); };
    $('choices').appendChild(b); });
  $('levelScreen').classList.remove('hidden');
}
function openLevelUp(){ S.mode='level'; S._choiceKind='level'; needsDraw=true; S.levelPopAt=AT; beep(784,0.15,'triangle',0.04);
  /* 魔導士固有: レベルアップ時に全方位弾（マスタリーで強化） */
  if(S.charId==='mage'){ const n=10+S.masteryTier*2;
    for(let i=0;i<n;i++){ const a=i/n*TAU+S.t;
      S.projs.push({kind:'bolt',x:S.px,y:S.py,vx:Math.cos(a)*520,vy:Math.sin(a)*520,
        dmg:(16+S.level*2.2)*(1+S.masteryTier*0.2)*S.stats.power,r:9,t:0.95,pierce:1}); }
    beep(990,0.14,'triangle',0.035); }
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
    $('levelScreen').classList.add('hidden'); S._choiceKind=null;
    saveRunSnapshot();
    if(S.chestQueue>0) openChest();
    else if(S.pendingLevels>0) openLevelUp();
    else { S.mode='play'; lastT=performance.now(); } });
}
function openChest(){ S.mode='level'; S._choiceKind='chest'; needsDraw=true; S.chestQueue--; beep(1046,0.2,'triangle',0.05);
  const pool=skillPool();
  const evoPicks=pool.filter(p=>p.type==='evo');
  const picks=[], seen=new Set();
  const pickN=S.rune==='chest'?4:3; /* 進化のルーン: 宝箱4択・進化候補確定 */
  const add=p=>{ const k=p.type+':'+p.id;
    if(!seen.has(k) && picks.length<pickN){ seen.add(k); picks.push(p); } };
  if(evoPicks.length) add(pick(evoPicks)); /* 進化可能なら確定枠 */
  else { const upgrades=pool.filter(p=>p.type==='weapon' && S.weapons[p.id]);
    if(upgrades.length) add(pick(upgrades)); } /* なければ所持武器強化を保証 */
  let guard=0;
  while(picks.length<pickN && guard++<12) for(const p of drawPicks(3))
    if(p.type!=='souls') add(p); /* 固定ソウル枠と重複させない */
  for(const f of fallbackPicks()){ if(picks.length>=pickN) break;
    if(f.type!=='souls') add({...f,icon:f.icon}); }
  const chestAmt=Math.round(80*(1+S.stats.luck*0.1));
  picks.push({type:'souls',id:'souls',lv:0,amount:chestAmt,icon:iconHtml('fx_gem3','💎'),name:'ソウル大量獲得',
    desc:`ソウル +${chestAmt}（メタ強化・解放に使用）`});
  const rb=$('rerollBtn'); rb.classList.add('hidden'); rb.onclick=null;
  showChoices('🎁 宝箱！', picks, p=>{ applyPick(p);
    $('levelScreen').classList.add('hidden'); S._choiceKind=null;
    saveRunSnapshot();
    if(S.chestQueue>0) openChest();
    else if(S.pendingLevels>0) openLevelUp();
    else { S.mode='play'; lastT=performance.now(); } });
}
function applyPick(p){ S.levelPopAt=AT;
  if(p.type==='heal'){ heal(60); banner('💖 HP回復！'); }
  else if(p.type==='reroll'){ S.rerolls+=2; banner('🎲 リロール+2'); }
  else if(p.type==='weapon'){ S.weapons[p.id]=p.lv; updateWeaponIcons();
    if(p.lv===1) meta.collection.weaponUse[p.id]=(meta.collection.weaponUse[p.id]||0)+1;
    meta.collection.weaponMaxLv[p.id]=Math.max(meta.collection.weaponMaxLv[p.id]||0,p.lv); }
  else if(p.type==='evo'){ S.evos[p.id]=1; meta.collection.evoGot[p.id]=1;
    banner(`🌟 ${EVOS[p.id].name}！`); S.shake=Math.max(S.shake,5);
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
  refreshSynergy();
  beep(1046,0.12,'triangle',0.04); updateHud();
}
function titleOf(){ if(S.runMode==='rush' && S.cleared) return '👹 ボス狩りの王者';
  if(S.cleared && effSec()<600) return '👑 終焉を討ちし者';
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
  S.mode='result'; needsDraw=true; hideHint(); updateHud();
  clearRunSnapshot();
  const tierBefore=masteryTier(S.charId);
  recordRun();
  const tierAfter=masteryTier(S.charId);
  const sc=scoreOf(S), bk=bestKeyOf(S);
  const prevBestScore=S._prevBestScore||0;
  const isNewBest=sc.total>prevBestScore && prevBestScore>0;
  if(sc.total>(meta.bests[bk]?.score||0)){
    meta.bests[bk]={score:sc.total,kills:S.kills,level:S.level,
      t:Math.floor(S.t),cleared:!!cleared,diff:S.diff}; }
  S._prevBestScore=Math.max(prevBestScore,sc.total);
  let seasonTitleNew=null;
  if(cleared && S.season && !meta.seasonTitles[S.season.key]){
    meta.seasonTitles[S.season.key]=S.season.title; seasonTitleNew=S.season.title; }
  if(S.runMode==='rush' && !S.endless){
    if(cleared){ meta.life.rushStreak=(meta.life.rushStreak||0)+1;
      meta.life.bestRushStreak=Math.max(meta.life.bestRushStreak||0,meta.life.rushStreak); }
    else meta.life.rushStreak=0; }
  saveMeta();
  $('bossWrap').classList.add('hidden');
  $('resultTitle').textContent=cleared
    ? (S.runMode==='rush'?`🎉 ボスラッシュ${RUSH_GOAL}体撃破クリア！`:'🎉 最終ボス撃破クリア！')
    : '💀 GAME OVER';
  const newRec=[];
  if(S.prevBest){ if(Math.floor(S.t)>S.prevBest.time && S.prevBest.time>0) newRec.push('最高生存時間');
    if(S.level>S.prevBest.level && S.prevBest.level>0) newRec.push('最高レベル'); }
  const achHtml=S.newAchs.length?`<div class="achGot">🏆 実績解放！ ${S.newAchs.map(a=>`${a.icon}${a.name}（💎+${a.soul}）`).join('／')}</div>`:'';
  const modeLine=`${MODES[S.runMode].icon} ${MODES[S.runMode].name}モード`+
    (S.challenge?`（${S.challenge.kind==='daily'?'デイリー':'ウィークリー'}）`:'')+
    (Object.keys(S.contracts).length?` ／ 📜契約${Object.keys(S.contracts).length}件 報酬💎×${S.contractMul.toFixed(2)}`:'')+
    (S.runMode==='rush'?` ／ ラッシュ撃破 ${S.rushKills}/${RUSH_GOAL}`:'');
  const scoreLine=`<div class="scoreLine">スコア <b>${sc.total.toLocaleString()}</b>`+
    (isNewBest?' <span class="newRec">✨ 部門ベスト更新！</span>'
      :prevBestScore?`（部門ベスト ${prevBestScore.toLocaleString()}）`:'（部門初記録）')+
    `<div class="scoreParts">撃破${sc.parts.kills.toLocaleString()}・Lv${sc.parts.level.toLocaleString()}・進化${sc.parts.evos.toLocaleString()}・ボス${sc.parts.boss.toLocaleString()}・被ダメ${sc.parts.dmg.toLocaleString()}${sc.parts.clear?`・クリア${sc.parts.clear.toLocaleString()}`:''}・時間${sc.parts.time.toLocaleString()}</div></div>`;
  $('resultStats').innerHTML=`<div class="nextUnlock">${modeLine}</div>`+scoreLine+
    (seasonTitleNew?`<div class="achGot">🗓️ シーズン限定称号「${seasonTitleNew}」獲得！</div>`:'')+
    (tierAfter>tierBefore?`<div class="achGot">★ マスタリー昇格：${CHARS[S.charId].name}「${MASTERY_TITLES[tierAfter]}」！</div>`:'')+
    (S.challengeReward?`<div class="achGot">📅 チャレンジ報酬 💎+${S.challengeReward}！</div>`:'')+
    `生存時間 <b data-count-time="${Math.floor(S.t)}">${fmt(0)}</b>${S.prevBest?.time?`（${MODES[S.runMode].name}ベスト ${fmt(S.prevBest.time)}）`:''}<br>レベル <b>Lv <span data-count="${S.level}">0</span></b> ／ 撃破数 <b data-count="${S.kills}">0</b><br>`+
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
  $('endlessBtn').classList.toggle('hidden',!cleared || S.runMode==='rush');
  const bco=$('buildCodeOut'); if(bco) bco.value=buildCodeOf();
  $('resultScreen').classList.remove('hidden'); beep(cleared?880:160,0.4,'triangle',0.05); }
if($('copyBuildBtn')) $('copyBuildBtn').onclick=e=>{
  const v=$('buildCodeOut')?.value||(S?buildCodeOf():'');
  if(v) copyText(v,e.currentTarget); };

/* ============ 描画 ============ */
/* 地面タイル事前描画: 色調変換＋ステージ別の質感（回路/氷の反射/溶岩脈）を
   512pxタイルに焼き込む。継ぎ目対策に各要素を±512でも描く。 */
function stageGround(stageId){ const st=STAGES[stageId]||STAGES.neon;
  if(drawBackdrop._cache && drawBackdrop._cache.id===stageId) return drawBackdrop._cache.cv;
  if(!imgs.ground || !imgs.ground.complete||!imgs.ground.naturalWidth) return null;
  const c=document.createElement('canvas'); c.width=c.height=512;
  const g=c.getContext('2d'); g.drawImage(imgs.ground,0,0,512,512);
  g.globalCompositeOperation='overlay'; g.fillStyle=st.tint; g.fillRect(0,0,512,512);
  g.globalCompositeOperation='source-over';
  const rng=mulberry32(stageId==='frost'?4242:stageId==='abyss'?777:1234);
  const wrapped=fn=>{ for(const ox of [-512,0,512]) for(const oy of [-512,0,512]){
    g.save(); g.translate(ox,oy); fn(); g.restore(); } };
  const jag=(x,y,len,ang,seg)=>{ g.beginPath(); g.moveTo(x,y);
    let px=x, py=y, a=ang;
    for(let i=0;i<seg;i++){ a+=(rng()-0.5)*0.9; px+=Math.cos(a)*len/seg; py+=Math.sin(a)*len/seg;
      g.lineTo(px,py); } g.stroke(); };
  if(stageId==='frost'){
    /* 氷床の反射: 斜めの白い帯＋ひび＋雪の煌めき */
    for(let i=0;i<9;i++){ const x=rng()*512, y=rng()*512, w=90+rng()*190;
      wrapped(()=>{ g.save(); g.translate(x,y); g.rotate(-0.5);
        const lg=g.createLinearGradient(-w/2,0,w/2,0);
        lg.addColorStop(0,'rgba(255,255,255,0)');
        lg.addColorStop(0.5,`rgba(220,245,255,${0.10+rng()*0.10})`);
        lg.addColorStop(1,'rgba(255,255,255,0)');
        g.fillStyle=lg; g.beginPath(); g.ellipse(0,0,w/2,7+rng()*13,0,0,TAU); g.fill();
        g.restore(); }); }
    g.strokeStyle='rgba(210,242,255,0.34)'; g.lineWidth=1.3;
    for(let i=0;i<12;i++){ const x=rng()*512, y=rng()*512, a=rng()*TAU;
      wrapped(()=>jag(x,y,60+rng()*130,a,4)); }
    g.fillStyle='rgba(255,255,255,0.5)';
    for(let i=0;i<70;i++){ const x=rng()*512, y=rng()*512, r=0.8+rng()*1.7;
      wrapped(()=>{ g.beginPath(); g.arc(x,y,r,0,TAU); g.fill(); }); }
  } else if(stageId==='abyss'){
    /* 溶岩脈: 黒い岩盤パッチの間を光るひびが走る */
    for(let i=0;i<10;i++){ const x=rng()*512, y=rng()*512, r=40+rng()*95;
      wrapped(()=>{ g.beginPath();
        g.ellipse(x,y,r,r*(0.5+rng()*0.4),rng()*TAU,0,TAU);
        g.fillStyle='rgba(16,6,10,0.34)'; g.fill(); }); }
    for(let i=0;i<11;i++){ const x=rng()*512, y=rng()*512, a=rng()*TAU, len=90+rng()*210;
      wrapped(()=>{ g.strokeStyle='rgba(255,90,20,0.30)'; g.lineWidth=5.5;
        jag(x,y,len,a,5);
        g.strokeStyle='rgba(255,190,70,0.55)'; g.lineWidth=1.8;
        jag(x,y,len,a,5); }); }
    g.fillStyle='rgba(255,170,80,0.4)';
    for(let i=0;i<46;i++){ const x=rng()*512, y=rng()*512, r=0.8+rng()*1.6;
      wrapped(()=>{ g.beginPath(); g.arc(x,y,r,0,TAU); g.fill(); }); }
  } else {
    /* ネオン廃墟: ひび割れ＋発光回路トレース＋瓦礫 */
    g.strokeStyle='rgba(6,2,18,0.42)'; g.lineWidth=2.2;
    for(let i=0;i<10;i++){ const x=rng()*512, y=rng()*512, a=rng()*TAU;
      wrapped(()=>jag(x,y,70+rng()*150,a,5)); }
    for(let i=0;i<8;i++){ const x=rng()*512, y=rng()*512;
      const col=i%2?'rgba(55,224,255,':'rgba(255,80,200,';
      wrapped(()=>{ let px=x, py=y; g.strokeStyle=col+'0.20)'; g.lineWidth=2;
        g.beginPath(); g.moveTo(px,py);
        for(let k=0;k<4;k++){ if(k%2) py+=(rng()-0.5)*190; else px+=(rng()-0.5)*190;
          g.lineTo(px,py); }
        g.stroke();
        g.fillStyle=col+'0.4)'; g.beginPath(); g.arc(px,py,3.2,0,TAU); g.fill(); }); }
    g.fillStyle='rgba(10,4,28,0.35)';
    for(let i=0;i<60;i++){ const x=rng()*512, y=rng()*512, r=1.5+rng()*4.5;
      wrapped(()=>{ g.beginPath(); g.arc(x,y,r,0,TAU); g.fill(); }); }
  }
  drawBackdrop._cache={id:stageId,cv:c}; return c; }
/* 装飾オブジェクト: ワールド座標のセルハッシュで決定的に配置（当たり判定なし）。
   移動の目印になるよう、敵より暗く・低めに描く。 */
function cellHash(x,y,salt){ let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(salt,974634211);
  h=Math.imul(h^(h>>>13),1274126177); return ((h^(h>>>16))>>>0)/4294967296; }
function drawDecor(camX,camY){
  const cell=360, salt=S.stageId==='frost'?31:S.stageId==='abyss'?57:13;
  const x0=Math.floor((camX-90)/cell), x1=Math.floor((camX+W+90)/cell);
  const y0=Math.floor((camY-90)/cell), y1=Math.floor((camY+H+90)/cell);
  const density=particleFactor()<0.5?0.26:0.44;
  for(let cx=x0;cx<=x1;cx++) for(let cy=y0;cy<=y1;cy++){
    const r1=cellHash(cx,cy,salt); if(r1>density) continue;
    const r2=cellHash(cx,cy,salt+1), r3=cellHash(cx,cy,salt+2), r4=cellHash(cx,cy,salt+3);
    const x=cx*cell+60+r2*(cell-120), y=cy*cell+60+r3*(cell-120);
    const sc=0.8+r4*0.75, type=Math.floor(r2*3)%3;
    ctx.save(); ctx.translate(x,y); ctx.scale(sc,sc);
    ctx.beginPath(); ctx.ellipse(0,4,30,9,0,0,TAU);
    ctx.fillStyle='rgba(0,0,0,0.42)'; ctx.fill();
    const rock=(pts,fill)=>{ ctx.beginPath();
      pts.forEach((pt,i)=>i?ctx.lineTo(pt[0],pt[1]):ctx.moveTo(pt[0],pt[1]));
      ctx.closePath(); ctx.fillStyle=fill; ctx.fill();
      ctx.strokeStyle='rgba(4,0,16,0.55)'; ctx.lineWidth=1.6; ctx.stroke(); };
    if(type===0){ /* 岩/瓦礫 */
      const base=S.stageId==='frost'?'rgba(96,130,165,0.92)':S.stageId==='abyss'?'rgba(52,34,40,0.94)':'rgba(58,48,92,0.92)';
      const lite=S.stageId==='frost'?'rgba(168,205,235,0.92)':S.stageId==='abyss'?'rgba(96,58,58,0.94)':'rgba(102,88,150,0.92)';
      rock([[-30,4],[-20,-20],[-2,-30],[18,-22],[30,4]],base);
      rock([[-20,-20],[-2,-30],[4,-8],[-12,2]],lite);
      if(S.stageId==='abyss'){ ctx.strokeStyle='rgba(255,130,40,0.75)'; ctx.lineWidth=2;
        ctx.beginPath(); ctx.moveTo(-8,-24); ctx.lineTo(0,-10); ctx.lineTo(-4,2); ctx.stroke(); }
      if(S.stageId==='frost'){ ctx.fillStyle='rgba(255,255,255,0.75)';
        ctx.beginPath(); ctx.ellipse(-2,-27,13,5,-0.2,0,TAU); ctx.fill(); }
    } else if(type===1){ /* 折れた柱 */
      const base=S.stageId==='frost'?'rgba(110,145,180,0.92)':S.stageId==='abyss'?'rgba(64,42,46,0.94)':'rgba(72,60,110,0.92)';
      const lite=S.stageId==='frost'?'rgba(180,215,242,0.92)':S.stageId==='abyss'?'rgba(112,72,66,0.94)':'rgba(124,108,172,0.92)';
      rock([[-13,4],[-13,-46],[-4,-58],[9,-50],[13,-38],[13,4]],base);
      rock([[-13,-46],[-4,-58],[2,-40],[-6,4],[-13,4]],lite);
      ctx.fillStyle='rgba(8,2,24,0.5)'; ctx.fillRect(-16,-6,32,7);
      const glow=S.stageId==='frost'?'rgba(160,230,255,0.8)':S.stageId==='abyss'?'rgba(255,140,50,0.85)':'rgba(55,224,255,0.8)';
      ctx.strokeStyle=glow; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(-13,-30); ctx.lineTo(13,-30); ctx.stroke();
    } else if(S.stageId==='frost'){ /* 氷晶 */
      rock([[-16,4],[-6,-34],[2,4]],'rgba(140,210,245,0.78)');
      rock([[0,4],[10,-46],[20,4]],'rgba(185,235,255,0.82)');
      rock([[8,4],[20,-24],[27,4]],'rgba(110,185,230,0.78)');
    } else if(S.stageId==='abyss'){ /* 黒曜石の棘＋墓標風 */
      rock([[-18,4],[-6,-42],[4,4]],'rgba(30,20,34,0.95)');
      rock([[2,4],[14,-30],[24,4]],'rgba(46,30,46,0.95)');
      ctx.strokeStyle='rgba(255,110,50,0.7)'; ctx.lineWidth=1.8;
      ctx.beginPath(); ctx.moveTo(-6,-42); ctx.lineTo(-2,-8); ctx.stroke();
    } else { /* ネオン看板の残骸 */
      ctx.fillStyle='rgba(40,32,70,0.95)'; ctx.fillRect(-3,-44,6,48);
      rock([[-24,-64],[24,-58],[22,-34],[-22,-40]],'rgba(26,16,58,0.94)');
      ctx.strokeStyle=r4>0.5?'rgba(255,80,200,0.85)':'rgba(55,224,255,0.85)';
      ctx.lineWidth=2.4;
      ctx.beginPath(); ctx.moveTo(-19,-58); ctx.lineTo(18,-53); ctx.lineTo(17,-40);
      ctx.lineTo(-17,-45); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-12,-52); ctx.lineTo(8,-49); ctx.stroke();
    }
    ctx.restore(); } }
/* 敵の輪郭: スプライトの黒シルエットを事前生成し、少し大きく後ろに敷く */
const silCache = {};
function silhouetteOf(art){ if(silCache[art]) return silCache[art];
  const im=imgs[art]; if(!im||!im.complete||!im.naturalWidth) return null;
  try{ const c=document.createElement('canvas');
    c.width=im.naturalWidth; c.height=im.naturalHeight;
    const g=c.getContext('2d'); g.drawImage(im,0,0);
    g.globalCompositeOperation='source-in'; g.fillStyle='#070214'; g.fillRect(0,0,c.width,c.height);
    silCache[art]=c; return c; }catch(_){ return null; } }
function drawBackdrop(){ ctx.setTransform(DPR,0,0,DPR,0,0); ctx.fillStyle='#12082b'; ctx.fillRect(0,0,W,H);
  const g=stageGround(meta.selStage);
  if(g){ const s=512;
    for(let x=0;x<W;x+=s) for(let y=0;y<H;y+=s) ctx.drawImage(g,x,y,s,s); } }

/* ============ 危険レイヤー（最前面） ============
   敵弾・予告（突進レーン/爆発範囲/氷柱/氷結/敵毒沼）・自キャラ強調は
   全エフェクト・粒子・ダメージ数字より後に描き、白飛びでも埋もれさせない。
   予告は色だけでなく斜線ハッチ＋点滅（形）でも示す。fx濃さ設定の影響を受けない。 */
function hatchCircle(x,y,r,stroke,fill,alpha){
  ctx.save(); ctx.translate(x,y);
  ctx.beginPath(); ctx.arc(0,0,r,0,TAU);
  ctx.fillStyle=fill; ctx.globalAlpha=alpha; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.strokeStyle=stroke; ctx.lineWidth=2; ctx.globalAlpha=alpha*0.55;
  ctx.beginPath();
  for(let d=-r*2;d<r*2;d+=17){ ctx.moveTo(d,-r); ctx.lineTo(d+r,r); }
  ctx.stroke(); ctx.restore();
  ctx.globalAlpha=alpha;
  ctx.beginPath(); ctx.arc(0,0,r,0,TAU);
  ctx.strokeStyle='rgba(10,0,20,0.85)'; ctx.lineWidth=5; ctx.stroke();
  ctx.beginPath(); ctx.arc(0,0,r,0,TAU);
  ctx.strokeStyle=stroke; ctx.lineWidth=2.6; ctx.stroke();
  ctx.restore(); ctx.globalAlpha=1; }
function drawDangerLayer(inView){
  const blink=reducedMotionOn()?1:0.72+0.28*Math.sin(AT*16);
  /* 敵の毒沼（踏むとダメージ） */
  for(const z of S.zones){ if(z.kind!=='epoison'||!inView(z.x,z.y,z.rad+40)) continue;
    hatchCircle(z.x,z.y,z.rad,'#c6ff7a','rgba(140,220,40,0.10)',0.55); }
  /* 敵ごとの予告 */
  for(const e of S.enemies){ if(e.dead||!inView(e.x,e.y,420)) continue;
    if(e.beh==='charge' && e.state===1){
      /* 突進レーン: 照準方向へ斜線ハッチの帯＋矢印。残り時間で点滅が速くなる */
      const a=e.chargeA!==undefined?e.chargeA:Math.atan2(S.py-e.y,S.px-e.x);
      const len=360, wid=Math.max(44,e.r*1.7);
      const urgency=1-Math.max(0,e.behT/0.55);
      const bl=reducedMotionOn()?1:0.65+0.35*Math.sin(AT*(14+urgency*22));
      ctx.save(); ctx.translate(e.x,e.y); ctx.rotate(a);
      ctx.beginPath(); ctx.rect(0,-wid/2,len,wid);
      ctx.fillStyle=`rgba(255,40,70,${0.13+urgency*0.13})`; ctx.fill();
      ctx.save(); ctx.clip();
      ctx.strokeStyle=`rgba(255,90,110,${0.5*bl})`; ctx.lineWidth=3;
      ctx.beginPath();
      for(let d=-wid;d<len+wid;d+=20){ ctx.moveTo(d,-wid/2); ctx.lineTo(d+wid,wid/2); }
      ctx.stroke(); ctx.restore();
      ctx.strokeStyle=`rgba(255,60,90,${0.95*bl})`; ctx.lineWidth=3;
      ctx.strokeRect(0,-wid/2,len,wid);
      ctx.fillStyle=`rgba(255,60,90,${0.95*bl})`;
      ctx.beginPath(); ctx.moveTo(len+20,0); ctx.lineTo(len-8,-wid*0.42);
      ctx.lineTo(len-8,wid*0.42); ctx.closePath(); ctx.fill();
      ctx.restore(); }
    else if(e.beh==='explode'){
      /* 爆発範囲（倒した瞬間に半径110）。HPが減るほど濃く点滅 */
      const frac=e.hp/e.maxHp;
      if(frac<0.65) hatchCircle(e.x,e.y,110,'#ff7043','rgba(255,90,30,0.10)',
        (frac<0.32?0.95*blink:0.6)); }
    else if(e.beh==='frost' && e.behT<0.75 && Math.hypot(S.px-e.x,S.py-e.y)<340){
      /* 氷結ブレスの範囲予告（半径170、発動直前のみ） */
      hatchCircle(e.x,e.y,170,'#81d4fa','rgba(100,200,255,0.10)',0.8*blink); } }
  /* 氷柱の落下予告 */
  for(const hz of S.hazards){ if(!inView(hz.x,hz.y,hz.rad+80)) continue;
    const k=1-Math.max(0,hz.t/0.95);
    hatchCircle(hz.x,hz.y,hz.rad,'#b3e5fc','rgba(150,220,255,0.14)',0.65+0.35*k*blink);
    ctx.beginPath(); ctx.arc(hz.x,hz.y,hz.rad*k,0,TAU);
    ctx.fillStyle='rgba(200,240,255,0.30)'; ctx.fill();
    ctx.beginPath(); ctx.arc(hz.x,hz.y,Math.max(2,hz.rad*(1-k)),0,TAU);
    ctx.strokeStyle='rgba(255,255,255,0.95)'; ctx.lineWidth=2.4; ctx.stroke();
    const im=imgs.fx_frost;
    if(im&&im.complete&&im.naturalWidth){ ctx.save();
      ctx.translate(hz.x,hz.y-(1-k)*190); ctx.scale(0.8,1.25);
      ctx.globalAlpha=0.4+k*0.6;
      const sz=hz.rad*1.5; ctx.drawImage(im,-sz/2,-sz/2,sz,sz); ctx.restore(); } }
  /* 敵弾: 尾＋暗い輪郭＋白芯で、どんな背景でも見失わない */
  const epIm=imgs.fx_eproj;
  for(const p of S.eprojs){ if(!inView(p.x,p.y,80)) continue;
    const a=Math.atan2(p.vy,p.vx);
    const ef=1+Math.sin(AT*21+p.x*0.06)*Math.sin(AT*8.9+p.y*0.05)*0.16;
    ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(a);
    ctx.strokeStyle='rgba(255,60,120,0.55)'; ctx.lineWidth=5; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(-34,0); ctx.lineTo(-8,0); ctx.stroke();
    ctx.beginPath(); ctx.arc(0,0,13.5,0,TAU);
    ctx.fillStyle='rgba(30,0,26,0.88)'; ctx.fill();
    ctx.strokeStyle='#ff2e7e'; ctx.lineWidth=2.6; ctx.stroke();
    if(epIm&&epIm.complete&&epIm.naturalWidth){
      ctx.scale(1.25*ef,0.88); ctx.drawImage(epIm,-21,-21,42,42);
      ctx.scale(1/(1.25*ef),1/0.88); }
    ctx.beginPath(); ctx.arc(0,0,4.6,0,TAU);
    ctx.fillStyle='#ffffff'; ctx.fill();
    ctx.restore(); }
  /* 自キャラ強調: 足元リング（設定連動）＋頭上HPバー（常時） */
  if(meta.settings.playerMark){
    ctx.save(); ctx.translate(S.px,S.py+26);
    ctx.beginPath(); ctx.ellipse(0,0,31,10.5,0,0,TAU);
    ctx.strokeStyle='rgba(6,20,34,0.9)'; ctx.lineWidth=5.4; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0,0,31,10.5,0,0,TAU);
    ctx.strokeStyle='rgba(55,224,255,0.95)'; ctx.lineWidth=2.8; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0,0,31+Math.sin(AT*4)*3.4,10.5+Math.sin(AT*4)*1.3,0,0,TAU);
    ctx.strokeStyle='rgba(55,224,255,0.32)'; ctx.lineWidth=5; ctx.stroke();
    /* 向きの小さな三角 */
    ctx.fillStyle='rgba(55,224,255,0.95)';
    ctx.beginPath(); ctx.moveTo(S.face*40,0); ctx.lineTo(S.face*31,-4.5);
    ctx.lineTo(S.face*31,4.5); ctx.closePath(); ctx.fill();
    ctx.restore(); }
  { const frac=Math.max(0,Math.min(1,S.hp/S.maxHp)), bw=46, bh=6.5;
    const bx=S.px-bw/2, by=S.py-56;
    ctx.fillStyle='rgba(5,0,18,0.82)'; ctx.fillRect(bx-1.5,by-1.5,bw+3,bh+3);
    ctx.strokeStyle='rgba(255,255,255,0.85)'; ctx.lineWidth=1.2;
    ctx.strokeRect(bx-1.5,by-1.5,bw+3,bh+3);
    ctx.fillStyle=frac>0.5?'#69f0ae':frac>0.28?'#ffd740':'#ff5252';
    if(frac<=0.28 && !reducedMotionOn()) ctx.globalAlpha=0.65+0.35*Math.sin(AT*10);
    ctx.fillRect(bx,by,bw*frac,bh); ctx.globalAlpha=1; }
}
function draw(){
  lateFxDim = S.chapter>=9?0.85:S.chapter>=7?0.9:1;
  ctx.setTransform(DPR,0,0,DPR,0,0);
  const shakeF=reducedMotionOn()?0:meta.settings.shake;
  const shx=S.shake?(Math.random()-0.5)*S.shake*shakeF:0,
        shy=S.shake?(Math.random()-0.5)*S.shake*shakeF:0;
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
  /* 章が進むほど霧が濃くなる（後半は4枚目追加。低画質では増やさない） */
  const fogN=(S.chapter>=6 && particleFactor()>=0.6)?4:3;
  ctx.globalAlpha=Math.min(1,0.68+(S.chapter||0)*0.055);
  for(let i=0;i<fogN;i++){ const fx=((i*397-camX*0.32+AT*9*(i%2?1:-1))%(W+520)+(W+520))%(W+520)-260;
    const fy=((i*281-camY*0.32)%(H+420)+(H+420))%(H+420)-210+Math.sin(AT*0.24+i*1.7)*22;
    ctx.drawImage(draw._fog,fx-230,fy-230,460,460); }
  ctx.globalAlpha=1;
  ctx.save(); ctx.globalCompositeOperation='lighter';
  for(let i=0;i<28;i++){ const mx=((i*173.3-camX*0.55+AT*(7+(i%3)*4))%(W+40)+(W+40))%(W+40)-20;
    const my=((i*269.7-camY*0.55-AT*5)%(H+40)+(H+40))%(H+40)-20+Math.sin(AT*0.9+i*2.1)*7;
    ctx.globalAlpha=0.10+0.13*(0.5+0.5*Math.sin(AT*1.7+i*2.7));
    ctx.fillStyle=i%4?S.stage.mote[0]:S.stage.mote[1];
    ctx.beginPath(); ctx.arc(mx,my,i%5?1.7:2.7,0,TAU); ctx.fill(); }
  ctx.restore(); ctx.globalAlpha=1;
  ctx.save(); ctx.translate(-camX,-camY);
  const inView=(x,y,m=260)=>x>camX-m&&x<camX+W+m&&y>camY-m&&y<camY+H+m;
  /* ステージ床ギミック: 氷結=滑る氷床、深淵=溶岩地帯 */
  for(const z of S.floorZones){ if(!inView(z.x,z.y,z.rad+60)) continue;
    ctx.save(); ctx.translate(z.x,z.y);
    if(z.kind==='ice'){
      ctx.beginPath(); ctx.ellipse(0,0,z.rad,z.rad*0.72,0,0,TAU);
      ctx.fillStyle='rgba(150,225,255,0.20)'; ctx.fill();
      ctx.strokeStyle='rgba(200,245,255,0.55)'; ctx.lineWidth=2; ctx.stroke();
      ctx.strokeStyle='rgba(230,250,255,0.35)'; ctx.lineWidth=1.4;
      for(let i=0;i<5;i++){ const a=z.seed+i*1.26;
        ctx.beginPath(); ctx.moveTo(Math.cos(a)*z.rad*0.15,Math.sin(a)*z.rad*0.11);
        ctx.lineTo(Math.cos(a+0.4)*z.rad*0.55,Math.sin(a+0.4)*z.rad*0.4);
        ctx.lineTo(Math.cos(a+0.15)*z.rad*0.85,Math.sin(a+0.15)*z.rad*0.6); ctx.stroke(); }
      const gl=0.5+0.5*Math.sin(AT*2.2+z.seed*3);
      ctx.beginPath(); ctx.ellipse(-z.rad*0.3,-z.rad*0.25,z.rad*0.34,z.rad*0.1,-0.5,0,TAU);
      ctx.fillStyle=`rgba(255,255,255,${0.10+gl*0.10})`; ctx.fill();
    } else { /* lava: 溶岩はうねって泡立つ。回さない */
      ctx.beginPath(); ctx.ellipse(0,0,z.rad,z.rad*0.74,0,0,TAU);
      const lg=ctx.createRadialGradient(0,0,z.rad*0.1,0,0,z.rad);
      lg.addColorStop(0,'rgba(255,190,60,0.55)'); lg.addColorStop(0.6,'rgba(255,90,20,0.42)');
      lg.addColorStop(1,'rgba(160,30,10,0.30)');
      ctx.fillStyle=lg; ctx.fill();
      ctx.strokeStyle='rgba(255,150,60,0.6)'; ctx.lineWidth=2.4; ctx.stroke();
      for(let i=0;i<8;i++){ const ph=((AT*0.55+i/8+z.seed)%1+1)%1;
        const bx=Math.sin(i*2.399+z.seed*5)*z.rad*0.62, by=Math.cos(i*1.71+z.seed)*z.rad*0.42;
        ctx.globalAlpha=(1-ph)*0.75; ctx.fillStyle='#ffd54f';
        ctx.beginPath(); ctx.arc(bx,by,2.5+ph*6,0,TAU); ctx.fill(); }
      ctx.globalAlpha=1;
      risingMotes(0,0,z.rad*0.7,5,'#ffab91',z.seed,54); }
    ctx.restore(); }
  drawDecor(camX,camY);
  /* フィールドイベント（祭壇・商人・守護者） */
  for(const ev of S.events){ if(!inView(ev.x,ev.y,160)) continue;
    const def=EVENT_DEFS[ev.kind], bob=Math.sin(AT*2.6+ev.x*0.02)*4;
    ctx.save(); ctx.translate(ev.x,ev.y);
    ctx.beginPath(); ctx.ellipse(0,30,44,13,0,0,TAU);
    ctx.fillStyle='rgba(0,0,0,0.4)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(0,28,52+Math.sin(AT*3+ev.y)*4,15,0,0,TAU);
    ctx.strokeStyle=ev.kind==='guardian'?'rgba(255,215,64,0.8)':'rgba(139,233,255,0.75)';
    ctx.lineWidth=2.6; ctx.stroke();
    const gg=ctx.createRadialGradient(0,-6,4,0,-6,66);
    gg.addColorStop(0,ev.kind==='altar'?'rgba(186,104,255,0.4)':'rgba(255,224,130,0.36)');
    gg.addColorStop(1,'rgba(255,224,130,0)');
    ctx.fillStyle=gg; ctx.beginPath(); ctx.arc(0,-6,66,0,TAU); ctx.fill();
    ctx.restore();
    if(ev.kind==='guardian') fxAt('fx_chest',ev.x,ev.y+8,62,0,1);
    fxAt(def.fx,ev.x,ev.y-18+bob,ev.kind==='merchant'?58:66,0,0.96);
    risingMotes(ev.x,ev.y+18,30,6,ev.kind==='altar'?'#ce93d8':'#ffe082',ev.x*0.01,66);
    ctx.font='900 14px system-ui'; ctx.textAlign='center';
    ctx.strokeStyle='rgba(0,0,0,0.85)'; ctx.lineWidth=4;
    const label=`${def.icon} ${def.name}`;
    ctx.strokeText(label,ev.x,ev.y-58+bob); ctx.fillStyle='#fff8e1';
    ctx.fillText(label,ev.x,ev.y-58+bob); }
  /* 氷柱の落下予告は最前面の危険レイヤーで描く（drawDangerLayer） */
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
    const age=Math.max(0,S.t-(e.bornT??S.t)), popK=clamp01(age/0.3);
    let bob=0, tilt=0, esx=1, esy=1, jx=0, twist=0, gaitPh=0, fly=false;
    const w=e.wob, kind=e.elite||e.boss?'elite':e.kind;
    /* 通常敵9種の歩行感: 跳ね/羽ばたき/行進/小走り/重い揺れ＋体の捻り(twist)。
       生成シートではなく手続きアニメ強化で対応（素材増なし） */
    if(kind==='slime'||kind==='splitter'){ const q=Math.sin(w*1.5); esy=1-q*0.17; esx=1+q*0.17;
      bob=-Math.max(0,q)*5; gaitPh=w*1.5; twist=Math.sin(w*1.5)*0.05; }
    else if(kind==='bat'||kind==='medic'){ const q=Math.sin(w*3.1); esy=1+q*0.2; esx=1-q*0.07;
      bob=q*6-3; tilt=Math.sin(w*1.55)*0.24; gaitPh=w*3.1; fly=true; }
    else if(kind==='skeleton'||kind==='aegis'){ tilt=Math.sin(w*3.6)*0.065; jx=Math.sin(w*7.2)*1.4;
      bob=Math.abs(Math.sin(w*1.8))*-3; gaitPh=w*3.6; twist=Math.sin(w*3.6)*0.09; }
    else if(kind==='imp'||kind==='archer'){ const q=Math.abs(Math.sin(w*1.9)); bob=-q*8;
      esy=1+(q-0.5)*0.14; tilt=Math.sin(w*1.9)*0.1; gaitPh=w*3.8; twist=Math.sin(w*3.8)*0.08; }
    else if(kind==='ogre'){ bob=Math.sin(w*0.62)*3.4; const br=1+Math.sin(w*0.62+1.2)*0.028;
      esx=br; esy=2-br; tilt=Math.sin(w*0.62)*0.035; gaitPh=w*1.24; twist=Math.sin(w*0.62)*0.045; }
    else { const rage=e.hp<e.maxHp*0.35, q=Math.sin(AT*(rage?5.2:2.7)+w);
      esx=1+q*0.045; esy=1-q*0.045; bob=q*3.4; tilt=Math.sin(AT*1.9+w)*0.04;
      gaitPh=AT*2.7+w; twist=Math.sin(AT*2.7+w)*0.03;
      if(rage) jx=(Math.random()-0.5)*3.2; }
    if(e.beh==='charge' && e.state===1){ esy*=0.82; esx*=1.16; jx+=(Math.random()-0.5)*3; }
    if(e.beh==='charge' && e.state===2){ esx*=1.14; esy*=0.9; tilt+=0.12*(S.px>=e.x?1:-1); }
    const sq=(e.squashT||0)/0.16; if(sq>0){ esx*=1+sq*0.24; esy*=1-sq*0.24; }
    const enterK=e.enterT>0?clamp01(1-e.enterT/0.9):1;
    const popScale=(0.25+0.75*easeOutBack(popK))*(e.enterT>0?1.55-0.55*easeOutCubic(enterK):1);
    const face=S.px>=e.x?1:-1;
    /* 影は歩行位相で伸縮し、接地感を出す。飛行種は小さく薄く */
    const shStretch=1+Math.sin(gaitPh)*0.13;
    ctx.beginPath(); ctx.ellipse(e.x,e.y+e.r*0.85,
      Math.max(0.1,e.r*0.95*esx*popScale*shStretch*(fly?0.7:1)),e.r*0.36,0,0,TAU);
    ctx.fillStyle=fly?'rgba(0,0,0,0.28)':'rgba(0,0,0,0.46)'; ctx.fill();
    /* 足元の歩行ダスト（左右交互。低画質では省略） */
    if(!fly && !(e.elite||e.boss) && particleFactor()>=0.6){
      const step=Math.sin(gaitPh);
      ctx.fillStyle='rgba(190,170,255,0.20)';
      ctx.beginPath(); ctx.ellipse(e.x-face*e.r*0.5,e.y+e.r*0.92,
        e.r*0.34*(0.6+Math.max(0,step)*0.7),e.r*0.13,0,0,TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(e.x+face*e.r*0.5,e.y+e.r*0.92,
        e.r*0.34*(0.6+Math.max(0,-step)*0.7),e.r*0.13,0,0,TAU); ctx.fill(); }
    if(age<0.32){ ctx.beginPath(); ctx.ellipse(e.x,e.y+e.r*0.8,e.r*(0.4+age*2.6),e.r*0.36*(0.4+age*2.6),0,0,TAU);
      ctx.strokeStyle=`rgba(139,233,255,${0.65*(1-age/0.32)})`; ctx.lineWidth=2.6; ctx.stroke(); }
    if(e.enterT>0 && (e.elite||e.boss)){ const ek=1-enterK;
      ctx.beginPath(); ctx.arc(e.x,e.y,e.r+16+ek*120,0,TAU);
      ctx.strokeStyle=e.boss?`rgba(255,46,99,${ek*0.8})`:`rgba(255,215,64,${ek*0.8})`;
      ctx.lineWidth=4; ctx.stroke(); }
    const im=imgs[e.art]||imgs[e.kind];
    ctx.save(); ctx.translate(e.x+jx,e.y+bob); ctx.rotate(tilt);
    ctx.scale(face*esx*popScale,esy*popScale);
    if(twist) ctx.transform(1,0,twist,1,0,0); /* 体の捻り */
    const baseAlpha=clamp01(age/0.16)*(e.enterT>0?0.35+0.65*enterK:1);
    /* 輪郭シルエット（エリート/ボス常時、通常敵は中画質以上。FPS自動で自動的に切れる） */
    if((e.elite||e.boss) || particleFactor()>=0.7){
      const sil=silhouetteOf(e.art);
      if(sil){ ctx.globalAlpha=baseAlpha*0.55;
        const ss=e.size*1.09;
        ctx.drawImage(sil,-ss/2,-ss/2,ss,ss); } }
    ctx.globalAlpha=baseAlpha;
    const filters=[];
    if(e.tint) filters.push(`hue-rotate(${e.tint}deg)`);
    if((e.elite||e.boss) && e.hp<e.maxHp*0.35) filters.push('saturate(1.9) hue-rotate(-28deg) brightness(1.12)');
    if(e.flash>0) filters.push('brightness(2.4)');
    if(e.frozenT>0) filters.push('brightness(1.5) saturate(0.4)');
    if(filters.length) ctx.filter=filters.join(' ');
    if(im&&im.complete&&im.naturalWidth) ctx.drawImage(im,-e.size/2,-e.size/2,e.size,e.size);
    ctx.restore(); ctx.globalAlpha=1;
    if(e.beh==='aegis'){ const fa=Math.atan2(S.py-e.y,S.px-e.x);
      ctx.save(); ctx.translate(e.x,e.y);
      ctx.beginPath(); ctx.arc(0,0,e.r+13,fa-1.05,fa+1.05);
      ctx.strokeStyle='rgba(128,216,255,0.9)'; ctx.lineWidth=5; ctx.lineCap='round'; ctx.stroke();
      ctx.beginPath(); ctx.arc(0,0,e.r+13,fa-1.05,fa+1.05);
      ctx.strokeStyle='rgba(255,255,255,0.55)'; ctx.lineWidth=2; ctx.stroke();
      ctx.restore(); }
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
  if(laserLv){ const n=1+Math.floor(laserLv/2)+(S.evos.evo_laser?1:0), len=340*S.stats.area, im=imgs.fx_laser;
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
  if(droneLv){ const n=1+Math.floor((droneLv-1)/2)+(S.evos.evo_drone?2:0);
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
    const bk=clamp01(1-b.t/0.32);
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
    else if(p.kind==='cross') drawFx('fx_cross',(p.ev?70:52)*spawnPop,p.rot||0);
    else if(p.kind==='axe') drawFx('fx_axe',(p.ev?84:60)*spawnPop,p.rot||0);
    else if(p.kind==='shuriken') drawFx('fx_shuriken',(p.ev?56:46)*spawnPop,(p.rot||0)*1.6);
    else if(p.kind==='wave'){ ctx.rotate(va); drawAnim('an_slash',cycFrame(AT+(p.age||0),10,4,true),(p.ev?128:88)*spawnPop,0,1,1.22*flick,0.94); }
    else if(p.kind==='spear'){ ctx.rotate(va); drawFx('fx_spear',(p.ev?88:68)*spawnPop,0,1,1.3,0.88); }
    else { ctx.rotate(va); drawFx('fx_bolt',46*spawnPop,0,1,1.25*flick,0.9); }
    ctx.restore(); }
  /* 敵弾は最前面の危険レイヤーで描く（drawDangerLayer） */
  /* ペット */
  if(S.pet){ const pet=S.pet, hover=pet.id==='drone';
    const bobY=hover?Math.sin(AT*5.2)*4:Math.abs(Math.sin(AT*9))*3;
    ctx.beginPath(); ctx.ellipse(pet.x,pet.y+22,17,6,0,0,TAU);
    ctx.fillStyle='rgba(0,0,0,0.38)'; ctx.fill();
    ctx.save(); ctx.translate(pet.x,pet.y-bobY); ctx.scale(pet.face,1);
    const pim=imgs[hover?'fx_drone':'fx_wolf'];
    if(pim&&pim.complete&&pim.naturalWidth){
      const sz=hover?42:50; ctx.drawImage(pim,-sz/2,-sz/2,sz,sz); }
    ctx.restore();
    ctx.font='900 11px system-ui'; ctx.textAlign='center';
    ctx.strokeStyle='rgba(0,0,0,0.8)'; ctx.lineWidth=3;
    const pnm=petDisplayName(pet.id);
    ctx.strokeText(pnm,pet.x,pet.y-34-bobY);
    ctx.fillStyle='#ffb3c6'; ctx.fillText(pnm,pet.x,pet.y-34-bobY); }
  /* player（足元リングは最前面の危険レイヤーで描く） */
  const popAge=AT-S.levelPopAt, popK=popAge<0.55?clamp01(popAge/0.55):1;
  const jumpY=popK<1?-Math.sin(popK*Math.PI)*30:0;
  const speedRatio=Math.min(1,Math.hypot(S.pvx,S.pvy)/215);
  const stride=S.moving?Math.sin(S.walkT):0;
  ctx.beginPath(); ctx.ellipse(S.px,S.py+26,22*(1+jumpY/90)*(1+Math.abs(stride)*0.16),8,0,0,TAU);
  ctx.fillStyle=`rgba(0,0,0,${0.46+jumpY/160})`; ctx.fill();
  if(S.moving){ /* 足元の接地ダスト（左右交互） */
    ctx.fillStyle='rgba(150,230,255,0.22)';
    ctx.beginPath(); ctx.ellipse(S.px-13,S.py+28,9*(0.6+Math.max(0,stride)*0.8),3.4,0,0,TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(S.px+13,S.py+28,9*(0.6+Math.max(0,-stride)*0.8),3.4,0,0,TAU); ctx.fill(); }
  for(const a of S.after||[]){ if(!imgs.hero||!imgs.hero.complete||!imgs.hero.naturalWidth) break;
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
  if(S.moving) ctx.transform(1,0,Math.sin(S.walkT)*0.055,1,0,0); /* 体の捻り */
  if(imgs.hero && imgs.hero.complete&&imgs.hero.naturalWidth){
    if(S.moving){ /* 脚の残像: 下半身ストリップを歩行位相で前後にずらす */
      const nw=imgs.hero.naturalWidth, nh=imgs.hero.naturalHeight;
      ctx.globalAlpha=0.30;
      ctx.drawImage(imgs.hero,0,nh*0.66,nw,nh*0.34,-34+stride*6,-40+68*0.66,68,68*0.34);
      ctx.globalAlpha=0.16;
      ctx.drawImage(imgs.hero,0,nh*0.66,nw,nh*0.34,-34-stride*6,-40+68*0.66,68,68*0.34);
      ctx.globalAlpha=1; }
    if(S.hurtCd>0.12){ ctx.globalAlpha=Math.sin(AT*46)>0?1:0.42; ctx.filter='brightness(2.1) saturate(0.55)'; }
    ctx.drawImage(imgs.hero,-34,-40,68,68); }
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
    ctx.font=`900 ${Math.round((t.big?22:14)*meta.settings.dmgSize)}px system-ui`; ctx.fillStyle=t.c||'#fff';
    ctx.strokeStyle='rgba(0,0,0,0.75)'; ctx.lineWidth=3.5;
    ctx.strokeText(t.v,0,0); ctx.fillText(t.v,0,0); ctx.restore(); }
  ctx.globalAlpha=1;
  drawDangerLayer(inView);
  ctx.restore();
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
  /* イベント方向マーカー（画面外の祭壇・商人・守護者） */
  for(const ev of S.events){
    const sx=ev.x-camX, sy=ev.y-camY;
    if(sx>-30&&sx<W+30&&sy>-30&&sy<H+30) continue;
    const cx=Math.max(36,Math.min(W-36,sx)), cy=Math.max(126,Math.min(H-40,sy));
    const dist=Math.round(Math.hypot(ev.x-S.px,ev.y-S.py)/50);
    ctx.save(); ctx.translate(cx,cy+Math.sin(AT*4+ev.x)*3);
    ctx.beginPath(); ctx.arc(0,0,21,0,TAU);
    ctx.fillStyle='rgba(10,4,32,0.85)'; ctx.fill();
    ctx.strokeStyle=ev.kind==='guardian'?'#ffd740':'#37e0ff'; ctx.lineWidth=2.2; ctx.stroke();
    ctx.font='19px system-ui'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(EVENT_DEFS[ev.kind].icon,0,1);
    ctx.font='900 10px system-ui'; ctx.fillStyle='#ffe082';
    ctx.fillText(dist+'m',0,30); ctx.restore(); }
  ctx.textBaseline='alphabetic';
  /* ビネットはオフスクリーンに焼いて1枚描画（毎フレームのグラデーション塗りを回避） */
  if(!draw._vgCv || draw._vgW!==W || draw._vgH!==H){
    const c=document.createElement('canvas'); c.width=Math.max(2,W); c.height=Math.max(2,H);
    const g=c.getContext('2d');
    const vg=g.createRadialGradient(W/2,H/2,Math.min(W,H)*0.42,W/2,H/2,Math.max(W,H)*0.75);
    vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(5,0,20,0.55)');
    g.fillStyle=vg; g.fillRect(0,0,W,H);
    draw._vgCv=c; draw._vgW=W; draw._vgH=H; }
  ctx.drawImage(draw._vgCv,0,0,W,H);
  /* 深淵回廊: 後半章は闇で視界が狭まる */
  if(S.stageId==='abyss' && S.chapter>=6 && S.mode==='play'){
    const bucket=S.chapter>=8?2:1;
    if(!draw._dark || draw._darkKey!==bucket+'/'+W+'x'+H){
      const vr=Math.min(W,H)*(bucket===2?0.42:0.55);
      const dg=ctx.createRadialGradient(W/2,H/2,vr*0.45,W/2,H/2,vr*1.5);
      dg.addColorStop(0,'rgba(2,0,10,0)'); dg.addColorStop(1,'rgba(2,0,10,0.88)');
      draw._dark=dg; draw._darkKey=bucket+'/'+W+'x'+H; }
    ctx.fillStyle=draw._dark; ctx.fillRect(0,0,W,H); }
  if(S.hurtVisT>0){ ctx.fillStyle=`rgba(255,0,60,${0.16*(S.hurtVisT/0.34)})`; ctx.fillRect(0,0,W,H); }
  if(S.hp<S.maxHp*0.3 && S.mode==='play'){ ctx.fillStyle=`rgba(255,0,40,${0.05+0.04*Math.sin(S.t*6)})`; ctx.fillRect(0,0,W,H); }
}
function loop(now){ raf=requestAnimationFrame(loop); if(!S) return;
  const rawDt=(now-lastT)/1000;
  const dt=Math.max(0,Math.min(0.05,rawDt)); lastT=now; /* rAF時刻逆転でdt負にしない */
  if(rawDt>0.001 && rawDt<0.5 && S.mode==='play'){
    fpsEma=fpsEma*0.95+(1/rawDt)*0.05; fpsCheckT+=rawDt;
    if(meta.settings.quality==='auto' && fpsCheckT>2){ fpsCheckT=0;
      if(fpsEma<45 && autoQLevel<2){ autoQLevel++; applySettings(); }
      else if(fpsEma>57 && autoQLevel>0){ autoQLevel--; applySettings(); } } }
  if(S.mode==='play'){ AT+=dt; update(dt); if(S) draw(); }
  else if(needsDraw){ needsDraw=false; draw(); } /* ポーズ/選択/結果中は描画を止めて電池を節約 */ }
document.addEventListener('visibilitychange',()=>{ if(document.hidden){
  if(S && S.mode==='play') pauseGame();
  for(const k of Object.keys(keys)) keys[k]=false; joy=null; $('stick').classList.add('hidden');
  recordRun(); if(S) S.recorded=false; saveRunSnapshot(); saveMeta(); } });
addEventListener('blur',()=>{ for(const k of Object.keys(keys)) keys[k]=false; });
addEventListener('pagehide',()=>{ recordRun(); if(S) S.recorded=false;
  saveRunSnapshot(); saveMeta(); });
function dexHtml(tab){
  if(tab==='ach'){ const got=ACHS.filter(a=>meta.ach[a.id]).length;
    return `<div class="dexHead">実績 ${got}/${ACHS.length}（累計撃破${meta.life.kills}・ボス${meta.life.bossKills}・クリア${meta.life.clears}回）</div>`+
      ACHS.map(a=>`<div class="dexRow${meta.ach[a.id]?' got':''}"><span class="dic">${a.icon}</span><div><b>${a.name}</b> <span class="lv">💎${a.soul}</span><div class="ds">${a.desc}${meta.ach[a.id]?'':'（未達成）'}</div></div></div>`).join(''); }
  if(tab==='enemy'){ const c=meta.collection;
    return `<div class="dexHead">通常敵 ${Object.keys(ETYPES).length}種・エリート/ボス ${ELITES.length}種（遭遇 ${Object.keys(c.eliteSeen).length}/${ELITES.length}）</div>`+
      Object.entries(ETYPES).map(([id,e])=>`<div class="dexRow${c.enemySeen[id]?' got':''}"><span class="dic">${iconHtml(e.art||id,'👾')}</span><div><b>${e.name}</b> <span class="lv">遭遇${c.enemySeen[id]||0}・撃破${c.enemyKills[id]||0}</span><div class="ds">${e.desc}</div></div></div>`).join('')+
      ELITES.map(e=>`<div class="dexRow${c.eliteSeen[e.id]?' got':''}"><span class="dic">${iconHtml(e.art,'👹')}</span><div><b>${e.name}</b>${e.boss?' <span class="lv">BOSS</span>':''} <span class="lv">遭遇${c.eliteSeen[e.id]||0}・撃破${c.eliteKills[e.id]||0}</span><div class="ds">行動：${e.beh}／${Math.floor(e.from/60)}分〜出現</div></div></div>`).join(''); }
  if(tab==='passive'){ return `<div class="dexHead">パッシブ ${Object.keys(STATS).length}種</div>`+
      Object.entries(STATS).map(([id,st])=>{ const el=PASSIVE_ELEMENT[id]?ELEMENTS[PASSIVE_ELEMENT[id]]:null;
        return `<div class="dexRow"><span class="dic">${iconHtml(PASSIVE_ICON[id],st.icon)}</span><div><b>${st.name}</b>${el?` <span class="lv">${el.icon}${el.name}属性</span>`:''}<div class="ds">${st.desc}</div></div></div>`; }).join(''); }
  const c=meta.collection;
  return `<div class="dexHead">武器 ${Object.keys(WEAPONS).length}種・進化 ${Object.keys(EVOS).length}種（進化コンプ ${Object.keys(c.evoGot).length}/${Object.keys(EVOS).length}・同属性3種で与ダメ+10%、5種で+25%）</div>`+
    Object.entries(WEAPONS).map(([id,w])=>{ const locked=!weaponUnlocked(id);
      const f=evoForWeapon(id), el=ELEMENTS[WEAPON_ELEMENT[id]];
      const evoDone=f&&c.evoGot[f[0]];
      return `<div class="dexRow${locked?' locked':evoDone?' got':''}"><span class="dic">${iconHtml(WICON[id],w.icon)}</span><div><b>${w.name}</b> <span class="lv">${el.icon}${el.name}属性</span>${locked?` <span class="lv">🔒💎${LOCKED_WEAPONS[id]}</span>`:''} <span class="lv">使用${c.weaponUse[id]||0}回・最高Lv${c.weaponMaxLv[id]||0}${evoDone?'・進化済🌟':''}</span><div class="ds">${w.desc}・${weaponInfo(id,0)}</div>${f?`<div class="recipe">進化「${f[1].name.replace('進化：','')}」＝Lv5＋${STATS[f[1].need].name}Lv3</div>`:''}</div></div>`; }).join('');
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
loadFxAssets();
if('serviceWorker' in navigator){ try{ navigator.serviceWorker.register('../../../sw.js',{scope:'../../../'}).catch(()=>{}); }catch(_){} }
globalThis.__neonSurvivor={ get state(){return S;}, start:startGame,
  counts:{weapons:Object.keys(WEAPONS).length, stats:Object.keys(STATS).length,
    evos:Object.keys(EVOS).length, elites:ELITES.length,
    stages:Object.keys(STAGES).length, chars:Object.keys(CHARS).length},
  spawnEliteById(id,boss=false){ const d=ELITES.find(e=>e.id===id); return d?spawnElite(d,boss):null; },
  openChest, gainXp,
  debug:{ update, endRun, skillPool, drawPicks, applyPick, spawnFinalBoss, renderSelect, renderMeta,
    hurtPlayer, spawnEnemy, spawnPattern, recordRun, openLevelUp, checkAchievements, dexHtml,
    spawnEvent, triggerEvent, challengeDef, elementCounts, refreshSynergy, startGame, damage,
    applySettings, renderSettingsTab, renderRunes, renderPets, renderCollection,
    scoreOf, buildCodeOf, encodeCode, decodeCode, validBuildPayload,
    saveRunSnapshot, loadRunSnapshot, clearRunSnapshot, seasonDef, masteryTier,
    condMet, openChest, updatePet, effDprCap, particleFactor, fxAlphaFactor,
    get meta(){return meta;}, get runGen(){return runGen;},
    get assetsLoaded(){return fxAssetsLoaded;}, drawDangerLayer, drawDecor,
    get autoQLevel(){return autoQLevel;}, set autoQLevel(v){autoQLevel=v;},
    defs:{WEAPONS,STATS,EVOS,STAGES,CHARS,CHAPTERS,LOCKED_WEAPONS,DIFFS,ACHS,ELITES,
      ELEMENTS,WEAPON_ELEMENT,PASSIVE_ELEMENT,CONTRACTS,MODES,ETYPES,RUNES,PETS,SEASONS} } };
})();
