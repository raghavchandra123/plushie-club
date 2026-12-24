import test from 'node:test';
import assert from 'node:assert/strict';
import { DOOR, SNACK, STARTS, TALL, WIDE, createMaze, distances, isOpen } from '../docs/games/afterhours/maze.js';
import { mulberry32 } from '../docs/shared/rng.js';

const MANY = 400;
const mazes = Array.from({ length: MANY }, (_, seed) => createMaze(mulberry32(seed), 2));
const tiles = Array.from({ length: WIDE * TALL }, (_, i) => [i % WIDE, Math.floor(i / WIDE)]);
const openTiles = (maze) => tiles.filter(([x, y]) => isOpen(maze, x, y));
const ways = (maze, x, y) => [[0, -1], [-1, 0], [0, 1], [1, 0]].filter(([dx, dy]) => isOpen(maze, x + dx, y + dy)).length;

test('every maze is the size of the room and the same on both sides', () => {
  for (const { rows } of mazes) {
    assert.equal(rows.length, TALL);
    for (const row of rows) {
      assert.equal(row.length, WIDE);
      assert.equal([...row].reverse().join(''), row);
    }
  }
});

test('nobody can get stuck: all corridors join up and none is a dead end', () => {
  mazes.forEach((maze, seed) => {
    const open = openTiles(maze);
    const far = distances(maze, DOOR);
    assert.ok(open.every(([x, y]) => Number.isFinite(far[y * WIDE + x])), `maze ${seed} is in one piece`);
    assert.ok(open.every(([x, y]) => ways(maze, x, y) >= 2), `maze ${seed} has no dead ends`);
  });
});

test('corridors are one tile wide', () => {
  mazes.forEach((maze, seed) => {
    const square = tiles.some(([x, y]) => x < WIDE - 1 && [[0, 0], [1, 0], [0, 1], [1, 1]].every(([dx, dy]) => isOpen(maze, x + dx, y + dy)));
    assert.equal(square, false, `maze ${seed}`);
  });
});

test('the players, the door and the snack are always in a corridor', () => {
  for (const maze of mazes) for (const { x, y } of [...STARTS, DOOR, SNACK]) assert.ok(isOpen(maze, x, y));
});

test('only the places where someone starts are bare', () => {
  for (const count of [2, 5, 8]) {
    const { rows } = createMaze(mulberry32(3), count);
    STARTS.forEach(({ x, y }, seat) => assert.equal(rows[y][x], seat < count ? ' ' : '.'));
  }
});

test('there are four drinks, and a sensible amount to eat', () => {
  mazes.forEach((maze, seed) => {
    const all = maze.rows.join('');
    assert.equal([...all].filter((c) => c === 'o').length, 4);
    const crumbs = [...all].filter((c) => c === '.').length;
    assert.ok(crumbs >= 130 && crumbs <= 200, `maze ${seed} has ${crumbs}`);
  });
});

test('there is at least one way through the curtains, and it comes out on the other side', () => {
  for (const maze of mazes) {
    assert.ok(maze.curtains.length >= 1 && maze.curtains.length <= 2);
    for (const y of maze.curtains) {
      assert.ok(isOpen(maze, 0, y) && isOpen(maze, -1, y) && isOpen(maze, WIDE, y));
      assert.equal(distances(maze, { x: 0, y })[y * WIDE + WIDE - 1], 1);
    }
  }
});

test('the furniture fills every tile that is not a corridor', () => {
  mazes.slice(0, 40).forEach(({ rows, blocks }) => {
    const cells = blocks.flat();
    assert.equal(cells.length, 38);
    assert.equal(new Set(cells.map(String)).size, 38);
    for (const [c, r] of cells) assert.equal(rows[2 + 3 * r][2 + 3 * c], '#');
  });
});

test('mazes differ from each other', () => {
  assert.ok(new Set(mazes.map(({ rows }) => rows.join())).size > MANY * 0.95);
});
