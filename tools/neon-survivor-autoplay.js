#!/usr/bin/env node
'use strict';
/*
 * ネオンサバイバー 自動プレイ回帰スクリプト
 *
 * 使い方:
 *   node tools/neon-survivor-autoplay.js                 # 通常モード6回（素の状態・シード固定）
 *   node tools/neon-survivor-autoplay.js --runs 10 --seed 42
 *   node tools/neon-survivor-autoplay.js --mode short    # normal|short|rush
 *   node tools/neon-survivor-autoplay.js --stage frost --char mage --diff 1
 *   node tools/neon-survivor-autoplay.js --unlock-all    # 武器/ステージ/キャラ解放済み（メタ強化なし）
 *   node tools/neon-survivor-autoplay.js --json          # 機械可読JSONで出力
 *
 * 仕組み: DOMスタブ＋仮想時計＋シード付き乱数で game.js をそのまま読み込み、
 * キー入力（keydown/keyup）と3択ボタンのクリックという実入力経路で高速実行する。
 * 移動は16方向候補のスコアリング（敵・敵弾・予告回避＋ジェム/宝箱/イベント吸引）、
 * 3択は進化条件を優先するヒューリスティック。素材（assets*.js）は読み込まない。
 * 数値変更のたびにクリア率・進化到達数・最終ボス撃破時間の回帰確認に使う。
 * 基準（第1段階前・素スマート6回）: クリア2/6・進化中央値2・ボス撃破39〜51秒。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const GAME_JS = path.join(ROOT, 'games/action/neon-survivor/js/game.js');

function parseArgs(argv) {
  const o = { runs: 6, seed: 20270102, mode: 'normal', stage: 'neon', char: 'ronin',
    diff: 0, dt: 1 / 30, json: false, unlockAll: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') o.json = true;
    else if (a === '--unlock-all') o.unlockAll = true;
    else if (a === '--help' || a === '-h') { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0]); process.exit(0); }
    else if (a.startsWith('--')) { const k = a.slice(2); const v = argv[++i];
      if (k === 'runs') o.runs = Math.max(1, parseInt(v, 10) || 6);
      else if (k === 'seed') o.seed = parseInt(v, 10) || 1;
      else if (k === 'mode') o.mode = v;
      else if (k === 'stage') o.stage = v;
      else if (k === 'char') o.char = v;
      else if (k === 'diff') o.diff = parseInt(v, 10) || 0;
      else if (k === 'dt') o.dt = Math.min(0.05, Math.max(1 / 120, parseFloat(v) || 1 / 30));
      else { console.error('unknown option: ' + a); process.exit(2); } }
  }
  return o;
}

function mulberry32(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0;
  let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- DOMスタブ ---------- */
function makeEl(tag) {
  const el = { tagName: String(tag || 'div').toUpperCase(), children: [], dataset: {},
    style: { setProperty() {} }, textContent: '', disabled: false, value: '', onclick: null,
    _html: '',
    classList: { _s: new Set(),
      add(...c) { c.forEach(x => this._s.add(x)); },
      remove(...c) { c.forEach(x => this._s.delete(x)); },
      toggle(c, f) { if (f === undefined) f = !this._s.has(c); f ? this._s.add(c) : this._s.delete(c); return f; },
      contains(c) { return this._s.has(c); } },
    appendChild(c) { this.children.push(c); return c; },
    querySelectorAll(sel) { return sel === 'button' ? this.children.filter(c => c.tagName === 'BUTTON') : []; },
    querySelector() { return null; },
    addEventListener() {}, setPointerCapture() {}, select() {},
    animate() { return {}; },
    getContext() { return CTX; } };
  Object.defineProperty(el, 'innerHTML', {
    get() { return this._html; },
    set(v) { this._html = v; if (v === '') this.children = []; } });
  return el;
}
const CTX = new Proxy({}, {
  get(t, k) { if (k in t) return t[k];
    return () => ({ addColorStop() {} }); },
  set(t, k, v) { t[k] = v; return true; } });

