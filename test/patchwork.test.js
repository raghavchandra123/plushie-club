import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBoard, makeQuilt, neighbours, search, stockOf } from '../docs/games/patchwork/board.js';
import { COMMON, EVERYDAY, Lexicon, pack, RARE } from '../docs/games/patchwork/lexicon.js';
import { Game, targetFor } from '../docs/games/patchwork/logic.js';
import { outline } from '../docs/games/patchwork/outline.js';
import { gainOf, joins, tally, touch } from '../docs/games/patchwork/score.js';
import { RUDE, WORDS } from '../docs/games/patchwork/words.js';
import { mulberry32 } from '../docs/shared/rng.js';
import { playAs } from './patchwork.bots.js';

const lexicon = new Lexicon(WORDS);
const rude = new Lexicon(RUDE);
const shelf = { lexicon, rude, stock: stockOf(lexicon) };
const players = ['ann', 'bob'];

const start = ({ first = 0, seed = 1, keepsake = null } = {}) => new Game({ players, round: 0, first, rng: mulberry32(seed), keepsake });

// C A R D
// S L O T
// E N I P
// M A T S
const CARDS = [...'CARDSLOTENIPMATS'];
const CARD = [0, 1, 2, 3];
const SLOT = [4, 5, 6, 7];
const PINE = [11, 10, 9, 8];
const MATS = [12, 13, 14, 15];

const on = (letters, extra = {}) => Game.load({ ...start().save(), size: Math.sqrt(letters.length), letters, target: 20, ...extra });
const wait = (game, here = game.state.players) => { game.tick(1000, here); game.tick(20_000, here); };
const say = (game, who, what, rest = {}) => game.act(who, { do: what, n: game.publicState().moves, ...rest });
const now = (game) => game.publicState();
const turn = (game) => now(game).turn;
const add = (game, who, at) => say(game, who, 'add', { at });
const word = (game) => now(game).path.map((p) => now(game).letters[p.at]).join('');
const addAll = (game, cells) => cells.forEach((at) => add(game, turn(game), at));
const cut = (game) => { say(game, turn(game), 'cut'); wait(game); };
function sew(game, cells, cloth) {
  addAll(game, cells);
  say(game, turn(game), 'sew', { cloth });
  wait(game);
}
const copyOf = (game) => Game.load(JSON.parse(JSON.stringify(game.save())));

// ---- words ----

test('the packed list reads back exactly', () => {
  const words = [['car', 2], ['card', 1], ['cards', 0], ['care', 2], ['dot', 0], ['queen', 1]];
  const small = new Lexicon(pack(words));
  for (const [text, level] of words) assert.equal(small.level(text), level, text);
  for (const text of ['ca', 'cared', 'do', 'x', 'dots']) assert.equal(small.level(text), -1, text);
  assert.equal(small.list(COMMON).join(' '), 'car card care queen');
});

test('British and American spellings are both words, and only British ones are familiar', () => {
  for (const text of ['colour', 'grey', 'apologise', 'jumper', 'cat', 'house']) assert.ok(lexicon.level(text) >= COMMON, text);
  for (const text of ['color', 'gray', 'apologize', 'aalii']) assert.ok(lexicon.level(text) >= RARE, text);
  assert.equal(lexicon.level('color'), RARE);
  for (const text of ['at', 'xzq', 'london', 'ok']) assert.equal(lexicon.level(text), -1, text);
});

test('no familiar word is rude, or contains one that is', () => {
  const bad = rude.list(RARE);
  assert.ok(bad.length > 50);
  assert.equal(lexicon.list(COMMON).filter((text) => bad.some((b) => text.includes(b))).length, 0);
});

// ---- boards ----

const pairings = (left) => (left.length ? left.slice(1).flatMap((one, i) => pairings(left.slice(1).toSpliced(i, 1)).map((rest) => [[left[0], one], ...rest])) : [[]]);

