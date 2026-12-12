// Drawing Lantern of the Sunken Vault: a stone maze lit by the player's
// lantern, a map panel that fills in as you explore, and a HUD that always
// shows the run's time, steps, keys, gems, oil and score.

import { LEVELS, formatTime, exploredPercent, compassTarget } from './world.js';

const INK = '#f3e9d2';
const GOLD = '#e8b64c';
const TEAL = '#57c7b8';

export function drawGame(ctx, run, width, height, now) {
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, width, height);
  if (!run.level) { drawTitle(ctx, run, width, height, now); return; }
  const level = run.level;
  drawHud(ctx, run, width);
  const panelW = Math.min(300, width * 0.26);
  const board = { x: 18, y: 86, w: width - panelW - 54, h: height - 150 };
  drawMaze(ctx, run, board, now);
  drawMapPanel(ctx, run, { x: width - panelW - 18, y: 86, w: panelW, h: height - 150 });
  drawMessage(ctx, run, width, height);
  if (run.phase === 'title') drawTitle(ctx, run, width, height, now);
  if (run.phase === 'levelDone' || run.phase === 'won') drawEndCard(ctx, run, width, height);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,22,40,0.92)';
  ctx.strokeStyle = 'rgba(232,182,76,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.stroke();
}

function drawHud(ctx, run, width) {
  const level = run.level;
  panel(ctx, 18, 14, width - 36, 58);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = GOLD;
  ctx.font = '700 24px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`🪔 ${level.spec.name}`, 34, 43);
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillStyle = INK;
  const items = [
    `⏱ ${formatTime(level.time)} / par ${formatTime(level.par)}`,
    `👣 ${level.steps} steps`,
    `🗝 ${level.keysHeld}/${level.spec.keys} keys`,
    `◆ ${level.gemsTaken}/${level.gems.length} gems`,
    `★ ${run.score}`,
  ];
  let x = width - 34;
  ctx.textAlign = 'right';
  for (const item of [...items].reverse()) {
    ctx.fillText(item, x, 43);
    x -= ctx.measureText(item).width + 34;
  }
  // Oil and stamina bars under the title.
  bar(ctx, 34, 58, 150, 7, level.oil / 100, level.oil > 25 ? GOLD : '#e05a4e', 'oil');
  bar(ctx, 196, 58, 110, 7, level.stamina / 100, TEAL, 'sprint');
}

function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
}

function cellSize(level, board) {
  return Math.min(board.w / level.maze.cols, board.h / level.maze.rows);
}

function drawMaze(ctx, run, board, now) {
  const level = run.level;
  const { cols, rows, cells } = level.maze;
  const cs = cellSize(level, board);
  const ox = board.x + (board.w - cs * cols) / 2;
  const oy = board.y + (board.h - cs * rows) / 2;
  panel(ctx, ox - 12, oy - 12, cs * cols + 24, cs * rows + 24);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const explored = level.explored[y * cols + x];
      const px = ox + x * cs, py = oy + y * cs;
      ctx.fillStyle = explored ? ((x + y) % 2 ? '#22304f' : '#26365a') : '#11182c';
      ctx.fillRect(px, py, cs, cs);
      if (level.chalk.has(y * cols + x)) {
        ctx.fillStyle = 'rgba(243,233,210,0.5)';
        ctx.beginPath(); ctx.arc(px + cs / 2, py + cs / 2, cs * 0.09, 0, 6.29); ctx.fill();
      }
    }
  }
  // Items, only where the map has been revealed.
  const seen = (p) => level.explored[p.y * cols + p.x];
  for (const gem of level.gems) if (!gem.taken && seen(gem)) drawGem(ctx, ox, oy, cs, gem, now);
  for (const oil of level.oils) if (!oil.taken && seen(oil)) drawFlask(ctx, ox, oy, cs, oil);
  for (const key of level.keys) if (!key.taken && seen(key)) drawKey(ctx, ox, oy, cs, key, now);
  drawGate(ctx, run, ox, oy, cs, now);

  // Stone walls.
  ctx.strokeStyle = '#c9a86a';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(3, cs * 0.16);
  ctx.beginPath();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const w = cells[y * cols + x];
      const px = ox + x * cs, py = oy + y * cs;
      if (w & 1) { ctx.moveTo(px, py); ctx.lineTo(px + cs, py); }
      if (w & 8) { ctx.moveTo(px, py); ctx.lineTo(px, py + cs); }
      if (y === rows - 1 && (w & 4)) { ctx.moveTo(px, py + cs); ctx.lineTo(px + cs, py + cs); }
      if (x === cols - 1 && (w & 2)) { ctx.moveTo(px + cs, py); ctx.lineTo(px + cs, py + cs); }
    }
  }
  ctx.stroke();

  for (const g of level.guardians) if (seen(g)) drawGuardian(ctx, ox, oy, cs, g, now);
  drawPlayer(ctx, run, ox, oy, cs, now);

  // Lantern light: darkness beyond the flame, thinner when oil runs low.
  const p = level.player;
  const cx = ox + (p.px + 0.5) * cs, cy = oy + (p.py + 0.5) * cs;
  const radius = cs * (level.oil > 25 ? 5.2 : 3.4) * (1 + Math.sin(now * 7) * 0.02);
  const glow = ctx.createRadialGradient(cx, cy, cs * 0.4, cx, cy, radius);
  glow.addColorStop(0, 'rgba(255,190,90,0.20)');
  glow.addColorStop(0.55, 'rgba(5,8,18,0.08)');
  glow.addColorStop(1, 'rgba(3,5,12,0.62)');
  ctx.fillStyle = glow;
  ctx.fillRect(ox, oy, cs * cols, cs * rows);
}