function loadGame(seed, opts) {
  let vnow = 0;
  const timers = new Map(); let timerSeq = 0;
  const els = new Map();
  const keyHandlers = { keydown: [], keyup: [] };
  const store = new Map();
  const metaPreset = { sound: false, seenHint: { move: 1, level: 1 } };
  if (opts.unlockAll) {
    metaPreset.unlocks = {};
    for (const id of ['frost', 'abyss']) metaPreset.unlocks['stage_' + id] = 1;
    for (const id of ['mage', 'warden']) metaPreset.unlocks['char_' + id] = 1;
    for (const id of ['meteor', 'laser', 'turret', 'tornado', 'blackhole', 'wolf'])
      metaPreset.unlocks['weapon_' + id] = 1;
    metaPreset.souls = 0;
  }
  store.set('neon_survivor_meta_v1', JSON.stringify(metaPreset));
  const documentStub = {
    body: makeEl('body'), documentElement: makeEl('html'), head: makeEl('head'), hidden: false,
    getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id === 'game' ? 'canvas' : 'div')); return els.get(id); },
    createElement(tag) { return makeEl(tag); },
    querySelectorAll() { return []; },
    addEventListener() {}, execCommand() { return false; } };
  const math = Object.create(Math); math.random = mulberry32(seed);
  const FrozenDate = class extends Date {
    constructor(...a) { super(...(a.length ? a : ['2027-01-02T12:00:00+09:00'])); }
    static now() { return vnow; } };
  const sandbox = {
    console, document: documentStub, navigator: {},
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null,
      setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    innerWidth: 390, innerHeight: 844, devicePixelRatio: 2,
    performance: { now: () => vnow },
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
    setTimeout: (fn, ms) => { const id = ++timerSeq; timers.set(id, { fn, at: vnow + (ms || 0) }); return id; },
    clearTimeout: id => timers.delete(id),
    addEventListener: (type, fn) => { if (keyHandlers[type]) keyHandlers[type].push(fn); },
    matchMedia: () => ({ matches: false }),
    Image: class { constructor() { this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; } },
    Math: math, Date: FrozenDate, btoa, atob, TextEncoder, TextDecoder, URL };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(GAME_JS, 'utf8'), sandbox, { filename: 'game.js' });
  return { api: sandbox.__neonSurvivor, els, keyHandlers,
    advance(ms) { vnow += ms;
      for (const [id, t] of [...timers]) if (t.at <= vnow) { timers.delete(id); t.fn(); } } };
}

/* ---------- 自動プレイ方針 ---------- */
const DIRS = [];
for (let i = 0; i < 16; i++) DIRS.push([Math.cos(i / 16 * Math.PI * 2), Math.sin(i / 16 * Math.PI * 2)]);
DIRS.push([0, 0]);

function decideDir(S) {
  const speed = 215 * S.stats.speed, horizon = 0.55;
  const nearE = S.enemies.filter(e => !e.dead && Math.hypot(e.x - S.px, e.y - S.py) < 470);
  const nearG = S.gems.filter(g => Math.hypot(g.x - S.px, g.y - S.py) < 640);
  let best = [0, 0], bestScore = -Infinity;
  const curLen = Math.hypot(S.mvx, S.mvy) || 1;
  for (const [dx, dy] of DIRS) {
    const px = S.px + dx * speed * horizon, py = S.py + dy * speed * horizon;
    let score = (dx * S.mvx + dy * S.mvy) / curLen * 6; /* 慣性でジッタ防止 */
    for (const e of nearE) {
      const d = Math.hypot(e.x - px, e.y - py);
      if (d < 360) {
        let w = (e.elite || e.boss) ? 3000 : 950;
        if (e.beh === 'charge' && e.state >= 1) w *= 1.8;
        if (e.beh === 'explode' && e.hp < e.maxHp * 0.4) w *= 1.6;
        score -= w / (d + 26); }
    }
    for (const p of S.eprojs) {
      const d = Math.hypot(p.x + p.vx * 0.4 - px, p.y + p.vy * 0.4 - py);
      if (d < 110) score -= 520 / (d + 18); }
    for (const hz of S.hazards) {
      const d = Math.hypot(hz.x - px, hz.y - py);
      if (d < hz.rad + 46) score -= 900 / (d + 20); }
    for (const z of S.floorZones) {
      if (z.kind !== 'lava') continue;
      const d = Math.hypot(z.x - px, z.y - py);
      if (d < z.rad + 30) score -= 700 / (d + 24); }
    for (const z of S.zones) {
      if (z.kind !== 'epoison') continue;
      const d = Math.hypot(z.x - px, z.y - py);
      if (d < z.rad + 30) score -= 600 / (d + 24); }
    for (const g of nearG) {
      const d = Math.hypot(g.x - px, g.y - py);
      if (d < 540) score += Math.min(30, g.v) * (1 - d / 540) * 2.4; }
    for (const c of S.chests) {
      const d = Math.hypot(c.x - px, c.y - py);
      score += 90 * Math.max(0, 1 - d / 900); }
    for (const p of S.pickups) {
      const d = Math.hypot(p.x - px, p.y - py);
      const w = p.kind === 'heal' && S.hp < S.maxHp * 0.55 ? 160 : 55;
      score += w * Math.max(0, 1 - d / 760); }
    for (const ev of S.events) {
      const d = Math.hypot(ev.x - px, ev.y - py);
      score += 42 * Math.max(0, 1 - d / 1000); }
    if (S.boss && !S.boss.dead) { /* ボスとは中距離を保つ */
      const d = Math.hypot(S.boss.x - px, S.boss.y - py);
      score -= Math.abs(d - 340) * 0.055; }
    if (S.runMode === 'rush') { /* ラッシュはエリートに寄って倒し切る（逃げ続け防止） */
      const tgt = S.enemies.find(e => (e.elite || e.boss) && !e.dead);
      if (tgt) { const d = Math.hypot(tgt.x - px, tgt.y - py);
        score -= Math.abs(d - 250) * 0.16; } }
    if (score > bestScore) { bestScore = score; best = [dx, dy]; }
  }
  return best;
}

