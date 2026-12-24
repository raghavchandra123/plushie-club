import assert from 'node:assert/strict';
import test from 'node:test';
import { GAP_MS, Game, READY_MS, SECONDS, lexicon, pointsFor } from '../docs/games/nibbles/logic.js';
import { EVERYDAY } from '../docs/games/patchwork/lexicon.js';
import { makeQuilt, search } from '../docs/games/patchwork/board.js';
import { mulberry32 } from '../docs/shared/rng.js';

const IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const TOYS = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];
function begin(count = 2, { keepsake = null, seed = 1 } = {}) {
  const game = new Game({ players: IDS.slice(0, count), plushies: TOYS.slice(0, count), rng: mulberry32(seed), keepsake });
  const here = [...game.state.players];
  const at = { now: 1000 };
  const go = (ms, who = here) => { for (let left = ms; left > 0; left -= 100) game.tick(at.now += Math.min(100, left), who); };
  game.tick(at.now, here);
  return { game, go, at, here };
}
function playing(...args) {
  const all = begin(...args);
  all.go(READY_MS);
  return all;
}
// Puts these letters on the tray, row by row.
const lay = (game, rows) => [...rows.join('')].forEach((letter, i) => { game.state.tiles[i].letter = letter; });
const TRAY = ['CATSX', 'XXERX', 'XXXXX', 'XDOGX', 'XXXXX'];
const idsOf = (game, ...cells) => cells.map((cell) => game.state.tiles[cell].id);
const events = (game) => game.events.splice(0);

test('a longer word is worth far more', () => {
  assert.deepEqual([3, 4, 5, 6, 7, 8].map(pointsFor), [1, 3, 6, 10, 15, 21]);
});

test('two or three share a tray of 5 by 5, and larger companies one of 6 by 6', () => {
  assert.deepEqual(IDS.slice(1).map((_, i) => begin(i + 2).game.state.size), [5, 5, 6, 6, 6, 6, 6]);
});

test('nothing can be eaten before it starts', () => {
  const { game, go } = begin();
  lay(game, TRAY);
  game.act('a', { do: 'eat', ids: idsOf(game, 0, 1, 2) });
  assert.deepEqual(game.state.scores, [0, 0]);
  go(READY_MS + 100);
  assert.equal(game.state.phase, 'play');
  assert.deepEqual(events(game).map((e) => e.type), ['start']);
});

test('a word is eaten, counted, and its places stay empty for a moment', () => {
  const { game, go } = playing();
  events(game);
  lay(game, TRAY);
  const ids = idsOf(game, 0, 1, 2);
  game.act('b', { do: 'eat', ids });
  assert.deepEqual(game.state.scores, [0, 1]);
  assert.deepEqual(events(game), [{ type: 'ate', by: 'b', word: 'cat', points: 1, ids }]);
  assert.deepEqual(game.publicState().tiles.slice(0, 4).map((t) => t.by), [1, 1, 1, null]);
  go(GAP_MS + 200);
  const now = game.publicState().tiles;
  assert.ok(now.every((t) => t.by === null));
  assert.ok([0, 1, 2].every((cell) => now[cell].id !== ids[cell] && now[cell].id % 25 === cell), 'fresh ones in the same places, with new ids');
  assert.equal(events(game).filter((e) => e.type === 'fresh').length, 1);
});

test('whoever is second finds the letters gone', () => {
  const { game, go } = playing();
  lay(game, TRAY);
  const ids = idsOf(game, 0, 1, 2);
  const longer = idsOf(game, 0, 1, 2, 3);
  events(game);
  game.act('a', { do: 'eat', ids });
  game.act('b', { do: 'eat', ids: longer });
  assert.deepEqual(events(game).map((e) => [e.type, e.by, e.why]), [['ate', 'a', undefined], ['no', 'b', 'gone']]);
  go(GAP_MS + 200);
  game.act('b', { do: 'eat', ids: longer });
  assert.equal(events(game).at(-1).why, 'gone', 'even once there are fresh ones');
  assert.deepEqual(game.state.scores, [1, 0]);
});

test('others can eat elsewhere at the same time', () => {
  const { game } = playing(3);
  lay(game, TRAY);
  game.act('a', { do: 'eat', ids: idsOf(game, 0, 1, 2) });
  game.act('c', { do: 'eat', ids: idsOf(game, 16, 17, 18) });
  assert.deepEqual(game.state.scores, [1, 0, 1]);
});

test('each word counts once in a game, and what is no word does not count', () => {
  const { game, go } = playing();
  lay(game, TRAY);
  game.act('a', { do: 'eat', ids: idsOf(game, 0, 1, 2) });
  go(GAP_MS + 200);
  lay(game, TRAY);
  events(game);
  game.act('b', { do: 'eat', ids: idsOf(game, 0, 1, 2) });
  game.act('b', { do: 'eat', ids: idsOf(game, 5, 6, 10) });
  assert.deepEqual(events(game).map((e) => e.why), ['had', 'word']);
  assert.deepEqual(game.state.scores, [1, 0]);
});

