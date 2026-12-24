import { shuffle } from '../../shared/rng.js';

export const rowOf = (c) => Math.floor(c / 9);
export const colOf = (c) => c % 9;
export const boxOf = (c) => Math.floor(rowOf(c) / 3) * 3 + Math.floor(colOf(c) / 3);

const CELLS = Array.from({ length: 81 }, (_, i) => i);
const NINE = [0, 1, 2, 3, 4, 5, 6, 7, 8];

export const BOXES = NINE.map((b) => CELLS.filter((c) => boxOf(c) === b));
export const UNITS = [
  ...NINE.map((r) => CELLS.filter((c) => rowOf(c) === r)),
  ...NINE.map((k) => CELLS.filter((c) => colOf(c) === k)),
  ...BOXES,
];
export const PEERS = CELLS.map((c) => [
  ...new Set(UNITS.filter((u) => u.includes(c)).flat().filter((x) => x !== c)),
]);

const ALL = 0b1111111110;
const bitCount = (m) => {
  let n = 0;
  for (; m; m &= m - 1) n++;
  return n;
};
const bitDigit = (m) => 31 - Math.clz32(m);

function maskAt(grid, cell) {
  let used = 0;
  for (const p of PEERS[cell]) used |= 1 << grid[p];
  return ALL & ~used;
}

export function singles(grid) {
  const masks = grid.map((d, c) => (d ? 0 : maskAt(grid, c)));
  const found = new Map();
  for (const c of CELLS) if (masks[c] && bitCount(masks[c]) === 1) found.set(c, bitDigit(masks[c]));
  for (const unit of UNITS) {
    for (let d = 1; d <= 9; d++) {
      let spot = -1;
      let count = 0;
      for (const c of unit) if (masks[c] & (1 << d)) { spot = c; count++; }
      if (count === 1) found.set(spot, d);
    }
  }
  return [...found].map(([cell, digit]) => ({ cell, digit }));
}

export function solveBySingles(start) {
  const grid = [...start];
  for (let found = singles(grid); found.length; found = singles(grid)) {
    for (const { cell, digit } of found) grid[cell] = digit;
  }
  return grid;
}

function tightestCell(grid) {
  let best = -1;
  let bestMask = 0;
  let bestCount = 10;
  for (const c of CELLS) {
    if (grid[c]) continue;
    const mask = maskAt(grid, c);
    const n = bitCount(mask);
    if (n < bestCount) [best, bestMask, bestCount] = [c, mask, n];
    if (n <= 1) break;
  }
  return { cell: best, mask: bestMask };
}

const digitsIn = (mask) => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => mask & (1 << d));

export function countSolutions(start, limit = 2) {
  const grid = [...start];
  let count = 0;
  const search = () => {
    const { cell, mask } = tightestCell(grid);
    if (cell < 0) return void count++;
    for (const d of digitsIn(mask)) {
      grid[cell] = d;
      search();
      grid[cell] = 0;
      if (count >= limit) return;
    }
  };
  search();
  return count;
}

function solvedGrid(rng) {
  const grid = Array(81).fill(0);
  const search = () => {
    const { cell, mask } = tightestCell(grid);
    if (cell < 0) return true;
    for (const d of shuffle(digitsIn(mask), rng)) {
      grid[cell] = d;
      if (search()) return true;
      grid[cell] = 0;
    }
    return false;
  };
  search();
  return grid;
}

function dig(solution, blanks, rng) {
  const givens = [...solution];
  const perBox = Array(9).fill(0);
  const most = Math.ceil(blanks / 9) + 1;
  let left = blanks;
  for (const cell of shuffle(CELLS, rng)) {
    if (!left) break;
    const box = boxOf(cell);
    if (perBox[box] >= most) continue;
    givens[cell] = 0;
    if (solveBySingles(givens).includes(0)) {
      givens[cell] = solution[cell];
      continue;
    }
    perBox[box]++;
    left--;
  }
  const evenlySpread = Math.min(...perBox) >= Math.floor(blanks / 9) - 1;
  return left === 0 && evenlySpread ? givens : null;
}

export function makePuzzle(blanks, rng) {
  for (;;) {
    const solution = solvedGrid(rng);
    const givens = dig(solution, blanks, rng);
    if (givens) return { givens, solution };
  }
}
