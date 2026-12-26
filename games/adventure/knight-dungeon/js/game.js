'use strict';
/* 騎士と地下迷宮: 不思議のダンジョン系ローグライク */
(function () {
  const MAP_W = 38, MAP_H = 22, VIEW_X = 19, VIEW_Y = 9, MAX_FLOOR = 30;
  const DIRS = {
    up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
    left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
    upLeft: { x: -1, y: -1 }, upRight: { x: 1, y: -1 },
    downLeft: { x: -1, y: 1 }, downRight: { x: 1, y: 1 },
    wait: { x: 0, y: 0 },
  };
  const DIR_LIST = Object.values(DIRS).filter(d => d.x || d.y);
  const key = (x, y) => x + ',' + y;
  const inBoard = (x, y) => x >= 0 && x < MAP_W && y >= 0 && y < MAP_H;
  const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const cheby = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  // シード付き乱数: 日替わりダンジョンでは setSeed() してから生成すると
  // 同じ日・同じ階で毎回同じフロアになる（未設定時は通常の Math.random）
  let rngState = null;
  function setSeed(seed) {
    rngState = seed === null || seed === undefined ? null : (seed >>> 0) || 1;
  }
  function rng() {
    if (rngState === null) return Math.random();
    rngState = (rngState * 1664525 + 1013904223) >>> 0;  // LCG
    return rngState / 4294967296;
  }
  function seedFromString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  const rand = (n) => Math.floor(rng() * n);
  const pick = (arr) => arr[rand(arr.length)];

  const MONSTERS = {
    slime:    { name: 'スライム', hp: 6,  atk: 2, def: 0, xp: 2,  minFloor: 1, ability: 'split' },
    goblin:   { name: 'ゴブリン', hp: 9,  atk: 3, def: 0, xp: 3,  minFloor: 1 },
    bat:      { name: 'コウモリ', hp: 7,  atk: 3, def: 0, xp: 3,  minFloor: 2, ability: 'fast' },
    skeleton: { name: 'スケルトン', hp: 14, atk: 4, def: 1, xp: 5, minFloor: 3 },
    spider:   { name: '毒グモ', hp: 12, atk: 4, def: 0, xp: 6,  minFloor: 5, ability: 'poison' },
    thief:    { name: '盗賊', hp: 14, atk: 4, def: 0, xp: 8,  minFloor: 6, ability: 'steal' },
    orc:      { name: 'オーク', hp: 22, atk: 6, def: 1, xp: 9,  minFloor: 8 },
    ghost:    { name: 'ゴースト', hp: 16, atk: 5, def: 0, xp: 10, minFloor: 10, ability: 'phase' },
    mage:     { name: '闇魔導士', hp: 18, atk: 5, def: 0, xp: 12, minFloor: 12, ability: 'warp' },
    mimic:    { name: 'ミミック', hp: 16, atk: 7, def: 2, xp: 15, minFloor: 1 },
    golem:    { name: 'ゴーレム', hp: 40, atk: 8, def: 3, xp: 18, minFloor: 16, ability: 'slow' },
    dragon:   { name: 'ドラゴン', hp: 55, atk: 10, def: 2, xp: 30, minFloor: 22, ability: 'breath' },
    archer:   { name: '弓兵', hp: 15, atk: 5, def: 0, xp: 11, minFloor: 9, ability: 'shoot', sprite: 'thief' },
    bombGoblin:{ name: '爆弾ゴブリン', hp: 12, atk: 4, def: 0, xp: 10, minFloor: 11, ability: 'bomb', sprite: 'goblin' },
    kingSlime:{ name: 'キングスライム', hp: 38, atk: 7, def: 1, xp: 22, minFloor: 15, ability: 'split', sprite: 'slime' },
    devourer: { name: '屍食いカラス', hp: 14, atk: 5, def: 0, xp: 14, minFloor: 13, ability: 'devour', sprite: 'bat' },
    grandThief:{ name: '大盗賊', hp: 20, atk: 6, def: 1, xp: 16, minFloor: 14, ability: 'stealItem', sprite: 'thief' },
    guardian: { name: '宝玉の守護者', hp: 110, atk: 12, def: 3, xp: 100, minFloor: 30, ability: 'breath', sprite: 'guardian' },
  };
  let enemySeq = 0;
  // 難易度: easy/normal/hard。敵ステータスに反映（開始時に設定）
  let difficultyLevel = 'normal';
  function setDifficulty(level) {
    difficultyLevel = ['easy', 'normal', 'hard'].includes(level) ? level : 'normal';
  }
  function makeEnemy(kind, x, y, floor) {
    const base = MONSTERS[kind];
    const scale = Math.floor(floor / 6);
    // 深層（21階以降）はHPに上乗せ、26階以降はATK+1で歯ごたえを出す
    const deepHp = floor > 20 ? floor - 20 : 0;
    const hp = base.hp + scale * 3 + deepHp;
    // 序盤（1-5階）はATK-1（最低1）で理不尽な序盤死を減らす
    let atk = base.atk + Math.floor(floor / 8) + (floor >= 26 ? 1 : 0);
    if (floor <= 5 && kind !== 'guardian') atk = Math.max(1, atk - 1);
    let finalHp = hp, finalAtk = atk;
    if (difficultyLevel === 'easy') {
      finalHp = Math.max(1, Math.round(hp * 0.8));
      finalAtk = Math.max(1, atk - 1);
    } else if (difficultyLevel === 'hard') {
      finalHp = Math.round(hp * 1.25);
      finalAtk = atk + 1;
    }
    return {
      id: ++enemySeq, kind, x, y,
      hp: finalHp, maxHp: finalHp,
      atk: finalAtk, def: base.def,
      alert: false, confused: 0, sleep: 0, turnCount: 0, splitDone: false,
    };
  }
  function monsterKindForFloor(floor) {
    const pool = Object.keys(MONSTERS).filter(k =>
      k !== 'mimic' && k !== 'guardian' && MONSTERS[k].minFloor <= floor);
    return pick(pool);
  }

  function reachable(walls, from, to) {
    const seen = new Set([key(from.x, from.y)]);
    const queue = [from];
    while (queue.length) {
      const c = queue.shift();
      if (c.x === to.x && c.y === to.y) return true;
      for (const d of DIR_LIST) {
        const nx = c.x + d.x, ny = c.y + d.y;
        if (!inBoard(nx, ny) || walls.has(key(nx, ny)) || seen.has(key(nx, ny))) continue;
        seen.add(key(nx, ny));
        queue.push({ x: nx, y: ny });
      }
    }
    return false;
  }
  function nextStep(walls, blocked, from, to, canPhase) {
    const prev = new Map();
    const seen = new Set([key(from.x, from.y)]);
    const queue = [from];
    while (queue.length) {
      const c = queue.shift();
      if (c.x === to.x && c.y === to.y) {
        let cur = c;
        while (prev.has(key(cur.x, cur.y))) {
          const p = prev.get(key(cur.x, cur.y));
          if (p.x === from.x && p.y === from.y) return cur;
          cur = p;
        }
        return null;
      }
      for (const d of DIR_LIST) {
        const nx = c.x + d.x, ny = c.y + d.y;
        if (!inBoard(nx, ny) || seen.has(key(nx, ny))) continue;
        if (!canPhase && walls.has(key(nx, ny))) continue;
        if (!canPhase && d.x && d.y &&
            (walls.has(key(c.x + d.x, c.y)) || walls.has(key(c.x, c.y + d.y)))) {
          continue;  // 壁の角を斜めに抜けられない
        }
        if (blocked.has(key(nx, ny)) && !(nx === to.x && ny === to.y)) continue;
        seen.add(key(nx, ny));
        prev.set(key(nx, ny), c);
        queue.push({ x: nx, y: ny });
      }
    }
    return null;
  }

  const ITEM_KINDS = [
    'potionHeal', 'potionHeal', 'potionPoison', 'potionAntidote', 'bread', 'bread',
    'scrollWarp', 'scrollBlast', 'scrollIdentify', 'scrollReturn', 'scrollUncurse',
    'wandFire', 'wandSleep', 'wandWarp', 'bagSave', 'bagFuse', 'bagEnhance',
    'bagIdentify', 'bagUncurse', 'bagChange', 'bagBottomless',
    'equipment', 'equipment', 'arrows', 'potionPower', 'scrollConfuse', 'breadLarge',
    'scrollRecruit',
  ];

  function generateFloor(floor, endless) {
    for (let attempt = 0; attempt < 200; attempt++) {
      const walls = new Set();
      for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) walls.add(key(x, y));
      const rooms = [];
      // 形状パターン: 通常 / 大部屋 / 迷路寄り（小部屋多数＋通路多め）
      const shapeRoll = rng();
      const shape = shapeRoll < 0.18 ? 'bigRoom' :
        shapeRoll < 0.38 ? 'maze' : 'normal';
      if (shape === 'bigRoom') {
        const bw = 15 + rand(7), bh = 9 + rand(5);
        const bx = 1 + rand(Math.max(1, MAP_W - bw - 1));
        const by = 1 + rand(Math.max(1, MAP_H - bh - 1));
        rooms.push({ x: bx, y: by, w: bw, h: bh });
        for (let y = by; y < by + bh; y++) {
          for (let x = bx; x < bx + bw; x++) walls.delete(key(x, y));
        }
      }
      const roomCount = shape === 'maze' ? 9 + rand(3) :
        shape === 'bigRoom' ? 8 : 6 + rand(3);
      for (let i = 0; i < roomCount; i++) {
        const w = shape === 'maze' ? 3 + rand(3) : 4 + rand(4);
        const h = 3 + rand(3);
        const rx = 1 + rand(MAP_W - w - 1), ry = 1 + rand(MAP_H - h - 1);
        if (rooms.some(r => rx < r.x + r.w + 1 && rx + w + 1 > r.x &&
          ry < r.y + r.h + 1 && ry + h + 1 > r.y)) continue;
        rooms.push({ x: rx, y: ry, w, h });
        for (let y = ry; y < ry + h; y++) for (let x = rx; x < rx + w; x++) walls.delete(key(x, y));
      }
      if (rooms.length < (shape === 'bigRoom' ? 4 : 5)) continue;
      const centers = rooms.map(r => ({
        x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2),
      }));
      const carve = (a, b) => {
        let { x, y } = a;
        while (x !== b.x) { walls.delete(key(x, y)); x += Math.sign(b.x - x); }
        while (y !== b.y) { walls.delete(key(x, y)); y += Math.sign(b.y - y); }
        walls.delete(key(x, y));
      };
      for (let i = 1; i < centers.length; i++) carve(centers[i - 1], centers[i]);
      carve(centers[centers.length - 1], centers[0]);
      if (shape === 'maze') {
        // 迷路寄り: 追加の通路で分岐を増やす
        for (let i = 0; i < 4; i++) {
          carve(pick(centers), pick(centers));
        }
      }

      const floors = [];
      for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
        if (!walls.has(key(x, y))) floors.push({ x, y });
      }
      const shuffled = [...floors];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = rand(i + 1);
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      const playerStart = shuffled.pop();
      const far = shuffled.filter(c => manhattan(c, playerStart) >= 12);
      if (!far.length) continue;
      const gem = (floor === MAX_FLOOR && !endless) ? far[0] : null;
      const stairs = gem ? null : far[0];
      if (!reachable(walls, playerStart, far[0])) continue;
      const rest = shuffled.filter(c => c !== far[0]);
      const used = new Set([key(far[0].x, far[0].y), key(playerStart.x, playerStart.y)]);
      const take = (filter) => {
        const cell = rest.find(c => !used.has(key(c.x, c.y)) && (!filter || filter(c)));
        if (cell) used.add(key(cell.x, cell.y));
        return cell || null;
      };

      const isMonsterHouse = floor % 7 === 4;
      let isShop = floor % 5 === 3;
      const enemies = [];
      // 序盤（1-5階）は出現数を1体減らして緩和
      const enemyCount = floor <= 5
        ? 3 + Math.floor(floor / 2)
        : Math.min(4 + Math.floor(floor / 2), 12);
      for (let i = 0; i < enemyCount; i++) {
        const cell = take(c => manhattan(c, playerStart) >= 6);
        if (cell) enemies.push(makeEnemy(monsterKindForFloor(floor), cell.x, cell.y, floor));
      }
      if (isMonsterHouse) {
        const houseRooms = rooms.filter(r =>
          manhattan({ x: r.x, y: r.y }, playerStart) >= 8 &&
          !(playerStart.x >= r.x && playerStart.x < r.x + r.w &&
            playerStart.y >= r.y && playerStart.y < r.y + r.h));
        const room = pick(houseRooms) ||
          rooms.filter(r => !(playerStart.x >= r.x &&
            playerStart.x < r.x + r.w && playerStart.y >= r.y &&
            playerStart.y < r.y + r.h)).pop() || rooms[rooms.length - 1];
        for (let y = room.y; y < room.y + room.h; y++) {
          for (let x = room.x; x < room.x + room.w; x++) {
            if (enemies.length < 30 && rng() < 0.45 && !used.has(key(x, y)) &&
              cheby({ x, y }, playerStart) > 1) {
              used.add(key(x, y));
              const e = makeEnemy(monsterKindForFloor(floor), x, y, floor);
              e.alert = true;
              enemies.push(e);
            }
          }
        }
      }
      if (floor === MAX_FLOOR || (endless && floor % 10 === 0)) {
        const goal = far[0];
        const nearGoal = rest
          .filter(c => !used.has(key(c.x, c.y)) &&
            manhattan(c, playerStart) >= 8)
          .sort((a, b) => manhattan(a, goal) - manhattan(b, goal));
        const cell = nearGoal.find(c => manhattan(c, goal) <= 3) || nearGoal[0];
        if (cell) {
          used.add(key(cell.x, cell.y));
          const boss = makeEnemy('guardian', cell.x, cell.y, floor);
          boss.boss = true;
          enemies.push(boss);
        }
      }
      const floorItems = [];
      const itemCount = 5 + rand(3) + (isMonsterHouse ? 4 : 0);
      for (let i = 0; i < itemCount; i++) {
        const cell = take();
        if (cell) floorItems.push({ x: cell.x, y: cell.y, kind: pick(ITEM_KINDS) });
      }
      const shopItems = [];
      let shopkeeper = null;
      if (isShop) {
        const shopRoomCandidates = minW => rooms
          .filter(r => r.w >= minW && r.h >= 3 &&
            !(playerStart.x >= r.x && playerStart.x < r.x + r.w &&
              playerStart.y >= r.y && playerStart.y < r.y + r.h) &&
            !(far[0].x >= r.x && far[0].x < r.x + r.w &&
              far[0].y >= r.y && far[0].y < r.y + r.h))
          .sort((a, b) =>
            (manhattan({ x: b.x, y: b.y }, playerStart) >= 8) -
            (manhattan({ x: a.x, y: a.y }, playerStart) >= 8) || b.w - a.w);
        const room = shopRoomCandidates(5)[0] || shopRoomCandidates(3)[0];
        if (!room) isShop = false;  // 店を置けないフロアは店なし扱い
        if (room) {
          const cx = room.x + Math.floor(room.w / 2);
          const cy = room.y + Math.floor(room.h / 2);
          shopkeeper = { x: cx, y: cy };
          used.add(key(cx, cy));
          const around = DIR_LIST
            .map(d => ({ x: cx + d.x, y: cy + d.y }))
            .filter(c => c.x >= room.x && c.x < room.x + room.w &&
              c.y >= room.y && c.y < room.y + room.h);
          for (const c of around.slice(0, 6)) {
            used.add(key(c.x, c.y));
            let kind = pick(ITEM_KINDS);
            for (let retry = 0; retry < 5 &&
                shopItems.some(i => i.kind === kind); retry++) {
              kind = pick(ITEM_KINDS);
            }
            shopItems.push({
              x: c.x, y: c.y, kind,
              price: 50 + floor * 8 + rand(50),
            });
          }
          // 店主・商品マスに敵や床アイテムが重なっていたら取り除く
          const shopCells = new Set([key(cx, cy),
            ...shopItems.map(i => key(i.x, i.y))]);
          for (let i = enemies.length - 1; i >= 0; i--) {
            if (shopCells.has(key(enemies[i].x, enemies[i].y))) enemies.splice(i, 1);
          }
          for (let i = floorItems.length - 1; i >= 0; i--) {
            if (shopCells.has(key(floorItems[i].x, floorItems[i].y))) floorItems.splice(i, 1);
          }
          // 店には食料を必ず1つ置く（満腹度で詰まないように）
          if (shopItems.length &&
              !shopItems.some(i => i.kind === 'bread' || i.kind === 'breadLarge')) {
            shopItems[0].kind = 'bread';
          }
        }
      }
      const isFountain = !isShop && !isMonsterHouse && floor % 5 === 1 && floor > 1;
      const isAltar = !isShop && !isMonsterHouse && floor % 5 === 4;
      const fountain = isFountain ? take(c => manhattan(c, playerStart) >= 6) : null;
      const altar = isAltar ? take(c => manhattan(c, playerStart) >= 6) : null;
      const chest = take();
      const trapKinds = ['warp', 'sleep', 'mine', 'poisonArrow', 'pit', 'summon', 'spin'];
      const hiddenTraps = [];
      const trapCount = floor >= 2 ? 3 : 1;
      for (let i = 0; i < trapCount; i++) {
        const cell = take();
        if (cell) hiddenTraps.push({ x: cell.x, y: cell.y, kind: pick(trapKinds), revealed: false });
      }
      // 特殊地形: 草むら（隠れられる）と水路（満腹度回復・炎半減）。
      // 通行可能なので到達可能性は壊れない
      const terrain = [];
      const patchCount = 2 + rand(2);
      for (let i = 0; i < patchCount; i++) {
        const center = take(c => manhattan(c, playerStart) >= 4);
        if (!center) break;
        const kind = i % 2 === 0 ? 'grass' : 'water';
        terrain.push({ x: center.x, y: center.y, kind });
        for (const d of DIR_LIST) {
          const nx = center.x + d.x, ny = center.y + d.y;
          if (rng() < 0.55 && !walls.has(key(nx, ny)) &&
              !used.has(key(nx, ny)) &&
              !(nx === playerStart.x && ny === playerStart.y)) {
            used.add(key(nx, ny));
            terrain.push({ x: nx, y: ny, kind });
          }
        }
      }
      return {
        floor, walls, rooms, playerStart, stairs, gem, enemies,
        floorItems, shopItems, shopkeeper, fountain, altar, chest, hiddenTraps, isMonsterHouse, isShop,
        terrain, shape,
      };
    }
    throw new Error('floor generation failed');
  }

  globalThis.KnightDungeonCore = {
    MAP_W, MAP_H, VIEW_X, VIEW_Y, MAX_FLOOR, MONSTERS, DIRS,
    generateFloor, reachable, nextStep, setDifficulty, makeEnemy,
    setSeed, seedFromString,
  };

  if (typeof document === 'undefined') return;

  const store = globalThis.MiniGamePortalPlayerStore || null;
  const $ = s => document.querySelector(s);
  const boardEl = $('#board'), cellsEl = $('#cells'),
    entitiesEl = $('#entities'), fxEl = $('#fx'), lightEl = $('#light');
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const A = window.KD_ASSETS;
  const img = name => '<img src="' + A[name] + '" alt="" draggable="false">';

