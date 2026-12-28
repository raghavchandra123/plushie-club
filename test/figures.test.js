import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { COUNT_MS, DEAL_MS, GRACE_MS, Game, LAST_MS, PICK_MS, pointsFor, roundsFor } from '../docs/games/figures/logic.js';
import { combine, explore, follow, sumsFor } from '../docs/games/figures/sums.js';
import { mulberry32 } from '../docs/shared/rng.js';

const IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const PLUSHIES = ['henry', 'dino', 'pugly', 'brock', 'jasper', 'kenny', 'jeffrey', 'peter'];

function table(count = 2, { seed = 1, first = 0, keepsake = null } = {}) {
  const players = IDS.slice(0, count);
  const game = new Game({ players, plushies: PLUSHIES.slice(0, count), first, rng: mulberry32(seed), keepsake });
  let now = 1000;
  const wait = (ms, here = players) => { game.tick(now, here); game.tick(now += ms, here); return game.events.splice(0).map((e) => e.type); };
  game.tick(now, players);
  return { game, players, wait, now: () => now, see: () => game.publicState() };
}
// Up to the moment the clock starts, with these tiles and this target if they are given.
function counting(count = 2, { tiles, target, ...rest } = {}) {
  const t = table(count, rest);
  t.game.act(t.players[t.see().chooser], { do: 'large', n: 2, round: t.see().round });
  if (tiles) Object.assign(t.game.state, { tiles, target, way: explore(tiles).get(target) });
  t.wait(DEAL_MS);
  t.work = (id, way, n = 1) => t.game.act(id, { do: 'work', way, n, round: t.see().round });
  return t;
}
const SIX = [100, 25, 3, 6, 8, 2];

test('sums only ever make whole numbers above zero, with the larger one first', () => {
  assert.equal(combine(3, 25, '−'), 22);
  assert.equal(combine(25, 3, '−'), 22);
  assert.equal(combine(4, 100, '÷'), 25);
  assert.equal(combine(3, 25, '÷'), null);
  assert.equal(combine(6, 6, '−'), null);
  assert.equal(combine(6, 7, '×'), 42);
  assert.equal(combine(6, 7, '^'), null);
});

test('a way uses every number once, and what was made can be used again', () => {
  const { values, used } = follow(SIX, [[0, 2, '×'], [6, 1, '+']]);
  assert.deepEqual(values.slice(6), [300, 325]);
  assert.deepEqual([...used].sort(), [0, 1, 2, 6]);
  for (const bad of [[[0, 0, '+']], [[0, 6, '+']], [[0, 1, '+'], [0, 2, '+']], [[0, 1, '?']], ['no'], [[0, 1.5, '+']], [[1, 2, '÷']], [[-1, 2, '+']]]) assert.equal(follow(SIX, bad), null, JSON.stringify(bad));
});

test('a way is told with only the sums that matter', () => {
  const way = [[3, 4, '+'], [2, 0, '×'], [7, 1, '+']];
  assert.deepEqual(sumsFor(SIX, way, 8), [{ a: 100, b: 3, sign: '×', makes: 300 }, { a: 300, b: 25, sign: '+', makes: 325 }]);
});

test('every way that is found leads where it says', () => {
  const ways = explore(SIX);
  assert.ok(ways.size > 700);
  for (const [value, way] of ways) assert.equal(follow(SIX, way).values.at(-1), value);
  assert.equal(ways.get(300).length, 1);
});

test('the same tiles always give the same ways in the same order, so a seed always deals the same', () => {
  const print = (tiles) => createHash('sha1').update(JSON.stringify([...explore(tiles)])).digest('hex').slice(0, 16);
  assert.deepEqual([[25, 50, 75, 100, 1, 2], [100, 3, 3, 7, 8, 10], [75, 9, 8, 7, 6, 5], [50, 25, 10, 10, 5, 1]].map(print), ['a948052a50c2ff0b', '95e06c3c7fbe4ec5', 'f4d6e55a8dec5a41', '2724ecea5591cf7d']);
});

test('the points of the show', () => {
  assert.deepEqual([0, 1, 5, 6, 10, 11, 400].map(pointsFor), [10, 7, 7, 5, 5, 0, 0]);
});

test('everybody chooses equally often, in at least five rounds', () => {
  assert.deepEqual([2, 3, 4, 5, 6, 7, 8].map(roundsFor), [6, 6, 8, 5, 6, 7, 8]);
});

test('whoever chooses decides how many large numbers there are', () => {
  for (const n of [0, 1, 2, 3, 4]) {
    const { game, see } = table(3, { first: 1, seed: n + 3 });
    assert.deepEqual([see().phase, see().chooser, see().tiles], ['pick', 1, null]);
    game.act('a', { do: 'large', n, round: 0 });
    game.act('b', { do: 'large', n: 5, round: 0 });
    game.act('b', { do: 'large', n: 1.5, round: 0 });
    game.act('b', { do: 'large', n, round: 1 });
    assert.equal(see().phase, 'pick');
    game.act('b', { do: 'large', n, round: 0 });
    const { phase, tiles, target } = see();
    assert.equal(phase, 'deal');
    assert.equal(tiles.length, 6);
    assert.equal(tiles.filter((v) => v > 10).length, n);
    const large = tiles.filter((v) => v > 10);
    assert.equal(new Set(large).size, large.length);
    assert.ok(tiles.filter((v) => v <= 10).every((v, _, all) => all.filter((x) => x === v).length <= 2));
    assert.ok(target >= 101 && target <= 999);
  }
});