function drawGem(ctx, ox, oy, cs, gem, now) {
  const cx = ox + (gem.x + 0.5) * cs, cy = oy + (gem.y + 0.5) * cs + Math.sin(now * 3 + gem.x) * 2;
  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.moveTo(cx, cy - cs * 0.26); ctx.lineTo(cx + cs * 0.2, cy);
  ctx.lineTo(cx, cy + cs * 0.26); ctx.lineTo(cx - cs * 0.2, cy);
  ctx.closePath(); ctx.fill();
}

function drawFlask(ctx, ox, oy, cs, oil) {
  const cx = ox + (oil.x + 0.5) * cs, cy = oy + (oil.y + 0.5) * cs;
  ctx.fillStyle = '#e8873a';
  ctx.beginPath(); ctx.roundRect(cx - cs * 0.16, cy - cs * 0.1, cs * 0.32, cs * 0.36, 4); ctx.fill();
  ctx.fillRect(cx - cs * 0.07, cy - cs * 0.3, cs * 0.14, cs * 0.22);
}

function drawKey(ctx, ox, oy, cs, key, now) {
  const cx = ox + (key.x + 0.5) * cs, cy = oy + (key.y + 0.5) * cs + Math.sin(now * 4 + key.y) * 2;
  ctx.strokeStyle = GOLD; ctx.fillStyle = GOLD; ctx.lineWidth = Math.max(2.5, cs * 0.11);
  ctx.beginPath(); ctx.arc(cx - cs * 0.14, cy, cs * 0.17, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + cs * 0.34, cy); ctx.stroke();
  ctx.fillRect(cx + cs * 0.2, cy, cs * 0.08, cs * 0.18);
  ctx.fillRect(cx + cs * 0.32, cy, cs * 0.08, cs * 0.24);
}