/* --- アイテム定義 --- */
const ITEM_DEFS = {
potionHeal: { name: '回復ポーション', icon: 'potion', note: 'HPを20回復', unidentified: true, flavor: '甘い香りがする。冒険者の命綱。'},
potionPoison: { name: '毒ポーション', icon: 'potion', note: '毒状態になる', unidentified: true, flavor: 'どす黒く濁っている。飲むな危険。'},
potionAntidote: { name: '解毒ポーション', icon: 'potion', note: '毒を治す', unidentified: true, flavor: '苦いが毒には効く。'},
bread: { name: 'パン', icon: 'bread', note: '満腹度+60', flavor: '焼きたての香ばしさ。腹が減っては戦はできぬ。'},
scrollWarp: { name: 'ワープの巻物', icon: 'scroll', note: '別の場所へ飛ぶ', unidentified: true, flavor: '読むと景色がぐにゃりと歪む。'},
scrollBlast: { name: '爆発の巻物', icon: 'scroll', note: '周囲の敵に15ダメージ', unidentified: true, flavor: '火薬の匂いがする巻物。'},
scrollIdentify: { name: '識別の巻物', icon: 'scroll', note: '持ち物すべての正体が分かる', unidentified: true, flavor: '真実を映す文字が刻まれている。'},
scrollReturn: { name: '帰還の巻物', icon: 'scroll', note: '持ち物を持って地上へ戻る', unidentified: true, flavor: '故郷の風の香りがする。'},
scrollUncurse: { name: '解呪の巻物', icon: 'scroll', note: '装備の呪いを解く', unidentified: true, flavor: '清らかな光を放つ文字。'},
wandFire: { name: '炎の杖', icon: 'wand', note: '向いた方向に炎を放ち12ダメージ', unidentified: true, wand: true, flavor: '先端がほのかに熱い。'},
wandSleep: { name: '眠りの杖', icon: 'wand', note: '向いた方向の敵を眠らせる', unidentified: true, wand: true, flavor: '振ると眠気を誘う鈴の音。'},
wandWarp: { name: 'ワープの杖', icon: 'wand', note: '向いた方向の敵を飛ばす', unidentified: true, wand: true, flavor: '空間の歪みを感じる杖。'},
arrows: { name: '矢の束', icon: 'arrows', note: '向いた方向に矢を放ち8ダメージ', flavor: '羽根の揃った上等な矢。'},
bagSave: { name: '保存の鞄', icon: 'bag', note: 'アイテムを4つまで入れられる', bag: true, flavor: '見た目より中が広い不思議な鞄。'},
bagFuse: { name: '合成の鞄', icon: 'bag', note: '同種装備2つを合成する（4回まで）', bag: true, uses: 4, flavor: '二つの装備が一つに溶け合う。'},
bagEnhance: { name: '強化の鞄', icon: 'bag', note: '入れた装備の+値が1上がる（3回まで）', bag: true, uses: 3, flavor: '入れた装備が輝きを増す。'},
bagIdentify: { name: '識別の鞄', icon: 'bag', note: '入れた物の正体が分かる（3つまで・5回まで）', bag: true, uses: 5, flavor: '中を覗くと正体が見える。'},
bagUncurse: { name: '解呪の鞄', icon: 'bag', note: '入れた装備の呪いを解く（2つまで・3回まで）', bag: true, uses: 3, flavor: '清らかな香りが漂う鞄。'},
potionPower: { name: '力のポーション', icon: 'potion', note: '基礎攻撃力+1', unidentified: true, flavor: '飲むと力がみなぎるという。'},
scrollConfuse: { name: '混乱の巻物', icon: 'scroll', note: '周囲の敵を混乱させる', unidentified: true, flavor: '読むと頭がくらくらする。'},
breadLarge: { name: '大きなパン', icon: 'bread', note: '満腹度が全回復', flavor: '顔ほどもある大きなパン。'},
scrollRecruit: { name: '勧誘の巻物', icon: 'scroll', note: '近くの敵1体を仲間にする（最大2体）', unidentified: true, flavor: '魔物の心に届く言葉が書かれている。'},
bagChange: { name: '変化の鞄', icon: 'bag', note: '入れた物が別の物に変化する（3つまで・3回まで）', bag: true, uses: 3, flavor: '中身がころころ姿を変える。'},
bagBottomless: { name: '底抜けの鞄', icon: 'bag', note: '入れた物がゴールドに変わる（5回まで）', bag: true, uses: 5, flavor: '底が見えない。落とした物は金になる。'},
};
/* 飛び道具の専用イラスト対応表。アイテムアイコンをそのまま飛ばさず、
   飛び道具ごとに専用スプライト（右向き基準、projectile()が回転）を使う。
   新しい飛び道具を追加するときはここに1行足すこと。 */
const PROJECTILE_ART = {
  arrows: 'arrowShot',       // 矢の束 → 一本の矢
  archerShot: 'arrowShot',   // 弓兵の矢
  wandFire: 'fireball',      // 炎の杖
  dragonBreath: 'fireball',  // ドラゴンのブレス
  wandSleep: 'orbSleep',     // 眠りの杖
  wandWarp: 'orbWarp',       // ワープの杖
};
/* モンスター歩行2フレーム目（移動のたびに切り替える） */
const WALK_SPRITES = {
  slime: 'slimeWalk2', goblin: 'goblinWalk2', bat: 'batWalk2',
  skeleton: 'skeletonWalk2', orc: 'orcWalk2', spider: 'spiderWalk2',
};
function walkSprite(creature) {
  const base = MONSTERS[creature.kind].sprite || creature.kind;
  if (creature._lx !== creature.x || creature._ly !== creature.y) {
    creature._lx = creature.x;
    creature._ly = creature.y;
    creature._wf = !creature._wf;
  }
  const frame2 = WALK_SPRITES[base];
  return creature._wf && frame2 && A[frame2] ? frame2 : base;
}
const SEALS = { fire: '炎', crit: '会心', triple: '三方向', guard: '守',
  poisonGuard: '毒無効', hunger: '満腹', evade: '見切り', reflect: '反射'};
const WEAPONS = [
{ name: '鉄の剣', atk: 2}, { name: '鋼の剣', atk: 3}, { name: '騎士の剣', atk: 4},
{ name: '銀の剣', atk: 5}, { name: '炎の剣', atk: 6}, { name: '竜殺しの剣', atk: 9},
];
const SHIELDS = [
{ name: '木の盾', def: 1}, { name: '革の盾', def: 2}, { name: '鉄の盾', def: 2},
{ name: '騎士の盾', def: 3}, { name: 'ミスリルの盾', def: 4}, { name: '竜鱗の盾', def: 5},
];
function makeAliases() {
const shuffle = arr => [...arr].sort(() => rng() - 0.5);
const potions = shuffle(['あかいポーション', 'あおいポーション', 'みどりのポーション', 'むらさきのポーション', 'きんのポーション']);
const scrolls = shuffle(['ぼろぼろの巻物', 'きんの巻物', 'ぬれた巻物', 'かたい巻物', 'うすい巻物', 'あかい巻物', 'うずまきの巻物', 'ひかる巻物']);
const wands = shuffle(['まがった杖', 'ほそい杖', 'かたい杖', 'ひかる杖']);
return {
potionHeal: potions[0], potionPoison: potions[1], potionAntidote: potions[2],
scrollWarp: scrolls[0], scrollBlast: scrolls[1], scrollIdentify: scrolls[2],
scrollReturn: scrolls[3], scrollUncurse: scrolls[4],
wandFire: wands[0], wandSleep: wands[1], wandWarp: wands[2],
potionPower: potions[4], scrollConfuse: scrolls[6], scrollRecruit: scrolls[7],
};
}
function makeEquipment(floor) {
const isWeapon = rng() < 0.5;
const pool = (isWeapon? WEAPONS: SHIELDS)
.filter((_, i) => floor >= i * 5);
const base = pick(pool);
const seals = [];
if (rng() < 0.35) {
seals.push(pick(isWeapon? ['fire', 'crit', 'triple']:
['guard', 'poisonGuard', 'hunger', 'evade', 'reflect']));
}
return {
kind: 'equipment', slot: isWeapon? 'weapon': 'shield',
name: base.name, atk: base.atk || 0, def: base.def || 0,
plus: rand(3), seals, cursed: rng() < 0.1, equipped: false,
};
}
function makeItem(kind, floor) {
if (kind === 'equipment') return makeEquipment(floor || 1);
const def = ITEM_DEFS[kind];
if (def && def.bag) return def.uses ? { kind, contents: [], uses: def.uses } : { kind, contents: []};
if (def && def.wand) return { kind, charges: 3 + rand(3)};
return { kind};
}
/* 床・店のアイテムは生成時に実体（item）を持たせ、描画・拾得・購入で
   同じ個体を使う（盾が剣の絵になる問題の防止）。旧セーブの kind のみの
   データはここで実体化して壊れないようにする。 */
/* 鞄の残り使用回数。保存の鞄（uses定義なし）は null=無制限。
   旧セーブで uses が無い鞄はデフォルト回数として扱う。 */
function bagUsesLeft(item) {
const def = ITEM_DEFS[item.kind];
if (!def || !def.bag || !def.uses) return null;
return Number.isFinite(item.uses) ? Math.max(0, Math.floor(item.uses)) : def.uses;
}
function materializeEntry(entry, floor) {
if (entry && !entry.item) entry.item = makeItem(entry.kind, floor || 1);
return entry;
}
function entryIcon(entry) {
const item = entry && entry.item;
if (item && item.kind === 'equipment') {
return item.slot === 'shield' ? 'shield' : 'sword';
}
const def = ITEM_DEFS[entry.kind];
return def ? def.icon : 'potion';
}
function equipmentName(item) {
const seals = item.seals && item.seals.length
? '': '';
return item.name + (item.plus? '+' + item.plus: '') + seals +
(item.equipped? '（装備中）': '');
}

/* --- 状態 --- */
const state = {
playing: false, busy: false, padEditing: false, floor: 1, walls: new Set(),
player: { x: 1, y: 1}, stairs: null, gem: null, enemies: [],
floorItems: [], shopItems: [], shopkeeper: null, fountain: null, altar: null,
    chest: null, hiddenTraps: [], isShopFloor: false, isHouseFloor: false,
hp: 15, maxHp: 15, baseAtk: 3, level: 1, xp: 0,
score: 0, gold: 0, kills: 0, hunger: 100, turnCount: 0,
poison: 0, sleepTurns: 0, inventory: [], facing: 1,
    faceDir: { x: 1, y: 0 }, faceMode: false, dashMode: false, diagLock: false,
aliases: {}, identified: {}, recorded: false, wanted: false, endless: false,
allies: [], terrain: [], difficulty: 'normal', tookDamage: false, onWater: false,
    special: 0, daily: null, historyRecorded: false,
};
const entityEls = new Map();

function equippedItem(slot) {
return state.inventory.find(i =>
i.kind === 'equipment' && i.slot === slot && i.equipped) || null;
}
function playerAtk() {
const w = equippedItem('weapon');
return state.baseAtk + (w? w.atk + w.plus + masteryBonus(w): 0);
}
function playerDef() {
const s = equippedItem('shield');
return s? s.def + s.plus: 0;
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
function itemDisplayName(item) {
if (item.kind === 'equipment') return equipmentName(item);
const def = ITEM_DEFS[item.kind];
if (!def) return item.kind;
if (def.unidentified &&!state.identified[item.kind]) {
return state.aliases[item.kind] || def.name;
}
let name = def.name;
if (def.bag) { const u = bagUsesLeft(item); name += '（' + (item.contents? item.contents.length: 0) + '個入り' + (u !== null ? '・残り' + u + '回' : '') + '）'; }
if (def.wand) name += '（残り' + item.charges + '回）';
return name;
}
const EQUIP_FLAVOR = {
'鉄の剣': '駆け出し騎士の相棒。', '鋼の剣': 'よく鍛えられた鋼の刃。',
'騎士の剣': '騎士団の紋章が刻まれている。', '銀の剣': '魔物を祓う銀の輝き。',
'炎の剣': '刃がほのかに熱を帯びる。', '竜殺しの剣': '竜の鱗をも断つ伝説の剣。',
'木の盾': '心許ないが無いよりマシ。', '革の盾': '軽くて扱いやすい。',
'鉄の盾': 'ずっしり重い鉄の守り。', '騎士の盾': '騎士団の誇り。',
'ミスリルの盾': '羽のように軽い秘銀の盾。', '竜鱗の盾': '竜の鱗で編まれた最強の盾。',
};
function masteryBonus(item) {
return item && item.kind === 'equipment' && item.slot === 'weapon'
? Math.min(3, Math.floor((item.mastery || 0) / 10)) : 0;
}
function itemNote(item) {
if (item.kind === 'equipment') {
const parts = [];
if (item.atk) parts.push('ATK+' + (item.atk + item.plus + masteryBonus(item)));
if (item.def) parts.push('DEF+' + (item.def + item.plus));
if (item.seals && item.seals.length) {
parts.push('印:' + item.seals.map(s => SEALS[s]).join('・'));
}
if (item.slot === 'weapon' && (item.mastery || 0) > 0) {
parts.push('熟練Lv' + masteryBonus(item) + '（' + item.mastery + '体）');
}
const note = parts.join(' ');
const fl = EQUIP_FLAVOR[item.name];
return fl ? note + '｜' + fl : note;
}
const def = ITEM_DEFS[item.kind];
if (!def) return '正体不明';
if (def.unidentified &&!state.identified[item.kind]) return '正体不明';
const usesLeft = bagUsesLeft(item);
const usesNote = usesLeft !== null ? '（残り' + usesLeft + '回）' : '';
if (def.bag && item.contents && item.contents.length) {
return item.contents.map(itemDisplayName).join('、') + usesNote;
}
return (def.flavor ? def.note + '｜' + def.flavor : def.note) + usesNote;
}

/* --- 町（倉庫・持ち出し） --- */
const TOWN_KEY = 'knight_dungeon_town_v1';
const SAVE_KEY = 'knight_dungeon_save_v1';
function loadTown() {
try {
const town = JSON.parse(localStorage.getItem(TOWN_KEY) || 'null');
if (town && typeof town === 'object') {
const validItem = i => i && typeof i === 'object' &&
  typeof i.kind === 'string' && (i.kind === 'equipment' || ITEM_DEFS[i.kind]);
const fixBagUses = i => {
  const d = ITEM_DEFS[i.kind];
  if (d && d.bag && d.uses) {
    i.uses = Number.isFinite(i.uses)
      ? Math.max(0, Math.min(d.uses, Math.floor(i.uses))) : d.uses;
  }
  if (Array.isArray(i.contents)) i.contents.forEach(fixBagUses);
  return i;
};
return {
  warehouse: Array.isArray(town.warehouse) ? town.warehouse.filter(validItem).map(fixBagUses) : [],
  carried: Array.isArray(town.carried) ? town.carried.filter(validItem).map(fixBagUses) : [],
  gold: Number.isFinite(town.gold) ? Math.max(0, town.gold) : 0,
};
}
} catch (_) { /* 続行 */}
return { warehouse: [], carried: [], gold: 0 };
}
function saveTown(town) {
try { localStorage.setItem(TOWN_KEY, JSON.stringify(town));} catch (_) { /* 続行 */}
}
function townItemName(item) {
const def = ITEM_DEFS[item.kind];
if (!def) return item.kind;
if (def.unidentified && item.alias) return item.alias;
if (def.unidentified && !item.identifiedInTown) {
return item.kind.startsWith('potion') ? '正体不明のポーション' :
item.kind.startsWith('scroll') ? '正体不明の巻物' : '正体不明の杖';
}
const u = bagUsesLeft(item);
return def.name + (u !== null ? '（残り' + u + '回）' : '');
}
// 持ち込みアイテムの識別状態を新しい冒険へ引き継ぐ（鞄の中身も含む）
function seedCarriedKnowledge(items) {
for (const item of items) {
const def = ITEM_DEFS[item.kind];
if (def && def.unidentified) {
if (item.identifiedInTown) state.identified[item.kind] = true;
else if (item.alias && !state.identified[item.kind]) state.aliases[item.kind] = item.alias;
}
if (item.contents) seedCarriedKnowledge(item.contents);
}
}
// 帰還時に識別状態をアイテムへ刻む（鞄の中身も含む）
function stampReturnedItem(item) {
if (item.kind === 'equipment') return { ...item, equipped: false };
const def = ITEM_DEFS[item.kind];
let out = item;
if (def && def.unidentified) {
out = state.identified[item.kind]
? { ...item, alias: null, identifiedInTown: true }
: { ...item, alias: state.aliases[item.kind], identifiedInTown: false };
}
if (out.contents) out = { ...out, contents: out.contents.map(stampReturnedItem) };
return out;
}
function sortTownItems(items) {
  return items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => {
      const ra = itemCategoryRank(a.item);
      const rb = itemCategoryRank(b.item);
      if (ra !== rb) return ra - rb;
      if (a.item.kind === 'equipment' && b.item.kind === 'equipment') {
        if (a.item.slot !== b.item.slot) return a.item.slot === 'weapon' ? -1 : 1;
        const pa = (a.item.atk || 0) + (a.item.def || 0) + (a.item.plus || 0);
        const pb = (b.item.atk || 0) + (b.item.def || 0) + (b.item.plus || 0);
        if (pa !== pb) return pb - pa;
      }
      const na = a.item.kind === 'equipment'
        ? equipmentName({ ...a.item, equipped: false }) : townItemName(a.item);
      const nb = b.item.kind === 'equipment'
        ? equipmentName({ ...b.item, equipped: false }) : townItemName(b.item);
      if (na !== nb) return na < nb ? -1 : 1;
      return a.i - b.i;
    })
    .map(e => e.item);
}
function renderTown() {
const town = loadTown();
const goldEl = $('#townGold');
if (goldEl) goldEl.textContent = '🪙 ' + (town.gold || 0);
const renderList = (el, items, emptyText, onTap) => {
el.innerHTML = '';
if (!items.length) {
el.innerHTML = '<span class="townEmpty">' + emptyText + '</span>';
return;
}
items.forEach((item, index) => {
const btn = document.createElement('button');
btn.type = 'button';
btn.className = 'townItem';
btn.textContent = item.kind === 'equipment'
? equipmentName({...item, equipped: false})
: townItemName(item);
btn.addEventListener('click', () => onTap(index));
el.appendChild(btn);
});
};
renderList($('#carriedList'), town.carried, 'なし（パンとポーションを持って出発）', (index) => {
const [item] = town.carried.splice(index, 1);
town.warehouse.push(item);
saveTown(town);
renderTown();
});
const countEl = $('#warehouseCount');
if (countEl) countEl.textContent = '（' + town.warehouse.length + '個）';
renderList($('#warehouseList'), town.warehouse, '空っぽ', (index) => {
if (town.carried.length >= 12) return;
const [item] = town.warehouse.splice(index, 1);
town.carried.push(item);
saveTown(town);
renderTown();
});
}

/* --- 記録 --- */
function bestRecords() {
const local = loadRecords();
let floor = local.deepest || 0;
let score = (local.history || []).reduce(
(m, h) => Math.max(m, Number(h.score) || 0), 0);
if (store && store.load) {
try {
const game = store.load().games['knight-dungeon'];
if (game) {
floor = Math.max(floor, store.recordValue(game, 'bestFloor'));
score = Math.max(score, store.recordValue(game, 'bestScore'));
}
} catch (_) { /* 続行 */}
}
return { floor, score };
}
function recordResult(cleared) {
if (state.recorded ||!store) return;
state.recorded = true;
try {
store.recordPlay('knight-dungeon', '騎士と地下迷宮', game => {
store.setRecord(game, 'bestFloor', '最高到達階',
Math.max(store.recordValue(game, 'bestFloor'),
loadRecords().deepest || 0, state.floor), 'number');
store.setRecord(game, 'bestScore', 'ベストスコア',
Math.max(store.recordValue(game, 'bestScore'), state.score), 'score');
store.setRecord(game, 'clears', 'クリア回数',
Math.max(store.recordValue(game, 'clears') + (cleared ? 1 : 0),
loadRecords().clears || 0), 'number');
});
} catch (_) { /* 続行 */}
}

/* --- 実績・記録 --- */
const RECORDS_KEY = 'knight_dungeon_records_v1';
function loadRecords() {
  try {
    const r = JSON.parse(localStorage.getItem(RECORDS_KEY) || 'null');
    if (r && typeof r === 'object') {
      const num = v => Number.isFinite(v) ? v : 0;
      const obj = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
      return { clears: num(r.clears), deepest: num(r.deepest),
        totalKills: num(r.totalKills), seen: obj(r.seen),
        endlessDeepest: num(r.endlessDeepest), titles: obj(r.titles),
        bossKills: num(r.bossKills), questClears: num(r.questClears),
        hardClears: num(r.hardClears), recruited: num(r.recruited),
        history: Array.isArray(r.history)
          ? r.history.filter(h => h && typeof h === 'object').map(h => ({
              date: String(h.date || ''), result: String(h.result || ''),
              floor: num(h.floor), score: num(h.score),
              mode: String(h.mode || ''), difficulty: String(h.difficulty || 'normal'),
            })) : [] };
    }
  } catch (_) { /* 続行 */ }
  return { clears: 0, deepest: 0, totalKills: 0, seen: {}, endlessDeepest: 0, titles: {}, bossKills: 0, questClears: 0, hardClears: 0, recruited: 0, history: [] };
}
function updateRecords(fn) {
  try {
    const r = loadRecords();
    fn(r);
    localStorage.setItem(RECORDS_KEY, JSON.stringify(r));
  } catch (_) { /* 続行 */ }
}
const seenKindsCache = new Set(Object.keys(loadRecords().seen));
function markSeen(kind) {
  if (seenKindsCache.has(kind)) return;
  seenKindsCache.add(kind);
  updateRecords(r => { r.seen[kind] = true; });
}
function recordsText() {
  const r = loadRecords();
  const seenCount = Object.keys(r.seen).length;
  return 'クリア ' + r.clears + '回　最深 地下' + r.deepest + '階　総撃破 ' +
    r.totalKills + '体　図鑑 ' + seenCount + '/' + Object.keys(MONSTERS).length + '種' +
    (r.endlessDeepest ? '　エンドレス最深 地下' + r.endlessDeepest + '階' : '');
}

