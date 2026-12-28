import { shuffle, weighted } from '../../shared/rng.js';

// The floor is a lattice of furniture, 8 cells by 5. Each cell is two tiles square with a corridor of one tile
// around it, and cells that belong to the same block have no corridor between them.
export const WIDE = 27;
export const TALL = 18;
export const PITCH = 3;
const HALF = 4;
const ACROSS = HALF * 2;
const DOWN = 5;
const DEN_ROW = 2;
const SIZES = { 1: 1, 2: 4, 3: 6, 4: 3 };
const MOST_SINGLES = 2;
const LONGEST = 3;
const JOINED = 0.55;
const FIRST_LETTER = 'a'.charCodeAt(0);

export const DEN = { x: 13, y: 8.5 };
export const DOOR = { x: 13, y: 7 };
export const SNACK = { x: 13, y: 10 };
// Along the bottom, from the middle outwards: even seats to the left and odd ones to the right.
export const STARTS = [10, 16, 7, 19, 4, 22, 1, 25].map((x) => ({ x, y: 16 }));
const DRINKS = [[1, 4], [25, 4], [1, 13], [25, 13]];
const CURTAINS = [[7], [10], [7, 10]];

export const DIRS = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] };
export const BACK = { up: 'down', left: 'right', down: 'up', right: 'left' };

export const wrap = (x) => (x + WIDE) % WIDE;
// What lies on every tile when the plates are full.
export const CRUMB = 1;
export const DRINK = 2;
export const platesOf = ({ rows }) => [...rows.join('')].map((c) => (c === '.' ? CRUMB : c === 'o' ? DRINK : 0));
export const isOpen = ({ rows }, x, y) => y >= 0 && y < TALL && rows[y][wrap(x)] !== '#';

export function distances(maze, { x, y }) {
  const far = new Array(WIDE * TALL).fill(Infinity);
  const queue = [[x, y]];
  far[y * WIDE + x] = 0;
  for (const [cx, cy] of queue) {
    for (const [dx, dy] of Object.values(DIRS)) {
      const [nx, ny] = [wrap(cx + dx), cy + dy];
      if (!isOpen(maze, nx, ny) || far[ny * WIDE + nx] < Infinity) continue;
      far[ny * WIDE + nx] = far[cy * WIDE + cx] + 1;
      queue.push([nx, ny]);
    }
  }
  return far;
}

const key = (c, r) => r * HALF + c;
const span = (values) => Math.max(...values) - Math.min(...values) + 1;

function fits(block, [c, r]) {
  const next = [...block, [c, r]];
  if (span(next.map(([x]) => x)) > LONGEST || span(next.map(([, y]) => y)) > LONGEST) return false;
  const has = (x, y) => next.some(([a, b]) => a === x && b === y);
  return !next.some(([x, y]) => has(x + 1, y) && has(x, y + 1) && has(x + 1, y + 1));
}

// Cuts the left half into blocks. Returns null when it comes out too crumbly.
function cutHalf(rng) {
  const taken = new Set([key(HALF - 1, DEN_ROW)]);
  const blocks = [];
  const cells = Array.from({ length: HALF * DOWN }, (_, i) => [i % HALF, Math.floor(i / HALF)]);
  for (const cell of shuffle(cells, rng)) {
    if (taken.has(key(...cell))) continue;
    const block = [cell];
    taken.add(key(...cell));
    for (let size = Number(weighted(SIZES, rng)); block.length < size;) {
      const around = block.flatMap(([c, r]) => Object.values(DIRS).map(([dx, dy]) => [c + dx, r + dy]));
      const next = shuffle(around, rng).find(([c, r]) => c >= 0 && c < HALF && r >= 0 && r < DOWN && !taken.has(key(c, r)) && fits(block, [c, r]));
      if (!next) break;
      block.push(next);
      taken.add(key(...next));
    }
    blocks.push(block);
  }
  return blocks.filter((b) => b.length === 1).length > MOST_SINGLES ? null : blocks;
}

const mirror = (block) => block.map(([c, r]) => [ACROSS - 1 - c, r]);

// Only a block that touches the middle once can join its own mirror image without leaving a dead end.
function bothSides(block, rng) {
  const touching = block.filter(([c]) => c === HALF - 1).length;
  if (touching === 1 && span(block.map(([c]) => c)) < LONGEST && rng() < JOINED) return [[...block, ...mirror(block)]];
  return [block, mirror(block)];
}

export function createMaze(rng, players) {
  let half = null;
  while (!half) half = cutHalf(rng);
  const blocks = half.flatMap((block) => bothSides(block, rng));
  return build(blocks, CURTAINS[Math.floor(rng() * CURTAINS.length)], players);
}

// A letter for the block that each cell belongs to, and one number for the curtains.
export function packMaze({ blocks, curtains }) {
  const cells = new Array(ACROSS * DOWN).fill('-');
  blocks.forEach((block, i) => block.forEach(([c, r]) => { cells[r * ACROSS + c] = String.fromCharCode(FIRST_LETTER + i); }));
  return `${cells.join('')}${CURTAINS.findIndex((rows) => String(rows) === String(curtains))}`;
}

export function unpackMaze(code, players) {
  const blocks = [];
  [...code.slice(0, -1)].forEach((letter, i) => {
    if (letter !== '-') (blocks[letter.charCodeAt(0) - FIRST_LETTER] ??= []).push([i % ACROSS, Math.floor(i / ACROSS)]);
  });
  return build(blocks, CURTAINS[code.at(-1)], players);
}

function build(blocks, curtains, players) {
  const den = [[HALF - 1, DEN_ROW], [HALF, DEN_ROW]];
  const owner = new Map([...blocks, den].flatMap((block, i) => block.map((cell) => [String(cell), i])));

  // Tiles on the lattice lines are corridor unless the cells on both sides belong together.
  const isWall = (x, y) => {
    if (x === 0 || x === WIDE - 1) return !curtains.includes(y);
    if (y === 0 || y === TALL - 1) return true;
    const [c, r] = [Math.floor((x - 2) / PITCH), Math.floor((y - 2) / PITCH)];
    const [onColumn, onRow] = [(x - 1) % PITCH === 0, (y - 1) % PITCH === 0];
    if (onColumn && onRow) return false;
    if (!onColumn && !onRow) return true;
    const [a, b] = [owner.get(`${c},${r}`), owner.get(onColumn ? `${c + 1},${r}` : `${c},${r + 1}`)];
    return a !== undefined && a === b;
  };
  const bare = new Set(STARTS.slice(0, players).map(({ x, y }) => `${x},${y}`));
  const drinks = new Set(DRINKS.map(String));
  const tile = (x, y) => {
    if (isWall(x, y)) return '#';
    if (drinks.has(`${x},${y}`)) return 'o';
    return x === 0 || x === WIDE - 1 || bare.has(`${x},${y}`) ? ' ' : '.';
  };
  const rows = Array.from({ length: TALL }, (_, y) => Array.from({ length: WIDE }, (__, x) => tile(x, y)).join(''));
  return { rows, blocks, curtains };
}
