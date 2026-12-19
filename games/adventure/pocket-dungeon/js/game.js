(() => {
  'use strict';

  /* ---------- コアロジック（DOMなしでも検証できる形） ---------- */
  const SIZE = 8;
  const ENEMY_TYPES = {
    slime:  { name: 'スライム', glyph: '🦠', hp: 3, atk: 1, score: 30 },
    goblin: { name: 'ゴブリン', glyph: '👺', hp: 5, atk: 2, score: 60 },
    orc:    { name: 'オーク',   glyph: '👹', hp: 9, atk: 3, score: 120 },
  };
  const DIRS = {
    up:    { x: 0, y: -1 },
    down:  { x: 0, y: 1 },
    left:  { x: -1, y: 0 },
    right: { x: 1, y: 0 },
    wait:  { x: 0, y: 0 },
  };

  function key(x, y) { return x + ',' + y; }
  function inBoard(x, y) { return x >= 0 && y >= 0 && x < SIZE && y < SIZE; }
  function manhattan(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

  function reachable(walls, from, to) {
    const seen = new Set([key(from.x, from.y)]);
    const queue = [from];
    while (queue.length) {
      const cur = queue.shift();
      if (cur.x === to.x && cur.y === to.y) return true;
      for (const d of [DIRS.up, DIRS.down, DIRS.left, DIRS.right]) {
        const nx = cur.x + d.x, ny = cur.y + d.y;
        if (!inBoard(nx, ny) || walls.has(key(nx, ny)) || seen.has(key(nx, ny))) continue;
        seen.add(key(nx, ny));
        queue.push({ x: nx, y: ny });
      }
    }
    return false;
  }

  function enemyKindForFloor(floor, rand) {
    const r = rand();
    if (floor >= 6 && r < 0.3) return 'orc';
    if (floor >= 3 && r < 0.55) return 'goblin';
    return 'slime';
  }

  // 1フロア生成。鍵・階段・アイテムへ必ず到達できる配置だけを返す。
  function generateFloor(floor, rand = Math.random) {
    for (let attempt = 0; attempt < 200; attempt++) {
      const cells = [];
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) cells.push({ x, y });
      const shuffled = cells
        .map(c => [rand(), c]).sort((a, b) => a[0] - b[0]).map(pair => pair[1]);

      const playerStart = shuffled.pop();
      const far = shuffled.filter(c => manhattan(c, playerStart) >= 5);
      if (far.length < 2) continue;
      const stairs = far[0];
      const keyCell = far[1];
      const rest = shuffled.filter(c => c !== stairs && c !== keyCell);

      const wallCount = Math.min(8 + floor, 14);
      const walls = new Set(rest.slice(0, wallCount).map(c => key(c.x, c.y)));
      const free = rest.slice(wallCount);

      const targets = [stairs, keyCell];
      if (!targets.every(t => reachable(walls, playerStart, t))) continue;

      const enemyCount = Math.min(1 + floor, 7);
      const enemyCells = free.filter(c => manhattan(c, playerStart) >= 3).slice(0, enemyCount);
      if (enemyCells.length < enemyCount) continue;
      const used = new Set(enemyCells.map(c => key(c.x, c.y)));
      const itemCells = free.filter(c => !used.has(key(c.x, c.y)));

      const potionCount = floor % 3 === 0 ? 2 : 1;
      const potions = itemCells.slice(0, potionCount);
      const chest = itemCells[potionCount] || null;
      if (![...potions, chest].filter(Boolean).every(t => reachable(walls, playerStart, t))) continue;

      return {
        floor,
        walls,
        playerStart,
        stairs,
        keyCell,
        potions,
        chest,
        enemies: enemyCells.map(c => {
          const kind = enemyKindForFloor(floor, rand);
          const base = ENEMY_TYPES[kind];
          return { kind, x: c.x, y: c.y, hp: base.hp, maxHp: base.hp, atk: base.atk };
        }),
      };
    }
    throw new Error('floor generation failed');
  }

  globalThis.PocketDungeonCore = { SIZE, ENEMY_TYPES, DIRS, generateFloor, reachable };

  /* ---------- ここからDOM側 ---------- */
  if (typeof document === 'undefined') return;

  const store = globalThis.MiniGamePortalPlayerStore || null;
  const $ = s => document.querySelector(s);
  const boardEl = $('#board');
  const logEl = $('#log');

  const state = {
    playing: false,
    busy: false,
    floor: 1,
    hp: 10,
    maxHp: 10,
    atk: 2,
    score: 0,
    kills: 0,
    hasKey: false,
    player: { x: 0, y: 0 },
    walls: new Set(),
    stairs: null,
    keyCell: null,
    potions: [],
    chest: null,
    enemies: [],
    recorded: false,
    sound: true,
  };

  /* --- サウンド（Web Audio合成） --- */
  let audioCtx = null;
  function beep(freq, dur = 0.08, type = 'square', vol = 0.04) {
    if (!state.sound) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch (_) { /* 音が出なくてもゲームは続行 */ }
  }
  const sfx = {
    move:   () => beep(220, 0.05, 'triangle', 0.025),
    attack: () => beep(160, 0.09, 'sawtooth', 0.05),
    kill:   () => { beep(520, 0.08); setTimeout(() => beep(780, 0.1), 70); },
    hurt:   () => beep(110, 0.14, 'sawtooth', 0.06),
    pickup: () => { beep(660, 0.07); setTimeout(() => beep(990, 0.09), 60); },
    stairs: () => [392, 523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, 0.1), i * 80)),
    over:   () => [330, 262, 196, 131].forEach((f, i) => setTimeout(() => beep(f, 0.16, 'triangle', 0.05), i * 140)),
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

  function render(hitCell) {
    $('#hudFloor').textContent = state.floor;
    $('#hudHpText').textContent = state.hp + '/' + state.maxHp;
    $('#hpFill').style.width = Math.max(0, state.hp / state.maxHp * 100) + '%';
    $('#hudAtk').textContent = state.atk;
    $('#hudScore').textContent = state.score.toLocaleString();
    $('#hudKey').textContent = state.hasKey ? '🔑' : '—';

    let html = '';
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const classes = ['cell'];
        if ((x + y) % 2) classes.push('alt');
        let glyph = '';
        let pips = '';
        if (state.walls.has(key(x, y))) {
          classes.push('wall');
        } else if (state.player.x === x && state.player.y === y) {
          classes.push('player');
          glyph = '🧙';
        } else {
          const enemy = enemyAt(x, y);
          if (enemy) {
            glyph = ENEMY_TYPES[enemy.kind].glyph;
            pips = '<span class="hpPips">' +
              '<i></i>'.repeat(Math.min(enemy.hp, 9)) + '</span>';
          } else if (state.keyCell && state.keyCell.x === x && state.keyCell.y === y) {
            glyph = '🔑';
          } else if (state.stairs && state.stairs.x === x && state.stairs.y === y) {
            glyph = '🪜';
            if (!state.hasKey) classes.push('stairsLocked');
          } else if (state.potions.some(p => p.x === x && p.y === y)) {
            glyph = '🧪';
          } else if (state.chest && state.chest.x === x && state.chest.y === y) {
            glyph = '💰';
          }
        }
        if (hitCell && hitCell.x === x && hitCell.y === y) classes.push('hit');
        html += '<div class="' + classes.join(' ') + '" role="gridcell" data-x="' + x +
          '" data-y="' + y + '">' + glyph + pips + '</div>';
      }
    }
    boardEl.innerHTML = html;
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
    state.enemies = gen.enemies;
    state.hasKey = false;
    render();
  }

  function startGame() {
    state.playing = true;
    state.busy = false;
    state.hp = state.maxHp = 10;
    state.atk = 2;
    state.score = 0;
    state.kills = 0;
    state.recorded = false;
    $('#startScreen').classList.add('hidden');
    $('#overOverlay').classList.add('hidden');
    $('#gameScreen').classList.remove('hidden');
    startFloor(1);
    log('地下1階。鍵🔑を探そう。');
  }

  function gameOver() {
    state.playing = false;
    sfx.over();
    const best = bestRecords();
    const isBest = state.floor > best.floor || state.score > best.score;
    recordResult();
    $('#overText').textContent =
      '地下' + state.floor + '階で力尽きた。倒した敵は' + state.kills + '体。';
    $('#overFloor').textContent = state.floor + 'F';
    $('#overScore').textContent = state.score.toLocaleString();
    $('#overBest').textContent = isBest ? '★ ベスト記録更新！' : '';
    $('#overOverlay').classList.remove('hidden');
    showBest();
  }

  /* --- 敵のターン --- */
  function enemyTurn() {
    for (const enemy of state.enemies) {
      if (state.hp <= 0) break;
      if (manhattan(enemy, state.player) === 1) {
        if (Math.random() < 0.15) {
          log(ENEMY_TYPES[enemy.kind].name + 'の攻撃をかわした！');
        } else {
          state.hp -= enemy.atk;
          log(ENEMY_TYPES[enemy.kind].name + 'の攻撃！ ' + enemy.atk + 'ダメージ。');
          sfx.hurt();
          render(state.player);
        }
        continue;
      }
      // プレイヤーに近づく一歩（壁・他敵・階段・鍵のマスは避ける）
      const options = [DIRS.up, DIRS.down, DIRS.left, DIRS.right]
        .map(d => ({ x: enemy.x + d.x, y: enemy.y + d.y }))
        .filter(c => inBoard(c.x, c.y)
          && !state.walls.has(key(c.x, c.y))
          && !enemyAt(c.x, c.y)
          && !(c.x === state.player.x && c.y === state.player.y)
          && manhattan(c, state.player) < manhattan(enemy, state.player))
        .sort(() => Math.random() - 0.5);
      if (options.length) {
        enemy.x = options[0].x;
        enemy.y = options[0].y;
      }
    }
    render();
    if (state.hp <= 0) {
      state.hp = 0;
      render();
      gameOver();
    }
  }

  /* --- プレイヤーの1手 --- */
  function tryMove(dirName) {
    if (!state.playing || state.busy) return;
    const d = DIRS[dirName];
    if (!d) return;

    if (dirName !== 'wait') {
      const nx = state.player.x + d.x;
      const ny = state.player.y + d.y;
      if (!inBoard(nx, ny) || state.walls.has(key(nx, ny))) {
        log('壁に阻まれた。');
        return; // 壁への移動はターン消費なし
      }
      const enemy = enemyAt(nx, ny);
      if (enemy) {
        enemy.hp -= state.atk;
        sfx.attack();
        if (enemy.hp <= 0) {
          state.enemies = state.enemies.filter(e => e !== enemy);
          state.kills++;
          const gained = ENEMY_TYPES[enemy.kind].score;
          state.score += gained;
          log(ENEMY_TYPES[enemy.kind].name + 'を倒した！ +' + gained);
          sfx.kill();
        } else {
          log(ENEMY_TYPES[enemy.kind].name + 'に' + state.atk + 'ダメージ。');
        }
        render({ x: nx, y: ny });
      } else {
        state.player = { x: nx, y: ny };
        sfx.move();
        render();

        if (state.keyCell && nx === state.keyCell.x && ny === state.keyCell.y) {
          state.keyCell = null;
          state.hasKey = true;
          state.score += 50;
          log('鍵🔑を手に入れた！ 階段🪜へ向かおう。');
          sfx.pickup();
          render();
        } else if (state.potions.some(p => p.x === nx && p.y === ny)) {
          state.potions = state.potions.filter(p => !(p.x === nx && p.y === ny));
          const healed = Math.min(4, state.maxHp - state.hp);
          state.hp += healed;
          log('ポーション🧪でHPが' + healed + '回復した。');
          sfx.pickup();
          render();
        } else if (state.chest && nx === state.chest.x && ny === state.chest.y) {
          state.chest = null;
          if (Math.random() < 0.2) {
            state.atk++;
            log('宝箱💰から良い剣！ ATKが' + state.atk + 'になった。');
          } else {
            const gold = 100 + state.floor * 20;
            state.score += gold;
            log('宝箱💰から' + gold + 'ゴールド！');
          }
          sfx.pickup();
          render();
        } else if (state.stairs && nx === state.stairs.x && ny === state.stairs.y) {
          if (!state.hasKey) {
            log('階段は鍵🔑がないと使えない。');
          } else {
            state.score += state.floor * 100;
            state.hp = Math.min(state.maxHp, state.hp + 2);
            sfx.stairs();
            startFloor(state.floor + 1);
            log('地下' + state.floor + '階へ降りた。HPが少し回復。');
            return; // 降りた直後は敵ターンを挟まない
          }
        }
      }
    } else {
      log('様子をうかがった。');
    }

    state.busy = true;
    setTimeout(() => {
      enemyTurn();
      state.busy = false;
    }, 140);
  }

  /* --- 入力 --- */
  document.querySelectorAll('.dpad button').forEach(btn => {
    btn.addEventListener('click', () => tryMove(btn.dataset.dir));
  });

  boardEl.addEventListener('click', event => {
    const cell = event.target.closest('.cell');
    if (!cell) return;
    const dx = Number(cell.dataset.x) - state.player.x;
    const dy = Number(cell.dataset.y) - state.player.y;
    if (dx === 0 && dy === 0) return tryMove('wait');
    if (Math.abs(dx) + Math.abs(dy) !== 1) return;
    tryMove(dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up');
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
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return; // タップはclick側で処理
    event.preventDefault();
    tryMove(Math.abs(dx) > Math.abs(dy)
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
      tryMove(dir);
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