function pickScore(S, api, p) {
  const defs = api.debug.defs;
  if (p.type === 'evo') return 10000;
  if (p.type === 'event') {
    if (p.name.includes('捧げもの')) return S.maxHp > 70 ? 520 : 120;
    if (p.name.includes('血の契約')) return 240;
    if (p.name.includes('全回復')) return S.hp < S.maxHp * 0.55 ? 900 : 60;
    if (p.name.includes('武器強化')) return 640;
    if (p.name.includes('リロール')) return 170;
    return 0; }
  if (p.type === 'heal') return S.hp < S.maxHp * 0.45 ? 950 : 60;
  if (p.type === 'souls') return 40;
  if (p.type === 'reroll') return 90;
  const evoOf = id => Object.values(defs.EVOS).find(ev => ev.base === id);
  if (p.type === 'weapon') {
    let sc = p.lv === 1 ? 270 : 300 + p.lv * 95;
    const ev = evoOf(p.id);
    if (ev && p.lv >= 5) sc += (S.statLv[ev.need] || 0) >= 3 ? 760 : 380;
    if (ev && p.lv === 4 && (S.statLv[ev.need] || 0) >= 3) sc += 260;
    const counts = api.debug.elementCounts(S.weapons, S.statLv);
    const elem = defs.WEAPON_ELEMENT[p.id];
    if (elem && p.lv === 1) sc += (counts[elem] || 0) * 45;
    return sc; }
  /* stat */
  let sc = { power: 400, haste: 400, area: 380, crit: 370, critdmg: 330, multi: 430,
    proj: 320, magnet: 300, speed: 270, vital: 300, regen: 290, armor: 290,
    lifesteal: 310, dodge: 300, shield: 340, xpgain: 300, luck: 240,
    duration: 300, knock: 250, thorns: 220, healup: 230, greed: 260,
    growth: 320, revive: 460 }[p.id] || 220;
  if ((p.id === 'vital' || p.id === 'regen' || p.id === 'armor') && S.hp < S.maxHp * 0.5) sc += 180;
  for (const [wid, lv] of Object.entries(S.weapons)) {
    const ev = evoOf(wid);
    if (ev && ev.need === p.id && !S.evos['evo_' + wid]) {
      if (lv >= 5 && p.lv >= 3) sc += 820;
      else if (lv >= 3) sc += 330; } }
  return sc;
}

