// Seeded maze generation for Lantern of the Sunken Vault.
// A recursive-backtracker carves a perfect maze, then a few extra walls are
// knocked down to make loops, so a wrong turn is a choice with a cost rather
// than a dead end you simply undo. Everything is deterministic for a seed:
// the same seed always builds the same vault.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const DIRS = [
  { dx: 0, dy: -1, wall: 1, opposite: 4, name: 'north' },
  { dx: 1, dy: 0, wall: 2, opposite: 8, name: 'east' },
  { dx: 0, dy: 1, wall: 4, opposite: 1, name: 'south' },
  { dx: -1, dy: 0, wall: 8, opposite: 2, name: 'west' },
];

export function generateMaze(cols, rows, seed, loopChance = 0.09) {
  const rng = makeRng(seed);
  const cells = new Uint8Array(cols * rows).fill(15); // bitmask of standing walls
  const seen = new Uint8Array(cols * rows);
  const stack = [0];
  seen[0] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const cx = cur % cols, cy = (cur / cols) | 0;
    const options = [];
    for (const d of DIRS) {
      const nx = cx + d.dx, ny = cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!seen[ny * cols + nx]) options.push(d);
    }
    if (!options.length) { stack.pop(); continue; }
    const d = options[(rng() * options.length) | 0];
    const nx = cx + d.dx, ny = cy + d.dy;
    cells[cur] &= ~d.wall;
    cells[ny * cols + nx] &= ~d.opposite;
    seen[ny * cols + nx] = 1;
    stack.push(ny * cols + nx);
  }
  // Knock down extra interior walls to create loops and shortcuts.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (x + 1 < cols && (cells[i] & 2) && rng() < loopChance) {
        cells[i] &= ~2; cells[i + 1] &= ~8;
      }
      if (y + 1 < rows && (cells[i] & 4) && rng() < loopChance) {
        cells[i] &= ~4; cells[i + cols] &= ~1;
      }
    }
  }
  return { cols, rows, cells };
}

export function canMove(maze, x, y, dirIndex) {
  const d = DIRS[dirIndex];
  if (maze.cells[y * maze.cols + x] & d.wall) return false;
  const nx = x + d.dx, ny = y + d.dy;
  return nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows;
}

// Breadth-first distances from a cell: used to place the exit, keys and
// guardians far from the start, and to let guardians hunt along real paths.
export function distancesFrom(maze, sx, sy) {
  const { cols, rows } = maze;
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue = [sy * cols + sx];
  dist[sy * cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % cols, cy = (cur / cols) | 0;
    for (let di = 0; di < 4; di++) {
      if (!canMove(maze, cx, cy, di)) continue;
      const ni = (cy + DIRS[di].dy) * cols + (cx + DIRS[di].dx);
      if (dist[ni] === -1) { dist[ni] = dist[cur] + 1; queue.push(ni); }
    }
  }
  return dist;
}

export function farthestCell(maze, dist) {
  let best = 0;
  for (let i = 1; i < dist.length; i++) if (dist[i] > dist[best]) best = i;
  return { x: best % maze.cols, y: (best / maze.cols) | 0, dist: dist[best] };
}

// Pick spread-out cells at least `minDist` steps from the start and apart
// from each other, deterministically shuffled by the seed.
export function pickSpreadCells(maze, dist, seed, count, minDist, avoid) {
  const rng = makeRng(seed ^ 0x9e3779b9);
  const taken = new Set(avoid.map((p) => p.y * maze.cols + p.x));
  const candidates = [];
  for (let i = 0; i < dist.length; i++) {
    if (dist[i] >= minDist && !taken.has(i)) candidates.push(i);
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const picked = [];
  for (const i of candidates) {
    if (picked.length >= count) break;
    const x = i % maze.cols, y = (i / maze.cols) | 0;
    if (picked.every((p) => Math.abs(p.x - x) + Math.abs(p.y - y) >= 6)) {
      picked.push({ x, y });
    }
  }
  return picked;
}
