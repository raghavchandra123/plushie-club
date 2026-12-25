import { mulberry32 } from '../../shared/rng.js';
import { HALF } from './hill.js';
import { project, rowAt } from './view.js';

// The snow itself: one long piece seen from right above, that repeats down the hill and is laid into the picture line by line.
const DENSE = 32;
const LONG = 48;
const WIDE = 60;
const SPARE = 3;
const LINES = 3;
const TURN = Math.PI * 2;

export const LIGHTS = [
  { piste: '#d6c9ef', shine: '#fbeaf6', woods: '#8d7fc6', shade: '#6a5bb0', far: '#4a3a8c', edge: '#a290d6', glow: 0.6, flakes: 40 },
  { piste: '#a9c1ee', shine: '#d0e0fc', woods: '#5c7dc2', shade: '#3f5da6', far: '#1d2f6d', edge: '#7093d2', glow: 0.8, flakes: 70 },
  { piste: '#93abe0', shine: '#c0d2f7', woods: '#48629f', shade: '#324a88', far: '#131d4c', edge: '#5f7cc0', glow: 1, flakes: 170 },
];

export function sheet(wide, tall) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: Math.ceil(wide), height: Math.ceil(tall) });
  return canvas;
}

// The side of the piste, which comes back to where it was at the end of the piece.
const edgeAt = (s, side) => side * (HALF + 0.75 + 0.45 * Math.sin((s / LONG) * TURN * 3 + side) + 0.25 * Math.sin((s / LONG) * TURN * 7 + side * 2));

export function weave(light, seed) {
  const rng = mulberry32(seed);
  const between = (a, b) => a + rng() * (b - a);
  const canvas = sheet(WIDE * DENSE, (LONG + SPARE) * DENSE);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = light.woods;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(DENSE, DENSE);
  ctx.translate(WIDE / 2, 0);

  const all = (draw) => [-LONG, 0, LONG].forEach((by) => { ctx.save(); ctx.translate(0, by); draw(); ctx.restore(); });
  const soft = (x, s, rx, rs, color, strong) => all(() => {
    ctx.save();
    ctx.translate(x, s);
    ctx.scale(rx, rs);
    const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    fade.addColorStop(0, color);
    fade.addColorStop(1, `${color}00`);
    ctx.globalAlpha = strong;
    ctx.fillStyle = fade;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TURN);
    ctx.fill();
    ctx.restore();
  });
  const along = (at) => {
    ctx.beginPath();
    for (let s = -1; s <= LONG + SPARE + 1; s += 0.5) ctx.lineTo(at(s), s);
  };

  for (let i = 0; i < 150; i++) soft(between(-WIDE / 2, WIDE / 2), between(0, LONG), between(1.5, 4), between(1, 2.6), i % 2 ? light.shade : light.piste, between(0.2, 0.5));
  ctx.beginPath();
  for (let s = -1; s <= LONG + SPARE + 1; s += 0.5) ctx.lineTo(edgeAt(s, -1), s);
  for (let s = LONG + SPARE + 1; s >= -1; s -= 0.5) ctx.lineTo(edgeAt(s, 1), s);
  ctx.save();
  ctx.clip();
  const across = ctx.createLinearGradient(-HALF - 1, 0, HALF + 1, 0);
  [[0, light.edge], [0.1, light.piste], [0.5, light.shine], [0.9, light.piste], [1, light.edge]].forEach(([at, color]) => across.addColorStop(at, color));
  ctx.fillStyle = across;
  ctx.fillRect(-HALF - 2, -1, HALF * 2 + 4, LONG + SPARE + 2);
  // What the groomer left behind.
  ctx.lineWidth = 0.07;
  for (let x = -HALF; x < HALF; x += 0.36) {
    ctx.strokeStyle = light.edge;
    ctx.globalAlpha = 0.2;
    along(() => x);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 64; i++) soft(between(-HALF, HALF), between(0, LONG), between(1.6, 4.4), between(0.6, 1.8), i % 3 ? '#ffffff' : light.edge, i % 3 ? between(0.15, 0.4) : between(0.15, 0.32));
  // Whoever came down earlier.
  for (let i = 0; i < 3; i++) {
    const [middle, wild, turns, late] = [between(-6, 6), between(0.8, 2.6), 1 + Math.floor(rng() * 3), between(0, TURN)];
    const at = (s) => middle + wild * Math.sin((s / LONG) * TURN * turns + late);
    for (const [by, color, strong, thick] of [[-0.2, light.shade, 0.13, 0.1], [0.2, light.shade, 0.13, 0.1], [-0.12, '#ffffff', 0.3, 0.06], [0.28, '#ffffff', 0.3, 0.06]]) {
      Object.assign(ctx, { strokeStyle: color, globalAlpha: strong, lineWidth: thick });
      along((s) => at(s) + by);
      ctx.stroke();
    }
  }
  ctx.restore();
  for (const side of [-1, 1]) {
    for (const [out, color, thick, strong] of [[0.5, light.shade, 1.1, 0.16], [0.35, light.shade, 0.6, 0.22], [-0.15, '#ffffff', 0.5, 0.3], [0, '#ffffff', 0.22, 0.6]]) {
      Object.assign(ctx, { strokeStyle: color, globalAlpha: strong, lineWidth: thick });
      along((s) => edgeAt(s, side) + side * out);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 900; i++) {
    const [x, s, r] = [between(-WIDE / 2, WIDE / 2), between(0, LONG), between(0.02, 0.055)];
    ctx.globalAlpha = between(0.25, 0.9);
    all(() => { ctx.beginPath(); ctx.arc(x, s, r, 0, TURN); ctx.fill(); });
  }
  return canvas;
}