/* --- 称号（実績） --- */
const ACHIEVEMENTS = [
  { id: 'firstClear', title: '宝玉の騎士', note: '初めてクリアする',
    check: r => r.clears >= 1 },
  { id: 'noDamage5', title: '無傷の探索者', note: 'ノーダメージで地下5階に到達',
    check: (r, s) => s && s.floor >= 5 && !s.tookDamage && s.playing },
  { id: 'kills1000', title: '魔物狩り', note: '累計1000体撃破',
    check: r => r.totalKills >= 1000 },
  { id: 'endless50', title: '深淵を覗く者', note: 'エンドレスで地下50階到達',
    check: r => r.endlessDeepest >= 50 },
  { id: 'bossKill', title: '守護者殺し', note: '宝玉の守護者を倒す',
    check: r => r.bossKills >= 1 },
  { id: 'ally', title: '魔物の友', note: '仲間モンスターを勧誘する',
    check: r => r.recruited >= 1 },
  { id: 'quest5', title: '依頼請負人', note: '依頼を5件達成する',
    check: r => r.questClears >= 5 },
  { id: 'hardClear', title: '真の騎士', note: '難易度きびしいでクリア',
    check: r => r.hardClears >= 1 },
  { id: 'dexAll', title: '魔物博士', note: '図鑑をコンプリート',
    check: r => Object.keys(r.seen).length >= Object.keys(MONSTERS).length },
];
function checkAchievements() {
  const r = loadRecords();
  for (const a of ACHIEVEMENTS) {
    if (!r.titles[a.id] && a.check(r, state)) {
      updateRecords(rec => { rec.titles[a.id] = true; });
      log('🏆 称号「' + a.title + '」を獲得！（' + a.note + '）');
      sfx.level();
      vibrate([40, 60, 40]);
    }
  }
}
function achievementsHtml() {
  const r = loadRecords();
  let html = ACHIEVEMENTS.map(a =>
    '<p>' + (r.titles[a.id] ? '🏆 <b>' + a.title + '</b>' : '🔒 ？？？') +
    '　<span style="opacity:.75">' + a.note + '</span></p>').join('');
  html += '<p style="margin-top:10px"><b>📜 冒険の記録（直近10件）</b></p>';
  if (!r.history.length) {
    html += '<p><span style="opacity:.75">まだ記録がない。</span></p>';
  } else {
    html += r.history.map(h =>
      '<p>' + h.date + '　' + h.result + '　地下' + h.floor + '階　' +
      h.score.toLocaleString() + '点　' + h.mode + '／' +
      (DIFFICULTY_LABEL[h.difficulty] || h.difficulty) + '</p>').join('');
  }
  return html;
}

/* --- 依頼クエスト --- */
const QUEST_KEY = 'knight_dungeon_quest_v1';
function drawQuest() {
  const type = pick(['floor', 'kills', 'bring']);
  let quest;
  if (type === 'floor') {
    const target = 5 + rand(21);
    quest = { type, target, progress: 0, rewardGold: target * 30,
      label: '地下' + target + '階まで到達せよ' };
  } else if (type === 'kills') {
    const target = 20 + rand(41);
    quest = { type, target, progress: 0, rewardGold: target * 12,
      label: '魔物を' + target + '体倒せ' };
  } else {
    const kind = pick(['potionHeal', 'scrollReturn', 'wandFire', 'breadLarge', 'arrows']);
    quest = { type, target: kind, progress: 0, rewardGold: 400,
      label: ITEM_DEFS[kind].name + 'を町へ持ち帰れ' };
  }
  quest.id = Date.now() + '-' + rand(100000);
  try { localStorage.setItem(QUEST_KEY, JSON.stringify(quest)); } catch (_) {}
  return quest;
}
function loadQuest() {
  try {
    const q = JSON.parse(localStorage.getItem(QUEST_KEY) || 'null');
    if (q && ['floor', 'kills', 'bring'].includes(q.type) && q.label &&
        Number.isFinite(q.rewardGold) &&
        (q.type === 'bring' ? ITEM_DEFS[q.target]
          : Number.isFinite(q.target) && Number.isFinite(q.progress))) return q;
  } catch (_) { /* 続行 */ }
  return drawQuest();
}
function saveQuest(q) {
  try { localStorage.setItem(QUEST_KEY, JSON.stringify(q)); } catch (_) {}
}
function questText() {
  const q = loadQuest();
  const prog = q.type === 'bring' ? '' :
    '（' + Math.min(q.progress, q.target) + '/' + q.target + '）';
  return '📜 依頼：' + q.label + prog + '　報酬 ' + q.rewardGold + 'G';
}
function completeQuest(q) {
  const town = loadTown();
  town.gold = (town.gold || 0) + q.rewardGold;
  town.warehouse.push(makeItem(pick(['potionHeal', 'breadLarge', 'scrollIdentify']), 1));
  saveTown(town);
  updateRecords(r => { r.questClears++; });
  log('📜 依頼達成！ 報酬' + q.rewardGold + 'ゴールドとアイテムを倉庫に受け取った。');
  sfx.level();
  drawQuest();
  checkAchievements();
  refreshStartScreen();
}
function questProgress(type, value) {
  const q = loadQuest();
  if (q.type !== type) return;
  if (type === 'floor') q.progress = Math.max(q.progress, value);
  else if (type === 'kills') q.progress += value;
  else if (type === 'bring') { if (value === q.target) { completeQuest(q); return; } }
  saveQuest(q);
  if ((type === 'floor' || type === 'kills') && q.progress >= q.target) {
    completeQuest(q);
  }
}

/* --- 難易度 --- */
const DIFFICULTY_KEY = 'knight_dungeon_difficulty';
const DIFFICULTY_LABEL = { easy: 'やさしい', normal: 'ふつう', hard: 'きびしい' };
function loadDifficulty() {
  try {
    const d = localStorage.getItem(DIFFICULTY_KEY);
    if (['easy', 'normal', 'hard'].includes(d)) return d;
  } catch (_) { /* 続行 */ }
  return 'normal';
}
function applyDifficulty(level) {
  state.difficulty = level;
  setDifficulty(level);
  try { localStorage.setItem(DIFFICULTY_KEY, level); } catch (_) {}
  document.querySelectorAll('.diffBtn').forEach(btn => {
    btn.classList.toggle('on', btn.dataset.diff === level);
  });
}