test('every board can be cut up into eight everyday words, and sewn for the full 81', () => {
  const near = neighbours(6);
  for (let seed = 0; seed < 300; seed++) {
    const { size, letters, words } = makeBoard(shelf, mulberry32(seed));
    assert.equal(size, 6);
    assert.equal(words.length, 8);
    assert.deepEqual(words.flat().sort((a, b) => a - b), letters.map((_, at) => at), `seed ${seed}: every patch once`);
    for (const cells of words) {
      const text = cells.map((at) => letters[at]).join('').toLowerCase();
      assert.ok(text.length >= 4 && text.length <= 6 && lexicon.level(text) === EVERYDAY, `seed ${seed}: ${text}`);
      assert.ok(cells.every((at, i) => !i || near[cells[i - 1]].includes(at)), `seed ${seed}: ${text} hangs together`);
    }
    const best = Math.max(...pairings(words).map((pairs) => tally({ size, needles: 3, pieces: pairs.flatMap((pair, cloth) => pair.map((cells) => ({ cloth, cells }))) }).total));
    assert.equal(best, 81, `seed ${seed}`);
  }
});

test('no board has a rude word anywhere, and every patch is useful', () => {
  for (let seed = 0; seed < 300; seed++) {
    const quilt = makeBoard(shelf, mulberry32(seed));
    assert.equal(search(quilt, rude, RARE, [], () => true), false, `seed ${seed}: a rude word`);
    const useful = quilt.letters.map(() => new Set());
    search(quilt, lexicon, EVERYDAY, [], (path, node) => path.forEach((at) => useful[at].add(node)));
    assert.ok(useful.every((words) => words.size >= 2), `seed ${seed}: a patch in fewer than two everyday words`);
    assert.ok(new Set(useful.flatMap((words) => [...words])).size >= 120, `seed ${seed}: too few words`);
    const vowels = quilt.letters.filter((l) => 'AEIOU'.includes(l)).length;
    assert.ok(vowels >= 11 && vowels <= 16, `seed ${seed}: ${vowels} vowels`);
  }
});

test('boards are quick to make', () => {
  const times = Array.from({ length: 200 }, (_, seed) => {
    const from = performance.now();
    makeBoard(shelf, mulberry32(9000 + seed));
    return performance.now() - from;
  }).sort((a, b) => a - b);
  assert.ok(times[190] < 150, `${times[190].toFixed(1)} ms`);
});

test('boards differ, even when the dice are stuck', () => {
  assert.notEqual(now(start({ seed: 1 })).letters.join(''), now(start({ seed: 2 })).letters.join(''));
  assert.equal(now(new Game({ players, round: 4, first: 0, rng: () => 0.5, keepsake: null })).letters.length, 36);
});

test('Qu is one patch and two letters', () => {
  const quilt = makeQuilt(3, ['Qu', 'I', 'T', 'E', 'N', 'S', 'A', 'R', 'D']);
  const found = new Set();
  search(quilt, lexicon, EVERYDAY, [0], (path) => { found.add(path.map((at) => quilt.letters[at]).join('').toLowerCase()); });
  assert.ok(found.has('quit'));
  assert.ok(!found.has('quiet'), 'its letters are not in a row');
});

test('a search finds words of four letters or more, and Qu counts as two of them', () => {
  const quilt = makeQuilt(3, ['Qu', 'I', 'T', 'E', 'N', 'S', 'A', 'R', 'D']);
  search(quilt, lexicon, RARE, [], (path) => { assert.ok(path.map((at) => quilt.letters[at]).join('').length >= 4); });
});

// ---- the score ----

const piece = (cloth, ...cells) => ({ cloth, cells });
const score = (pieces, needles = 0) => tally({ size: 4, pieces, needles });

test('pieces touch along an edge, not at a corner, and not round the side of the board', () => {
  assert.equal(touch(4, CARD, SLOT), true);
  assert.equal(touch(4, CARD, PINE), false);
  assert.equal(touch(4, [0, 5], [1]), true);
  assert.equal(touch(4, [0], [5]), false, 'a corner');
  assert.equal(touch(4, [3], [4]), false, 'the end of one row and the start of the next');
  assert.equal(touch(4, [7], [3]), true);
});

test('a patch is a point, and a needle three', () => {
  assert.equal(score([]).total, 0);
  assert.equal(score([], 3).total, 9);
  assert.equal(score([piece(0, ...CARD)], 2).total, 4 + 6);
  assert.equal(score([piece(0, ...CARD), piece(1, ...SLOT)]).total, 8, 'two cloths side by side');
});

test('two pieces of one cloth count double when they touch', () => {
  const side = score([piece(2, ...CARD), piece(2, ...SLOT)], 1);
  assert.equal(side.total, 16 + 3);
  assert.deepEqual(side.cloths[2], { pieces: [4, 4], joined: true, points: 16 });
  assert.deepEqual(side.cloths[0], { pieces: [], joined: false, points: 0 });
  const apart = score([piece(2, ...CARD), piece(2, ...PINE)]);
  assert.equal(apart.total, 8);
  assert.deepEqual(apart.cloths[2], { pieces: [4, 4], joined: false, points: 8 });
  assert.equal(score([piece(2, 0, 1), piece(2, 6, 7)]).total, 4, 'only a corner');
});

