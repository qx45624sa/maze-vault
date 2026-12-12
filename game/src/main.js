// Lantern of the Sunken Vault — input, timing and screenshot staging.
// Keyboard and mouse both play: arrows/WASD walk, Shift sprints, clicking a
// neighbouring cell steps there. ?seed=N fixes the vault; ?shot=start|play|
// gate|end stages a deterministic scene for screenshots.

import { createRun, startLevel, stepPlayer, tickRun, revealAround, LEVELS } from './world.js';
import { distancesFrom, canMove } from './maze.js';
import { drawGame } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) >>> 0;

const run = createRun(seed);
startLevel(run, 0);
run.phase = 'title';

const held = new Set();
let paused = false;
let lastStepAt = 0;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

function announce() {
  const level = run.level;
  status.textContent = `${level.spec.name}. ${level.keysHeld} of ${level.spec.keys} keys. ` +
    `${level.steps} steps. Map explored. Reach the exit gate.`;
}

function advance() {
  if (run.phase === 'title') { run.phase = 'play'; announce(); }
  else if (run.phase === 'levelDone') { startLevel(run, run.levelIndex + 1); announce(); }
  else if (run.phase === 'won') {
    Object.assign(run, createRun(seed));
    startLevel(run, 0);
    announce();
  }
}

const KEY_DIRS = {
  ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3,
};

addEventListener('keydown', (event) => {
  if (event.code === 'Space' || event.code === 'Enter') {
    event.preventDefault();
    advance();
    return;
  }
  if (event.code === 'KeyP') { paused = !paused; return; }
  if (event.code === 'KeyC' && run.phase === 'play') {
    const p = run.level.player;
    run.level.chalk.add(p.y * run.level.maze.cols + p.x);
    return;
  }
  if (event.code in KEY_DIRS) {
    event.preventDefault();
    held.add(KEY_DIRS[event.code]);
    if (run.phase === 'title') advance();
  }
});
addEventListener('keyup', (event) => {
  if (event.code in KEY_DIRS) held.delete(KEY_DIRS[event.code]);
});

canvas.addEventListener('pointerdown', (event) => {
  if (run.phase !== 'play') { advance(); return; }
  // Clicking beside the lantern-bearer steps that way.
  const level = run.level;
  const panelW = Math.min(300, innerWidth * 0.26);
  const board = { x: 18, y: 86, w: innerWidth - panelW - 54, h: innerHeight - 150 };
  const cs = Math.min(board.w / level.maze.cols, board.h / level.maze.rows);
  const ox = board.x + (board.w - cs * level.maze.cols) / 2;
  const oy = board.y + (board.h - cs * level.maze.rows) / 2;
  const cellX = Math.floor((event.clientX - ox) / cs);
  const cellY = Math.floor((event.clientY - oy) / cs);
  const dx = cellX - level.player.x, dy = cellY - level.player.y;
  if (Math.abs(dx) + Math.abs(dy) === 1) {
    const dir = dx === 1 ? 1 : dx === -1 ? 3 : dy === 1 ? 2 : 0;
    stepPlayer(run, dir);
    announce();
  }
});

function heldDirection() {
  let dir = null;
  for (const d of held) dir = d;
  return dir;
}

// Walk the shortest true path toward a target: only for staged screenshots,
// so the staged scenes are real play, reached by the game's own rules.
function walkToward(target, maxSteps) {
  for (let i = 0; i < maxSteps && run.phase === 'play'; i++) {
    const level = run.level;
    const p = level.player;
    if (p.x === target.x && p.y === target.y) break;
    const dist = distancesFrom(level.maze, target.x, target.y);
    let bestDir = -1, bestDist = Infinity;
    const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (let di = 0; di < 4; di++) {
      if (!canMove(level.maze, p.x, p.y, di)) continue;
      const nx = p.x + dirs[di][0], ny = p.y + dirs[di][1];
      if (nx < 0 || ny < 0 || nx >= level.maze.cols || ny >= level.maze.rows) continue;
      const d = dist[ny * level.maze.cols + nx];
      const here = dist[p.y * level.maze.cols + p.x];
      if (d >= 0 && d < here && d < bestDist) { bestDist = d; bestDir = di; }
    }
    if (bestDir < 0) break;
    level.grace = 999; // staging only: guardians are shown, not suffered
    stepPlayer(run, bestDir);
  }
  const p = run.level.player;
  p.px = p.x; p.py = p.y;
  for (const g of run.level.guardians) { g.px = g.x; g.py = g.y; }
}

function stageShot(name) {
  if (name === 'start') return; // title over the first maze
  run.phase = 'play';
  if (name === 'play') {
    const key = run.level.keys[0];
    walkToward(key, 26);
    run.level.time = 34; run.totalTime = 34;
    revealAround(run.level, run.level.player.x, run.level.player.y, 4);
  } else if (name === 'gate') {
    for (const key of [...run.level.keys]) walkToward(key, 220);
    const toGate = distancesFrom(run.level.maze, run.level.exit.x, run.level.exit.y);
    const stepsToGate = toGate[run.level.player.y * run.level.maze.cols + run.level.player.x];
    walkToward(run.level.exit, Math.max(0, stepsToGate - 2));
    run.level.time = 68; run.totalTime = 68;
    revealAround(run.level, run.level.exit.x, run.level.exit.y, 5);
  } else if (name === 'end') {
    startLevel(run, LEVELS.length - 1);
    run.phase = 'play';
    for (const key of [...run.level.keys]) walkToward(key, 320);
    walkToward(run.level.exit, 320);
    run.level.time = 121; run.totalTime = 286;
    run.totalSteps = Math.max(run.totalSteps, 214);
  }
  announce();
}
if (params.get('shot')) stageShot(params.get('shot'));

let last = performance.now();
function frame(nowMs) {
  const now = nowMs / 1000;
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (!paused && !params.get('shot')) {
    if (run.phase === 'play') {
      const dir = heldDirection();
      const sprinting = held.size > 0 && (keysDown.has('ShiftLeft') || keysDown.has('ShiftRight'))
        && run.level.stamina > 1;
      const interval = sprinting ? 0.09 : 0.16;
      if (dir !== null && now - lastStepAt >= interval) {
        lastStepAt = now;
        if (sprinting) run.level.stamina = Math.max(0, run.level.stamina - 7);
        stepPlayer(run, dir);
        announce();
      }
      tickRun(run, dt);
    } else {
      run.totalTime += dt;
    }
  }
  drawGame(ctx, run, innerWidth, innerHeight, now);
  requestAnimationFrame(frame);
}

const keysDown = new Set();
addEventListener('keydown', (e) => keysDown.add(e.code));
addEventListener('keyup', (e) => keysDown.delete(e.code));

announce();
requestAnimationFrame(frame);
