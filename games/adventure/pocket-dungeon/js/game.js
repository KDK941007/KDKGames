(() => {
  'use strict';

  /* ---------- コアロジック（DOMなしでも検証できる形） ---------- */
  const MAP_W = 26;
  const MAP_H = 19;
  const VIEW = 9;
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
    upLeft:    { x: -1, y: -1 },
    upRight:   { x: 1, y: -1 },
    downLeft:  { x: -1, y: 1 },
    downRight: { x: 1, y: 1 },
    wait:  { x: 0, y: 0 },
  };
  const DIR_LIST = [DIRS.up, DIRS.down, DIRS.left, DIRS.right,
    DIRS.upLeft, DIRS.upRight, DIRS.downLeft, DIRS.downRight];
  function dirName(dx, dy) {
    for (const [name, d] of Object.entries(DIRS)) {
      if (d.x === dx && d.y === dy) return name;
    }
    return 'wait';
  }

  function key(x, y) { return x + ',' + y; }
  function inBoard(x, y) { return x >= 0 && y >= 0 && x < MAP_W && y < MAP_H; }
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

  const THEMES = [
    { id: 'stone', name: '石のダンジョン', hazard: null },
    { id: 'forest', name: '苔むす森', hazard: 'thorn' },
    { id: 'ice', name: '氷の洞窟', hazard: 'ice' },
    { id: 'lava', name: '溶岩窟', hazard: 'lava' },
    { id: 'abyss', name: '深淵', hazard: 'lava' },
  ];
  function themeForFloor(floor) {
    return THEMES[Math.min(Math.floor((floor - 1) / 5), THEMES.length - 1)];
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

  // 1フロア生成。部屋＋通路の広いマップ。鍵・階段・アイテムへ必ず到達できる。
  // 5の倍数階はボス階：鍵はボスが持ち、倒すと落とす。
  function generateFloor(floor, rand = Math.random) {
    const bossFloor = floor % 5 === 0;
    for (let attempt = 0; attempt < 300; attempt++) {
      const floors = new Set();
      const rooms = [];
      const roomTarget = 6 + Math.floor(rand() * 3);
      for (let i = 0; i < roomTarget * 12 && rooms.length < roomTarget; i++) {
        const w = 4 + Math.floor(rand() * 4);
        const h = 3 + Math.floor(rand() * 3);
        const x = 1 + Math.floor(rand() * (MAP_W - w - 2));
        const y = 1 + Math.floor(rand() * (MAP_H - h - 2));
        if (rooms.some(r => x < r.x + r.w + 1 && x + w + 1 > r.x &&
                            y < r.y + r.h + 1 && y + h + 1 > r.y)) continue;
        rooms.push({ x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) });
      }
      if (rooms.length < 4) continue;
      for (const r of rooms) {
        for (let y = r.y; y < r.y + r.h; y++) {
          for (let x = r.x; x < r.x + r.w; x++) floors.add(key(x, y));
        }
      }
      const carve = (x1, y1, x2, y2) => {
        let x = x1, y = y1;
        while (x !== x2) { floors.add(key(x, y)); x += Math.sign(x2 - x); }
        while (y !== y2) { floors.add(key(x, y)); y += Math.sign(y2 - y); }
        floors.add(key(x, y));
      };
      for (let i = 1; i < rooms.length; i++) {
        carve(rooms[i - 1].cx, rooms[i - 1].cy, rooms[i].cx, rooms[i].cy);
      }
      carve(rooms[rooms.length - 1].cx, rooms[rooms.length - 1].cy, rooms[0].cx, rooms[0].cy);

      const walls = new Set();
      for (let y = 0; y < MAP_H; y++) {
        for (let x = 0; x < MAP_W; x++) {
          if (!floors.has(key(x, y))) walls.add(key(x, y));
        }
      }
      const floorCells = [...floors].map(k => {
        const [x, y] = k.split(',').map(Number);
        return { x, y };
      });
      const shuffled = floorCells
        .map(c => [rand(), c]).sort((a, b) => a[0] - b[0]).map(pair => pair[1]);

      const playerStart = shuffled.pop();
      const far = shuffled.filter(c => manhattan(c, playerStart) >= 12);
      if (far.length < 2) continue;
      const stairs = far[0];
      const keyCell = bossFloor ? null : far[1];
      const rest = shuffled.filter(c => c !== stairs && c !== keyCell);
      if (![stairs, keyCell].filter(Boolean)
        .every(t2 => reachable(walls, playerStart, t2))) continue;

      const enemyCount = bossFloor ? 6 : Math.min(4 + floor, 11);
      const enemyCells = rest.filter(c => manhattan(c, playerStart) >= 6)
        .slice(0, enemyCount);
      if (enemyCells.length < enemyCount) continue;
      const used = new Set(enemyCells.map(c => key(c.x, c.y)));
      const itemCells = rest.filter(c => !used.has(key(c.x, c.y)));

      const potionCount = floor % 3 === 0 ? 2 : 1;
      const potions = itemCells.slice(0, potionCount);
      const chest = itemCells[potionCount] || null;
      const trapCount = floor >= 2 ? Math.min(2 + Math.floor(floor / 2), 6) : 0;
      const traps = itemCells.slice(potionCount + 1, potionCount + 1 + trapCount);
      const theme = themeForFloor(floor);
      const hazardCount = theme.hazard ? 5 : 0;
      const hazards = itemCells
        .slice(potionCount + 1 + trapCount, potionCount + 1 + trapCount + hazardCount)
        .map(c => ({ x: c.x, y: c.y, kind: theme.hazard }));
      const eventStart = potionCount + 1 + trapCount + hazardCount;
      const shrine = floor % 4 === 3 ? (itemCells[eventStart] || null) : null;
      const shop = floor % 4 === 2 ? (itemCells[eventStart] || null) : null;
      const hiddenTrapKinds = ['warp', 'sleep', 'mine', 'poisonArrow'];
      if (!bossFloor && floor >= 3) hiddenTrapKinds.push('pit');
      const hiddenTraps = itemCells
        .slice(eventStart + 8, eventStart + 8 + (floor >= 2 ? 3 : 0))
        .map(c => ({ x: c.x, y: c.y,
          kind: hiddenTrapKinds[Math.floor(rand() * hiddenTrapKinds.length)],
          revealed: false }));
      const floorItems = [];
      const itemKinds = ['herb', 'onigiri', 'scrollWarp', 'herb', 'scrollConfuse',
        'onigiri', 'scrollBlast', 'arrows', 'poisonHerb', 'antidote', 'eyedrop',
        'scrollIdentify', 'scrollUncurse', 'potSave', 'potFuse', 'potEnhance'];
      const itemCount = 4 + Math.floor(rand() * 3);
      for (let i = 0; i < itemCount; i++) {
        const cell = itemCells[eventStart + 1 + i];
        if (cell) floorItems.push({ x: cell.x, y: cell.y, kind: itemKinds[Math.floor(rand() * itemKinds.length)] });
      }

      const enemies = enemyCells.map((c, i) => {
        if (bossFloor && i === 0) return makeEnemy('boss', c.x, c.y, floor);
        return makeEnemy(enemyKindForFloor(floor, rand), c.x, c.y, floor);
      });

      return {
        floor, bossFloor, theme, walls, rooms, playerStart, stairs, keyCell,
        potions, chest, traps, hazards, shrine, shop, floorItems, enemies, hiddenTraps,
      };
    }
    throw new Error('floor generation failed');
  }

  globalThis.PocketDungeonCore = {
    MAP_W, MAP_H, VIEW, ENEMY_TYPES, DIRS, THEMES, themeForFloor, generateFloor, reachable, nextStep,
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
    player: '<img src="' + window.PD_ASSETS.playerIdle + '" alt="" draggable="false">',
    slime: '<img src="' + window.PD_ASSETS.slime + '" alt="" draggable="false">',
    goblin: '<img src="' + window.PD_ASSETS.goblin + '" alt="" draggable="false">',
    archer: '<img src="' + window.PD_ASSETS.archer + '" alt="" draggable="false">',
    orc: '<img src="' + window.PD_ASSETS.orc + '" alt="" draggable="false">',
    golem: '<img src="' + window.PD_ASSETS.golem + '" alt="" draggable="false">',
    mimic: '<img src="' + window.PD_ASSETS.mimic + '" alt="" draggable="false">',
    boss: '<img src="' + window.PD_ASSETS.boss + '" alt="" draggable="false">',
  };

  const ITEM_SVGS = {
    key: '<img src="' + window.PD_ASSETS.key + '" alt="" draggable="false">',
    stairs: '<img src="' + window.PD_ASSETS.stairs + '" alt="" draggable="false">',
    potion: '<img src="' + window.PD_ASSETS.potion + '" alt="" draggable="false">',
    chest: '<img src="' + window.PD_ASSETS.chest + '" alt="" draggable="false">',
    shrine: '<img src="' + window.PD_ASSETS.shrine + '" alt="" draggable="false">',
    shop: '<img src="' + window.PD_ASSETS.shop + '" alt="" draggable="false">',
    trap: '<img src="' + window.PD_ASSETS.trap + '" alt="" draggable="false">',
    lava: '<img src="' + window.PD_ASSETS.lava + '" alt="" draggable="false">',
    ice: '<img src="' + window.PD_ASSETS.ice + '" alt="" draggable="false">',
    thorn: '<img src="' + window.PD_ASSETS.thorn + '" alt="" draggable="false">',
    onigiri: '<img src="' + window.PD_ASSETS.onigiri + '" alt="" draggable="false">',
    herb: '<img src="' + window.PD_ASSETS.herb + '" alt="" draggable="false">',
    scroll: '<img src="' + window.PD_ASSETS.scroll + '" alt="" draggable="false">',
    arrows: '<img src="' + window.PD_ASSETS.arrows + '" alt="" draggable="false">',
  };

  const state = {
    playing: false, busy: false, floor: 1,
    hp: 10, maxHp: 10, atk: 2, level: 1, xp: 0, critRate: 0.1,
    score: 0, kills: 0, hasKey: false,
    player: { x: 0, y: 0 }, walls: new Set(), stairs: null, keyCell: null,
    potions: [], chest: null, traps: [], hazards: [], shrine: null, shop: null,
    enemies: [], recorded: false, sound: true, pendingLevelUps: 0,
    gold: 0, def: 0, poison: 0, difficulty: 'normal',
    equipment: { weapon: null, armor: null, ring: null },
    skills: { dash: 0, bomb: 0, heal: 0 },
    hunger: 100, turnCount: 0, inventory: [], floorItems: [], facing: 1,
    aliases: {}, identified: {}, sleepTurns: 0, trapsVisible: false, hiddenTraps: [],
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
  function viewOrigin() {
    return {
      x: Math.max(0, Math.min(state.player.x - Math.floor(VIEW / 2), MAP_W - VIEW)),
      y: Math.max(0, Math.min(state.player.y - Math.floor(VIEW / 2), MAP_H - VIEW)),
    };
  }
  function cellTransform(x, y) {
    const o = viewOrigin();
    return 'translate(' + (x - o.x) * 100 + '%,' + (y - o.y) * 100 + '%)';
  }

  function renderCells() {
    let html = '';
    const origin = viewOrigin();
    for (let vy = 0; vy < VIEW; vy++) {
      for (let vx = 0; vx < VIEW; vx++) {
        const x = origin.x + vx;
        const y = origin.y + vy;
        const classes = ['cell'];
        if ((x + y) % 2) classes.push('alt');
        let glyph = '';
        if (state.walls.has(key(x, y))) {
          classes.push('wall');
        } else if (state.keyCell && state.keyCell.x === x && state.keyCell.y === y) {
          glyph = ITEM_SVGS.key;
        } else if (state.stairs && state.stairs.x === x && state.stairs.y === y) {
          glyph = ITEM_SVGS.stairs;
          if (!state.hasKey) classes.push('stairsLocked');
        } else if (state.potions.some(p => p.x === x && p.y === y)) {
          glyph = ITEM_SVGS.potion;
        } else if (state.chest && state.chest.x === x && state.chest.y === y) {
          glyph = ITEM_SVGS.chest;
        } else if (state.hiddenTraps.some(h => h.x === x && h.y === y &&
          (h.revealed || state.trapsVisible))) {
          glyph = ITEM_SVGS.trap;
          classes.push('trapCell');
        } else if (state.traps.some(p => p.x === x && p.y === y)) {
          classes.push('trap');
          glyph = ITEM_SVGS.trap;
        } else if (state.shrine && state.shrine.x === x && state.shrine.y === y) {
          glyph = ITEM_SVGS.shrine;
        } else if (state.shop && state.shop.x === x && state.shop.y === y) {
          glyph = ITEM_SVGS.shop;
        } else if (state.floorItems.some(i => i.x === x && i.y === y)) {
          const item = state.floorItems.find(i => i.x === x && i.y === y);
          glyph = ITEM_SVGS[item.kind.startsWith('scroll') ? 'scroll' : item.kind];
        } else {
          const hazard = state.hazards.find(h => h.x === x && h.y === y);
          if (hazard) {
            classes.push('hazard-' + hazard.kind);
            glyph = ITEM_SVGS[hazard.kind];
          }
        }
        if (Math.hypot(x - state.player.x, y - state.player.y) > 4.6) classes.push('fog');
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
    const o = viewOrigin();
    el.style.display =
      (x >= o.x && x < o.x + VIEW && y >= o.y && y < o.y + VIEW) ? '' : 'none';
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
    boardEl.dataset.theme = themeForFloor(state.floor).id;
    const eq = state.equipment;
    $('#infoLine').textContent =
      '🍙' + state.hunger + '　🎒' + state.inventory.length + '/12　🪙' + state.gold + '　🛡DEF ' + state.def +
      '　🎯会心 ' + Math.round(state.critRate * 100) + '%' +
      '　EXP ' + state.xp + '/' + (4 + (state.level - 1) * 4) +
      (state.poison > 0 ? '　☠毒 ' + state.poison : '') +
      '　' + [eq.weapon?.name, eq.armor?.name, eq.ring?.name].filter(Boolean).join(' / ');
    document.querySelectorAll('.skillBtn').forEach(btn => {
      const cd = state.skills[btn.dataset.skill];
      btn.disabled = cd > 0 || !state.playing;
      btn.classList.toggle('ready', cd === 0 && state.playing);
      btn.querySelector('span').textContent = cd > 0 ? 'あと' + cd + 'ターン' : '使用可能';
    });
    const lo = viewOrigin();
    lightEl.style.setProperty('--px', (state.player.x - lo.x + 0.5) / VIEW * 100 + '%');
    lightEl.style.setProperty('--py', (state.player.y - lo.y + 0.5) / VIEW * 100 + '%');

    renderCells();
    const playerEl = upsertEntity('player', 'player', SPRITES.player, state.player.x, state.player.y);
    playerEl.style.setProperty('--flip', state.facing < 0 ? -1 : 1);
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
    const o = viewOrigin();
    el.style.left = (x - o.x) / VIEW * 100 + '%';
    el.style.top = (y - o.y) / VIEW * 100 + '%';
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 780);
  }
  function particles(x, y, color = '#ffd166') {
    for (let i = 0; i < 10; i++) {
      const el = document.createElement('div');
      el.className = 'particle';
      el.style.background = color;
      const o = viewOrigin();
      el.style.left = (x - o.x + 0.5) / VIEW * 100 + '%';
      el.style.top = (y - o.y + 0.5) / VIEW * 100 + '%';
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
    const dx = (to.x - from.x) / VIEW * 100;
    const dy = (to.y - from.y) / VIEW * 100;
    const o = viewOrigin();
    el.style.left = (from.x - o.x + 0.5) / VIEW * 100 + '%';
    el.style.top = (from.y - o.y + 0.5) / VIEW * 100 + '%';
    el.style.width = Math.hypot(dx, dy) + '%';
    el.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 240);
  }
  function lunge(id, dir) {
    const el = entityEls.get(id);
    if (!el) return;
    el.style.setProperty('--lx', dir.x * 52 + '%');
    el.style.setProperty('--ly', dir.y * 52 + '%');
    el.classList.remove('lunge');
    void el.offsetWidth;
    el.classList.add('lunge');
  }
  let playerFrameTimer = null;
  function setPlayerFrame(name) {
    const el = entityEls.get('player');
    const img = el && el.querySelector('img');
    if (img) img.src = window.PD_ASSETS[name];
  }
  function playerWalkAnim() {
    setPlayerFrame('playerWalk1');
    clearTimeout(playerFrameTimer);
    playerFrameTimer = setTimeout(() => setPlayerFrame('playerWalk2'), 110);
    setTimeout(() => setPlayerFrame('playerIdle'), 230);
  }
  function playerAttackAnim() {
    setPlayerFrame('playerAttack');
    clearTimeout(playerFrameTimer);
    playerFrameTimer = setTimeout(() => setPlayerFrame('playerIdle'), 280);
  }
  // 待機アニメ（2コマ）
  setInterval(() => {
    if (!state.playing || state.busy) return;
    const el = entityEls.get('player');
    const img = el && el.querySelector('img');
    if (!img) return;
    img.src = img.src === window.PD_ASSETS.playerIdle
      ? window.PD_ASSETS.playerWalk1 : window.PD_ASSETS.playerIdle;
  }, 520);
  function slashFx(x, y, dir) {
    const el = document.createElement('div');
    el.className = 'slashFx';
    const o = viewOrigin();
    el.style.left = (x - o.x) / VIEW * 100 + '%';
    el.style.top = (y - o.y) / VIEW * 100 + '%';
    el.style.setProperty('--rot',
      (Math.atan2(dir.y, dir.x) * 180 / Math.PI + 90) + 'deg');
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 260);
  }
  function knockback(id, dir) {
    const el = entityEls.get(id);
    if (!el) return;
    el.style.setProperty('--kx', dir.x * 26 + '%');
    el.style.setProperty('--ky', dir.y * 26 + '%');
    el.classList.remove('knock');
    void el.offsetWidth;
    el.classList.add('knock');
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
    state.hazards = gen.hazards;
    state.floorItems = gen.floorItems;
    state.hiddenTraps = gen.hiddenTraps || [];
    state.trapsVisible = false;
    state.shrine = gen.shrine;
    state.shop = gen.shop;
    state.enemies = gen.enemies;
    if (state.difficulty === 'easy') state.enemies.forEach(e => { e.atk = Math.max(1, e.atk - 1); });
    if (state.difficulty === 'hard') state.enemies.forEach(e => { e.hp += 2; e.maxHp += 2; });
    state.hasKey = false;
    clearEntities();
    render();
    return gen;
  }

  async function startGame(resumeSave = null) {
    state.playing = true;
    state.busy = true;
    const best = bestRecords();
    state.maxHp = 10 + (best.floor >= 5 ? 2 : 0);
    state.hp = state.maxHp;
    state.atk = 2 + (best.floor >= 10 ? 1 : 0);
    state.def = 0;
    state.level = 1;
    state.xp = 0;
    state.critRate = 0.1;
    state.score = 0;
    state.gold = best.floor >= 15 ? 100 : 0;
    state.kills = 0;
    state.poison = 0;
    state.equipment = { weapon: null, armor: null, ring: null };
    state.skills = { dash: 0, bomb: 0, heal: 0 };
    state.hunger = 100;
    state.turnCount = 0;
    state.inventory = [makeItem('herb'), makeItem('onigiri')];
    state.aliases = makeAliases();
    state.identified = {};
    state.sleepTurns = 0;
    state.recorded = false;
    state.pendingLevelUps = 0;
    let startAt = 1;
    if (resumeSave) {
      Object.assign(state, {
        hp: resumeSave.hp, maxHp: resumeSave.maxHp, atk: resumeSave.atk,
        def: resumeSave.def || 0, level: resumeSave.level, xp: resumeSave.xp,
        critRate: resumeSave.critRate, score: resumeSave.score,
        gold: resumeSave.gold || 0, kills: resumeSave.kills,
        difficulty: resumeSave.difficulty || 'normal',
        equipment: resumeSave.equipment || state.equipment,
        hunger: resumeSave.hunger ?? 100,
        inventory: (resumeSave.inventory || []).map(migrateItem),
        aliases: resumeSave.aliases || state.aliases,
        identified: resumeSave.identified || {},
      });
      // 旧セーブの装備（自動装備済み）を新形式の持ち物へ移行
      if (resumeSave.equipment && !resumeSave.inventory?.some(i => typeof i === 'object')) {
        for (const slot of ['weapon', 'armor', 'ring']) {
          const old = resumeSave.equipment[slot];
          if (old) state.inventory.push({ ...old, kind: 'equipment', slot,
            plus: 0, seals: [], cursed: false, equipped: true });
        }
      }
      startAt = resumeSave.floor;
    }
    $('#startScreen').classList.add('hidden');
    $('#overOverlay').classList.add('hidden');
    $('#levelOverlay').classList.add('hidden');
    $('#gameScreen').classList.remove('hidden');
    document.body.classList.add('playing');
    const gen = startFloor(startAt);
    log(resumeSave
      ? '地下' + startAt + '階から再開。鍵🔑を探そう。'
      : '地下1階。鍵🔑を探そう。');
    startBgm();
    saveRun();
    await floorBanner('地下 ' + startAt + ' 階' + (gen.bossFloor ? ' 👑' : ''));
    state.busy = false;
  }

  function gameOver() {
    state.playing = false;
    stopBgm();
    clearSave();
    vibrate([80, 60, 160]);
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
    refreshContinue();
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
    const critChoice = document.querySelector('[data-choice="crit"] span');
    if (critChoice) critChoice.textContent =
      '会心 ' + Math.round(state.critRate * 100) + '% → ' +
      Math.round((state.critRate + 0.12) * 100) + '%';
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

  /* --- 装備・イベント・セーブ・BGM (v10) --- */
  const EQUIPMENT_POOL = [
    { slot: 'weapon', name: '鉄の剣', atk: 1 },
    { slot: 'weapon', name: '騎士の剣', atk: 2 },
    { slot: 'weapon', name: '炎の剣', atk: 3 },
    { slot: 'armor', name: '革の鎧', def: 1 },
    { slot: 'armor', name: '鋼の鎧', def: 2 },
    { slot: 'ring', name: '会心の指輪', crit: 0.08 },
    { slot: 'ring', name: '生命の指輪', maxHp: 3 },
  ];
  function equipValue(item) {
    return (item.atk || 0) * 10 + (item.def || 0) * 10 +
      (item.crit || 0) * 100 + (item.maxHp || 0) * 3;
  }
  function applyEquipment(item, sign) {
    if (item.atk) state.atk += sign * (item.atk + (item.plus || 0));
    if (item.def) state.def += sign * (item.def + (item.plus || 0));
    if (item.seals && item.seals.includes('crit')) state.critRate += sign * 0.1;
    if (item.crit) state.critRate += sign * item.crit;
    if (item.maxHp) {
      state.maxHp += sign * item.maxHp;
      state.hp = Math.min(state.hp, state.maxHp);
    }
  }
  const SEALS = {
    fire: '炎', crit: '会心', guard: '守', poisonGuard: '毒無効', hunger: '満腹',
  };
  function makeEquipment() {
    const pool = EQUIPMENT_POOL.filter(item =>
      state.floor >= 6 || equipValue(item) <= 20);
    const base = pool[Math.floor(Math.random() * pool.length)];
    const seals = [];
    if (base.slot !== 'ring' && Math.random() < 0.35) {
      const candidates = base.slot === 'weapon'
        ? ['fire', 'crit'] : ['guard', 'poisonGuard', 'hunger'];
      seals.push(candidates[Math.floor(Math.random() * candidates.length)]);
    }
    return { ...base, kind: 'equipment', plus: Math.floor(Math.random() * 3),
      seals, cursed: Math.random() < 0.1, equipped: false };
  }
  function equipmentName(item) {
    const seals = item.seals && item.seals.length
      ? '【' + item.seals.map(s => SEALS[s]).join('・') + '】' : '';
    return item.name + (item.plus ? '+' + item.plus : '') + seals +
      (item.equipped ? '（装備中）' : '');
  }
  function gainEquipment() {
    const item = makeEquipment();
    if (state.inventory.length >= 12) {
      const gold = 40 + state.floor * 5;
      state.gold += gold;
      log('持ち物がいっぱい。「' + item.name + '」は売却して' + gold + 'ゴールド。');
    } else {
      state.inventory.push(item);
      log('装備「' + equipmentName(item) + '」を手に入れた！ 持ち物から装備できる。');
      particles(state.player.x, state.player.y, '#a5f3fc');
      sfx.pickup();
    }
    render();
  }
  function toggleEquip(index) {
    const item = state.inventory[index];
    if (!item || item.kind !== 'equipment') return false;
    if (item.equipped) {
      if (item.cursed) { log('呪われていて外せない！ 解呪の巻物が必要だ。'); return false; }
      applyEquipment(item, -1);
      item.equipped = false;
      state.equipment[item.slot] = null;
      log(equipmentName(item) + 'を外した。');
    } else {
      const current = state.inventory.find(i =>
        i.kind === 'equipment' && i.slot === item.slot && i.equipped);
      if (current) {
        if (current.cursed) { log('呪われた装備が外せない！'); return false; }
        applyEquipment(current, -1);
        current.equipped = false;
      }
      applyEquipment(item, 1);
      item.equipped = true;
      state.equipment[item.slot] = item;
      log(equipmentName(item) + 'を装備した！' +
        (item.cursed ? ' ……呪われている！ 外せなくなった。' : ''));
      sfx.pickup();
    }
    render();
    return true;
  }
  function equippedSeals() {
    const seals = new Set();
    for (const item of state.inventory) {
      if (item.kind === 'equipment' && item.equipped && item.seals) {
        item.seals.forEach(s => seals.add(s));
      }
    }
    return seals;
  }

  function showEvent(icon, title, text, choices) {
    return new Promise(resolve => {
      $('#eventIcon').textContent = icon;
      $('#eventTitle').textContent = title;
      $('#eventText').textContent = text;
      const box = $('#eventChoices');
      box.innerHTML = '';
      for (const choice of choices) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'choice';
        btn.innerHTML = '<b></b><span></span>';
        btn.querySelector('b').textContent = choice.label;
        btn.querySelector('span').textContent = choice.note || '';
        btn.disabled = !!choice.disabled;
        btn.addEventListener('click', () => {
          $('#eventOverlay').classList.add('hidden');
          resolve(choice.id);
        });
        box.appendChild(btn);
      }
      $('#eventOverlay').classList.remove('hidden');
    });
  }

  const SAVE_KEY = 'pocket_dungeon_save_v10';
  function saveRun() {
    if (!state.playing) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        floor: state.floor, hp: state.hp, maxHp: state.maxHp, atk: state.atk,
        def: state.def, level: state.level, xp: state.xp, critRate: state.critRate,
        score: state.score, gold: state.gold, kills: state.kills,
        difficulty: state.difficulty, equipment: state.equipment,
        hunger: state.hunger, inventory: state.inventory,
        aliases: state.aliases, identified: state.identified,
      }));
    } catch (_) { /* 保存できなくても続行 */ }
  }
  function loadRun() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); }
    catch (_) { return null; }
  }
  function clearSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch (_) { /* 同上 */ }
  }
  function refreshContinue() {
    const save = loadRun();
    const btn = $('#continueBtn');
    if (save && save.floor) {
      btn.textContent = '続きから再開（地下' + save.floor + '階・Lv' + save.level + '）';
      btn.classList.remove('hidden');
    } else {
      btn.classList.add('hidden');
    }
    const best = bestRecords();
    const bonuses = [];
    if (best.floor >= 5) bonuses.push('初期HP+2');
    if (best.floor >= 10) bonuses.push('初期ATK+1');
    if (best.floor >= 15) bonuses.push('初期ゴールド+100');
    $('#metaNote').textContent = bonuses.length
      ? '到達特典：' + bonuses.join(' / ') : '';
  }

  let bgmTimer = null;
  let bgmStep = 0;
  const BGM_NOTES = [220, 261.6, 329.6, 261.6, 196, 261.6, 293.7, 246.9];
  function startBgm() {
    stopBgm();
    bgmTimer = setInterval(() => {
      if (!state.playing || !state.sound) return;
      tone(BGM_NOTES[bgmStep % BGM_NOTES.length], 0.42, 'triangle', 0.016);
      if (bgmStep % 4 === 0) tone(BGM_NOTES[bgmStep % BGM_NOTES.length] / 2, 0.8, 'sine', 0.02);
      bgmStep++;
    }, 460);
  }
  function stopBgm() {
    if (bgmTimer) clearInterval(bgmTimer);
    bgmTimer = null;
  }
  function vibrate(pattern) {
    try { navigator.vibrate?.(pattern); } catch (_) { /* 非対応端末は無視 */ }
  }

  /* --- 戦闘 --- */
  function damagePlayer(amount, sourceName) {
    if (Math.random() < 0.12) {
      log(sourceName + 'の攻撃をかわした！');
      dmgNumber(state.player.x, state.player.y, 'MISS');
      return;
    }
    const reduced = Math.max(1, amount - state.def -
      (equippedSeals().has('guard') ? 1 : 0));
    state.hp -= reduced;
    log(sourceName + 'の攻撃！ ' + reduced + 'ダメージ。');
    dmgNumber(state.player.x, state.player.y, '-' + reduced, 'hurt');
    vibrate(60);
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
    state.gold += 5 + Math.floor(Math.random() * 10) + state.floor;
    gainXp(base.xp);
    vibrate(25);
    particles(enemy.x, enemy.y, enemy.kind === 'boss' ? '#f59e0b' : '#ffd166');
    sfx.kill();
    if (enemy.kind === 'boss') {
      state.keyCell = { x: enemy.x, y: enemy.y };
      log('ボスを倒した！ 鍵🔑を落とした。');
    } else {
      log(base.name + 'を倒した！ +' + base.score);
    }
    render();
    if (enemy.kind !== 'boss' && Math.random() < 0.1) gainEquipment();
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
    if (dx !== 0 && dy !== 0 && Math.abs(dx) !== Math.abs(dy)) return false;
    const dist = Math.max(Math.abs(dx), Math.abs(dy));
    if (dist < 2 || dist > 3) return false;
    const stepX = Math.sign(dx), stepY = Math.sign(dy);
    for (let i = 1; i < dist; i++) {
      if (state.walls.has(key(enemy.x + stepX * i, enemy.y + stepY * i))) return false;
    }
    return true;
  }

  function enemyTurn() {
    state.turnCount++;
    if (state.turnCount % (equippedSeals().has('hunger') ? 12 : 6) === 0) {
      if (state.hunger > 0) {
        state.hunger--;
        if (state.hunger === 20) log('お腹が空いてきた…。');
        if (state.hunger === 0) log('空腹で力が入らない！');
      } else {
        state.hp -= 1;
        log('空腹で1ダメージ。');
        dmgNumber(state.player.x, state.player.y, '🍙-1', 'hurt');
        if (state.hp <= 0) { state.hp = 0; render(); gameOver(); return; }
      }
    }
    for (const name of Object.keys(state.skills)) {
      if (state.skills[name] > 0) state.skills[name]--;
    }
    if (state.poison > 0) {
      state.poison--;
      state.hp -= 1;
      log('毒で1ダメージ。');
      dmgNumber(state.player.x, state.player.y, '☠-1', 'hurt');
      render();
      if (state.hp <= 0) { state.hp = 0; render(); gameOver(); return; }
    }
    for (const enemy of [...state.enemies]) {
      if (state.hp <= 0) break;
      const dist = Math.max(Math.abs(enemy.x - state.player.x),
        Math.abs(enemy.y - state.player.y));
      if (dist > 8 && !enemy.alert) continue;
      enemy.turnCount++;
      const base = ENEMY_TYPES[enemy.kind];
      if (enemy.confused > 0) {
        enemy.confused--;
        const options = DIR_LIST
          .map(d => ({ x: enemy.x + d.x, y: enemy.y + d.y }))
          .filter(c => inBoard(c.x, c.y) && !state.walls.has(key(c.x, c.y))
            && !enemyAt(c.x, c.y)
            && !(c.x === state.player.x && c.y === state.player.y));
        if (options.length) {
          const c = options[Math.floor(Math.random() * options.length)];
          enemy.x = c.x; enemy.y = c.y;
        }
        continue;
      }

      if (enemy.kind === 'archer' && archerCanShoot(enemy)) {
        arrowFx(enemy, state.player);
        sfx.shoot();
        damagePlayer(enemy.atk, base.name + 'の矢');
        continue;
      }
      if (Math.max(Math.abs(enemy.x - state.player.x), Math.abs(enemy.y - state.player.y)) === 1) {
        const dir = { x: state.player.x - enemy.x, y: state.player.y - enemy.y };
        lunge('e' + enemy.id, dir);
        slashFx(state.player.x, state.player.y, dir);
        knockback('player', dir);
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
      return;
    }
    saveRun();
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
        playerAttackAnim();
        if (d.x) state.facing = d.x;
        slashFx(nx, ny, d);
        knockback('e' + enemy.id, d);
        const crit = Math.random() < state.critRate;
        let dmg = state.atk * (crit ? 2 : 1);
        if (equippedSeals().has('fire')) dmg += 2;
        enemy.hp -= dmg; enemy.alert = true;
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
        if (d.x) state.facing = d.x;
        playerWalkAnim();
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
          } else if (Math.random() < 0.45) {
            gainEquipment();
          } else {
            const gold = 60 + state.floor * 15;
            state.score += gold;
            state.gold += gold;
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
        } else if (state.floorItems.some(i => i.x === nx && i.y === ny)) {
          const idx = state.floorItems.findIndex(i => i.x === nx && i.y === ny);
          const item = state.floorItems[idx];
          if (state.inventory.length >= 12) {
            log('持ち物がいっぱいで拾えない。');
          } else {
            state.floorItems.splice(idx, 1);
            const picked = makeItem(item.kind);
            state.inventory.push(picked);
            log(itemDisplayName(picked) + 'を拾った。');
            sfx.pickup();
          }
          render();
        } else if (state.hiddenTraps.some(h => h.x === nx && h.y === ny)) {
          const trap = state.hiddenTraps.find(h => h.x === nx && h.y === ny);
          state.hiddenTraps = state.hiddenTraps.filter(h => h !== trap);
          sfx.trap(); shakeBoard();
          if (trap.kind === 'warp') {
            const cells = [];
            for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
              if (!state.walls.has(key(x, y)) && !enemyAt(x, y)) cells.push({ x, y });
            }
            state.player = cells[Math.floor(Math.random() * cells.length)];
            clearEntities();
            log('ワープ罠！ 別の場所へ飛ばされた。');
          } else if (trap.kind === 'sleep') {
            state.sleepTurns = 3;
            log('眠り罠！ 眠ってしまった…（3ターン行動不能）');
          } else if (trap.kind === 'mine') {
            state.hp -= 8;
            log('地雷だ！ 爆発で8ダメージ。');
            dmgNumber(nx, ny, '-8', 'hurt');
            for (const e of state.enemies) {
              if (Math.max(Math.abs(e.x - nx), Math.abs(e.y - ny)) <= 1) e.hp -= 8;
            }
            state.enemies.filter(e => e.hp <= 0).forEach(e => killEnemy(e));
            if (state.hp <= 0) { state.hp = 0; render(); gameOver(); return true; }
          } else if (trap.kind === 'poisonArrow') {
            if (equippedSeals().has('poisonGuard')) log('毒矢罠！ しかし毒無効の印が防いだ。');
            else { state.poison = Math.max(state.poison, 4); log('毒矢罠！ 毒状態になった。'); }
          } else if (trap.kind === 'pit') {
            log('落とし穴！ 次の階へ落ちた…。');
            render();
            await sleep(400);
            startFloor(state.floor + 1);
            log('地下' + state.floor + '階。鍵🔑を探そう。');
            return true;
          }
          render();
        } else if (state.hazards.some(h => h.x === nx && h.y === ny)) {
          const hazard = state.hazards.find(h => h.x === nx && h.y === ny);
          if (hazard.kind === 'lava') {
            state.hp -= 2;
            log('溶岩🔥で2ダメージ！');
            dmgNumber(nx, ny, '-2', 'hurt');
            sfx.trap();
            shakeBoard();
            render();
            if (state.hp <= 0) { state.hp = 0; render(); gameOver(); return true; }
          } else if (hazard.kind === 'thorn') {
            if (equippedSeals().has('poisonGuard')) log('毒の棘🌿！ しかし毒無効の印が防いだ。');
            else { state.poison = Math.max(state.poison, 3); log('毒の棘🌿！ 毒状態になった。'); }
            sfx.trap();
            render();
          } else if (hazard.kind === 'ice') {
            const sx = nx + d.x, sy = ny + d.y;
            if (inBoard(sx, sy) && !state.walls.has(key(sx, sy)) && !enemyAt(sx, sy)) {
              state.player = { x: sx, y: sy };
              log('氷❄で滑った！');
              render();
            } else {
              log('氷❄の床だ。');
            }
          }
        } else if (state.shrine && nx === state.shrine.x && ny === state.shrine.y) {
          state.shrine = null;
          render();
          const choice = await showEvent('⛩️', '古い祠',
            '供え物をすれば力を授かるという。',
            [
              { id: 'atk', label: '⚔️ 力を授かる', note: 'HP-3 / ATK+1', disabled: state.hp <= 3 },
              { id: 'heal', label: '✚ 癒しを授かる', note: '全回復' },
              { id: 'leave', label: '立ち去る', note: '' },
            ]);
          if (choice === 'atk') {
            state.hp -= 3;
            state.atk++;
            log('祠の力でATKが' + state.atk + 'になった！');
            particles(nx, ny, '#c4b5fd');
            sfx.level();
          } else if (choice === 'heal') {
            state.hp = state.maxHp;
            state.poison = 0;
            log('祠の癒しで全回復した！');
            particles(nx, ny, '#7dffa8');
            sfx.pickup();
          } else {
            log('祠を後にした。');
          }
          render();
        } else if (state.shop && nx === state.shop.x && ny === state.shop.y) {
          render();
          const choice = await showEvent('🧑‍🌾', '行商人',
            '「掘り出し物があるよ」所持金 🪙' + state.gold,
            [
              { id: 'heal', label: '🧪 回復薬を買う', note: '🪙80 / 全回復', disabled: state.gold < 80 },
              { id: 'equip', label: '🎁 装備を買う', note: '🪙150 / ランダム', disabled: state.gold < 150 },
              { id: 'leave', label: '立ち去る', note: '' },
            ]);
          if (choice === 'heal') {
            state.gold -= 80;
            state.hp = state.maxHp;
            state.poison = 0;
            log('回復薬で全回復した！');
            sfx.pickup();
          } else if (choice === 'equip') {
            state.gold -= 150;
            gainEquipment();
          } else {
            log('行商人を後にした。');
          }
          render();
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
            saveRun();
            await floorBanner('地下 ' + state.floor + ' 階' + (gen.bossFloor ? ' 👑' : ''));
            log(themeForFloor(state.floor).name + '。' + logEl.textContent);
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
    if (state.sleepTurns > 0) {
      state.sleepTurns--;
      state.busy = true;
      log('眠っている…（残り' + state.sleepTurns + 'ターン）');
      render();
      await sleep(220);
      enemyTurn();
      if (!state.playing) { state.busy = false; return; }
      if (!maybeLevelUp()) state.busy = false;
      return;
    }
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

  /* --- 所持品 (シレン化フェーズ1+2) --- */
  const ITEM_DEFS = {
    herb: { name: '薬草', icon: 'herb', note: 'HPを15回復', unidentified: true },
    poisonHerb: { name: '毒草', icon: 'herb', note: '毒状態になる', unidentified: true },
    antidote: { name: '毒消し草', icon: 'herb', note: '毒を治す', unidentified: true },
    eyedrop: { name: '目薬草', icon: 'herb', note: 'この階の罠が見える', unidentified: true },
    onigiri: { name: 'おにぎり', icon: 'onigiri', note: '満腹度+50' },
    scrollWarp: { name: 'ワープの巻物', icon: 'scroll', note: 'フロアのどこかへ飛ぶ', unidentified: true },
    scrollConfuse: { name: '混乱の巻物', icon: 'scroll', note: '周囲の敵を混乱させる', unidentified: true },
    scrollBlast: { name: '爆発の巻物', icon: 'scroll', note: '周囲の敵に10ダメージ', unidentified: true },
    scrollIdentify: { name: '識別の巻物', icon: 'scroll', note: '持ち物すべての正体が分かる', unidentified: true },
    scrollUncurse: { name: '解呪の巻物', icon: 'scroll', note: '装備の呪いを解く', unidentified: true },
    arrows: { name: '矢の束', icon: 'arrows', note: '一番近い敵に6ダメージ' },
    potSave: { name: '保存の壺', icon: 'pot', note: 'アイテムを4つまで入れられる', pot: true },
    potFuse: { name: '合成の壺', icon: 'pot', note: '同種装備2つを合成する', pot: true },
    potEnhance: { name: '強化の壺', icon: 'pot', note: '入れた装備の+値が1上がる（1回で割れる）', pot: true },
  };
  const HERB_ALIASES = ['あかい草', 'くさい草', 'あまい草', 'にがい草', 'ひかる草', 'とげとげ草'];
  const SCROLL_ALIASES = ['あかい巻物', 'ぼろぼろの巻物', 'きんの巻物', 'ぬれた巻物', 'かたい巻物', 'うすい巻物'];
  function makeAliases() {
    const shuffle = arr => [...arr].sort(() => Math.random() - 0.5);
    const herbs = shuffle(HERB_ALIASES);
    const scrolls = shuffle(SCROLL_ALIASES);
    return {
      herb: herbs[0], poisonHerb: herbs[1], antidote: herbs[2], eyedrop: herbs[3],
      scrollWarp: scrolls[0], scrollConfuse: scrolls[1], scrollBlast: scrolls[2],
      scrollIdentify: scrolls[3], scrollUncurse: scrolls[4],
    };
  }
  function makeItem(kind) {
    if (ITEM_DEFS[kind] && ITEM_DEFS[kind].pot) return { kind, contents: [] };
    return { kind };
  }
  function migrateItem(item) {
    if (typeof item === 'string') return makeItem(item);
    return item;
  }
  function itemDisplayName(item) {
    if (item.kind === 'equipment') return equipmentName(item);
    const def = ITEM_DEFS[item.kind];
    if (!def) return item.kind;
    if (def.unidentified && !state.identified[item.kind]) {
      return state.aliases[item.kind] || def.name;
    }
    let name = def.name;
    if (def.pot) name += '（' + (item.contents ? item.contents.length : 0) + '個入り）';
    return name;
  }
  function itemNote(item) {
    if (item.kind === 'equipment') {
      const parts = [];
      if (item.atk) parts.push('ATK+' + (item.atk + (item.plus || 0)));
      if (item.def) parts.push('DEF+' + (item.def + (item.plus || 0)));
      if (item.crit) parts.push('会心+' + Math.round(item.crit * 100) + '%');
      if (item.maxHp) parts.push('最大HP+' + item.maxHp);
      if (item.seals && item.seals.length) {
        parts.push('印:' + item.seals.map(s => SEALS[s]).join('・'));
      }
      return parts.join(' ');
    }
    const def = ITEM_DEFS[item.kind];
    if (def.unidentified && !state.identified[item.kind]) return '正体不明';
    if (def.pot && item.contents && item.contents.length) {
      return item.contents.map(itemDisplayName).join('、');
    }
    return def.note;
  }
  function openInventory() {
    if (!state.playing || state.busy) return;
    const box = $('#inventoryList');
    box.innerHTML = '';
    if (!state.inventory.length) {
      box.innerHTML = '<p class="invEmpty">何も持っていない。</p>';
    }
    const hasPot = state.inventory.some(i => ITEM_DEFS[i.kind] && ITEM_DEFS[i.kind].pot);
    state.inventory.forEach((item, index) => {
      const def = ITEM_DEFS[item.kind];
      const row = document.createElement('div');
      row.className = 'invRow';
      const icon = item.kind === 'equipment'
        ? '<span class="invEmoji">' + (item.slot === 'weapon' ? '🗡' : item.slot === 'armor' ? '🛡' : '💍') + '</span>'
        : def.icon === 'pot' ? '<span class="invEmoji">🏺</span>'
        : ITEM_SVGS[def.icon];
      row.innerHTML = icon +
        '<span class="invTexts"><span class="invName"></span><span class="invNote"></span></span>' +
        '<span class="invBtns"></span>';
      row.querySelector('.invName').textContent = itemDisplayName(item);
      row.querySelector('.invNote').textContent = itemNote(item);
      const btns = row.querySelector('.invBtns');
      const addBtn = (label, fn) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'invBtn';
        btn.textContent = label;
        btn.addEventListener('click', fn);
        btns.appendChild(btn);
      };
      if (item.kind === 'equipment') {
        addBtn(item.equipped ? '外す' : '装備', () => {
          if (toggleEquip(index)) { closeInventory(); consumeTurnAfterItem(); }
          else openInventory();
        });
      } else if (def.pot) {
        if (item.contents && item.contents.length) {
          addBtn('出す', () => { takeFromPot(index); openInventory(); });
        }
      } else {
        addBtn('使う', () => useItem(index));
      }
      if (hasPot && !(def && def.pot) && !item.equipped) {
        addBtn('壺へ', () => { putIntoPot(index); openInventory(); });
      }
      box.appendChild(row);
    });
    $('#inventoryOverlay').classList.remove('hidden');
  }
  function closeInventory() {
    $('#inventoryOverlay').classList.add('hidden');
  }
  async function consumeTurnAfterItem() {
    state.busy = true;
    render();
    await sleep(160);
    enemyTurn();
    if (!state.playing) { state.busy = false; return; }
    if (!maybeLevelUp()) state.busy = false;
  }
  function putIntoPot(index) {
    const item = state.inventory[index];
    const potIndex = state.inventory.findIndex(i => {
      const def = ITEM_DEFS[i.kind];
      if (!def || !def.pot) return false;
      if (i.kind === 'potSave') return i.contents.length < 4;
      if (i.kind === 'potFuse') {
        return item.kind === 'equipment' && i.contents.length < 2 &&
          (i.contents.length === 0 || i.contents[0].slot === item.slot);
      }
      if (i.kind === 'potEnhance') return item.kind === 'equipment';
      return false;
    });
    if (potIndex < 0) { log('入れられる壺がない。'); return; }
    const pot = state.inventory[potIndex];
    state.inventory.splice(index, 1);
    if (pot.kind === 'potEnhance') {
      item.plus = Math.min(5, (item.plus || 0) + 1);
      log('強化の壺！ ' + equipmentName(item) + 'になった。壺は割れた。');
      state.inventory.splice(state.inventory.indexOf(pot), 1);
      state.inventory.push(item);
      sfx.level();
    } else if (pot.kind === 'potFuse') {
      pot.contents.push(item);
      log(itemDisplayName(item) + 'を合成の壺に入れた。');
      if (pot.contents.length === 2) {
        const [a, b] = pot.contents;
        const seals = [...new Set([...(a.seals || []), ...(b.seals || [])])];
        const fused = { ...a, plus: Math.min(5, (a.plus || 0) + (b.plus || 0) + 1),
          seals, cursed: false, equipped: false };
        pot.contents = [fused];
        log('合成成功！ ' + equipmentName(fused) + 'になった。');
        sfx.level();
      }
    } else {
      pot.contents.push(item);
      log(itemDisplayName(item) + 'を保存の壺に入れた。');
    }
    render();
  }
  function takeFromPot(index) {
    const pot = state.inventory[index];
    if (!pot.contents || !pot.contents.length) return;
    if (state.inventory.length >= 12) { log('持ち物がいっぱいで出せない。'); return; }
    const item = pot.contents.shift();
    state.inventory.push(item);
    log(itemDisplayName(item) + 'を壺から出した。');
    render();
  }
  async function useItem(index) {
    const item = state.inventory[index];
    if (!item || state.busy) return;
    const kind = item.kind;
    closeInventory();
    state.busy = true;
    let used = true;
    const wasUnidentified = ITEM_DEFS[kind] && ITEM_DEFS[kind].unidentified &&
      !state.identified[kind];
    if (kind === 'herb') {
      const healed = Math.min(15, state.maxHp - state.hp);
      state.hp += healed;
      dmgNumber(state.player.x, state.player.y, '+' + healed, 'heal');
      log('薬草を使った。HPが' + healed + '回復。');
      sfx.pickup();
    } else if (kind === 'poisonHerb') {
      if (equippedSeals().has('poisonGuard')) log('毒草だった！ しかし毒無効の印が防いだ。');
      else { state.poison = Math.max(state.poison, 5); log('毒草だった！ 毒状態になった…。'); }
      sfx.trap();
    } else if (kind === 'antidote') {
      state.poison = 0;
      log('毒消し草を使った。毒が治った。');
      sfx.pickup();
    } else if (kind === 'eyedrop') {
      state.trapsVisible = true;
      state.hiddenTraps.forEach(h => { h.revealed = true; });
      log('目薬草を使った。この階の罠が見えるようになった！');
      sfx.level();
    } else if (kind === 'onigiri') {
      state.hunger = Math.min(100, state.hunger + 50);
      log('おにぎりを食べた。満腹度' + state.hunger + '。');
      sfx.pickup();
    } else if (kind === 'scrollIdentify') {
      for (const k of Object.keys(ITEM_DEFS)) state.identified[k] = true;
      log('識別の巻物！ 持ち物すべての正体が分かった。');
      sfx.level();
    } else if (kind === 'scrollUncurse') {
      let count = 0;
      for (const i of state.inventory) {
        if (i.kind === 'equipment' && i.cursed) { i.cursed = false; count++; }
      }
      log('解呪の巻物！ ' + (count ? count + '個の呪いが解けた。' : '呪われた装備はなかった。'));
      sfx.level();
    } else if (kind === 'scrollWarp') {
      const cells = [];
      for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
        if (!state.walls.has(key(x, y)) && !enemyAt(x, y)) cells.push({ x, y });
      }
      const dest = cells[Math.floor(Math.random() * cells.length)];
      particles(state.player.x, state.player.y, '#c4b5fd');
      state.player = dest;
      clearEntities();
      log('ワープの巻物！ 別の場所へ飛んだ。');
      sfx.level();
    } else if (kind === 'scrollConfuse') {
      let count = 0;
      for (const enemy of state.enemies) {
        if (Math.max(Math.abs(enemy.x - state.player.x),
          Math.abs(enemy.y - state.player.y)) <= 4) {
          enemy.confused = 6; enemy.alert = true; count++;
        }
      }
      log('混乱の巻物！ ' + count + '体の敵が混乱した。');
      particles(state.player.x, state.player.y, '#f0abfc');
      sfx.level();
    } else if (kind === 'scrollBlast') {
      const targets = state.enemies.filter(e =>
        Math.max(Math.abs(e.x - state.player.x), Math.abs(e.y - state.player.y)) <= 2);
      shakeBoard(); noise(0.25, 0.1); vibrate(80);
      for (const enemy of targets) {
        enemy.hp -= 10; enemy.alert = true;
        dmgNumber(enemy.x, enemy.y, '10', 'crit');
        flashEntity('e' + enemy.id);
      }
      log('爆発の巻物！ 周囲の敵に10ダメージ。');
      await sleep(180);
      for (const enemy of targets.filter(e => e.hp <= 0)) killEnemy(enemy);
    } else if (kind === 'arrows') {
      const target = [...state.enemies]
        .sort((a, b) => manhattan(a, state.player) - manhattan(b, state.player))[0];
      if (!target) { log('矢の届く敵がいない。'); used = false; }
      else {
        arrowFx(state.player, target);
        target.hp -= 6; target.alert = true;
        dmgNumber(target.x, target.y, '6', 'crit');
        flashEntity('e' + target.id);
        log('矢を放った！ ' + ENEMY_TYPES[target.kind].name + 'に6ダメージ。');
        sfx.shoot();
        await sleep(160);
        if (target.hp <= 0) killEnemy(target);
      }
    }
    if (!used) { state.busy = false; return; }
    if (wasUnidentified) {
      state.identified[kind] = true;
      log('（' + state.aliases[kind] + 'の正体は' + ITEM_DEFS[kind].name + 'だった）');
    }
    state.inventory.splice(index, 1);
    render();
    await sleep(160);
    enemyTurn();
    if (!state.playing) { state.busy = false; return; }
    if (!maybeLevelUp()) state.busy = false;
  }

  /* --- スキル (v10) --- */
  const SKILL_COOLDOWN = { dash: 6, bomb: 8, heal: 14 };
  async function useSkill(name) {
    if (!state.playing || state.busy || state.skills[name] > 0) return;
    state.busy = true;
    let used = false;
    if (name === 'dash') {
      const target = [...state.enemies]
        .filter(e => manhattan(e, state.player) <= 3)
        .sort((a, b) => manhattan(a, state.player) - manhattan(b, state.player))[0];
      if (!target) {
        log('ダッシュ斬りの射程に敵がいない。');
      } else {
        const spots = DIR_LIST
          .map(d => ({ x: target.x + d.x, y: target.y + d.y }))
          .filter(c => inBoard(c.x, c.y) && !state.walls.has(key(c.x, c.y)) && !enemyAt(c.x, c.y));
        if (spots.length) {
          state.player = spots[0];
          render();
          await sleep(140);
        }
        const dmg = state.atk * 2;
        target.hp -= dmg; target.alert = true;
        dmgNumber(target.x, target.y, dmg + '!', 'crit');
        flashEntity('e' + target.id);
        sfx.crit();
        vibrate(40);
        log('ダッシュ斬り！ ' + ENEMY_TYPES[target.kind].name + 'に' + dmg + 'ダメージ。');
        if (target.hp <= 0) { await sleep(120); killEnemy(target); }
        used = true;
      }
    } else if (name === 'bomb') {
      const targets = state.enemies.filter(e => manhattan(e, state.player) <= 1);
      if (!targets.length) {
        log('爆弾の範囲に敵がいない。');
      } else {
        particles(state.player.x, state.player.y, '#fb923c');
        shakeBoard();
        noise(0.2, 0.09);
        vibrate(70);
        for (const enemy of targets) {
          enemy.hp -= 4; enemy.alert = true;
          dmgNumber(enemy.x, enemy.y, '4', 'crit');
          flashEntity('e' + enemy.id);
        }
        log('爆弾💣で周囲の敵に4ダメージ！');
        await sleep(160);
        for (const enemy of targets.filter(e => e.hp <= 0)) killEnemy(enemy);
        used = true;
      }
    } else if (name === 'heal') {
      if (state.hp >= state.maxHp && state.poison === 0) {
        log('HPは満タンだ。');
      } else {
        const healed = Math.ceil(state.maxHp * 0.4);
        state.hp = Math.min(state.maxHp, state.hp + healed);
        state.poison = 0;
        dmgNumber(state.player.x, state.player.y, '+' + healed, 'heal');
        particles(state.player.x, state.player.y, '#7dffa8');
        log('回復スキルでHPが' + healed + '回復した。');
        sfx.pickup();
        used = true;
      }
    }
    render();
    if (!used) { state.busy = false; return; }
    state.skills[name] = SKILL_COOLDOWN[name];
    render();
    await sleep(170);
    enemyTurn();
    if (!state.playing) { state.busy = false; return; }
    if (!maybeLevelUp()) state.busy = false;
  }
  document.querySelectorAll('.skillBtn').forEach(btn => {
    btn.addEventListener('click', () => useSkill(btn.dataset.skill));
  });

  /* --- 入力 --- */
  $('#waitBtn').addEventListener('click', () => takeTurn('wait'));
  document.querySelectorAll('.padOverlay button').forEach(btn => {
    btn.addEventListener('pointerdown', event => {
      event.preventDefault();
      event.stopPropagation();
      takeTurn(btn.dataset.dir);
    });
  });
  $('#inventoryBtn').addEventListener('click', openInventory);
  $('#inventoryCloseBtn').addEventListener('click', closeInventory);

  function boardCellFromEvent(event) {
    const rect = boardEl.getBoundingClientRect();
    const o = viewOrigin();
    const x = o.x + Math.floor((event.clientX - rect.left) / rect.width * VIEW);
    const y = o.y + Math.floor((event.clientY - rect.top) / rect.height * VIEW);
    return inBoard(x, y) ? { x, y } : null;
  }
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
    const angle = Math.atan2(dy, dx);
    const sector = Math.round(angle / (Math.PI / 4));
    const swipeDirs = ['right', 'downRight', 'down', 'downLeft',
      'left', 'upLeft', 'up', 'upRight'];
    takeTurn(swipeDirs[(sector + 8) % 8]);
  }, { passive: false });

  document.addEventListener('keydown', event => {
    const map = {
      ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
      w: 'up', s: 'down', a: 'left', d: 'right', ' ': 'wait',
      q: 'upLeft', e: 'upRight', z: 'downLeft', c: 'downRight',
    };
    const dir = map[event.key];
    if (dir && state.playing) {
      event.preventDefault();
      takeTurn(dir);
    }
  });

  document.querySelectorAll('.diffBtn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.difficulty = btn.dataset.diff;
      document.querySelectorAll('.diffBtn').forEach(b =>
        b.classList.toggle('selected', b === btn));
    });
  });
  $('#startBtn').addEventListener('click', () => startGame());
  $('#continueBtn').addEventListener('click', () => {
    const save = loadRun();
    if (save) startGame(save);
  });
  $('#retryBtn').addEventListener('click', () => startGame());
  $('#restartBtn').addEventListener('click', () => startGame());
  $('#soundBtn').addEventListener('click', event => {
    state.sound = !state.sound;
    event.currentTarget.classList.toggle('off', !state.sound);
    if (state.sound) sfx.pickup();
  });

  $('#heroImg').src = window.PD_ASSETS.playerIdle;
  showBest();
  refreshContinue();
})();