test('a whole board by hand: one pair joined, one apart', () => {
  const { cloths, total } = score([piece(0, ...CARD), piece(0, ...SLOT), piece(3, ...PINE), piece(1, ...MATS)], 2);
  assert.deepEqual(cloths.map((c) => c.points), [16, 4, 0, 4]);
  assert.equal(total, 16 + 4 + 4 + 6);
});

test('it is known beforehand whether a word would join its cloth', () => {
  const pieces = [piece(0, ...CARD), piece(1, ...MATS)];
  assert.equal(joins(4, pieces, 0, SLOT), true);
  assert.equal(joins(4, pieces, 1, SLOT), false);
  assert.equal(joins(4, pieces, 2, SLOT), false, 'nothing to join yet');
});

test('the points a word brought in include what its partner gained', () => {
  const state = { size: 4, needles: 2, pieces: [piece(0, ...CARD), piece(0, ...SLOT)] };
  assert.equal(gainOf({ ...state, phase: 'sewn' }), 12);
  assert.equal(gainOf({ ...state, phase: 'cut' }), -3);
  assert.equal(gainOf({ ...state, phase: 'snapped' }), -3);
  assert.equal(gainOf({ ...state, phase: 'play' }), 0);
  assert.equal(gainOf({ ...state, phase: 'done' }), 0);
});

// ---- the shape of a piece ----

const loops = (words) => outline(4, words, 0.03).split('Z').length - 1;

test('a word is one closed shape, however it turns', () => {
  assert.equal(loops([CARD]), 1);
  assert.equal(loops([[0, 5, 10, 15]]), 1, 'corner to corner');
  assert.equal(loops([[0, 1, 5, 4]]), 1);
  assert.equal(loops([[0, 1, 2, 6, 10, 9, 8, 4]]), 2, 'round in a ring, with a hole in the middle');
});

test('patches that meet at a corner hang together only where the word goes', () => {
  assert.equal(loops([[0], [5]]), 2);
  assert.equal(loops([[0, 1, 5, 6]]), 1);
  assert.equal(loops([[0, 5, 1, 4]]), 1);
});

test('two pieces that touch make one bigger shape', () => {
  assert.equal(loops([CARD, SLOT]), 1);
  assert.equal(loops([CARD, PINE]), 2);
});

test('a shape stays inside its patches, but for a narrow neck at the corners', () => {
  const numbers = outline(4, [[0, 5]], 0.03).match(/-?[\d.]+/g).map(Number);
  assert.ok(numbers.every((n) => n >= 0 && n <= 2));
});

// ---- adding letters ----

test('the first quilt is already 6 by 6, with three needles and nothing sewn', () => {
  const state = now(start());
  assert.equal(state.size, 6);
  assert.equal(state.letters.length, 36);
  assert.equal(state.needles, 3);
  assert.deepEqual(state.pieces, []);
  assert.equal(state.target, targetFor(0));
});

test('players add one letter each, in turn', () => {
  const game = on(CARDS);
  assert.equal(turn(game), 'ann');
  add(game, 'bob', 0);
  assert.equal(word(game), '', 'not his turn');
  add(game, 'ann', 0);
  assert.equal(word(game), 'C');
  assert.equal(turn(game), 'bob');
  add(game, 'ann', 1);
  assert.equal(word(game), 'C', 'no second letter');
  add(game, 'bob', 1);
  assert.equal(word(game), 'CA');
  assert.equal(now(game).path.map((p) => p.by).join(), 'ann,bob');
});

test('the second player can be the one to start', () => {
  assert.equal(turn(on(CARDS, { turn: 1 })), 'bob');
  assert.equal(turn(start({ first: 1 })), 'bob');
});

test('only an unused neighbour can be added', () => {
  const game = on(CARDS);
  addAll(game, [0, 1]);
  for (const at of [0, 1, 3, 12, -1, 16, 1.5, '2', null, undefined, NaN, {}]) add(game, 'ann', at);
  assert.equal(word(game), 'CA');
  add(game, 'ann', 2);
  assert.equal(word(game), 'CAR');
});