test('letters have to touch, and each is used once', () => {
  const { game } = playing();
  lay(game, ['CXTSX', 'XAERX', 'XXXXX', 'XXXXX', 'XXXXX']);
  events(game);
  for (const ids of [idsOf(game, 0, 1, 3), idsOf(game, 0, 6, 0), idsOf(game, 0, 6), 'cat', null, [1.5, 2, 3], [-1, 0, 1]]) game.act('a', { do: 'eat', ids });
  assert.deepEqual(events(game), []);
  game.act('a', { do: 'eat', ids: idsOf(game, 0, 6, 2) });
  assert.deepEqual(game.state.scores, [1, 0], 'slanting is fine');
});

test('Qu is one biscuit and two letters', () => {
  const { game } = playing();
  lay(game, ['XITXX', 'XXXXX', 'XXXXX', 'XXXXX', 'XXXXX']);
  game.state.tiles[0].letter = 'Qu';
  game.act('a', { do: 'eat', ids: idsOf(game, 0, 1, 2) });
  assert.deepEqual(game.state.scores, [3, 0]);
});

test('after two minutes it is over, and the most points win', () => {
  const { game, go } = playing();
  lay(game, TRAY);
  game.act('a', { do: 'eat', ids: idsOf(game, 0, 1, 2, 3) });
  game.act('b', { do: 'eat', ids: idsOf(game, 16, 17, 18) });
  go(SECONDS * 1000 - 500);
  assert.equal(game.over, false);
  go(600);
  assert.equal(game.over, true);
  assert.deepEqual(game.result, { winners: ['a'], title: 'Mr. Henry wins', note: '3 points' });
  assert.deepEqual(game.keepsake, { best: { word: 'cats', plushie: 'henry' } });
});

test('equals share the win, and nobody wins a game without words', () => {
  const { game, go } = playing(3);
  lay(game, TRAY);
  game.act('a', { do: 'eat', ids: idsOf(game, 0, 1, 2) });
  game.act('b', { do: 'eat', ids: idsOf(game, 16, 17, 18) });
  go(SECONDS * 1000 + 100);
  assert.deepEqual(game.result, { winners: ['a', 'b'], title: 'Mr. Henry and Peter win', note: '1 point each' });
  const other = playing(2);
  other.go(SECONDS * 1000 + 100);
  assert.deepEqual(other.game.result, { winners: [], title: 'Still peckish', note: 'Nobody ate a word' });
});

test('the book keeps the longest word of all time', () => {
  const { game, go } = playing(2, { keepsake: { best: { word: 'sprinter', plushie: 'dino' } } });
  lay(game, TRAY);
  game.act('a', { do: 'eat', ids: idsOf(game, 0, 1, 2) });
  go(SECONDS * 1000 + 100);
  assert.deepEqual(game.keepsake, { best: { word: 'sprinter', plushie: 'dino' } });
});

test('the clock stands still while fewer than two are here', () => {
  const { game, go, at } = playing(3);
  go(10_000);
  const { ends } = game.publicState();
  assert.equal(ends, at.now + SECONDS * 1000 - 10_000);
  go(5000, ['a']);
  assert.equal(game.publicState().ends, null);
  assert.equal(game.publicState().left, SECONDS * 1000 - 10_000);
  lay(game, TRAY);
  game.act('a', { do: 'eat', ids: idsOf(game, 0, 1, 2) });
  assert.deepEqual(game.state.scores, [0, 0, 0], 'and nobody eats alone');
  go(100, ['a', 'b']);
  assert.ok(game.publicState().ends > at.now + SECONDS * 1000 - 10_200, 'two of three are enough to go on');
});

test('a saved game goes on where it was', () => {
  const { game, go, at, here } = playing();
  lay(game, TRAY);
  game.act('a', { do: 'eat', ids: idsOf(game, 0, 1, 2) });
  go(3000);
  const again = Game.load(JSON.parse(JSON.stringify(game.save())), { rng: mulberry32(2) });
  again.tick(at.now + 60_000, here);
  assert.equal(again.publicState().ends, at.now + 60_000 + SECONDS * 1000 - 3000);
  assert.deepEqual(again.state.scores, [1, 0]);
});

test('the state does not change while nothing happens, so nothing is sent', () => {
  const { game, go } = playing();
  const before = JSON.stringify(game.publicState());
  go(2000);
  assert.equal(JSON.stringify(game.publicState()), before);
});

test('there are always plenty of everyday words on the tray', () => {
  for (const count of [2, 8]) {
    const { game, go } = playing(count, { seed: count });
    let least = Infinity;
    for (let round = 0; round < 25; round++) {
      const { size, tiles } = game.state;
      const found = [];
      const words = new Set();
      search(makeQuilt(size, tiles.map((t) => t.letter)), lexicon, EVERYDAY, [], (path, node) => { words.add(node); found.push([...path]); });
      least = Math.min(least, words.size);
      const path = found[Math.floor(found.length / 2)];
      game.act('a', { do: 'eat', ids: path.map((cell) => tiles[cell].id) });
      go(GAP_MS + 200);
    }
    assert.ok(least >= 15, `${count} players: ${least}`);
  }
});
