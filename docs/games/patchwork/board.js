import { pick, shuffle } from '../../shared/rng.js';
import { EVERYDAY, RARE } from './lexicon.js';
import { touch } from './score.js';

const SIZE = 6;
const SHORTEST = 4;
const LONGEST = 6;
const CUTS = [[4, 4, 4, 4, 5, 5, 5, 5], [4, 4, 4, 4, 4, 5, 5, 6], [4, 4, 4, 4, 4, 4, 6, 6]];
const VOWELS = [11, 16];
const SAME_LETTER = 5;
const WORDS_WANTED = 120;

const range = (n) => Array.from({ length: n }, (_, i) => i);
const tiles = (word) => word.match(/qu|[a-z]/g);
const label = (tile) => tile[0].toUpperCase() + tile.slice(1);
const count = (list, test) => list.reduce((sum, item) => sum + (test(item) ? 1 : 0), 0);

export function neighbours(size) {
  return range(size * size).map((at) => range(size * size).filter((to) => (
    to !== at && Math.abs((to % size) - (at % size)) <= 1 && Math.abs(Math.floor(to / size) - Math.floor(at / size)) <= 1
  )));
}

export function makeQuilt(size, letters, near = neighbours(size)) {
  return { size, letters, near, codes: letters.map((l) => [...l.toLowerCase()].map((c) => c.charCodeAt(0) - 97)) };
}

const spell = (quilt, lexicon, path) => path.reduce((node, at) => lexicon.follow(node, quilt.codes[at]), 0);
const lengthOf = (quilt, path) => path.reduce((sum, at) => sum + quilt.codes[at].length, 0);
export const isWord = (quilt, lexicon, path) => lengthOf(quilt, path) >= SHORTEST && lexicon.levels[spell(quilt, lexicon, path)] >= RARE;

// Calls visit(path, node) for every word of four letters or more, at least this familiar, that goes on from the given
// path without using a patch that is gone. Stops as soon as visit returns true, and says whether it did.
export function search(quilt, lexicon, level, from, visit, gone = []) {
  const path = [...from];
  const used = quilt.letters.map((_, at) => from.includes(at) || gone.includes(at));
  const grow = (node, length, options) => options.some((at) => {
    if (used[at]) return false;
    const next = lexicon.follow(node, quilt.codes[at]);
    if (!next || lexicon.reach[next] < level) return false;
    const longer = length + quilt.codes[at].length;
    used[at] = true;
    path.push(at);
    const stop = (longer >= SHORTEST && lexicon.levels[next] >= level && visit(path, next) === true) || grow(next, longer, quilt.near[at]);
    path.pop();
    used[at] = false;
    return stop;
  });
  return grow(spell(quilt, lexicon, from), lengthOf(quilt, from), from.length ? quilt.near[from.at(-1)] : range(quilt.letters.length));
}

// Everyday words of four to six letters to sew boards from, sorted by how many patches they take.
export function stockOf(lexicon) {
  const stock = range(LONGEST + 1).map(() => []);
  for (const word of lexicon.list(EVERYDAY)) if (word.length >= SHORTEST && word.length <= LONGEST) stock[tiles(word).length].push(tiles(word).map(label));
  return stock;
}

// A walk that visits every patch once, or null if it ran into a corner.
function wander(near, rng) {
  const left = new Set(range(near.length));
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

// Whether the words can be put in pairs that touch, so that every cloth can count double.
const pairsUp = ([one, ...rest]) => !one || rest.some((other, i) => touch(SIZE, one, other) && pairsUp(rest.toSpliced(i, 1)));

function isInviting(quilt, { lexicon, rude }) {
  const { letters } = quilt;
  const vowels = count(letters, (l) => 'AEIOU'.includes(l));
  if (vowels < VOWELS[0] || vowels > VOWELS[1]) return false;
  if (letters.some((l) => count(letters, (other) => other === l) > SAME_LETTER)) return false;
  if (search(quilt, rude, RARE, [], () => true)) return false;
  const useful = letters.map(() => new Set());
  const all = new Set();
  search(quilt, lexicon, EVERYDAY, [], (path, node) => {
    all.add(node);
    path.forEach((at) => useful[at].add(node));
  });
  return all.size >= WORDS_WANTED && useful.every((words) => words.size >= 2);
}

// A board is one long walk over every patch, cut up into eight everyday words, so a perfect quilt always exists.
export function makeBoard(shelf, rng) {
  const near = neighbours(SIZE);
  while (true) {
    const walk = wander(near, rng);
    if (!walk) continue;
    let done = 0;
    const words = shuffle(pick(CUTS, rng), rng).map((length) => walk.slice(done, done += length));
    if (!pairsUp(words)) continue;
    const letters = [];
    for (const cells of words) pick(shelf.stock[cells.length], rng).forEach((letter, i) => { letters[cells[i]] = letter; });
    const quilt = makeQuilt(SIZE, letters, near);
    if (isInviting(quilt, shelf)) return { ...quilt, words };
  }
}
