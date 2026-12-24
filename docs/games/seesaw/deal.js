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
const LEAST_OWN = 6;

// What is weighed in a round, from small to large, and the limits in kilos that go with it.
// A few guests may join what a table has, and more of them once that has run out.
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

// How many cards everyone gets, and how many things the beam holds.
export const sizesFor = (count) => ({ hand: { 2: 5, 3: 4 }[count] ?? 3, room: count > 2 ? 12 : 10 });
// How many turns there are at most for whoever comes at this place in the order.
const turnsFor = (place, count, { hand, room }) => Math.min(hand, Math.ceil((room - place) / count));

// Shares of the limit: light and middling things are spare moves, as they can always go on the high side. Heavy ones
// only go on a beam that leans the other way, and among the last kind are some that never do.
export const BANDS = { l: [0.05, 0.27], m: [0.3, 0.9], h: [1.05, 1.85], x: [1.05, 4] };
const ANY = [0.005, 4];
const isSpare = (band) => 'lm'.includes(band);
const fits = (share, [least, most]) => share >= least && share <= most;
const isClear = (share) => fits(share, ANY) && !(share > BANDS.m[1] && share < BANDS.h[0]);
// Dangerous hands, by the number of turns: their spare moves run out before the round does.
export const HANDS = {
  5: ['llhhh', 'lmhhh', 'mmhhh', 'llmhh', 'lmmhh', 'mmmhh'],
  4: ['lmhh', 'mmhh', 'llmh', 'lmmh', 'mmmh'],
  3: ['llh', 'lmh', 'mmh', 'lhh', 'mhh', 'hhh'],
  2: ['lhx', 'mhx', 'hxx'],
  1: ['hxx'],
};
// Heavy things are scarce, so in a round no more than this many get a dangerous hand. The others can always make a safe move.
const RISKY = { least: 3, most: 4 };

// So many deals are laid out and tried. The best few stay, and in copies of them the hand that is furthest off is dealt
// again. After some generations of that, the best are looked at more closely.
const FIELD = 40;
const BEST = 8;
const COPIES = 4;
const GENERATIONS = 6;
const LOOK = 48;
const TRIES = 200;
export const MOST_DRAWS = 0.12;
// How far a hand's share of the lost rounds may be from what is due to it. In a group, chances even out over the match.
const mostUnfair = (count) => (count > 2 ? 0.35 : 0.1);

export const DEALT = THINGS.filter((t) => !LEFT_OUT.has(t.id) && t.high / t.low <= MOST_VARIED).map(({ id, name, picture, kind, kg }) => ({ id, name, picture, kind, kg: onTag(kg) }));

const dangerous = (place, turns, rng) => [...pick(HANDS[turns].filter((hand) => place || [...hand].some(isSpare)), rng)].map((band) => BANDS[band]);
const safe = (turns, size, rng) => Array.from({ length: size }, (_, i) => (i < turns ? BANDS[pick(['l', 'm', 'm'], rng)] : ANY));

// Takes one thing for every band out of the stock, or nothing at all if they are not all there.
function take(stock, bands, limit) {
  const hand = [];
  for (const band of bands) hand.push(stock.find((t) => !hand.includes(t) && fits(t.kg / limit, band)));
  return hand.includes(undefined) ? null : { hand, stock: stock.filter((t) => !hand.includes(t)) };
}

const isInStyle = ({ has }, hands) => hands.flat().filter(has).length >= LEAST_OWN;

// One hand for every place, the dangerous ones for the first in line. Null when there are not enough things for that.
function lay(table, things, { count, line, limit, rng }) {
  const { has, guests = () => false } = table;
  const sizes = sizesFor(count);
  const visitors = shuffle(things.filter(guests), rng);
  let stock = [...shuffle([...things.filter(has), ...visitors.slice(0, GUESTS)], rng), ...visitors.slice(GUESTS)];
  const hands = Array(count);
  const risky = [];
  for (const place of line) {
    const turns = turnsFor(place, count, sizes);
    const danger = risky.length < RISKY.most && take(stock, dangerous(place, turns, rng), limit);
    if (danger) risky.push(place);
    const taken = danger || take(stock, safe(turns, sizes.hand, rng), limit);
    if (!taken) return null;
    hands[place] = taken.hand;
    stock = taken.stock;
  }
  return risky.length >= Math.min(RISKY.least, count) && isInStyle(table, hands) ? { table, limit, hands, risky, stock } : null;
}

// How far a deal is from giving all the dangerous hands the same chance to lose and the safe ones none, and the hand that is furthest off.
function judge(d, times, rng) {
  const { lost, draws } = tryOut(d.hands.map((hand) => hand.map((t) => t.kg / d.limit)), sizesFor(d.hands.length).room, times, rng);
  const off = lost.map((share, place) => Math.abs(share - (d.risky.includes(place) ? 1 / d.risky.length : 0)));
  const most = Math.max(...off);
  return { ...d, unfair: most + Math.max(0, draws - MOST_DRAWS), worst: off.indexOf(most) };
}

function best(deals, size, times, rng) {
  return deals.map((d) => judge(d, times, rng)).sort((a, b) => a.unfair - b.unfair).slice(0, size);
}

// The same deal, but for the hand that is furthest off. It stays as it is if that cannot be done.
function again(d, rng) {
  const { table, limit, hands, risky, worst: place } = d;
  const sizes = sizesFor(hands.length);
  const turns = turnsFor(place, hands.length, sizes);
  const bands = risky.includes(place) ? dangerous(place, turns, rng) : safe(turns, sizes.hand, rng);
  const taken = take(shuffle([...d.stock, ...hands[place]], rng), bands, limit);
  const others = taken && hands.with(place, taken.hand);
  return others && isInStyle(table, others) ? { ...d, hands: others, stock: taken.stock } : d;
}

// Secret hands for a round, in the order of turns, and the places of the dangerous ones, which go to the first in line.
// Nothing that was used comes again. Null when the things left over cannot make a deal that is fair enough.
export function deal(table, { count = 2, line = [...Array(count).keys()], used = new Set(), rng }) {
  // Every limit gets two chances. In the second, the first in line are those with the most turns: the longer a dangerous
  // hand lasts, the fewer heavy things it takes.
  const sizes = sizesFor(count);
  const lasting = line.toSorted((a, b) => turnsFor(b, count, sizes) - turnsFor(a, count, sizes));
  const chances = [line, lasting].flatMap((order) => shuffle(table.limits, rng).map((limit) => ({ limit, order })));
  for (const { limit, order } of chances) {
    const things = DEALT.filter((t) => !used.has(t.id) && isClear(t.kg / limit));
    let field = [];
    for (let i = 0; i < TRIES && field.length < FIELD; i++) {
      const laid = lay(table, things, { count, line: order, limit, rng });
      if (laid) field.push(laid);
    }
    for (let i = 0; i < GENERATIONS; i++) {
      field = best(field, BEST, LOOK, rng);
      field = [...field, ...field.flatMap((d) => Array.from({ length: COPIES }, () => again(d, rng)))];
    }
    const [found] = best(best(field, BEST, LOOK * 2, rng), 1, LOOK * 8, rng);
    if (found?.unfair <= mostUnfair(count)) return { limit, hands: found.hands.map((hand) => shuffle(hand, rng)), risky: found.risky };
  }
  return null;
}
