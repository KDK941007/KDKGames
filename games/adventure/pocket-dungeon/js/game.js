(() => {
  'use strict';

  /* ---------- コアロジック（DOMなしでも検証できる形） ---------- */
  const SIZE = 8;
  const ENEMY_TYPES = {
    slime:  { name: 'スライム', hp: 3,  atk: 1, score: 30,  xp: 1 },
    goblin: { name: 'ゴブリン', hp: 5,  atk: 2, score: 60,  xp: 2 },
    archer: { name: '弓兵',     hp: 4,  atk: 2, score: 80,  xp: 2 },
    orc:    { name: 'オーク',   hp: 9,  atk: 3, score: 120, xp: 3 },
    golem:  { name: 'ゴーレム', hp: 15, atk: 4, score: 180, xp: 4 },
    mimic:  { name: 'ミミック', hp: 7,  atk: 2, score: 150, xp: 3 },
    boss:   { name: 'オークキング', hp: 20, atk: 4, score: 500, xp: 10 },
  };
  const DIRS = {
    up:    { x: 0, y: -1 },
    down:  { x: 0, y: 1 },
    left:  { x: -1, y: 0 },
    right: { x: 1, y: 0 },
    wait:  { x: 0, y: 0 },
  };
  const DIR_LIST = [DIRS.up, DIRS.down, DIRS.left, DIRS.right];

  function key(x, y) { return x + ',' + y; }
  function inBoard(x, y) { return x >= 0 && y >= 0 && x < SIZE && y < SIZE; }
  function manhattan(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

  // BFS経路探索。blocked は通行不可セルの Set（"x,y"）。戻り値は次の一歩 or null。
  function nextStep(walls, blocked, from, to) {
    if (from.x === to.x && from.y === to.y) return null;
    const prev = new Map([[key(from.x, from.y), null]]);
    const queue = [from];
    while (queue.length) {
      const cur = queue.shift();
      for (const d of DIR_LIST) {
        const nx = cur.x + d.x, ny = cur.y + d.y;
        const k = key(nx, ny);
        if (!inBoard(nx, ny) || prev.has(k)) continue;
        if (walls.has(k)) continue;
        if (blocked.has(k) && !(nx === to.x && ny === to.y)) continue;
        prev.set(k, cur);
        if (nx === to.x && ny === to.y) {
          let step = { x: nx, y: ny };
          let parent = prev.get(k);
          while (parent && !(parent.x === from.x && parent.y === from.y)) {
            step = parent;
            parent = prev.get(key(parent.x, parent.y));
          }
          return step;
        }
        queue.push({ x: nx, y: ny });
      }
    }
    return null;
  }

  function reachable(walls, from, to) {
    return manhattan(from, to) === 0 || nextStep(walls, new Set(), from, to) !== null;
  }

  function enemyKindForFloor(floor, rand) {
    const r = rand();
    if (floor >= 7 && r < 0.16) return 'golem';
    if (floor >= 6 && r < 0.38) return 'orc';
    if (floor >= 4 && r < 0.58) return 'archer';
    if (floor >= 3 && r < 0.8) return 'goblin';
    return 'slime';
  }

  let enemySeq = 0;
  function makeEnemy(kind, x, y, floor) {
    const base = ENEMY_TYPES[kind];
    const hp = kind === 'boss' ? base.hp + floor * 2 : base.hp;
    return {
      id: ++enemySeq, kind, x, y, hp, maxHp: hp,
      atk: base.atk, turnCount: 0,
    };
  }

  // 1フロア生成。鍵・階段・アイテムへ必ず到達できる配置だけを返す。
  // 5の倍数階はボス階：鍵はボスが持ち、倒すと落とす。
  function generateFloor(floor, rand = Math.random) {
    const bossFloor = floor % 5 === 0;
    for (let attempt = 0; attempt < 300; attempt++) {
      const cells = [];
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) cells.push({ x, y });
      const shuffled = cells
        .map(c => [rand(), c]).sort((a, b) => a[0] - b[0]).map(pair => pair[1]);

      const playerStart = shuffled.pop();
      const far = shuffled.filter(c => manhattan(c, playerStart) >= 5);
      if (far.length < 2) continue;
      const stairs = far[0];
      const keyCell = bossFloor ? null : far[1];
      const rest = shuffled.filter(c => c !== stairs && c !== keyCell);

      const wallCount = Math.min(8 + floor, 14);
      const walls = new Set(rest.slice(0, wallCount).map(c => key(c.x, c.y)));
      const free = rest.slice(wallCount);

      const targets = [stairs, keyCell].filter(Boolean);
      if (!targets.every(t => reachable(walls, playerStart, t))) continue;

      const enemyCount = bossFloor ? 3 : Math.min(1 + floor, 7);
      const enemyCells = free.filter(c => manhattan(c, playerStart) >= 3).slice(0, enemyCount);
      if (enemyCells.length < enemyCount) continue;
      const used = new Set(enemyCells.map(c => key(c.x, c.y)));
      const itemCells = free.filter(c => !used.has(key(c.x, c.y)));

      const potionCount = floor % 3 === 0 ? 2 : 1;
      const potions = itemCells.slice(0, potionCount);
      const chest = itemCells[potionCount] || null;
      const trapCount = floor >= 2 ? Math.min(1 + Math.floor(floor / 3), 3) : 0;
      const traps = itemCells.slice(potionCount + 1, potionCount + 1 + trapCount);
      if (![...potions, chest].filter(Boolean).every(t => reachable(walls, playerStart, t))) continue;

      const enemies = enemyCells.map((c, i) => {
        if (bossFloor && i === 0) return makeEnemy('boss', c.x, c.y, floor);
        return makeEnemy(enemyKindForFloor(floor, rand), c.x, c.y, floor);
      });

      return {
        floor, bossFloor, walls, playerStart, stairs, keyCell,
        potions, chest, traps, enemies,
      };
    }
    throw new Error('floor generation failed');
  }

  globalThis.PocketDungeonCore = {
    SIZE, ENEMY_TYPES, DIRS, generateFloor, reachable, nextStep,
  };

  /* ---------- ここからDOM側 ---------- */
  if (typeof document === 'undefined') return;

  const store = globalThis.MiniGamePortalPlayerStore || null;
  const $ = s => document.querySelector(s);
  const boardEl = $('#board');
  const cellsEl = $('#cells');
  const entitiesEl = $('#entities');
  const fxEl = $('#fx');
  const lightEl = $('#light');
  const logEl = $('#log');
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  const SPRITES = {
    player: '<svg viewBox="0 0 48 48"><path d="M24 4c8 0 13 6 13 14l-3 16H14L11 18c0-8 5-14 13-14z" fill="#5b5bd6"/><circle cx="24" cy="19" r="7" fill="#ffd9a0"/><path d="M17 15c2-4 12-4 14 0l-2-6H19z" fill="#3d3da8"/><circle cx="21.5" cy="19" r="1.3" fill="#26224d"/><circle cx="26.5" cy="19" r="1.3" fill="#26224d"/><path d="M34 30l9-9 3 3-9 9z" fill="#cfd6ff"/><path d="M32 32l4 4" stroke="#ffd166" stroke-width="3" stroke-linecap="round"/></svg>',
    slime: '<svg viewBox="0 0 48 48"><path d="M8 38c0-12 7-24 16-24s16 12 16 24c0 3-3 5-6 5H14c-3 0-6-2-6-5z" fill="#4ade80"/><ellipse cx="18" cy="24" rx="4" ry="6" fill="#bbf7d0" opacity=".8"/><circle cx="19" cy="32" r="2" fill="#14532d"/><circle cx="29" cy="32" r="2" fill="#14532d"/><path d="M20 37c2.5 2 5.5 2 8 0" stroke="#14532d" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
    goblin: '<svg viewBox="0 0 48 48"><path d="M6 16l12 5M42 16L30 21" stroke="#65a30d" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="25" r="14" fill="#84cc16"/><circle cx="19" cy="23" r="2.2" fill="#1a2e05"/><circle cx="29" cy="23" r="2.2" fill="#1a2e05"/><path d="M17 32c4 3 10 3 14 0l-3 5h-3l-1-3-2 3h-3z" fill="#ecfccb"/></svg>',
    archer: '<svg viewBox="0 0 48 48"><circle cx="22" cy="20" r="11" fill="#f0abfc"/><path d="M11 18c2-8 20-8 22 0l-4-9H15z" fill="#86198f"/><circle cx="18.5" cy="20" r="1.6" fill="#4a044e"/><circle cx="25.5" cy="20" r="1.6" fill="#4a044e"/><path d="M36 8c7 8 7 24 0 32" stroke="#b45309" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M36 8v32" stroke="#e7e5e4" stroke-width="1.6"/><path d="M24 24h13M33 20l5 4-5 4" stroke="#fde68a" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>',
    orc: '<svg viewBox="0 0 48 48"><circle cx="24" cy="25" r="15" fill="#16a34a"/><path d="M11 14l6 4M37 14l-6 4" stroke="#14532d" stroke-width="4" stroke-linecap="round"/><circle cx="18" cy="23" r="2.4" fill="#052e16"/><circle cx="30" cy="23" r="2.4" fill="#052e16"/><path d="M15 34c5 3 13 3 18 0" stroke="#052e16" stroke-width="2.4" fill="none"/><path d="M18 35l2-6 3 6M26 35l2-6 3 6" fill="#fef9c3"/></svg>',
    golem: '<svg viewBox="0 0 48 48"><rect x="10" y="12" width="28" height="28" rx="7" fill="#78716c"/><rect x="6" y="20" width="8" height="16" rx="4" fill="#57534e"/><rect x="34" y="20" width="8" height="16" rx="4" fill="#57534e"/><circle cx="19" cy="24" r="2.6" fill="#fbbf24"/><circle cx="29" cy="24" r="2.6" fill="#fbbf24"/><path d="M17 33h14" stroke="#292524" stroke-width="3" stroke-linecap="round"/><path d="M14 12l6 6M34 12l-5 7" stroke="#a8a29e" stroke-width="2.4"/></svg>',
    mimic: '<svg viewBox="0 0 48 48"><rect x="7" y="18" width="34" height="22" rx="4" fill="#92400e"/><path d="M7 24c8-9 26-9 34 0z" fill="#b45309"/><path d="M12 27l3 6 3-6 3 6 3-6 3 6 3-6 3 6 3-6" fill="#fef3c7"/><circle cx="18" cy="16" r="3" fill="#fbbf24"/><circle cx="30" cy="16" r="3" fill="#fbbf24"/><circle cx="18" cy="16" r="1.2" fill="#451a03"/><circle cx="30" cy="16" r="1.2" fill="#451a03"/></svg>',
    boss: '<svg viewBox="0 0 48 48"><path d="M12 12l5 7 7-9 7 9 5-7-2 12H14z" fill="#f59e0b"/><circle cx="24" cy="30" r="14" fill="#15803d"/><circle cx="18" cy="28" r="2.6" fill="#fef08a"/><circle cx="30" cy="28" r="2.6" fill="#fef08a"/><path d="M15 38c5 3 13 3 18 0" stroke="#052e16" stroke-width="2.6" fill="none"/><path d="M18 39l2-7 3 7M26 39l2-7 3 7" fill="#fef9c3"/></svg>',
  };

  const state = {
    playing: false, busy: false, floor: 1,
    hp: 10, maxHp: 10, atk: 2, level: 1, xp: 0, critRate: 0.1,
    score: 0, kills: 0, hasKey: false,
    player: { x: 0, y: 0 }, walls: new Set(), stairs: null, keyCell: null,
    potions: [], chest: null, traps: [], enemies: [],
    recorded: false, sound: true, pendingLevelUps: 0,
  };
  const entityEls = new Map();

  /* --- サウンド --- */
  let audioCtx = null;
  function tone(freq, dur = 0.08, type = 'square', vol = 0.04, delay = 0) {
    if (!state.sound) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t0 = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + dur);
    } catch (_) { /* 音が出なくても続行 */ }
  }
  function noise(dur = 0.09, vol = 0.05) {
    if (!state.sound) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * dur, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const src = audioCtx.createBufferSource();
      const gain = audioCtx.createGain();
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 900;
      gain.gain.value = vol;
      src.buffer = buffer;
      src.connect(filter).connect(gain).connect(audioCtx.destination);
      src.start();
    } catch (_) { /* 同上 */ }
  }
  const sfx = {
    move:   () => tone(200, 0.045, 'triangle', 0.02),
    slash:  () => { noise(0.09, 0.06); tone(150, 0.08, 'sawtooth', 0.04); },
    crit:   () => { noise(0.13, 0.08); tone(880, 0.12, 'square', 0.05); },
    kill:   () => { tone(520, 0.08); tone(780, 0.1, 'square', 0.04, 0.07); },
    hurt:   () => tone(105, 0.15, 'sawtooth', 0.06),
    shoot:  () => { noise(0.06, 0.04); tone(1200, 0.06, 'triangle', 0.03); },
    trap:   () => { tone(1400, 0.06, 'square', 0.04); tone(180, 0.12, 'sawtooth', 0.05, 0.05); },
    pickup: () => { tone(660, 0.07); tone(990, 0.09, 'square', 0.04, 0.06); },
    level:  () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.12, 'triangle', 0.05, i * 0.09)),
    stairs: () => [392, 523, 659, 784].forEach((f, i) => tone(f, 0.1, 'square', 0.04, i * 0.08)),
    over:   () => [330, 262, 196, 131].forEach((f, i) => tone(f, 0.16, 'triangle', 0.05, i * 0.14)),
  };

  /* --- 記録 --- */
  function bestRecords() {
    const game = store?.load()?.games?.['pocket-dungeon'];
    return {
      floor: store ? store.recordValue(game, 'bestFloor') : 0,
      score: store ? store.recordValue(game, 'bestScore') : 0,
    };
  }
  function showBest() {
    const best = bestRecords();
    $('#bestFloor').textContent = best.floor ? best.floor + 'F' : '-';
    $('#bestScore').textContent = best.score ? best.score.toLocaleString() : '-';
  }
  function recordResult() {
    if (state.recorded || !store) return;
    state.recorded = true;
    store.recordPlay('pocket-dungeon', '一画面ダンジョン', game => {
      store.setRecord(game, 'bestFloor', 'BEST FLOOR',
        Math.max(store.recordValue(game, 'bestFloor'), state.floor), 'floor');
      store.setRecord(game, 'bestScore', 'BEST SCORE',
        Math.max(store.recordValue(game, 'bestScore'), state.score), 'score');
    });
  }

  /* --- 描画 --- */
  function enemyAt(x, y) { return state.enemies.find(e => e.x === x && e.y === y); }
  function log(message) { logEl.textContent = message; }
  function cellTransform(x, y) { return 'translate(' + x * 100 + '%,' + y * 100 + '%)'; }

  function renderCells() {
    let html = '';
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const classes = ['cell'];
        if ((x + y) % 2) classes.push('alt');
        let glyph = '';
        if (state.walls.has(key(x, y))) {
          classes.push('wall');
        } else if (state.keyCell && state.keyCell.x === x && state.keyCell.y === y) {
          glyph = '🔑';
        } else if (state.stairs && state.stairs.x === x && state.stairs.y === y) {
          glyph = '🪜';
          if (!state.hasKey) classes.push('stairsLocked');
        } else if (state.potions.some(p => p.x === x && p.y === y)) {
          glyph = '🧪';
        } else if (state.chest && state.chest.x === x && state.chest.y === y) {
          glyph = '💰';
        } else if (state.traps.some(p => p.x === x && p.y === y)) {
          classes.push('trap');
          glyph = '✦';
        }
        html += '<div class="' + classes.join(' ') + '">' + glyph + '</div>';
      }
    }
    cellsEl.innerHTML = html;
  }

  function upsertEntity(id, className, sprite, x, y, hpRatio) {
    let el = entityEls.get(id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'entity ' + className;
      el.innerHTML = '<div class="sprite">' + sprite + '</div>' +
        (hpRatio !== undefined ? '<div class="hpBarMini"><i></i></div>' : '');
      entitiesEl.appendChild(el);
      entityEls.set(id, el);
      el.style.transition = 'none';
      el.style.transform = cellTransform(x, y);
      requestAnimationFrame(() => { el.style.transition = ''; });
    }
    el.style.transform = cellTransform(x, y);
    if (hpRatio !== undefined) {
      const bar = el.querySelector('.hpBarMini i');
      if (bar) bar.style.width = Math.max(0, hpRatio * 100) + '%';
    }
    return el;
  }

  function render() {
    $('#hudFloor').textContent = state.floor;
    $('#hudHpText').textContent = state.hp + '/' + state.maxHp;
    $('#hpFill').style.width = Math.max(0, state.hp / state.maxHp * 100) + '%';
    $('#hudLevel').textContent = state.level;
    $('#hudAtk').textContent = state.atk;
    $('#hudScore').textContent = state.score.toLocaleString();
    $('#hudKey').textContent = state.hasKey ? '🔑' : '—';
    lightEl.style.setProperty('--px', (state.player.x + 0.5) / SIZE * 100 + '%');
    lightEl.style.setProperty('--py', (state.player.y + 0.5) / SIZE * 100 + '%');

    renderCells();
    upsertEntity('player', 'player', SPRITES.player, state.player.x, state.player.y);
    const alive = new Set(['player']);
    for (const enemy of state.enemies) {
      const id = 'e' + enemy.id;
      alive.add(id);
      upsertEntity(id, enemy.kind === 'boss' ? 'boss' : '', SPRITES[enemy.kind],
        enemy.x, enemy.y, enemy.hp / enemy.maxHp);
    }
    for (const [id, el] of entityEls) {
      if (!alive.has(id)) {
        el.remove();
        entityEls.delete(id);
      }
    }
  }

  function clearEntities() {
    for (const el of entityEls.values()) el.remove();
    entityEls.clear();
    fxEl.innerHTML = '';
  }

  /* --- 演出 --- */
  function dmgNumber(x, y, text, className = '') {
    const el = document.createElement('div');
    el.className = 'dmgNum ' + className;
    el.textContent = text;
    el.style.left = x / SIZE * 100 + '%';
    el.style.top = y / SIZE * 100 + '%';
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 780);
  }
  function particles(x, y, color = '#ffd166') {
    for (let i = 0; i < 10; i++) {
      const el = document.createElement('div');
      el.className = 'particle';
      el.style.background = color;
      el.style.left = (x + 0.5) / SIZE * 100 + '%';
      el.style.top = (y + 0.5) / SIZE * 100 + '%';
      const angle = Math.random() * Math.PI * 2;
      const dist = 22 + Math.random() * 30;
      el.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
      el.style.setProperty('--dy', Math.sin(angle) * dist + 'px');
      fxEl.appendChild(el);
      setTimeout(() => el.remove(), 580);
    }
  }
  function arrowFx(from, to) {
    const el = document.createElement('div');
    el.className = 'arrowFx';
    const dx = (to.x - from.x) / SIZE * 100;
    const dy = (to.y - from.y) / SIZE * 100;
    el.style.left = (from.x + 0.5) / SIZE * 100 + '%';
    el.style.top = (from.y + 0.5) / SIZE * 100 + '%';
    el.style.width = Math.hypot(dx, dy) + '%';
    el.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 240);
  }
  function lunge(id, dir) {
    const el = entityEls.get(id);
    if (!el) return;
    el.style.setProperty('--lx', dir.x * 34 + '%');
    el.style.setProperty('--ly', dir.y * 34 + '%');
    el.classList.remove('lunge');
    void el.offsetWidth;
    el.classList.add('lunge');
  }
  function flashEntity(id) {
    const el = entityEls.get(id);
    if (!el) return;
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }
  function shakeBoard() {
    boardEl.classList.remove('shake');
    void boardEl.offsetWidth;
    boardEl.classList.add('shake');
  }
  async function floorBanner(text) {
    const banner = $('#floorBanner');
    banner.textContent = text;
    banner.classList.remove('hidden');
    await sleep(650);
    banner.classList.add('hidden');
  }

  /* --- フロア開始 --- */
  function startFloor(floor) {
    const gen = generateFloor(floor);
    state.floor = floor;
    state.walls = gen.walls;
    state.player = { ...gen.playerStart };
    state.stairs = gen.stairs;
    state.keyCell = gen.keyCell;
    state.potions = gen.potions;
    state.chest = gen.chest;
    state.traps = gen.traps;
    state.enemies = gen.enemies;
    state.hasKey = false;
    clearEntities();
    render();
    return gen;
  }

  async function startGame() {
    state.playing = true;
    state.busy = true;
    state.hp = state.maxHp = 10;
    state.atk = 2;
    state.level = 1;
    state.xp = 0;
    state.critRate = 0.1;
    state.score = 0;
    state.kills = 0;
    state.recorded = false;
    state.pendingLevelUps = 0;
    $('#startScreen').classList.add('hidden');
    $('#overOverlay').classList.add('hidden');
    $('#levelOverlay').classList.add('hidden');
    $('#gameScreen').classList.remove('hidden');
    startFloor(1);
    log('地下1階。鍵🔑を探そう。');
    await floorBanner('地下 1 階');
    state.busy = false;
  }

  function gameOver() {
    state.playing = false;
    sfx.over();
    const best = bestRecords();
    const isBest = state.floor > best.floor || state.score > best.score;
    recordResult();
    $('#overText').textContent =
      '地下' + state.floor + '階で力尽きた。Lv' + state.level +
      '、倒した敵は' + state.kills + '体。';
    $('#overFloor').textContent = state.floor + 'F';
    $('#overScore').textContent = state.score.toLocaleString();
    $('#overBest').textContent = isBest ? '★ ベスト記録更新！' : '';
    $('#overOverlay').classList.remove('hidden');
    showBest();
  }

  /* --- 経験値・レベルアップ --- */
  function gainXp(amount) {
    state.xp += amount;
    let threshold = 4 + (state.level - 1) * 4;
    while (state.xp >= threshold) {
      state.xp -= threshold;
      state.level++;
      state.pendingLevelUps++;
      threshold = 4 + (state.level - 1) * 4;
    }
  }
  function maybeLevelUp() {
    if (state.pendingLevelUps <= 0 || !state.playing) return false;
    $('#levelTitle').textContent = 'レベル' + state.level + 'にアップ！';
    $('#levelOverlay').classList.remove('hidden');
    sfx.level();
    particles(state.player.x, state.player.y, '#7dffa8');
    return true;
  }
  document.querySelectorAll('.choice').forEach(btn => {
    btn.addEventListener('click', async () => {
      const choice = btn.dataset.choice;
      if (choice === 'atk') { state.atk++; log('ATKが' + state.atk + 'になった！'); }
      if (choice === 'hp') {
        state.maxHp += 3;
        state.hp = state.maxHp;
        log('最大HPが' + state.maxHp + 'になり、全回復した！');
      }
      if (choice === 'crit') {
        state.critRate += 0.12;
        log('クリティカル率が' + Math.round(state.critRate * 100) + '%になった！');
      }
      state.pendingLevelUps--;
      $('#levelOverlay').classList.add('hidden');
      render();
      await sleep(120);
      if (!maybeLevelUp()) state.busy = false;
    });
  });

  /* --- 戦闘 --- */
  function damagePlayer(amount, sourceName) {
    if (Math.random() < 0.12) {
      log(sourceName + 'の攻撃をかわした！');
      dmgNumber(state.player.x, state.player.y, 'MISS');
      return;
    }
    state.hp -= amount;
    log(sourceName + 'の攻撃！ ' + amount + 'ダメージ。');
    dmgNumber(state.player.x, state.player.y, '-' + amount, 'hurt');
    flashEntity('player');
    shakeBoard();
    sfx.hurt();
    render();
  }

  function killEnemy(enemy) {
    state.enemies = state.enemies.filter(e => e !== enemy);
    state.kills++;
    const base = ENEMY_TYPES[enemy.kind];
    state.score += base.score;
    gainXp(base.xp);
    particles(enemy.x, enemy.y, enemy.kind === 'boss' ? '#f59e0b' : '#ffd166');
    sfx.kill();
    if (enemy.kind === 'boss') {
      state.keyCell = { x: enemy.x, y: enemy.y };
      log('ボスを倒した！ 鍵🔑を落とした。');
    } else {
      log(base.name + 'を倒した！ +' + base.score);
    }
    render();
  }

  function blockedCells(exceptEnemy) {
    const blocked = new Set();
    for (const e of state.enemies) {
      if (e !== exceptEnemy) blocked.add(key(e.x, e.y));
    }
    return blocked;
  }

  function archerCanShoot(enemy) {
    const dx = state.player.x - enemy.x;
    const dy = state.player.y - enemy.y;
    if (dx !== 0 && dy !== 0) return false;
    const dist = Math.abs(dx) + Math.abs(dy);
    if (dist < 2 || dist > 3) return false;
    const stepX = Math.sign(dx), stepY = Math.sign(dy);
    for (let i = 1; i < dist; i++) {
      if (state.walls.has(key(enemy.x + stepX * i, enemy.y + stepY * i))) return false;
    }
    return true;
  }

  function enemyTurn() {
    for (const enemy of [...state.enemies]) {
      if (state.hp <= 0) break;
      enemy.turnCount++;
      const base = ENEMY_TYPES[enemy.kind];

      if (enemy.kind === 'archer' && archerCanShoot(enemy)) {
        arrowFx(enemy, state.player);
        sfx.shoot();
        damagePlayer(enemy.atk, base.name + 'の矢');
        continue;
      }
      if (manhattan(enemy, state.player) === 1) {
        const dir = { x: state.player.x - enemy.x, y: state.player.y - enemy.y };
        lunge('e' + enemy.id, dir);
        damagePlayer(enemy.atk, base.name);
        continue;
      }
      if (enemy.kind === 'golem' && enemy.turnCount % 2 === 0) continue;

      let step = null;
      if (enemy.kind === 'archer' && manhattan(enemy, state.player) <= 2) {
        // 距離を取る
        const options = DIR_LIST
          .map(d => ({ x: enemy.x + d.x, y: enemy.y + d.y }))
          .filter(c => inBoard(c.x, c.y) && !state.walls.has(key(c.x, c.y))
            && !enemyAt(c.x, c.y)
            && !(c.x === state.player.x && c.y === state.player.y)
            && manhattan(c, state.player) > manhattan(enemy, state.player));
        step = options[0] || null;
      } else {
        step = nextStep(state.walls, blockedCells(enemy), enemy, state.player);
        if (step && step.x === state.player.x && step.y === state.player.y) step = null;
      }
      if (step) {
        enemy.x = step.x;
        enemy.y = step.y;
      }
    }
    render();
    if (state.hp <= 0) {
      state.hp = 0;
      render();
      gameOver();
    }
  }

  /* --- プレイヤーの1手。ターン消費したら true --- */
  async function playerStep(dirName) {
    const d = DIRS[dirName];
    if (!d) return false;

    if (dirName !== 'wait') {
      const nx = state.player.x + d.x;
      const ny = state.player.y + d.y;
      if (!inBoard(nx, ny) || state.walls.has(key(nx, ny))) {
        log('壁に阻まれた。');
        return false;
      }
      const enemy = enemyAt(nx, ny);
      if (enemy) {
        lunge('player', d);
        const crit = Math.random() < state.critRate;
        const dmg = state.atk * (crit ? 2 : 1);
        enemy.hp -= dmg;
        dmgNumber(nx, ny, crit ? dmg + '!' : String(dmg), crit ? 'crit' : '');
        flashEntity('e' + enemy.id);
        if (crit) sfx.crit(); else sfx.slash();
        if (enemy.hp <= 0) {
          await sleep(120);
          killEnemy(enemy);
        } else {
          log(ENEMY_TYPES[enemy.kind].name + 'に' + dmg + 'ダメージ' + (crit ? '（会心！）' : '') + '。');
          render();
        }
      } else {
        state.player = { x: nx, y: ny };
        sfx.move();
        render();

        if (state.keyCell && nx === state.keyCell.x && ny === state.keyCell.y) {
          state.keyCell = null;
          state.hasKey = true;
          state.score += 50;
          log('鍵🔑を手に入れた！ 階段🪜へ向かおう。');
          particles(nx, ny);
          sfx.pickup();
          render();
        } else if (state.potions.some(p => p.x === nx && p.y === ny)) {
          state.potions = state.potions.filter(p => !(p.x === nx && p.y === ny));
          const healed = Math.min(5, state.maxHp - state.hp);
          state.hp += healed;
          log('ポーション🧪でHPが' + healed + '回復した。');
          dmgNumber(nx, ny, '+' + healed, 'heal');
          sfx.pickup();
          render();
        } else if (state.chest && nx === state.chest.x && ny === state.chest.y) {
          state.chest = null;
          if (Math.random() < 0.18) {
            const mimic = makeEnemy('mimic', nx, ny, state.floor);
            state.enemies.push(mimic);
            // プレイヤーは宝箱マスにいるので、隣の空きマスへ押し出す
            const escape = DIR_LIST
              .map(dd => ({ x: nx + dd.x, y: ny + dd.y }))
              .find(c => inBoard(c.x, c.y) && !state.walls.has(key(c.x, c.y)) && !enemyAt(c.x, c.y));
            if (escape) state.player = escape;
            log('宝箱はミミックだった！');
            sfx.trap();
            shakeBoard();
            render();
          } else if (Math.random() < 0.22) {
            state.atk++;
            log('宝箱💰から良い剣！ ATKが' + state.atk + 'になった。');
            particles(nx, ny);
            sfx.pickup();
            render();
          } else {
            const gold = 100 + state.floor * 20;
            state.score += gold;
            log('宝箱💰から' + gold + 'ゴールド！');
            particles(nx, ny);
            sfx.pickup();
            render();
          }
        } else if (state.traps.some(p => p.x === nx && p.y === ny)) {
          state.traps = state.traps.filter(p => !(p.x === nx && p.y === ny));
          state.hp -= 2;
          log('罠✦を踏んだ！ 2ダメージ。');
          dmgNumber(nx, ny, '-2', 'hurt');
          sfx.trap();
          shakeBoard();
          render();
          if (state.hp <= 0) {
            state.hp = 0;
            render();
            gameOver();
            return true;
          }
        } else if (state.stairs && nx === state.stairs.x && ny === state.stairs.y) {
          if (!state.hasKey) {
            log('階段は鍵🔑がないと使えない。');
          } else {
            state.score += state.floor * 100;
            state.hp = Math.min(state.maxHp, state.hp + 2);
            sfx.stairs();
            const gen = startFloor(state.floor + 1);
            log(gen.bossFloor
              ? '地下' + state.floor + '階。ボスが鍵を持っている！'
              : '地下' + state.floor + '階へ降りた。HPが少し回復。');
            await floorBanner('地下 ' + state.floor + ' 階' + (gen.bossFloor ? ' 👑' : ''));
            return 'descended';
          }
        }
      }
    } else {
      log('様子をうかがった。');
    }
    return true;
  }

  async function takeTurn(dirName) {
    if (!state.playing || state.busy) return;
    state.busy = true;
    const result = await playerStep(dirName);
    if (!result) { state.busy = false; return; }
    if (result === 'descended' || !state.playing) { state.busy = false; return; }
    await sleep(170);
    enemyTurn();
    if (!state.playing) { state.busy = false; return; }
    if (!maybeLevelUp()) state.busy = false;
  }

  // 遠くのマスをタップしたら自動で経路移動（敵接近・被弾・到達で停止）
  async function autoMoveTo(tx, ty) {
    if (!state.playing || state.busy) return;
    if (state.walls.has(key(tx, ty))) return;
    state.busy = true;
    let guard = 0;
    while (state.playing && guard++ < 40) {
      if (state.player.x === tx && state.player.y === ty) break;
      const nearEnemy = state.enemies.some(e => manhattan(e, state.player) <= 2);
      if (nearEnemy && guard > 1) { log('敵が近いので止まった。'); break; }
      const blocked = blockedCells(null);
      const step = nextStep(state.walls, blocked, state.player, { x: tx, y: ty });
      if (!step) break;
      const dirName = step.x > state.player.x ? 'right'
        : step.x < state.player.x ? 'left'
        : step.y > state.player.y ? 'down' : 'up';
      const hpBefore = state.hp;
      const result = await playerStep(dirName);
      if (!result || result === 'descended' || !state.playing) break;
      await sleep(150);
      enemyTurn();
      if (!state.playing || state.hp < hpBefore) break;
      if (state.pendingLevelUps > 0) break;
    }
    if (state.playing && !maybeLevelUp()) state.busy = false;
    else if (!state.playing) state.busy = false;
  }

  /* --- 入力 --- */
  document.querySelectorAll('.dpad button').forEach(btn => {
    btn.addEventListener('click', () => takeTurn(btn.dataset.dir));
  });

  function boardCellFromEvent(event) {
    const rect = boardEl.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) / rect.width * SIZE);
    const y = Math.floor((event.clientY - rect.top) / rect.height * SIZE);
    return inBoard(x, y) ? { x, y } : null;
  }
  boardEl.addEventListener('click', event => {
    const cell = boardCellFromEvent(event);
    if (!cell) return;
    const dx = cell.x - state.player.x;
    const dy = cell.y - state.player.y;
    if (dx === 0 && dy === 0) return takeTurn('wait');
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      return takeTurn(dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up');
    }
    autoMoveTo(cell.x, cell.y);
  });

  let touchStart = null;
  boardEl.addEventListener('touchstart', event => {
    const t = event.changedTouches[0];
    touchStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  boardEl.addEventListener('touchend', event => {
    if (!touchStart) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    event.preventDefault();
    takeTurn(Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? 'right' : 'left')
      : (dy > 0 ? 'down' : 'up'));
  }, { passive: false });

  document.addEventListener('keydown', event => {
    const map = {
      ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
      w: 'up', s: 'down', a: 'left', d: 'right', ' ': 'wait',
    };
    const dir = map[event.key];
    if (dir && state.playing) {
      event.preventDefault();
      takeTurn(dir);
    }
  });

  $('#startBtn').addEventListener('click', startGame);
  $('#retryBtn').addEventListener('click', startGame);
  $('#restartBtn').addEventListener('click', startGame);
  $('#soundBtn').addEventListener('click', event => {
    state.sound = !state.sound;
    event.currentTarget.classList.toggle('off', !state.sound);
    if (state.sound) sfx.pickup();
  });

  showBest();
})();