test('nonsense and late messages are ignored', () => {
  const game = on(CARDS);
  for (const msg of [undefined, null, {}, 7, { do: 'add' }, { do: 'add', at: 0 }, { do: 'add', at: 0, n: 5 }, { do: 'dance', n: 0 }, { do: 'sew', cloth: 0, n: 0 }, { do: 'cut', n: 0 }]) game.act('ann', msg);
  game.act('nobody', { do: 'add', at: 0, n: 0 });
  assert.equal(word(game), '');
  assert.equal(now(game).needles, 3);
  add(game, 'ann', 0);
  game.act('bob', { do: 'add', at: 1, n: 0 });
  assert.equal(word(game), 'C', 'meant for an earlier moment');
});

// ---- three or more ----

const four = ['ann', 'bob', 'cat', 'dan'];
const table = (extra = {}) => on(CARDS, { players: four, ...extra });
const placers = (game) => now(game).path.map((p) => p.by).join();
// Time goes by with only these phones there.
const pass = (game, here, from = 0) => { for (let ms = from; ms <= from + 10_000; ms += 100) game.tick(ms, here); };

test('with more players the turn goes round the table, and every letter remembers who placed it', () => {
  const game = table({ turn: 2 });
  addAll(game, [0, 1, 2]);
  assert.equal(placers(game), 'cat,dan,ann');
  assert.equal(turn(game), 'bob');
  addAll(game, [3]);
  say(game, 'cat', 'sew', { cloth: 0 });
  assert.equal(now(game).phase, 'sewn');
  assert.equal(turn(game), 'dan', 'whoever comes after the one who sewed starts the next word');
});

test('whoever is gone is skipped, but not at once, since a phone may only be loading its page again', () => {
  const game = table();
  addAll(game, [0]);
  const here = ['ann', 'cat', 'dan'];
  game.tick(0, four);
  game.tick(1000, here);
  assert.equal(turn(game), 'bob');
  assert.deepEqual(now(game).skipped, []);
  game.tick(10_000, here);
  assert.equal(turn(game), 'cat');
  assert.deepEqual(now(game).skipped, ['bob']);
  addAll(game, [1, 2, 3]);
  assert.equal(placers(game), 'ann,cat,dan,ann');
  assert.equal(turn(game), 'cat', 'the next time nobody has to wait for him');
});

test('two in a row can be gone', () => {
  const game = table();
  pass(game, ['ann', 'dan']);
  addAll(game, [0]);
  assert.equal(turn(game), 'dan');
  addAll(game, [1]);
  assert.equal(turn(game), 'ann');
});

test('whoever comes back is in again, and a tap from before counts for nothing', () => {
  const game = table({ turn: 1 });
  const { moves } = now(game);
  pass(game, ['ann', 'cat', 'dan']);
  game.act('bob', { do: 'add', at: 0, n: moves });
  assert.equal(word(game), '', 'meant for the turn that he missed');
  game.tick(20_000, four);
  assert.deepEqual(now(game).skipped, []);
  addAll(game, [0, 1, 2]);
  assert.equal(turn(game), 'bob');
});

test('with fewer than two phones left the game waits', () => {
  for (const here of [[], ['ann'], ['bob']]) {
    const game = table();
    addAll(game, [0]);
    pass(game, here);
    assert.equal(turn(game), 'bob', `only ${here}`);
    assert.deepEqual(now(game).skipped, []);
  }
});

test('of two players nobody is ever skipped', () => {
  for (const here of [[], ['ann'], ['bob']]) {
    const game = on(CARDS);
    pass(game, here);
    assert.equal(turn(game), 'ann');
    addAll(game, [0]);
    pass(game, here, 20_000);
    assert.equal(turn(game), 'bob');
  }
});

test('nobody is skipped while the end of a word is still up', () => {
  const game = table();
  addAll(game, [0, 1, 2, 3]);
  say(game, 'ann', 'sew', { cloth: 0 });
  game.tick(0, four);
  game.tick(10_000, ['ann', 'cat', 'dan']);
  assert.equal(now(game).phase, 'play');
  assert.equal(turn(game), 'bob');
  game.tick(10_100, ['ann', 'cat', 'dan']);
  assert.equal(turn(game), 'cat');
});