test('every target can be made, and later ones take more steps', () => {
  const steps = [];
  for (let seed = 0; seed < 60; seed++) {
    const { game, see } = table(2, { seed });
    game.state.round = seed % 6;
    game.act(game.state.players[see().chooser], { do: 'large', n: seed % 5, round: see().round });
    const { tiles, target, way } = game.state;
    assert.equal(follow(tiles, way).values.at(-1), target);
    assert.ok(way.length >= 2 && way.length <= 4);
    (steps[seed % 6] ??= []).push(way.length);
  }
  const mean = steps.map((all) => all.reduce((a, b) => a + b) / all.length);
  assert.ok(mean[0] < mean[3] && mean[3] < mean[5], mean.join());
});

test('nobody has to wait for someone who does not choose', () => {
  const { wait, see } = table(2);
  wait(PICK_MS - 100);
  assert.equal(see().phase, 'pick');
  wait(200);
  assert.equal(see().phase, 'deal');
  const other = table(3);
  other.wait(100, ['b', 'c']);
  other.wait(2000, ['b', 'c']);
  assert.equal(other.see().phase, 'deal');
});

test('the closest anybody came counts, even if they went on from there', () => {
  const t = counting(2, { tiles: SIX, target: 325 });
  assert.equal(t.see().phase, 'count');
  t.work('a', [[0, 2, '×']]);
  assert.deepEqual(t.game.privateState('a').best, { value: 300, away: 25 });
  t.work('a', [[0, 2, '×'], [6, 1, '+']], 2);
  assert.deepEqual(t.game.events.splice(0), [{ type: 'found', by: 'a' }]);
  t.work('a', [], 3);
  assert.deepEqual(t.game.privateState('a').best, { value: 325, away: 0 });
  assert.deepEqual(t.see().found, [true, false]);
  t.work('b', [[0, 2, '×'], [6, 3, '+'], [7, 4, '+']]);
  t.wait(COUNT_MS + GRACE_MS + 10);
  const { phase, scores, show } = t.see();
  assert.equal(phase, 'show');
  assert.deepEqual(scores, [10, 0]);
  assert.deepEqual(show.answers.map(({ value, away, gained }) => [value, away, gained]), [[325, 0, 10], [314, 11, 0]]);
  assert.deepEqual(show.answers[0].sums.map((s) => s.makes), [300, 325]);
  assert.equal(show.example, null);
});

test('only the closest score, and those who are equally close all do', () => {
  const t = counting(4, { tiles: SIX, target: 325 });
  t.work('a', [[0, 2, '×'], [6, 1, '+'], [7, 5, '+']]);
  t.work('b', [[0, 2, '×'], [6, 1, '+'], [7, 5, '−']]);
  t.work('c', [[0, 2, '×'], [6, 1, '+'], [7, 4, '−']]);
  t.game.state.seats[0].best = { value: 327, away: 2, way: [[0, 2, '×'], [6, 1, '+'], [7, 5, '+']], place: 8 };
  t.game.state.seats[1].best = { value: 323, away: 2, way: [[0, 2, '×'], [6, 1, '+'], [7, 5, '−']], place: 8 };
  t.game.state.seats[2].best = { value: 317, away: 8, way: [[0, 2, '×'], [6, 1, '+'], [7, 4, '−']], place: 8 };
  t.wait(COUNT_MS + GRACE_MS + 10);
  const { scores, show } = t.see();
  assert.deepEqual(scores, [7, 7, 0, 0]);
  assert.equal(show.answers[3].value, null);
  assert.equal(show.example.at(-1).makes, 325, 'and everybody sees how it could be done');
});

test('a way that cannot be, comes late or is out of date changes nothing', () => {
  const t = counting(2, { tiles: SIX, target: 325 });
  t.work('a', [[0, 2, '×']], 4);
  for (const [way, n] of [[[[0, 1, '÷'], [6, 0, '+']], 5], ['x', 6], [[[0, 1, '+']], 3], [Array(9).fill([0, 1, '+']), 8]]) t.work('a', way, n);
  t.game.act('a', { do: 'work', way: [[0, 1, '+']], n: 9, round: 3 });
  t.game.act('z', { do: 'work', way: [[0, 1, '+']], n: 9, round: 0 });
  assert.deepEqual(t.game.privateState('a'), { round: 0, way: [[0, 2, '×']], n: 4, done: false, best: { value: 300, away: 25 } });
  t.wait(COUNT_MS + GRACE_MS + 10);
  t.work('a', [[0, 2, '×'], [6, 1, '+']], 10);
  assert.equal(t.game.privateState('a').best.value, 300);
});

