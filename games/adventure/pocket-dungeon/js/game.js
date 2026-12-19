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
      const theme = themeForFloor(floor);
      const hazardCount = theme.hazard ? 3 : 0;
      const hazards = itemCells
        .slice(potionCount + 1 + trapCount, potionCount + 1 + trapCount + hazardCount)
        .map(c => ({ x: c.x, y: c.y, kind: theme.hazard }));
      const eventStart = potionCount + 1 + trapCount + hazardCount;
      const shrine = floor % 4 === 3 ? (itemCells[eventStart] || null) : null;
      const shop = floor % 4 === 2 ? (itemCells[eventStart] || null) : null;
      if (![...potions, chest].filter(Boolean).every(t => reachable(walls, playerStart, t))) continue;

      const enemies = enemyCells.map((c, i) => {
        if (bossFloor && i === 0) return makeEnemy('boss', c.x, c.y, floor);
        return makeEnemy(enemyKindForFloor(floor, rand), c.x, c.y, floor);
      });

      return {
        floor, bossFloor, theme, walls, playerStart, stairs, keyCell,
        potions, chest, traps, hazards, shrine, shop, enemies,
      };
    }
    throw new Error('floor generation failed');
  }

  globalThis.PocketDungeonCore = {
    SIZE, ENEMY_TYPES, DIRS, THEMES, themeForFloor, generateFloor, reachable, nextStep,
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
    player: '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="58" rx="15" ry="4" fill="rgba(0,0,0,.35)"/><path d="M18 30c-5 10-6 18-4 26l8-3c-2-8-2-15 0-21z" fill="#7c2d4e"/><path d="M46 22l11-13 3 3-10 14z" fill="url(#gBlade)" stroke="#8b93b8" stroke-width="1"/><path d="M44 27l6 6" stroke="#b45309" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="33" r="2.6" fill="#ffd166" stroke="#b45309"/><path d="M21 34c0-4 5-7 11-7s11 3 11 7l-2 18c-6 3-12 3-18 0z" fill="url(#gArmor)" stroke="#3f4a7a" stroke-width="1.4"/><path d="M32 28v24M23 40h18" stroke="#3f4a7a" stroke-width="1.4" opacity=".65"/><circle cx="32" cy="35" r="3.4" fill="#ffd166" stroke="#b45309"/><path d="M14 36c6-2 10 0 12 4l-2 13c-5 1-9-2-11-7z" fill="url(#gShield)" stroke="#7c2d12" stroke-width="1.4"/><path d="M20 38l-1 11" stroke="#ffd166" stroke-width="2.2"/><circle cx="32" cy="19" r="10" fill="#ffd9a0"/><path d="M21 19c0-9 5-15 11-15s11 6 11 15l-4-2c-1-5-4-8-7-8s-6 3-7 8z" fill="url(#gHelm)" stroke="#3f4a7a" stroke-width="1.3"/><path d="M32 4c4-3 9-3 12 0-4 1-6 3-7 6-2-2-3-4-5-6z" fill="#ef476f"/><circle cx="28" cy="20" r="1.7" fill="#26224d"/><circle cx="36" cy="20" r="1.7" fill="#26224d"/><path d="M28.5 25c2.2 1.8 4.8 1.8 7 0" stroke="#9a3412" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="24.5" cy="23.5" r="2" fill="#ffb4a2" opacity=".8"/><circle cx="39.5" cy="23.5" r="2" fill="#ffb4a2" opacity=".8"/></svg>',
    slime: '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="57" rx="18" ry="4" fill="rgba(0,0,0,.3)"/><path d="M10 50c0-17 9-33 22-33s22 16 22 33c0 4-4 7-9 7H19c-5 0-9-3-9-7z" fill="url(#gSlime)" stroke="#15803d" stroke-width="1.6"/><path d="M17 34c1-8 6-14 12-16-6 5-9 11-10 18z" fill="#dcfce7" opacity=".75"/><circle cx="32" cy="40" r="7" fill="#86efac" opacity=".55"/><circle cx="22" cy="27" r="2.6" fill="#f0fdf4" opacity=".8"/><circle cx="43" cy="33" r="1.9" fill="#f0fdf4" opacity=".7"/><circle cx="25" cy="43" r="2.7" fill="#14532d"/><circle cx="39" cy="43" r="2.7" fill="#14532d"/><circle cx="26" cy="42" r="0.9" fill="#fff"/><circle cx="40" cy="42" r="0.9" fill="#fff"/><path d="M27 49c3 2.6 7 2.6 10 0" stroke="#14532d" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="18" cy="48" r="2.8" fill="#fda4af" opacity=".65"/><circle cx="46" cy="48" r="2.8" fill="#fda4af" opacity=".65"/></svg>',
    goblin: '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="58" rx="15" ry="4" fill="rgba(0,0,0,.35)"/><path d="M20 42l-8 12 7 3 6-10zM44 42l8 12-7 3-6-10z" fill="#4d7c0f"/><path d="M22 38c2-5 18-5 20 0l3 15c-8 4-18 4-26 0z" fill="#713f12" stroke="#451a03" stroke-width="1.4"/><path d="M24 44h16" stroke="#fbbf24" stroke-width="3"/><path d="M12 18l15 7-3 8-14-8zM52 18L37 25l3 8 14-8z" fill="url(#gGoblin)" stroke="#3f6212" stroke-width="1.5"/><circle cx="32" cy="29" r="16" fill="url(#gGoblin)" stroke="#3f6212" stroke-width="1.5"/><path d="M20 17c3-6 21-6 24 0-6-3-18-3-24 0z" fill="#365314"/><path d="M21 27l7 3M43 27l-7 3" stroke="#1a2e05" stroke-width="2.6" stroke-linecap="round"/><circle cx="25" cy="32" r="2.6" fill="#facc15"/><circle cx="39" cy="32" r="2.6" fill="#facc15"/><circle cx="25" cy="32" r="1.2" fill="#1a2e05"/><circle cx="39" cy="32" r="1.2" fill="#1a2e05"/><path d="M32 33l-2 5h5z" fill="#65a30d"/><path d="M22 42c6 4 14 4 20 0l-4 6h-3l-2-4-3 4h-3z" fill="#fef9c3" stroke="#a16207" stroke-width="1"/><path d="M47 44l10-8 2 3-9 9z" fill="url(#gBlade)" stroke="#8b93b8"/></svg>',
    archer: '<svg viewBox="0 0 64 64"><ellipse cx="30" cy="58" rx="14" ry="4" fill="rgba(0,0,0,.35)"/><path d="M17 38c-4 8-5 14-4 20l9-3c-2-6-2-11 0-16z" fill="#701a75"/><path d="M20 36c1-5 6-8 11-8s10 3 11 8l-2 17c-6 3-12 3-18 0z" fill="url(#gArcher)" stroke="#701a75" stroke-width="1.4"/><path d="M24 44l16-9" stroke="#f0abfc" stroke-width="2.4"/><circle cx="31" cy="20" r="11" fill="#ffe4e6"/><path d="M18 22c-2-12 6-19 13-19s15 7 13 19l-5-4c0-6-3-10-8-10s-8 4-8 10z" fill="#86198f" stroke="#581c87" stroke-width="1.3"/><path d="M31 3l5-3-1 7z" fill="#e879f9"/><path d="M20 15l-8-5 3 10zM42 15l8-5-3 10z" fill="#ffe4e6" stroke="#f9a8d4"/><circle cx="27" cy="21" r="1.8" fill="#4a044e"/><circle cx="35" cy="21" r="1.8" fill="#4a044e"/><path d="M28 26c2 1.6 4 1.6 6 0" stroke="#be185d" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M50 6c9 10 9 32 0 42" stroke="#92400e" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M50 6v42" stroke="#e7e5e4" stroke-width="1.6"/><path d="M31 27h20M45 22l7 5-7 5" stroke="#fde68a" stroke-width="2.8" fill="none" stroke-linecap="round"/></svg>',
    orc: '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="58" rx="18" ry="4" fill="rgba(0,0,0,.4)"/><path d="M14 36c-6 3-8 10-6 17l10 2c0-7 1-12 4-16zM50 36c6 3 8 10 6 17l-10 2c0-7-1-12-4-16z" fill="#166534"/><path d="M18 38c1-6 7-9 14-9s13 3 14 9l-2 15c-8 4-16 4-24 0z" fill="url(#gOrcArmor)" stroke="#292524" stroke-width="1.6"/><circle cx="17" cy="36" r="7" fill="#57534e" stroke="#292524" stroke-width="1.4"/><circle cx="47" cy="36" r="7" fill="#57534e" stroke="#292524" stroke-width="1.4"/><path d="M14 33l6 5M50 33l-6 5" stroke="#d6d3d1" stroke-width="2"/><circle cx="32" cy="24" r="16" fill="url(#gOrc)" stroke="#14532d" stroke-width="1.6"/><path d="M17 15l7 5M47 15l-7 5" stroke="#14532d" stroke-width="5" stroke-linecap="round"/><path d="M21 23l7 3M43 23l-7 3" stroke="#052e16" stroke-width="3" stroke-linecap="round"/><circle cx="25" cy="28" r="2.7" fill="#f87171"/><circle cx="39" cy="28" r="2.7" fill="#f87171"/><path d="M32 29l-3 5h6z" fill="#15803d"/><path d="M19 39c8 5 18 5 26 0" stroke="#052e16" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M22 40l3-9 4 8M36 39l3-8 4 9" fill="#fef9c3" stroke="#a16207"/></svg>',
    golem: '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="58" rx="19" ry="4" fill="rgba(0,0,0,.4)"/><path d="M12 30L4 48l10 5 6-15zM52 30l8 18-10 5-6-15z" fill="url(#gRockDark)" stroke="#292524" stroke-width="1.6"/><path d="M18 14h28l5 10-3 28H16l-3-28z" fill="url(#gRock)" stroke="#292524" stroke-width="1.7"/><path d="M18 14l14 12L46 14M32 26v26M16 38h32" stroke="#44403c" stroke-width="1.6" opacity=".7"/><path d="M20 16c4-3 9-4 13-2-4 1-7 3-9 6z" fill="#65a30d"/><circle cx="24" cy="30" r="3.2" fill="#fbbf24"/><circle cx="40" cy="30" r="3.2" fill="#fbbf24"/><circle cx="24" cy="30" r="1.4" fill="#fff7ed"/><circle cx="40" cy="30" r="1.4" fill="#fff7ed"/><path d="M32 38l-5 7 5 5 5-5z" fill="#38bdf8" stroke="#0369a1" stroke-width="1.4"/><path d="M32 40v8M28 43h8" stroke="#e0f2fe" stroke-width="1.4"/><path d="M22 52h20" stroke="#292524" stroke-width="3" stroke-linecap="round"/></svg>',
    mimic: '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="58" rx="19" ry="4" fill="rgba(0,0,0,.4)"/><path d="M12 50l-5 7 9 1 3-6zM52 50l5 7-9 1-3-6z" fill="#78350f"/><rect x="9" y="27" width="46" height="27" rx="5" fill="url(#gWood)" stroke="#451a03" stroke-width="1.8"/><path d="M9 35h46M9 45h46M20 27v27M44 27v27" stroke="#451a03" stroke-width="1.5" opacity=".65"/><path d="M8 28c7-13 41-13 48 0-8 5-40 5-48 0z" fill="url(#gWoodLight)" stroke="#451a03" stroke-width="1.8"/><path d="M13 31l4 8 4-7 4 8 4-7 4 8 4-7 4 8 4-7 4 8 3-6" fill="#fef3c7" stroke="#a16207"/><path d="M25 42c4 6 10 6 14 0-2 8-12 8-14 0z" fill="#e11d48"/><path d="M22 18c0-6 3-10 7-12M42 18c0-6-3-10-7-12" stroke="#92400e" stroke-width="3" fill="none"/><circle cx="29" cy="8" r="5" fill="#fbbf24" stroke="#92400e" stroke-width="1.5"/><circle cx="35" cy="8" r="5" fill="#fbbf24" stroke="#92400e" stroke-width="1.5"/><circle cx="29" cy="8" r="2" fill="#451a03"/><circle cx="35" cy="8" r="2" fill="#451a03"/><rect x="28" y="24" width="8" height="9" rx="2" fill="#f59e0b" stroke="#92400e"/></svg>',
    boss: '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="59" rx="19" ry="4" fill="rgba(0,0,0,.45)"/><path d="M16 34c-7 8-9 16-8 24l10-3c-2-8-1-14 2-19zM48 34c7 8 9 16 8 24l-10-3c2-8 1-14-2-19z" fill="#7f1d1d"/><path d="M18 38c1-6 7-10 14-10s13 4 14 10l-2 16c-8 4-16 4-24 0z" fill="url(#gBossArmor)" stroke="#451a03" stroke-width="1.7"/><path d="M32 30l5 8-5 9-5-9z" fill="#dc2626" stroke="#fbbf24" stroke-width="1.5"/><circle cx="32" cy="24" r="15" fill="url(#gOrc)" stroke="#14532d" stroke-width="1.6"/><path d="M18 16l4-11 7 8 3-10 3 10 7-8 4 11c-9 4-19 4-28 0z" fill="url(#gGold)" stroke="#92400e" stroke-width="1.5"/><circle cx="22" cy="13" r="2.2" fill="#38bdf8"/><circle cx="32" cy="11" r="2.6" fill="#e11d48"/><circle cx="42" cy="13" r="2.2" fill="#38bdf8"/><path d="M21 26l7 3M43 26l-7 3" stroke="#052e16" stroke-width="3" stroke-linecap="round"/><circle cx="25" cy="31" r="2.7" fill="#fde047"/><circle cx="39" cy="31" r="2.7" fill="#fde047"/><path d="M19 41c8 5 18 5 26 0" stroke="#052e16" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M22 42l3-10 4 9M36 41l3-9 4 10" fill="#fef9c3" stroke="#a16207"/></svg>',
  };

  const ITEM_SVGS = {
    key: '<svg viewBox="0 0 64 64"><circle cx="22" cy="24" r="13" fill="none" stroke="url(#gGold)" stroke-width="7"/><circle cx="22" cy="24" r="13" fill="none" stroke="#92400e" stroke-width="1.6"/><path d="M31 33L52 54M44 46l7-7M50 52l6-6" stroke="#f59e0b" stroke-width="7" stroke-linecap="round"/><path d="M31 33L52 54" stroke="#fde68a" stroke-width="2.4" stroke-linecap="round"/><circle cx="17" cy="19" r="3" fill="#fff7cc"/></svg>',
    stairs: '<svg viewBox="0 0 64 64"><path d="M10 54h44v6H10zM16 42h38v8H16zM22 30h32v8H22zM28 18h26v8H28z" fill="url(#gStone)" stroke="#292524" stroke-width="1.6"/><path d="M10 54h44M16 42h38M22 30h32M28 18h26" stroke="#e7e5e4" stroke-width="2" opacity=".7"/><path d="M46 6l4 7-8 1z" fill="#ffd166"/></svg>',
    potion: '<svg viewBox="0 0 64 64"><rect x="27" y="6" width="10" height="8" rx="2" fill="#b45309" stroke="#78350f"/><path d="M27 14h10l3 10c7 4 11 10 11 18 0 11-8 17-19 17S13 53 13 42c0-8 4-14 11-18z" fill="rgba(186,230,253,.35)" stroke="#bae6fd" stroke-width="2"/><path d="M17 40c5-3 10 2 15-1s10 2 15 0c2 10-5 17-15 17S15 49 17 40z" fill="url(#gPotion)"/><circle cx="26" cy="46" r="3" fill="#fecdd3" opacity=".85"/><circle cx="38" cy="51" r="2" fill="#fecdd3" opacity=".8"/><path d="M21 30c-3 4-4 8-3 12" stroke="#f0f9ff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/></svg>',
    chest: '<svg viewBox="0 0 64 64"><rect x="9" y="28" width="46" height="26" rx="5" fill="url(#gWood)" stroke="#451a03" stroke-width="1.8"/><path d="M9 30c4-12 42-12 46 0z" fill="url(#gWoodLight)" stroke="#451a03" stroke-width="1.8"/><path d="M20 20v34M44 20v34M9 38h46" stroke="#451a03" stroke-width="2" opacity=".6"/><rect x="27" y="30" width="10" height="12" rx="2" fill="url(#gGold)" stroke="#92400e" stroke-width="1.5"/><circle cx="32" cy="35" r="2.4" fill="#451a03"/><path d="M14 24c6-4 30-4 36 0" stroke="#fde68a" stroke-width="2" opacity=".7"/></svg>',
    shrine: '<svg viewBox="0 0 64 64"><path d="M8 14c16 5 32 5 48 0l-3 8H11z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.6"/><rect x="14" y="24" width="36" height="6" fill="#b91c1c"/><rect x="18" y="22" width="6" height="34" fill="#991b1b"/><rect x="40" y="22" width="6" height="34" fill="#991b1b"/><rect x="29" y="30" width="6" height="12" fill="#7f1d1d"/><circle cx="32" cy="48" r="5" fill="#fde68a" opacity=".9"/><path d="M12 58h40" stroke="#57534e" stroke-width="4" stroke-linecap="round"/></svg>',
    shop: '<svg viewBox="0 0 64 64"><path d="M10 24l6-12h32l6 12c-5 4-10 4-14 0-4 4-10 4-16 0-4 4-9 4-14 0z" fill="#0ea5e9" stroke="#075985" stroke-width="1.6"/><rect x="14" y="40" width="36" height="16" rx="3" fill="url(#gWood)" stroke="#451a03" stroke-width="1.6"/><circle cx="32" cy="34" r="8" fill="#ffd9a0"/><path d="M24 32c2-6 14-6 16 0l-3-7H27z" fill="#65a30d"/><circle cx="29" cy="34" r="1.4" fill="#26224d"/><circle cx="35" cy="34" r="1.4" fill="#26224d"/><path d="M29 38c2 1.6 4 1.6 6 0" stroke="#9a3412" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="21" cy="48" r="4" fill="#f59e0b" stroke="#92400e"/><circle cx="43" cy="48" r="4" fill="#e11d48" stroke="#881337"/></svg>',
    trap: '<svg viewBox="0 0 64 64"><path d="M10 54l7-24 6 24M26 54l6-30 6 30M42 54l6-24 6 24" fill="url(#gStone)" stroke="#44403c" stroke-width="1.6"/><path d="M17 34l-2 16M32 28l-2 22M48 34l-2 16" stroke="#e7e5e4" stroke-width="2" opacity=".8"/><path d="M8 56h48" stroke="#292524" stroke-width="4" stroke-linecap="round"/></svg>',
    lava: '<svg viewBox="0 0 64 64"><path d="M32 6c4 12 16 18 16 32a16 16 0 1 1-32 0c0-9 6-14 10-22 1 6 3 9 6 11-2-8-2-15 0-21z" fill="url(#gFlame)"/><path d="M32 28c3 7 9 10 9 17a9 9 0 1 1-18 0c0-6 5-9 9-17z" fill="#fde047"/></svg>',
    ice: '<svg viewBox="0 0 64 64"><path d="M32 6l7 20 18-8-12 16 14 12-20-3-7 16-7-16-20 3 14-12L7 18l18 8z" fill="url(#gIce)" stroke="#7dd3fc" stroke-width="1.6"/><path d="M32 14v36M16 24l32 20M48 24L16 44" stroke="#f0f9ff" stroke-width="2" opacity=".85"/></svg>',
    thorn: '<svg viewBox="0 0 64 64"><path d="M14 56c0-18 8-30 18-40M32 56c0-14 6-24 16-32M22 56c2-10 8-18 16-24" stroke="#166534" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M24 34l-10-4 6 10M42 30l10-6-4 11M34 42l-11 2 8 7" fill="#22c55e" stroke="#14532d"/><circle cx="32" cy="14" r="5" fill="#a855f7" stroke="#6b21a8"/></svg>',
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
          glyph = ITEM_SVGS.key;
        } else if (state.stairs && state.stairs.x === x && state.stairs.y === y) {
          glyph = ITEM_SVGS.stairs;
          if (!state.hasKey) classes.push('stairsLocked');
        } else if (state.potions.some(p => p.x === x && p.y === y)) {
          glyph = ITEM_SVGS.potion;
        } else if (state.chest && state.chest.x === x && state.chest.y === y) {
          glyph = ITEM_SVGS.chest;
        } else if (state.traps.some(p => p.x === x && p.y === y)) {
          classes.push('trap');
          glyph = ITEM_SVGS.trap;
        } else if (state.shrine && state.shrine.x === x && state.shrine.y === y) {
          glyph = ITEM_SVGS.shrine;
        } else if (state.shop && state.shop.x === x && state.shop.y === y) {
          glyph = ITEM_SVGS.shop;
        } else {
          const hazard = state.hazards.find(h => h.x === x && h.y === y);
          if (hazard) {
            classes.push('hazard-' + hazard.kind);
            glyph = ITEM_SVGS[hazard.kind];
          }
        }
        if (Math.hypot(x - state.player.x, y - state.player.y) > 3.6) classes.push('fog');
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
    boardEl.dataset.theme = themeForFloor(state.floor).id;
    const eq = state.equipment;
    $('#infoLine').textContent =
      '🪙' + state.gold + '　🛡DEF ' + state.def +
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
    state.hazards = gen.hazards;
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
      });
      startAt = resumeSave.floor;
    }
    $('#startScreen').classList.add('hidden');
    $('#overOverlay').classList.add('hidden');
    $('#levelOverlay').classList.add('hidden');
    $('#gameScreen').classList.remove('hidden');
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
    if (item.atk) state.atk += sign * item.atk;
    if (item.def) state.def += sign * item.def;
    if (item.crit) state.critRate += sign * item.crit;
    if (item.maxHp) {
      state.maxHp += sign * item.maxHp;
      state.hp = Math.min(state.hp, state.maxHp);
    }
  }
  function gainEquipment() {
    const pool = EQUIPMENT_POOL.filter(item =>
      state.floor >= 6 || equipValue(item) <= 20);
    const item = pool[Math.floor(Math.random() * pool.length)];
    const current = state.equipment[item.slot];
    if (!current || equipValue(item) > equipValue(current)) {
      if (current) applyEquipment(current, -1);
      state.equipment[item.slot] = item;
      applyEquipment(item, 1);
      log('装備「' + item.name + '」を手に入れた！');
      particles(state.player.x, state.player.y, '#a5f3fc');
      sfx.pickup();
    } else {
      const gold = 40 + state.floor * 5;
      state.gold += gold;
      log('「' + item.name + '」は売却して' + gold + 'ゴールド。');
    }
    render();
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
    const reduced = Math.max(1, amount - state.def);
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
            state.poison = Math.max(state.poison, 3);
            log('毒の棘🌿！ 毒状態になった。');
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
        target.hp -= dmg;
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
          enemy.hp -= 4;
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

  showBest();
  refreshContinue();
})();
