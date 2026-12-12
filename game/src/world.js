// The vault itself: levels, the lantern-bearer, keys, gems, guardians,
// chalk, oil and the timed, counted run. Pure state and rules — render.js
// draws it, main.js feeds it input and time.

import { generateMaze, canMove, distancesFrom, farthestCell, pickSpreadCells, DIRS, makeRng } from './maze.js';

export const LEVELS = [
  { name: 'The Drowned Steps', cols: 17, rows: 13, keys: 2, guardians: 1, gems: 8, par: 75 },
  { name: 'Gallery of Echoes', cols: 21, rows: 15, keys: 3, guardians: 2, gems: 11, par: 110 },
  { name: 'The Sunken Vault', cols: 25, rows: 17, keys: 3, guardians: 3, gems: 14, par: 150 },
];

export function createRun(seed) {
  return {
    seed, levelIndex: 0, phase: 'title', // title | play | caught | levelDone | won
    totalTime: 0, totalSteps: 0, totalGems: 0, score: 0, catches: 0,
    level: null, message: '', messageUntil: 0,
  };
}

export function startLevel(run, levelIndex) {
  const spec = LEVELS[levelIndex];
  const seed = run.seed + levelIndex * 7919;
  const maze = generateMaze(spec.cols, spec.rows, seed);
  const start = { x: 0, y: spec.rows - 1 };
  const dist = distancesFrom(maze, start.x, start.y);
  const exit = farthestCell(maze, dist);
  const keys = pickSpreadCells(maze, dist, seed + 11, spec.keys, 8, [start, exit])
    .map((p) => ({ ...p, taken: false }));
  const gems = pickSpreadCells(maze, dist, seed + 23, spec.gems, 4, [start, exit, ...keys])
    .map((p) => ({ ...p, taken: false }));
  const oils = pickSpreadCells(maze, dist, seed + 37, 3, 6, [start, exit, ...keys])
    .map((p) => ({ ...p, taken: false }));
  const guardianSpawns = pickSpreadCells(maze, dist, seed + 53, spec.guardians, 14, [start, exit]);
  const rng = makeRng(seed + 71);
  run.levelIndex = levelIndex;
  run.level = {
    spec, maze, start, exit, keys, gems, oils,
    player: { x: start.x, y: start.y, px: start.x, py: start.y, dir: 1 },
    guardians: guardianSpawns.map((p) => ({ x: p.x, y: p.y, px: p.x, py: p.y, cooldown: 0, phase: rng() * 6.28 })),
    explored: new Uint8Array(spec.cols * spec.rows),
    chalk: new Set(), keysHeld: 0, gemsTaken: 0,
    time: 0, steps: 0, oil: 100, stamina: 100, grace: 0,
    par: spec.par, shortest: exit.dist,
  };
  revealAround(run.level, start.x, start.y, 3);
  run.phase = 'play';
  say(run, `${spec.name} — find ${spec.keys} brass keys, then the gate.`);
  return run.level;
}

export function say(run, text, seconds = 4) {
  run.message = text;
  run.messageUntil = run.totalTime + seconds;
}

export function revealAround(level, cx, cy, radius) {
  const { cols, rows } = level.maze;
  for (let y = Math.max(0, cy - radius); y <= Math.min(rows - 1, cy + radius); y++) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(cols - 1, cx + radius); x++) {
      if (Math.abs(x - cx) + Math.abs(y - cy) <= radius + 1) level.explored[y * cols + x] = 1;
    }
  }
}

export function exploredPercent(level) {
  let n = 0;
  for (const v of level.explored) n += v;
  return Math.round((100 * n) / level.explored.length);
}