test('the last tap may be on its way for a moment after the clock has run out', () => {
  const t = counting(2, { tiles: SIX, target: 325 });
  t.wait(COUNT_MS + GRACE_MS - 100);
  t.work('b', [[0, 2, '×'], [6, 1, '+']]);
  assert.deepEqual(t.see().found, [false, true]);
});

test('the clock stops early once everybody has it or has had enough', () => {
  const t = counting(3, { tiles: SIX, target: 325 });
  t.work('a', [[0, 2, '×'], [6, 1, '+']]);
  t.game.act('b', { do: 'done', done: true, round: 0 });
  t.wait(3000);
  assert.equal(t.see().phase, 'count');
  t.game.act('b', { do: 'done', done: false, round: 0 });
  t.game.act('c', { do: 'done', done: true, round: 0 });
  t.wait(3000);
  assert.equal(t.see().phase, 'count');
  t.wait(2000, ['a', 'c']);
  assert.equal(t.see().phase, 'show', 'and it does not wait for a phone that is gone');
});

test('the clock stands still while only one is there', () => {
  const t = counting(2, { tiles: SIX, target: 325 });
  t.wait(5000);
  t.wait(100, ['a']);
  t.wait(60_000, ['a']);
  assert.equal(t.see().phase, 'count');
  assert.equal(t.see().ends, null);
  t.wait(10);
  assert.ok(Math.abs(t.see().ends - t.now() - (COUNT_MS - 5000)) < 20);
});

// Plays every round, with one seat that always has it.
function playOut(t, best = 0) {
  const { game, players, see, wait } = t;
  while (!game.over) {
    const { round, chooser, phase } = see();
    if (phase === 'pick') game.act(players[chooser], { do: 'large', n: 1, round });
    else if (phase === 'deal') wait(DEAL_MS);
    else if (phase === 'count') {
      game.act(players[best], { do: 'work', way: game.state.way, n: 1, round });
      wait(COUNT_MS + GRACE_MS + 10);
    } else {
      game.act(players[1], { do: 'next', round });
      wait(LAST_MS + 10);
    }
  }
}

test('a whole match: everybody chooses, the best one wins, and the book remembers', () => {
  const t = table(3, { first: 2, keepsake: { wins: { henry: 2, dino: 1 } } });
  playOut(t, 1);
  assert.equal(t.see().round, 5);
  assert.deepEqual(t.see().scores, [0, 60, 0]);
  assert.deepEqual(t.game.result, { winners: ['b'], title: 'Mr. Green Dinosaur wins', note: '60 points' });
  assert.deepEqual(t.game.keepsake, { wins: { henry: 2, dino: 2 } });
});

test('nobody may skip the last round’s answers, and going on works once', () => {
  const t = counting(2);
  t.wait(COUNT_MS + GRACE_MS + 10);
  t.game.act('b', { do: 'next', round: 0 });
  t.game.act('a', { do: 'next', round: 0 });
  assert.deepEqual([t.see().round, t.see().phase, t.see().chooser], [1, 'pick', 1]);
  t.game.state.round = 5;
  t.game.act('b', { do: 'large', n: 0, round: 5 });
  t.wait(DEAL_MS);
  t.wait(COUNT_MS + GRACE_MS + 10);
  t.game.act('a', { do: 'next', round: 5 });
  assert.equal(t.see().phase, 'show');
  t.wait(LAST_MS + 10);
  assert.deepEqual([t.game.over, t.game.result], [true, { winners: [], title: 'Lost count', note: 'Nobody scored' }]);
  assert.deepEqual(t.game.keepsake, { wins: {} });
});

test('the clock runs from the very moment the number is known', () => {
  const { game, players, see, wait, now } = table(2);
  game.act(players[0], { do: 'large', n: 1, round: 0 });
  wait(DEAL_MS);
  assert.deepEqual([see().phase, see().ends], ['count', now() + COUNT_MS]);
});

test('nobody learns the target early, or what the others are doing', () => {
  const t = counting(2, { tiles: SIX, target: 325 });
  t.work('a', [[0, 2, '×']]);
  const seen = JSON.stringify([t.see(), t.game.privateState('b')]);
  assert.ok(!seen.includes('300') && !seen.includes('way":[['), seen);
  assert.equal(t.see().show, null);
});

test('a match can be saved at any moment', () => {
  const t = counting(2, { tiles: SIX, target: 325 });
  t.work('a', [[0, 2, '×']]);
  t.wait(1000);
  const back = Game.load(JSON.parse(JSON.stringify(t.game.save())), { rng: mulberry32(2) });
  assert.deepEqual(back.privateState('a'), t.game.privateState('a'));
  assert.equal(back.publicState().ends, null);
  back.tick(9e6, t.players);
  assert.ok(back.publicState().ends > 9e6 + COUNT_MS - 1100);
});
