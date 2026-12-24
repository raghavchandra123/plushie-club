import { pick, shuffle } from '../../shared/rng.js';
import { THINGS } from './things.js';
import { tryOut } from './trial.js';
import { onTag } from './weights.js';

// A baby should never be dropped on a seesaw, and organs are not put next to food, animals or the things below.
const LEFT_OUT = new Set(['newborn-baby']);
const NOT_WITH_ORGANS = new Set(['chefs-knife', 'claw-hammer', 'elbow-crutch', 'wheelchair', 'toilet', 'toilet-roll', 'ten-year-old', 'adult-man']);
const MOST_VARIED = 2.5;

const isBody = (t) => t.kind === 'body';
const only = (...kinds) => (t) => kinds.includes(t.kind);
const goesWithOrgans = (t) => only('home', 'other')(t) && !NOT_WITH_ORGANS.has(t.id);
const everyday = (t) => !isBody(t);
const GUESTS = 4;

// What is weighed in a round, from small to large, and the limits in kilos that go with it.
// A few guests may join what a table has.
export const TABLES = [
  { id: 'pocket', limits: [0.05, 0.06, 0.08], has: everyday },
  { id: 'kitchen', limits: [0.1, 0.12, 0.15], has: only('food', 'home') },
  { id: 'cupboard', limits: [0.25, 0.3, 0.4], has: only('home', 'sport', 'other') },
  { id: 'basket', limits: [0.6, 1, 1.2], has: everyday },
  { id: 'anatomy', limits: [0.9, 3], has: isBody, guests: goesWithOrgans },
  { id: 'hall', limits: [2, 3], has: everyday },
  { id: 'yard', limits: [10, 12, 20], has: everyday },
  { id: 'farm', limits: [50, 60], has: everyday },
  { id: 'zoo', limits: [120, 140, 150], has: everyday },
  { id: 'road', limits: [450, 600], has: everyday },
];
const ANATOMY = TABLES.findIndex((table) => table.id === 'anatomy');

// The order in which a match visits the tables: the anatomy drawer is among the first three, and tables of
// about the same size never follow each other.
export function route(rng) {
  for (;;) {
    const order = shuffle(TABLES.map((_, i) => i), rng);
    if (order.indexOf(ANATOMY) < 3 && order.slice(1).every((table, i) => Math.abs(table - order[i]) > 1)) return order;
  }
}

// Shares of the limit: light things are spare moves, and heavy ones only go on a beam that leans the other way.
export const BANDS = { l: [0.05, 0.27], m: [0.3, 0.9], h: [1.05, 1.85] };
export const HANDS = ['llhhh', 'lmhhh', 'mmhhh', 'llmhh', 'lmmhh', 'mmmhh'];
export const HAND = 5;
const TRIES = 1000;
export const MOST_DRAWS = 0.12;
// How many times a deal is tried out, and how far from half the share of rounds won by the starter may then be.
// The short checks come first, to throw the bad ones out quickly.
const CHECKS = [[16, 0.3], [60, 0.14], [200, 0.08]];

export const DEALT = THINGS.filter((t) => !LEFT_OUT.has(t.id) && t.high / t.low <= MOST_VARIED).map(({ id, name, picture, kind, kg }) => ({ id, name, picture, kind, kg: onTag(kg) }));

function draw({ has, guests = () => false }, things, limit, rng) {
  const left = shuffle([...things.filter(has), ...shuffle(things.filter(guests), rng).slice(0, GUESTS)], rng);
  return [0, 1].map(() => shuffle([...pick(HANDS, rng)], rng).map((band) => {
    const [least, most] = BANDS[band].map((share) => share * limit);
    const at = left.findIndex((t) => t.kg >= least && t.kg <= most);
    return at < 0 ? null : left.splice(at, 1)[0];
  }));
}

function isFair(hands, limit, rng) {
  const shares = hands.map((hand) => hand.map((t) => t.kg / limit));
  return CHECKS.every(([times, off]) => {
    const { starter, draws } = tryOut(shares, times, rng);
    return Math.abs(starter - 0.5) <= off && draws <= MOST_DRAWS + off / 4;
  });
}

// Two secret hands for a round, the first for whoever starts. Every deal is tried out before it is used, and only
// one that gives both players an even chance will do. Null when the things left over cannot make one.
export function deal(table, { used = new Set(), rng }) {
  for (const limit of shuffle(table.limits, rng)) {
    const things = DEALT.filter((t) => !used.has(t.id) && t.kg >= BANDS.l[0] * limit && t.kg <= BANDS.h[1] * limit);
    for (let i = 0; i < TRIES; i++) {
      const hands = draw(table, things, limit, rng);
      if (!hands.flat().includes(null) && isFair(hands, limit, rng)) return { limit, hands };
    }
  }
  return null;
}