function drawGate(ctx, run, ox, oy, cs, now) {
  const level = run.level;
  const { x, y } = level.exit;
  const px = ox + x * cs, py = oy + y * cs;
  const open = level.keysHeld >= level.spec.keys;
  ctx.fillStyle = open ? '#2e7d5b' : '#5b2e3e';
  ctx.fillRect(px + 2, py + 2, cs - 4, cs - 4);
  ctx.strokeStyle = open ? '#7fe0b2' : '#e05a7a';
  ctx.lineWidth = 3;
  ctx.strokeRect(px + 3, py + 3, cs - 6, cs - 6);
  ctx.fillStyle = '#fff';
  ctx.font = `700 ${Math.max(11, cs * 0.3)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(open ? 'EXIT' : '🔒', px + cs / 2, py + cs / 2);
  if (open) {
    ctx.strokeStyle = `rgba(127,224,178,${0.5 + Math.sin(now * 5) * 0.3})`;
    ctx.beginPath(); ctx.arc(px + cs / 2, py + cs / 2, cs * 0.75, 0, 6.29); ctx.stroke();
  }
}

function drawGuardian(ctx, ox, oy, cs, g, now) {
  const cx = ox + (g.px + 0.5) * cs, cy = oy + (g.py + 0.5) * cs + Math.sin(now * 5 + g.phase) * 2;
  ctx.fillStyle = '#7a2e4d';
  ctx.beginPath(); ctx.arc(cx, cy, cs * 0.36, Math.PI, 0); ctx.lineTo(cx + cs * 0.36, cy + cs * 0.34);
  for (let i = 0; i < 4; i++) ctx.lineTo(cx + cs * (0.36 - i * 0.24) - cs * 0.12, cy + cs * 0.2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd9e2';
  ctx.beginPath(); ctx.arc(cx - cs * 0.13, cy - cs * 0.05, cs * 0.07, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + cs * 0.13, cy - cs * 0.05, cs * 0.07, 0, 6.29); ctx.fill();
}

function drawPlayer(ctx, run, ox, oy, cs, now) {
  const p = run.level.player;
  const cx = ox + (p.px + 0.5) * cs, cy = oy + (p.py + 0.5) * cs;
  const blink = run.level.grace > 0 && Math.sin(now * 16) > 0;
  ctx.globalAlpha = blink ? 0.45 : 1;
  ctx.fillStyle = '#f0c75e';
  ctx.beginPath(); ctx.arc(cx, cy, cs * 0.34, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#8a5a1d'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#26304f';
  ctx.beginPath(); ctx.arc(cx - cs * 0.11, cy - cs * 0.05, cs * 0.06, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + cs * 0.11, cy - cs * 0.05, cs * 0.06, 0, 6.29); ctx.fill();
  // The lantern itself, held toward the facing direction.
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const [dx, dy] = dirs[p.dir];
  const lx = cx + dx * cs * 0.42, ly = cy + dy * cs * 0.42;
  ctx.fillStyle = '#ffdf8a';
  ctx.beginPath(); ctx.arc(lx, ly, cs * 0.16 + Math.sin(now * 9) * 1.5, 0, 6.29); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawMapPanel(ctx, run, box) {
  const level = run.level;
  panel(ctx, box.x, box.y, box.w, box.h);
  ctx.fillStyle = GOLD;
  ctx.font = '700 21px Georgia, serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('🗺 Map — fills as you go', box.x + 16, box.y + 26);
  ctx.fillStyle = INK;
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText(`Explored ${exploredPercent(level)}%  ·  Level ${run.levelIndex + 1} of ${LEVELS.length}`, box.x + 16, box.y + 54);

  const { cols, rows, cells } = level.maze;
  const cs = Math.min((box.w - 32) / cols, (box.h - 250) / rows);
  const ox = box.x + (box.w - cs * cols) / 2, oy = box.y + 74;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!level.explored[y * cols + x]) continue;
      ctx.fillStyle = '#2c3d63';
      ctx.fillRect(ox + x * cs, oy + y * cs, cs, cs);
    }
  }
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 1.6; ctx.beginPath();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!level.explored[y * cols + x]) continue;
      const w = cells[y * cols + x], px = ox + x * cs, py = oy + y * cs;
      if (w & 1) { ctx.moveTo(px, py); ctx.lineTo(px + cs, py); }
      if (w & 8) { ctx.moveTo(px, py); ctx.lineTo(px, py + cs); }
      if (w & 4) { ctx.moveTo(px, py + cs); ctx.lineTo(px + cs, py + cs); }
      if (w & 2) { ctx.moveTo(px + cs, py); ctx.lineTo(px + cs, py + cs); }
    }
  }
  ctx.stroke();
  const dot = (p, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (p.x + 0.5) * cs, oy + (p.y + 0.5) * cs, r, 0, 6.29); ctx.fill();
  };
  if (level.explored[level.exit.y * cols + level.exit.x]) dot(level.exit, '#7fe0b2', cs * 0.42);
  for (const k of level.keys) if (!k.taken && level.explored[k.y * cols + k.x]) dot(k, GOLD, cs * 0.34);
  dot(level.player, '#ffffff', cs * 0.4);

  // Compass to the next key, or to the gate once every key is held.
  const target = compassTarget(run);
  const angle = Math.atan2(target.y - level.player.y, target.x - level.player.x);
  const cy = oy + cs * rows + 44;
  ctx.fillStyle = INK;
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText(target.label === 'key' ? '🧭 Compass → next brass key' : '🧭 Compass → the open gate', box.x + 16, cy - 26);
  ctx.save();
  ctx.translate(box.x + 42, cy + 12); ctx.rotate(angle);
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-12, -9); ctx.lineTo(-12, 9); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(243,233,210,0.85)';
  ctx.font = '15px system-ui, sans-serif';
  const lines = [
    'Arrows / WASD — walk',
    'Hold Shift — sprint (stamina)',
    'Click a neighbour cell — step',
    'C — chalk mark · P — pause',
    'Guardians hunt by lantern-light:',
    'caught = back to start, +15s.',
    'Oil shrinks your light; refill it.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, box.x + 16, cy + 52 + i * 21));
}

function drawMessage(ctx, run, width, height) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '600 19px system-ui, sans-serif';
  const text = run.totalTime < run.messageUntil ? run.message
    : 'Find every brass key, then reach the EXIT gate. Wrong turns cost time.';
  const w = ctx.measureText(text).width + 36;
  panel(ctx, (width - w) / 2, height - 52, w, 38);
  ctx.fillStyle = INK;
  ctx.fillText(text, width / 2, height - 32);
}

function drawTitle(ctx, run, width, height, now) {
  ctx.fillStyle = 'rgba(5,8,18,0.72)';
  ctx.fillRect(0, 0, width, height);
  const w = Math.min(760, width - 80), h = 470;
  const x = (width - w) / 2, y = (height - h) / 2;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = GOLD;
  ctx.font = '700 52px Georgia, serif';
  ctx.fillText('🪔 Lantern of the', width / 2, y + 74);
  ctx.fillText('Sunken Vault', width / 2, y + 132);
  ctx.fillStyle = INK;
  ctx.font = '20px system-ui, sans-serif';
  const lines = [
    'A timed maze run through three drowned halls.',
    'Collect every brass key to unchain the EXIT gate,',
    'grab gems for score, keep your lantern fed with oil,',
    'and do not let a guardian snuff your light:',
    'caught sends you back to the steps with +15s.',
    '',
    'Arrows / WASD walk · Shift sprints · click to step',
    'Your map fills in as you explore. Chalk marks your path.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, width / 2, y + 196 + i * 29));
  ctx.fillStyle = `rgba(232,182,76,${0.65 + Math.sin(now * 4) * 0.35})`;
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText('Press SPACE or click to descend', width / 2, y + h - 42);
}

function drawEndCard(ctx, run, width, height) {
  const level = run.level;
  ctx.fillStyle = 'rgba(5,8,18,0.66)';
  ctx.fillRect(0, 0, width, height);
  const w = Math.min(680, width - 80), h = 430;
  const x = (width - w) / 2, y = (height - h) / 2;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = GOLD;
  ctx.font = '700 44px Georgia, serif';
  ctx.fillText(run.phase === 'won' ? '🏆 The Vault Is Yours!' : '🚪 Gate Open — Level Clear!', width / 2, y + 62);
  ctx.fillStyle = INK;
  ctx.font = '21px system-ui, sans-serif';
  const lines = [
    `${level.spec.name} escaped in ${formatTime(level.time)} (par ${formatTime(level.par)})`,
    `${level.steps} steps · shortest route ${level.shortest} · ${level.gemsTaken} gems · map ${exploredPercent(level)}%`,
    `Level score +${level.gained} (time bonus +${level.timeBonus})`,
    '',
    `Run so far: ${formatTime(run.totalTime)} · ${run.totalSteps} steps · ${run.totalGems} gems`,
    `Caught ${run.catches} time(s) · Total score ★ ${run.score}`,
    '',
    run.phase === 'won' ? 'Press SPACE to run the vault again' : `Press SPACE for ${LEVELS[run.levelIndex + 1].name}`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, width / 2, y + 128 + i * 34));
}
