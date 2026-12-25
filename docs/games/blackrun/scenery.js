import sizes from '../../art/slope/sizes.js';
import { mulberry32 } from '../../shared/rng.js';
import { HALF, LENGTH } from './hill.js';
import { sheet } from './snow.js';
import { project } from './view.js';

const PLAIN = ['rock-0', 'rock-1', 'snowman', 'log', 'ramp', 'lamp', 'pole', 'start', 'finish', 'lodge', 'snowball'];
const PINES = ['pine-0', 'pine-1', 'pine-2'];
const SMALL = 0.8;
const [ROW, COLUMN] = [3.3, 3];
const FAR = 31;
export const RAMP_LONG = 2.4;
export const RAMP_HIGH = 0.78;
export const LODGE = { x: 14.6, s: LENGTH + 9 };

const load = (path) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = reject;
  image.src = new URL(path, import.meta.url).href;
});
function copy(image, scale = 1, tint = null) {
  const canvas = sheet(image.naturalWidth * scale, image.naturalHeight * scale);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  if (tint) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

export function disc(color, long = 64) {
  const canvas = sheet(long, long);
  const ctx = canvas.getContext('2d');
  const fade = ctx.createRadialGradient(long / 2, long / 2, 0, long / 2, long / 2, long / 2);
  [[0, 1], [0.35, 0.62], [0.7, 0.16], [1, 0]].forEach(([at, strong]) => fade.addColorStop(at, `rgba(${color},${strong})`));
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, long, long);
  return canvas;
}

// Every picture as something that can be drawn at once, the pines a second time for the dark of the woods.
export async function fetchArt(seats) {
  const art = { glow: disc('255,214,140', 128), shadow: disc('30,42,104'), puff: disc('255,255,255') };
  const slope = (name) => load(`../../art/slope/${name}.webp`);
  await Promise.all([
    ...PLAIN.map(async (name) => { art[name] = { image: copy(await slope(name)), ...sizes[name] }; }),
    ...PINES.map(async (name) => {
      const image = await slope(name);
      art[name] = { image: copy(image), ...sizes[name] };
      art[`${name}-dark`] = { image: copy(image, 0.8, 'rgba(38,52,124,.42)'), ...sizes[name] };
    }),
    ...seats.flatMap((seat) => ['', '-bow'].map(async (part) => { art[`sled-${seat}${part}`] = { image: copy(await slope(`sled-${seat}${part}`)), ...sizes.sled }; })),
  ]);
  return art;
}

// Everything that stands upright, from the top of the hill to the bottom. What is further down hides what is further up.
export function plant(hill) {
  const rng = mulberry32(hill.seed + hill.run + 11);
  const between = (a, b) => a + rng() * (b - a);
  const standing = [];
  const add = (name, x, s, more = {}) => standing.push({ name, x, s, at: s, scale: 1, wide: 0.8, ...more });
  hill.things.forEach((thing, i) => {
    const { kind, x, s } = thing;
    if (kind === 'pine') add(PINES[i % 3], x, s, { scale: SMALL, wide: 0.85, isInWay: true });
    else if (kind === 'rock') add(`rock-${i % 2}`, x, s, { wide: 1.05, isInWay: true });
    else if (kind === 'snowman') add('snowman', x, s, { wide: 0.75, isInWay: true });
    else if (kind === 'log') add('log', x, s, { wide: 0 });
    else if (kind === 'ramp') add('ramp', x, s - RAMP_LONG / 2, { at: s - RAMP_LONG, wide: 0 });
  });
  for (let s = -34; s < LENGTH + 34; s += ROW) {
    for (const side of [-1, 1]) {
      for (let out = HALF + 2.7; out < FAR; out += COLUMN) {
        const [x, at] = [side * (out + between(-0.9, 0.9)), s + between(-1.2, 1.2)];
        const isByLodge = x > 6 && at > LENGTH + 1 && at < LENGTH + 21 && x < 22.5;
        if (rng() < 0.16 || isByLodge) continue;
        add(`${PINES[Math.floor(rng() * 3)]}-dark`, x, at, { scale: between(0.92, 1.35), wide: 1.2 });
      }
    }
  }
  for (let x = -HALF - 1; x < HALF + 2; x += 2.2) add(`${PINES[Math.floor(rng() * 3)]}-dark`, x + between(-0.5, 0.5), LENGTH + 24.5 + between(-0.6, 0.8), { scale: between(0.8, 1) });
  for (let s = -6, i = 0; s < LENGTH + 18; s += 11, i++) {
    for (const side of [-1, 1]) if (s < LENGTH - 3 || side < 0) add('pole', side * (HALF + 0.75), s, { wide: 0.2 });
    if (s < LENGTH - 8 || i % 2) add('lamp', (i % 2 ? 1 : -1) * (HALF + 1.6), s + 5, { wide: 0.35, isLamp: true });
  }
  add('start', 0, -1.7, { wide: 0 });
  add('finish', 0, LENGTH + 0.2, { wide: 0, isGate: true });
  add('lodge', LODGE.x, LODGE.s, { wide: 4.6 });
  return standing.sort((a, b) => a.at - b.at);
}

export function drawThing(ctx, view, art, thing, spot, strong = 1) {
  const { image, x, y, wide, tall } = art[thing.name];
  const size = spot.size * thing.scale;
  if (spot.x + wide * size < 0 || spot.x - wide * size > view.wide) return;
  if (strong !== 1) ctx.globalAlpha = strong;
  ctx.drawImage(image, spot.x - x * wide * size, spot.y - y * tall * size, wide * size, tall * size);
  if (strong !== 1) ctx.globalAlpha = 1;
}

export function drawFlat(ctx, view, image, x, s, rx, rs, strong) {
  const spot = project(view, x, s);
  const [up, down] = [project(view, x, s - rs).y, project(view, x, s + rs).y];
  if (down < 0 || up > view.tall) return;
  ctx.globalAlpha = strong;
  ctx.drawImage(image, spot.x - rx * spot.size, up, rx * 2 * spot.size, down - up);
  ctx.globalAlpha = 1;
}
