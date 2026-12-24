import { pick } from '../../shared/rng.js';
import { COMMON, EVERYDAY, RARE } from './lexicon.js';

const SHORTEST = 3;
const LONGEST = 7;
const VOWELS = [0.28, 0.5];
const WORDS_WANTED = { 3: 20, 4: 55, 5: 100 };
const SAME_LETTER = { 3: 2, 4: 3, 5: 4 };

const range = (n) => Array.from({ length: n }, (_, i) => i);
const tiles = (word) => word.match(/qu|[a-z]/g);
const label = (tile) => tile[0].toUpperCase() + tile.slice(1);
const count = (list, test) => list.reduce((sum, item) => sum + (test(item) ? 1 : 0), 0);

export function neighbours(size) {
  return range(size * size).map((at) => range(size * size).filter((to) => (
    to !== at && Math.abs((to % size) - (at % size)) <= 1 && Math.abs(Math.floor(to / size) - Math.floor(at / size)) <= 1
  )));
}

export function makeQuilt(size, letters) {
  return { size, letters, near: neighbours(size), codes: letters.map((l) => [...l.toLowerCase()].map((c) => c.charCodeAt(0) - 97)) };
}

const spell = (quilt, lexicon, path) => path.reduce((node, at) => lexicon.follow(node, quilt.codes[at]), 0);
export const isWord = (quilt, lexicon, path) => lexicon.levels[spell(quilt, lexicon, path)] >= RARE;

// Calls visit(path, node) for every word, at least this familiar, that goes on from the given path.
// Stops as soon as visit returns true, and says whether it did.
export function search(quilt, lexicon, level, from, visit) {
  const path = [...from];
  const used = quilt.letters.map((_, at) => from.includes(at));
  const grow = (node, options) => options.some((at) => {
    if (used[at]) return false;
    const next = lexicon.follow(node, quilt.codes[at]);
    if (!next || lexicon.reach[next] < level) return false;
    used[at] = true;
    path.push(at);
    const stop = (lexicon.levels[next] >= level && visit(path, next) === true) || grow(next, quilt.near[at]);
    path.pop();
    used[at] = false;
    return stop;
  });
  return grow(spell(quilt, lexicon, from), from.length ? quilt.near[from.at(-1)] : range(quilt.letters.length));
}

const fresh = (path, stitched) => count(path, (at) => !stitched[at]);
const lengthOf = (quilt, path) => path.reduce((sum, at) => sum + quilt.letters[at].length, 0);

// The best word to aim for from here: it covers many bare patches, is familiar, and is short.
function bestWord(quilt, lexicon, level, longest, from, stitched) {
  let best = null;
  let bestScore = -Infinity;
  search(quilt, lexicon, level, from, (path, node) => {
    if (lengthOf(quilt, path) > longest) return;
    const score = 100 * fresh(path, stitched) + 10 * lexicon.levels[node] - path.length;
    if (score > bestScore) {
      best = [...path];
      bestScore = score;
    }
  });
  return best;
}

// What the lamp shows: a patch to add, or 'finish'.
export function nextStep(quilt, lexicon, path, stitched) {
  const best = bestWord(quilt, lexicon, COMMON, LONGEST, path, stitched);
  if (isWord(quilt, lexicon, path) && fresh(best ?? path, stitched) <= fresh(path, stitched)) return 'finish';
  return (best ?? bestWord(quilt, lexicon, RARE, Infinity, path, stitched))[path.length];
}

// How many words it takes when each one covers as many bare patches as it can.
export function parFor(quilt, lexicon) {
  const stitched = quilt.letters.map(() => false);
  let words = 0;
  while (stitched.includes(false)) {
    bestWord(quilt, lexicon, COMMON, LONGEST, [], stitched).forEach((at) => { stitched[at] = true; });
    words++;
  }
  return words;
}

// Everyday words to sew boards from, sorted by how many patches they take.
export function stockOf(lexicon) {
  const stock = range(LONGEST + 1).map(() => []);
  for (const word of lexicon.list(EVERYDAY)) if (word.length <= LONGEST) stock[tiles(word).length].push(tiles(word).map(label));
  return stock;
}

// A walk that visits every patch once, or null if it ran into a corner.
function wander(size, near, rng) {
  const left = new Set(range(size * size));
  const open = (at) => count(near[at], (to) => left.has(to));
  const walk = [];
  let at = pick([...left], rng);
  while (true) {
    left.delete(at);
    walk.push(at);
    const options = near[at].filter((to) => left.has(to));
    if (!options.length) return left.size ? null : walk;
    const least = Math.min(...options.map(open));
    at = pick(options.filter((to) => open(to) <= least + 1), rng);
  }
}

function cutUp(total, rng) {
  const lengths = [];
  let left = total;
  while (left > LONGEST) {
    const length = pick([4, 5, 6].filter((n) => left - n >= SHORTEST), rng);
    lengths.push(length);
    left -= length;
  }
  return [...lengths, left];
}

function isInviting(quilt, { lexicon, rude }) {
  const { size, letters } = quilt;
  const vowels = count(letters, (l) => 'AEIOU'.includes(l)) / letters.length;
  if (vowels < VOWELS[0] || vowels > VOWELS[1]) return false;
  if (letters.some((l) => count(letters, (other) => other === l) > SAME_LETTER[size])) return false;
  if (search(quilt, rude, RARE, [], () => true)) return false;
  if (letters.some((_, at) => !search(quilt, lexicon, RARE, [at], () => true))) return false;
  const words = letters.map(() => new Set());
  const all = new Set();
  search(quilt, lexicon, EVERYDAY, [], (path, node) => {
    if (lengthOf(quilt, path) > LONGEST) return;
    all.add(node);
    path.forEach((at) => words[at].add(node));
  });
  return all.size >= WORDS_WANTED[size] && words.every((w) => w.size >= 2);
}

// A board is one long walk over every patch, cut up into everyday words, so it can always be finished.
export function makeBoard(size, shelf, rng) {
  const near = neighbours(size);
  while (true) {
    const walk = wander(size, near, rng);
    if (!walk) continue;
    const sewn = cutUp(walk.length, rng).flatMap((length) => pick(shelf.stock[length], rng));
    const letters = [];
    walk.forEach((at, i) => { letters[at] = sewn[i]; });
    const quilt = makeQuilt(size, letters);
    if (isInviting(quilt, shelf)) return quilt;
  }
}
