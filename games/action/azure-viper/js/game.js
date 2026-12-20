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
    { name: 'STAGE 1 宇宙空間', sky: ['#050816', '#0b1e4b'], nebula: 'rgba(59,90,246,.20)',
      rock: '#334155', rockEdge: '#64748b', length: 55, bossHp: 220 },
    { name: 'STAGE 2 惑星上空', sky: ['#160a2e', '#3b1155'], nebula: 'rgba(192,38,211,.16)',
      rock: '#4a2c3d', rockEdge: '#9d5c7a', length: 60, bossHp: 340 },
    { name: 'STAGE 3 要塞内部', sky: ['#1a0505', '#450a0a'], nebula: 'rgba(220,38,38,.15)',
      rock: '#3f2a1d', rockEdge: '#b45309', length: 65, bossHp: 480 },
  ];

  let soundOn = true;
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
  };
  const BGM_NOTES = {
    stage: [220, 0, 262, 0, 330, 0, 262, 0, 294, 0, 349, 0, 330, 262, 220, 0],
    boss: [196, 196, 0, 233, 196, 0, 175, 0, 196, 196, 0, 262, 247, 233, 220, 0],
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
    stageClearTimer: 0, shake: 0, flash: 0,
  };
  const player = {
    x: 120, y: H / 2, r: 13, speedLv: 0, missile: false, double: false,
    laser: false, options: 0, barrier: 0, invuln: 0, dead: 0, fireTimer: 0,
    trail: [],
  };
  let bullets = [], enemyBullets = [], enemies = [], capsules = [],
      particles = [], missiles = [], stars = [], rocks = [];
  let spawnTimer = 0, formationCount = 0;

  for (let i = 0; i < 130; i++) {
    stars.push({ x: Math.random() * W, y: Math.random() * H,
      s: Math.random() * 2 + 0.5, v: 30 + Math.random() * 140 });
  }

  function bestScore() {
    try { return Number(localStorage.getItem('azure_viper_best') || 0); }
    catch (e) { return 0; }
  }
  function saveBest() {
    try {
      if (state.score > bestScore()) localStorage.setItem('azure_viper_best', String(state.score));
    } catch (e) { /* ignore */ }
  }

  function resetPower() {
    player.speedLv = 0; player.missile = false; player.double = false;
    player.laser = false; player.options = 0; player.barrier = 0;
    state.powerGauge = 0;
    renderPowerMeter();
  }
  function renderPowerMeter() {
    const el = $('#powerMeter');
    el.innerHTML = POWER_SLOTS.map((s, i) => {
      const maxed =
        (s.id === 'speed' && player.speedLv >= 4) ||
        (s.id === 'missile' && player.missile) ||
        (s.id === 'double' && player.double && !player.laser) ||
        (s.id === 'laser' && player.laser) ||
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
    else if (id === 'missile') { if (!player.missile) player.missile = true; else ok = false; }
    else if (id === 'double') { if (!player.double) { player.double = true; player.laser = false; } else ok = false; }
    else if (id === 'laser') { if (!player.laser) { player.laser = true; player.double = false; } else ok = false; }
    else if (id === 'option') { if (player.options < 2) player.options++; else ok = false; }
    else if (id === 'barrier') { player.barrier = 3; }
    if (!ok) return;
    state.powerGauge = 0;
    sfx.power();
    burst(player.x, player.y, '#ffd166', 14);
    renderPowerMeter();
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 180;
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.5 + Math.random() * 0.4, color, s: 2 + Math.random() * 3 });
    }
  }

  function startStage(n) {
    state.stage = n; state.time = 0; state.scroll = 0;
    state.boss = null; state.bossWarned = false; state.stageClearTimer = 0;
    bullets = []; enemyBullets = []; enemies = []; capsules = [];
    missiles = []; rocks = []; spawnTimer = 1.2; formationCount = 0;
    player.x = 120; player.y = H / 2; player.dead = 0; player.invuln = 2;
    player.trail = [];
    $('#hudStage').textContent = 'STAGE ' + (n + 1);
    $('#bossBar').classList.add('hidden');
    startBgm('stage');
    updateHud();
  }
  function startGame() {
    state.score = 0; state.lives = 3; state.playing = true; state.paused = false;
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
      ? '要塞の守護者を撃破し、蒼天に平和が戻った。'
      : 'STAGE ' + (state.stage + 1) + ' で撃墜された…。';
    $('#overScore').textContent = state.score.toLocaleString();
    $('#overBest').textContent = bestScore().toLocaleString();
  }
  function updateHud() {
    $('#hudScore').textContent = 'SCORE ' + state.score.toLocaleString();
    $('#hudLives').textContent = '🛩×' + Math.max(0, state.lives);
  }

  // ---- 敵生成 ----
  function spawnEnemy(kind, x, y, extra) {
    const base = {
      dart:   { hp: 1, r: 16, score: 100, img: 'enemyDart' },
      saucer: { hp: 2, r: 18, score: 150, img: 'enemySaucer' },
      bat:    { hp: 2, r: 17, score: 200, img: 'enemyBat' },
      heavy:  { hp: 10, r: 30, score: 500, img: 'enemyHeavy' },
      turret: { hp: 6, r: 18, score: 300, img: 'enemyHeavy' },
    }[kind];
    enemies.push(Object.assign({ kind, x, y, t: 0, fireTimer: 1 + Math.random() * 1.5,
      baseY: y, phase: Math.random() * Math.PI * 2 }, base, extra || {}));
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
    } else if (roll < 0.9) { // 重装
      spawnEnemy('heavy', W + 60, 110 + Math.random() * (H - 220));
    } else { // 砲台（上下の岩壁上）
      const top = Math.random() < 0.5;
      spawnEnemy('turret', W + 40, top ? 52 : H - 52, { top });
    }
  }
  function spawnBoss() {
    const cfg = STAGES[state.stage];
    state.boss = { x: W + 160, y: H / 2, hp: cfg.bossHp, maxHp: cfg.bossHp,
      r: 78, t: 0, phase: 'enter', fireTimer: 1, spiral: 0, entered: false };
    $('#bossBar').classList.remove('hidden');
    startBgm('boss');
  }
  function dropCapsule(x, y) {
    capsules.push({ x, y, r: 13, t: 0 });
  }

  // ---- 入力 ----
  const keys = {};
  document.addEventListener('keydown', e => {
    keys[e.key.toLowerCase()] = true;
    if (e.key === ' ') { e.preventDefault(); activatePower(); }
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
    player.x += (p.x - drag.lx) * 1.35;
    player.y += (p.y - drag.ly) * 1.35;
    drag = { lx: p.x, ly: p.y };
  });
  const endDrag = () => { drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  $('#powerBtn').addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); activatePower();
  });
  $('#pauseBtn').addEventListener('click', () => {
    state.paused = !state.paused;
    $('#pauseBtn').textContent = state.paused ? '▶' : '⏸';
  });

  // ---- 更新 ----
  function playerHit() {
    if (player.invuln > 0 || player.dead > 0) return;
    if (player.barrier > 0) {
      player.barrier--;
      player.invuln = 1;
      sfx.hit();
      burst(player.x, player.y, '#5eead4', 12);
      renderPowerMeter();
      return;
    }
    player.dead = 1.6;
    state.lives--;
    state.shake = 0.5;
    sfx.bigExplosion();
    burst(player.x, player.y, '#ffb3c1', 40);
    burst(player.x, player.y, '#ffd166', 24);
    updateHud();
  }
  function fireFrom(x, y) {
    if (player.laser) {
      bullets.push({ x: x + 26, y, vx: 900, vy: 0, r: 5, dmg: 2, laser: true });
    } else {
      bullets.push({ x: x + 26, y, vx: 760, vy: 0, r: 4, dmg: 1 });
      if (player.double) bullets.push({ x: x + 16, y: y - 6, vx: 620, vy: -300, r: 4, dmg: 1 });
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
    for (const s of stars) { s.x -= s.v * dt; if (s.x < 0) { s.x = W; s.y = Math.random() * H; } }

    // 地形（上下の岩壁）
    if (!state.boss) {
      const last = rocks[rocks.length - 1];
      if (!last || last.x < W - 70) {
        const gapC = H / 2 + Math.sin(state.time * 0.35 + state.stage) * 120;
        const gapH = 300 - state.stage * 25;
        rocks.push({ x: W + 40, topH: Math.max(24, gapC - gapH / 2),
          botY: Math.min(H - 24, gapC + gapH / 2), w: 76, seed: Math.random() * 10 });
      }
    }
    for (const r of rocks) r.x -= 60 * dt;
    rocks = rocks.filter(r => r.x > -100);

    // プレイヤー移動（キー）
    if (player.dead <= 0) {
      const sp = 300 + player.speedLv * 55;
      if (keys['arrowleft'] || keys['a']) player.x -= sp * dt;
      if (keys['arrowright'] || keys['d']) player.x += sp * dt;
      if (keys['arrowup'] || keys['w']) player.y -= sp * dt;
      if (keys['arrowdown'] || keys['s']) player.y += sp * dt;
      player.x = Math.max(30, Math.min(W - 30, player.x));
      player.y = Math.max(26, Math.min(H - 26, player.y));
      player.trail.unshift({ x: player.x, y: player.y });
      if (player.trail.length > 40) player.trail.pop();
      if (player.invuln > 0) player.invuln -= dt;

      // 自動連射
      player.fireTimer -= dt;
      if (player.fireTimer <= 0) {
        player.fireTimer = player.laser ? 0.16 : 0.13;
        fireFrom(player.x, player.y);
        for (let i = 0; i < player.options; i++) {
          const o = optionPos(i);
          fireFrom(o.x, o.y);
        }
        if (player.missile) {
          missiles.push({ x: player.x, y: player.y + 14, vx: 260, vy: 130, r: 6 });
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
    for (const b of bullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
    bullets = bullets.filter(b => b.x < W + 40 && b.y > -30 && b.y < H + 30);
    for (const m of missiles) {
      m.vy += 520 * dt; m.x += m.vx * dt; m.y += m.vy * dt;
      for (const r of rocks) {
        if (m.x > r.x && m.x < r.x + r.w && m.y > r.botY) { m.y = r.botY; m.vy = 0; m.vx = 420; }
      }
    }
    missiles = missiles.filter(m => m.x < W + 40 && m.y < H + 30);
    for (const b of enemyBullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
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

      e.fireTimer -= dt;
      const canShoot = e.kind === 'heavy' || e.kind === 'turret' ||
        (e.kind === 'saucer' && state.stage >= 1);
      if (canShoot && e.fireTimer <= 0 && e.x < W && e.x > player.x + 40 && player.dead <= 0) {
        e.fireTimer = (e.kind === 'heavy' ? 1.5 : 2.1) - state.stage * 0.2;
        const dx = player.x - e.x, dy = player.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        const spd = 215 + state.stage * 35;
        enemyBullets.push({ x: e.x - 14, y: e.y, vx: dx / d * spd, vy: dy / d * spd, r: 5 });
        if (e.kind === 'heavy' && state.stage >= 2) {
          enemyBullets.push({ x: e.x - 14, y: e.y, vx: -spd, vy: -70, r: 5 });
          enemyBullets.push({ x: e.x - 14, y: e.y, vx: -spd, vy: 70, r: 5 });
        }
      }
    }
    enemies = enemies.filter(e => e.x > -70 && e.hp > 0);

    // ボス
    const boss = state.boss;
    if (boss) {
      boss.t += dt;
      if (boss.phase === 'enter') {
        boss.x -= 95 * dt;
        if (boss.x <= W - 170) { boss.phase = 'fight'; boss.entered = true; }
      } else {
        boss.y = H / 2 + Math.sin(boss.t * 0.8) * 130;
        boss.fireTimer -= dt;
        const enraged = boss.hp < boss.maxHp * 0.4;
        if (boss.fireTimer <= 0 && player.dead <= 0) {
          boss.fireTimer = enraged ? 0.55 : 0.9;
          const pat = Math.floor(boss.t / 4) % 3;
          if (pat === 0) { // 狙撃3連
            for (let i = -1; i <= 1; i++) {
              const dx = player.x - boss.x, dy = player.y - boss.y + i * 60;
              const d = Math.hypot(dx, dy) || 1;
              enemyBullets.push({ x: boss.x - 60, y: boss.y, vx: dx / d * 290, vy: dy / d * 290, r: 6 });
            }
          } else if (pat === 1) { // 扇状
            for (let i = 0; i < 7; i++) {
              const a = Math.PI + (i - 3) * 0.24;
              enemyBullets.push({ x: boss.x - 60, y: boss.y, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, r: 6 });
            }
          } else { // 螺旋
            boss.spiral += 0.7;
            for (let i = 0; i < 2; i++) {
              const a = Math.PI + Math.sin(boss.spiral + i * Math.PI) * 0.9;
              enemyBullets.push({ x: boss.x - 60, y: boss.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, r: 6 });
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
          b.dead = true;
          burst(b.x, b.y, '#fde68a', 4);
          if (e.hp <= 0) {
            state.score += e.score;
            sfx.explosion();
            burst(e.x, e.y, '#ffb3c1', 18);
            if (e.formation) {
              const mates = enemies.filter(o => o.formation && o.hp > 0 && o !== e);
              if (mates.length === 0) dropCapsule(e.x, e.y);
            } else if (e.kind === 'heavy' || e.kind === 'turret' || Math.random() < 0.08) {
              dropCapsule(e.x, e.y);
            }
            updateHud();
          }
          break;
        }
      }
      if (!b.dead && boss && boss.entered && hitTest(b, boss, boss.r)) {
        boss.hp -= b.dmg || 2;
        b.dead = true;
        burst(b.x, b.y, '#fde68a', 5);
        if (boss.hp <= 0) {
          state.score += 10000 * (state.stage + 1);
          sfx.bigExplosion();
          state.shake = 0.8; state.flash = 0.35;
          burst(boss.x, boss.y, '#ffd166', 70);
          burst(boss.x, boss.y, '#ffb3c1', 50);
          state.boss = null;
          enemyBullets = [];
          $('#bossBar').classList.add('hidden');
          state.stageClearTimer = 2.6;
          updateHud();
        }
      }
    }
    bullets = bullets.filter(b => !b.dead);
    missiles = missiles.filter(m => !m.dead);
    enemies = enemies.filter(e => e.hp > 0);

    // ステージクリア遷移
    if (state.stageClearTimer > 0) {
      state.stageClearTimer -= dt;
      if (state.stageClearTimer <= 0) {
        if (state.stage >= STAGES.length - 1) { endGame(true); return; }
        startStage(state.stage + 1);
      }
    }

    // カプセル
    for (const c of capsules) { c.x -= 110 * dt; c.t += dt; }
    capsules = capsules.filter(c => {
      if (c.x < -30) return false;
      if (player.dead <= 0 && Math.hypot(c.x - player.x, c.y - player.y) < c.r + 22) {
        state.powerGauge = Math.min(POWER_SLOTS.length, state.powerGauge + 1);
        state.score += 50;
        sfx.capsule();
        renderPowerMeter();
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
            burst(e.x, e.y, '#ffb3c1', 18);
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
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    }
    particles = particles.filter(p => p.life > 0);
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
      const size = e.kind === 'heavy' ? 84 : e.kind === 'turret' ? 52 : 48;
      if (!drawSprite(imgs[e.img], e.x, e.y, size, size)) {
        ctx.fillStyle = '#ff5d73';
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
      }
      if (e.hp > 1 && e.kind === 'heavy') {
        ctx.fillStyle = 'rgba(0,0,0,.6)';
        ctx.fillRect(e.x - 26, e.y - 48, 52, 6);
        ctx.fillStyle = '#ff5d73';
        ctx.fillRect(e.x - 26, e.y - 48, 52 * Math.max(0, e.hp / 10), 6);
      }
    }
    // ボス
    const boss = state.boss;
    if (boss) {
      if (!drawSprite(imgs.boss, boss.x, boss.y, 250, 250)) {
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath(); ctx.arc(boss.x, boss.y, boss.r, 0, Math.PI * 2); ctx.fill();
      }
      const corePulse = 14 + Math.sin(boss.t * 6) * 4;
      ctx.fillStyle = 'rgba(255,60,80,.85)';
      ctx.beginPath(); ctx.arc(boss.x - 18, boss.y, corePulse, 0, Math.PI * 2); ctx.fill();
    }
    // 自弾・ミサイル
    for (const b of bullets) {
      if (b.laser) {
        ctx.fillStyle = '#67e8f9';
        ctx.fillRect(b.x - 26, b.y - 3, 40, 6);
        ctx.fillStyle = '#ecfeff';
        ctx.fillRect(b.x - 26, b.y - 1, 40, 2);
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
        const flame = 16 + Math.random() * 14;
        ctx.fillStyle = 'rgba(103,232,249,.9)';
        ctx.beginPath();
        ctx.moveTo(player.x - 24, player.y - 5);
        ctx.lineTo(player.x - 24 - flame, player.y);
        ctx.lineTo(player.x - 24, player.y + 5);
        ctx.closePath(); ctx.fill();
        if (!drawSprite(imgs.player, player.x, player.y, 64, 64)) {
          ctx.fillStyle = '#4da3ff';
          ctx.beginPath();
          ctx.moveTo(player.x + 26, player.y);
          ctx.lineTo(player.x - 20, player.y - 14);
          ctx.lineTo(player.x - 20, player.y + 14);
          ctx.closePath(); ctx.fill();
        }
        if (player.barrier > 0) {
          ctx.strokeStyle = 'rgba(94,234,212,' + (0.55 + Math.sin(performance.now() / 140) * 0.3) + ')';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(player.x, player.y, 34, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life * 1.6);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    ctx.globalAlpha = 1;
    // ステージ表示・警告・クリア
    ctx.textAlign = 'center';
    if (state.time < 2.2 && !boss) {
      ctx.fillStyle = 'rgba(255,255,255,' + Math.min(1, (2.2 - state.time)) + ')';
      ctx.font = 'bold 40px sans-serif';
      ctx.fillText(cfg.name, W / 2, H / 2 - 60);
    }
    if (state.bossWarned && !boss && state.stageClearTimer <= 0) {
      ctx.fillStyle = Math.floor(performance.now() / 220) % 2 ? '#ff5d73' : '#ffd166';
      ctx.font = 'bold 44px sans-serif';
      ctx.fillText('⚠ WARNING ⚠', W / 2, H / 2 - 40);
    }
    if (state.stageClearTimer > 0) {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 44px sans-serif';
      ctx.fillText('STAGE CLEAR!', W / 2, H / 2 - 40);
    }
    if (state.paused) {
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 40px sans-serif';
      ctx.fillText('PAUSE', W / 2, H / 2);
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

  $('#startBtn').addEventListener('click', startGame);
  $('#retryBtn').addEventListener('click', startGame);
  $('#overBackBtn').addEventListener('click', () => {
    $('#overScreen').classList.add('hidden');
    $('#startScreen').classList.remove('hidden');
    $('#bestStart').textContent = bestScore().toLocaleString();
  });
  $('#soundBtn').addEventListener('click', () => {
    soundOn = !soundOn;
    $('#soundBtn').textContent = soundOn ? '🔊 SOUND ON' : '🔇 SOUND OFF';
  });
  $('#bestStart').textContent = bestScore().toLocaleString();
  renderPowerMeter();

  // テスト用フック
  window.__azureViper = { state, player, startGame, spawnBoss, spawnWave,
    activatePower, update, dropCapsule,
    get enemies() { return enemies; }, get bullets() { return bullets; } };
})();