test('after the TV is loaded again, nobody is skipped for being the last to come back', () => {
  const game = Game.load(JSON.parse(JSON.stringify(table({ turn: 3 }).save())));
  game.tick(0, []);
  game.tick(1500, ['ann', 'bob', 'cat']);
  assert.equal(turn(game), 'dan');
  game.tick(3000, four);
  game.tick(20_000, four);
  assert.equal(turn(game), 'dan');
});

test('everyone wins or loses together', () => {
  const end = (target) => {
    const game = on(CARDS, { players: four, target });
    [CARD, SLOT, PINE, MATS].forEach((cells, i) => sew(game, cells, i));
    return game.result.winners;
  };
  assert.deepEqual(end(25), four);
  assert.deepEqual(end(26), []);
});

// ---- sewing ----

test('choosing a cloth finishes the word, and uses the turn', () => {
  const game = on(CARDS);
  addAll(game, [0, 1, 2]);
  assert.equal(now(game).finishable, false, 'CAR is a word, but too short');
  say(game, 'bob', 'sew', { cloth: 0 });
  assert.equal(now(game).phase, 'play');
  add(game, 'bob', 3);
  assert.equal(now(game).finishable, true);
  say(game, 'bob', 'sew', { cloth: 0 });
  assert.equal(now(game).phase, 'play', 'not his turn');
  for (const cloth of [-1, 4, 1.5, '0', null, undefined, {}]) say(game, 'ann', 'sew', { cloth });
  assert.equal(now(game).phase, 'play', 'no such cloth');
  say(game, 'ann', 'sew', { cloth: 2 });
  assert.equal(now(game).phase, 'sewn');
  assert.deepEqual(now(game).pieces, [{ cloth: 2, cells: CARD }]);
  assert.equal(word(game), 'CARD', 'the word stays up for a moment');
  add(game, 'bob', 8);
  assert.equal(word(game), 'CARD');
  wait(game);
  assert.equal(word(game), '');
  assert.equal(now(game).phase, 'play');
  assert.equal(turn(game), 'bob');
});

test('a word can go on instead of being finished', () => {
  const game = on([...'CARDXXXSXXXXXXXX']);
  addAll(game, CARD);
  assert.equal(now(game).finishable, true);
  add(game, 'ann', 7);
  assert.equal(word(game), 'CARDS');
  say(game, 'bob', 'sew', { cloth: 0 });
  assert.deepEqual(now(game).pieces[0].cells, [0, 1, 2, 3, 7]);
});

test('a word that nothing can extend waits to be sewn, and spoiling it snaps the thread', () => {
  const game = on([...'CARDXXXXXXXXXXXX']);
  addAll(game, CARD);
  assert.equal(now(game).phase, 'play');
  assert.equal(now(game).finishable, true);
  add(game, 'ann', 7);
  assert.equal(now(game).phase, 'snapped');
});

test('a sewn patch can never be used again', () => {
  const game = on(CARDS);
  sew(game, CARD, 0);
  for (const at of CARD) add(game, turn(game), at);
  assert.equal(word(game), '');
  addAll(game, [5]);
  add(game, turn(game), 1);
  assert.equal(word(game), 'L');
});

test('sewn patches no longer count when asking whether a word can still be made', () => {
  const game = on([...'CARDXXXXXXXXXXXX'], { pieces: [{ cloth: 0, cells: [3] }] });
  addAll(game, [0, 1]);
  assert.equal(now(game).phase, 'snapped', 'CARD can no longer be made');
});

test('each cloth has room for two words', () => {
  const game = on(CARDS);
  sew(game, CARD, 1);
  sew(game, SLOT, 1);
  addAll(game, PINE);
  say(game, turn(game), 'sew', { cloth: 1 });
  assert.equal(now(game).phase, 'play');
  say(game, turn(game), 'sew', { cloth: 0 });
  assert.equal(now(game).phase, 'sewn');
});

test('the screens hear when two pieces join, and only then', () => {
  const game = on(CARDS);
  const last = () => game.events.at(-1);
  sew(game, CARD, 1);
  assert.deepEqual(last(), { type: 'sewn', by: 'ann', cloth: 1, count: 4, joined: false });
  sew(game, MATS, 1);
  assert.equal(last().joined, false);
  sew(game, SLOT, 0);
  sew(game, PINE, 0);
  assert.equal(last().joined, true);
});

// ---- needles ----