/* --- サウンド（簡易） --- */
let audioCtx = null, soundOn = true;
function beep(freq, dur, type) {
if (!soundOn) return;
try {
audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
if (audioCtx.state === 'suspended') audioCtx.resume();
const osc = audioCtx.createOscillator();
const gain = audioCtx.createGain();
osc.type = type || 'square';
osc.frequency.value = freq;
gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
osc.connect(gain).connect(audioCtx.destination);
osc.start();
osc.stop(audioCtx.currentTime + dur);
} catch (_) { /* 続行 */}
}
let bgmTimer = null, bgmStep = 0, bgmMode = 'normal';
const BGM_NOTES = {
  normal: [262, 330, 392, 330, 294, 349, 440, 349],
  shop: [392, 440, 494, 587, 494, 440, 392, 330],
  house: [196, 208, 196, 185, 196, 208, 233, 220],
  deep: [220, 233, 220, 196, 208, 185, 175, 196],
  boss: [165, 165, 196, 165, 147, 165, 220, 208],
};
// モードごとの間隔（ティック数）と音の長さ: 深層は遅く不穏に、ボスは速く
const BGM_TEMPO = { normal: 2, shop: 2, house: 2, deep: 3, boss: 1 };
let bgmTick = 0;
function setBgmMode(mode) {
  bgmMode = mode;
  if (bgmTimer) return;
  bgmTimer = setInterval(() => {
    if (!soundOn || !state.playing) return;
    bgmTick++;
    if (bgmTick % (BGM_TEMPO[bgmMode] || 2) !== 0) return;
    const notes = BGM_NOTES[bgmMode] || BGM_NOTES.normal;
    beep(notes[bgmStep % notes.length], bgmMode === 'boss' ? 0.16 : 0.34,
      bgmMode === 'boss' ? 'sawtooth' : 'triangle');
    bgmStep++;
  }, 180);
}
function updateBgm() {
  if (state.enemies.some(e => e.boss)) setBgmMode('boss');
  else if (state.isHouseFloor) setBgmMode('house');
  else if (state.isShopFloor) setBgmMode('shop');
  else if (state.floor >= 21) setBgmMode('deep');
  else setBgmMode('normal');
}
const sfx = {
move: () => beep(200 + Math.random() * 60, 0.05, 'triangle'),
coin: () => { beep(1568, 0.06); setTimeout(() => beep(2093, 0.1), 50); },
slash: () => beep(660, 0.08, 'sawtooth'),
hurt: () => beep(140, 0.15, 'sawtooth'),
pickup: () => { beep(880, 0.07); setTimeout(() => beep(1320, 0.09), 60);},
level: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.12), i * 90)),
trap: () => beep(90, 0.25, 'sawtooth'),
};
function vibrate(ms) { if (soundOn && navigator.vibrate) navigator.vibrate(ms); }

  /* --- 描画 --- */
  const logHistory = [];
  function log(text) {
    $('#logOverlay').textContent = text;
    $('#menuLog').textContent = text;
    logHistory.push(text);
    if (logHistory.length > 30) logHistory.shift();
    const histEl = $('#logHistory');
    if (histEl) {
      histEl.innerHTML = logHistory.slice().reverse()
        .map(line => '<div></div>').join('');
      [...histEl.children].forEach((el, i) => {
        el.textContent = logHistory[logHistory.length - 1 - i];
      });
    }
  }
  function viewOrigin() {
    return {
      x: Math.max(0, Math.min(MAP_W - VIEW_X, state.player.x - Math.floor(VIEW_X / 2))),
      y: Math.max(0, Math.min(MAP_H - VIEW_Y, state.player.y - Math.floor(VIEW_Y / 2))),
    };
  }
  function cellTransform(x, y) {
    const o = viewOrigin();
    return 'translate(' + (x - o.x) * 100 + '%,' + (y - o.y) * 100 + '%)';
  }
  function terrainAt(x, y) {
    const cell = (state.terrain || []).find(c => c.x === x && c.y === y);
    return cell ? cell.kind : null;
  }
  function allyAt(x, y) {
    return (state.allies || []).find(a => a.x === x && a.y === y) || null;
  }
  function enemyAt(x, y) {
    return state.enemies.find(e => e.x === x && e.y === y) || null;
  }
  // ワープ先候補: 壁・敵・仲間・プレイヤー・階段・宝玉のマスを避ける
  function warpCells() {
    const cells = [];
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      if (state.walls.has(key(x, y)) || enemyAt(x, y) || allyAt(x, y)) continue;
      if (x === state.player.x && y === state.player.y) continue;
      if (state.stairs && x === state.stairs.x && y === state.stairs.y) continue;
      if (state.gem && x === state.gem.x && y === state.gem.y) continue;
      cells.push({ x, y });
    }
    return cells;
  }
  function clearEntities() {
    entityEls.forEach(el => el.remove());
    entityEls.clear();
  }
  function upsertEntity(id, cls, html, x, y, hpRatio) {
    let el = entityEls.get(id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'entity ' + cls;
      el.innerHTML = '<span class="sprite">' + html + '</span>' +
        '<span class="hpBarMini"><i></i></span>';
      entitiesEl.appendChild(el);
      entityEls.set(id, el);
      el.dataset.html = html;
    } else if (el.dataset.html !== html) {
      el.querySelector('.sprite').innerHTML = html;
      el.dataset.html = html;
    }
    el.style.transform = cellTransform(x, y);
    const o = viewOrigin();
    el.style.display =
      (x >= o.x && x < o.x + VIEW_X && y >= o.y && y < o.y + VIEW_Y) ? '' : 'none';
    if (hpRatio !== undefined) {
      const bar = el.querySelector('.hpBarMini i');
      if (bar) bar.style.width = Math.max(0, hpRatio * 100) + '%';
    }
    return el;
  }
  function drawMinimap() {
    const cv = $('#minimap');
    if (!cv || !state.explored || !cv.getContext) return;
    const o = viewOrigin();
    for (let y = o.y; y < o.y + VIEW_Y; y++) {
      for (let x = o.x; x < o.x + VIEW_X; x++) {
        if (inBoard(x, y)) state.explored.add(key(x, y));
      }
    }
    const ctx = cv.getContext('2d');
    const cw = cv.width / MAP_W, ch = cv.height / MAP_H;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = 'rgba(90,110,200,.55)';
    state.explored.forEach(k => {
      const [x, y] = k.split(',').map(Number);
      if (!state.walls.has(k)) ctx.fillRect(x * cw, y * ch, cw, ch);
    });
    const dot = (x, y, color, s) => {
      if (!state.explored.has(key(x, y))) return;
      ctx.fillStyle = color;
      ctx.fillRect(x * cw - s / 2 + cw / 2, y * ch - s / 2 + ch / 2, s, s);
    };
    state.floorItems.forEach(i => dot(i.x, i.y, '#67e8f9', 3));
    // 施設は色で区別: 階段=黄 宝玉=水色 宝箱=橙 店=桃 泉=青緑 祭壇=紫
    if (state.stairs) dot(state.stairs.x, state.stairs.y, '#ffd166', 5);
    if (state.gem) dot(state.gem.x, state.gem.y, '#7dd3fc', 6);
    if (state.chest) dot(state.chest.x, state.chest.y, '#f59e0b', 4);
    state.shopItems.forEach(i => dot(i.x, i.y, '#f9a8d4', 3));
    if (state.shopkeeper) dot(state.shopkeeper.x, state.shopkeeper.y, '#ec4899', 5);
    if (state.fountain) dot(state.fountain.x, state.fountain.y, '#2dd4bf', 5);
    if (state.altar) dot(state.altar.x, state.altar.y, '#c084fc', 5);
    state.enemies.forEach(e => {
      if (e.boss) dot(e.x, e.y, '#ef4444', 6);
      else if (e.alert) dot(e.x, e.y, '#ff5d73', 3);
    });
    dot(state.player.x, state.player.y, '#ffffff', 4);
  }
  function updateFootItem() {
    const el = $('#footItem');
    if (!el) return;
    const px = state.player.x, py = state.player.y;
    let text = '';
    if (state.gem && state.gem.x === px && state.gem.y === py) text = '💎 足元：宝玉！';
    else if (state.stairs && state.stairs.x === px && state.stairs.y === py) {
      text = '🪜 足元：階段（次の階へ）';
    } else if (state.chest && state.chest.x === px && state.chest.y === py) {
      text = '🎁 足元：宝箱';
    } else if (state.fountain && state.fountain.x === px && state.fountain.y === py) {
      text = '⛲ 足元：泉';
    } else if (state.altar && state.altar.x === px && state.altar.y === py) {
      text = '🗿 足元：祭壇';
    } else if (state.shopkeeper && state.shopkeeper.x === px &&
        state.shopkeeper.y === py) {
      text = '🏪 足元：店主';
    } else {
      const shop = state.shopItems.find(i => i.x === px && i.y === py);
      const floorItem = state.floorItems.find(i => i.x === px && i.y === py);
      if (shop) {
        text = '🏪 足元：' + itemDisplayName(materializeEntry(shop, state.floor).item) +
          '（' + shop.price + 'G）';
      } else if (floorItem) {
        text = '👣 足元：' +
          itemDisplayName(materializeEntry(floorItem, state.floor).item) +
          (state.inventory.length >= 12 ? '（持ち物いっぱいで拾えない）' : '');
      }
    }
    if (!text) {
      const terrain = terrainAt(px, py);
      if (terrain === 'grass') text = '🌿 足元：草むら（敵に見つかりにくい）';
      else if (terrain === 'water') text = '💧 足元：水路（満腹度回復・炎半減）';
    }
    el.textContent = text;
    el.classList.toggle('hidden', !text);
  }
  function render() {
    boardEl.dataset.depth = state.floor <= 10 ? '1' : state.floor <= 20 ? '2' : '3';
    $('#hudFloor').textContent = state.floor;
    $('#hudHpText').textContent = state.hp + '/' + state.maxHp;
    $('#hpFill').style.width = Math.max(0, state.hp / state.maxHp * 100) + '%';
    $('#hudHungerText').textContent = state.hunger;
    const hungerFill = $('#hungerFill');
    hungerFill.style.width = Math.max(0, state.hunger) + '%';
    hungerFill.style.background = state.hunger <= 20 ? '#ff5d73' : '#f5a623';
    drawMinimap();
    const specialFill = $('#specialFill');
    if (specialFill) {
      specialFill.style.width = Math.min(100, state.special || 0) + '%';
      $('#hudSpecialText').textContent = Math.min(100, state.special || 0);
    }
    const specialBtn = $('#specialBtn');
    if (specialBtn) {
      specialBtn.classList.toggle('ready', (state.special || 0) >= 100);
    }
    $('#hudLevel').textContent = state.level;
    $('#hudAtk').textContent = playerAtk();
    $('#hudScore').textContent = state.score.toLocaleString();
    $('#hudGold').textContent = state.gold;
    $('#infoLine').textContent =
      '🍞' + state.hunger + '　🎒' + state.inventory.length + '/12' +
      '　🛡DEF ' + playerDef() + '　EXP ' + state.xp + '/' + (6 + (state.level - 1) * 6) +
      (state.poison > 0 ? '　☠毒' : '') + (state.sleepTurns > 0 ? '　💤睡眠' : '');
    updateFootItem();

    const o = viewOrigin();
    if (render.lastOrigin &&
        (render.lastOrigin.x !== o.x || render.lastOrigin.y !== o.y)) {
      entitiesEl.classList.add('noTrans');
      requestAnimationFrame(() =>
        requestAnimationFrame(() => entitiesEl.classList.remove('noTrans')));
    }
    render.lastOrigin = o;
    let html = '';
    for (let vy = 0; vy < VIEW_Y; vy++) {
      for (let vx = 0; vx < VIEW_X; vx++) {
        const x = o.x + vx, y = o.y + vy;
        const classes = ['cell'];
        let glyph = '';
        if (!inBoard(x, y) || state.walls.has(key(x, y))) {
          classes.push('wall');
        } else if (state.gem && state.gem.x === x && state.gem.y === y) {
          glyph = img('gem');
        } else if (state.stairs && state.stairs.x === x && state.stairs.y === y) {
          glyph = img('stairs');
        } else if (state.chest && state.chest.x === x && state.chest.y === y) {
          glyph = img('chest');
        } else if (state.fountain && state.fountain.x === x && state.fountain.y === y) {
          glyph = A.fountain ? img('fountain')
            : '<span class="eventGlyph">⛲</span>';
          classes.push('fountainCell');
        } else if (state.altar && state.altar.x === x && state.altar.y === y) {
          glyph = A.altar ? img('altar')
            : '<span class="eventGlyph">🗿</span>';
          classes.push('altarCell');
        } else if (state.shopkeeper && state.shopkeeper.x === x &&
            state.shopkeeper.y === y) {
          glyph = img('shopkeeper');
          classes.push('keeperCell');
        } else if (state.shopItems.some(i => i.x === x && i.y === y)) {
          const item = state.shopItems.find(i => i.x === x && i.y === y);
          glyph = img(entryIcon(materializeEntry(item, state.floor))) +
            '<span class="priceTag">' + item.price + 'G</span>';
          classes.push('shopCell');
        } else if (state.floorItems.some(i => i.x === x && i.y === y)) {
          const item = state.floorItems.find(i => i.x === x && i.y === y);
          glyph = img(entryIcon(materializeEntry(item, state.floor)));
        } else if (state.hiddenTraps.some(h => h.x === x && h.y === y && h.revealed)) {
          glyph = img('trap');
          classes.push('trapCell');
        }
        const terrain = terrainAt(x, y);
        if (terrain) {
          classes.push(terrain === 'grass' ? 'grassCell' : 'waterCell');
          if (!glyph && !classes.includes('wall') &&
              !(terrain === 'grass' ? A.grassTile : A.waterTile)) {
            glyph = '<span class="terrainGlyph">' +
              (terrain === 'grass' ? '🌿' : '💧') + '</span>';
          }
        }
        if (cheby({ x, y }, state.player) > 4.6) classes.push('dark');
        html += '<div class="' + classes.join(' ') + '">' + glyph + '</div>';
      }
    }
    cellsEl.innerHTML = html;

    const seen = new Set();
    const playerEl = upsertEntity('player', 'player', img('knightIdle'),
      state.player.x, state.player.y);
    playerEl.style.setProperty('--flip', state.facing < 0 ? -1 : 1);
    seen.add('player');
    if (state.faceMode) {
      const fx = state.player.x + state.faceDir.x;
      const fy = state.player.y + state.faceDir.y;
      const arrow = { '0,-1': '↑', '0,1': '↓', '-1,0': '←', '1,0': '→',
        '-1,-1': '↖', '1,-1': '↗', '-1,1': '↙', '1,1': '↘' }[
        state.faceDir.x + ',' + state.faceDir.y] || '→';
      upsertEntity('faceArrow', 'faceArrow', '<span>' + arrow + '</span>', fx, fy);
      seen.add('faceArrow');
    }
    for (const enemy of state.enemies) {
      // 図鑑は撃破でなく、画面内で見かけた時点で記録
      if (enemy.x - o.x >= 0 && enemy.x - o.x < VIEW_X &&
          enemy.y - o.y >= 0 && enemy.y - o.y < VIEW_Y) markSeen(enemy.kind);
      const id = 'e' + enemy.id;
      const el = upsertEntity(id, enemy.boss ? 'enemy boss' : 'enemy',
        img(walkSprite(enemy)), enemy.x, enemy.y,
        enemy.hp / enemy.maxHp);
      // 待機モーション（呼吸・揺れ）の速度を種類と個体でずらす
      el.style.setProperty('--idleDur',
        (1.1 + (enemy.id % 5) * 0.22) + 's');
      seen.add(id);
    }
    for (const ally of state.allies || []) {
      const id = 'a' + ally.id;
      const el = upsertEntity(id, 'ally',
        img(walkSprite(ally)) +
        '<span class="allyMark">💚</span>', ally.x, ally.y,
        ally.hp / ally.maxHp);
      el.style.setProperty('--idleDur', (1.3 + (ally.id % 4) * 0.2) + 's');
      seen.add(id);
    }
    entityEls.forEach((el, id) => {
      if (!seen.has(id)) { el.remove(); entityEls.delete(id); }
    });
  }

  /* --- 環境パーティクル（階層帯で色・動きが変わる） --- */
  (function initAmbient() {
    const box = $('#ambient');
    if (!box) return;
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('span');
      s.style.left = Math.random() * 100 + '%';
      s.style.top = Math.random() * 100 + '%';
      s.style.animationDelay = (Math.random() * 6) + 's';
      s.style.animationDuration = (5 + Math.random() * 5) + 's';
      box.appendChild(s);
    }
  })();

  /* --- 演出 --- */
  function dmgNumber(x, y, text, cls) {
    const el = document.createElement('div');
    el.className = 'dmgNum ' + (cls || '');
    el.textContent = text;
    const o = viewOrigin();
    if (x < o.x || x >= o.x + VIEW_X || y < o.y || y >= o.y + VIEW_Y) return;
    el.style.left = (x - o.x) / VIEW_X * 100 + '%';
    el.style.top = (y - o.y) / VIEW_Y * 100 + '%';
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }
  function particles(x, y, color) {
    const o = viewOrigin();
    for (let i = 0; i < 10; i++) {
      const el = document.createElement('div');
      el.className = 'particle';
      el.style.background = color || '#ffd166';
      el.style.left = (x - o.x + 0.5) / VIEW_X * 100 + '%';
      el.style.top = (y - o.y + 0.5) / VIEW_Y * 100 + '%';
      el.style.setProperty('--dx', (Math.random() * 70 - 35) + 'px');
      el.style.setProperty('--dy', (Math.random() * 70 - 45) + 'px');
      fxEl.appendChild(el);
      setTimeout(() => el.remove(), 650);
    }
  }
  function levelRing(x, y) {
    const o = viewOrigin();
    const el = document.createElement('div');
    el.className = 'levelRing';
    el.style.left = (x - o.x + 0.5) / VIEW_X * 100 + '%';
    el.style.top = (y - o.y + 0.5) / VIEW_Y * 100 + '%';
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }
  function shakeBoard() {
    boardEl.classList.remove('shake');
    void boardEl.offsetWidth;
    boardEl.classList.add('shake');
  }
  function lunge(id, dir, power) {
    const el = entityEls.get(id);
    if (!el) return;
    const p = power || 52;
    el.style.setProperty('--lx', dir.x * p + '%');
    el.style.setProperty('--ly', dir.y * p + '%');
    el.classList.remove('lunge');
    void el.offsetWidth;
    el.classList.add('lunge');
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
  async function projectile(fx, fy, tx, ty, iconName) {
    const o = viewOrigin();
    const el = document.createElement('div');
    el.className = 'projectile';
    el.innerHTML = img(iconName);
    const x1 = (fx - o.x + 0.5) / VIEW_X * 100;
    const y1 = (fy - o.y + 0.5) / VIEW_Y * 100;
    const x2 = (tx - o.x + 0.5) / VIEW_X * 100;
    const y2 = (ty - o.y + 0.5) / VIEW_Y * 100;
    el.style.left = x1 + '%';
    el.style.top = y1 + '%';
    const angle = Math.atan2(ty - fy, tx - fx) * 180 / Math.PI;
    el.style.transform = 'translate(-50%,-50%) rotate(' + angle + 'deg)';
    fxEl.appendChild(el);
    await sleep(30);
    el.style.left = x2 + '%';
    el.style.top = y2 + '%';
    await sleep(300);
    el.remove();
    particles(tx, ty, iconName === 'fireball' ? '#fb923c' : '#ffd166');
  }
  function slashFx(x, y, dir, cls) {
    const el = document.createElement('div');
    el.className = 'slashFx ' + (cls || '');
    const o = viewOrigin();
    el.style.left = (x - o.x) / VIEW_X * 100 + '%';
    el.style.top = (y - o.y) / VIEW_Y * 100 + '%';
    el.style.setProperty('--rot',
      (Math.atan2(dir.y, dir.x) * 180 / Math.PI + 90) + 'deg');
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 260);
  }
  function flashEntity(id) {
    const el = entityEls.get(id);
    if (!el) return;
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }
  let knightFrameTimer = null;
  function setKnightFrame(name) {
    const el = entityEls.get('player');
    const image = el && el.querySelector('img');
    if (image) image.src = A[name];
  }
  function knightWalkAnim() {
    setKnightFrame('knightWalk1');
    clearTimeout(knightFrameTimer);
    knightFrameTimer = setTimeout(() => setKnightFrame('knightWalk2'), 110);
    setTimeout(() => setKnightFrame('knightIdle'), 230);
  }
  function knightAttackAnim() {
    setKnightFrame('knightAttack');
    clearTimeout(knightFrameTimer);
    knightFrameTimer = setTimeout(() => setKnightFrame('knightIdle'), 280);
  }
  setInterval(() => {
    if (!state.playing || state.busy) return;
    const el = entityEls.get('player');
    const image = el && el.querySelector('img');
    if (!image) return;
    image.src = image.src === A.knightIdle ? A.knightWalk1 : A.knightIdle;
  }, 520);
  async function floorBanner(text) {
    const banner = $('#floorBanner');
    banner.textContent = text;
    banner.classList.remove('hidden');
    await sleep(20);
    banner.classList.add('show');
    await sleep(500);
    banner.classList.remove('show');
    await sleep(180);
    banner.classList.add('hidden');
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

  /* --- フロア・開始・終了 --- */
  function startFloor(floor) {
    // 日替わりダンジョン: 日付＋階層でシードを固定し、同じ日は同じフロア
    if (state.daily) {
      setSeed(seedFromString(state.daily) + floor * 7919);
    }
    const gen = generateFloor(floor, state.endless);
    state.floor = floor;
    state.walls = gen.walls;
    state.player = { ...gen.playerStart };
    state.stairs = gen.stairs;
    state.gem = gen.gem;
    state.enemies = gen.enemies;
    state.floorItems = gen.floorItems;
    state.shopItems = gen.shopItems;
    state.floorItems.forEach(e => materializeEntry(e, floor));
    state.shopItems.forEach(e => materializeEntry(e, floor));
    setSeed(null);  // 生成が終わったら通常乱数に戻す
    state.shopkeeper = gen.shopkeeper || null;
    state.fountain = gen.fountain || null;
    state.altar = gen.altar || null;
    state.isShopFloor = !!gen.isShop;
    state.isHouseFloor = !!gen.isMonsterHouse;
    state.terrain = gen.terrain || [];
    state.onWater = false;
    // 仲間は次の階へついてくる（プレイヤーの近くに配置）
    for (const ally of state.allies || []) {
      const cell = DIR_LIST
        .map(d => ({ x: state.player.x + d.x, y: state.player.y + d.y }))
        .find(c => inBoard(c.x, c.y) && !state.walls.has(key(c.x, c.y)) &&
          !enemyAt(c.x, c.y) && !allyAt(c.x, c.y));
      if (cell) { ally.x = cell.x; ally.y = cell.y; }
      else { ally.x = state.player.x; ally.y = state.player.y; }
    }
    updateRecords(r => {
      r.deepest = Math.max(r.deepest, floor);
      if (state.endless) r.endlessDeepest = Math.max(r.endlessDeepest, floor);
    });
    state.chest = gen.chest;
    state.hiddenTraps = gen.hiddenTraps;
    state.explored = new Set();
    clearEntities();
    render();
    updateBgm();
    questProgress('floor', floor);
    checkAchievements();
    saveRun();  // フロア移動時のオートセーブ
    if (gen.enemies.some(e => e.boss)) {
      log('宝玉の守護者が待ち構えている…倒すか、隙を突いて宝玉を奪え！');
    } else if (gen.isMonsterHouse) log('モンスターハウスだ！ 囲まれる前に逃げるか戦うか…。');
    else if (gen.isShop) log('店がある。商品に乗ると買える。');
    else if (gen.fountain) log('泉の気配がする…。');
    else if (gen.altar) log('祭壇の気配がする…。');
    return gen;
  }
  function saveRun() {
    if (!state.playing) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        version: 2,
        floor: state.floor, hp: state.hp, maxHp: state.maxHp,
        baseAtk: state.baseAtk, level: state.level, xp: state.xp,
        score: state.score, gold: state.gold, kills: state.kills,
        hunger: state.hunger, inventory: state.inventory,
        aliases: state.aliases, identified: state.identified,
        turnCount: state.turnCount, poison: state.poison,
        sleepTurns: state.sleepTurns, wanted: state.wanted,
        facing: state.facing, player: state.player,
        stairs: state.stairs, gem: state.gem, enemies: state.enemies,
        floorItems: state.floorItems, shopItems: state.shopItems,
        shopkeeper: state.shopkeeper, fountain: state.fountain, altar: state.altar,
        isShopFloor: state.isShopFloor, isHouseFloor: state.isHouseFloor,
        endless: !!state.endless, special: state.special || 0,
        daily: state.daily || null,
        allies: state.allies || [], terrain: state.terrain || [],
        difficulty: state.difficulty || 'normal',
        tookDamage: !!state.tookDamage,
        chest: state.chest, hiddenTraps: state.hiddenTraps,
        walls: [...state.walls], explored: [...(state.explored || [])],
      }));
    } catch (_) { /* 続行 */ }
  }
  function loadRun() {
    try {
      const save = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (!save || typeof save !== 'object' || Array.isArray(save)) return null;
      if (!Number.isFinite(save.floor) || !Array.isArray(save.inventory)) return null;
      if ((save.version >= 2 || Array.isArray(save.walls)) &&
          (!Array.isArray(save.walls) || !Array.isArray(save.enemies) ||
           !save.player || !Number.isFinite(save.player.x) ||
           !Number.isFinite(save.player.y))) return null;
      // 正規化: 破損・旧形式でも再開で落ちないようにする
      const num = (v, d) => Number.isFinite(v) ? v : d;
      const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      save.floor = clamp(Math.floor(save.floor), 1, save.endless ? 9999 : MAX_FLOOR);
      save.maxHp = clamp(num(save.maxHp, 15), 1, 9999);
      save.hp = clamp(num(save.hp, save.maxHp), 1, save.maxHp);
      save.baseAtk = clamp(num(save.baseAtk, 3), 0, 999);
      save.level = clamp(num(save.level, 1), 1, 999);
      save.xp = Math.max(0, num(save.xp, 0));
      save.score = Math.max(0, num(save.score, 0));
      save.gold = Math.max(0, num(save.gold, 0));
      save.kills = Math.max(0, num(save.kills, 0));
      save.hunger = clamp(num(save.hunger, 100), 0, 100);
      save.special = clamp(num(save.special, 0), 0, 100);
      save.turnCount = Math.max(0, num(save.turnCount, 0));
      save.poison = Math.max(0, num(save.poison, 0));
      save.sleepTurns = Math.max(0, num(save.sleepTurns, 0));
      const validItem = i => i && typeof i === 'object' &&
        typeof i.kind === 'string' &&
        (i.kind === 'equipment' || ITEM_DEFS[i.kind]);
      const sanitizeItem = i => {
        if (i.kind === 'equipment') {
          i.plus = clamp(num(i.plus, 0), 0, 9);
          i.atk = Math.max(0, num(i.atk, 0));
          i.def = Math.max(0, num(i.def, 0));
          i.seals = Array.isArray(i.seals) ? i.seals.filter(s => SEALS[s]) : [];
          i.name = typeof i.name === 'string' ? i.name : '装備';
          i.slot = i.slot === 'shield' ? 'shield' : 'weapon';
        }
        if (ITEM_DEFS[i.kind] && ITEM_DEFS[i.kind].bag) {
          i.contents = Array.isArray(i.contents)
            ? i.contents.filter(validItem).map(sanitizeItem) : [];
          const bd = ITEM_DEFS[i.kind];
          if (bd.uses) {
            i.uses = Number.isFinite(i.uses)
              ? clamp(Math.floor(i.uses), 0, bd.uses) : bd.uses;
          }
        }
        if (ITEM_DEFS[i.kind] && ITEM_DEFS[i.kind].wand) {
          i.charges = clamp(num(i.charges, 3), 0, 99);
        }
        return i;
      };
      save.inventory = save.inventory.filter(validItem).map(sanitizeItem).slice(0, 12);
      const validCreature = c => c && typeof c === 'object' && MONSTERS[c.kind] &&
        Number.isFinite(c.x) && Number.isFinite(c.y) &&
        inBoard(c.x, c.y) && Number.isFinite(c.hp) && c.hp > 0;
      const sanitizeCreature = c => {
        c.maxHp = Math.max(c.hp, num(c.maxHp, c.hp));
        c.atk = Math.max(0, num(c.atk, MONSTERS[c.kind].atk));
        c.def = Math.max(0, num(c.def, MONSTERS[c.kind].def));
        c.id = Number.isFinite(c.id) ? c.id : ++enemySeq;
        enemySeq = Math.max(enemySeq, c.id);
        return c;
      };
      if (Array.isArray(save.enemies)) {
        save.enemies = save.enemies.filter(validCreature).map(sanitizeCreature);
      }
      save.allies = Array.isArray(save.allies)
        ? save.allies.filter(validCreature).map(sanitizeCreature).slice(0, 2) : [];
      const validEntry = e => e && typeof e === 'object' &&
        Number.isFinite(e.x) && Number.isFinite(e.y) && inBoard(e.x, e.y);
      save.floorItems = Array.isArray(save.floorItems)
        ? save.floorItems.filter(e => validEntry(e) &&
            (e.kind === 'equipment' || ITEM_DEFS[e.kind])) : [];
      save.shopItems = Array.isArray(save.shopItems)
        ? save.shopItems.filter(e => validEntry(e) &&
            (e.kind === 'equipment' || ITEM_DEFS[e.kind]) &&
            Number.isFinite(e.price)) : [];
      save.hiddenTraps = Array.isArray(save.hiddenTraps)
        ? save.hiddenTraps.filter(e => validEntry(e) &&
            ['warp', 'sleep', 'mine', 'poisonArrow', 'pit', 'summon', 'spin']
              .includes(e.kind)) : [];
      save.terrain = Array.isArray(save.terrain)
        ? save.terrain.filter(e => validEntry(e) &&
            (e.kind === 'grass' || e.kind === 'water')) : [];
      save.explored = Array.isArray(save.explored)
        ? save.explored.filter(k => typeof k === 'string') : [];
      const obj = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
      save.aliases = { ...makeAliases(), ...obj(save.aliases) };
      save.identified = obj(save.identified);
      for (const f of ['stairs', 'gem', 'chest', 'fountain', 'altar', 'shopkeeper']) {
        if (save[f] && !validEntry(save[f])) save[f] = null;
      }
      // 出口なしフロアの救済: 階段も宝玉も無ければ階段を置く
      if (Array.isArray(save.walls) && !save.stairs && !save.gem &&
          save.player) {
        const wallSet = new Set(save.walls);
        outer:
        for (let y = 1; y < MAP_H - 1; y++) {
          for (let x = MAP_W - 2; x >= 1; x--) {
            if (!wallSet.has(key(x, y)) &&
                !(x === save.player.x && y === save.player.y)) {
              save.stairs = { x, y };
              break outer;
            }
          }
        }
      }
      return save;
    } catch (_) { return null; }
  }
  function clearSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch (_) { /* 続行 */ }
  }
  async function startGame(resumeSave, opts) {
    state.playing = true;
    state.busy = true;
    state.maxHp = 15;
    state.hp = 15;
    state.baseAtk = 3;
    state.level = 1;
    state.xp = 0;
    state.score = 0;
    state.gold = 0;
    state.kills = 0;
    state.hunger = 100;
    state.turnCount = 0;
    state.poison = 0;
    state.sleepTurns = 0;
    state.wanted = false;
    state.allies = [];
    state.terrain = [];
    state.tookDamage = false;
    state.onWater = false;
    applyDifficulty(resumeSave && resumeSave.difficulty ?
      resumeSave.difficulty : loadDifficulty());
    if (!resumeSave && opts && opts.daily) {
      setSeed(seedFromString(opts.daily));
    }
    state.aliases = makeAliases();
    setSeed(null);
    state.identified = {};
    state.recorded = false;
    state.endless = resumeSave ? !!resumeSave.endless : !!(opts && opts.endless);
    state.daily = resumeSave ? (resumeSave.daily || null) :
      (opts && opts.daily ? opts.daily : null);
    state.special = resumeSave ? (resumeSave.special || 0) : 0;
    state.historyRecorded = false;
    boardEl.classList.remove('deathFx');
    boardEl.classList.remove('clearFx');
    let startAt = state.endless && !resumeSave ? MAX_FLOOR + 1 : 1;
    if (resumeSave) {
      Object.assign(state, {
        hp: resumeSave.hp, maxHp: resumeSave.maxHp, baseAtk: resumeSave.baseAtk,
        level: resumeSave.level, xp: resumeSave.xp, score: resumeSave.score,
        gold: resumeSave.gold, kills: resumeSave.kills, hunger: resumeSave.hunger,
        inventory: resumeSave.inventory, aliases: resumeSave.aliases,
        identified: resumeSave.identified,
        turnCount: resumeSave.turnCount || 0, poison: resumeSave.poison || 0,
        sleepTurns: resumeSave.sleepTurns || 0, wanted: !!resumeSave.wanted,
        facing: resumeSave.facing || 1,
      });
      startAt = resumeSave.floor;
    } else {
      const town = loadTown();
      state.gold = town.gold || 0;
      town.gold = 0;
      state.inventory = town.carried.splice(0, 12);
      if (!state.inventory.length) {
        state.inventory = [makeItem('bread', 1), makeItem('potionHeal', 1)];
      }
      seedCarriedKnowledge(state.inventory);
      saveTown(town);
    }
    $('#startScreen').classList.add('hidden');
    $('#overOverlay').classList.add('hidden');
    $('#gameScreen').classList.remove('hidden');
    document.body.classList.add('playing');
    if (resumeSave && Array.isArray(resumeSave.walls)) {
      state.floor = startAt;
      state.walls = new Set(resumeSave.walls);
      state.explored = new Set(resumeSave.explored || []);
      state.player = resumeSave.player;
      state.stairs = resumeSave.stairs || null;
      state.gem = resumeSave.gem || null;
      state.enemies = resumeSave.enemies || [];
      state.floorItems = resumeSave.floorItems || [];
      state.shopItems = resumeSave.shopItems || [];
      state.floorItems.forEach(e => materializeEntry(e, startAt));
      state.shopItems.forEach(e => materializeEntry(e, startAt));
      state.shopkeeper = resumeSave.shopkeeper || null;
      state.fountain = resumeSave.fountain || null;
      state.altar = resumeSave.altar || null;
      state.isShopFloor = !!resumeSave.isShopFloor;
      state.isHouseFloor = !!resumeSave.isHouseFloor;
      state.allies = resumeSave.allies || [];
      state.terrain = resumeSave.terrain || [];
      state.tookDamage = !!resumeSave.tookDamage;
      updateBgm();
      state.chest = resumeSave.chest || null;
      state.hiddenTraps = resumeSave.hiddenTraps || [];
      clearEntities();
      render();
    } else {
      startFloor(startAt);
    }
    log(resumeSave ? '地下' + startAt + '階から再開。' :
      state.daily ? '📅 日替わりダンジョン（' + state.daily +
        '）開始！ 今日はこの迷宮だ。' :
      state.endless ? 'エンドレス開始！ 地下31階から、どこまで深く潜れるか。' :
      '地下1階。宝玉は地下30階だ。');
    if (!resumeSave) startTutorial();
    saveRun();
    await floorBanner('地下 ' + startAt + ' 階');
    state.busy = false;
  }
  function endRun(kind) {
    state.playing = false;
    clearSave();
    if (kind === 'death') {
      boardEl.classList.add('deathFx');
      shakeBoard();
      vibrate(200);
    } else if (kind === 'clear') {
      boardEl.classList.add('clearFx');
      particles(state.player.x, state.player.y, '#fde68a');
      particles(state.player.x, state.player.y, '#7dd3fc');
    }
    if (state.endless) {
      updateRecords(r => {
        r.endlessDeepest = Math.max(r.endlessDeepest, state.floor);
      });
    }
    const town = loadTown();
    if (kind === 'death') {
      // 中断中に倉庫から持ち出しへ移した物は冒険に持ち込んでいないので残す
      log('力尽きた…持ち物は全て失った。');
    } else {
      const returned = state.inventory.map(stampReturnedItem);
      town.gold = (town.gold || 0) + state.gold;
      if (state.gold > 0) log(state.gold + 'ゴールドを町に持ち帰った。');
      town.carried = [...town.carried, ...returned];
      while (town.carried.length > 12) town.warehouse.push(town.carried.pop());
    }
    saveTown(town);
    if (kind !== 'death') {
      const questId = loadQuest().id;
      const kinds = [];
      const collect = items => {
        for (const item of items) {
          kinds.push(item.kind);
          if (Array.isArray(item.contents)) collect(item.contents);
        }
      };
      collect(state.inventory);
      for (const k of kinds) {
        if (loadQuest().id !== questId) break;
        questProgress('bring', k);
      }
    }
    if (kind === 'clear') {
      updateRecords(r => {
        r.clears++;
        if (state.difficulty === 'hard') r.hardClears++;
      });
      checkAchievements();
    }
    if (!state.historyRecorded) {
      state.historyRecorded = true;
      const now = new Date();
      const pad2 = n => String(n).padStart(2, '0');
      updateRecords(r => {
        r.history = r.history || [];
        r.history.unshift({
          date: (now.getMonth() + 1) + '/' + now.getDate() + ' ' +
            pad2(now.getHours()) + ':' + pad2(now.getMinutes()),
          floor: state.floor, score: state.score,
          difficulty: state.difficulty || 'normal',
          mode: state.daily ? '日替わり' : state.endless ? 'エンドレス' : '通常',
          result: kind === 'clear' ? '🏆クリア' :
            kind === 'return' ? '🏰帰還' : '💀死亡',
        });
        r.history = r.history.slice(0, 10);
      });
    }
    recordResult(kind === 'clear');
    const best = bestRecords();
    $('#overHero').textContent =
      kind === 'clear' ? '🏆' : kind === 'return' ? '🏰' : '💀';
    $('#overTitle').textContent =
      kind === 'clear' ? '宝玉を持ち帰った！' :
      kind === 'return' ? '地上へ帰還した' : '力尽きた…';
    $('#overText').textContent =
      kind === 'clear' ? '地下30階の宝玉を手に入れ、騎士は帰還した！ 持ち物は町に持ち帰った。スタート画面からエンドレス（31階〜）に挑めるようになった。' :
      kind === 'return' ? '帰還の巻物で地上へ戻った。持ち物は倉庫に預けられる。' +
        (state.endless ? ' エンドレス到達は地下' + state.floor + '階。' : '') :
      '地下' + state.floor + '階で倒れた。持ち物とお金は全て失った。倉庫の物だけが残る。';
    $('#overFloor').textContent = state.floor;
    $('#overScore').textContent = state.score.toLocaleString();
    $('#overBest').textContent =
      'BEST FLOOR ' + Math.max(best.floor, state.floor) +
      ' / BEST SCORE ' + Math.max(best.score, state.score).toLocaleString() +
      (state.endless ? ' / エンドレス最深 地下' +
        Math.max(loadRecords().endlessDeepest, state.floor) + '階' : '');
    $('#overOverlay').classList.remove('hidden');
    renderTown();
    refreshStartScreen();
  }
  function refreshStartScreen() {
    const best = bestRecords();
    $('#bestFloor').textContent = best.floor || '-';
    $('#bestScore').textContent = best.score ? best.score.toLocaleString() : '-';
    $('#continueBtn').classList.toggle('hidden', !loadRun());
    const recEl = $('#recordLine');
    if (recEl) recEl.textContent = '🏆 ' + recordsText();
    const endlessBtn = $('#endlessBtn');
    if (endlessBtn) {
      endlessBtn.classList.toggle('hidden', loadRecords().clears <= 0);
    }
    const questEl = $('#questLine');
    if (questEl) questEl.textContent = questText();
    const dailyEl = $('#dailyBtn');
    if (dailyEl) {
      const now = new Date();
      dailyEl.textContent = '📅 日替わりダンジョン（' +
        (now.getMonth() + 1) + '/' + now.getDate() + '）';
    }
    if (!state.playing) applyDifficulty(loadDifficulty());
  }

  /* --- 戦闘 --- */
  function gainXp(amount) {
    state.xp += amount;
    while (state.xp >= 6 + (state.level - 1) * 6) {
      state.xp -= 6 + (state.level - 1) * 6;
      state.level++;
      state.maxHp += 4;
      state.hp = Math.min(state.maxHp, state.hp + 10);
      if (state.level % 3 === 0) state.baseAtk++;
      log('✨ レベルアップ！ LV' + state.level + 'になった。');
      particles(state.player.x, state.player.y, '#a5f3fc');
      levelRing(state.player.x, state.player.y);
      vibrate([30, 50, 30]);
      sfx.level();
    }
  }
  function gainSpecial(amount) {
    if (state.special >= 100) return;
    state.special = Math.min(100, state.special + amount);
    if (state.special >= 100) log('⚡ 必殺技ゲージが満タン！ ⚡ボタンで発動できる。');
  }
  function killEnemy(enemy, byWeapon) {
    state.enemies = state.enemies.filter(e => e !== enemy);
    state.kills++;
    gainSpecial(6);
    // 武器熟練度: 装備中の武器で倒すと上がり、10体ごとに攻撃力+1（最大+3）
    if (byWeapon) {
      const weapon = equippedItem('weapon');
      if (weapon) {
        const before = masteryBonus(weapon);
        weapon.mastery = (weapon.mastery || 0) + 1;
        if (masteryBonus(weapon) > before) {
          log('⚔ ' + weapon.name + 'の熟練度が上がった！ 攻撃力+' +
            masteryBonus(weapon) + '。');
          sfx.level();
          particles(state.player.x, state.player.y, '#fde68a');
        }
      }
    }
    updateRecords(r => { r.totalKills++; r.seen[enemy.kind] = true; });
    if (MONSTERS[enemy.kind].ability === 'bomb' &&
        cheby(enemy, state.player) <= 1) {
      log('爆弾ゴブリンが爆発した！');
      particles(enemy.x, enemy.y, '#fb923c');
      shakeBoard();
      damagePlayer(8, '爆発');
      if (checkDeath()) return;
    }
    const base = MONSTERS[enemy.kind];
    const scoreMul = state.difficulty === 'hard' ? 1.5 :
      state.difficulty === 'easy' ? 0.8 : 1;
    state.score += Math.round((base.xp * 10 + state.floor * 2) * scoreMul);
    questProgress('kills', 1);
    log(base.name + 'を倒した！');
    particles(enemy.x, enemy.y, '#f0abfc');
    // 屍食いカラスは近くの仲間の死骸を食べて強くなる
    for (const e of state.enemies) {
      if (MONSTERS[e.kind].ability === 'devour' &&
          cheby(e, enemy) <= 3 && (e.devourCount || 0) < 5) {
        e.devourCount = (e.devourCount || 0) + 1;
        e.maxHp += 8;
        e.hp += 8;
        e.atk += 1;
        log('屍食いカラスが死骸を食べて強くなった！');
        particles(e.x, e.y, '#a78bfa');
      }
    }
    if (enemy.boss) {
      state.score += 3000;
      state.gold += 1000;
      updateRecords(r => { r.bossKills++; });
      log('守護者を倒した！ ボーナス1000ゴールドとスコア3000！');
      particles(enemy.x, enemy.y, '#fde68a');
      levelRing(enemy.x, enemy.y);
      sfx.level();
      updateBgm();
      checkAchievements();
    }
    if (Math.random() < 0.25) {
      const gold = 10 + rand(30) + state.floor * 2;
      state.gold += gold;
      log(gold + 'ゴールドを手に入れた。');
      sfx.coin();
    } else if (Math.random() < (state.difficulty === 'easy' ? 0.21 :
        state.difficulty === 'hard' ? 0.13 : 0.16)) {
      const dropKind = pick(ITEM_KINDS);
      state.floorItems.push({ x: enemy.x, y: enemy.y, kind: dropKind,
        item: makeItem(dropKind, state.floor) });
    }
    gainXp(base.xp);
    render();
  }
  function hasLineOfSight(a, b) {
    let { x, y } = a;
    const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    for (let s = 1; s < steps; s++) {
      x = a.x + Math.round((b.x - a.x) * s / steps);
      y = a.y + Math.round((b.y - a.y) * s / steps);
      if (state.walls.has(key(x, y))) return false;
    }
    return true;
  }
  function damagePlayer(amount, sourceName, sourceEnemy) {
    const seals = equippedSeals();
    const evadeChance = 0.1 + (seals.has('evade') ? 0.15 : 0);
    if (Math.random() < evadeChance) {
      log(sourceName + 'の攻撃をかわした！');
      dmgNumber(state.player.x, state.player.y, 'MISS');
      return;
    }
    const reduced = Math.max(1, amount - playerDef() -
      (seals.has('guard') ? 1 : 0));
    state.hp -= reduced;
    state.tookDamage = true;
    gainSpecial(12);
    log(sourceName + 'の攻撃！ ' + reduced + 'ダメージ。');
    dmgNumber(state.player.x, state.player.y, '-' + reduced, 'hurt');
    vibrate(60);
    flashEntity('player');
    shakeBoard();
    sfx.hurt();
    // 反射の印: 近接攻撃のダメージの一部を跳ね返す
    if (seals.has('reflect') && sourceEnemy && sourceEnemy.hp > 0 &&
        cheby(sourceEnemy, state.player) <= 1) {
      const reflected = Math.max(1, Math.ceil(reduced / 3));
      sourceEnemy.hp -= reflected;
      sourceEnemy.alert = true;
      dmgNumber(sourceEnemy.x, sourceEnemy.y, String(reflected), 'crit');
      flashEntity('e' + sourceEnemy.id);
      log('反射の印！ ' + MONSTERS[sourceEnemy.kind].name + 'に' +
        reflected + 'ダメージを跳ね返した。');
      if (sourceEnemy.hp <= 0) killEnemy(sourceEnemy);
    }
    render();
  }
  function checkDeath() {
    if (state.hp <= 0) {
      state.hp = 0;
      render();
      endRun('death');
      return true;
    }
    return false;
  }

  /* --- 仲間モンスターの行動 --- */
  async function alliesAct() {
    for (const ally of [...(state.allies || [])]) {
      if (!state.playing) return;
      const target = [...state.enemies]
        .sort((a, b) => cheby(a, ally) - cheby(b, ally))[0];
      if (target && cheby(target, ally) === 1) {
        const dmg = Math.max(1, ally.atk - target.def);
        target.hp -= dmg;
        target.alert = true;
        lunge('a' + ally.id,
          { x: target.x - ally.x, y: target.y - ally.y }, 55);
        slashFx(target.x, target.y,
          { x: target.x - ally.x, y: target.y - ally.y });
        dmgNumber(target.x, target.y, String(dmg), '');
        flashEntity('e' + target.id);
        log('仲間の' + MONSTERS[ally.kind].name + 'の攻撃！ ' +
          MONSTERS[target.kind].name + 'に' + dmg + 'ダメージ。');
        sfx.slash();
        if (target.hp <= 0) { await sleep(100); killEnemy(target); }
        continue;
      }
      const goal = target && cheby(target, ally) <= 6 ? target : state.player;
      if (goal === state.player && cheby(ally, state.player) <= 1) continue;
      const blocked = new Set([
        ...state.enemies.map(e => key(e.x, e.y)),
        ...(state.allies || []).filter(a => a !== ally).map(a => key(a.x, a.y)),
        key(state.player.x, state.player.y),
      ]);
      const step = nextStep(state.walls, blocked, ally, goal, false);
      if (step && !enemyAt(step.x, step.y) && !allyAt(step.x, step.y) &&
          !(step.x === state.player.x && step.y === state.player.y)) {
        ally.x = step.x;
        ally.y = step.y;
      }
    }
    render();
  }

  async function enemyTurn() {
    state.turnCount++;
    if (state.turnCount % 3 === 0 && state.hunger > 0 &&
        state.hp < state.maxHp) {
      state.hp++;  // 自然回復: 3ターンでHP+1（空腹時はなし）
    }
    if (state.turnCount % (equippedSeals().has('hunger') ? 16 : 8) === 0) {
      if (state.hunger > 0) {
        state.hunger--;
        if (state.hunger === 20) log('お腹が空いてきた…。');
        if (state.hunger === 0) log('空腹で力が入らない！');
      } else {
        state.hp -= 1;
        log('空腹で1ダメージ。');
        dmgNumber(state.player.x, state.player.y, '🍞-1', 'hurt');
        if (checkDeath()) return;
      }
    }
    if (state.poison > 0) {
      state.poison--;
      state.hp -= 1;
      dmgNumber(state.player.x, state.player.y, '☠-1', 'hurt');
      if (checkDeath()) return;
    }
    for (const enemy of [...state.enemies]) {
      if (!state.playing) return;
      enemy.turnCount++;
      const base = MONSTERS[enemy.kind];
      if (enemy.kind === 'guardian' && !enemy.enraged &&
          enemy.hp <= enemy.maxHp / 2) {
        enemy.enraged = true;
        enemy.atk += 3;
        log('宝玉の守護者が怒り狂った！ 攻撃力が上がった！');
        particles(enemy.x, enemy.y, '#ef4444');
        shakeBoard();
      }
      if (enemy.sleep > 0) { enemy.sleep--; continue; }
      const dist = cheby(enemy, state.player);
      if (dist > 8 && !enemy.alert) continue;
      // 草むらにいると、近づくまで敵に気づかれない
      if (!enemy.alert && dist > 2 &&
          terrainAt(state.player.x, state.player.y) === 'grass') continue;
      enemy.alert = true;
      const moves = base.ability === 'fast' ? 2 : 1;
      for (let m = 0; m < moves; m++) {
        if (!state.playing) return;
        // 臆病な敵はHPが1/4以下になると逃げ出す
        const cowardly = ['goblin', 'thief', 'bat', 'archer'].includes(enemy.kind);
        if (cowardly && !enemy.boss && enemy.confused <= 0 &&
            enemy.hp <= enemy.maxHp / 4 && cheby(enemy, state.player) <= 4) {
          if (!enemy.fled) {
            enemy.fled = true;
            log(base.name + 'は怯えて逃げ出した！');
          }
          let bestCell = null, bestDist = cheby(enemy, state.player);
          for (const d of DIR_LIST) {
            const nx = enemy.x + d.x, ny = enemy.y + d.y;
            if (!inBoard(nx, ny) || state.walls.has(key(nx, ny)) ||
                enemyAt(nx, ny) || allyAt(nx, ny) ||
                (nx === state.player.x && ny === state.player.y)) continue;
            if (d.x && d.y && base.ability !== 'phase' &&
                (state.walls.has(key(enemy.x + d.x, enemy.y)) ||
                 state.walls.has(key(enemy.x, enemy.y + d.y)))) continue;
            const nd = cheby({ x: nx, y: ny }, state.player);
            if (nd > bestDist) { bestDist = nd; bestCell = { x: nx, y: ny }; }
          }
          if (bestCell) { enemy.x = bestCell.x; enemy.y = bestCell.y; }
          continue;
        }
        // 隣接する仲間がいたら、そちらを攻撃することがある
        const nearAlly = (state.allies || []).find(a => {
          if (cheby(a, enemy) !== 1) return false;
          const dx = a.x - enemy.x, dy = a.y - enemy.y;
          return !(dx && dy && base.ability !== 'phase' &&
            (state.walls.has(key(enemy.x + dx, enemy.y)) ||
             state.walls.has(key(enemy.x, enemy.y + dy))));
        });
        if (nearAlly && (cheby(enemy, state.player) !== 1 || Math.random() < 0.4)) {
          lunge('e' + enemy.id,
            { x: nearAlly.x - enemy.x, y: nearAlly.y - enemy.y }, 68);
          slashFx(nearAlly.x, nearAlly.y,
            { x: nearAlly.x - enemy.x, y: nearAlly.y - enemy.y }, 'enemySlash');
          await sleep(110);
          const dmg = Math.max(1, enemy.atk - nearAlly.def);
          nearAlly.hp -= dmg;
          dmgNumber(nearAlly.x, nearAlly.y, '-' + dmg, 'hurt');
          flashEntity('a' + nearAlly.id);
          log(base.name + 'の攻撃！ 仲間の' + MONSTERS[nearAlly.kind].name +
            'に' + dmg + 'ダメージ。');
          if (nearAlly.hp <= 0) {
            state.allies = state.allies.filter(a => a !== nearAlly);
            log('仲間の' + MONSTERS[nearAlly.kind].name + 'は倒れてしまった…。');
            particles(nearAlly.x, nearAlly.y, '#a7f3d0');
          }
          render();
          break;
        }
        const atkDir = { x: state.player.x - enemy.x, y: state.player.y - enemy.y };
        const cornerWall = atkDir.x && atkDir.y &&
          base.ability !== 'phase' &&
          (state.walls.has(key(enemy.x + atkDir.x, enemy.y)) ||
           state.walls.has(key(enemy.x, enemy.y + atkDir.y)));
        if (cheby(enemy, state.player) === 1 && !cornerWall) {
          const dir = atkDir;
          lunge('e' + enemy.id, dir, 68);
          slashFx(state.player.x, state.player.y, dir, 'enemySlash');
          knockback('player', dir);
          await sleep(110);  // 攻撃モーションを見せる一呼吸
          if (base.ability === 'steal' && Math.random() < 0.5 && state.gold > 0) {
            const stolen = Math.min(state.gold, 30 + rand(70));
            state.gold -= stolen;
            log('盗賊に' + stolen + 'ゴールド盗まれた！');
            enemy.alert = false;
            const cells = warpCells();
            const dest = pick(cells);
            enemy.x = dest.x; enemy.y = dest.y;
            clearEntities();
          } else if (base.ability === 'stealItem' && Math.random() < 0.45 &&
              state.inventory.some(i => !i.equipped)) {
            const stealable = state.inventory
              .map((item, idx) => ({ item, idx }))
              .filter(({ item }) => !item.equipped);
            const { item, idx } = pick(stealable);
            state.inventory.splice(idx, 1);
            log('大盗賊に' + itemDisplayName(item) + 'を盗まれた！');
            sfx.trap();
            enemy.alert = false;
            const cells = warpCells();
            const dest = pick(cells);
            enemy.x = dest.x; enemy.y = dest.y;
            clearEntities();
            render();
          } else {
            damagePlayer(enemy.atk, base.name, enemy);
            if (base.ability === 'poison' && Math.random() < 0.4 &&
              !equippedSeals().has('poisonGuard')) {
              state.poison = Math.max(state.poison, 4);
              log('毒を受けた！');
            }
            if (checkDeath()) return;
          }
          break;
        }
        if (base.ability === 'shoot' && dist >= 2 && dist <= 4 &&
          enemy.turnCount % 2 === 0 && hasLineOfSight(enemy, state.player)) {
          log('弓兵が矢を放った！');
          await projectile(enemy.x, enemy.y, state.player.x, state.player.y, PROJECTILE_ART.archerShot);
          damagePlayer(enemy.atk, '弓兵の矢');
          if (checkDeath()) return;
          break;
        }
        if (base.ability === 'breath' && dist >= 2 && dist <= 3 &&
          hasLineOfSight(enemy, state.player) &&
          enemy.turnCount % 3 === 0) {
          log(base.name + 'の炎ブレス！');
          await projectile(enemy.x, enemy.y, state.player.x, state.player.y, PROJECTILE_ART.dragonBreath);
          const inWater = terrainAt(state.player.x, state.player.y) === 'water';
          if (inWater) log('水路の水が炎を弱めた！');
          damagePlayer(inWater ? Math.ceil((enemy.atk + 2) / 2) : enemy.atk + 2,
            '炎ブレス');
          if (checkDeath()) return;
          break;
        }
        if (base.ability === 'warp' && dist >= 2 && dist <= 4 &&
          hasLineOfSight(enemy, state.player) &&
          enemy.turnCount % 4 === 0) {
          const cells = warpCells();
          const dest = pick(cells);
          state.player = dest;
          clearEntities();
          log('闇魔導士にワープさせられた！');
          break;
        }
        if (base.ability === 'slow' && enemy.turnCount % 2 === 0) break;
        let step = null;
        if (enemy.confused > 0) {
          enemy.confused--;
          const d = pick(DIR_LIST);
          const nx = enemy.x + d.x, ny = enemy.y + d.y;
          const cornerBlocked = d.x && d.y &&
            (state.walls.has(key(enemy.x + d.x, enemy.y)) ||
             state.walls.has(key(enemy.x, enemy.y + d.y)));
          if (inBoard(nx, ny) && !state.walls.has(key(nx, ny)) && !enemyAt(nx, ny) &&
            !allyAt(nx, ny) && !cornerBlocked &&
            !(nx === state.player.x && ny === state.player.y)) step = { x: nx, y: ny };
        } else {
          const blocked = new Set([
            ...state.enemies.filter(e => e !== enemy).map(e => key(e.x, e.y)),
            ...(state.allies || []).map(a => key(a.x, a.y)),
          ]);
          // 分散: 仲間がプレイヤーより近ければそちらを狙う敵も出る
          let goal = state.player;
          const nearAllies = (state.allies || [])
            .filter(a => cheby(a, enemy) < cheby(state.player, enemy));
          if (nearAllies.length && enemy.id % 2 === 0) {
            goal = nearAllies.sort((a, b) =>
              cheby(a, enemy) - cheby(b, enemy))[0];
          }
          // 回り込み: すでに2体以上がプレイヤーに隣接していたら、
          // 空いている隣接マス（包囲位置）を目指す
          if (goal === state.player && cheby(enemy, state.player) <= 3 &&
              state.enemies.filter(e => e !== enemy &&
                cheby(e, state.player) === 1).length >= 2) {
            const flankCells = DIR_LIST
              .map(d => ({ x: state.player.x + d.x, y: state.player.y + d.y }))
              .filter(c => inBoard(c.x, c.y) &&
                !state.walls.has(key(c.x, c.y)) && !enemyAt(c.x, c.y) &&
                !allyAt(c.x, c.y))
              .sort((a, b) => cheby(a, enemy) - cheby(b, enemy));
            if (flankCells.length) goal = flankCells[0];
          }
          step = nextStep(state.walls, blocked, enemy, goal,
            base.ability === 'phase');
          if (step && step.x === state.player.x && step.y === state.player.y) step = null;
          if (step && allyAt(step.x, step.y)) step = null;
          if (step && enemyAt(step.x, step.y)) step = null;
        }
        if (step) { enemy.x = step.x; enemy.y = step.y; }
      }
    }
    render();
    await alliesAct();
    saveRun();
  }

  /* --- プレイヤーの1手 --- */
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
      if (d.x && d.y &&
          (state.walls.has(key(state.player.x + d.x, state.player.y)) ||
           state.walls.has(key(state.player.x, state.player.y + d.y)))) {
        log('壁の角に阻まれた。');
        return false;
      }
      const swapAlly = allyAt(nx, ny);
      if (swapAlly) {
        swapAlly.x = state.player.x;
        swapAlly.y = state.player.y;
        state.player = { x: nx, y: ny };
        state.faceDir = { x: d.x, y: d.y };
        if (d.x) state.facing = d.x;
        knightWalkAnim();
        sfx.move();
        render();
        return true;
      }
      const enemy = enemyAt(nx, ny);
      if (enemy) {
        tutorialAdvance('attack');
        state.actedCombat = true;
        lunge('player', d);
        knightAttackAnim();
        state.faceDir = { x: d.x, y: d.y };
        if (d.x) state.facing = d.x;
        slashFx(nx, ny, d);
        knockback('e' + enemy.id, d);
        const crit = Math.random() < (equippedSeals().has('crit') ? 0.2 : 0.1);
        let dmg = Math.max(1, playerAtk() - enemy.def) * (crit ? 2 : 1);
        if (equippedSeals().has('fire')) dmg += 2;
        enemy.hp -= dmg;
        enemy.alert = true;
        gainSpecial(8);
        dmgNumber(nx, ny, crit ? dmg + '!' : String(dmg), crit ? 'crit' : '');
        flashEntity('e' + enemy.id);
        if (crit) vibrate(45);
        sfx.slash();
        if (enemy.hp <= 0) {
          await sleep(120);
          killEnemy(enemy, true);
        } else {
          if ((enemy.kind === 'slime' || enemy.kind === 'kingSlime') && !enemy.splitDone && Math.random() < 0.18) {
            enemy.splitDone = true;
            const cell = DIR_LIST
              .map(dd => ({ x: enemy.x + dd.x, y: enemy.y + dd.y }))
              .find(c => inBoard(c.x, c.y) && !state.walls.has(key(c.x, c.y)) &&
                !enemyAt(c.x, c.y) && !(c.x === state.player.x && c.y === state.player.y));
            if (cell) {
              const child = makeEnemy(enemy.kind === 'kingSlime' ? 'kingSlime' : 'slime', cell.x, cell.y, state.floor);
              child.alert = true;
              child.splitDone = true;  // 分裂した子はさらに分裂しない
              state.enemies.push(child);
              log('スライムが分裂した！');
            }
          } else {
            log(MONSTERS[enemy.kind].name + 'に' + dmg + 'ダメージ' +
              (crit ? '（会心！）' : '') + '。');
          }
          render();
        }
        // 三方向の印: 正面の左右の敵にも同時攻撃
        if (equippedSeals().has('triple') && state.playing) {
          const perp = { x: -d.y, y: d.x };
          for (const s of [1, -1]) {
            if (!state.playing) break;
            const sx = state.player.x + d.x + perp.x * s;
            const sy = state.player.y + d.y + perp.y * s;
            const side = enemyAt(sx, sy);
            if (!side || side === enemy) continue;
            let sideDmg = Math.max(1, playerAtk() - side.def);
            if (equippedSeals().has('fire')) sideDmg += 2;
            side.hp -= sideDmg;
            side.alert = true;
            gainSpecial(4);
            slashFx(sx, sy, d);
            knockback('e' + side.id, d);
            dmgNumber(sx, sy, String(sideDmg), '');
            flashEntity('e' + side.id);
            if (side.hp <= 0) {
              await sleep(80);
              killEnemy(side, true);
            } else {
              log('三方向攻撃！ ' + MONSTERS[side.kind].name + 'に' +
                sideDmg + 'ダメージ。');
            }
          }
          render();
        }
        return true;
      }
      state.player = { x: nx, y: ny };
      tutorialAdvance('move');
      state.faceDir = { x: d.x, y: d.y };
        if (d.x) state.facing = d.x;
      knightWalkAnim();
      sfx.move();
      const steppedTerrain = terrainAt(nx, ny);
      const waterCell = (state.terrain || []).find(c =>
        c.x === nx && c.y === ny && c.kind === 'water');
      if (steppedTerrain === 'water' && waterCell && !waterCell.used) {
        waterCell.used = true;
        state.hunger = Math.min(100, state.hunger + 15);
        log('💧 水路の水を飲んだ。満腹度が回復した（' + state.hunger + '）。');
        particles(nx, ny, '#7dd3fc');
      }
      state.onWater = steppedTerrain === 'water';
      render();

      if (state.gem && nx === state.gem.x && ny === state.gem.y) {
        state.score += 5000;
        log('宝玉を手に入れた！');
        particles(nx, ny, '#7dd3fc');
        sfx.level();
        await sleep(500);
        endRun('clear');
        return true;
      }
      if (state.stairs && nx === state.stairs.x && ny === state.stairs.y) {
        log('階段を降りた。');
        await sleep(250);
        startFloor(state.floor + 1);
        await floorBanner('地下 ' + state.floor + ' 階');
        return true;
      }
      if (state.fountain && state.fountain.x === nx && state.fountain.y === ny) {
        state.fountain = null;
        state.hp = state.maxHp;
        state.poison = 0;
        log('泉の水を飲んだ！ HP全回復、毒も治った。');
        particles(nx, ny, '#7dd3fc');
        sfx.level();
        render();
        return true;
      }
      if (state.altar && state.altar.x === nx && state.altar.y === ny) {
        const choice = await showEvent('🗿', '祭壇',
          '古い祭壇だ。一度だけ祈ることができる。',
          [
            { id: 'enhance', label: '装備を強化', note: '装備中の武器と盾の+値が1上がる' },
            { id: 'uncurse', label: '呪いを解く', note: '持ち物の呪いを全て解く' },
            { id: 'leave', label: '立ち去る', note: 'あとで祈れる' },
          ]);
        if (choice !== 'leave') {
          // 効果がなかったときは祭壇を消費しない（装備してから祈り直せる）
          if (choice === 'enhance') {
            let n = 0;
            for (const slot of ['weapon', 'shield']) {
              const eq = equippedItem(slot);
              if (eq && eq.plus < 9) { eq.plus++; n++; }
            }
            if (n) state.altar = null;
            log(n ? '祭壇の光で装備が強化された！' : '装備していないので何も起きなかった…。');
          } else {
            let n = 0;
            const uncurseAll = items => {
              for (const i of items) {
                if (i.kind === 'equipment' && i.cursed) { i.cursed = false; n++; }
                if (Array.isArray(i.contents)) uncurseAll(i.contents);
              }
            };
            uncurseAll(state.inventory);
            if (n) state.altar = null;
            log(n ? '呪いが解けた！' : '呪われた物はなかった。');
          }
          particles(nx, ny, '#fde68a');
          sfx.level();
        }
        render();
        return true;
      }
      if (state.shopkeeper && state.shopkeeper.x === nx &&
          state.shopkeeper.y === ny) {
        log('店主「いらっしゃい！ 商品に乗れば買えるよ。盗むなら覚悟してね」');
        render();
        return true;
      }
      const shopIdx = state.shopItems.findIndex(i => i.x === nx && i.y === ny);
      if (shopIdx >= 0) {
        const shopItem = state.shopItems[shopIdx];
        if (!shopItem.item) shopItem.item = makeItem(shopItem.kind, state.floor);
        const item = shopItem.item;
        const choice = await showEvent('🏪', '店',
          itemDisplayName(item) + '：' + shopItem.price + 'ゴールド（所持 ' + state.gold + '）',
          [
            { id: 'buy', label: '買う', note: shopItem.price + 'ゴールド',
              disabled: state.gold < shopItem.price || state.inventory.length >= 12 },
            { id: 'steal', label: '盗む', note: '警備兵が襲ってくる',
              disabled: state.inventory.length >= 12 },
            { id: 'leave', label: 'やめる', note: '' },
          ]);
        if (choice === 'buy') {
          state.gold -= shopItem.price;
          state.shopItems.splice(shopIdx, 1);
          state.inventory.push(item);
          log(itemDisplayName(item) + 'を買った。');
          sfx.pickup();
        } else if (choice === 'steal') {
          state.shopItems.splice(shopIdx, 1);
          if (state.inventory.length < 12) state.inventory.push(item);
          state.wanted = true;
          log('盗んだ！ 警備兵が現れた！');
          sfx.trap();
          shakeBoard();
          for (let i = 0; i < 3; i++) {
            const cell = DIR_LIST
              .map(dd => ({ x: nx + dd.x * 2, y: ny + dd.y * 2 }))
              .find(c => inBoard(c.x, c.y) && !state.walls.has(key(c.x, c.y)) &&
                !enemyAt(c.x, c.y));
            if (cell) {
              const guard = makeEnemy('skeleton', cell.x, cell.y, state.floor + 6);
              guard.alert = true;
              state.enemies.push(guard);
            }
          }
        }
        render();
        return true;
      }
      if (state.chest && nx === state.chest.x && ny === state.chest.y) {
        state.chest = null;
        if (Math.random() < 0.2) {
          const mimic = makeEnemy('mimic', nx, ny, state.floor);
          mimic.alert = true;
          state.enemies.push(mimic);
          const escape = DIR_LIST
            .map(dd => ({ x: nx + dd.x, y: ny + dd.y }))
            .find(c => inBoard(c.x, c.y) && !state.walls.has(key(c.x, c.y)) && !enemyAt(c.x, c.y));
          if (escape) state.player = escape;
          log('宝箱はミミックだった！');
          sfx.trap();
          shakeBoard();
        } else if (state.inventory.length < 12) {
          const item = makeItem(pick(ITEM_KINDS), state.floor);
          state.inventory.push(item);
          log('宝箱から' + itemDisplayName(item) + 'を手に入れた！');
          particles(nx, ny);
          sfx.pickup();
        } else {
          const gold = 80 + state.floor * 10;
          state.gold += gold;
          log('宝箱から' + gold + 'ゴールド！');
          sfx.pickup();
        }
        render();
        return true;
      }
      const trap = state.hiddenTraps.find(h => h.x === nx && h.y === ny);
      if (trap) {
        state.hiddenTraps = state.hiddenTraps.filter(h => h !== trap);
        sfx.trap();
        shakeBoard();
        vibrate(80);
        if (trap.kind === 'warp') {
          const cells = warpCells();
          state.player = pick(cells);
          clearEntities();
          log('ワープ罠！ 別の場所へ飛ばされた。');
        } else if (trap.kind === 'sleep') {
          state.sleepTurns = 3;
          log('眠り罠！ 眠ってしまった…（3ターン行動不能）');
        } else if (trap.kind === 'mine') {
          state.hp -= 8;
          log('地雷だ！ 爆発で8ダメージ。');
          dmgNumber(nx, ny, '-8', 'hurt');
          for (const e of [...state.enemies]) {
            if (cheby(e, { x: nx, y: ny }) <= 1) {
              e.hp -= 8;
              if (e.hp <= 0) killEnemy(e);
            }
          }
          if (checkDeath()) return true;
        } else if (trap.kind === 'poisonArrow') {
          if (equippedSeals().has('poisonGuard')) log('毒矢罠！ しかし毒無効の印が防いだ。');
          else { state.poison = Math.max(state.poison, 4); log('毒矢罠！ 毒状態になった。'); }
        } else if (trap.kind === 'summon') {
          log('召喚の罠！ 魔物が現れた！');
          let summoned = 0;
          for (const d of DIR_LIST) {
            if (summoned >= 3) break;
            const sx = nx + d.x, sy = ny + d.y;
            if (inBoard(sx, sy) && !state.walls.has(key(sx, sy)) &&
                !enemyAt(sx, sy) && !allyAt(sx, sy) && Math.random() < 0.7) {
              const e = makeEnemy(monsterKindForFloor(state.floor), sx, sy, state.floor);
              e.alert = true;
              state.enemies.push(e);
              particles(sx, sy, '#c4b5fd');
              summoned++;
            }
          }
          if (!summoned) log('……しかし何も現れなかった。');
        } else if (trap.kind === 'spin') {
          const near = state.enemies.filter(e => cheby(e, { x: nx, y: ny }) <= 2);
          for (const e of near) e.confused = Math.max(e.confused, 3);
          const swapTarget = near[0];
          if (swapTarget) {
            const px = state.player.x, py = state.player.y;
            state.player = { x: swapTarget.x, y: swapTarget.y };
            swapTarget.x = px;
            swapTarget.y = py;
            clearEntities();
            log('回転の罠！ ' + MONSTERS[swapTarget.kind].name +
              'と位置が入れ替わり、周囲の敵が混乱した！');
          } else {
            state.faceDir = pick(DIR_LIST);
            log('回転の罠！ 目が回って向きが変わった…。');
          }
        } else if (trap.kind === 'pit') {
          if (state.floor >= MAX_FLOOR && !state.endless) {
            log('落とし穴だが、これ以上深くはない。');
          } else {
            log('落とし穴！ 次の階へ落ちた…。');
            render();
            await sleep(400);
            startFloor(state.floor + 1);
            await floorBanner('地下 ' + state.floor + ' 階');
            return true;
          }
        }
        render();
        return true;
      }
      const itemIdx = state.floorItems.findIndex(i => i.x === nx && i.y === ny);
      if (itemIdx >= 0) {
        const floorItem = state.floorItems[itemIdx];
        if (state.inventory.length >= 12) {
          log('持ち物がいっぱいで拾えない。');
        } else {
          state.floorItems.splice(itemIdx, 1);
          const item = floorItem.item || makeItem(floorItem.kind, state.floor);
          state.inventory.push(item);
          const rare = item.kind === 'equipment' &&
            ((item.seals && item.seals.length) || item.plus >= 2);
          log((rare ? '✨ ' : '') + itemDisplayName(item) + 'を拾った。' +
            (rare ? ' レアな装備だ！' : ''));
          if (rare) {
            particles(nx, ny, '#fde68a');
            levelRing(nx, ny);
            vibrate([25, 40, 25]);
            sfx.level();
          } else sfx.pickup();
        }
        render();
        return true;
      }
    }
    return true;
  }
  async function useSpecial() {
    if (!state.playing || state.busy || state.padEditing || overlayOpen()) return;
    if (state.sleepTurns > 0) { log('眠っていて必殺技が出せない…。'); return; }
    if (state.special < 100) {
      log('必殺技ゲージは' + state.special + '%。攻撃・被弾・撃破で溜まる。');
      return;
    }
    state.special = 0;
    state.busy = true;
    log('⚡ 必殺技「旋風斬」！ 周囲の敵を薙ぎ払った！');
    knightAttackAnim();
    shakeBoard();
    vibrate([60, 40, 90]);
    sfx.level();
    levelRing(state.player.x, state.player.y);
    const dmg = playerAtk() * 2 + 10;
    for (const enemy of [...state.enemies]) {
      if (!state.playing) break;
      if (cheby(enemy, state.player) > 2) continue;
      enemy.hp -= dmg;
      enemy.alert = true;
      dmgNumber(enemy.x, enemy.y, dmg + '!', 'crit');
      slashFx(enemy.x, enemy.y,
        { x: enemy.x - state.player.x, y: enemy.y - state.player.y });
      particles(enemy.x, enemy.y, '#fde68a');
      flashEntity('e' + enemy.id);
      if (enemy.hp <= 0) killEnemy(enemy, true);
    }
    render();
    await sleep(520);
    if (state.playing) await enemyTurn();
    state.busy = false;
  }
  function overlayOpen() {
    return [...document.querySelectorAll('.overlay')]
      .some(el => !el.classList.contains('hidden'));
  }
  async function takeTurn(dirName) {
    // メニュー・持ち物・ヘルプ・イベント選択・ゲームオーバー表示中は
    // キーボード／スワイプ／パッドのどれでもターンを進めない
    if (!state.playing || state.busy || state.padEditing || overlayOpen()) return;
    if (state.diagLock && DIRS[dirName] && DIRS[dirName].x && DIRS[dirName].y) {
      return;  // 斜めロック中は斜め入力を無効化
    }
    if (state.dashMode && !state.faceMode && dirName !== 'wait' &&
        state.sleepTurns <= 0) {
      state.busy = true;
      const d = DIRS[dirName];
      for (let stepCount = 0; stepCount < 40 && state.playing; stepCount++) {
        const nx = state.player.x + d.x, ny = state.player.y + d.y;
        if (!inBoard(nx, ny) || state.walls.has(key(nx, ny))) break;
        if (d.x && d.y &&
            (state.walls.has(key(state.player.x + d.x, state.player.y)) ||
             state.walls.has(key(state.player.x, state.player.y + d.y)))) break;
        if (enemyAt(nx, ny)) break;
        if (allyAt(nx, ny)) break;
        if (state.floorItems.some(i => i.x === nx && i.y === ny)) break;
        if (state.shopItems.some(i => i.x === nx && i.y === ny)) break;
        if (state.stairs && state.stairs.x === nx && state.stairs.y === ny) break;
        if (state.gem && state.gem.x === nx && state.gem.y === ny) break;
        if (state.chest && state.chest.x === nx && state.chest.y === ny) break;
        if (state.fountain && state.fountain.x === nx && state.fountain.y === ny) break;
        if (state.altar && state.altar.x === nx && state.altar.y === ny) break;
        if (state.shopkeeper && state.shopkeeper.x === nx &&
            state.shopkeeper.y === ny) break;
        state.actedCombat = false;
        const floorBefore = state.floor;
        const trapsBefore = state.hiddenTraps.length;
        const consumed = await playerStep(dirName);
        if (!consumed || !state.playing) break;
        // 罠（ワープ／眠り／地雷／毒矢／落とし穴）で状況が変わったら
        // その1手の敵ターンだけ通常どおり回してダッシュを止める。
        // 止めないと、眠ったまま・別フロア・ワープ先から走り続けてしまう
        const interrupted = state.floor !== floorBefore ||
          state.hiddenTraps.length !== trapsBefore ||
          state.sleepTurns > 0 ||
          state.player.x !== nx || state.player.y !== ny;
        await enemyTurn();
        if (!state.playing || interrupted) break;
        if (state.enemies.some(e => cheby(e, state.player) <= 1)) break;
        await sleep(55);
      }
      state.busy = false;
      return;
    }
    if (state.faceMode && dirName !== 'wait') {
      const d = DIRS[dirName];
      state.faceDir = { x: d.x, y: d.y };
      if (d.x) state.facing = d.x;
      render();
      return;  // 向き変更はターン消費なし
    }
    if (state.faceMode && dirName === 'wait') {
      dirName = Object.keys(DIRS).find(k =>
        DIRS[k].x === state.faceDir.x && DIRS[k].y === state.faceDir.y) || 'right';
      const tx = state.player.x + state.faceDir.x;
      const ty = state.player.y + state.faceDir.y;
      if (!enemyAt(tx, ty)) {
        state.busy = true;
        state.actedCombat = true;
        lunge('player', state.faceDir);
        knightAttackAnim();
        slashFx(tx, ty, state.faceDir);
        log('空を切った。');
        render();
        await sleep(480);
        await enemyTurn();
        state.busy = false;
        return;
      }
      // 敵がいれば通常攻撃へ（移動はしない）
    }
    state.busy = true;
    if (state.sleepTurns > 0) {
      state.sleepTurns--;
      log('眠っている…（残り' + state.sleepTurns + 'ターン）');
      render();
      await sleep(220);
      await enemyTurn();
      state.busy = false;
      return;
    }
    state.actedCombat = false;
    const consumed = await playerStep(dirName);
    if (!state.playing) { state.busy = false; return; }
    if (consumed) {
      await sleep(state.actedCombat ? 480 : 40);  // 攻撃時だけ一呼吸
      await enemyTurn();
    }
    state.busy = false;
  }

  /* --- 持ち物 --- */
  function toggleEquip(index) {
    if (state.sleepTurns > 0) { log('眠っていて操作できない…。'); return false; }
    const item = state.inventory[index];
    if (!item || item.kind !== 'equipment') return false;
    if (item.equipped) {
      if (item.cursed) { log('呪われていて外せない！ 解呪の巻物が必要だ。'); return false; }
      item.equipped = false;
      log(equipmentName(item) + 'を外した。');
    } else {
      const current = equippedItem(item.slot);
      if (current) {
        if (current.cursed) { log('呪われた装備が外せない！'); return false; }
        current.equipped = false;
      }
      item.equipped = true;
      log(equipmentName(item) + 'を装備した！' +
        (item.cursed ? ' ……呪われている！ 外せなくなった。' : ''));
      sfx.pickup();
    }
    render();
    saveRun();
    return true;
  }
  /* 持ち物ソート: 装備中を先頭に、カテゴリ順（装備→ポーション→巻物→杖→
     鞄→食料→矢→その他）、同カテゴリ内は名前順で安定ソート。ターン消費なし。 */
  function itemCategoryRank(item) {
    if (item.kind === 'equipment') return 0;
    if (item.kind.startsWith('potion')) return 1;
    if (item.kind.startsWith('scroll')) return 2;
    if (item.kind.startsWith('wand')) return 3;
    const def = ITEM_DEFS[item.kind];
    if (def && def.bag) return 4;
    if (item.kind.startsWith('bread')) return 5;
    if (item.kind === 'arrows') return 6;
    return 7;
  }
  function sortInventory() {
    state.inventory = state.inventory
      .map((item, i) => ({ item, i }))
      .sort((a, b) => {
        const ea = a.item.equipped ? 0 : 1;
        const eb = b.item.equipped ? 0 : 1;
        if (ea !== eb) return ea - eb;
        const ra = itemCategoryRank(a.item);
        const rb = itemCategoryRank(b.item);
        if (ra !== rb) return ra - rb;
        if (a.item.kind === 'equipment' && b.item.kind === 'equipment') {
          if (a.item.slot !== b.item.slot) return a.item.slot === 'weapon' ? -1 : 1;
          const pa = (a.item.atk || 0) + (a.item.def || 0) + (a.item.plus || 0);
          const pb = (b.item.atk || 0) + (b.item.def || 0) + (b.item.plus || 0);
          if (pa !== pb) return pb - pa;
        }
        const na = itemDisplayName(a.item);
        const nb = itemDisplayName(b.item);
        if (na !== nb) return na < nb ? -1 : 1;
        return a.i - b.i;
      })
      .map(e => e.item);
    saveRun();
  }
  function openInventory() {
    if (!state.playing || state.busy) return;
    const box = $('#inventoryList');
    const countEl = $('#inventoryCount');
    if (countEl) countEl.textContent = state.inventory.length + ' / 12';
    box.innerHTML = '';
    if (!state.inventory.length) {
      box.innerHTML = '<p class="invEmpty">何も持っていない。</p>';
    }
    const hasBag = state.inventory.some(i => ITEM_DEFS[i.kind] && ITEM_DEFS[i.kind].bag);
    state.inventory.forEach((item, index) => {
      const def = ITEM_DEFS[item.kind];
      const row = document.createElement('div');
      row.className = 'invRow';
      const iconName = item.kind === 'equipment'
        ? (item.slot === 'weapon' ? 'sword' : 'shield') : (def ? def.icon : 'potion');
      row.innerHTML = img(iconName) +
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
          toggleEquip(index);  // 装備の付け外しはターン消費なし
          openInventory();
        });
      } else if (def && def.bag) {
        if (item.contents && item.contents.length) {
          addBtn('出す', async () => { await takeFromBag(index); openInventory(); });
        }
      } else {
        addBtn(def && def.wand ? '振る' : '使う', () => useItem(index));
      }
      if (hasBag && !(def && def.bag) && !item.equipped) {
        addBtn('鞄へ', async () => { await putIntoBag(index); openInventory(); });
      }
      if (!item.equipped) {
        addBtn('置く', () => { dropItem(index); openInventory(); });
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
    await sleep(480);
    await enemyTurn();
    state.busy = false;
  }
  async function putIntoBag(index) {
    if (state.sleepTurns > 0) { log('眠っていて操作できない…。'); return; }
    const item = state.inventory[index];
    const candidates = state.inventory
      .map((i, bagIdx) => ({ i, bagIdx }))
      .filter(({ i }) => {
      const def = ITEM_DEFS[i.kind];
      if (!def || !def.bag) return false;
      if (bagUsesLeft(i) === 0) return false;
      if (i.kind === 'bagSave') return i.contents.length < 4;
      if (i.kind === 'bagFuse') {
        return item.kind === 'equipment' && i.contents.length < 2 &&
          (i.contents.length === 0 || i.contents[0].slot === item.slot);
      }
      if (i.kind === 'bagEnhance') return item.kind === 'equipment';
      if (i.kind === 'bagIdentify') {
        const def = ITEM_DEFS[item.kind];
        return item.kind !== 'equipment' && def && def.unidentified &&
          !state.identified[item.kind] && i.contents.length < 3;
      }
      if (i.kind === 'bagUncurse') {
        return item.kind === 'equipment' && item.cursed &&
          i.contents.length < 2;
      }
      if (i.kind === 'bagChange') return i.contents.length < 3;
      if (i.kind === 'bagBottomless') return true;
        return false;
      });
    const allBags = state.inventory
      .map((i, bagIdx) => ({ i, bagIdx }))
      .filter(({ i }) => ITEM_DEFS[i.kind] && ITEM_DEFS[i.kind].bag);
    if (!allBags.length) { log('鞄を持っていない。'); return; }
    if (!candidates.length) { log('入れられる鞄がない（満杯か装備専用）。'); return; }
    let bagIndex = candidates[0].bagIdx;
    if (allBags.length > 1) {
      closeInventory();
      const choice = await showEvent('🎒', 'どの鞄に入れる？',
        itemDisplayName(item) + 'の入れ先を選んでください。',
        [...allBags.map(({ i, bagIdx }, n) => {
          const ok = candidates.some(c => c.bagIdx === bagIdx);
          return {
            id: String(bagIdx),
            label: ITEM_DEFS[i.kind].name + ' ' + (n + 1),
            disabled: !ok,
            note: (!ok ? (i.kind === 'bagSave' ? '満杯（4/4）' :
                i.kind === 'bagFuse' ? '装備専用／合成不可' :
                i.kind === 'bagIdentify' ? '未識別の物専用／満杯（3/3）' :
                i.kind === 'bagUncurse' ? '呪われた装備専用／満杯（2/2）' :
                i.kind === 'bagChange' ? '満杯（3/3）' :
                '装備専用') :
              i.kind === 'bagSave' ? '中身 ' + i.contents.length + '/4' :
              i.kind === 'bagFuse' ? '中身 ' + i.contents.length + '/2（合成）' :
              i.kind === 'bagIdentify' ? '入れた物の正体が分かる（' +
                i.contents.length + '/3）' :
              i.kind === 'bagUncurse' ? '入れた装備の呪いを解く（' +
                i.contents.length + '/2）' :
              i.kind === 'bagChange' ? '入れた物が別の物に変化する（' +
                i.contents.length + '/3）' :
              i.kind === 'bagBottomless' ? '入れた物がゴールドに変わる' :
              '入れた装備が+1になる') +
              (bagUsesLeft(i) !== null ? '（残り' + bagUsesLeft(i) + '回）' : ''),
          };
        }), { id: 'cancel', label: 'やめる', note: '' }]);
      if (choice === 'cancel') return;
      bagIndex = Number(choice);
    }
    const bag = state.inventory[bagIndex];
    state.inventory.splice(index, 1);
    if (bag.kind === 'bagEnhance') {
      item.plus = Math.min(9, item.plus + 1);
      log('強化の鞄！ ' + equipmentName(item) + 'になった。');
      state.inventory.push(item);
      sfx.level();
    } else if (bag.kind === 'bagFuse') {
      bag.contents.push(item);
      log(itemDisplayName(item) + 'を合成の鞄に入れた。');
      if (bag.contents.length === 2) {
        const [a, b] = bag.contents;
        const seals = [...new Set([...(a.seals || []), ...(b.seals || [])])];
        const fused = { ...a, plus: Math.min(9, a.plus + b.plus + 1),
          seals, cursed: false, equipped: false };
        bag.contents = [fused];
        log('合成成功！ ' + equipmentName(fused) + 'になった。');
        sfx.level();
      }
    } else if (bag.kind === 'bagIdentify') {
      bag.contents.push(item);
      state.identified[item.kind] = true;
      log('識別の鞄！ 正体は' + ITEM_DEFS[item.kind].name + 'だった。');
      sfx.level();
    } else if (bag.kind === 'bagUncurse') {
      bag.contents.push(item);
      item.cursed = false;
      log('解呪の鞄！ ' + equipmentName(item) + 'の呪いが解けた。');
      sfx.level();
    } else if (bag.kind === 'bagChange') {
      let changed;
      if (item.kind === 'equipment') {
        changed = makeEquipment(state.floor);
      } else {
        let newKind = pick(ITEM_KINDS);
        for (let retry = 0; retry < 8 &&
            (newKind === item.kind || newKind === 'equipment' ||
             (ITEM_DEFS[newKind] && ITEM_DEFS[newKind].bag)); retry++) {
          newKind = pick(ITEM_KINDS);
        }
        changed = makeItem(newKind, state.floor);
      }
      bag.contents.push(changed);
      log('変化の鞄！ ' + itemDisplayName(item) + 'が' +
        itemDisplayName(changed) + 'に変化した！');
      particles(state.player.x, state.player.y, '#f0abfc');
      sfx.level();
    } else if (bag.kind === 'bagBottomless') {
      const value = item.kind === 'equipment'
        ? 30 + (item.plus || 0) * 20 + ((item.seals || []).length) * 30
        : 20 + state.floor * 2;
      state.gold += value;
      log('底抜けの鞄！ ' + itemDisplayName(item) + 'が' + value +
        'ゴールドに変わった。');
      sfx.coin();
    } else {
      bag.contents.push(item);
      log(itemDisplayName(item) + 'を保存の鞄に入れた。');
    }
    if (bag.kind !== 'bagSave') {
      bag.uses = bagUsesLeft(bag) - 1;
      if (bag.uses <= 0) {
        state.inventory.splice(state.inventory.indexOf(bag), 1);
        let spilled = 0;
        for (const c of bag.contents || []) {
          if (state.inventory.length < 12) state.inventory.push(c);
          else {
            state.floorItems.push({ x: state.player.x, y: state.player.y,
              kind: c.kind, item: c });
            spilled++;
          }
        }
        log(ITEM_DEFS[bag.kind].name + 'は回数を使い切って壊れた。' +
          (spilled ? '中身が足元にこぼれた。' : ''));
        sfx.trap();
      }
    }
    render();
    saveRun();
  }
  function dropItem(index) {
    if (state.sleepTurns > 0) { log('眠っていて操作できない…。'); return; }
    const item = state.inventory[index];
    if (!item || item.equipped) return;
    if (state.floorItems.some(i => i.x === state.player.x && i.y === state.player.y) ||
        state.shopItems.some(i => i.x === state.player.x && i.y === state.player.y)) {
      log('足元に物があって置けない。少し移動してから置こう。');
      return;
    }
    const onFacility = [state.stairs, state.gem, state.chest, state.fountain,
      state.altar, state.shopkeeper].some(f =>
      f && f.x === state.player.x && f.y === state.player.y);
    if (onFacility) {
      log('ここには置けない。少し移動してから置こう。');
      return;
    }
    state.inventory.splice(index, 1);
    state.floorItems.push({ x: state.player.x, y: state.player.y,
      kind: item.kind, item });
    log(itemDisplayName(item) + 'を置いた。');
    render();
    saveRun();
  }
  async function takeFromBag(index) {
    if (state.sleepTurns > 0) { log('眠っていて操作できない…。'); return; }
    const bag = state.inventory[index];
    if (!bag.contents || !bag.contents.length) return;
    if (state.inventory.length >= 12) { log('持ち物がいっぱいで出せない。'); return; }
    let takeIdx = 0;
    if (bag.contents.length > 1) {
      closeInventory();
      const choice = await showEvent('🎒', 'どれを取り出す？',
        ITEM_DEFS[bag.kind].name + 'の中身から選んでください。',
        [...bag.contents.map((c, n) => ({
          id: String(n), label: itemDisplayName(c), note: itemNote(c),
        })), { id: 'cancel', label: 'やめる', note: '' }]);
      if (choice === 'cancel') return;
      takeIdx = Number(choice);
    }
    const item = bag.contents.splice(takeIdx, 1)[0];
    state.inventory.push(item);
    log(itemDisplayName(item) + 'を鞄から出した。');
    render();
    saveRun();
  }
  async function useItem(index) {
    const item = state.inventory[index];
    if (!item || state.busy) return;
    if (state.sleepTurns > 0) { log('眠っていてアイテムが使えない…。'); return; }
    const kind = item.kind;
    closeInventory();
    state.busy = true;
    let used = true;
    const wasUnidentified = ITEM_DEFS[kind] && ITEM_DEFS[kind].unidentified &&
      !state.identified[kind];
    const nearestEnemy = () => [...state.enemies]
      .sort((a, b) => manhattan(a, state.player) - manhattan(b, state.player))[0];
    if (kind === 'potionHeal') {
      const healed = Math.min(20, state.maxHp - state.hp);
      state.hp += healed;
      dmgNumber(state.player.x, state.player.y, '+' + healed, 'heal');
      log('回復ポーションを使った。HPが' + healed + '回復。');
      sfx.pickup();
    } else if (kind === 'potionPoison') {
      if (equippedSeals().has('poisonGuard')) log('毒ポーションだった！ しかし毒無効の印が防いだ。');
      else { state.poison = Math.max(state.poison, 5); log('毒ポーションだった！ 毒状態になった…。'); }
      sfx.trap();
    } else if (kind === 'potionAntidote') {
      state.poison = 0;
      log('解毒ポーションを使った。毒が治った。');
      sfx.pickup();
    } else if (kind === 'potionPower') {
      state.baseAtk++;
      log('力のポーション！ 基礎攻撃力が上がった（ATK ' + playerAtk() + '）。');
      particles(state.player.x, state.player.y, '#fda4af');
      sfx.level();
    } else if (kind === 'scrollRecruit') {
      const target = [...state.enemies]
        .filter(e => !e.boss && e.kind !== 'mimic' &&
          cheby(e, state.player) <= 4 && hasLineOfSight(state.player, e))
        .sort((a, b) => cheby(a, state.player) - cheby(b, state.player))[0];
      if ((state.allies || []).length >= 2) {
        log('仲間はもう2体いる。これ以上は連れていけない。');
        used = false;
      } else if (!target) {
        log('近くに勧誘できる敵がいない…。');
        used = false;
      } else {
        state.enemies = state.enemies.filter(e => e !== target);
        state.allies = state.allies || [];
        state.allies.push({
          id: target.id, kind: target.kind, x: target.x, y: target.y,
          hp: Math.max(target.hp, Math.ceil(target.maxHp / 2)),
          maxHp: target.maxHp, atk: target.atk, def: target.def,
        });
        updateRecords(r => { r.recruited++; });
        log('💚 ' + MONSTERS[target.kind].name + 'が仲間になった！');
        particles(target.x, target.y, '#a7f3d0');
        levelRing(target.x, target.y);
        sfx.level();
        checkAchievements();
      }
    } else if (kind === 'scrollConfuse') {
      let n = 0;
      for (const e of state.enemies) {
        if (cheby(e, state.player) <= 3) { e.confused = 5; e.alert = true; n++; }
      }
      log('混乱の巻物！ ' + n + '体の敵が混乱した。');
      sfx.level();
    } else if (kind === 'breadLarge') {
      state.hunger = 100;
      log('大きなパンを食べた。満腹だ！');
      sfx.pickup();
    } else if (kind === 'bread') {
      state.hunger = Math.min(100, state.hunger + 60);
      log('パンを食べた。満腹度' + state.hunger + '。');
      sfx.pickup();
    } else if (kind === 'scrollIdentify') {
      for (const k of Object.keys(ITEM_DEFS)) state.identified[k] = true;
      log('識別の巻物！ 持ち物すべての正体が分かった。');
      sfx.level();
    } else if (kind === 'scrollUncurse') {
      let count = 0;
      const uncurseAll = items => {
        for (const i of items) {
          if (i.kind === 'equipment' && i.cursed) { i.cursed = false; count++; }
          if (Array.isArray(i.contents)) uncurseAll(i.contents);
        }
      };
      uncurseAll(state.inventory);
      log('解呪の巻物！ ' + (count ? count + '個の呪いが解けた。' : '呪われた装備はなかった。'));
      sfx.level();
    } else if (kind === 'scrollReturn') {
      log('帰還の巻物！ 地上へ戻る…。');
      state.inventory.splice(index, 1);
      if (wasUnidentified) state.identified[kind] = true;
      sfx.level();
      await sleep(500);
      endRun('return');
      state.busy = false;
      return;
    } else if (kind === 'scrollWarp') {
      const cells = warpCells();
      particles(state.player.x, state.player.y, '#c4b5fd');
      state.player = pick(cells);
      clearEntities();
      log('ワープの巻物！ 別の場所へ飛んだ。');
      sfx.level();
    } else if (kind === 'scrollBlast') {
      const targets = state.enemies.filter(e => cheby(e, state.player) <= 2);
      shakeBoard();
      vibrate(80);
      for (const enemy of targets) {
        enemy.hp -= 15;
        enemy.alert = true;
        dmgNumber(enemy.x, enemy.y, '15', 'crit');
        flashEntity('e' + enemy.id);
      }
      log('爆発の巻物！ 周囲の敵に15ダメージ。');
      await sleep(180);
      for (const enemy of targets.filter(e => e.hp <= 0)) killEnemy(enemy);
    } else if (kind === 'arrows' || kind === 'wandFire' ||
      kind === 'wandSleep' || kind === 'wandWarp') {
      let target = null;
      let rayEnd = { ...state.player };
      for (let s = 1; s <= 12; s++) {
        const rx = state.player.x + state.faceDir.x * s;
        const ry = state.player.y + state.faceDir.y * s;
        if (!inBoard(rx, ry) || state.walls.has(key(rx, ry))) break;
        if (state.faceDir.x && state.faceDir.y &&
            (state.walls.has(key(rx - state.faceDir.x, ry)) ||
             state.walls.has(key(rx, ry - state.faceDir.y)))) break;
        rayEnd = { x: rx, y: ry };
        target = enemyAt(rx, ry);
        if (target) break;
      }
      if (!target) {
        await projectile(state.player.x, state.player.y, rayEnd.x, rayEnd.y,
          PROJECTILE_ART[kind]);
        log('向いた方向に敵はいなかった…外れた。');
      } else if (kind === 'wandSleep') {
        await projectile(state.player.x, state.player.y, target.x, target.y, PROJECTILE_ART.wandSleep);
        target.sleep = 5;
        target.alert = true;
        log(MONSTERS[target.kind].name + 'を眠らせた！');
        sfx.level();
      } else if (kind === 'wandWarp') {
        await projectile(state.player.x, state.player.y, target.x, target.y, PROJECTILE_ART.wandWarp);
        const cells = warpCells();
        const dest = pick(cells);
        target.x = dest.x;
        target.y = dest.y;
        clearEntities();
        log(MONSTERS[target.kind].name + 'をワープさせた！');
        sfx.level();
      } else {
        const dmg = kind === 'arrows' ? 8 : 12;
        await projectile(state.player.x, state.player.y, target.x, target.y,
          PROJECTILE_ART[kind]);
        target.hp -= dmg;
        target.alert = true;
        dmgNumber(target.x, target.y, String(dmg), 'crit');
        flashEntity('e' + target.id);
        log((kind === 'arrows' ? '矢を放った！ ' : '炎の杖！ ') +
          MONSTERS[target.kind].name + 'に' + dmg + 'ダメージ。');
        sfx.slash();
        await sleep(160);
        if (target.hp <= 0) killEnemy(target);
      }
      if (used && ITEM_DEFS[kind].wand) {
        item.charges--;
        if (item.charges <= 0) {
          log('杖は砕け散った。');
        } else {
          used = false; // 杖は残る（ターンだけ消費）
          if (wasUnidentified) {
            state.identified[kind] = true;
            log('（' + state.aliases[kind] + 'の正体は' + ITEM_DEFS[kind].name + 'だった）');
          }
          render();
          await sleep(160);
          await enemyTurn();
          state.busy = false;
          return;
        }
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
    await enemyTurn();
    state.busy = false;
  }

  /* --- 初回チュートリアル（段階表示、2回目以降は出さない） --- */
  const TUTORIAL_KEY = 'knight_dungeon_tutorial_done';
  const TUTORIAL_STEPS = [
    '👋 8方向パッドで移動してみよう',
    '⚔ 敵にぶつかると攻撃できる',
    '☰ 右下のメニューから持ち物を使える',
    '🧭 向き変更モードで、矢や杖を狙った方向に撃てる',
  ];
  let tutorialStep = -1;
  function updateTutorial() {
    const tip = $('#tutorialTip');
    if (!tip) return;
    if (tutorialStep < 0 || tutorialStep >= TUTORIAL_STEPS.length) {
      tip.classList.add('hidden');
      return;
    }
    $('#tutorialText').textContent = TUTORIAL_STEPS[tutorialStep];
    tip.classList.remove('hidden');
  }
  function startTutorial() {
    try {
      if (localStorage.getItem(TUTORIAL_KEY)) return;
    } catch (_) { return; }
    tutorialStep = 0;
    updateTutorial();
  }
  function tutorialAdvance(eventName) {
    if (tutorialStep < 0) return;
    const order = { move: 0, attack: 1, menu: 2, face: 3 };
    if (order[eventName] === undefined || order[eventName] < tutorialStep) return;
    tutorialStep = order[eventName] + 1;
    if (tutorialStep >= TUTORIAL_STEPS.length) {
      tutorialStep = -1;
      try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch (_) {}
      log('チュートリアル完了！ 地下30階の宝玉を目指そう。');
    }
    updateTutorial();
  }

  /* --- 入力・初期化 --- */
  document.querySelectorAll('.padOverlay button').forEach(btn => {
    btn.addEventListener('pointerdown', event => {
      if (btn.closest('.padOverlay').classList.contains('editing')) return;
      event.preventDefault();
      event.stopPropagation();
      takeTurn(btn.dataset.dir);
    });
  });
  let touchStart = null;
  boardEl.addEventListener('touchstart', event => {
    // ボタン／パッド上から始まったタッチは盤面スワイプにしない
    // （☰を押して指を滑らせるとメニューの裏で移動してしまう防止）
    if (event.target.closest && event.target.closest('button,.padOverlay')) {
      touchStart = null;
      return;
    }
    const t = event.touches[0];
    touchStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  boardEl.addEventListener('touchend', event => {
    if (!touchStart) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;
    touchStart = null;
    if (Math.hypot(dx, dy) < 24) return;
    const angle = Math.atan2(dy, dx);
    const sector = Math.round(angle / (Math.PI / 4));
    const dirs = ['right', 'downRight', 'down', 'downLeft',
      'left', 'upLeft', 'up', 'upRight'];
    takeTurn(dirs[(sector + 8) % 8]);
  }, { passive: true });
  document.addEventListener('keydown', event => {
    const map = {
      ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
      w: 'up', s: 'down', a: 'left', d: 'right',
      q: 'upLeft', e: 'upRight', z: 'downLeft', c: 'downRight',
      ' ': 'wait',
    };
    if (event.key === 'x' || event.key === 'f') {
      event.preventDefault();
      useSpecial();
      return;
    }
    const dir = map[event.key];
    if (dir) { event.preventDefault(); takeTurn(dir); }
  });
  $('#menuBtn').addEventListener('pointerdown', event => {
    event.preventDefault();
    event.stopPropagation();
    if (state.padEditing) return;
    tutorialAdvance('menu');
    $('#menuRecords').textContent = recordsText();
    $('#menuOverlay').classList.remove('hidden');
  });
  $('#faceBtn').addEventListener('pointerdown', event => {
    event.preventDefault();
    event.stopPropagation();
    if (state.padEditing) return;
    state.faceMode = !state.faceMode;
    if (state.faceMode) tutorialAdvance('face');
    $('#faceBtn').classList.toggle('on', state.faceMode);
    log(state.faceMode
      ? '向き変更モードON：方向キーで向きだけ変える。中央（・）で攻撃。'
      : '向き変更モードOFF');
    render();
  });
  $('#dashBtn').addEventListener('pointerdown', event => {
    event.preventDefault();
    event.stopPropagation();
    if (state.padEditing) return;
    state.dashMode = !state.dashMode;
    $('#dashBtn').classList.toggle('on', state.dashMode);
    log(state.dashMode ? 'ダッシュモードON：方向入力で一気に進む。' : 'ダッシュモードOFF');
  });
  $('#diagBtn').addEventListener('pointerdown', event => {
    event.preventDefault();
    event.stopPropagation();
    if (state.padEditing) return;
    state.diagLock = !state.diagLock;
    $('#diagBtn').classList.toggle('on', state.diagLock);
    log(state.diagLock ? '斜めロックON：斜め入力を無効化。' : '斜めロックOFF');
  });
  const specialBtnEl = $('#specialBtn');
  if (specialBtnEl) {
    specialBtnEl.addEventListener('pointerdown', event => {
      event.preventDefault();
      event.stopPropagation();
      if (state.padEditing) return;
      useSpecial();
    });
  }
  const tutorialCloseBtn = $('#tutorialCloseBtn');
  if (tutorialCloseBtn) {
    tutorialCloseBtn.addEventListener('click', () => {
      tutorialStep = -1;
      try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch (_) {}
      updateTutorial();
    });
  }
  $('#helpBtn').addEventListener('click', () => {
    $('#menuOverlay').classList.add('hidden');
    $('#helpOverlay').classList.remove('hidden');
  });
  $('#helpCloseBtn').addEventListener('click', () => {
    $('#helpOverlay').classList.add('hidden');
  });
  $('#menuCloseBtn').addEventListener('click', () => {
    $('#menuOverlay').classList.add('hidden');
  });
  $('#soundMenuBtn').addEventListener('click', () => {
    soundOn = !soundOn;
    $('#soundState').textContent = soundOn ? 'オン' : 'オフ';
    $('#soundBtn').textContent = soundOn ? '♪' : '✕';
  });
  $('#inventoryBtn').addEventListener('click', () => {
    if (state.busy) return;
    $('#menuOverlay').classList.add('hidden');
    openInventory();
  });
  $('#inventoryCloseBtn').addEventListener('click', closeInventory);
  $('#inventorySortBtn').addEventListener('click', () => {
    sortInventory();  // ソートはターン消費なし
    openInventory();
  });
  async function confirmOverwriteSave() {
    if (!loadRun()) return true;
    const choice = await showEvent('⚠', '最初から',
      '中断中の冒険がある。最初から潜ると中断データは消える。',
      [
        { id: 'yes', label: '最初から潜る', note: '中断データは消える' },
        { id: 'no', label: 'やめる', note: '' },
      ]);
    return choice === 'yes';
  }
  $('#startBtn').addEventListener('click', async () => {
    if (await confirmOverwriteSave()) startGame(null);
  });
  $('#endlessBtn').addEventListener('click', async () => {
    if (await confirmOverwriteSave()) startGame(null, { endless: true });
  });
  const dailyBtn = $('#dailyBtn');
  if (dailyBtn) {
    dailyBtn.addEventListener('click', async () => {
      if (await confirmOverwriteSave()) {
        const now = new Date();
        const pad2 = n => String(n).padStart(2, '0');
        const today = now.getFullYear() + '-' + pad2(now.getMonth() + 1) +
          '-' + pad2(now.getDate());
        startGame(null, { daily: today });
      }
    });
  }
  $('#warehouseSortBtn').addEventListener('click', () => {
    const town = loadTown();
    town.warehouse = sortTownItems(town.warehouse);
    saveTown(town);
    renderTown();
  });
  document.querySelectorAll('.diffBtn').forEach(btn => {
    btn.addEventListener('click', () => {
      applyDifficulty(btn.dataset.diff);
      log('難易度：' + DIFFICULTY_LABEL[btn.dataset.diff]);
    });
  });
  const achievementsBtn = $('#achievementsBtn');
  if (achievementsBtn) {
    achievementsBtn.addEventListener('click', () => {
      $('#menuOverlay').classList.add('hidden');
      $('#achievementsList').innerHTML = achievementsHtml();
      $('#achievementsOverlay').classList.remove('hidden');
    });
  }
  const achievementsCloseBtn = $('#achievementsCloseBtn');
  if (achievementsCloseBtn) {
    achievementsCloseBtn.addEventListener('click', () => {
      $('#achievementsOverlay').classList.add('hidden');
    });
  }
  // アプリを離れる・画面を切り替える時にオートセーブ
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveRun();
  });
  if (window.addEventListener) window.addEventListener('pagehide', () => saveRun());
  $('#continueBtn').addEventListener('click', () => startGame(loadRun()));
  $('#retryBtn').addEventListener('click', () => {
    $('#overOverlay').classList.add('hidden');
    startGame(null, { endless: state.endless });
  });
  $('#overBackBtn').addEventListener('click', () => {
    $('#overOverlay').classList.add('hidden');
    $('#gameScreen').classList.add('hidden');
    $('#startScreen').classList.remove('hidden');
    document.body.classList.remove('playing');
    state.playing = false;
    renderTown();
    refreshStartScreen();
  });
  $('#backToStartBtn').addEventListener('click', () => {
    if (state.busy) return;
    saveRun();
    $('#menuOverlay').classList.add('hidden');
    $('#gameScreen').classList.add('hidden');
    $('#startScreen').classList.remove('hidden');
    document.body.classList.remove('playing');
    state.playing = false;
    renderTown();
    refreshStartScreen();
  });
  $('#restartBtn').addEventListener('click', async () => {
    if (state.busy) return;
    const choice = await showEvent('⚠', '最初から',
      '現在の冒険を捨てて最初から潜る？ 持ち物は失われる。',
      [
        { id: 'yes', label: '最初から潜る', note: '持ち物は全ロスト' },
        { id: 'no', label: 'やめる', note: '' },
      ]);
    $('#menuOverlay').classList.add('hidden');
    if (choice === 'yes') {
      const town = loadTown();
      town.carried = [];
      saveTown(town);
      clearSave();
      startGame(null);
    }
  });
  $('#soundBtn').addEventListener('click', () => {
    soundOn = !soundOn;
    $('#soundBtn').textContent = soundOn ? '♪' : '✕';
  });
  /* --- コントローラー設定（BattleNetwork方式の配置編集） --- */
  const padEl = $('.padOverlay');
  const PAD_DEFAULTS = { size: 54, opacity: 85, x: null, y: null,
    buttons: { face: null, dash: null, diag: null, special: null } };
  const MOVE_BUTTONS = { face: '#faceBtn', dash: '#dashBtn',
    diag: '#diagBtn', special: '#specialBtn' };
  let padSettings = JSON.parse(JSON.stringify(PAD_DEFAULTS));
  try {
    const rawPad = JSON.parse(localStorage.getItem('kd_pad_settings') || '{}');
    if (rawPad && typeof rawPad === 'object') {
      if (Number.isFinite(rawPad.size)) {
        padSettings.size = Math.max(38, Math.min(80, rawPad.size));
      }
      if (Number.isFinite(rawPad.opacity)) {
        padSettings.opacity = Math.max(20, Math.min(100, rawPad.opacity));
      }
      if (Number.isFinite(rawPad.x) && Number.isFinite(rawPad.y)) {
        padSettings.x = Math.max(0, rawPad.x);
        padSettings.y = Math.max(0, rawPad.y);
      }
      if (rawPad.buttons && typeof rawPad.buttons === 'object') {
        for (const name of Object.keys(MOVE_BUTTONS)) {
          const b = rawPad.buttons[name];
          if (b && Number.isFinite(b.x) && Number.isFinite(b.y)) {
            padSettings.buttons[name] =
              { x: Math.max(0, b.x), y: Math.max(0, b.y) };
          }
        }
      }
    }
  } catch (e) { /* ignore */ }
  function savePadSettings() {
    try {
      localStorage.setItem('kd_pad_settings', JSON.stringify(padSettings));
    } catch (e) { /* ignore */ }
  }
  function applyPadSettings() {
    padEl.style.gridTemplateColumns = 'repeat(3,' + padSettings.size + 'px)';
    padEl.style.gridTemplateRows = 'repeat(3,' + padSettings.size + 'px)';
    padEl.style.opacity = padSettings.opacity / 100;
    if (padSettings.x === null) {
      padEl.style.left = 'calc(10px + env(safe-area-inset-left))';
      padEl.style.top = 'auto';
      padEl.style.right = 'auto'; padEl.style.bottom = '10px';
    } else {
      padEl.style.left = padSettings.x + 'px';
      padEl.style.top = padSettings.y + 'px';
      padEl.style.right = 'auto'; padEl.style.bottom = 'auto';
    }
    for (const [name, sel] of Object.entries(MOVE_BUTTONS)) {
      const el = $(sel);
      if (!el || !el.style) continue;
      const pos = padSettings.buttons[name];
      if (pos) {
        const board = $('#board');
        const bw = board && board.clientWidth ? board.clientWidth : 0;
        const bh = board && board.clientHeight ? board.clientHeight : 0;
        if (bw > 0) pos.x = Math.max(0, Math.min(bw - 46, pos.x));
        if (bh > 0) pos.y = Math.max(0, Math.min(bh - 42, pos.y));
        el.style.left = pos.x + 'px';
        el.style.top = pos.y + 'px';
        el.style.right = 'auto';
        el.style.bottom = 'auto';
      } else {
        el.style.left = ''; el.style.top = '';
        el.style.right = ''; el.style.bottom = '';
      }
    }
    $('#padOpacity').value = padSettings.opacity;
    $('#padOpacityValue').textContent = padSettings.opacity + '%';
    savePadSettings();
  }
  let padEditing = false;
  function setPadEditing(on) {
    padEditing = on;
    state.padEditing = on;
    $('#padEditShade').classList.toggle('hidden', !on);
    $('#padEditBar').classList.toggle('hidden', !on);
    $('#padOpacityFloat').classList.toggle('hidden', !on);
    padEl.classList.toggle('editing', on);
    for (const sel of Object.values(MOVE_BUTTONS)) {
      const el = $(sel);
      if (el) el.classList.toggle('editing', on);
    }
  }
  $('#padSettingsBtn').addEventListener('click', () => {
    if (state.busy) return;
    $('#menuOverlay').classList.add('hidden');
    setPadEditing(true);
  });
  $('#padDoneBtn').addEventListener('click', () => setPadEditing(false));
  $('#padResetBtn').addEventListener('click', () => {
    padSettings = JSON.parse(JSON.stringify(PAD_DEFAULTS));
    applyPadSettings();
  });
  $('#padOpacity').addEventListener('input', e => {
    padSettings.opacity = Number(e.target.value);
    applyPadSettings();
  });
  const padPointers = new Map();
  let padDrag = null, padPinch = null;
  padEl.addEventListener('pointerdown', e => {
    if (!padEditing) return;
    e.preventDefault();
    padEl.setPointerCapture(e.pointerId);
    padPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const boardRect = $('#board').getBoundingClientRect();
    const padRect = padEl.getBoundingClientRect();
    if (padPointers.size === 1) {
      padDrag = { dx: e.clientX - padRect.left, dy: e.clientY - padRect.top,
        boardRect };
    } else if (padPointers.size === 2) {
      const pts = [...padPointers.values()];
      padPinch = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        size: padSettings.size };
      padDrag = null;
    }
  });
  padEl.addEventListener('pointermove', e => {
    if (!padEditing || !padPointers.has(e.pointerId)) return;
    padPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (padPinch && padPointers.size === 2) {
      const pts = [...padPointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      padSettings.size = Math.max(38, Math.min(80,
        Math.round(padPinch.size * dist / padPinch.dist)));
      applyPadSettings();
    } else if (padDrag) {
      const boardRect = $('#board').getBoundingClientRect();
      const w = padSettings.size * 3 + 12, h = w;
      padSettings.x = Math.max(0, Math.min(boardRect.width - w,
        e.clientX - boardRect.left - padDrag.dx));
      padSettings.y = Math.max(0, Math.min(boardRect.height - h,
        e.clientY - boardRect.top - padDrag.dy));
      applyPadSettings();
    }
  });
  const padPointerEnd = e => {
    padPointers.delete(e.pointerId);
    if (padPointers.size < 2) padPinch = null;
    if (padPointers.size === 0) padDrag = null;
  };
  padEl.addEventListener('pointerup', padPointerEnd);
  padEl.addEventListener('pointercancel', padPointerEnd);
  // 右側ボタン（☰以外）も配置編集モードでドラッグ移動できる
  for (const [name, sel] of Object.entries(MOVE_BUTTONS)) {
    const el = $(sel);
    if (!el) continue;
    let btnDrag = null;
    el.addEventListener('pointerdown', e => {
      if (!padEditing) return;
      e.preventDefault();
      e.stopPropagation();
      if (el.setPointerCapture) {
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
      }
      const rect = el.getBoundingClientRect();
      btnDrag = { id: e.pointerId,
        dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    });
    el.addEventListener('pointermove', e => {
      if (!padEditing || !btnDrag || btnDrag.id !== e.pointerId) return;
      e.preventDefault();
      const boardRect = $('#board').getBoundingClientRect();
      padSettings.buttons[name] = {
        x: Math.max(0, Math.min(boardRect.width - 46,
          e.clientX - boardRect.left - btnDrag.dx)),
        y: Math.max(0, Math.min(boardRect.height - 42,
          e.clientY - boardRect.top - btnDrag.dy)),
      };
      applyPadSettings();
    });
    const btnDragEnd = e => {
      if (btnDrag && btnDrag.id === e.pointerId) btnDrag = null;
    };
    el.addEventListener('pointerup', btnDragEnd);
    el.addEventListener('pointercancel', btnDragEnd);
  }
  applyPadSettings();
  $('#heroImg').src = A.knightIdle;
  if (document.documentElement) {
    if (A.grassTile) document.documentElement.style.setProperty(
      '--grass-tile', 'url(' + A.grassTile + ')');
    if (A.waterTile) document.documentElement.style.setProperty(
      '--water-tile', 'url(' + A.waterTile + ')');
  }
  if (A.startBg && document.documentElement) {
    document.documentElement.style.setProperty(
      '--start-bg', 'url(' + A.startBg + ')');
  }
  renderTown();
  refreshStartScreen();
})();
