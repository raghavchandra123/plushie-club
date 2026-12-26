import assert from 'node:assert/strict';
import test from 'node:test';
import { KINDS } from '../docs/games/nibbles/kinds.js';
import { Game, READY_MS, lexicon } from '../docs/games/nibbles/logic.js';
import { EVERYDAY } from '../docs/games/patchwork/lexicon.js';
import { makeQuilt, search } from '../docs/games/patchwork/board.js';
import { mulberry32 } from '../docs/shared/rng.js';

const IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const TOYS = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];
const { seconds: SECONDS, worth } = KINDS.fresh;
function begin(count = 2, { keepsake = null, seed = 1, kind = 'fresh' } = {}) {
  const game = new Game({ players: IDS.slice(0, count), plushies: TOYS.slice(0, count), rng: mulberry32(seed), keepsake });
  const here = [...game.state.players];
  const at = { now: 1000 };
  const go = (ms, who = here) => { for (let left = ms; left > 0; left -= 100) game.tick(at.now += Math.min(100, left), who); };
  if (kind) game.act('a', { do: 'choose', kind });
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
  assert.deepEqual([3, 4, 5, 6, 7, 8].map(worth), [1, 3, 6, 10, 15, 21]);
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

test('a word is eaten and counted, and at once there are fresh letters in the same places', () => {
  const { game } = playing();
  events(game);
  lay(game, TRAY);
  const before = game.publicState().tiles;
  const ids = idsOf(game, 0, 1, 2);
  game.act('b', { do: 'eat', ids });
  assert.deepEqual(game.state.scores, [0, 1]);
  assert.deepEqual(events(game), [{ type: 'ate', by: 'b', word: 'cat', points: 1, ids }]);
  const { tiles } = game.publicState();
  assert.ok([0, 1, 2].every((cell) => tiles[cell].id !== ids[cell] && tiles[cell].id % 25 === cell && tiles[cell].letter), 'new ones with new ids');
  assert.deepEqual(tiles.slice(3), before.slice(3), 'and nothing else moves');
});

test('whoever is second finds the letters gone', () => {
  const { game } = playing();
  lay(game, TRAY);
  const ids = idsOf(game, 0, 1, 2);
  const longer = idsOf(game, 0, 1, 2, 3);
  events(game);
  game.act('a', { do: 'eat', ids });
  game.act('b', { do: 'eat', ids: longer });
  assert.deepEqual(events(game).map((e) => [e.type, e.by, e.why]), [['ate', 'a', undefined], ['no', 'b', 'gone']]);
  assert.deepEqual(game.state.scores, [1, 0]);
});

test('others can eat elsewhere at the same time', () => {
  const { game } = playing(3);
  lay(game, TRAY);
  game.act('a', { do: 'eat', ids: idsOf(game, 0, 1, 2) });
  game.act('c', { do: 'eat', ids: idsOf(game, 16, 17, 18) });
  assert.deepEqual(game.state.scores, [1, 0, 1]);
});

test('the same word counts every time, for anybody', () => {
  const { game } = playing();
  for (const by of ['a', 'b', 'b']) {
    lay(game, TRAY);
    game.act(by, { do: 'eat', ids: idsOf(game, 0, 1, 2) });
  }
  assert.deepEqual(game.state.scores, [1, 2]);
  assert.deepEqual(game.publicState().counts, [1, 2]);
});

test('what is no word does not count', () => {
  const { game } = playing();
  lay(game, TRAY);
  events(game);
  const ids = idsOf(game, 5, 6, 10);
  game.act('b', { do: 'eat', ids });
  assert.deepEqual(events(game), [{ type: 'no', by: 'b', why: 'word', ids }]);
  assert.deepEqual(game.state.scores, [0, 0]);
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
    const { game } = playing(count, { seed: count });
    let least = Infinity;
    for (let round = 0; round < 25; round++) {
      const { size, tiles } = game.state;
      const found = [];
      const words = new Set();
      search(makeQuilt(size, tiles.map((t) => t.letter)), lexicon, EVERYDAY, [], (path, node) => { words.add(node); found.push([...path]); });
      least = Math.min(least, words.size);
      const path = found[Math.floor(found.length / 2)];
      game.act('a', { do: 'eat', ids: path.map((cell) => tiles[cell].id) });
    }
    assert.ok(least >= 15, `${count} players: ${least}`);
  }
});

// ---- the two kinds of game ----

test('it waits until somebody chooses a kind, and the first choice counts', () => {
  const { game, go } = begin(3, { kind: null });
  go(60_000);
  assert.equal(game.state.phase, 'choose');
  assert.deepEqual(game.publicState().tiles, []);
  for (const kind of ['boggle', 'toString', null, 7]) game.act('b', { do: 'choose', kind });
  game.act('stranger', { do: 'choose', kind: 'classic' });
  assert.equal(game.state.phase, 'choose');
  game.act('b', { do: 'choose', kind: 'classic' });
  game.act('a', { do: 'choose', kind: 'fresh' });
  assert.equal(game.publicState().kind, 'classic');
  assert.equal(game.publicState().phase, 'ready');
  assert.notEqual(game.publicState().ends, null, 'and the clock runs at once');
  go(READY_MS + 100);
  assert.equal(game.state.phase, 'play');
});