test('letters that cannot become a word snap the thread, and break a needle', () => {
  const game = on(CARDS);
  addAll(game, [0, 4]);
  assert.equal(now(game).phase, 'snapped');
  assert.equal(word(game), 'CS', 'it stays up for a moment');
  assert.equal(now(game).needles, 2);
  assert.equal(turn(game), 'ann');
  assert.equal(game.events.at(-1).type, 'snapped');
  wait(game);
  assert.equal(word(game), '');
  assert.equal(now(game).phase, 'play');
  add(game, 'ann', 0);
  assert.equal(word(game), 'C', 'its letters are free again');
});

test('three letters that only make a short word snap too', () => {
  const game = on([...'CATXXXXXXXXXXXXX']);
  addAll(game, [0, 1]);
  assert.equal(now(game).phase, 'snapped', 'CAT is not enough');
});

test('it only snaps when no path is left, not when the word is merely hard to see', () => {
  const game = on([...'CARLXXXXXXXXXXXX']);
  addAll(game, [0, 1, 2]);
  assert.equal(now(game).phase, 'play', 'CARL is a word, just not one that people know');
});

test('cutting the thread frees the letters, breaks a needle and passes the turn', () => {
  const game = on(CARDS);
  addAll(game, [0, 1]);
  say(game, 'ann', 'cut');
  assert.equal(now(game).phase, 'cut');
  assert.equal(now(game).needles, 2);
  wait(game);
  assert.equal(word(game), '');
  assert.equal(turn(game), 'bob');
});

test('there is nothing to cut before the first letter', () => {
  const game = on(CARDS);
  say(game, 'ann', 'cut');
  assert.equal(now(game).phase, 'play');
  assert.equal(now(game).needles, 3);
});

// ---- the end ----

test('the game ends with the third needle', () => {
  const game = on(CARDS);
  for (let i = 0; i < 3; i++) {
    assert.equal(game.over, false);
    addAll(game, [0]);
    cut(game);
  }
  assert.equal(game.over, true);
  assert.equal(now(game).phase, 'done');
  assert.deepEqual(game.result, { winners: [], title: 'Frayed', note: '0, and you needed 20' });
});

test('the third needle is shown breaking before the end', () => {
  const game = on(CARDS, { needles: 1 });
  addAll(game, [0]);
  say(game, turn(game), 'cut');
  assert.equal(now(game).phase, 'cut');
  assert.equal(game.over, false);
  wait(game);
  assert.equal(game.over, true);
});

test('the game ends when no familiar word is left, though rare ones may be', () => {
  const game = on([...'CARDSLOTXXXXCARL']);
  sew(game, CARD, 0);
  assert.equal(game.over, false);
  sew(game, SLOT, 0);
  assert.equal(game.over, true, 'only CARL is left');
  assert.deepEqual(game.result, { winners: players, title: 'Sewn up', note: '25, and you needed 20' });
});

test('the game ends with the eighth word, even if there is more to find', () => {
  const pieces = [0, 0, 1, 1, 2, 2, 3].map((cloth) => ({ cloth, cells: [] }));
  const game = on(CARDS, { pieces });
  sew(game, CARD, 3);
  assert.equal(game.over, true);
});

test('the target decides, to the point', () => {
  const end = (target) => {
    const game = on(CARDS, { target });
    [CARD, SLOT, PINE, MATS].forEach((cells, i) => sew(game, cells, i));
    return game;
  };
  assert.equal(end(25).result.title, 'Sewn up');
  assert.equal(end(25).result.winners.length, 2);
  assert.equal(end(26).result.title, 'Frayed');
  assert.equal(end(26).result.winners.length, 0);
});

test('nothing happens after the end', () => {
  const game = on(CARDS, { needles: 1 });
  addAll(game, [0]);
  cut(game);
  const before = JSON.stringify(game.save());
  add(game, turn(game), 0);
  wait(game);
  assert.equal(JSON.stringify(game.save()), before);
});

// ---- what is kept ----

const finish = (extra) => {
  const game = on(CARDS, extra);
  [CARD, SLOT, PINE].forEach((cells, i) => sew(game, cells, Math.floor(i / 2)));
  sew(game, MATS, 2);
  return game;
};

