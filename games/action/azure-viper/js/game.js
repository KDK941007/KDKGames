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
    { id: 'option', label: 'OPTION' },
    { id: 'barrier', label: 'BARRIER' },
  ];
  const STAGES = [
    { name: 'STAGE 1 宇宙空間', theme: 'space', sky: ['#050816', '#0b1e4b'], nebula: 'rgba(59,90,246,.20)',
      rock: '#334155', rockEdge: '#64748b', length: 55, bossHp: 220 },
    { name: 'STAGE 2 惑星上空', theme: 'sky', sky: ['#160a2e', '#3b1155'], nebula: 'rgba(192,38,211,.16)',
      rock: '#4a2c3d', rockEdge: '#9d5c7a', length: 60, bossHp: 340 },
    { name: 'STAGE 3 要塞内部', theme: 'fortress', sky: ['#1a0505', '#450a0a'], nebula: 'rgba(220,38,38,.15)',
      rock: '#3f2a1d', rockEdge: '#b45309', length: 65, bossHp: 480 },
    { name: 'STAGE 4 氷結宙域', theme: 'ice', sky: ['#02141f', '#0a3a4a'], nebula: 'rgba(45,212,191,.16)',
      rock: '#164e63', rockEdge: '#67e8f9', length: 65, bossHp: 620 },
    { name: 'STAGE 5 最終要塞・中枢', theme: 'core', sky: ['#031207', '#123524'], nebula: 'rgba(74,222,128,.14)',
      rock: '#1c2b1e', rockEdge: '#4ade80', length: 70, bossHp: 900, final: true },
  ];
  const SHIPS = {
    viper:   { name: 'アズールバイパー', img: 'player',  speed: 300, r: 13, dmg: 1, fireInt: 0.13, bombs: 2, size: 64,
               desc: 'バランス型' },
    crimson: { name: 'クリムゾンファング', img: 'player2', speed: 232, r: 9,  dmg: 2, fireInt: 0.17, bombs: 3, size: 74,
               desc: '重装型：低速・高火力・判定小' },
  };
  function ship() { return SHIPS[settings.ship] || SHIPS.viper; }

  const DIFFS = {
    easy:   { label: 'やさしい', lives: 5, enemyHp: 0.8, bulletSpd: 0.8, scoreMul: 0.8 },
    normal: { label: 'ふつう', lives: 3, enemyHp: 1, bulletSpd: 1, scoreMul: 1 },
    hard:   { label: 'きびしい', lives: 2, enemyHp: 1.35, bulletSpd: 1.25, scoreMul: 1.5 },
  };
  const settings = { sound: true, vibrate: true, sensitivity: 1.35, difficulty: 'normal', ship: 'viper', autoPower: false };
  try {
    const saved = JSON.parse(localStorage.getItem('azure_viper_settings') || '{}');
    if (saved && typeof saved === 'object') {
      if (typeof saved.sound === 'boolean') settings.sound = saved.sound;
      if (typeof saved.vibrate === 'boolean') settings.vibrate = saved.vibrate;
      if (Number.isFinite(saved.sensitivity)) settings.sensitivity = Math.max(0.8, Math.min(2.2, saved.sensitivity));
      if (DIFFS[saved.difficulty]) settings.difficulty = saved.difficulty;
      if (SHIPS[saved.ship]) settings.ship = saved.ship;
      if (typeof saved.autoPower === 'boolean') settings.autoPower = saved.autoPower;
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
    bomb: () => { tone(90, 0.7, 'sawtooth', 0.14, 28); tone(440, 0.5, 'triangle', 0.08, 110); },
  };
  const BGM_NOTES = {
    stage: [220, 0, 262, 0, 330, 0, 262, 0, 294, 0, 349, 0, 330, 262, 220, 0],
    stage4: [247, 0, 294, 370, 0, 294, 247, 0, 220, 0, 262, 330, 294, 247, 220, 0],
    stage5: [175, 0, 175, 208, 0, 233, 208, 0, 165, 0, 165, 196, 220, 196, 175, 0],
    boss: [196, 196, 0, 233, 196, 0, 175, 0, 196, 196, 0, 262, 247, 233, 220, 0],
    final: [147, 147, 175, 147, 0, 196, 185, 175, 147, 147, 220, 208, 196, 185, 175, 0],
  };
  function startBgm(mode) {
    bgmMode = mode;
    if (bgmTimer) return;
    bgmTimer = setInterval(() => {
      if (!soundOn || !state.playing || state.paused) return;
      const notes = BGM_NOTES[bgmMode] || BGM_NOTES.stage;
      const f = notes[bgmStep % notes.length];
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
  };
  const player = {
    x: 120, y: H / 2, r: 13, speedLv: 0, missile: false, missileLv: 0,
    double: false, laser: false, laserLv: 0, options: 0, barrier: 0,
    invuln: 0, dead: 0, fireTimer: 0, engineTimer: 0,
    trail: [],
  };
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
    try { return Number(localStorage.getItem('azure_viper_best') || 0); }
    catch (e) { return 0; }
  }
  function saveBest() {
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
  function refreshBest() {
    const rec = bestRecord();
    $('#bestStart').textContent = rec.score.toLocaleString();
    $('#bestDetail').textContent = rec.score > 0 && rec.stage
      ? rec.loop + '周目 STAGE ' + rec.stage + ' 到達' +
        (rec.difficulty ? '（' + rec.difficulty + '）' : '') +
        (rec.date ? ' ' + rec.date : '')
      : '';
    const r = loadRecords();
    const el = $('#recordLine');
    if (el) el.textContent = r.totalKills > 0
      ? '記録：最高到達 STAGE ' + r.furthestStage + ' ／ 最大コンボ ' + r.maxCombo +
        ' ／ 総撃破数 ' + r.totalKills.toLocaleString()
      : '';
  }
  function loadRecords() {
    try {
      const r = JSON.parse(localStorage.getItem('azure_viper_records') || '{}');
      return { furthestStage: r.furthestStage || 0, maxCombo: r.maxCombo || 0,
               totalKills: r.totalKills || 0 };
    } catch (e) { return { furthestStage: 0, maxCombo: 0, totalKills: 0 }; }
  }
  function saveRecords() {
    const r = loadRecords();
    r.furthestStage = Math.max(r.furthestStage, state.furthestStage);
    r.maxCombo = Math.max(r.maxCombo, state.maxCombo);
    r.totalKills += state.kills; state.kills = 0;
    try { localStorage.setItem('azure_viper_records', JSON.stringify(r)); } catch (e) {}
    return r;
  }
  function comboMul() { return 1 + Math.min(state.combo, 60) * 0.02; }
  function addScore(base, x, y) {
    const pts = Math.round(base * diff().scoreMul * state.loop * comboMul());
    state.score += pts;
    if (x !== undefined) popups.push({ x, y, text: '+' + pts.toLocaleString(), life: 0.9 });
    return pts;
  }

  function resetPower() {
    player.speedLv = 0; player.missile = false; player.missileLv = 0;
    player.double = false; player.laser = false; player.laserLv = 0;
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
        (s.id === 'double' && player.double && !player.laser) ||
        (s.id === 'laser' && player.laserLv >= 3) ||
        (s.id === 'option' && player.options >= 2) ||
        (s.id === 'barrier' && player.barrier >= 3);
      return '<div class="slot' + (state.powerGauge === i + 1 ? ' sel' : '') +
        (maxed ? ' max' : '') + '">' + s.label + '</div>';
    }).join('');
  }
  function activatePower() {
    if (!state.playing || state.paused || player.dead > 0) return;
    const idx = state.powerGauge - 1;
    if (idx < 0) return;
    const id = POWER_SLOTS[idx].id;
    let ok = true;
    if (id === 'speed') { if (player.speedLv < 4) player.speedLv++; else ok = false; }
    else if (id === 'missile') { if (player.missileLv < 2) { player.missileLv++; player.missile = true; } else ok = false; }
    else if (id === 'double') { if (!player.double) { player.double = true; player.laser = false; player.laserLv = 0; } else ok = false; }
    else if (id === 'laser') { if (player.laserLv < 3) { player.laserLv++; player.laser = true; player.double = false; } else ok = false; }
    else if (id === 'option') { if (player.options < 2) player.options++; else ok = false; }
    else if (id === 'barrier') { player.barrier = 3; }
    if (!ok) return;
    state.powerGauge = 0;
    sfx.power();
    burst(player.x, player.y, '#ffd166', 14);
    renderPowerMeter();
  }

  function burst(x, y, color, n, big) {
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

  function startStage(n) {
    state.stage = n; state.time = 0; state.scroll = 0;
    state.boss = null; state.bossWarned = false; state.stageClearTimer = 0;
    bullets = []; enemyBullets = []; enemies = []; capsules = [];
    missiles = []; rocks = []; popups = []; rings = []; state.bossDeath = null;
    spawnTimer = 1.2; formationCount = 0;
    state.noMiss = true; state.midbossSpawned = false; state.combo = 0; state.comboTimer = 0;
    state.furthestStage = Math.max(state.furthestStage, n + 1);
    player.x = 120; player.y = H / 2; player.dead = 0; player.invuln = 2;
    player.trail = [];
    $('#hudStage').textContent = (state.loop > 1 ? state.loop + '周目 ' : '') + 'STAGE ' + (n + 1);
    $('#bossBar').classList.add('hidden');
    startBgm(state.stage >= 4 ? 'stage5' : state.stage === 3 ? 'stage4' : 'stage');
    updateHud();
  }
  function startGame() {
    state.score = 0; state.lives = diff().lives; state.playing = true; state.paused = false;
    state.loop = 1; state.continues = 3; state.furthestStage = 1;
    state.bombs = ship().bombs; state.combo = 0; state.comboTimer = 0;
    state.maxCombo = 0; state.kills = 0; player.r = ship().r;
    $('#pauseOverlay').classList.add('hidden');
    $('#pauseBtn').textContent = '⏸';
    resetPower();
    $('#startScreen').classList.add('hidden');
    $('#overScreen').classList.add('hidden');
    $('#gameScreen').classList.remove('hidden');
    document.body.classList.add('playing');
    audio();
    startStage(0);
    lastTs = performance.now();
    requestAnimationFrame(frame);
  }
  function backToStart() {
    state.playing = false; state.paused = false;
    stopBgm();
    saveBest();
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
    state.lives = diff().lives; state.playing = true; state.paused = false;
    state.bombs = Math.max(state.bombs, ship().bombs); player.r = ship().r;
    resetPower();
    $('#overScreen').classList.add('hidden');
    $('#gameScreen').classList.remove('hidden');
    document.body.classList.add('playing');
    audio();
    startStage(state.stage);
    lastTs = performance.now();
    requestAnimationFrame(frame);
  }
  function endGame(cleared) {
    state.playing = false;
    stopBgm();
    saveBest();
    document.body.classList.remove('playing');
    $('#gameScreen').classList.add('hidden');
    $('#overScreen').classList.remove('hidden');
    $('#overHero').textContent = cleared ? '🏆' : '💥';
    $('#overTitle').textContent = cleared ? '全ステージクリア！' : 'ゲームオーバー';
    $('#overText').textContent = cleared
      ? '最終要塞の中枢を破壊し、蒼天に平和が戻った。'
      : 'STAGE ' + (state.stage + 1) + ' で撃墜された…。';
    $('#overScore').textContent = state.score.toLocaleString();
    $('#overBest').textContent = bestScore().toLocaleString();
    const contBtn = $('#continueBtn');
    contBtn.classList.toggle('hidden', cleared || state.continues <= 0);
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
    state.kills++;
    addScore(e.score, e.x, e.y - 18);
    if (state.combo > 0 && state.combo % 20 === 0) {
      popups.push({ x: W / 2, y: 120, text: state.combo + ' COMBO!', life: 1.2, big: true });
    }
    sfx.explosion();
    explode(e.x, e.y, e.kind === 'heavy' || e.kind === 'spreader' || e.kind === 'midboss');
    debris(e.x, e.y, e.kind === 'midboss' ? 16 : 6);
    if (e.kind === 'midboss') {
      dropCapsule(e.x, e.y);
      if (state.bombs < 5) { state.bombs++; popups.push({ x: e.x, y: e.y - 44, text: '💣+1', life: 1.1 }); }
    } else if (e.formation) {
      const mates = enemies.filter(o => o.formation && o.hp > 0 && o !== e);
      if (mates.length === 0) dropCapsule(e.x, e.y);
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
      state.bossDeath = { x: boss.x, y: boss.y, t: 1.5, tick: 0 };
      state.boss = null;
      enemyBullets = [];
      $('#bossBar').classList.add('hidden');
      updateHud();
    }
  }
  // ボム：画面全体攻撃＋敵弾消去
  function useBomb() {
    if (!state.playing || state.paused || player.dead > 0 || state.bombs <= 0) return false;
    state.bombs--;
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
    }[kind];
    const e = Object.assign({ kind, x, y, t: 0, fireTimer: 1 + Math.random() * 1.5,
      baseY: y, phase: Math.random() * Math.PI * 2 }, base, extra || {});
    if (kind === 'midboss') e.hp += state.stage * 45;
    e.hp = Math.max(1, Math.round(e.hp * diff().enemyHp * (1 + (state.loop - 1) * 0.35)));
    e.flash = 0;
    e.maxHp = e.hp;
    enemies.push(e);
  }
  function spawnWave() {
    const st = state.stage;
    const roll = Math.random();
    if (roll < 0.30) { // 編隊（赤い敵が列で来る。倒すとカプセル）
      const y = 90 + Math.random() * (H - 180);
      const n = 5;
      for (let i = 0; i < n; i++) spawnEnemy('dart', W + 40 + i * 46, y, { formation: true });
      formationCount++;
    } else if (roll < 0.55) { // サイン波
      const y = 110 + Math.random() * (H - 220);
      for (let i = 0; i < 4; i++) spawnEnemy('saucer', W + 40 + i * 52, y);
    } else if (roll < 0.75) { // 突撃
      const y = 70 + Math.random() * (H - 140);
      spawnEnemy('bat', W + 40, y);
      if (st >= 1) spawnEnemy('bat', W + 110, H - y);
    } else if (roll < 0.86) { // 重装
      spawnEnemy('heavy', W + 60, 110 + Math.random() * (H - 220));
    } else if (roll < 0.93 && st >= 1) { // 壁這い（上下の壁沿いを進む）
      const top = Math.random() < 0.5;
      spawnEnemy('crawler', W + 40, top ? 46 : H - 46, { top });
      spawnEnemy('crawler', W + 110, top ? 46 : H - 46, { top });
    } else if (roll < 0.97 && st >= 1) { // ばらまき（停滞して放射弾）
      spawnEnemy('spreader', W + 60, 120 + Math.random() * (H - 240));
    } else { // 砲台（上下の岩壁上）
      const top = Math.random() < 0.5;
      spawnEnemy('turret', W + 40, top ? 52 : H - 52, { top });
    }
  }
  function spawnBoss() {
    const cfg = STAGES[state.stage];
    const bossHp = Math.round(cfg.bossHp * diff().enemyHp * (1 + (state.loop - 1) * 0.5));
    state.boss = { x: W + 160, y: H / 2, hp: bossHp, maxHp: bossHp,
      r: cfg.final ? 92 : 78, t: 0, phase: 'enter', fireTimer: 1, spiral: 0,
      entered: false, final: !!cfg.final, flash: 0 };
    $('#bossBar').classList.remove('hidden');
    startBgm(cfg.final ? 'final' : 'boss');
  }
  function dropCapsule(x, y) {
    capsules.push({ x, y, r: 13, t: 0 });
  }

  // ---- 入力 ----
  const keys = {};
  document.addEventListener('keydown', e => {
    keys[e.key.toLowerCase()] = true;
    if (e.key === ' ') { e.preventDefault(); activatePower(); }
    if (e.key.toLowerCase() === 'x' || e.key.toLowerCase() === 'b') useBomb();
    if ((e.key === 'Escape' || e.key.toLowerCase() === 'p') && state.playing) setPaused(!state.paused);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(e.key.toLowerCase())) e.preventDefault();
  });
  document.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
  let drag = null;
  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / rect.width * W,
             y: (e.clientY - rect.top) / rect.height * H };
  }
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const p = canvasPos(e);
    drag = { lx: p.x, ly: p.y };
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const p = canvasPos(e);
    player.x += (p.x - drag.lx) * settings.sensitivity;
    player.y += (p.y - drag.ly) * settings.sensitivity;
    drag = { lx: p.x, ly: p.y };
  });
  const endDrag = () => { drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  $('#powerBtn').addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); activatePower();
  });
  const bombBtn = $('#bombBtn');
  if (bombBtn) bombBtn.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); useBomb();
  });
  function setPaused(v) {
    if (!state.playing) return;
    state.paused = v;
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
    state.lives--;
    state.combo = 0; state.comboTimer = 0; state.noMiss = false;
    state.shake = 0.6;
    sfx.bigExplosion();
    vibrate([80, 40, 120]);
    explode(player.x, player.y, true);
    updateHud();
  }
  function fireFrom(x, y) {
    const sd = ship().dmg;
    if (player.laser) {
      bullets.push({ x: x + 26, y, vx: 900, vy: 0, r: 4 + player.laserLv * 2, dmg: player.laserLv + sd, laser: true, laserLv: player.laserLv });
    } else {
      bullets.push({ x: x + 26, y, vx: 760, vy: 0, r: 4, dmg: sd });
      if (player.double) bullets.push({ x: x + 16, y: y - 6, vx: 620, vy: -300, r: 4, dmg: sd });
    }
  }
  function optionPos(i) {
    const back = 14 + i * 12;
    const p = player.trail[Math.min(back, player.trail.length - 1)] || player;
    return { x: p.x - 6, y: p.y + (i === 0 ? 26 : -26) * 0.4 };
  }

  function update(dt) {
    const cfg = STAGES[state.stage];
    state.time += dt;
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
      player.trail.unshift({ x: player.x, y: player.y });
      if (player.trail.length > 40) player.trail.pop();
      if (player.invuln > 0) player.invuln -= dt;

      // 自動連射
      player.fireTimer -= dt;
      if (player.fireTimer <= 0) {
        player.fireTimer = player.laser ? ship().fireInt + 0.03 : ship().fireInt;
        fireFrom(player.x, player.y);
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

    // 敵出現
    if (!state.boss && state.stageClearTimer <= 0) {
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
          spawnTimer = Math.max(1.1, 2.4 - state.stage * 0.4 - state.time * 0.012);
        }
      } else if (!state.bossWarned) {
        state.bossWarned = true;
        sfx.bossWarn();
        setTimeout(spawnBoss, 1600);
      }
    }

    // 弾
    for (const b of bullets) {
      b.x += b.vx * dt; b.y += b.vy * dt;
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
    for (const b of enemyBullets) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (Math.random() < 0.35) particles.push({ x: b.x, y: b.y, vx: 0, vy: 0,
        life: 0.2, color: 'rgba(255,93,115,.55)', s: 4, drag: 0 });
    }
    enemyBullets = enemyBullets.filter(b => b.x > -30 && b.x < W + 30 && b.y > -30 && b.y < H + 30);

    // 敵
    for (const e of enemies) {
      e.t += dt;
      if (e.kind === 'dart') e.x -= 215 * dt;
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
      }
      if (e.flash > 0) e.flash -= dt;

      e.fireTimer -= dt;
      const canShoot = e.kind === 'heavy' || e.kind === 'turret' ||
        e.kind === 'crawler' || e.kind === 'spreader' || e.kind === 'midboss' ||
        (e.kind === 'saucer' && state.stage >= 1);
      if (canShoot && e.fireTimer <= 0 && e.x < W && e.x > player.x + 40 && player.dead <= 0) {
        e.fireTimer = ((e.kind === 'heavy' ? 1.5 : e.kind === 'spreader' ? 2.4 :
          e.kind === 'midboss' ? 1.15 : 2.1)
          - state.stage * 0.15) / (1 + (state.loop - 1) * 0.15);
        const dx = player.x - e.x, dy = player.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        const spd = (215 + state.stage * 35) * diff().bulletSpd * (1 + (state.loop - 1) * 0.12);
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
      drawSprite(imgs[STAGES[state.stage].final ? 'bossFinal' : 'boss'], bd.x, bd.y, 270, 270);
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
        boss.y = H / 2 + Math.sin(boss.t * 0.8) * 130;
        boss.fireTimer -= dt;
        const enraged = boss.hp < boss.maxHp * 0.4;
        if (boss.fireTimer <= 0 && player.dead <= 0) {
          boss.fireTimer = enraged ? 0.55 : 0.9;
          const pat = Math.floor(boss.t / 4) % (boss.final ? 4 : 3);
          if (pat === 0) { // 狙撃3連
            for (let i = -1; i <= 1; i++) {
              const dx = player.x - boss.x, dy = player.y - boss.y + i * 60;
              const d = Math.hypot(dx, dy) || 1;
              enemyBullets.push({ x: boss.x - 60, y: boss.y, vx: dx / d * 290 * diff().bulletSpd, vy: dy / d * 290 * diff().bulletSpd, r: 6 });
            }
          } else if (pat === 1) { // 扇状
            for (let i = 0; i < 7; i++) {
              const a = Math.PI + (i - 3) * 0.24;
              enemyBullets.push({ x: boss.x - 60, y: boss.y, vx: Math.cos(a) * 240 * diff().bulletSpd, vy: Math.sin(a) * 240 * diff().bulletSpd, r: 6 });
            }
          } else if (pat === 3) { // 最終ボス: 全方位リング＋狙撃
            for (let i = 0; i < 16; i++) {
              const a = (i / 16) * Math.PI * 2 + boss.t * 0.6;
              if (Math.cos(a) > 0.55) continue; // 右側は空ける
              enemyBullets.push({ x: boss.x - 30, y: boss.y,
                vx: Math.cos(a) * 205 * diff().bulletSpd,
                vy: Math.sin(a) * 205 * diff().bulletSpd, r: 6 });
            }
            const dx = player.x - boss.x, dy = player.y - boss.y;
            const d = Math.hypot(dx, dy) || 1;
            enemyBullets.push({ x: boss.x - 60, y: boss.y, vx: dx / d * 330 * diff().bulletSpd, vy: dy / d * 330 * diff().bulletSpd, r: 7 });
          } else { // 螺旋
            boss.spiral += 0.7;
            for (let i = 0; i < 2; i++) {
              const a = Math.PI + Math.sin(boss.spiral + i * Math.PI) * 0.9;
              enemyBullets.push({ x: boss.x - 60, y: boss.y, vx: Math.cos(a) * 260 * diff().bulletSpd, vy: Math.sin(a) * 260 * diff().bulletSpd, r: 6 });
            }
          }
          if (Math.random() < 0.3) spawnEnemy('dart', boss.x - 40, boss.y - 90);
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
          e.hp -= b.dmg || 2;
          e.flash = 0.08;
          b.dead = true;
          burst(b.x, b.y, '#fde68a', 4);
          if (e.hp <= 0) killEnemy(e);
          break;
        }
      }
      if (!b.dead && boss && boss.entered && hitTest(b, boss, boss.r)) {
        b.dead = true;
        damageBoss(b.dmg || 2, b.x, b.y);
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
      if (bd.t <= 0) { state.bossDeath = null; state.stageClearTimer = 2.2; }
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
        if (state.stage >= STAGES.length - 1) {
          state.loop++;
          state.lives++;
          popups.push({ x: W / 2, y: H / 2 - 90,
            text: state.loop + '周目突入！ スコア' + state.loop + '倍', life: 2.2, big: true });
          updateHud();
          startStage(0);
        } else {
          startStage(state.stage + 1);
        }
      }
    }

    // カプセル
    for (const c of capsules) { c.x -= 110 * dt; c.t += dt; }
    capsules = capsules.filter(c => {
      if (c.x < -30) return false;
      if (player.dead <= 0 && Math.hypot(c.x - player.x, c.y - player.y) < c.r + 22) {
        if (state.powerGauge >= POWER_SLOTS.length && state.bombs < 5) {
          state.bombs++;
          popups.push({ x: c.x, y: c.y - 24, text: '💣+1', life: 1 });
        } else {
          state.powerGauge = Math.min(POWER_SLOTS.length, state.powerGauge + 1);
        }
        addScore(50, c.x, c.y - 16);
        sfx.capsule();
        renderPowerMeter();
        if (settings.autoPower && state.powerGauge >= POWER_SLOTS.length) activatePower();
        updateHud();
        return false;
      }
      return true;
    });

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
    for (const pp of popups) { pp.y -= 42 * dt; pp.life -= dt; }
    popups = popups.filter(pp => pp.life > 0);
    for (const rg of rings) { rg.r += rg.vr * dt; rg.life -= dt; }
    rings = rings.filter(rg => rg.life > 0);
    if (state.flash > 0) state.flash -= dt;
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
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff7ed';
      ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('P', 0, 1);
      ctx.restore();
    }
    // 敵
    for (const e of enemies) {
      const size = e.kind === 'midboss' ? 156 : e.kind === 'heavy' ? 84 :
        e.kind === 'spreader' ? 66 : e.kind === 'turret' ? 52 : 48;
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
      const bsize = boss.final ? 300 : 250;
      if (!drawSprite(imgs[boss.final ? 'bossFinal' : 'boss'], boss.x, boss.y, bsize, bsize)) {
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath(); ctx.arc(boss.x, boss.y, boss.r, 0, Math.PI * 2); ctx.fill();
      }
      if (boss.flash > 0) {
        ctx.globalAlpha = Math.min(0.7, boss.flash * 8);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(boss.x, boss.y, boss.r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      const corePulse = 14 + Math.sin(boss.t * 6) * 4;
      ctx.fillStyle = boss.final ? 'rgba(74,222,128,.9)' : 'rgba(255,60,80,.85)';
      ctx.beginPath(); ctx.arc(boss.x - 18, boss.y, corePulse, 0, Math.PI * 2); ctx.fill();
    }
    // 自弾・ミサイル
    for (const b of bullets) {
      if (b.laser) {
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
      ctx.fillStyle = '#ff5d73';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe4e6';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.45, 0, Math.PI * 2); ctx.fill();
    }
    // オプション
    if (player.dead <= 0) {
      for (let i = 0; i < player.options; i++) {
        const o = optionPos(i);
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
        if (!drawSprite(imgs[ship().img], player.x, player.y, ship().size, ship().size)) {
          ctx.fillStyle = '#4da3ff';
          ctx.beginPath();
          ctx.moveTo(player.x + 26, player.y);
          ctx.lineTo(player.x - 20, player.y - 14);
          ctx.lineTo(player.x - 20, player.y + 14);
          ctx.closePath(); ctx.fill();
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
      ctx.fillStyle = pp.big ? '#ffd166' : '#fff7ed';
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
    if (state.bombFx > 0) {
      ctx.fillStyle = 'rgba(255,209,102,' + (state.bombFx * 0.35) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    if (state.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + state.flash + ')';
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  let lastTs = 0;
  function frame(ts) {
    if (!state.playing) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
    lastTs = ts;
    if (!state.paused) update(dt);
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
  $('#startBtn').addEventListener('click', startGame);
  $('#retryBtn').addEventListener('click', startGame);
  $('#continueBtn').addEventListener('click', continueGame);
  $('#overBackBtn').addEventListener('click', backToStart);
  refreshBest();
  syncSettingsUi();
  renderPowerMeter();

  // テスト用フック
  window.__azureViper = { state, player, settings, startGame, spawnBoss, spawnWave,
    spawnEnemy, activatePower, update, dropCapsule, setPaused, backToStart,
    continueGame, endGame, useBomb, startStage, STAGES, SHIPS, loadRecords,
    get enemies() { return enemies; }, get bullets() { return bullets; } };
})();