export function lay(ctx, view, snow) {
  let above = rowAt(view, 0);
  for (let y = 0; y < view.tall; y += LINES) {
    const below = rowAt(view, y + LINES);
    const wide = WIDE * below.size;
    const from = ((above.s % LONG) + LONG) % LONG;
    ctx.drawImage(snow, 0, from * DENSE, snow.width, (below.s - above.s) * DENSE, view.wide / 2 - wide / 2, y, wide, LINES + 0.6);
    above = below;
  }
}

// A flat shape on the snow, given as points of [x, s].
export function outline(ctx, view, points) {
  ctx.beginPath();
  for (const [x, s] of points) {
    const spot = project(view, x, s);
    ctx.lineTo(spot.x, spot.y);
  }
  ctx.closePath();
}

const POINTS = 40;
// Ice is an uneven puddle with a few long scratches in it.
export function freeze({ x, s, rx, rs }, i) {
  const rng = mulberry32(i * 77 + 5);
  const late = [rng() * TURN, rng() * TURN];
  const at = (angle, k) => {
    const r = k * (1 + 0.06 * Math.sin(angle * 3 + late[0]) + 0.05 * Math.sin(angle * 5 + late[1]));
    return [x + Math.cos(angle) * rx * r, s + Math.sin(angle) * rs * r];
  };
  const ring = (k) => Array.from({ length: POINTS }, (_, n) => at((n / POINTS) * TURN, k));
  const scratches = Array.from({ length: 7 }, () => {
    const [sx, ss, long] = [x + (rng() - 0.5) * rx * 1.1, s + (rng() - 0.6) * rs, 0.5 + rng() * rs * 0.6];
    return [[sx, ss], [sx + (rng() - 0.5) * 0.9, ss + long]];
  });
  return { x, s, rx, rs, bank: ring(1.07), rim: ring(1), inner: ring(0.86), scratches };
}

export function drawIce(ctx, view, ice) {
  const [top, bottom] = [project(view, ice.x, ice.s - ice.rs), project(view, ice.x, ice.s + ice.rs)];
  if (bottom.y < -20 || top.y > view.tall + 20) return;
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = '#ffffff';
  outline(ctx, view, ice.bank);
  ctx.fill();
  ctx.globalAlpha = 1;
  const shine = ctx.createLinearGradient(top.x - ice.rx * top.size, top.y, bottom.x + ice.rx * bottom.size, bottom.y);
  [[0, '#5fb7e6'], [0.35, '#8fdcf6'], [0.5, '#d8f7ff'], [0.62, '#7fd0f0'], [1, '#3f93d0']].forEach(([at, color]) => shine.addColorStop(at, color));
  ctx.fillStyle = '#3a82c4';
  outline(ctx, view, ice.rim);
  ctx.fill();
  ctx.fillStyle = shine;
  outline(ctx, view, ice.inner);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineWidth = bottom.size * 0.045;
  ctx.globalAlpha = 0.75;
  for (const [from, to] of ice.scratches) {
    const [a, b] = [project(view, ...from), project(view, ...to)];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// The line on the snow that everybody wants to be first over.
export function drawLine(ctx, view, s) {
  const [size, across] = [0.75, 24];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < across; i++) {
      const [x, at] = [(i - across / 2) * size, s + row * size];
      ctx.fillStyle = (i + row) % 2 ? '#26324a' : '#f7ecd4';
      outline(ctx, view, [[x, at], [x + size, at], [x + size, at + size], [x, at + size]]);
      ctx.fill();
    }
  }
}