const classic = (count = 2, more = {}) => playing(count, { kind: 'classic', ...more });
const BOARD = ['CATS', 'XREX', 'XXDX', 'DOGX'];
const spell = (game, by, ...cells) => game.act(by, { do: 'eat', ids: idsOf(game, ...cells) });
const [CAT, CATS, RED, DOG] = [[0, 1, 2], [0, 1, 2, 3], [5, 6, 10], [12, 13, 14]];

test('classic: two or three share a board of 4 by 4, and larger companies one of 5 by 5', () => {
  assert.deepEqual(IDS.slice(1).map((_, i) => begin(i + 2, { kind: 'classic' }).game.state.size), [4, 4, 5, 5, 5, 5, 5]);
});

test('classic: the letters stay, so everybody can use them again and again', () => {
  const { game } = classic();
  lay(game, BOARD);
  const before = JSON.stringify(game.publicState().tiles);
  events(game);
  spell(game, 'a', ...CAT);
  spell(game, 'a', ...CATS);
  spell(game, 'b', ...CAT);
  assert.deepEqual(game.publicState().counts, [2, 1]);
  assert.equal(JSON.stringify(game.publicState().tiles), before);
  assert.deepEqual(events(game).map((e) => [e.type, e.by]), [['found', 'a'], ['found', 'a'], ['found', 'b']]);
});

test('classic: nobody finds the same word twice, on any path', () => {
  const { game } = classic();
  lay(game, ['CATX', 'XXCX', 'XXXX', 'XXXX']);
  spell(game, 'a', ...CAT);
  events(game);
  spell(game, 'a', 6, 1, 2);
  assert.deepEqual(events(game).map((e) => [e.type, e.why]), [['no', 'had']]);
  assert.deepEqual(game.publicState().counts, [1, 0]);
});

test('classic: words are secret until the time is up', () => {
  const { game, go } = classic(3);
  lay(game, BOARD);
  events(game);
  spell(game, 'a', ...CATS);
  assert.ok(!JSON.stringify([game.publicState(), events(game)]).toLowerCase().includes('cats'));
  assert.deepEqual(game.publicState().scores, [0, 0, 0]);
  assert.deepEqual(game.privateState('a'), { words: ['cats'] });
  assert.deepEqual(game.privateState('b'), { words: [] });
  go(KINDS.classic.seconds * 1000 + 100);
  assert.deepEqual(game.publicState().lists[0], [{ word: 'cats', shared: false }]);
});

test('classic: a word that two have found counts for neither', () => {
  const { game, go } = classic();
  lay(game, BOARD);
  spell(game, 'a', ...CAT);
  spell(game, 'a', ...RED);
  spell(game, 'a', ...CATS);
  spell(game, 'b', ...CAT);
  spell(game, 'b', ...DOG);
  go(KINDS.classic.seconds * 1000 - 500);
  assert.equal(game.over, false, 'three minutes are longer than two');
  go(600);
  assert.deepEqual(game.publicState().scores, [2, 1]);
  assert.deepEqual(game.publicState().lists, [
    [{ word: 'cats', shared: false }, { word: 'red', shared: false }, { word: 'cat', shared: true }],
    [{ word: 'dog', shared: false }, { word: 'cat', shared: true }],
  ]);
  assert.deepEqual(game.result, { winners: ['a'], title: 'Mr. Henry wins', note: '2 points' });
  assert.deepEqual(game.keepsake, { best: { word: 'cats', plushie: 'henry' } });
});

test('classic: the points are those of the game in the box', () => {
  assert.deepEqual([3, 4, 5, 6, 7, 8, 12].map(KINDS.classic.worth), [1, 1, 2, 3, 5, 11, 11]);
});

test('classic: it can end with no points at all', () => {
  const { game, go } = classic();
  lay(game, BOARD);
  spell(game, 'a', ...CAT);
  spell(game, 'b', ...CAT);
  go(KINDS.classic.seconds * 1000 + 100);
  assert.deepEqual(game.result, { winners: [], title: 'Great minds', note: 'Every word cancelled out' });
  const quiet = classic();
  quiet.go(KINDS.classic.seconds * 1000 + 100);
  assert.deepEqual(quiet.game.result, { winners: [], title: 'Lost for words', note: 'Nobody found one' });
});

test('classic: a saved game keeps its words', () => {
  const { game, at, here } = classic();
  lay(game, BOARD);
  spell(game, 'a', ...CAT);
  const again = Game.load(JSON.parse(JSON.stringify(game.save())), { rng: mulberry32(2) });
  again.tick(at.now + 1000, here);
  assert.deepEqual(again.privateState('a'), { words: ['cat'] });
  assert.equal(again.publicState().kind, 'classic');
});

test('classic: every board has plenty of everyday words', () => {
  for (const count of [2, 8]) {
    for (let seed = 1; seed <= 12; seed++) {
      const { size, tiles } = begin(count, { seed, kind: 'classic' }).game.state;
      const words = new Set();
      search(makeQuilt(size, tiles.map((t) => t.letter)), lexicon, EVERYDAY, [], (_, node) => { words.add(node); });
      assert.ok(words.size >= 25, `${count} players, board ${seed}: ${words.size}`);
    }
  }
});