function runOnce(opts, seed) {
  const { api, els, keyHandlers, advance } = loadGame(seed, opts);
  api.start({ stageId: opts.stage, charId: opts.char, mode: opts.mode,
    diff: opts.diff, contracts: {}, rune: null, pet: null });
  const S = () => api.state;
  const maxT = opts.mode === 'short' ? 430 : opts.mode === 'rush' ? 640 : 740;
  let decideT = 0, rerollStreak = 0, finalSpawnT = null, clearT = null;
  const setKeys = (dx, dy) => {
    const want = { d: dx > 0.38, a: dx < -0.38, s: dy > 0.38, w: dy < -0.38 };
    for (const [k, on] of Object.entries(want))
      for (const fn of keyHandlers[on ? 'keydown' : 'keyup']) fn({ key: k }); };
  let guard = 0;
  while (S() && S().mode !== 'result' && S().t < maxT && guard++ < 200000) {
    const st = S();
    if (st.mode === 'level') {
      const picks = st._picks || [];
      const buttons = els.get('choices').children;
      if (!picks.length || buttons.length < picks.length) break;
      let bi = 0, bs = -Infinity;
      picks.forEach((p, i) => { const sc = pickScore(st, api, p);
        if (sc > bs) { bs = sc; bi = i; } });
      const rb = els.get('rerollBtn');
      if (bs < 300 && st.rerolls >= 2 && rerollStreak < 2 && rb && rb.onclick &&
          !rb.classList.contains('hidden')) {
        rerollStreak++; advance(400); rb.onclick(); continue; }
      rerollStreak = 0;
      advance(400); /* 誤タップ防止ガード(320ms)を越える */
      buttons[bi].onclick({ currentTarget: buttons[bi] });
      continue; }
    if (st.mode !== 'play') break;
    if (st.boss && st.boss.final && finalSpawnT === null) finalSpawnT = st.t;
    if (st.cleared && clearT === null) clearT = st.t;
    decideT -= opts.dt;
    if (decideT <= 0) { decideT = 0.12; const [dx, dy] = decideDir(st); setKeys(dx, dy); }
    advance(opts.dt * 1000);
    api.debug.update(opts.dt);
  }
  const st = S();
  if (st && st.cleared && clearT === null) clearT = st.t;
  return { seed, cleared: !!st.cleared, time: Math.round(st.t * 10) / 10,
    level: st.level, kills: st.kills, evos: Object.keys(st.evos).length,
    evoIds: Object.keys(st.evos), bossKills: st.bossKills,
    hp: Math.max(0, Math.round(st.hp)), maxHp: st.maxHp,
    dmgTaken: Math.round(st.dmgTaken || 0),
    finalBossSpawnT: finalSpawnT === null ? null : Math.round(finalSpawnT * 10) / 10,
    finalBossKillSec: (finalSpawnT !== null && clearT !== null)
      ? Math.round((clearT - finalSpawnT) * 10) / 10 : null,
    weapons: { ...st.weapons } };
}

function median(a) { if (!a.length) return null;
  const b = [...a].sort((x, y) => x - y);
  return b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2; }

function main() {
  const opts = parseArgs(process.argv);
  const results = [];
  for (let i = 0; i < opts.runs; i++) results.push(runOnce(opts, opts.seed + i * 7919));
  const clears = results.filter(r => r.cleared).length;
  const summary = { mode: opts.mode, stage: opts.stage, char: opts.char, diff: opts.diff,
    unlockAll: opts.unlockAll, runs: opts.runs, clears,
    clearRate: clears + '/' + opts.runs,
    evoMedian: median(results.map(r => r.evos)),
    evoMean: Math.round(results.reduce((a, r) => a + r.evos, 0) / results.length * 100) / 100,
    finalBossKillSec: results.map(r => r.finalBossKillSec).filter(v => v !== null),
    finalBossKillMedian: median(results.map(r => r.finalBossKillSec).filter(v => v !== null)),
    levelMedian: median(results.map(r => r.level)) };
  if (opts.json) { console.log(JSON.stringify({ summary, results }, null, 2)); return; }
  console.log(`ネオンサバイバー自動プレイ回帰 mode=${opts.mode} stage=${opts.stage} char=${opts.char} diff=${opts.diff}${opts.unlockAll ? ' unlock-all' : ' 素'} seed=${opts.seed}`);
  for (const [i, r] of results.entries())
    console.log(`#${i + 1} seed=${r.seed} ${r.cleared ? 'CLEAR' : 'DEAD '} t=${r.time}s Lv${r.level} 撃破${r.kills} 進化${r.evos}(${r.evoIds.join(',') || '-'}) ボス撃破${r.bossKills} HP${r.hp}/${r.maxHp} 被ダメ${r.dmgTaken}` +
      (r.finalBossKillSec !== null ? ` 最終ボス撃破${r.finalBossKillSec}秒` : r.finalBossSpawnT !== null ? ' 最終ボス未撃破' : ' 最終ボス未到達'));
  console.log(`集計: クリア ${summary.clearRate} / 進化 中央値${summary.evoMedian} 平均${summary.evoMean} / Lv中央値${summary.levelMedian}` +
    (summary.finalBossKillSec.length
      ? ` / 最終ボス撃破 ${summary.finalBossKillSec.join(', ')}秒 (中央値${summary.finalBossKillMedian})`
      : ' / 最終ボス撃破なし'));
}
if (require.main === module) main();
