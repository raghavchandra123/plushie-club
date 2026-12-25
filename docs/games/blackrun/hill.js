import { mulberry32, shuffle } from '../../shared/rng.js';

// Lengths are in sled widths, more or less. x goes across the piste and s down it.
export const HALF = 9;
export const LENGTH = 460;
export const SLED = 0.5;
export const RAMP = 1.7;
const FIRST = 26;
const LAST = LENGTH - 20;
// Sleds hit less than they see.
export const ROUND = { pine: 0.55, rock: 0.85, snowman: 0.65 };
const LOG = 0.4;
// The first hill is a gentle one, and the last is not.
const NARROWS = [8, 7, 6.2];
const GLADES = [31, 26, 21];
const WOODS = [{ apart: 5.2, way: 3.3 }, { apart: 4.5, way: 3 }, { apart: 4, way: 2.7 }];
const ROWS = 11;
const TRIES = 40;
const RUN_STEP = 31;
const KINDS = ['pine', 'rock', 'log', 'ice', 'ramp'];

export function isHit(thing, x, s, room = 0) {
  if (thing.kind === 'log') return Math.abs(thing.x - x) < thing.l + SLED * 0.6 + room && Math.abs(thing.s - s) < LOG + SLED + room;
  const round = ROUND[thing.kind];
  return Boolean(round) && Math.hypot(thing.x - x, thing.s - s) < round + SLED + room;
}
export const isOnIce = (thing, x, s) => thing.kind === 'ice' && ((x - thing.x) / thing.rx) ** 2 + ((s - thing.s) / thing.rs) ** 2 < 1;

const CELL = 0.4;
const CELLS = Math.floor((HALF - SLED) / CELL);

// Things are in the order in which they come, and none reaches further than this.
const NEAR = 6;

// Whether somebody who sits upright gets down from there without touching anything, with some room to spare.
export function wayDown({ things }, from) {
  let after = 0;
  let open = new Set([Math.round(from / CELL)]);
  for (let s = 0; s < LENGTH; s++) {
    while (things[after]?.s < s - NEAR) after++;
    const near = [];
    for (let i = after; things[i]?.s < s + NEAR; i++) near.push(things[i]);
    const next = new Set();
    for (const cell of open) {
      const reach = near.some((thing) => isOnIce(thing, cell * CELL, s)) ? 0 : 2;
      for (let to = cell - reach; to <= cell + reach; to++) {
        if (Math.abs(to) <= CELLS && !next.has(to) && !near.some((thing) => isHit(thing, to * CELL, s, 0.45))) next.add(to);
      }
    }
    open = next;
  }
  return open.size > 0;
}

const clamp = (x, most) => Math.max(-most, Math.min(most, x));

function draw(rng, run) {
  const things = [];
  const narrow = NARROWS[run % NARROWS.length] / 2;
  const between = (a, b) => a + rng() * (b - a);
  const put = (kind, x, s, more) => {
    if (s < LAST && Math.abs(x) < HALF) things.push({ kind, x: Math.round(x * 100) / 100, s: Math.round(s * 100) / 100, ...more });
  };
  const stand = (x, s) => put(rng() < 0.62 ? 'pine' : rng() < 0.85 ? 'rock' : 'snowman', x, s);
  let lane = between(-4, 4);

  // The lane is where there is a way. It moves at least so far, and changes sides near the edge.
  const move = (least, most) => {
    const way = Math.abs(lane) > 3 ? -Math.sign(lane) : rng() < 0.5 ? 1 : -1;
    lane = clamp(lane + way * between(least, most), HALF - narrow);
  };
  const row = (s, half) => {
    for (let x = -HALF + between(0.4, 1.6); x < HALF; x += between(2.7, 3.3)) if (Math.abs(x - lane) > half + 0.8) stand(x, s + between(-0.9, 0.9));
  };

  const SECTIONS = {
    // Straight and open: the place to tuck.
    glade(s) {
      const long = GLADES[run % GLADES.length];
      move(1, 4);
      for (let on = 4; on < long; on += between(3, 5)) {
        const x = between(-HALF, HALF);
        if (Math.abs(x - lane) > 3.7) stand(x, s + on);
      }
      return long;
    },
    slalom(s) {
      const rows = 4;
      for (let i = 0; i < rows; i++) {
        move(5.5, 8);
        row(s + 5 + i * ROWS, narrow);
      }
      return rows * ROWS + 3;
    },
    wood(s) {
      const long = 38;
      const { apart, way } = WOODS[run % WOODS.length];
      const mine = [];
      for (let tries = 0; tries < 160; tries++) {
        const [x, on] = [between(-HALF, HALF), between(3, long - 3)];
        const middle = lane + Math.sin(on / 6) * 2.6;
        if (Math.abs(x - middle) < way || mine.some((one) => Math.hypot(one.x - x, one.on - on) < apart)) continue;
        mine.push({ x, on });
        stand(x, s + on);
      }
      return long;
    },
    // A log across most of the piste: round it, or over it.
    jump(s) {
      const side = lane > 0 ? 1 : -1;
      const l = HALF - between(2.7, 3);
      const x = -side * (HALF - l);
      const ramp = x + between(-l + 2, l - 2);
      put('ramp', ramp, s + 7);
      put('log', x, s + 13.5, { l });
      for (let on = 17; on < 30; on += between(4, 6)) {
        const other = between(-HALF, HALF);
        if (Math.abs(other - ramp) > 3.6 && other * side < HALF - 5.5) stand(other, s + on);
      }
      lane = side * (HALF - 2.9);
      return 31;
    },
    ice(s) {
      move(1, 3);
      put('ice', lane + between(-1.4, 1.4), s + 7, { rx: between(2.8, 3.8), rs: between(4, 5) });
      put('ice', lane + between(-4, 4), s + 17, { rx: between(2.4, 3.6), rs: between(3.6, 5) });
      for (let on = 3; on < 22; on += between(4, 6)) {
        const x = between(-HALF, HALF);
        if (Math.abs(x - lane) > 4.6) stand(x, s + on);
      }
      row(s + 31, narrow + 0.4);
      return 35;
    },
  };

  const busy = [...shuffle(['slalom', 'jump', 'ice', 'wood'], rng), ...shuffle(['slalom', 'jump', 'wood', 'ice'], rng), 'slalom'];
  let s = FIRST;
  for (const name of busy) {
    if (s < LAST) s += SECTIONS[name](s);
    if (s < LAST) s += SECTIONS.glade(s);
  }
  return things.sort((a, b) => a.s - b.s);
}

export function createHill(seed, run) {
  const rng = mulberry32(seed * RUN_STEP + run);
  for (let tries = 0; tries < TRIES; tries++) {
    const things = draw(rng, run);
    if (isFair(things)) return { seed, run, things };
  }
  throw new Error('no hill');
}

function isFair(things) {
  const ramps = things.filter((thing) => thing.kind === 'ramp');
  const landsWell = ({ x, s }) => !things.some((thing) => thing.s > s + 7 && thing.s < s + 19 && Math.abs(thing.x - x) < (thing.l ?? 0) + 2.2 && thing.kind !== 'ice');
  if (!KINDS.every((kind) => things.some((thing) => thing.kind === kind)) || !ramps.every(landsWell)) return false;
  for (let x = -HALF + 1; x <= HALF - 1; x += 2) if (!wayDown({ things }, x)) return false;
  return true;
}
