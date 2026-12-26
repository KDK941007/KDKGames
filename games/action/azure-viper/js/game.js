(() => {
  'use strict';
  const A = window.AZURE_VIPER_ASSETS || {};
  const $ = s => document.querySelector(s);
  const W = 960, H = 540;
  const canvas = $('#gameCanvas');
  const ctx = canvas.getContext('2d');

  const imgs = {};
  for (const k of Object.keys(A)) {
    const im = new Image();
    im.src = A[k];
    imgs[k] = im;
  }

  const POWER_SLOTS = [
    { id: 'speed', label: 'SPEED' },
    { id: 'missile', label: 'MISSILE' },
    { id: 'double', label: 'DOUBLE' },
    { id: 'laser', label: 'LASER' },
    { id: 'wave', label: 'WAVE' },
    { id: 'option', label: 'OPTION' },
    { id: 'barrier', label: 'BARRIER' },
  ];
  const STAGES = [
    { name: 'STAGE 1 宇宙空間', theme: 'space', sky: ['#050816', '#0b1e4b'], nebula: 'rgba(59,90,246,.20)',
      rock: '#334155', rockEdge: '#64748b', length: 55, bossHp: 220, brief: '敵艦隊の前哨部隊が宇宙空間に展開している。編隊を突破し、要塞への航路を切り開け。' },
    { name: 'STAGE 2 惑星上空', theme: 'sky', sky: ['#160a2e', '#3b1155'], nebula: 'rgba(192,38,211,.16)',
      rock: '#4a2c3d', rockEdge: '#9d5c7a', length: 60, bossHp: 340, brief: '惑星上空の防空網を突破せよ。開閉ゲートと壁沿いの敵に注意。' },
    { name: 'STAGE 3 要塞内部', theme: 'fortress', sky: ['#1a0505', '#450a0a'], nebula: 'rgba(220,38,38,.15)',
      rock: '#3f2a1d', rockEdge: '#b45309', length: 65, bossHp: 480, brief: '要塞内部へ突入する。重力ゾーンで機体が引かれる。最終防衛ラインを崩せ。' },
    { name: 'STAGE 4 氷結宙域', theme: 'ice', sky: ['#02141f', '#0a3a4a'], nebula: 'rgba(45,212,191,.16)',
      rock: '#164e63', rockEdge: '#67e8f9', length: 65, bossHp: 620, brief: '氷結宙域を抜けて最終要塞へ。視界を奪うオーロラと氷山に気をつけろ。' },
    { name: 'STAGE 5 最終要塞・中枢', theme: 'core', sky: ['#031207', '#123524'], nebula: 'rgba(74,222,128,.14)',
      rock: '#1c2b1e', rockEdge: '#4ade80', length: 70, bossHp: 900, final: true, brief: '最終要塞・中枢。生体戦艦の核を破壊し、蒼天に平和を取り戻せ。' },
  ];
  // ステージごとの固有ボス（見た目・名前・動き・攻撃パターンが違う）
  const BOSSES = [
    { name: '前哨戦艦 ヴォイドランサー', img: 'boss', color: '#ff5d73', size: 250, r: 78,
      moveAmp: 120, moveSpd: 0.8, fireInt: 1.0, pattern: 'sniper' },
    { name: '空中要塞 マゼンタ・キャリア', img: 'boss2', color: '#f0abfc', size: 285, r: 82,
      moveAmp: 150, moveSpd: 0.65, fireInt: 0.95, pattern: 'carrier', dash: true },
    { name: '重力核 グラビトン・コア', img: 'boss3', color: '#fb923c', size: 265, r: 84,
      moveAmp: 85, moveSpd: 0.55, fireInt: 1.0, pattern: 'gravity' },
    { name: '氷結戦艦 フロスト・レクイエム', img: 'boss4', color: '#67e8f9', size: 290, r: 84,
      moveAmp: 160, moveSpd: 0.5, fireInt: 1.05, pattern: 'ice' },
    { name: '生体戦艦 ジェネシス・コア', img: 'bossFinal', color: '#4ade80', size: 300, r: 92,
      moveAmp: 130, moveSpd: 0.8, fireInt: 0.9, pattern: 'final' },
  ];
  const SHIPS = {
    viper:   { name: 'アズールバイパー', img: 'player',  speed: 300, r: 13, dmg: 1, fireInt: 0.13, bombs: 2, size: 64,
               desc: 'バランス型', maxOptions: 2 },
    crimson: { name: 'クリムゾンファング', img: 'player2', speed: 232, r: 9,  dmg: 2, fireInt: 0.17, bombs: 3, size: 74,
               desc: '重装型：低速・高火力・判定小', maxOptions: 2 },
    gale:    { name: 'エメラルドゲイル', img: 'player3', speed: 392, r: 11, dmg: 1, fireInt: 0.105, bombs: 2, size: 60,
               desc: '高速型：オプション3機・チャージ高速', maxOptions: 3 },
  };
  function ship() { return SHIPS[settings.ship] || SHIPS.viper; }

  const DIFFS = {
    easy:   { label: 'やさしい', lives: 5, enemyHp: 0.8, bulletSpd: 0.8, scoreMul: 0.8 },
    normal: { label: 'ふつう', lives: 3, enemyHp: 1, bulletSpd: 1, scoreMul: 1 },
    hard:   { label: 'きびしい', lives: 2, enemyHp: 1.35, bulletSpd: 1.25, scoreMul: 1.5 },
  };
  const settings = { sound: true, vibrate: true, sensitivity: 1.35, difficulty: 'normal', ship: 'viper', autoPower: false, btnPos: null,
    btnSize: 1, quality: 'auto', keys: { power: ' ', bomb: 'x', force: 'c', charge: 'v', pause: 'p' } };
  try {
    const saved = JSON.parse(localStorage.getItem('azure_viper_settings') || '{}');
    if (saved && typeof saved === 'object') {
      if (typeof saved.sound === 'boolean') settings.sound = saved.sound;
      if (typeof saved.vibrate === 'boolean') settings.vibrate = saved.vibrate;
      if (Number.isFinite(saved.sensitivity)) settings.sensitivity = Math.max(0.8, Math.min(2.2, saved.sensitivity));
      if (DIFFS[saved.difficulty]) settings.difficulty = saved.difficulty;
      if (SHIPS[saved.ship]) settings.ship = saved.ship;
      if (typeof saved.autoPower === 'boolean') settings.autoPower = saved.autoPower;
      if (saved.btnPos && typeof saved.btnPos === 'object') settings.btnPos = saved.btnPos;
      if (Number.isFinite(saved.btnSize)) settings.btnSize = Math.max(0.7, Math.min(1.4, saved.btnSize));
      if (['auto', 'high', 'low'].includes(saved.quality)) settings.quality = saved.quality;
      if (saved.keys && typeof saved.keys === 'object') {
        for (const k of Object.keys(settings.keys)) {
          if (typeof saved.keys[k] === 'string' && saved.keys[k].length === 1) settings.keys[k] = saved.keys[k];
        }
      }
    }
  } catch (e) { /* ignore */ }
  function saveSettings() {
    try { localStorage.setItem('azure_viper_settings', JSON.stringify(settings)); } catch (e) {}
  }
  function diff() { return DIFFS[settings.difficulty] || DIFFS.normal; }
  function vibrate(pattern) {
    if (settings.vibrate && navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) {} }
  }
  let soundOn = settings.sound;
  let audioCtx = null, bgmTimer = null, bgmStep = 0, bgmMode = 'stage';
  function audio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }
  function tone(freq, dur, type, vol, slideTo) {
    if (!soundOn) return;
    const ac = audio(); if (!ac) return;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'square'; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.05, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    o.connect(g).connect(ac.destination);
    o.start(); o.stop(ac.currentTime + dur);
  }
  const sfx = {
    shoot: () => tone(880, 0.06, 'square', 0.015, 440),
    explosion: () => tone(160, 0.25, 'sawtooth', 0.08, 40),
    bigExplosion: () => tone(110, 0.6, 'sawtooth', 0.12, 30),
    capsule: () => { tone(660, 0.08, 'square', 0.05); setTimeout(() => tone(990, 0.1, 'square', 0.05), 70); },
    power: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'square', 0.06), i * 80)),
    hit: () => tone(220, 0.3, 'sawtooth', 0.1, 55),
    bossWarn: () => [0, 200, 400].forEach(t => setTimeout(() => tone(392, 0.18, 'square', 0.07), t)),
    bomb: () => { tone(90, 0.7, 'sawtooth', 0.14, 28); tone(440, 0.5, 'triangle', 0.08, 110);
      tone(55, 1.0, 'sine', 0.16, 24); setTimeout(() => tone(140, 0.5, 'sawtooth', 0.1, 35), 90); },
    powerSlot: idx => [440, 494, 523, 587, 659, 784, 880].slice(0, 3)
      .forEach((f, i) => setTimeout(() => tone(f * (1 + idx * 0.12), 0.11, 'square', 0.06), i * 70)),
    warnAlarm: () => [0, 320, 640, 960].forEach((ms, i) =>
      setTimeout(() => tone(i % 2 ? 587 : 880, 0.22, 'square', 0.06), ms)),
    forceLaunch: () => tone(300, 0.22, 'sawtooth', 0.06, 1200),
    forceRecall: () => tone(1200, 0.22, 'sawtooth', 0.05, 300),
    forceHit: () => tone(1400, 0.05, 'square', 0.03, 900),
    oneUp: () => [659, 784, 988, 1319].forEach((f, i) =>
      setTimeout(() => tone(f, 0.14, 'square', 0.06), i * 90)),
    achieve: () => [784, 988, 1175, 1568].forEach((f, i) =>
      setTimeout(() => tone(f, 0.16, 'triangle', 0.08), i * 110)),
    wave: () => tone(520, 0.14, 'sine', 0.035, 1040),
    clearJingle: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
      setTimeout(() => tone(f, 0.22, 'triangle', 0.09), i * 150)),
    shieldBlock: () => tone(1560, 0.05, 'square', 0.025, 1100),
    warp: () => tone(1600, 0.18, 'sine', 0.04, 300),
  };
  const BGM_NOTES = {
    stage: [220, 0, 262, 0, 330, 0, 262, 0, 294, 0, 349, 0, 330, 262, 220, 0],
    stage4: [247, 0, 294, 370, 0, 294, 247, 0, 220, 0, 262, 330, 294, 247, 220, 0],
    stage5: [175, 0, 175, 208, 0, 233, 208, 0, 165, 0, 165, 196, 220, 196, 175, 0],
    boss: [196, 196, 0, 233, 196, 0, 175, 0, 196, 196, 0, 262, 247, 233, 220, 0],
    final: [147, 147, 175, 147, 0, 196, 185, 175, 147, 147, 220, 208, 196, 185, 175, 0],
  };
  const BGM_INTRO = [262, 330, 392, 523, 392, 330, 392, 440];
  function startBgm(mode) {
    if (mode !== bgmMode) { bgmMode = mode; bgmStep = 0; } // 曲が変わったらイントロから
    if (bgmTimer) return;
    bgmTimer = setInterval(() => {
      if (!soundOn || !state.playing || state.paused || state.briefing || state.ending) return;
      const notes = BGM_NOTES[bgmMode] || BGM_NOTES.stage;
      // 最初の8ステップはイントロ、その後はループ部を繰り返す
      const f = bgmStep < BGM_INTRO.length
        ? BGM_INTRO[bgmStep] * (bgmMode === 'final' || bgmMode === 'boss' ? 0.75 : 1)
        : notes[(bgmStep - BGM_INTRO.length) % notes.length];
      bgmStep++;
      if (f) tone(f, 0.16, 'triangle', 0.045);
      if (bgmStep % 4 === 0) tone(55, 0.2, 'sine', 0.06);
    }, 170);
  }
  function stopBgm() { if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; } }

  const state = {
    playing: false, paused: false, stage: 0, time: 0, scroll: 0,
    score: 0, lives: 3, powerGauge: 0, boss: null, bossWarned: false,
    stageClearTimer: 0, shake: 0, flash: 0, loop: 1, continues: 3,
    bossDeath: null, furthestStage: 1, bombs: 2, combo: 0, comboTimer: 0,
    maxCombo: 0, kills: 0, noMiss: true, midbossSpawned: false, bombFx: 0,
    practice: false, practiceStage: 0, runNoMiss: true, bombsUsed: 0,
    stageMaxCombo: 0, oneUpSpawned: false, bonusTimer: 0, warp: 0,
    historySaved: false, portalRecorded: false, charge: 0, charging: false, slowmo: 0,
    endless: false, endlessLv: 1, runKills: 0, capsulesGot: 0,
    runAchievements: [], guide: false, gateTimer: 9,
    briefing: false, ending: false, daily: false, dailySeed: 0,
    bossRush: false, rushTime: 0, hitstop: 0, metaAwarded: false, metaAwardedScore: 0,
  };
  let gates = [];
  // ---- デイリーチャレンジ用シード乱数（敵配置を日付で固定） ----
  let rngState = 1;
  function seedRng(seed) { rngState = (seed >>> 0) || 1; }
  function gameRandom() {
    if (!state.daily) return Math.random();
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
  }
  function todayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function dailyRecord() {
    try {
      const r = JSON.parse(localStorage.getItem('azure_viper_daily') || 'null');
      if (r && typeof r.date === 'string' && Number.isFinite(r.score)) return r;
    } catch (e) { /* ignore */ }
    return null;
  }
  function bossRushBest() {
    try { return Number(localStorage.getItem('azure_viper_bossrush_best') || 0); }
    catch (e) { return 0; }
  }
  // ---- メタ進行（格納庫）: 整備ポイントと永続強化 ----
  const META_DEFS = [
    { id: 'lives', label: '予備機', desc: '初期残機+1', max: 3, costs: [30, 60, 120] },
    { id: 'bombs', label: 'ボム増設', desc: '初期ボム+1', max: 3, costs: [20, 40, 80] },
    { id: 'speed', label: '初期スピード', desc: 'SPEED Lv1で出撃', max: 2, costs: [25, 60] },
    { id: 'option', label: '初期オプション', desc: 'オプション1機で出撃', max: 2, costs: [50, 110] },
    { id: 'barrier', label: '初期バリア', desc: 'バリア付きで出撃', max: 1, costs: [70] },
  ];
  function loadMeta() {
    try {
      const m = JSON.parse(localStorage.getItem('azure_viper_meta') || '{}');
      const up = {};
      for (const d of META_DEFS) {
        const v = m.up && Number.isFinite(m.up[d.id]) ? m.up[d.id] : 0;
        up[d.id] = Math.max(0, Math.min(d.max, v));
      }
      return { points: Number.isFinite(m.points) ? Math.max(0, m.points) : 0, up };
    } catch (e) { return { points: 0, up: {} }; }
  }
  function saveMeta(m) {
    try { localStorage.setItem('azure_viper_meta', JSON.stringify(m)); } catch (e) {}
  }
  function awardMetaPoints() {
    // コンティニュー後の再終了でも二重獲得にならず、増分だけ付与する
    if (state.practice || state.score <= 0) return 0;
    const pts = Math.floor(state.score / 1000) -
      Math.floor((state.metaAwardedScore || 0) / 1000);
    state.metaAwarded = true;
    state.metaAwardedScore = Math.max(state.metaAwardedScore || 0, state.score);
    if (pts > 0) { const m = loadMeta(); m.points += pts; saveMeta(m); }
    return Math.max(0, pts);
  }
  function refreshHangar() {
    const wrap = $('#hangarList');
    if (!wrap || !document.createElement) return;
    const m = loadMeta();
    const ptEl = $('#metaPoints');
    if (ptEl) ptEl.textContent = '整備ポイント ' + m.points + 'pt';
    wrap.innerHTML = '';
    for (const d of META_DEFS) {
      const lv = m.up[d.id] || 0;
      const row = document.createElement('div');
      row.className = 'hangarItem';
      const pips = '●'.repeat(lv) + '○'.repeat(d.max - lv);
      row.innerHTML = '<span><b>' + d.label + '</b> ' + d.desc +
        ' <span class="pips">' + pips + '</span></span>';
      const btn = document.createElement('button');
      btn.type = 'button';
      if (lv >= d.max) { btn.textContent = 'MAX'; btn.disabled = true; }
      else {
        btn.textContent = '強化 ' + d.costs[lv] + 'pt';
        btn.disabled = m.points < d.costs[lv];
        btn.addEventListener('click', () => {
          const mm = loadMeta();
          const cur = mm.up[d.id] || 0;
          if (cur >= d.max || mm.points < d.costs[cur]) return;
          mm.points -= d.costs[cur];
          mm.up[d.id] = cur + 1;
          saveMeta(mm);
          sfx.power();
          refreshHangar();
        });
      }
      row.appendChild(btn);
      wrap.appendChild(row);
    }
  }
  const player = {
    x: 120, y: H / 2, r: 13, speedLv: 0, missile: false, missileLv: 0,
    double: false, laser: false, laserLv: 0, wave: false, waveLv: 0,
    options: 0, barrier: 0,
    invuln: 0, dead: 0, fireTimer: 0, engineTimer: 0,
    trail: [], tilt: 0, prevY: H / 2,
  };
  // フォースポッド「イージスポッド」: 前方装着で敵弾を防ぎ、射出して攻撃できる
  const pod = { owned: false, mode: 'attached', x: 0, y: 0, vx: 0, vy: 0, hp: 0, maxHp: 14, r: 21, flash: 0 };
  function resetPod() { pod.owned = false; pod.mode = 'attached'; pod.hp = 0; }
  function grantPod(x, y) {
    pod.owned = true; pod.mode = 'attached'; pod.hp = pod.maxHp;
    pod.x = player.x + 52; pod.y = player.y;
    popups.push({ x: x !== undefined ? x : player.x, y: (y !== undefined ? y : player.y) - 34,
      text: '🛡 イージスポッド装着！', life: 1.4, big: true });
    sfx.oneUp();
    unlockAchievement('pod');
  }
  function togglePod() {
    if (!pod.owned || !state.playing || overlayBlocking() || player.dead > 0) return;
    if (pod.mode === 'attached') {
      pod.mode = 'launched'; pod.vx = 780; pod.vy = 0;
      sfx.forceLaunch();
    } else {
      pod.mode = 'returning';
      sfx.forceRecall();
    }
  }
  let bullets = [], enemyBullets = [], enemies = [], capsules = [],
      particles = [], missiles = [], stars = [], rocks = [], popups = [], rings = [];
  let spawnTimer = 0, formationCount = 0;

  for (let i = 0; i < 130; i++) {
    stars.push({ x: Math.random() * W, y: Math.random() * H,
      s: Math.random() * 2 + 0.5, v: 30 + Math.random() * 140 });
  }

  function bestRecord() {
    try {
      const rec = JSON.parse(localStorage.getItem('azure_viper_best_record') || 'null');
      if (rec && Number.isFinite(rec.score)) return rec;
    } catch (e) { /* ignore */ }
    return { score: bestScore(), stage: 0, loop: 0, date: '', difficulty: '' };
  }
  function bestScore() {
    try {
      const v = Number(localStorage.getItem('azure_viper_best') || 0);
      return Number.isFinite(v) && v > 0 ? v : 0;
    } catch (e) { return 0; }
  }
  function saveBest() {
    if (state.practice) return;
    saveRecords();
    try {
      if (state.score > bestScore()) {
        localStorage.setItem('azure_viper_best', String(state.score));
        const now = new Date();
        localStorage.setItem('azure_viper_best_record', JSON.stringify({
          score: state.score, stage: state.furthestStage, loop: state.loop,
          difficulty: diff().label,
          date: now.getFullYear() + '/' + (now.getMonth() + 1) + '/' + now.getDate(),
        }));
      }
    } catch (e) { /* ignore */ }
  }
  // マイページ（ポータル共通記録）へ1ランにつき1回だけ記録する
  function recordPortal() {
    if (state.practice || state.portalRecorded) return; // 練習は記録対象外
    const store = globalThis.MiniGamePortalPlayerStore;
    if (!store || !store.recordPlay) return;
    state.portalRecorded = true;
    try {
      const r = loadRecords();
      store.recordPlay('azure-viper', 'アズールバイパー', game => {
        store.setRecord(game, 'bestScore', 'HI-SCORE',
          Math.max(store.recordValue(game, 'bestScore'), bestScore(), state.score), 'score');
        store.setRecord(game, 'bestStage', '最高到達ステージ',
          Math.max(store.recordValue(game, 'bestStage'), r.furthestStage, state.furthestStage), 'number');
        store.setRecord(game, 'maxCombo', '最大コンボ',
          Math.max(store.recordValue(game, 'maxCombo'), r.maxCombo, state.maxCombo), 'number');
        store.setRecord(game, 'totalKills', '総撃破数',
          Math.max(store.recordValue(game, 'totalKills'), r.totalKills), 'number');
        const endlessBest = Math.max(store.recordValue(game, 'endlessBest'), r.endlessBest || 0);
        if (endlessBest > 0) {
          store.setRecord(game, 'endlessBest', 'エンドレス最高Lv', endlessBest, 'number');
        }
      });
    } catch (e) { /* 続行 */ }
  }
  function refreshBest() {
    const rec = bestRecord();
    $('#bestStart').textContent = rec.score.toLocaleString();
    $('#bestDetail').textContent = rec.score > 0 && rec.stage
      ? rec.loop + '周目 STAGE ' + rec.stage + ' 到達' +
        (rec.difficulty ? '（' + rec.difficulty + '）' : '') +
        (rec.date ? ' ' + rec.date : '')
      : '';
    refreshPractice();
    const eb = $('#endlessBtn');
    if (eb) {
      const unlocked = loadRecords().furthestStage >= STAGES.length;
      eb.disabled = !unlocked;
      eb.textContent = unlocked ? '♾ エンドレスモード' : '♾ エンドレス（STAGE 5到達で解放）';
    }
    refreshAchievements();
    refreshHistory();
    refreshHangar();
    const mr = $('#modeRecord');
    if (mr) {
      const dr = dailyRecord();
      const parts = [];
      if (dr && dr.date === todayKey()) parts.push('📅 本日のデイリー ' + dr.score.toLocaleString() + '点（STAGE ' + dr.stage + '）');
      const rb = bossRushBest();
      if (rb > 0) parts.push('👑 ボスラッシュ最速 ' + rb.toFixed(1) + '秒');
      mr.textContent = parts.join(' ／ ');
    }
    const db = $('#dailyBtn');
    if (db) {
      const dr = dailyRecord();
      const done = dr && dr.date === todayKey();
      db.disabled = !!done;
      db.textContent = done ? '📅 デイリー完了（明日また挑戦）' : '📅 デイリーチャレンジ（1日1回）';
    }
    const r = loadRecords();
    const el = $('#recordLine');
    if (el) el.textContent = r.totalKills > 0
      ? '記録：最高到達 STAGE ' + r.furthestStage + ' ／ 最大コンボ ' + r.maxCombo +
        ' ／ 総撃破数 ' + r.totalKills.toLocaleString() +
        (r.endlessBest ? ' ／ エンドレス最高 Lv' + r.endlessBest : '')
      : '';
  }
  function refreshPractice() {
    const wrap = $('#practiceRow');
    if (!wrap || !document.createElement) return;
    const unlocked = Math.max(1, loadRecords().furthestStage || 1);
    wrap.innerHTML = '';
    for (let i = 0; i < STAGES.length; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'diffBtn practiceBtn';
      btn.textContent = 'STAGE ' + (i + 1);
      btn.disabled = i + 1 > unlocked;
      if (btn.disabled) btn.classList.add('locked');
      btn.addEventListener('click', () => startGame({ practiceStage: i }));
      wrap.appendChild(btn);
    }
  }
  function loadRecords() {
    try {
      const r = JSON.parse(localStorage.getItem('azure_viper_records') || '{}');
      const num = v => Number.isFinite(v) && v > 0 ? v : 0;
      return { furthestStage: num(r.furthestStage), maxCombo: num(r.maxCombo),
               totalKills: num(r.totalKills), endlessBest: num(r.endlessBest) };
    } catch (e) { return { furthestStage: 0, maxCombo: 0, totalKills: 0, endlessBest: 0 }; }
  }
  function saveRecords() {
    if (state.practice) return loadRecords(); // 練習は記録対象外
    const r = loadRecords();
    r.furthestStage = Math.max(r.furthestStage, state.furthestStage);
    r.maxCombo = Math.max(r.maxCombo, state.maxCombo);
    r.totalKills += state.kills; state.kills = 0;
    if (state.endless) r.endlessBest = Math.max(r.endlessBest || 0, state.endlessLv);
    try { localStorage.setItem('azure_viper_records', JSON.stringify(r)); } catch (e) {}
    return r;
  }
  const ACHIEVEMENTS = [
    { id: 'firstClear', label: '初クリア', desc: 'STAGE 1をクリア' },
    { id: 'noMissClear', label: 'ノーミスクリア', desc: '1周をノーミスでクリア' },
    { id: 'combo100', label: 'コンボマスター', desc: '100コンボ達成' },
    { id: 'noBombClear', label: 'ボム温存', desc: 'ボム未使用で1周クリア' },
    { id: 'loop2', label: '2周目突入', desc: '全ステージクリア' },
    { id: 'score100k', label: 'スコア100,000', desc: '1プレイで10万点' },
    { id: 'pod', label: 'イージスポッド', desc: 'フォースポッドを装着' },
    { id: 'partsBreak', label: '部位破壊', desc: 'ボスの部位を全て破壊' },
  ];
  function loadAchievements() {
    try {
      const a = JSON.parse(localStorage.getItem('azure_viper_achievements') || '[]');
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function unlockAchievement(id) {
    if (state.practice) return; // 練習は記録対象外
    const list = loadAchievements();
    if (list.includes(id)) return;
    list.push(id);
    if (state.playing) state.runAchievements.push(id);
    try { localStorage.setItem('azure_viper_achievements', JSON.stringify(list)); } catch (e) {}
    const def = ACHIEVEMENTS.find(a => a.id === id);
    if (def && state.playing) {
      popups.push({ x: W / 2, y: 86, text: '🏅 称号獲得「' + def.label + '」', life: 2.2, big: true });
      sfx.achieve();
    }
    refreshAchievements();
  }
  function refreshAchievements() {
    const el = $('#achieveList');
    if (!el) return;
    const got = loadAchievements();
    el.innerHTML = ACHIEVEMENTS.map(a =>
      '<div class="achieve' + (got.includes(a.id) ? ' got' : '') + '">' +
      (got.includes(a.id) ? '🏅' : '🔒') + ' <b>' + a.label + '</b><span>' + a.desc + '</span></div>'
    ).join('');
  }
  function loadHistory() {
    try {
      const h = JSON.parse(localStorage.getItem('azure_viper_history') || '[]');
      return Array.isArray(h) ? h.filter(r => r && Number.isFinite(r.score)) : [];
    } catch (e) { return []; }
  }
  function saveHistory(result) {
    if (state.practice || state.score <= 0) return;
    const now = new Date();
    const h = loadHistory();
    const entry = { score: state.score, stage: state.stage + 1, loop: state.loop,
      ship: ship().name, difficulty: diff().label, result,
      date: (now.getMonth() + 1) + '/' + now.getDate() };
    // コンティニュー後の再終了は同じプレイの履歴を更新する（二重記録しない）
    if (state.historySaved && h.length) h[0] = entry;
    else h.unshift(entry);
    state.historySaved = true;
    try { localStorage.setItem('azure_viper_history', JSON.stringify(h.slice(0, 10))); } catch (e) {}
    refreshHistory();
  }
  function refreshHistory() {
    const el = $('#historyList');
    if (!el) return;
    const h = loadHistory();
    el.innerHTML = h.length ? h.map((r, i) =>
      '<div class="histRow"><span>' + (i + 1) + '. ' + r.score.toLocaleString() + '</span>' +
      '<span>STAGE ' + r.stage + (r.loop > 1 ? ' ' + r.loop + '周目' : '') + '</span>' +
      '<span>' + r.ship + '</span><span>' + r.difficulty + '</span>' +
      '<span>' + r.result + '</span><span>' + r.date + '</span></div>').join('')
      : '<div class="histRow">まだ記録がない</div>';
  }
  function comboMul() { return 1 + Math.min(state.combo, 60) * 0.02; }
  function addScore(base, x, y) {
    const pts = Math.round(base * diff().scoreMul * state.loop * comboMul());
    state.score += pts;
    if (state.score >= 100000) unlockAchievement('score100k');
    if (x !== undefined) popups.push({ x, y, text: '+' + pts.toLocaleString(), life: 0.9,
      color: base >= 1000 ? '#ffd166' : base >= 300 ? '#67e8f9' : base >= 150 ? '#a5b4fc' : '#fff7ed',
      big: base >= 5000 });
    return pts;
  }

  function resetPower() {
    player.speedLv = 0; player.missile = false; player.missileLv = 0;
    player.double = false; player.laser = false; player.laserLv = 0;
    player.wave = false; player.waveLv = 0;
    player.options = 0; player.barrier = 0;
    state.powerGauge = 0;
    renderPowerMeter();
  }
  function renderPowerMeter() {
    const el = $('#powerMeter');
    el.innerHTML = POWER_SLOTS.map((s, i) => {
      const maxed =
        (s.id === 'speed' && player.speedLv >= 4) ||
        (s.id === 'missile' && player.missileLv >= 2) ||
        (s.id === 'double' && player.double && !player.laser && !player.wave) ||
        (s.id === 'laser' && player.laserLv >= 3) ||
        (s.id === 'wave' && player.waveLv >= 3) ||
        (s.id === 'option' && player.options >= ship().maxOptions) ||
        (s.id === 'barrier' && player.barrier >= 3);
      return '<div class="slot' + (state.powerGauge === i + 1 ? ' sel' : '') +
        (maxed ? ' max' : '') + '">' + s.label + '</div>';
    }).join('');
  }
  function activatePower() {
    if (!state.playing || overlayBlocking() || player.dead > 0) return;
    const idx = state.powerGauge - 1;
    if (idx < 0) return;
    const id = POWER_SLOTS[idx].id;
    let ok = true;
    if (id === 'speed') { if (player.speedLv < 4) player.speedLv++; else ok = false; }
    else if (id === 'missile') { if (player.missileLv < 2) { player.missileLv++; player.missile = true; } else ok = false; }
    else if (id === 'double') { if (!player.double) { player.double = true; player.laser = false; player.laserLv = 0; player.wave = false; player.waveLv = 0; } else ok = false; }
    else if (id === 'laser') { if (player.laserLv < 3) { player.laserLv++; player.laser = true; player.double = false; player.wave = false; player.waveLv = 0; } else ok = false; }
    else if (id === 'wave') { if (player.waveLv < 3) { player.waveLv++; player.wave = true; player.double = false; player.laser = false; player.laserLv = 0; } else ok = false; }
    else if (id === 'option') { if (player.options < ship().maxOptions) player.options++; else ok = false; }
    else if (id === 'barrier') { player.barrier = 3; }
    if (!ok) return;
    state.powerGauge = 0;
    sfx.powerSlot(idx);
    burst(player.x, player.y, '#ffd166', 14);
    renderPowerMeter();
  }

  let autoParticleMax = 420;
  function particleMax() {
    return settings.quality === 'low' ? 140 : settings.quality === 'high' ? 420 : autoParticleMax;
  }
  function burst(x, y, color, n, big) {
    const max = particleMax();
    if (settings.quality === 'low') n = Math.ceil(n / 2);
    if (particles.length > max) particles.splice(0, particles.length - max);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * (big ? 320 : 190);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.5 + Math.random() * (big ? 0.9 : 0.45), color,
        s: 2 + Math.random() * (big ? 5 : 3), drag: 2.2 });
    }
    if (big) rings.push({ x, y, r: 8, vr: 340, life: 0.45, color });
  }
  function explode(x, y, big) {
    burst(x, y, '#ffd166', big ? 46 : 16, big);
    burst(x, y, '#ff8fa3', big ? 34 : 12, big);
    burst(x, y, '#fff7ed', big ? 18 : 6, big);
    if (big) { state.flash = Math.max(state.flash, 0.22); state.shake = Math.max(state.shake, 0.45); }
  }

  let bossSpawnToken = 0;
  function scheduleBoss(delay) {
    const token = ++bossSpawnToken;
    const stage = state.stage;
    const tick = () => {
      if (token !== bossSpawnToken || !state.playing || state.stage !== stage ||
          !state.bossWarned || state.boss || state.bossDeath ||
          state.stageClearTimer > 0) return;
      if (overlayBlocking()) { setTimeout(tick, 300); return; } // オーバーレイ中は待つ
      spawnBoss();
    };
    setTimeout(tick, delay);
  }
  function startStage(n) {
    bossSpawnToken++; // 前ステージ/前プレイのボス出現予約を無効化
    drag = null;
    state.stage = n; state.time = 0; state.scroll = 0;
    state.boss = null; state.bossWarned = false; state.stageClearTimer = 0;
    bullets = []; enemyBullets = []; enemies = []; capsules = [];
    missiles = []; rocks = []; popups = []; rings = []; state.bossDeath = null;
    gates = []; state.gateTimer = 9; state.charge = 0; state.charging = false;
    spawnTimer = 1.2; formationCount = 0;
    state.noMiss = true; state.midbossSpawned = false; state.combo = 0; state.comboTimer = 0;
    state.stageMaxCombo = 0; state.oneUpSpawned = false; state.bonusTimer = 0; state.bonusDone = false;
    state.warp = 0.9;
    if (state.daily) seedRng(state.dailySeed + n * 7919);
    state.furthestStage = Math.max(state.furthestStage, n + 1);
    player.x = 120; player.y = H / 2; player.dead = 0; player.invuln = 2;
    player.trail = [];
    if (pod.owned) { pod.mode = 'attached'; pod.x = player.x + 52; pod.y = player.y; }
    $('#hudStage').textContent = (state.endless ? '♾Lv' + state.endlessLv + ' ' : '') + (state.practice ? '練習 ' : '') +
      (state.daily ? '📅デイリー ' : '') + (state.bossRush ? '👑ボスラッシュ ' : '') +
      (state.loop > 1 ? state.loop + '周目 ' : '') + 'STAGE ' + (n + 1);
    $('#bossBar').classList.add('hidden');
    startBgm(state.stage >= 4 ? 'stage5' : state.stage === 3 ? 'stage4' : 'stage');
    updateHud();
    if (state.bossRush) {
      // ボスラッシュ: 道中なしで即ボス戦
      state.time = STAGES[n].length;
      state.bossWarned = true;
      sfx.bossWarn(); sfx.warnAlarm();
      scheduleBoss(900);
    } else if (!state.practice && !state.daily && !state.endless) {
      // ストーリーモード: ステージ開始前ブリーフィング（スキップ可能）
      state.briefing = true;
      const bt = $('#briefTitle'), bx = $('#briefText'), bo = $('#briefOverlay');
      if (bt) bt.textContent = STAGES[n].name;
      if (bx) bx.textContent = (STAGES[n].brief || '') + '　⚠ ボス：' + BOSSES[n].name;
      // 初回ガイド表示中はブリーフィングを重ねない（ガイドを閉じたら表示）
      if (bo) bo.classList.toggle('hidden', !!state.guide);
    }
  }
  function closeBriefing() {
    state.briefing = false;
    blurActive();
    const bo = $('#briefOverlay');
    if (bo) bo.classList.add('hidden');
    lastTs = performance.now();
  }
  function startGame(opts) {
    const practiceStage = opts && Number.isFinite(opts.practiceStage) ? opts.practiceStage : null;
    state.practice = practiceStage !== null;
    state.endless = !!(opts && opts.endless);
    state.daily = !!(opts && opts.daily);
    state.bossRush = !!(opts && opts.bossRush);
    state.rushTime = 0; state.metaAwarded = false; state.metaAwardedScore = 0;
    state.ending = false; state.briefing = false; keyCapture = null; btnEditMode = false;
    if (state.daily) {
      const d = new Date();
      state.dailySeed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
      // 開始時点で本日の挑戦を記録する（途中リロードでの再挑戦を防ぐ）
      const prev = dailyRecord();
      if (!prev || prev.date !== todayKey()) {
        try { localStorage.setItem('azure_viper_daily', JSON.stringify({
          date: todayKey(), score: 0, stage: 1 })); } catch (e) {}
      }
    }
    state.endlessLv = 1;
    state.practiceStage = practiceStage || 0;
    state.score = 0; state.lives = diff().lives; state.playing = true; state.paused = false;
    state.loop = 1; state.continues = state.practice ? 0 : 3; state.furthestStage = 1;
    state.bombs = ship().bombs; state.combo = 0; state.comboTimer = 0;
    state.maxCombo = 0; state.kills = 0; player.r = ship().r;
    state.runNoMiss = true; state.bombsUsed = 0; state.historySaved = false;
    state.portalRecorded = false;
    state.runKills = 0; state.capsulesGot = 0; state.runAchievements = [];
    resetPod();
    // 格納庫の永続強化を適用
    const meta = loadMeta();
    state.lives += meta.up.lives || 0;
    state.bombs += meta.up.bombs || 0;
    $('#pauseOverlay').classList.add('hidden');
    $('#pauseBtn').textContent = '⏸';
    const hintEl = $('#btnLayoutHint');
    if (hintEl) hintEl.classList.add('hidden');
    resetPower();
    player.speedLv = meta.up.speed || 0;
    player.options = Math.min(ship().maxOptions, meta.up.option || 0);
    player.barrier = (meta.up.barrier || 0) * 3;
    renderPowerMeter();
    $('#startScreen').classList.add('hidden');
    $('#overScreen').classList.add('hidden');
    $('#gameScreen').classList.remove('hidden');
    document.body.classList.add('playing');
    applyBtnPos(); // 表示後に実幅でボタンサイズを決める
    audio();
    let guideSeen = false;
    try { guideSeen = !!localStorage.getItem('azure_viper_guide_seen'); } catch (e) {}
    state.guide = !guideSeen;
    const guideEl = $('#guideOverlay');
    if (guideEl) guideEl.classList.toggle('hidden', guideSeen);
    startStage(state.practice ? state.practiceStage : 0);
    blurActive(); // 開始ボタンのフォーカス残りでスペース再クリックされるのを防ぐ
    lastTs = performance.now();
    requestAnimationFrame(frame);
  }
  function finalizeRunRecords(cleared) {
    const pts = awardMetaPoints();
    if (state.daily) {
      const prev = dailyRecord();
      if (!prev || prev.date !== todayKey() || state.score >= prev.score) {
        try { localStorage.setItem('azure_viper_daily', JSON.stringify({
          date: todayKey(), score: state.score, stage: state.stage + 1 })); } catch (e) {}
      }
    }
    if (state.bossRush && cleared && state.rushTime > 0) {
      const best = bossRushBest();
      if (!best || state.rushTime < best) {
        try { localStorage.setItem('azure_viper_bossrush_best', String(state.rushTime)); } catch (e) {}
      }
    }
    return pts;
  }
  function backToStart() {
    bossSpawnToken++; keyCapture = null; drag = null;
    if (btnEditMode) setBtnEditMode(false);
    const wasPlaying = state.playing;
    state.playing = false; state.paused = false; state.briefing = false; state.ending = false;
    stopBgm();
    if (wasPlaying) { saveHistory('帰還'); finalizeRunRecords(false); }
    saveBest();
    if (wasPlaying) recordPortal();
    $('#pauseOverlay').classList.add('hidden');
    $('#pauseBtn').textContent = '⏸';
    $('#gameScreen').classList.add('hidden');
    $('#overScreen').classList.add('hidden');
    $('#startScreen').classList.remove('hidden');
    document.body.classList.remove('playing');
    refreshBest();
  }
  function continueGame() {
    if (state.continues <= 0) return;
    state.continues--;
    state.portalRecorded = false; // コンティニュー後の終了で記録を更新する
    keyCapture = null;
    state.lives = diff().lives; state.playing = true; state.paused = false;
    state.bombs = Math.max(state.bombs, ship().bombs); player.r = ship().r;
    resetPower();
    $('#overScreen').classList.add('hidden');
    $('#gameScreen').classList.remove('hidden');
    document.body.classList.add('playing');
    applyBtnPos();
    audio();
    startStage(state.stage);
    blurActive();
    lastTs = performance.now();
    requestAnimationFrame(frame);
  }
  function endGame(cleared) {
    bossSpawnToken++; keyCapture = null; drag = null;
    state.playing = false; state.briefing = false; state.ending = false;
    stopBgm();
    saveHistory(cleared ? 'クリア' : '撃墜');
    const metaPts = finalizeRunRecords(cleared);
    saveBest();
    recordPortal();
    document.body.classList.remove('playing');
    $('#gameScreen').classList.add('hidden');
    $('#overScreen').classList.remove('hidden');
    $('#overHero').textContent = cleared ? '🏆' : '💥';
    $('#overTitle').textContent = state.practice
      ? (cleared ? '練習クリア！' : '練習終了')
      : state.bossRush ? (cleared ? 'ボスラッシュ制覇！' : 'ボスラッシュ終了')
      : state.daily ? 'デイリーチャレンジ終了'
      : cleared ? '全ステージクリア！' : 'ゲームオーバー';
    $('#overText').textContent = cleared
      ? '最終要塞の中枢を破壊し、蒼天に平和が戻った。'
      : 'STAGE ' + (state.stage + 1) + ' で撃墜された…。';
    $('#overScore').textContent = state.score.toLocaleString();
    const detailEl = $('#overDetail');
    if (detailEl) {
      const achNames = state.runAchievements.map(id => {
        const def = ACHIEVEMENTS.find(a => a.id === id);
        return def ? '🏅' + def.label : '';
      }).filter(Boolean);
      detailEl.innerHTML =
        '<div>到達：' + (state.endless ? 'エンドレス Lv' + state.endlessLv + ' ' : '') +
        'STAGE ' + (state.stage + 1) + (state.loop > 1 ? '（' + state.loop + '周目）' : '') +
        ' ／ 機種：' + ship().name + ' ／ ' + diff().label + '</div>' +
        '<div>撃破数 ' + state.runKills.toLocaleString() +
        ' ／ 最大コンボ ' + state.maxCombo +
        ' ／ カプセル ' + state.capsulesGot +
        ' ／ ボム使用 ' + state.bombsUsed + '</div>' +
        (achNames.length ? '<div>獲得した称号：' + achNames.join('、') + '</div>' : '') +
        (metaPts > 0 ? '<div>🔧 整備ポイント +' + metaPts + 'pt 獲得（格納庫で強化できる）</div>' : '') +
        (state.bossRush ? '<div>👑 ボスラッシュタイム ' + state.rushTime.toFixed(1) + '秒</div>' : '') +
        (state.daily ? '<div>📅 デイリーチャレンジ記録を保存した</div>' : '');
    }
    $('#overBest').textContent = bestScore().toLocaleString();
    const contBtn = $('#continueBtn');
    contBtn.classList.toggle('hidden', cleared || state.practice || state.continues <= 0);
    contBtn.textContent = 'コンティニュー（残り' + state.continues + '回・スコア引き継ぎ）';
  }
  function updateHud() {
    $('#hudScore').textContent = 'SCORE ' + state.score.toLocaleString();
    $('#hudLives').textContent = '🛩×' + Math.max(0, state.lives);
    const b = $('#hudBombs'); if (b) b.textContent = '💣×' + Math.max(0, state.bombs);
    const c = $('#hudCombo');
    if (c) c.textContent = state.combo >= 2
      ? state.combo + ' COMBO ×' + comboMul().toFixed(2) : '';
  }
  // 敵撃破の共通処理（スコア・コンボ・カプセル）
  function killEnemy(e) {
    state.combo++; state.comboTimer = 2.5;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    state.stageMaxCombo = Math.max(state.stageMaxCombo, state.combo);
    if (state.combo >= 100) unlockAchievement('combo100');
    state.kills++; state.runKills++;
    addScore(e.score, e.x, e.y - 18);
    if (state.combo > 0 && state.combo % 20 === 0) {
      popups.push({ x: W / 2, y: 120, text: state.combo + ' COMBO!', life: 1.2, big: true });
    }
    sfx.explosion();
    if (e.kind === 'midboss' || e.kind === 'shield') state.hitstop = Math.max(state.hitstop, 0.07);
    else if (e.kind === 'heavy' || e.kind === 'spreader') state.hitstop = Math.max(state.hitstop, 0.035);
    explode(e.x, e.y, e.kind === 'heavy' || e.kind === 'spreader' || e.kind === 'midboss');
    debris(e.x, e.y, e.kind === 'midboss' ? 16 : 6);
    if (e.oneUpCarrier) {
      capsules.push({ x: e.x, y: e.y, r: 14, t: 0, oneUp: true });
    }
    if (e.kind === 'midboss') {
      dropCapsule(e.x, e.y);
      if (!pod.owned) capsules.push({ x: e.x - 30, y: e.y + 30, r: 14, t: 0, force: true });
      if (state.bombs < 5) { state.bombs++; popups.push({ x: e.x, y: e.y - 44, text: '💣+1', life: 1.1 }); }
    } else if (e.capsuleCarrier) {
      dropCapsule(e.x, e.y);
    } else if (e.formation) {
      const mates = enemies.filter(o => o.formation && o.hp > 0 && o !== e);
      if (mates.length === 0) dropCapsule(e.x, e.y);
    } else if (!pod.owned && e.kind === 'heavy' && Math.random() < 0.3) {
      capsules.push({ x: e.x, y: e.y, r: 14, t: 0, force: true });
    } else if (e.kind === 'heavy' || e.kind === 'turret' || Math.random() < 0.08) {
      dropCapsule(e.x, e.y);
    }
    updateHud();
  }
  function damageBoss(dmg, x, y) {
    const boss = state.boss;
    if (!boss || !boss.entered) return;
    boss.hp -= dmg;
    boss.flash = 0.08;
    burst(x, y, '#fde68a', 5);
    if (boss.hp <= 0 && !state.bossDeath) {
      addScore(10000 * (state.stage + 1), boss.x, boss.y - 70);
      sfx.bigExplosion();
      vibrate([60, 40, 60, 40, 160]);
      state.shake = 0.9; state.flash = 0.4;
      explode(boss.x, boss.y, true);
      debris(boss.x, boss.y, 26);
      state.bossDeath = { x: boss.x, y: boss.y, t: 1.5, tick: 0, img: boss.img, size: boss.size };
      state.slowmo = Math.max(state.slowmo, 0.55);
      state.boss = null;
      enemyBullets = [];
      $('#bossBar').classList.add('hidden');
      updateHud();
    }
  }
  function bossPartY(boss, part) {
    return boss.y + part.dy + Math.sin(boss.t * 2.1 + (part.dy > 0 ? 0 : Math.PI)) * 14;
  }
  function damageBossPart(boss, part, dmg, x, y) {
    if (!part.alive) return;
    part.hp -= dmg;
    part.flash = 0.08;
    burst(x, y, '#fde68a', 5);
    if (part.hp <= 0) {
      part.alive = false;
      addScore(2000, boss.x - 30, boss.y + part.dy - 30);
      popups.push({ x: boss.x - 60, y: boss.y + part.dy,
        text: '部位破壊！', life: 1.3, big: true });
      state.hitstop = Math.max(state.hitstop, 0.09);
      explode(boss.x - 30, boss.y + part.dy, true);
      debris(boss.x - 30, boss.y + part.dy, 14);
      sfx.bigExplosion();
      state.shake = Math.max(state.shake, 0.45);
      if (boss.parts.every(pt => !pt.alive)) {
        boss.partsBroken = true;
        unlockAchievement('partsBreak');
        popups.push({ x: W / 2, y: 120, text: '⚠ ボスが暴走状態に！', life: 1.8, big: true });
      }
    }
  }
  // チャージショット: 長押しで溜めて貫通の大弾を放つ
  function chargeStart() {
    if (!state.playing || overlayBlocking() || player.dead > 0) return;
    state.charging = true;
  }
  function chargeRelease() {
    if (!state.charging) return;
    state.charging = false;
    const c = state.charge;
    state.charge = 0;
    if (!state.playing || overlayBlocking() || player.dead > 0 || c < 0.25) return;
    const full = c >= 0.99;
    bullets.push({ x: player.x + 34, y: player.y, vx: 980, vy: 0,
      r: 12 + c * 22, dmg: Math.round(6 + c * 26) * ship().dmg,
      charge: true, hitIds: new Set() });
    burst(player.x + 34, player.y, full ? '#facc15' : '#67e8f9', full ? 30 : 16, full);
    rings.push({ x: player.x + 34, y: player.y, r: 10, vr: 420, life: 0.35,
      color: full ? '#facc15' : '#67e8f9' });
    tone(full ? 180 : 260, 0.4, 'sawtooth', 0.1, 1400);
    state.shake = Math.max(state.shake, full ? 0.35 : 0.15);
    vibrate(full ? 70 : 30);
  }
  // ボム：画面全体攻撃＋敵弾消去
  function useBomb() {
    if (!state.playing || overlayBlocking() || player.dead > 0 || state.bombs <= 0) return false;
    state.bombs--;
    state.bombsUsed++;
    state.bombFx = 0.55; state.flash = Math.max(state.flash, 0.55);
    state.shake = Math.max(state.shake, 0.7);
    sfx.bomb(); vibrate([70, 40, 140]);
    rings.push({ x: player.x, y: player.y, r: 24, vr: 1500, life: 0.6, color: '#ffd166' });
    rings.push({ x: player.x, y: player.y, r: 10, vr: 1050, life: 0.7, color: '#67e8f9' });
    const cleared = enemyBullets.length;
    enemyBullets = [];
    if (cleared) addScore(cleared * 10, player.x, player.y - 40);
    for (const e of enemies) {
      if (e.hp > 0 && e.x > -40 && e.x < W + 60) {
        e.hp -= 30; e.flash = 0.1;
        if (e.hp <= 0) killEnemy(e);
      }
    }
    enemies = enemies.filter(e => e.hp > 0);
    if (state.boss) damageBoss(60, state.boss.x - 40, state.boss.y);
    popups.push({ x: W / 2, y: H / 2 - 110, text: '💣 BOMB!', life: 1, big: true });
    updateHud();
    return true;
  }
  function debris(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 260;
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
        life: 0.7 + Math.random() * 0.7, color: ['#94a3b8', '#f59e0b', '#e2e8f0'][i % 3],
        s: 4 + Math.random() * 7, drag: 0.6, debris: true,
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 14, grav: 320 });
    }
  }

  // ---- 敵生成 ----
  function spawnEnemy(kind, x, y, extra) {
    const base = {
      dart:   { hp: 1, r: 16, score: 100, img: 'enemyDart' },
      saucer: { hp: 2, r: 18, score: 150, img: 'enemySaucer' },
      bat:    { hp: 2, r: 17, score: 200, img: 'enemyBat' },
      heavy:  { hp: 10, r: 30, score: 500, img: 'enemyHeavy' },
      turret: { hp: 6, r: 18, score: 300, img: 'enemyHeavy' },
      crawler: { hp: 4, r: 17, score: 250, img: 'enemyBat' },
      spreader: { hp: 8, r: 24, score: 400, img: 'enemySaucer' },
      midboss: { hp: 90, r: 46, score: 5000, img: 'midboss' },
      shield: { hp: 9, r: 26, score: 600, img: 'enemyHeavy' },
      warper: { hp: 4, r: 18, score: 450, img: 'enemySaucer' },
    }[kind];
    const e = Object.assign({ kind, x, y, t: 0, fireTimer: 1 + gameRandom() * 1.5,
      baseY: y, phase: gameRandom() * Math.PI * 2, warpTimer: 1.6 + gameRandom() }, base, extra || {});
    if (kind === 'midboss') e.hp += state.stage * 45;
    e.hp = Math.max(1, Math.round(e.hp * diff().enemyHp * (1 + (state.loop - 1) * 0.35)));
    e.flash = 0;
    e.maxHp = e.hp;
    e.id = ++spawnEnemy.seq;
    enemies.push(e);
  }
  spawnEnemy.seq = 0;
  function spawnWave() {
    const st = state.stage;
    const roll = gameRandom();
    if (roll < 0.30) { // 編隊（全滅でカプセル。形は4種）
      const y = 110 + gameRandom() * (H - 220);
      const shape = formationCount % 4;
      if (shape === 0) { // 横一列
        for (let i = 0; i < 5; i++) spawnEnemy('dart', W + 40 + i * 46, y, { formation: true });
      } else if (shape === 1) { // V字（先頭がカプセル持ち）
        spawnEnemy('dart', W + 40, y, { formation: true, capsuleCarrier: true });
        for (let i = 1; i <= 2; i++) {
          spawnEnemy('dart', W + 40 + i * 44, y - i * 40, { formation: true });
          spawnEnemy('dart', W + 40 + i * 44, y + i * 40, { formation: true });
        }
      } else if (shape === 2) { // 円陣（サイン波敵）
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          spawnEnemy('saucer', W + 110 + Math.cos(a) * 62, y + Math.sin(a) * 62,
            { formation: true });
        }
      } else { // 縦列（高速）
        for (let i = 0; i < 5; i++) {
          spawnEnemy('dart', W + 40, 80 + i * ((H - 160) / 4), { formation: true, fast: true });
        }
      }
      formationCount++;
    } else if (roll < 0.55) { // サイン波
      const y = 110 + gameRandom() * (H - 220);
      for (let i = 0; i < 4; i++) spawnEnemy('saucer', W + 40 + i * 52, y);
    } else if (roll < 0.75) { // 突撃
      const y = 70 + gameRandom() * (H - 140);
      spawnEnemy('bat', W + 40, y);
      if (st >= 1) spawnEnemy('bat', W + 110, H - y);
    } else if (roll < 0.86) { // 重装
      spawnEnemy('heavy', W + 60, 110 + gameRandom() * (H - 220));
    } else if (roll < 0.93 && st >= 1) { // 壁這い（上下の壁沿いを進む）
      const top = gameRandom() < 0.5;
      spawnEnemy('crawler', W + 40, top ? 46 : H - 46, { top });
      spawnEnemy('crawler', W + 110, top ? 46 : H - 46, { top });
    } else if (roll < 0.945 && st >= 1) { // 盾持ち（正面攻撃を防ぐ）
      spawnEnemy('shield', W + 60, 110 + gameRandom() * (H - 220));
    } else if (roll < 0.97 && st >= 2) { // ワープ（瞬間移動して狙撃）
      spawnEnemy('warper', W + 60, 110 + gameRandom() * (H - 220));
    } else if (roll < 0.985 && st >= 1) { // ばらまき（停滞して放射弾）
      spawnEnemy('spreader', W + 60, 120 + gameRandom() * (H - 240));
    } else { // 砲台（上下の岩壁上）
      const top = gameRandom() < 0.5;
      spawnEnemy('turret', W + 40, top ? 52 : H - 52, { top });
    }
  }
  function spawnBoss() {
    const cfg = STAGES[state.stage];
    const def = BOSSES[state.stage] || BOSSES[0];
    const bossHp = Math.round(cfg.bossHp * diff().enemyHp * (1 + (state.loop - 1) * 0.5));
    const partHp = Math.round(bossHp * 0.16);
    state.boss = { x: W + 160, y: H / 2, hp: bossHp, maxHp: bossHp,
      r: def.r, t: 0, phase: 'enter', fireTimer: 1, spiral: 0,
      entered: false, final: !!cfg.final, flash: 0, partsBroken: false, form2: false,
      def, name: def.name, img: def.img, color: def.color, size: def.size,
      dashWarned: false, summonTimer: 5, fightT: 0,
      parts: [
        { dy: -108, hp: partHp, maxHp: partHp, r: 34, alive: true, fireTimer: 1.4, flash: 0 },
        { dy: 108, hp: partHp, maxHp: partHp, r: 34, alive: true, fireTimer: 2.0, flash: 0 },
      ] };
    $('#bossBar').classList.remove('hidden');
    const bn = $('#bossName');
    if (bn) bn.textContent = def.name;
    startBgm(cfg.final ? 'final' : 'boss');
  }
  function dropCapsule(x, y) {
    capsules.push({ x, y, r: 13, t: 0 });
  }

  // ---- 入力 ----
  const keys = {};
  let keyCapture = null; // キーコンフィグ受付中のアクションID
  document.addEventListener('keydown', e => {
    const k = e.key === ' ' ? ' ' : e.key.toLowerCase();
    if (keyCapture) {
      e.preventDefault();
      const dup = Object.keys(settings.keys).some(
        a => a !== keyCapture && settings.keys[a] === k);
      // 重複・移動キーへの割り当ては受け付けない（操作不能化を防ぐ）
      if (k.length === 1 && k !== 'escape' && !dup && !'wasd'.includes(k)) {
        settings.keys[keyCapture] = k;
        saveSettings();
      }
      keyCapture = null;
      renderKeyConfig();
      return;
    }
    if (state.briefing && !state.guide && (k === ' ' || k === 'enter')) {
      e.preventDefault(); closeBriefing(); return;
    }
    if (state.guide && (k === ' ' || k === 'enter')) {
      e.preventDefault(); closeGuide(); return;
    }
    if (state.ending && (k === ' ' || k === 'enter')) {
      e.preventDefault(); proceedEnding(); return;
    }
    // プレイ中のスペース/Enterでフォーカス中のボタンが再クリックされるのを防ぐ
    if (state.playing && !state.paused && (k === ' ' || k === 'enter')) e.preventDefault();
    keys[k] = true;
    if (k === settings.keys.power) { e.preventDefault(); activatePower(); }
    if (k === settings.keys.bomb) useBomb();
    if (k === settings.keys.force) togglePod();
    if (k === settings.keys.charge && !e.repeat) chargeStart();
    if ((e.key === 'Escape' || k === settings.keys.pause) && state.playing) setPaused(!state.paused);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  });
  document.addEventListener('keyup', e => {
    const k = e.key === ' ' ? ' ' : e.key.toLowerCase();
    keys[k] = false;
    if (k === settings.keys.charge) chargeRelease();
  });
  if (window.addEventListener) {
    window.addEventListener('blur', () => {
      for (const k of Object.keys(keys)) keys[k] = false;
      state.charging = false; state.charge = 0; drag = null;
    });
    window.addEventListener('resize', () => applyBtnPos());
  }
  function blurActive() {
    const ae = document.activeElement;
    if (ae && ae.blur) ae.blur();
  }
  // オーバーレイ表示中は裏でゲーム操作を受け付けない
  function overlayBlocking() {
    return state.paused || state.guide || state.briefing || state.ending || btnEditMode;
  }
  const KEY_DEFS = [
    { id: 'power', label: '⚡POWER' }, { id: 'bomb', label: '💣BOMB' },
    { id: 'force', label: '🛡FORCE' }, { id: 'charge', label: '🔥CHARGE' },
    { id: 'pause', label: '⏸PAUSE' },
  ];
  function keyLabel(k) { return k === ' ' ? 'SPACE' : k.toUpperCase(); }
  function renderKeyConfig() {
    const wrap = $('#keyConfigRow');
    if (!wrap || !document.createElement) return;
    wrap.innerHTML = '';
    for (const d of KEY_DEFS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'miniBtn keyBtn' + (keyCapture === d.id ? ' listening' : '');
      btn.textContent = d.label + '：' + (keyCapture === d.id ? 'キー入力待ち…' : keyLabel(settings.keys[d.id]));
      btn.addEventListener('click', () => { keyCapture = d.id; renderKeyConfig(); });
      wrap.appendChild(btn);
    }
  }
  let drag = null;
  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / rect.width * W,
             y: (e.clientY - rect.top) / rect.height * H };
  }
  canvas.addEventListener('pointerdown', e => {
    if (overlayBlocking()) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const p = canvasPos(e);
    drag = { lx: p.x, ly: p.y };
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag || overlayBlocking()) return;
    const p = canvasPos(e);
    player.x += (p.x - drag.lx) * settings.sensitivity;
    player.y += (p.y - drag.ly) * settings.sensitivity;
    drag = { lx: p.x, ly: p.y };
  });
  const endDrag = () => { drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  // ボタン配置カスタマイズ（POWER/BOMB/FORCEをドラッグ移動、位置を保存）
  const BTN_DEFS = [
    { id: 'power', sel: '#powerBtn', def: { x: 0.945, y: 0.865 }, action: activatePower },
    { id: 'bomb', sel: '#bombBtn', def: { x: 0.845, y: 0.865 }, action: useBomb },
    { id: 'force', sel: '#forceBtn', def: { x: 0.745, y: 0.865 }, action: togglePod },
    { id: 'charge', sel: '#chargeBtn', def: { x: 0.645, y: 0.865 }, action: chargeStart, hold: true },
  ];
  let btnEditMode = false;
  function applyBtnPos() {
    for (const def of BTN_DEFS) {
      const el = $(def.sel);
      if (!el || !el.style) continue;
      const pos = (settings.btnPos && settings.btnPos[def.id]) || def.def;
      el.style.left = (pos.x * 100) + '%';
      el.style.top = (pos.y * 100) + '%';
      el.style.right = 'auto';
      el.style.bottom = 'auto';
      el.style.transform = 'translate(-50%,-50%)';
      const wrapEl = $('#stageWrap');
      const wrapW = wrapEl && wrapEl.getBoundingClientRect
        ? wrapEl.getBoundingClientRect().width : 0;
      // 狭い横画面でも4ボタンが重ならないよう画面幅に合わせて縮める
      const bs = Math.round(Math.min(76 * settings.btnSize,
        wrapW > 0 ? wrapW * 0.098 : 76 * settings.btnSize));
      el.style.width = bs + 'px'; el.style.height = bs + 'px';
      el.style.fontSize = Math.round(13 * settings.btnSize) + 'px';
      el.classList.toggle('editing', btnEditMode);
    }
  }
  for (const def of BTN_DEFS) {
    const el = $(def.sel);
    if (!el) continue;
    let dragBtn = null;
    el.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (btnEditMode) {
        dragBtn = true;
        if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
      } else {
        def.action();
      }
    });
    el.addEventListener('pointermove', e => {
      if (!dragBtn || !btnEditMode) return;
      const wrap = $('#stageWrap');
      if (!wrap || !wrap.getBoundingClientRect) return;
      const rect = wrap.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      settings.btnPos = settings.btnPos || {};
      settings.btnPos[def.id] = {
        x: Math.max(0.04, Math.min(0.97, (e.clientX - rect.left) / rect.width)),
        y: Math.max(0.06, Math.min(0.95, (e.clientY - rect.top) / rect.height)),
      };
      applyBtnPos();
    });
    const endBtnDrag = () => {
      if (dragBtn) { dragBtn = null; saveSettings(); }
      if (def.hold && !btnEditMode) chargeRelease();
    };
    el.addEventListener('pointerup', endBtnDrag);
    el.addEventListener('pointercancel', endBtnDrag);
  }
  function setBtnEditMode(v) {
    btnEditMode = v;
    const btn = $('#btnLayoutBtn');
    if (btn) btn.textContent = v ? '✅ 配置を確定' : '🎛 ボタン配置を変更';
    const hint = $('#btnLayoutHint');
    if (hint) hint.classList.toggle('hidden', !v);
    if (v) {
      // 配置編集中はゲームを止めたままにする（裏で被弾しない）
      state.paused = true;
      state.charging = false; state.charge = 0; drag = null;
      $('#pauseOverlay').classList.add('hidden');
      $('#pauseBtn').textContent = '⏸';
      blurActive();
    } else if (state.playing && state.paused) {
      $('#pauseOverlay').classList.remove('hidden');
    }
    applyBtnPos();
  }
  const layoutBtn = $('#btnLayoutBtn');
  if (layoutBtn) layoutBtn.addEventListener('click', () => setBtnEditMode(!btnEditMode));
  const layoutResetBtn = $('#btnLayoutResetBtn');
  if (layoutResetBtn) layoutResetBtn.addEventListener('click', () => {
    settings.btnPos = null;
    saveSettings();
    applyBtnPos();
  });
  function setPaused(v) {
    if (!state.playing) return;
    // ブリーフィング/ガイド/エンディングの上にポーズを重ねない
    if (state.briefing || state.guide || state.ending) return;
    if (btnEditMode) { setBtnEditMode(false); v = true; } // 配置確定→ポーズ画面へ
    state.paused = v;
    if (v) { state.charging = false; state.charge = 0; drag = null; }
    else { keyCapture = null; renderKeyConfig(); blurActive(); }
    $('#pauseBtn').textContent = v ? '▶' : '⏸';
    $('#pauseOverlay').classList.toggle('hidden', !v);
    if (v) syncSettingsUi();
  }
  $('#pauseBtn').addEventListener('click', () => setPaused(!state.paused));
  $('#resumeBtn').addEventListener('click', () => setPaused(false));
  $('#pauseBackBtn').addEventListener('click', backToStart);

  // ---- 更新 ----
  function playerHit() {
    if (player.invuln > 0 || player.dead > 0) return;
    if (player.barrier > 0) {
      player.barrier--;
      player.invuln = 1;
      sfx.hit();
      vibrate(40);
      burst(player.x, player.y, '#5eead4', 16);
      rings.push({ x: player.x, y: player.y, r: 20, vr: 260, life: 0.35, color: '#5eead4' });
      renderPowerMeter();
      return;
    }
    player.dead = 1.6;
    state.charging = false; state.charge = 0;
    state.hitstop = Math.max(state.hitstop, 0.12);
    state.slowmo = Math.max(state.slowmo, 0.35);
    state.lives--;
    state.combo = 0; state.comboTimer = 0; state.noMiss = false; state.runNoMiss = false;
    state.shake = 0.6;
    sfx.bigExplosion();
    vibrate([80, 40, 120]);
    explode(player.x, player.y, true);
    updateHud();
  }
  function fireFrom(x, y) {
    const sd = ship().dmg;
    if (player.wave) {
      // 波動砲: 上下にうねる貫通弾。アズールバイパーの得意武器（威力+1）
      const dmg = sd + (player.waveLv >= 3 ? 1 : 0) + (settings.ship === 'viper' ? 1 : 0);
      for (const dir of [-1, 1]) {
        bullets.push({ x: x + 24, y, baseY: y, vx: 660, vy: dir * (150 + player.waveLv * 45),
          r: 6 + player.waveLv * 2.5, dmg, wave: true, waveLv: player.waveLv, hitIds: new Set() });
      }
      sfx.wave();
    } else if (player.laser) {
      // レーザーはクリムゾンファングの得意武器（威力+1）
      bullets.push({ x: x + 26, y, vx: 900, vy: 0, r: 4 + player.laserLv * 2,
        dmg: player.laserLv + sd + (settings.ship === 'crimson' ? 1 : 0),
        laser: true, laserLv: player.laserLv });
    } else {
      bullets.push({ x: x + 26, y, vx: 760, vy: 0, r: 4, dmg: sd });
      if (player.double) bullets.push({ x: x + 16, y: y - 6, vx: 620, vy: -300, r: 4, dmg: sd });
    }
  }
  function optionPos(i) {
    const back = 14 + i * 12;
    const p = player.trail[Math.min(back, player.trail.length - 1)] || player;
    return { x: p.x - 6 - (i === 2 ? 16 : 0), y: p.y + (i === 0 ? 26 : i === 1 ? -26 : 0) * 0.4 };
  }

  function startNextLoop() {
    unlockAchievement('loop2');
    if (state.runNoMiss) unlockAchievement('noMissClear');
    if (state.bombsUsed === 0) unlockAchievement('noBombClear');
    state.loop++;
    state.lives++;
    popups.push({ x: W / 2, y: H / 2 - 90,
      text: state.loop + '周目突入！ スコア' + state.loop + '倍', life: 2.2, big: true });
    updateHud();
    startStage(0);
  }
  function proceedNextStage() {
    if (state.stage === 0) unlockAchievement('firstClear');
    if (state.practice) { endGame(true); return; }
    if (state.bossRush) {
      if (state.stage >= STAGES.length - 1) { endGame(true); }
      else startStage(state.stage + 1);
      return;
    }
    if (state.stage >= STAGES.length - 1 && state.endless) {
      state.endlessLv++;
      state.lives++;
      popups.push({ x: W / 2, y: H / 2 - 90,
        text: '♾ エンドレス Lv' + state.endlessLv + '（高速化）', life: 2.2, big: true });
      updateHud();
      startStage(0);
    } else if (state.stage >= STAGES.length - 1) {
      if (state.daily) { endGame(true); return; }
      // エンディング表示（ボタンで2周目へ）
      state.ending = true;
      const eo = $('#endingOverlay');
      if (eo) eo.classList.remove('hidden');
      sfx.clearJingle();
    } else {
      startStage(state.stage + 1);
    }
  }
  function update(dt) {
    const cfg = STAGES[state.stage];
    state.time += dt;
    if (state.bossRush) state.rushTime += dt;
    state.scroll += dt * 60;
    if (state.shake > 0) state.shake -= dt;
    if (state.bombFx > 0) state.bombFx -= dt;
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0 && state.combo > 0) { state.combo = 0; updateHud(); }
    }
    for (const s of stars) { s.x -= s.v * dt; if (s.x < 0) { s.x = W; s.y = Math.random() * H; } }

    // 地形（上下の岩壁）
    if (!state.boss) {
      const last = rocks[rocks.length - 1];
      if (!last || last.x < W - 70) {
        const gapC = H / 2 + Math.sin(state.time * 0.35 + state.stage) * 120;
        const gapH = Math.max(205, 300 - state.stage * 22);
        rocks.push({ x: W + 40, topH: Math.max(24, gapC - gapH / 2),
          botY: Math.min(H - 24, gapC + gapH / 2), w: 76, seed: Math.random() * 10 });
      }
    }
    for (const r of rocks) r.x -= 60 * dt;
    rocks = rocks.filter(r => r.x > -100);

    // プレイヤー移動（キー）
    if (player.dead <= 0) {
      const sp = ship().speed + player.speedLv * 55;
      if (keys['arrowleft'] || keys['a']) player.x -= sp * dt;
      if (keys['arrowright'] || keys['d']) player.x += sp * dt;
      if (keys['arrowup'] || keys['w']) player.y -= sp * dt;
      if (keys['arrowdown'] || keys['s']) player.y += sp * dt;
      player.x = Math.max(30, Math.min(W - 30, player.x));
      player.y = Math.max(26, Math.min(H - 26, player.y));
      player.engineTimer -= dt;
      if (player.engineTimer <= 0) {
        player.engineTimer = 0.03;
        particles.push({ x: player.x - 30, y: player.y + (Math.random() - 0.5) * 6,
          vx: -190 - Math.random() * 90, vy: (Math.random() - 0.5) * 36,
          life: 0.28, color: Math.random() < 0.5 ? '#67e8f9' : '#38bdf8', s: 3.5, drag: 0.5 });
      }
      const vyNow = dt > 0 ? (player.y - player.prevY) / dt : 0;
      player.prevY = player.y;
      player.tilt += (Math.max(-0.32, Math.min(0.32, vyNow * 0.0009)) - player.tilt) * Math.min(1, dt * 10);
      player.trail.unshift({ x: player.x, y: player.y });
      if (player.trail.length > 40) player.trail.pop();
      if (player.invuln > 0) player.invuln -= dt;

      if (state.charging) {
        const rate = settings.ship === 'gale' ? 1.5 : 1;
        state.charge = Math.min(1, state.charge + dt / 1.15 * rate);
        if (Math.random() < 0.7) particles.push({
          x: player.x + 30 + (Math.random() - 0.5) * 40,
          y: player.y + (Math.random() - 0.5) * 40,
          vx: -120, vy: 0, life: 0.22,
          color: state.charge >= 0.99 ? '#facc15' : '#67e8f9', s: 3.5, drag: 0 });
      }
      // 自動連射（チャージ中は連射が遅くなる）
      player.fireTimer -= dt;
      if (player.fireTimer <= 0) {
        player.fireTimer = (player.laser ? ship().fireInt + 0.03 : ship().fireInt) * (state.charging ? 2.2 : 1);
        fireFrom(player.x, player.y);
        if (pod.owned && pod.mode === 'attached') fireFrom(pod.x, pod.y);
        for (let i = 0; i < player.options; i++) {
          const o = optionPos(i);
          fireFrom(o.x, o.y);
        }
        if (player.missile) {
          missiles.push({ x: player.x, y: player.y + 14, vx: 260, vy: 130, r: 6 });
          if (player.missileLv >= 2) {
            missiles.push({ x: player.x, y: player.y - 14, vx: 260, vy: -130, r: 6, up: true });
          }
        }
        sfx.shoot();
      }
      // 地形衝突
      for (const r of rocks) {
        if (player.x + 10 > r.x && player.x - 10 < r.x + r.w &&
            (player.y - 8 < r.topH || player.y + 8 > r.botY)) {
          playerHit();
          break;
        }
      }
    } else {
      player.dead -= dt;
      if (player.dead <= 0) {
        if (state.lives < 0) { endGame(false); return; }
        resetPower();
        player.x = 120; player.y = H / 2; player.invuln = 2.5; player.trail = [];
        enemyBullets = [];
      }
    }

    // ステージギミック: 開閉ゲート（隙間を抜けないと衝突）
    if (state.stage >= 1 && !state.boss && !state.bossRush && state.stageClearTimer <= 0 && state.bonusTimer <= 0) {
      state.gateTimer -= dt;
      if (state.gateTimer <= 0 && state.time < cfg.length - 4) {
        state.gateTimer = 13 + Math.random() * 5;
        gates.push({ x: W + 60, gapY: H / 2, t: Math.random() * 6, passed: false });
        popups.push({ x: W / 2, y: 96, text: '⚠ ゲート接近：隙間を抜けろ！', life: 1.6, big: true });
      }
    }
    for (const g of gates) {
      g.x -= 60 * dt; g.t += dt;
      g.gapY = H / 2 + Math.sin(g.t * 0.85) * (H / 2 - 150);
      if (!g.passed && player.dead <= 0 && Math.abs(player.x - g.x) < 16) {
        if (Math.abs(player.y - g.gapY) > 78) playerHit();
        else if (player.x > g.x) { g.passed = true; addScore(300, player.x, player.y - 40); }
      }
    }
    gates = gates.filter(g => g.x > -60);
    // 重力ゾーン（ステージ3以降、周期的に上下へ引かれる。弱め＋予告付き）
    if (state.stage >= 2 && player.dead <= 0 && !state.boss && !state.bossRush) {
      const phase = Math.sin(state.time * 0.45);
      if (Math.abs(phase) > 0.55 && Math.abs(phase) <= 0.88 &&
          !state.gravityWarned) {
        state.gravityWarned = true;
        popups.push({ x: W / 2, y: 90,
          text: phase > 0 ? '▼ 重力ゾーン接近 ▼' : '▲ 重力ゾーン接近 ▲',
          life: 1.2, big: false });
      }
      if (Math.abs(phase) <= 0.55) state.gravityWarned = false;
      if (Math.abs(phase) > 0.88) {
        const ramp = Math.min(1, (Math.abs(phase) - 0.88) / 0.12);
        player.y += Math.sign(phase) * 38 * ramp * dt;
        player.y = Math.max(26, Math.min(H - 26, player.y));
        if (Math.random() < 0.4) particles.push({ x: Math.random() * W,
          y: phase > 0 ? -6 : H + 6, vx: -80, vy: Math.sign(phase) * 260,
          life: 0.7, color: 'rgba(192,132,252,.6)', s: 3, drag: 0 });
      }
    }
    // 隠し1UP: 金色の敵が中盤過ぎに一度だけ横切る
    if (!state.oneUpSpawned && !state.boss && !state.bossRush && state.time >= cfg.length * 0.72 &&
        state.stageClearTimer <= 0 && state.bonusTimer <= 0) {
      state.oneUpSpawned = true;
      spawnEnemy('dart', W + 40, 90 + Math.random() * (H - 180), { oneUpCarrier: true });
    }
    // ボーナスステージ: カプセルが降り注ぐ
    if (state.bonusTimer > 0) {
      state.bonusTimer -= dt;
      state.bonusTick = (state.bonusTick || 0) - dt;
      if (state.bonusTick <= 0) {
        state.bonusTick = 0.32;
        capsules.push({ x: 120 + Math.random() * (W - 240), y: -20, r: 13, t: 0, vy: 150 });
      }
      if (state.bonusTimer <= 0) proceedNextStage();
    }
    if (state.warp > 0) state.warp -= dt;
    // 敵出現
    if (!state.boss && !state.bossRush && state.stageClearTimer <= 0 && state.bonusTimer <= 0) {
      if (!state.midbossSpawned && state.time >= cfg.length / 2) {
        state.midbossSpawned = true;
        spawnEnemy('midboss', W + 90, H / 2);
        popups.push({ x: W / 2, y: 110, text: '⚠ 中型敵接近 ⚠', life: 1.6, big: true });
        sfx.bossWarn();
      }
      if (state.time < cfg.length) {
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnWave();
          spawnTimer = Math.max(0.75, (2.4 - state.stage * 0.4 - state.time * 0.012) / (state.endless ? 1 + (state.endlessLv - 1) * 0.18 : 1));
        }
      } else if (!state.bossWarned) {
        state.bossWarned = true;
        sfx.bossWarn(); sfx.warnAlarm();
        scheduleBoss(1600);
      }
    }

    // 弾
    for (const b of bullets) {
      if (b.wave) b.vy += (b.baseY - b.y) * 26 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.wave && Math.random() < 0.8) particles.push({ x: b.x - 14, y: b.y,
        vx: -60, vy: 0, life: 0.24, color: 'rgba(192,132,252,.8)', s: 4, drag: 1 });
      if (b.laser && Math.random() < 0.8) particles.push({ x: b.x - 26, y: b.y,
        vx: -70, vy: (Math.random() - 0.5) * 30, life: 0.22,
        color: 'rgba(103,232,249,.75)', s: 3, drag: 1 });
    }
    bullets = bullets.filter(b => b.x < W + 40 && b.y > -30 && b.y < H + 30);
    for (const m of missiles) {
      m.vy += (m.up ? -520 : 520) * dt; m.x += m.vx * dt; m.y += m.vy * dt;
      for (const r of rocks) {
        if (!m.up && m.x > r.x && m.x < r.x + r.w && m.y > r.botY) { m.y = r.botY; m.vy = 0; m.vx = 420; }
        if (m.up && m.x > r.x && m.x < r.x + r.w && m.y < r.topH) { m.y = r.topH; m.vy = 0; m.vx = 420; }
      }
      if (Math.random() < 0.7) particles.push({ x: m.x - 8, y: m.y, vx: -60, vy: 0,
        life: 0.3, color: 'rgba(226,232,240,.8)', s: 3, drag: 1 });
    }
    missiles = missiles.filter(m => m.x < W + 40 && m.y < H + 30);
    const splitBullets = [];
    let gravPullX = 0, gravPullY = 0;
    for (const b of enemyBullets) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.age = (b.age || 0) + dt;
      if (b.grav && player.dead <= 0 && player.invuln <= 0) { // 重力弾: 近くの自機を引き寄せる（複数でも合計に上限）
        const dx = b.x - player.x, dy = b.y - player.y;
        const d = Math.hypot(dx, dy);
        if (d > 30 && d < 280) {
          const pull = 150 * (1 - d / 280);
          gravPullX += dx / d * pull;
          gravPullY += dy / d * pull;
        }
      }
      if (b.ice && !b.split && b.age > 1.1) { // 氷弾: 途中で上下に分裂
        b.split = true;
        for (const s of [-1, 1]) splitBullets.push({ x: b.x, y: b.y,
          vx: b.vx * 0.9, vy: s * 135 * diff().bulletSpd, r: 5, color: '#a5f3fc' });
      }
      if (Math.random() < 0.35) particles.push({ x: b.x, y: b.y, vx: 0, vy: 0,
        life: 0.2, color: b.color || 'rgba(255,93,115,.55)', s: b.grav ? 7 : 4, drag: 0 });
    }
    if (gravPullX || gravPullY) {
      const mag = Math.hypot(gravPullX, gravPullY);
      const cap = Math.min(1, 110 / mag); // 自機速度より弱く保ち、振り切れるようにする
      player.x = Math.max(26, Math.min(W - 26, player.x + gravPullX * cap * dt));
      player.y = Math.max(26, Math.min(H - 26, player.y + gravPullY * cap * dt));
    }
    if (splitBullets.length) enemyBullets.push(...splitBullets);
    enemyBullets = enemyBullets.filter(b => b.x > -30 && b.x < W + 30 && b.y > -30 && b.y < H + 30);

    // 敵
    for (const e of enemies) {
      e.t += dt;
      if (e.kind === 'dart') e.x -= (e.fast ? 300 : 215) * dt;
      else if (e.kind === 'saucer') { e.x -= 150 * dt; e.y = e.baseY + Math.sin(e.t * 3.2 + e.phase) * 56; }
      else if (e.kind === 'bat') {
        e.x -= 165 * dt;
        const dy = player.y - e.y;
        e.y += Math.max(-1, Math.min(1, dy / 60)) * 130 * dt;
      } else if (e.kind === 'heavy') {
        if (e.x > W - 190) e.x -= 85 * dt;
        else { e.y = e.baseY + Math.sin(e.t * 1.4) * 70; e.x -= 14 * dt; }
      } else if (e.kind === 'turret') e.x -= 60 * dt;
      else if (e.kind === 'crawler') {
        e.x -= 120 * dt;
        e.y = (e.top ? 46 : H - 46) + Math.sin(e.t * 5 + e.phase) * 10;
      } else if (e.kind === 'spreader') {
        if (e.x > W - 240) e.x -= 95 * dt;
        else { e.y = e.baseY + Math.sin(e.t * 1.1 + e.phase) * 60; e.x -= 10 * dt; }
      } else if (e.kind === 'midboss') {
        if (e.x > W - 230) e.x -= 70 * dt;
        else { e.y = H / 2 + Math.sin(e.t * 0.9 + e.phase) * 140; e.x -= 6 * dt; }
      } else if (e.kind === 'shield') {
        if (e.x > W - 260) e.x -= 80 * dt;
        else { e.y = e.baseY + Math.sin(e.t * 1.2 + e.phase) * 80; e.x -= 12 * dt; }
      } else if (e.kind === 'warper') {
        e.x -= 55 * dt;
        e.warpTimer -= dt;
        if (e.warpTimer <= 0 && e.x < W - 60 && e.x > player.x + 160) {
          burst(e.x, e.y, '#c084fc', 14);
          rings.push({ x: e.x, y: e.y, r: 8, vr: 260, life: 0.35, color: '#c084fc' });
          e.x = Math.max(player.x + 260, e.x - 150 - gameRandom() * 120);
          e.baseY = Math.max(70, Math.min(H - 70, player.y + (gameRandom() - 0.5) * 260));
          e.y = e.baseY;
          e.warpTimer = 2.2 + gameRandom() * 0.8;
          e.fireTimer = Math.min(e.fireTimer, 0.45);
          burst(e.x, e.y, '#c084fc', 14);
          sfx.warp();
        }
        e.y = e.baseY + Math.sin(e.t * 2.4 + e.phase) * 26;
      }
      if (e.flash > 0) e.flash -= dt;

      e.fireTimer -= dt;
      const canShoot = e.kind === 'heavy' || e.kind === 'turret' ||
        e.kind === 'crawler' || e.kind === 'spreader' || e.kind === 'midboss' ||
        e.kind === 'shield' || e.kind === 'warper' ||
        (e.kind === 'saucer' && state.stage >= 1);
      if (canShoot && e.fireTimer <= 0 && e.x < W && e.x > player.x + 40 && player.dead <= 0) {
        e.fireTimer = ((e.kind === 'heavy' ? 1.5 : e.kind === 'spreader' ? 2.4 :
          e.kind === 'midboss' ? 1.15 : 2.1)
          - state.stage * 0.15) / (1 + (state.loop - 1) * 0.15);
        const dx = player.x - e.x, dy = player.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        const spd = (215 + state.stage * 35) * diff().bulletSpd * (1 + (state.loop - 1) * 0.12) * (state.endless ? 1 + (state.endlessLv - 1) * 0.13 : 1);
        if (e.kind === 'midboss') {
          // 狙撃3wayと放射を交互に
          if (Math.floor(e.t / 3) % 2 === 0) {
            for (let i = -1; i <= 1; i++) {
              const a = Math.atan2(dy, dx) + i * 0.22;
              enemyBullets.push({ x: e.x - 40, y: e.y,
                vx: Math.cos(a) * spd * 1.05, vy: Math.sin(a) * spd * 1.05, r: 6 });
            }
          } else {
            for (let i = 0; i < 10; i++) {
              const a = Math.PI + (i - 4.5) * 0.26;
              enemyBullets.push({ x: e.x - 40, y: e.y,
                vx: Math.cos(a) * spd * 0.8, vy: Math.sin(a) * spd * 0.8, r: 5 });
            }
          }
        } else if (e.kind === 'spreader') {
          for (let i = 0; i < 8; i++) {
            const a = Math.PI + (i - 3.5) * 0.32 + Math.sin(e.t) * 0.15;
            enemyBullets.push({ x: e.x - 14, y: e.y,
              vx: Math.cos(a) * spd * 0.82, vy: Math.sin(a) * spd * 0.82, r: 5 });
          }
        } else {
          enemyBullets.push({ x: e.x - 14, y: e.y, vx: dx / d * spd, vy: dy / d * spd, r: 5 });
        }
        if (e.kind === 'heavy' && state.stage >= 2) {
          enemyBullets.push({ x: e.x - 14, y: e.y, vx: -spd, vy: -70, r: 5 });
          enemyBullets.push({ x: e.x - 14, y: e.y, vx: -spd, vy: 70, r: 5 });
        }
      }
    }
    enemies = enemies.filter(e => e.x > -70 && e.hp > 0);

    // ボス（撃破連鎖中も残骸を表示）
    if (state.bossDeath) {
      const bd = state.bossDeath;
      ctx.globalAlpha = Math.max(0, bd.t / 1.5);
      drawSprite(imgs[bd.img || 'boss'], bd.x, bd.y, bd.size || 270, bd.size || 270);
      ctx.globalAlpha = 1;
    }
    const boss = state.boss;
    if (boss) {
      boss.t += dt;
      if (boss.flash > 0) boss.flash -= dt;
      if (boss.phase === 'enter') {
        boss.x -= 95 * dt;
        if (boss.x <= W - 170) { boss.phase = 'fight'; boss.entered = true; }
      } else {
        const def = boss.def || BOSSES[0];
        boss.fightT = (boss.fightT || 0) + dt;
        // 登場中は中央固定なので、戦闘開始からの経過で動かして瞬間移動を防ぐ。
        // 振幅はスプライトと部位が画面内に収まる範囲に制限する。
        const yMargin = Math.max((boss.size || 250) * (boss.form2 ? 1.14 : 1) / 2, 142);
        const yAmp = Math.min(def.moveAmp * (boss.form2 ? 1.08 : 1), H / 2 - yMargin);
        boss.y = H / 2 + Math.sin(boss.fightT * def.moveSpd) * Math.max(0, yAmp);
        // ステージごとの動き: 2面=突進、3面=前後ゆらぎ、4面=緩やかな前後、他は定位置
        if (def.dash) {
          const cyc = boss.fightT % 6.5;
          if (cyc > 4.6 && cyc <= 5.1 && !boss.dashWarned) {
            boss.dashWarned = true;
            popups.push({ x: boss.x - 120, y: boss.y - 110, text: '⚠ 突進！', life: 0.9, big: true });
            sfx.warnAlarm();
          }
          if (cyc <= 4.6) boss.dashWarned = false;
          const k = cyc < 5.1 ? 0 : cyc < 5.5 ? (cyc - 5.1) / 0.4
            : cyc < 5.9 ? 1 : Math.max(0, 1 - (cyc - 5.9) / 0.6);
          boss.x = W - 170 - Math.sin(Math.min(1, k) * Math.PI / 2) * 190;
        } else if (def.pattern === 'gravity') {
          boss.x = W - 170 + Math.sin(boss.t * 0.7) * 38;
        } else if (def.pattern === 'ice') {
          boss.x = W - 175 + Math.sin(boss.t * 0.4) * 26;
        } else {
          boss.x = W - 170;
        }
        boss.fireTimer -= dt;
        if (!boss.form2 && boss.hp < boss.maxHp * 0.35) {
          boss.form2 = true;
          popups.push({ x: W / 2, y: 130, text: '⚠ ' + boss.name + ' 第二形態！', life: 2, big: true });
          explode(boss.x, boss.y, true);
          state.shake = Math.max(state.shake, 0.7);
          state.slowmo = Math.max(state.slowmo, 0.3);
          sfx.warnAlarm(); vibrate([60, 40, 120]);
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2;
            if (Math.cos(a) > 0.5) continue;
            enemyBullets.push({ x: boss.x - 30, y: boss.y, color: boss.color,
              vx: Math.cos(a) * 230 * diff().bulletSpd,
              vy: Math.sin(a) * 230 * diff().bulletSpd, r: 6 });
          }
        }
        const enraged = boss.hp < boss.maxHp * 0.4 || boss.partsBroken || boss.form2;
        for (const part of boss.parts) {
          if (part.flash > 0) part.flash -= dt;
          if (!part.alive || player.dead > 0) continue;
          part.fireTimer -= dt;
          if (part.fireTimer <= 0) {
            part.fireTimer = boss.form2 ? 1.35 : 1.7;
            const dx = player.x - (boss.x - 30), dy = player.y - bossPartY(boss, part);
            const d = Math.hypot(dx, dy) || 1;
            const spd = 260 * diff().bulletSpd;
            enemyBullets.push({ x: boss.x - 56, y: bossPartY(boss, part), color: boss.color,
              vx: dx / d * spd, vy: dy / d * spd, r: 6 });
          }
        }
        if (boss.fireTimer <= 0 && player.dead <= 0) {
          boss.fireTimer = def.fireInt * (boss.form2 ? 0.55 : enraged ? 0.72 : 1);
          const pat = Math.floor(boss.t / 3.4) % (def.pattern === 'final' ? 4 : 3);
          const bs = diff().bulletSpd;
          const aimed = (spd, dyOff, r) => {
            const dx = player.x - boss.x, dy = player.y - boss.y + (dyOff || 0);
            const d = Math.hypot(dx, dy) || 1;
            enemyBullets.push({ x: boss.x - 60, y: boss.y, color: boss.color,
              vx: dx / d * spd * bs, vy: dy / d * spd * bs, r: r || 6 });
          };
          const fan = (n, spread, spd, extra) => {
            for (let i = 0; i < n; i++) {
              const a = Math.PI + (i - (n - 1) / 2) * spread;
              enemyBullets.push(Object.assign({ x: boss.x - 60, y: boss.y, color: boss.color,
                vx: Math.cos(a) * spd * bs, vy: Math.sin(a) * spd * bs, r: 6 }, extra || {}));
            }
          };
          const ring = (n, spd) => {
            for (let i = 0; i < n; i++) {
              const a = (i / n) * Math.PI * 2 + boss.t * 0.6;
              if (Math.cos(a) > 0.55) continue;
              enemyBullets.push({ x: boss.x - 30, y: boss.y, color: boss.color,
                vx: Math.cos(a) * spd * bs, vy: Math.sin(a) * spd * bs, r: 6 });
            }
          };
          if (def.pattern === 'sniper') { // 1面: 狙撃中心
            if (pat === 0) { aimed(300, -55); aimed(300, 0); aimed(300, 55); }
            else if (pat === 1) { aimed(360, 0, 7); aimed(300, -90); aimed(300, 90); }
            else fan(5, 0.2, 225);
          } else if (def.pattern === 'carrier') { // 2面: 扇状＋子機
            if (pat === 0) fan(9, 0.21, 235);
            else if (pat === 1) { for (let i = -2; i <= 2; i++) aimed(275, i * 48); }
            else {
              fan(7, 0.26, 215);
              if (enemies.length < 7) {
                spawnEnemy('dart', boss.x - 60, boss.y - 110);
                spawnEnemy('dart', boss.x - 60, boss.y + 110);
              }
            }
          } else if (def.pattern === 'gravity') { // 3面: 螺旋＋重力弾
            if (pat === 0) {
              boss.spiral += 0.75;
              for (let i = 0; i < 2; i++) {
                const a = Math.PI + Math.sin(boss.spiral + i * Math.PI) * 0.95;
                enemyBullets.push({ x: boss.x - 60, y: boss.y, color: boss.color,
                  vx: Math.cos(a) * 255 * bs, vy: Math.sin(a) * 255 * bs, r: 6 });
              }
            } else if (pat === 1) { // 重力弾（自機を引き寄せる大きな紫の弾）
              const dx = player.x - boss.x, dy = player.y - boss.y;
              const d = Math.hypot(dx, dy) || 1;
              enemyBullets.push({ x: boss.x - 70, y: boss.y, color: '#c084fc', grav: true,
                vx: dx / d * 120 * bs, vy: dy / d * 120 * bs, r: 15 });
              aimed(270, -80); aimed(270, 80);
            } else ring(13, 195);
          } else if (def.pattern === 'ice') { // 4面: 分裂する氷弾＋子機召喚
            if (pat === 0) fan(7, 0.24, 185, { ice: true, color: '#a5f3fc' });
            else if (pat === 1) {
              fan(5, 0.3, 205, { ice: true, color: '#a5f3fc' });
              aimed(285, 0, 7);
            } else {
              if (enemies.length < 7) {
                spawnEnemy('saucer', boss.x - 60, boss.y - 120);
                spawnEnemy('saucer', boss.x - 60, boss.y + 120);
              }
              fan(5, 0.18, 230);
            }
          } else { // 5面 最終ボス: 全パターン
            if (pat === 0) { aimed(300, -55); aimed(300, 0); aimed(300, 55); }
            else if (pat === 1) fan(9, 0.22, 245);
            else if (pat === 3) { ring(17, 210); aimed(340, 0, 7); }
            else {
              boss.spiral += 0.75;
              for (let i = 0; i < 2; i++) {
                const a = Math.PI + Math.sin(boss.spiral + i * Math.PI) * 0.95;
                enemyBullets.push({ x: boss.x - 60, y: boss.y, color: boss.color,
                  vx: Math.cos(a) * 265 * bs, vy: Math.sin(a) * 265 * bs, r: 6 });
              }
            }
          }
          if (boss.form2) aimed(320, 0, 6); // 第二形態は常時追加狙撃
        }
      }
      $('#bossFill').style.width = Math.max(0, boss.hp / boss.maxHp * 100) + '%';
    }

    // 当たり判定: 自弾 vs 敵/ボス
    const hitTest = (b, t, tr) => Math.hypot(b.x - t.x, b.y - t.y) < b.r + tr;
    for (const b of bullets.concat(missiles)) {
      if (b.dead) continue;
      for (const e of enemies) {
        if (e.hp > 0 && hitTest(b, e, e.r)) {
          if (e.kind === 'shield' && !b.wave && !b.charge && b.vy === 0 && b.x < e.x + 12) {
            // 盾で正面攻撃を防ぐ（ミサイル/斜め弾/波動/チャージで崩せ）
            b.dead = true;
            e.flash = 0.05;
            burst(b.x, b.y, '#93c5fd', 6);
            sfx.shieldBlock();
            break;
          }
          if ((b.wave || b.charge) && b.hitIds.has(e.id)) continue;
          e.hp -= b.dmg || 2;
          e.flash = 0.08;
          if (b.wave || b.charge) b.hitIds.add(e.id); else b.dead = true;
          burst(b.x, b.y, '#fde68a', 4);
          if (e.hp <= 0) killEnemy(e);
          if (!b.wave && !b.charge) break;
        }
      }
      if (!b.dead && boss && boss.entered) {
        let hitPart = false;
        for (const part of boss.parts) {
          if (!part.alive) continue;
          const px = boss.x - 30, py = bossPartY(boss, part);
          if (Math.hypot(b.x - px, b.y - py) < b.r + part.r) {
            const pierce = b.wave || b.charge;
            if (!(pierce && b.hitIds.has('part' + part.dy))) {
              if (pierce) b.hitIds.add('part' + part.dy); else b.dead = true;
              damageBossPart(boss, part, b.dmg || 2, b.x, b.y);
            }
            hitPart = true;
            break;
          }
        }
        if (!hitPart && hitTest(b, boss, boss.r)) {
          if (b.wave || b.charge) {
            if (!b.hitIds.has('boss')) { b.hitIds.add('boss'); damageBoss(b.dmg || 2, b.x, b.y); }
          } else {
            b.dead = true;
            damageBoss(b.dmg || 2, b.x, b.y);
          }
        }
      }
    }
    bullets = bullets.filter(b => !b.dead);
    missiles = missiles.filter(m => !m.dead);
    enemies = enemies.filter(e => e.hp > 0);

    // ボス撃破の連鎖爆発
    if (state.bossDeath) {
      const bd = state.bossDeath;
      bd.t -= dt; bd.tick -= dt;
      if (bd.tick <= 0) {
        bd.tick = 0.13;
        explode(bd.x + (Math.random() - 0.5) * 150, bd.y + (Math.random() - 0.5) * 150, true);
        sfx.explosion();
        state.shake = Math.max(state.shake, 0.3);
      }
      if (bd.t <= 0) { state.bossDeath = null; state.stageClearTimer = 2.2; state.warp = 0.9; sfx.clearJingle(); }
    }
    // ステージクリア遷移（全クリア後は2周目へ）
    if (state.stageClearTimer > 0) {
      state.stageClearTimer -= dt;
      if (state.stageClearTimer <= 0) {
        if (state.noMiss) {
          const bonus = 5000 * (state.stage + 1);
          addScore(bonus, W / 2, H / 2 - 130);
          popups.push({ x: W / 2, y: H / 2 - 165,
            text: 'ノーミスボーナス +' + bonus.toLocaleString(), life: 2, big: true });
        }
        if (state.bombs < 5) state.bombs++;
        saveRecords();
        // ボーナスステージ条件: ノーミス＋25コンボ以上でクリア
        if (!state.practice && !state.bossRush && !state.daily && state.noMiss && state.stageMaxCombo >= 25 && !state.bonusDone) {
          state.bonusDone = true;
          state.bonusTimer = 8;
          state.bonusTick = 0;
          enemyBullets = [];
          popups.push({ x: W / 2, y: H / 2 - 120,
            text: '🎁 ボーナスステージ！', life: 2.4, big: true });
          sfx.oneUp();
        } else {
          proceedNextStage();
        }
      }
    }

    // 開閉ゲート
    for (const g of gates) {
      ctx.fillStyle = 'rgba(100,116,139,.92)';
      ctx.fillRect(g.x - 13, 0, 26, Math.max(0, g.gapY - 84));
      ctx.fillRect(g.x - 13, g.gapY + 84, 26, H - (g.gapY + 84));
      ctx.fillStyle = '#facc15';
      ctx.fillRect(g.x - 13, g.gapY - 88, 26, 6);
      ctx.fillRect(g.x - 13, g.gapY + 82, 26, 6);
      ctx.fillStyle = 'rgba(250,204,21,.14)';
      ctx.fillRect(g.x - 13, g.gapY - 84, 26, 168);
    }
    // カプセル
    for (const c of capsules) { c.x -= 110 * dt; c.y += (c.vy || 0) * dt; c.t += dt; }
    capsules = capsules.filter(c => {
      if (c.x < -30 || c.y > H + 30) return false;
      if (player.dead <= 0 && Math.hypot(c.x - player.x, c.y - player.y) < c.r + 22) {
        if (c.oneUp) {
          state.lives++;
          popups.push({ x: c.x, y: c.y - 26, text: '1UP!', life: 1.6, big: true });
          sfx.oneUp(); vibrate(60);
          updateHud();
          return false;
        }
        if (c.force) {
          grantPod(c.x, c.y);
          updateHud();
          return false;
        }
        if (state.powerGauge >= POWER_SLOTS.length && state.bombs < 5) {
          state.bombs++;
          popups.push({ x: c.x, y: c.y - 24, text: '💣+1', life: 1 });
        } else {
          state.powerGauge = Math.min(POWER_SLOTS.length, state.powerGauge + 1);
        }
        state.capsulesGot++;
        addScore(50, c.x, c.y - 16);
        sfx.capsule();
        renderPowerMeter();
        if (settings.autoPower && state.powerGauge >= POWER_SLOTS.length) activatePower();
        updateHud();
        return false;
      }
      return true;
    });

    // フォースポッド更新
    if (pod.owned) {
      if (pod.flash > 0) pod.flash -= dt;
      if (player.dead > 0) {
        pod.mode = 'attached';
        pod.x = player.x + 52; pod.y = player.y;
      } else if (pod.mode === 'attached') {
        pod.x += (player.x + 52 - pod.x) * Math.min(1, dt * 14);
        pod.y += (player.y - pod.y) * Math.min(1, dt * 14);
      } else if (pod.mode === 'launched') {
        pod.x += pod.vx * dt;
        pod.vx = Math.max(0, pod.vx - 900 * dt);
        if (pod.x > W - 80 || pod.vx <= 0) pod.mode = 'returning';
      } else { // returning
        const tx = player.x + 52, ty = player.y;
        const dx = tx - pod.x, dy = ty - pod.y;
        const d = Math.hypot(dx, dy) || 1;
        pod.x += dx / d * 950 * dt; pod.y += dy / d * 950 * dt;
        if (d < 26) pod.mode = 'attached';
      }
      // 敵弾を吸収して防ぐ
      enemyBullets = enemyBullets.filter(b => {
        if (Math.hypot(b.x - pod.x, b.y - pod.y) < b.r + pod.r) {
          pod.hp--;
          pod.flash = 0.1;
          sfx.forceHit();
          burst(b.x, b.y, '#67e8f9', 4);
          if (pod.hp <= 0) {
            explode(pod.x, pod.y, false);
            popups.push({ x: pod.x, y: pod.y - 30, text: 'イージスポッド破壊…', life: 1.4 });
            resetPod();
          }
          return false;
        }
        return true;
      });
      // 体当たりダメージ
      if (pod.owned) {
        for (const e of enemies) {
          e.podCd = Math.max(0, (e.podCd || 0) - dt);
          if (e.hp > 0 && e.podCd <= 0 &&
              Math.hypot(e.x - pod.x, e.y - pod.y) < e.r + pod.r) {
            e.podCd = 0.35;
            e.hp -= pod.mode === 'attached' ? 2 : 4;
            e.flash = 0.08;
            burst(e.x, e.y, '#67e8f9', 6);
            if (e.hp <= 0) killEnemy(e);
          }
        }
        enemies = enemies.filter(e => e.hp > 0);
        if (boss && boss.entered && pod.mode !== 'attached') {
          boss.podCd = Math.max(0, (boss.podCd || 0) - dt);
          if (boss.podCd <= 0 &&
              Math.hypot(boss.x - pod.x, boss.y - pod.y) < boss.r + pod.r) {
            boss.podCd = 0.4;
            damageBoss(6, pod.x, pod.y);
          }
        }
      }
    }

    // 被弾判定
    if (player.dead <= 0 && player.invuln <= 0) {
      for (const b of enemyBullets) {
        if (Math.hypot(b.x - player.x, b.y - player.y) < b.r + player.r) {
          b.dead = true;
          playerHit();
          break;
        }
      }
      enemyBullets = enemyBullets.filter(b => !b.dead);
      if (player.dead <= 0) {
        for (const e of enemies) {
          if (Math.hypot(e.x - player.x, e.y - player.y) < e.r + player.r) {
            e.hp = 0;
            explode(e.x, e.y, false);
            playerHit();
            break;
          }
        }
        enemies = enemies.filter(e => e.hp > 0);
        if (boss && boss.entered &&
            Math.hypot(boss.x - player.x, boss.y - player.y) < boss.r + player.r) {
          playerHit();
        }
      }
    }

    for (const p of particles) {
      if (p.grav) p.vy += p.grav * dt;
      if (p.vr) p.rot += p.vr * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; }
    }
    particles = particles.filter(p => p.life > 0);
    if (popups.length > 24) popups.splice(0, popups.length - 24);
    for (const pp of popups) { pp.y -= 42 * dt; pp.life -= dt; }
    popups = popups.filter(pp => pp.life > 0);
    for (const rg of rings) { rg.r += rg.vr * dt; rg.life -= dt; }
    rings = rings.filter(rg => rg.life > 0);
    if (state.flash > 0) state.flash = Math.max(0, Math.min(0.5, state.flash) - dt * 1.7);
  }

  // ---- 描画 ----
  function drawSprite(img, x, y, w, h) {
    if (img && img.complete && img.naturalWidth) {
      ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
      return true;
    }
    return false;
  }
  function draw() {
    const cfg = STAGES[state.stage];
    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
    }
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, cfg.sky[0]);
    grad.addColorStop(1, cfg.sky[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(-20, -20, W + 40, H + 40);
    // 星雲
    ctx.fillStyle = cfg.nebula;
    for (let i = 0; i < 4; i++) {
      const nx = ((i * 340 - state.scroll * 0.25) % (W + 420) + W + 420) % (W + 420) - 210;
      ctx.beginPath();
      ctx.ellipse(nx, 110 + i * 115, 190, 62, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of stars) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.35 + s.s / 3) + ')';
      ctx.fillRect(s.x, s.y, s.s, s.s);
    }
    // 多層パララックス（遠景シルエット＋中景）
    const layer = (speed, baseY, amp, color, seed) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-20, H + 20);
      for (let x = -20; x <= W + 20; x += 40) {
        const wx = x + state.scroll * speed;
        const y = baseY + Math.sin(wx * 0.008 + seed) * amp +
          Math.sin(wx * 0.021 + seed * 2) * amp * 0.45;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W + 20, H + 20);
      ctx.closePath(); ctx.fill();
    };
    if (cfg.theme === 'space') { // 宇宙: 遠くの惑星＋小惑星帯
      const px = ((W + 260 - state.scroll * 0.08) % (W + 520) + W + 520) % (W + 520) - 260;
      const pg = ctx.createRadialGradient(px - 30, 96, 10, px, 130, 110);
      pg.addColorStop(0, 'rgba(147,197,253,.75)');
      pg.addColorStop(1, 'rgba(30,58,138,.15)');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(px, 130, 96, 0, Math.PI * 2); ctx.fill();
      layer(0.35, H - 58, 26, 'rgba(30,41,82,.55)', 3);
      layer(0.7, H - 26, 18, 'rgba(15,23,52,.75)', 7);
    } else if (cfg.theme === 'sky') { // 惑星上空: 雲海と山並み
      layer(0.3, H - 120, 34, 'rgba(88,28,135,.45)', 5);
      layer(0.65, H - 64, 26, 'rgba(59,17,85,.65)', 11);
      ctx.fillStyle = 'rgba(233,213,255,.16)';
      for (let i = 0; i < 7; i++) {
        const cx = ((i * 230 - state.scroll * 0.9) % (W + 320) + W + 320) % (W + 320) - 160;
        ctx.beginPath();
        ctx.ellipse(cx, 70 + (i % 3) * 44, 92, 17, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (cfg.theme === 'ice') { // 氷結宙域: 氷山とオーロラ
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = 'rgba(' + (45 + i * 30) + ',212,191,' + (0.10 - i * 0.025) + ')';
        ctx.beginPath();
        for (let x = -20; x <= W + 20; x += 40) {
          const y = 60 + i * 42 + Math.sin((x + state.scroll * (0.4 + i * 0.15)) * 0.01 + i) * 26;
          if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.lineTo(W + 20, 0); ctx.lineTo(-20, 0); ctx.closePath(); ctx.fill();
      }
      layer(0.35, H - 84, 44, 'rgba(14,80,100,.5)', 17);
      layer(0.7, H - 34, 30, 'rgba(8,47,73,.78)', 23);
      ctx.fillStyle = 'rgba(207,250,254,.5)';
      for (let i = 0; i < 26; i++) {
        const sx = ((i * 173 - state.scroll * 1.3) % (W + 60) + W + 60) % (W + 60) - 30;
        ctx.fillRect(sx, (i * 67) % H, 2.4, 2.4);
      }
    } else if (cfg.theme === 'core') { // 最終要塞・中枢: 巨大コアと配管
      const cx = ((W + 320 - state.scroll * 0.12) % (W + 640) + W + 640) % (W + 640) - 320;
      const cg = ctx.createRadialGradient(cx, H / 2, 12, cx, H / 2, 190);
      cg.addColorStop(0, 'rgba(134,239,172,.55)');
      cg.addColorStop(0.45, 'rgba(22,163,74,.28)');
      cg.addColorStop(1, 'rgba(5,46,22,0)');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(cx, H / 2, 190, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(74,222,128,.35)'; ctx.lineWidth = 5;
      for (const rr of [70, 112, 154]) {
        ctx.beginPath(); ctx.arc(cx, H / 2, rr, state.scroll * 0.002, state.scroll * 0.002 + 4.4); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(6,40,20,.7)';
      for (let i = 0; i < 6; i++) {
        const px2 = ((i * 260 - state.scroll * 0.55) % (W + 300) + W + 300) % (W + 300) - 150;
        ctx.fillRect(px2, 0, 46, H);
        ctx.fillStyle = 'rgba(74,222,128,.5)';
        ctx.fillRect(px2 + 20, 0, 5, H);
        ctx.fillStyle = 'rgba(6,40,20,.7)';
      }
      layer(0.8, H - 28, 12, 'rgba(4,26,12,.85)', 29);
    } else { // 要塞内部: 柱と配管のシルエット
      ctx.fillStyle = 'rgba(69,10,10,.65)';
      for (let i = 0; i < 6; i++) {
        const cx = ((i * 260 - state.scroll * 0.55) % (W + 300) + W + 300) % (W + 300) - 150;
        ctx.fillRect(cx, 0, 54, H);
        ctx.fillRect(cx - 12, 60, 78, 16);
        ctx.fillRect(cx - 12, H - 76, 78, 16);
      }
      layer(0.8, H - 30, 12, 'rgba(40,8,8,.8)', 13);
    }
    // 地形
    for (const r of rocks) {
      ctx.fillStyle = cfg.rock;
      ctx.beginPath();
      ctx.moveTo(r.x, 0);
      ctx.lineTo(r.x + r.w, 0);
      ctx.lineTo(r.x + r.w, r.topH - 14);
      ctx.lineTo(r.x + r.w * 0.6, r.topH + Math.sin(r.seed) * 8);
      ctx.lineTo(r.x + r.w * 0.3, r.topH - 10);
      ctx.lineTo(r.x, r.topH);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r.x, H);
      ctx.lineTo(r.x + r.w, H);
      ctx.lineTo(r.x + r.w, r.botY + 14);
      ctx.lineTo(r.x + r.w * 0.6, r.botY - Math.sin(r.seed * 2) * 8);
      ctx.lineTo(r.x + r.w * 0.3, r.botY + 10);
      ctx.lineTo(r.x, r.botY);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = cfg.rockEdge; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r.x, r.topH); ctx.lineTo(r.x + r.w, r.topH - 14);
      ctx.moveTo(r.x, r.botY); ctx.lineTo(r.x + r.w, r.botY + 14);
      ctx.stroke();
    }
    // カプセル
    for (const c of capsules) {
      const pulse = 1 + Math.sin(c.t * 8) * 0.15;
      ctx.save();
      ctx.translate(c.x, c.y); ctx.scale(pulse, pulse);
      ctx.fillStyle = c.oneUp ? '#22c55e' : c.force ? '#0891b2' : '#f97316';
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = c.oneUp ? '#bbf7d0' : c.force ? '#a5f3fc' : 'transparent';
      ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#fff7ed';
      ctx.font = 'bold ' + (c.oneUp ? 10 : 13) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(c.oneUp ? '1UP' : c.force ? 'F' : 'P', 0, 1);
      ctx.restore();
    }
    // 敵
    for (const e of enemies) {
      const baseSize = e.kind === 'midboss' ? 156 : e.kind === 'heavy' || e.kind === 'shield' ? 84 :
        e.kind === 'spreader' ? 66 : e.kind === 'turret' ? 52 : 48;
      // 推進炎（敵は左向きに進むので炎は右側へ揺れる）
      if (e.kind !== 'turret') {
        const fl = 12 + Math.sin(performance.now() / 55 + e.phase * 7) * 5 + Math.random() * 4;
        ctx.fillStyle = 'rgba(251,146,60,.55)';
        ctx.beginPath();
        ctx.moveTo(e.x + baseSize * 0.34, e.y - 5);
        ctx.lineTo(e.x + baseSize * 0.34 + fl, e.y);
        ctx.lineTo(e.x + baseSize * 0.34, e.y + 5);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(254,215,170,.9)';
        ctx.beginPath();
        ctx.moveTo(e.x + baseSize * 0.34, e.y - 2.4);
        ctx.lineTo(e.x + baseSize * 0.34 + fl * 0.55, e.y);
        ctx.lineTo(e.x + baseSize * 0.34, e.y + 2.4);
        ctx.closePath(); ctx.fill();
      }
      const size = baseSize * (1 + Math.max(0, e.flash) * 1.6);
      if (!drawSprite(imgs[e.img], e.x, e.y, size, size)) {
        ctx.fillStyle = '#ff5d73';
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
      }
      if (e.flash > 0) {
        ctx.globalAlpha = Math.min(0.85, e.flash * 9);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 4, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (e.oneUpCarrier || e.capsuleCarrier) {
        ctx.strokeStyle = 'rgba(250,204,21,.95)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 8 + Math.sin(e.t * 8) * 2.5, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(250,204,21,.35)';
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 4, 0, Math.PI * 2); ctx.fill();
      }
      if (e.kind === 'shield') {
        // 正面シールド（左側の弧）
        const pulse = 0.75 + Math.sin(e.t * 6) * 0.25;
        ctx.strokeStyle = 'rgba(96,165,250,' + pulse + ')'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 12, Math.PI * 0.62, Math.PI * 1.38); ctx.stroke();
        ctx.strokeStyle = 'rgba(191,219,254,.85)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 17, Math.PI * 0.7, Math.PI * 1.3); ctx.stroke();
      }
      if (e.kind === 'warper') {
        ctx.strokeStyle = 'rgba(192,132,252,' + (0.5 + Math.sin(e.t * 9) * 0.4) + ')';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r + 9, e.t * 4, e.t * 4 + 4.2); ctx.stroke();
      }
      if (e.kind === 'crawler' || e.kind === 'spreader') {
        ctx.strokeStyle = e.kind === 'crawler' ? 'rgba(94,234,212,.85)' : 'rgba(255,209,102,.9)';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 7 + Math.sin(e.t * 6) * 2, 0, Math.PI * 2); ctx.stroke();
      }
      if (e.maxHp > 2) {
        ctx.fillStyle = 'rgba(0,0,0,.6)';
        ctx.fillRect(e.x - 26, e.y - size / 2 - 10, 52, 6);
        ctx.fillStyle = '#ff5d73';
        ctx.fillRect(e.x - 26, e.y - size / 2 - 10, 52 * Math.max(0, e.hp / e.maxHp), 6);
      }
    }
    // ボス
    const boss = state.boss;
    if (boss) {
      const bsize = (boss.size || 250) * (boss.form2 ? 1.14 + Math.sin(boss.t * 7) * 0.03 : 1);
      if (!drawSprite(imgs[boss.img || 'boss'], boss.x, boss.y, bsize, bsize)) {
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath(); ctx.arc(boss.x, boss.y, boss.r, 0, Math.PI * 2); ctx.fill();
      }
      if (boss.flash > 0) {
        ctx.globalAlpha = Math.min(0.7, boss.flash * 8);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(boss.x, boss.y, boss.r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      for (const part of boss.parts) {
        const px = boss.x - 30, py = bossPartY(boss, part);
        if (!part.alive) {
          ctx.fillStyle = 'rgba(30,30,40,.8)';
          ctx.beginPath(); ctx.arc(px, py, part.r * 0.8, 0, Math.PI * 2); ctx.fill();
          if (Math.random() < 0.25) particles.push({ x: px, y: py,
            vx: -40, vy: -50, life: 0.5, color: 'rgba(148,163,184,.7)', s: 5, drag: 0.5 });
          continue;
        }
        if (!drawSprite(imgs.enemyHeavy, px, py, 76, 76)) {
          ctx.fillStyle = '#991b1b';
          ctx.beginPath(); ctx.arc(px, py, part.r, 0, Math.PI * 2); ctx.fill();
        }
        if (part.flash > 0) {
          ctx.globalAlpha = Math.min(0.85, part.flash * 9);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(px, py, part.r + 3, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = 'rgba(0,0,0,.6)';
        ctx.fillRect(px - 26, py - 46, 52, 6);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(px - 26, py - 46, 52 * Math.max(0, part.hp / part.maxHp), 6);
      }
      ctx.strokeStyle = boss.color || 'rgba(255,120,140,.7)';
      ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) {
        const a0 = boss.t * (boss.form2 ? 3.4 : 1.8) + i * Math.PI * 2 / 3;
        ctx.beginPath(); ctx.arc(boss.x - 18, boss.y, boss.r * 0.52, a0, a0 + 1.5); ctx.stroke();
      }
      const corePulse = (boss.form2 ? 22 : 14) + Math.sin(boss.t * (boss.form2 ? 11 : 6)) * 4;
      ctx.fillStyle = boss.color || 'rgba(255,60,80,.85)';
      ctx.beginPath(); ctx.arc(boss.x - 18, boss.y, corePulse, 0, Math.PI * 2); ctx.fill();
    }
    // 自弾・ミサイル
    for (const b of bullets) {
      if (b.charge) {
        const pulse = 1 + Math.sin(performance.now() / 45) * 0.15;
        ctx.fillStyle = 'rgba(250,204,21,.35)';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.62 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.3, 0, Math.PI * 2); ctx.fill();
      } else if (b.wave) {
        const rr = b.r * (1 + Math.sin(performance.now() / 60 + b.y) * 0.18);
        ctx.strokeStyle = 'rgba(192,132,252,.9)'; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(b.x, b.y, rr, -1.1, 1.1); ctx.stroke();
        ctx.strokeStyle = 'rgba(233,213,255,.95)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(b.x, b.y, rr * 0.62, -1.1, 1.1); ctx.stroke();
      } else if (b.laser) {
        const th = 3 + (b.laserLv || 1) * 2.5;
        ctx.fillStyle = 'rgba(103,232,249,.45)';
        ctx.fillRect(b.x - 30, b.y - th, 46, th * 2);
        ctx.fillStyle = '#67e8f9';
        ctx.fillRect(b.x - 30, b.y - th / 2, 46, th);
        ctx.fillStyle = '#ecfeff';
        ctx.fillRect(b.x - 30, b.y - 1, 46, 2);
      } else {
        ctx.fillStyle = '#fde68a';
        ctx.beginPath(); ctx.ellipse(b.x, b.y, 9, 3.4, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (const m of missiles) {
      ctx.fillStyle = '#e2e8f0';
      ctx.save(); ctx.translate(m.x, m.y);
      ctx.rotate(Math.atan2(m.vy, m.vx));
      ctx.fillRect(-8, -3, 16, 6);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-13, -2, 5, 4);
      ctx.restore();
    }
    for (const b of enemyBullets) {
      if (b.grav) { // 重力弾の引力圏
        ctx.strokeStyle = 'rgba(192,132,252,.5)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(b.x, b.y, 34 + Math.sin(performance.now() / 90) * 6, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = b.color || '#ff5d73';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe4e6';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.45, 0, Math.PI * 2); ctx.fill();
    }
    // フォースポッド
    if (pod.owned && player.dead <= 0) {
      const bob = Math.sin(performance.now() / 180) * 3;
      if (!drawSprite(imgs.forcePod, pod.x, pod.y + bob, 52, 52)) {
        ctx.fillStyle = '#0891b2';
        ctx.beginPath(); ctx.arc(pod.x, pod.y + bob, pod.r, 0, Math.PI * 2); ctx.fill();
      }
      if (pod.flash > 0) {
        ctx.globalAlpha = Math.min(0.8, pod.flash * 8);
        ctx.fillStyle = '#a5f3fc';
        ctx.beginPath(); ctx.arc(pod.x, pod.y + bob, pod.r + 3, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(pod.x - 20, pod.y + bob - 34, 40, 5);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(pod.x - 20, pod.y + bob - 34, 40 * Math.max(0, pod.hp / pod.maxHp), 5);
    }
    // オプション
    if (player.dead <= 0) {
      for (let i = 0; i < player.options; i++) {
        const o = optionPos(i);
        o.y += Math.sin(performance.now() / 160 + i * 2.1) * 3;
        if (!drawSprite(imgs.option, o.x, o.y, 34, 34)) {
          ctx.fillStyle = '#f97316';
          ctx.beginPath(); ctx.arc(o.x, o.y, 11, 0, Math.PI * 2); ctx.fill();
        }
      }
      // 自機（無敵中は点滅）
      const blink = player.invuln > 0 && Math.floor(performance.now() / 90) % 2 === 0;
      if (!blink) {
        // エンジン炎
        const flame = 18 + Math.random() * 16 + player.speedLv * 3;
        for (const [len, wid, col] of [
          [flame, 7, 'rgba(56,189,248,.45)'],
          [flame * 0.72, 4.5, 'rgba(103,232,249,.9)'],
          [flame * 0.42, 2.4, 'rgba(236,254,255,.95)'],
        ]) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(player.x - 24, player.y - wid);
          ctx.lineTo(player.x - 24 - len, player.y);
          ctx.lineTo(player.x - 24, player.y + wid);
          ctx.closePath(); ctx.fill();
        }
        ctx.save();
        ctx.translate(player.x, player.y); ctx.rotate(player.tilt || 0);
        const drewShip = drawSprite(imgs[ship().img], 0, 0, ship().size, ship().size);
        ctx.restore();
        if (!drewShip) {
          ctx.fillStyle = '#4da3ff';
          ctx.beginPath();
          ctx.moveTo(player.x + 26, player.y);
          ctx.lineTo(player.x - 20, player.y - 14);
          ctx.lineTo(player.x - 20, player.y + 14);
          ctx.closePath(); ctx.fill();
        }
        if (state.charge > 0) {
          ctx.strokeStyle = state.charge >= 0.99 ? '#facc15' : 'rgba(103,232,249,.9)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(player.x, player.y, 34, -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * state.charge);
          ctx.stroke();
        }
        // 当たり判定コア
        ctx.strokeStyle = 'rgba(103,232,249,.65)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(player.x, player.y, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#67e8f9';
        ctx.beginPath(); ctx.arc(player.x, player.y, 1.9, 0, Math.PI * 2); ctx.fill();
        if (player.barrier > 0) {
          const rot = performance.now() / 420;
          ctx.fillStyle = 'rgba(94,234,212,.10)';
          ctx.beginPath(); ctx.arc(player.x, player.y, 36, 0, Math.PI * 2); ctx.fill();
          ctx.lineWidth = 3.5;
          for (let i = 0; i < 6; i++) {
            ctx.strokeStyle = i < player.barrier * 2
              ? 'rgba(94,234,212,' + (0.65 + Math.sin(performance.now() / 140) * 0.3) + ')'
              : 'rgba(94,234,212,.18)';
            ctx.beginPath();
            ctx.arc(player.x, player.y, 36, rot + i * Math.PI / 3 + 0.08,
              rot + (i + 1) * Math.PI / 3 - 0.08);
            ctx.stroke();
          }
        }
      }
    }
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life * 1.6);
      ctx.fillStyle = p.color;
      if (p.debris) {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0);
        ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        ctx.restore();
      } else {
        ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
      }
    }
    ctx.globalAlpha = 1;
    for (const rg of rings) {
      ctx.globalAlpha = Math.max(0, rg.life * 1.8);
      ctx.strokeStyle = rg.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const pp of popups) {
      ctx.globalAlpha = Math.min(1, pp.life * 1.6);
      ctx.fillStyle = pp.color || (pp.big ? '#ffd166' : '#fff7ed');
      ctx.font = 'bold ' + (pp.big ? 34 : 16) + 'px sans-serif';
      ctx.fillText(pp.text, pp.x, pp.y);
    }
    ctx.globalAlpha = 1;
    // ステージ表示・警告・クリア（文字アニメーション）
    ctx.textAlign = 'center';
    if (state.time < 2.4 && !boss) {
      const tt = state.time;
      const inK = Math.min(1, tt / 0.45), outK = Math.min(1, Math.max(0, (2.4 - tt) / 0.5));
      const ease = 1 - Math.pow(1 - inK, 3);
      ctx.save();
      ctx.globalAlpha = Math.min(inK, outK);
      ctx.translate(W / 2 + (1 - ease) * -160, H / 2 - 60);
      ctx.scale(0.7 + ease * 0.3, 0.7 + ease * 0.3);
      ctx.fillStyle = 'rgba(2,6,24,.55)';
      ctx.fillRect(-330, -42, 660, 84);
      ctx.fillStyle = '#ffd166'; ctx.fillRect(-330, -42, 660, 3); ctx.fillRect(-330, 39, 660, 3);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 40px sans-serif';
      ctx.shadowColor = 'rgba(77,163,255,.9)'; ctx.shadowBlur = 16;
      ctx.fillText((state.loop > 1 ? state.loop + '周目 ' : '') + cfg.name, 0, 14);
      ctx.restore();
    }
    if (state.bossWarned && !boss && state.stageClearTimer <= 0) {
      const pulse = 1 + Math.sin(performance.now() / 110) * 0.07;
      ctx.fillStyle = 'rgba(127,29,29,.55)';
      ctx.fillRect(0, H / 2 - 96, W, 34); ctx.fillRect(0, H / 2 + 8, W, 34);
      ctx.save();
      ctx.translate(W / 2, H / 2 - 26); ctx.scale(pulse, pulse);
      ctx.fillStyle = Math.floor(performance.now() / 220) % 2 ? '#ff5d73' : '#ffd166';
      ctx.font = 'bold 46px sans-serif';
      ctx.shadowColor = 'rgba(255,60,80,.9)'; ctx.shadowBlur = 18;
      ctx.fillText('⚠ WARNING ⚠', 0, 0);
      ctx.restore();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px sans-serif';
      ctx.shadowColor = 'rgba(255,60,80,.9)'; ctx.shadowBlur = 12;
      ctx.fillText(BOSSES[state.stage].name + ' 接近！', W / 2, H / 2 + 34);
      ctx.shadowBlur = 0;
    }
    if (state.stageClearTimer > 0) {
      const rise = (2.2 - state.stageClearTimer) * 26;
      ctx.save();
      ctx.translate(W / 2, H / 2 - 40 - rise);
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 48px sans-serif';
      ctx.shadowColor = 'rgba(255,209,102,.85)'; ctx.shadowBlur = 20;
      ctx.fillText('STAGE CLEAR!', 0, 0);
      ctx.restore();
    }
    // 前景レイヤー（手前を速く流れて速度感を出す）
    ctx.fillStyle = 'rgba(226,232,255,.10)';
    for (let i = 0; i < 6; i++) {
      const fx = ((i * 317 - state.scroll * 2.7) % (W + 420) + W + 420) % (W + 420) - 210;
      const fy = i % 2 === 0 ? 34 + (i * 29) % 70 : H - 40 - (i * 23) % 70;
      ctx.beginPath();
      ctx.ellipse(fx, fy, 130, 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(2,6,24,.28)';
    for (let i = 0; i < 5; i++) {
      const fx = ((i * 421 - state.scroll * 3.4) % (W + 360) + W + 360) % (W + 360) - 180;
      const top = i % 2 === 0;
      ctx.beginPath();
      if (top) { ctx.moveTo(fx, 0); ctx.lineTo(fx + 90, 0); ctx.lineTo(fx + 40, 56); }
      else { ctx.moveTo(fx, H); ctx.lineTo(fx + 90, H); ctx.lineTo(fx + 40, H - 56); }
      ctx.closePath(); ctx.fill();
    }
    if (state.bonusTimer > 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('🎁 ボーナスステージ ' + Math.ceil(state.bonusTimer), W / 2, 64);
    }
    // ワープ演出（ステージ遷移）
    if (state.warp > 0) {
      const k = Math.min(1, state.warp / 0.9);
      ctx.strokeStyle = 'rgba(165,243,252,' + (0.55 * k) + ')';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 42; i++) {
        const a = (i / 42) * Math.PI * 2;
        const r0 = 60 + (1 - k) * 420, r1 = r0 + 90 * k + 30;
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.56);
        ctx.lineTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1 * 0.56);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,' + (0.28 * k) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    const progress = Math.min(1, state.time / Math.max(1, cfg.length));
    const darken = (boss ? 0.30 : progress > 0.55 ? (progress - 0.55) * 0.5 : 0);
    if (darken > 0) {
      ctx.fillStyle = 'rgba(2,4,16,' + darken.toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    if (state.bombFx > 0) {
      ctx.fillStyle = 'rgba(255,209,102,' + (state.bombFx * 0.35) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    if (state.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.5, state.flash) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  let lastTs = 0;
  function frame(ts) {
    if (!state.playing) return;
    const rawDt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
    let dt = rawDt;
    lastTs = ts;
    // 描画品質の自動調整（FPSが落ちたら粒子を減らす）
    if (settings.quality === 'auto' && rawDt > 0) {
      const fps = 1 / rawDt;
      if (fps < 45) autoParticleMax = Math.max(120, autoParticleMax - 30);
      else if (fps > 57) autoParticleMax = Math.min(420, autoParticleMax + 10);
    }
    if (state.hitstop > 0) { state.hitstop -= rawDt; dt *= 0.06; }
    if (state.slowmo > 0) { state.slowmo -= rawDt; dt *= 0.32; }
    if (!state.paused && !state.guide && !state.briefing && !state.ending) update(dt);
    draw();
    if (state.playing) requestAnimationFrame(frame);
  }

  function syncSettingsUi() {
    soundOn = settings.sound;
    $('#soundBtn').textContent = soundOn ? '🔊 SOUND ON' : '🔇 SOUND OFF';
    $('#soundPauseBtn').textContent = soundOn ? '🔊 SOUND ON' : '🔇 SOUND OFF';
    $('#vibrateBtn').textContent = settings.vibrate ? '📳 振動 ON' : '📴 振動 OFF';
    for (const id of ['#sensStart', '#sensPause']) $(id).value = settings.sensitivity;
    for (const id of ['#sensStartVal', '#sensPauseVal']) {
      $(id).textContent = settings.sensitivity.toFixed(1);
    }
    document.querySelectorAll('.diffBtn').forEach(btn => {
      btn.classList.toggle('sel', btn.dataset.diff === settings.difficulty);
    });
    document.querySelectorAll('.shipBtn').forEach(btn => {
      btn.classList.toggle('sel', btn.dataset.ship === settings.ship);
    });
    for (const id of ['#autoPowerBtn', '#autoPowerPauseBtn']) {
      const el = $(id);
      if (el) el.textContent = settings.autoPower ? '⚡ 自動確定 ON' : '⚡ 自動確定 OFF';
    }
    const qLabel = { auto: '自動', high: '高', low: '低' }[settings.quality];
    for (const id of ['#qualityBtn', '#qualityPauseBtn']) {
      const el = $(id);
      if (el) el.textContent = '🎨 描画品質 ' + qLabel;
    }
    const bs = $('#btnSizePause');
    if (bs) bs.value = settings.btnSize;
    const bv = $('#btnSizeVal');
    if (bv) bv.textContent = settings.btnSize.toFixed(2).replace(/0$/, '');
    applyBtnPos();
  }
  // ---- セーブデータのエクスポート/インポート ----
  const SAVE_KEYS = ['azure_viper_settings', 'azure_viper_best', 'azure_viper_best_record',
    'azure_viper_records', 'azure_viper_achievements', 'azure_viper_history',
    'azure_viper_meta', 'azure_viper_daily', 'azure_viper_bossrush_best',
    'azure_viper_guide_seen'];
  function exportSave() {
    const data = {};
    for (const k of SAVE_KEYS) {
      try { const v = localStorage.getItem(k); if (v !== null) data[k] = v; } catch (e) {}
    }
    return 'AV1.' + btoa(unescape(encodeURIComponent(JSON.stringify(data))));
  }
  function validSaveValue(key, v) {
    if (typeof v !== 'string') return false;
    if (key === 'azure_viper_guide_seen') return true;
    if (key === 'azure_viper_best' || key === 'azure_viper_bossrush_best') {
      const n = Number(v);
      return v.trim() !== '' && Number.isFinite(n) && n >= 0;
    }
    let o;
    try { o = JSON.parse(v); } catch (e) { return false; }
    const num = x => x === undefined || Number.isFinite(x);
    if (key === 'azure_viper_history') {
      return Array.isArray(o) && o.every(r => r && typeof r === 'object' &&
        Number.isFinite(r.score));
    }
    if (key === 'azure_viper_achievements') {
      return Array.isArray(o) && o.every(x => typeof x === 'string');
    }
    if (!o || typeof o !== 'object' || Array.isArray(o)) return false;
    if (key === 'azure_viper_best_record') return num(o.score) && num(o.stage) && num(o.loop);
    if (key === 'azure_viper_records') {
      return num(o.furthestStage) && num(o.maxCombo) && num(o.totalKills) && num(o.endlessBest);
    }
    if (key === 'azure_viper_meta') {
      return num(o.points) && (!o.up || (typeof o.up === 'object' &&
        Object.values(o.up).every(x => Number.isFinite(x))));
    }
    if (key === 'azure_viper_daily') {
      return typeof o.date === 'string' && Number.isFinite(o.score) && num(o.stage);
    }
    return true; // settings は読み込み側で項目ごとに検証する
  }
  function importSave(code) {
    if (!code || !code.startsWith('AV1.')) return false;
    try {
      const data = JSON.parse(decodeURIComponent(escape(atob(code.slice(4).trim()))));
      if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
      const keys = SAVE_KEYS.filter(k => k in data);
      // 中身が壊れたコードでは既存セーブを一切上書きしない
      if (!keys.length || !keys.every(k => validSaveValue(k, data[k]))) return false;
      for (const k of keys) localStorage.setItem(k, data[k]);
      return true;
    } catch (e) { return false; }
  }
  document.querySelectorAll('.diffBtn').forEach(btn => {
    btn.addEventListener('click', () => {
      settings.difficulty = btn.dataset.diff;
      saveSettings(); syncSettingsUi();
    });
  });
  document.querySelectorAll('.shipBtn').forEach(btn => {
    btn.addEventListener('click', () => {
      settings.ship = btn.dataset.ship;
      saveSettings(); syncSettingsUi();
    });
  });
  const toggleAutoPower = () => {
    settings.autoPower = !settings.autoPower;
    saveSettings(); syncSettingsUi();
  };
  for (const id of ['#autoPowerBtn', '#autoPowerPauseBtn']) {
    const el = $(id);
    if (el) el.addEventListener('click', toggleAutoPower);
  }
  for (const id of ['#sensStart', '#sensPause']) {
    $(id).addEventListener('input', e => {
      settings.sensitivity = Number(e.target.value);
      saveSettings(); syncSettingsUi();
    });
  }
  const toggleSound = () => {
    settings.sound = !settings.sound;
    saveSettings(); syncSettingsUi();
  };
  $('#soundBtn').addEventListener('click', toggleSound);
  $('#soundPauseBtn').addEventListener('click', toggleSound);
  $('#vibrateBtn').addEventListener('click', () => {
    settings.vibrate = !settings.vibrate;
    saveSettings(); syncSettingsUi();
    if (settings.vibrate) vibrate(30);
  });
  function closeGuide() {
    if (!state.guide) return;
    state.guide = false;
    try { localStorage.setItem('azure_viper_guide_seen', '1'); } catch (e) {}
    const guideEl = $('#guideOverlay');
    if (guideEl) guideEl.classList.add('hidden');
    if (state.briefing) { // ガイドの後にブリーフィングを表示
      const bo = $('#briefOverlay');
      if (bo) bo.classList.remove('hidden');
    }
    blurActive();
    lastTs = performance.now();
  }
  const guideClose = $('#guideCloseBtn');
  if (guideClose) guideClose.addEventListener('click', closeGuide);
  const endlessBtn = $('#endlessBtn');
  if (endlessBtn) endlessBtn.addEventListener('click', () => startGame({ endless: true }));
  const dailyBtn = $('#dailyBtn');
  if (dailyBtn) dailyBtn.addEventListener('click', () => startGame({ daily: true }));
  const rushBtn = $('#bossRushBtn');
  if (rushBtn) rushBtn.addEventListener('click', () => startGame({ bossRush: true }));
  const briefBtn = $('#briefBtn');
  if (briefBtn) briefBtn.addEventListener('click', closeBriefing);
  function proceedEnding() {
    if (!state.ending) return;
    state.ending = false;
    const eo = $('#endingOverlay');
    if (eo) eo.classList.add('hidden');
    blurActive();
    lastTs = performance.now();
    startNextLoop();
  }
  const endingBtn = $('#endingBtn');
  if (endingBtn) endingBtn.addEventListener('click', proceedEnding);
  const cycleQuality = () => {
    settings.quality = settings.quality === 'auto' ? 'high' : settings.quality === 'high' ? 'low' : 'auto';
    saveSettings(); syncSettingsUi();
  };
  for (const id of ['#qualityBtn', '#qualityPauseBtn']) {
    const el = $(id);
    if (el) el.addEventListener('click', cycleQuality);
  }
  const btnSizeEl = $('#btnSizePause');
  if (btnSizeEl) btnSizeEl.addEventListener('input', e => {
    settings.btnSize = Number(e.target.value);
    saveSettings(); syncSettingsUi();
  });
  const exportBtn = $('#exportBtn');
  if (exportBtn) exportBtn.addEventListener('click', () => {
    const ta = $('#saveCode');
    if (ta) { ta.value = exportSave(); if (ta.select) ta.select(); }
    const msg = $('#saveMsg');
    if (msg) msg.textContent = 'コードをコピーして、移行先でインポートしてください';
  });
  const importBtn = $('#importBtn');
  if (importBtn) importBtn.addEventListener('click', () => {
    const ta = $('#saveCode');
    const msg = $('#saveMsg');
    if (ta && importSave(ta.value.trim())) {
      if (msg) msg.textContent = '✅ インポート完了。画面を再読み込みします';
      setTimeout(() => { if (window.location) window.location.reload(); }, 600);
    } else if (msg) {
      msg.textContent = '⚠ コードが正しくありません';
    }
  });
  $('#startBtn').addEventListener('click', startGame);
  $('#retryBtn').addEventListener('click', startGame);
  $('#continueBtn').addEventListener('click', continueGame);
  $('#overBackBtn').addEventListener('click', backToStart);
  refreshBest();
  syncSettingsUi();
  renderPowerMeter();
  applyBtnPos();
  renderKeyConfig();

  // テスト用フック
  window.__azureViper = { state, player, settings, startGame, spawnBoss, spawnWave,
    spawnEnemy, activatePower, update, dropCapsule, setPaused, backToStart,
    continueGame, endGame, useBomb, startStage, STAGES, SHIPS, BOSSES, loadRecords,
    pod, togglePod, grantPod, proceedNextStage, unlockAchievement, loadAchievements,
    loadHistory, applyBtnPos, setBtnEditMode, damageBossPart, ACHIEVEMENTS,
    get enemies() { return enemies; }, get bullets() { return bullets; },
    get capsules() { return capsules; }, get enemyBullets() { return enemyBullets; },
    get gates() { return gates; }, chargeStart, chargeRelease,
    loadMeta, saveMeta, META_DEFS, refreshHangar, exportSave, importSave,
    closeBriefing, startNextLoop, dailyRecord, bossRushBest, particleMax,
    renderKeyConfig, gameRandom, seedRng, closeGuide, proceedEnding,
    overlayBlocking, scheduleBoss,
    get keyCapture() { return keyCapture; },
    set keyCapture(v) { keyCapture = v; } };
})();