// One step of the lantern-bearer. Returns what happened, for sound-free
// feedback in the HUD: 'move', 'wall', 'key', 'gem', 'oil', 'gate', 'caught'.
export function stepPlayer(run, dirIndex) {
  const level = run.level;
  if (run.phase !== 'play') return 'idle';
  const p = level.player;
  p.dir = dirIndex;
  if (!canMove(level.maze, p.x, p.y, dirIndex)) return 'wall';
  p.x += DIRS[dirIndex].dx;
  p.y += DIRS[dirIndex].dy;
  level.steps += 1;
  run.totalSteps += 1;
  level.chalk.add(p.y * level.maze.cols + p.x);
  revealAround(level, p.x, p.y, level.oil > 25 ? 3 : 2);

  for (const key of level.keys) {
    if (!key.taken && key.x === p.x && key.y === p.y) {
      key.taken = true; level.keysHeld += 1;
      say(run, level.keysHeld >= level.spec.keys
        ? 'Every key is yours. The gate will open — follow the compass.'
        : `Brass key ${level.keysHeld} of ${level.spec.keys}. The gate still holds.`);
      return 'key';
    }
  }
  for (const gem of level.gems) {
    if (!gem.taken && gem.x === p.x && gem.y === p.y) {
      gem.taken = true; level.gemsTaken += 1; run.totalGems += 1;
      return 'gem';
    }
  }
  for (const oil of level.oils) {
    if (!oil.taken && oil.x === p.x && oil.y === p.y) {
      oil.taken = true; level.oil = Math.min(100, level.oil + 45);
      say(run, 'Lamp oil. Your light reaches farther again.');
      return 'oil';
    }
  }
  if (p.x === level.exit.x && p.y === level.exit.y) {
    if (level.keysHeld >= level.spec.keys) { finishLevel(run); return 'gate'; }
    say(run, `The gate is chained: ${level.spec.keys - level.keysHeld} key(s) still missing.`);
    return 'locked';
  }
  if (level.grace <= 0 && level.guardians.some((g) => g.x === p.x && g.y === p.y)) {
    return catchPlayer(run);
  }
  return 'move';
}

export function finishLevel(run) {
  const level = run.level;
  const timeBonus = Math.max(0, Math.round((level.par - level.time) * 10));
  const stepBonus = Math.max(0, (level.shortest * 2 - level.steps) * 5);
  const gained = 500 + level.gemsTaken * 50 + timeBonus + stepBonus;
  run.score += gained;
  level.gained = gained;
  level.timeBonus = timeBonus;
  run.phase = run.levelIndex + 1 >= LEVELS.length ? 'won' : 'levelDone';
}

export function catchPlayer(run) {
  const level = run.level;
  run.catches += 1;
  level.time += 15; // a wrong turn costs: fifteen seconds on the clock
  level.oil = Math.max(10, level.oil - 25);
  level.player.x = level.start.x;
  level.player.y = level.start.y;
  level.grace = 3;
  say(run, 'A guardian snuffs your lantern! Back to the steps, +15s on the clock.');
  return 'caught';
}

// Guardians hunt along true maze paths when the lantern is near, and patrol
// toward the exit otherwise. They move a little slower than a walking player,
// so chalk, loops and sprinting are real tools, not decoration.
export function tickGuardians(run, dt) {
  const level = run.level;
  if (run.phase !== 'play') return;
  const p = level.player;
  const distToPlayer = distancesFrom(level.maze, p.x, p.y);
  for (const g of level.guardians) {
    g.cooldown -= dt;
    if (g.cooldown > 0) continue;
    g.cooldown = 0.42;
    const here = distToPlayer[g.y * level.maze.cols + g.x];
    let best = null;
    for (let di = 0; di < 4; di++) {
      if (!canMove(level.maze, g.x, g.y, di)) continue;
      const nx = g.x + DIRS[di].dx, ny = g.y + DIRS[di].dy;
      const d = distToPlayer[ny * level.maze.cols + nx];
      if (here <= 9) { if (d >= 0 && (!best || d < best.d)) best = { nx, ny, d }; }
      else if (d > here && (!best || d < best.d)) best = { nx, ny, d };
    }
    if (best) { g.x = best.nx; g.y = best.ny; }
    if (level.grace <= 0 && g.x === p.x && g.y === p.y) catchPlayer(run);
  }
}

export function tickRun(run, dt) {
  if (run.phase !== 'play') return;
  const level = run.level;
  level.time += dt;
  run.totalTime += dt;
  level.oil = Math.max(0, level.oil - dt * 0.55);
  level.stamina = Math.min(100, level.stamina + dt * 22);
  if (level.grace > 0) level.grace -= dt;
  tickGuardians(run, dt);
  // Smooth visual positions toward grid positions.
  const k = Math.min(1, dt * 14);
  level.player.px += (level.player.x - level.player.px) * k;
  level.player.py += (level.player.y - level.player.py) * k;
  for (const g of level.guardians) {
    g.px += (g.x - g.px) * Math.min(1, dt * 8);
    g.py += (g.y - g.py) * Math.min(1, dt * 8);
  }
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function compassTarget(run) {
  const level = run.level;
  const missing = level.keys.find((k) => !k.taken);
  return missing ? { ...missing, label: 'key' } : { ...level.exit, label: 'gate' };
}