test('the quilt is kept, with its best score, and the next target is higher after a win and lower after a loss', () => {
  const won = finish({ target: 20, level: 2, best: 30 });
  assert.equal(tally(now(won)).total, 16 + 4 + 4 + 9);
  assert.deepEqual(won.keepsake, { size: 4, letters: CARDS, cloths: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2], best: 33, level: 3 });
  assert.equal(won.result.note, 'New best: 33');
  const lost = finish({ target: 40, level: 2, best: 50 });
  assert.equal(lost.keepsake.best, 50);
  assert.equal(lost.keepsake.level, 1);
  assert.equal(finish({ target: 40, level: 0 }).keepsake.level, 0, 'never below the first');
  const top = finish({ target: 20, level: 5 }).keepsake.level;
  assert.equal(targetFor(top), targetFor(99));
  assert.ok(targetFor(top - 1) < targetFor(top), 'a loss at the top is felt at once');
  assert.equal(lost.result.note, '33, and you needed 40');
});

test('patches left bare are kept as bare', () => {
  const game = on(CARDS, { needles: 1 });
  sew(game, CARD, 3);
  addAll(game, [5]);
  assert.equal(game.keepsake, null, 'not before the end');
  cut(game);
  assert.deepEqual(game.keepsake.cloths, [3, 3, 3, 3, ...Array(12).fill(null)]);
});

test('the next game starts from what was kept', () => {
  const game = start({ keepsake: { size: 6, letters: [], cloths: [], best: 61, level: 2 } });
  assert.equal(now(game).target, targetFor(2));
  assert.ok(targetFor(2) > targetFor(1));
});

test('targets rise by two to four points, and stop at one that can be reached', () => {
  const targets = Array.from({ length: 40 }, (_, level) => targetFor(level));
  const steps = targets.slice(1).map((target, i) => target - targets[i]);
  const top = steps.indexOf(0);
  assert.ok(top > 0);
  assert.ok(steps.slice(0, top).every((step) => step >= 2 && step <= 4));
  assert.ok(steps.slice(top).every((step) => step === 0));
  assert.ok(targets.at(-1) < 81);
});

test('a saved game carries on from the same place in every phase', () => {
  const moments = {
    empty: () => on(CARDS),
    word: () => { const game = on(CARDS); addAll(game, [0, 1]); return game; },
    finishable: () => { const game = on(CARDS); addAll(game, CARD); return game; },
    sewn: () => { const game = on(CARDS); addAll(game, CARD); say(game, 'ann', 'sew', { cloth: 1 }); return game; },
    snapped: () => { const game = on(CARDS); addAll(game, [0, 4]); return game; },
    cut: () => { const game = on(CARDS); addAll(game, [0]); say(game, 'bob', 'cut'); return game; },
    done: () => finish({}),
  };
  for (const [name, make] of Object.entries(moments)) {
    const game = make();
    game.tick(1000, players);
    const copy = copyOf(game);
    assert.deepEqual(now(copy), now(game), name);
    assert.equal(copy.over, game.over, name);
    assert.deepEqual(copy.result, game.result, name);
    assert.deepEqual(copy.keepsake, game.keepsake, name);
    wait(copy);
    assert.equal(now(copy).phase, name === 'done' ? 'done' : 'play', name);
  }
  const copy = copyOf(moments.word());
  add(copy, 'ann', 2);
  assert.equal(word(copy), 'CAR');
});

test('nothing on the screens gives the way to a perfect quilt away', () => {
  const game = start();
  assert.deepEqual(Object.keys(now(game)).sort(), ['finishable', 'letters', 'moves', 'needles', 'path', 'phase', 'pieces', 'size', 'skipped', 'target', 'turn']);
  assert.deepEqual(game.privateState('ann'), {});
  assert.equal('words' in game.save(), false);
});

// ---- whole games ----

const share = (kind, target, count = 2) => {
  const points = Array.from({ length: 400 }, (_, seed) => playAs(kind, seed, count).points);
  return points.filter((p) => p >= target).length / points.length;
};

test('a pair who plan their cloths win a little over half their first games, and a careless pair seldom', () => {
  const planning = share('planning', targetFor(0));
  assert.ok(planning > 0.5 && planning < 0.65, `planning ${planning}`);
  const careless = share('careless', targetFor(0));
  assert.ok(careless < 0.25, `careless ${careless}`);
  const last = share('planning', targetFor(99));
  assert.ok(last > 0 && last < 0.1, `the last target ${last}`);
});

test('a larger company wins its first game about as often as a pair, even if everyone remembers what they had in mind', () => {
  const pair = share('steady', targetFor(0));
  for (const count of [3, 5, 8]) {
    const group = share('steady', targetFor(0), count);
    assert.ok(Math.abs(group - pair) < 0.1, `${count} players ${group}, and a pair ${pair}`);
  }
});
