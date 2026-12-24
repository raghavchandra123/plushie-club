import assert from 'node:assert/strict';
import test from 'node:test';
import { Game } from '../docs/games/rowdy/logic.js';
import { DIFFICULTIES, ITEMS } from '../docs/games/rowdy/rules.js';
import { PEERS, UNITS, boxOf, countSolutions, makePuzzle, singles, solveBySingles } from '../docs/games/rowdy/sudoku.js';
import { mulberry32 } from '../docs/shared/rng.js';

const IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const TOYS = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];

function table(count = 3, { keepsake = null, seed = 7 } = {}) {
  const players = IDS.slice(0, count);
  const game = new Game({ players, plushies: TOYS.slice(0, count), round: 0, first: 0, rng: mulberry32(seed), keepsake });
  const clock = { t: 1_000_000 };
  const advance = (ms, here = players) => { clock.t += ms; game.tick(clock.t, here); };
  const blanks = () => game.state.givens.flatMap((d, i) => (d ? [] : [i]));
  const place = (id, cell, digit) => game.act(id, { do: 'place', cell, digit });
  const fill = (id, cell) => place(id, cell, game.state.solution[cell]);
  const wrong = (id, cell) => place(id, cell, (game.state.solution[cell] % 9) + 1);
  const finish = (id) => blanks().forEach((cell) => fill(id, cell));
  const p = (id) => game.state.seats[players.indexOf(id)];
  const give = (id, type) => game.giveItem(p(id), type);
  const use = (id, item, target = null, cell = null) => game.act(id, { do: 'use', uid: item.uid, target: target && players.indexOf(target), cell });
  const events = (type) => game.events.splice(0).filter((e) => !type || e.type === type);
  game.tick(clock.t, players);
  return { game, players, clock, advance, blanks, place, fill, wrong, finish, p, give, use, events };
}

function race(count, options = {}) {
  const all = table(count, options);
  all.game.act('a', { do: 'choose', level: options.level ?? 'quick' });
  all.advance(4100);
  all.events();
  return all;
}

const reopen = (game) => Game.load(JSON.parse(JSON.stringify(game.save())), { rng: mulberry32(9) });

// ---- the puzzles ----

test('every cell has 20 peers and belongs to the right box', () => {
  assert.ok(PEERS.every((peers) => peers.length === 20));
  assert.deepEqual([0, 40, 80].map(boxOf), [0, 4, 8]);
});

for (const [id, level] of Object.entries(DIFFICULTIES)) {
  test(`${id} puzzles are valid, unique, solvable without guessing and spread evenly`, () => {
    for (let seed = 1; seed <= 8; seed++) {
      const { givens, solution } = makePuzzle(level.blanks, mulberry32(seed));
      assert.ok(UNITS.every((unit) => new Set(unit.map((c) => solution[c])).size === 9), `seed ${seed}: solution breaks the rules`);
      assert.ok(givens.every((d, i) => d === 0 || d === solution[i]), `seed ${seed}: givens differ`);
      assert.equal(givens.filter((d) => d === 0).length, level.blanks, `seed ${seed}: wrong number of blanks`);
      assert.equal(countSolutions(givens, 2), 1, `seed ${seed}: not unique`);
      assert.deepEqual(solveBySingles(givens), solution, `seed ${seed}: needs guessing`);
      const perBox = Array(9).fill(0);
      givens.forEach((d, i) => { if (!d) perBox[boxOf(i)]++; });
      assert.ok(Math.min(...perBox) >= 2, `seed ${seed}: a box is nearly free`);
    }
  });
}

test('singles only reports cells that really can be solved now', () => {
  const { givens, solution } = makePuzzle(44, mulberry32(3));
  const found = singles(givens);
  assert.ok(found.length > 0);
  assert.ok(found.every(({ cell, digit }) => givens[cell] === 0 && solution[cell] === digit));
});

test('different seeds give different puzzles', () => {
  assert.notDeepEqual(makePuzzle(32, mulberry32(1)).solution, makePuzzle(32, mulberry32(2)).solution);
});

// ---- choosing and starting ----

test('whoever taps a level first chooses it, and only once', () => {
  const { game, events } = table();
  assert.equal(game.publicState().phase, 'choose');
  assert.equal(game.publicState().first, 0);
  game.act('b', { do: 'choose', level: 'toString' });
  assert.equal(game.publicState().phase, 'choose');
  game.act('b', { do: 'choose', level: 'classic' });
  game.act('a', { do: 'choose', level: 'mean' });
  const { phase, level, blanks, startsAt } = game.publicState();
  assert.deepEqual([phase, level, blanks], ['countdown', 'classic', 44]);
  assert.equal(startsAt, 1_004_000);
  assert.deepEqual(events().map((e) => e.type), ['countdown']);
});

test('the puzzle stays hidden until the countdown ends', () => {
  const { game, advance, events } = table();
  game.act('a', { do: 'choose', level: 'quick' });
  assert.equal(game.publicState().givens, null);
  advance(4100);
  assert.equal(game.publicState().phase, 'race');
  assert.equal(game.publicState().givens.length, 81);
  assert.equal(events('go').length, 1);
});

test('the solution is never sent', () => {
  const { game, players, wrong, blanks, finish, advance } = race();
  const isHidden = () => {
    const sent = JSON.stringify([game.publicState(), ...players.map((id) => game.privateState(id))]);
    return !sent.includes('solution') && !sent.includes(game.state.solution.join(','));
  };
  assert.ok(isHidden());
  wrong('b', blanks()[0]);
  assert.ok(isHidden());
  finish('a');
  advance(100);
  const others = JSON.stringify([game.publicState(), game.privateState('b'), game.privateState('c')]);
  assert.equal(others.includes(game.state.solution.join(',')), false);
});

// ---- filling squares ----

test('a right answer fills the square, a wrong one locks the pad for longer each time', () => {
  const { game, blanks, fill, wrong, advance, p, clock, events } = race();
  const [c1, c2] = blanks();
  fill('a', c1);
  assert.deepEqual(events(), [{ type: 'fill', by: 'a', cell: c1 }]);
  assert.equal(p('a').left, blanks().length - 1);
  wrong('a', c2);
  assert.deepEqual(events(), [{ type: 'wrong', by: 'a', cell: c2, digit: (game.state.solution[c2] % 9) + 1 }]);
  const first = p('a').lockedUntil - clock.t;
  assert.equal(first, 3000);
  assert.equal(game.publicState().seats[0].locked, true);
  fill('a', c2);
  assert.equal(p('a').filled[c2], 0);
  advance(first + 1);
  assert.equal(game.publicState().seats[0].locked, false);
  wrong('a', c2);
  assert.equal(p('a').lockedUntil - clock.t, 4000);
  advance(20_000);
  fill('a', c2);
  assert.equal(p('a').filled[c2], game.state.solution[c2]);
});

test('first to finish a box takes the flag, and everyone who finishes it earns an item', () => {
  const { game, blanks, fill, p } = race();
  const box = blanks().filter((c) => boxOf(c) === 0);
  box.forEach((c) => fill('a', c));
  box.forEach((c) => fill('b', c));
  assert.equal(game.publicState().flags[0], 0);
  assert.deepEqual([p('a').flags, p('b').flags], [1, 0]);
  assert.deepEqual([p('a').items.length, p('b').items.length], [1, 1]);
});

test('squares belong to whoever got there first', () => {
  const { game, blanks, fill } = race();
  const [c, d] = blanks();
  fill('b', c);
  fill('a', c);
  fill('a', d);
  const { owners } = game.publicState();
  assert.deepEqual([owners[c], owners[d]], [1, 0]);
  assert.equal(owners.filter((o) => o === null).length, 79);
});

// ---- items ----

test('attacks land on the target, wear off, and cannot be piled up forever', () => {
  const { p, give, use, advance, events } = race();
  use('a', give('a', 'flip'), 'b');
  assert.deepEqual(p('b').effects.map((e) => [e.type, e.from]), [['flip', 0]]);
  assert.equal(p('a').items.length, 0);
  assert.deepEqual(events('attack'), [{ type: 'attack', from: 'a', target: 'b', to: 'b', item: 'flip', bounced: false, landed: true }]);
  use('a', give('a', 'flip'), 'b');
  assert.deepEqual(events('busy'), [{ type: 'busy', by: 'a' }]);
  use('a', give('a', 'fruit'), 'b');
  use('a', give('a', 'jumble'), 'b');
  assert.deepEqual(p('b').effects.map((e) => e.type), ['flip', 'fruit']);
  assert.deepEqual(p('a').items.map((i) => i.type), ['flip', 'jumble'], 'what did not land is kept');
  advance(ITEMS.fruit.ms + 1);
  assert.equal(p('b').effects.length, 0);
});

test('nobody can attack themselves or someone who has finished', () => {
  const { p, give, use, finish } = race();
  use('a', give('a', 'ink'), 'a');
  finish('b');
  use('a', give('a', 'ink'), 'b');
  assert.equal(p('a').items.length, 2);
  assert.equal(p('a').effects.length + p('b').effects.length, 0);
});

test('a mirror bounces the attack back, once', () => {
  const { p, give, use, events } = race();
  give('b', 'mirror');
  events();
  use('a', give('a', 'ink'), 'b');
  assert.equal(p('b').effects.length, 0);
  assert.deepEqual(p('a').effects.map((e) => [e.type, e.from]), [['ink', 1]]);
  assert.equal(p('b').items.length, 0);
  const [{ target, to, bounced }] = events('attack');
  assert.deepEqual([target, to, bounced], ['b', 'a', true]);
});

test('ice stops the filling of squares until it is cracked', () => {
  const { game, blanks, fill, give, use, p } = race();
  use('a', give('a', 'ice'), 'b');
  const [c] = blanks();
  fill('b', c);
  assert.equal(p('b').filled[c], 0);
  game.act('b', { do: 'clear', effect: 'ice' });
  fill('b', c);
  assert.notEqual(p('b').filled[c], 0);
});

test('only ink and ice can be cleared by hand', () => {
  const { game, give, use, p } = race();
  use('a', give('a', 'flip'), 'b');
  use('a', give('a', 'ink'), 'b');
  for (const effect of ['flip', 'ink']) game.act('b', { do: 'clear', effect });
  assert.deepEqual(p('b').effects.map((e) => e.type), ['flip']);
});

test('a gift fills the selected square first, then one more', () => {
  const { game, blanks, give, use, p, events } = race();
  const chosen = blanks()[5];
  events();
  use('a', give('a', 'gift'), null, chosen);
  assert.equal(p('a').filled[chosen], game.state.solution[chosen]);
  assert.equal(p('a').left, blanks().length - 2);
  assert.equal(events('gift').length, 1);
});

test('pockets hold three items at most', () => {
  const { give, p } = race();
  for (let i = 0; i < 5; i++) give('a', 'ink');
  assert.equal(p('a').items.length, 3);
  assert.equal(new Set(p('a').items.map((i) => i.uid)).size, 3);
});

test('people at the back get gifts far more often than the leader', () => {
  const { game, blanks, fill, p } = race();
  blanks().slice(0, 10).forEach((cell) => fill('a', cell));
  const gifts = (id) => Array.from({ length: 400 }, () => game.rollFor(p(id))).filter((type) => type === 'gift').length;
  assert.ok(gifts('c') > gifts('a') * 3);
});

test('once everybody else has finished, no attacks are handed out', () => {
  const { game, finish, p } = race(2);
  finish('b');
  for (let i = 0; i < 100; i++) assert.equal(ITEMS[game.rollFor(p('a'))].kind, 'help');
});

test('finishing throws away items that are no use any more', () => {
  const { give, finish, p } = race();
  for (const type of ['mirror', 'ink', 'gift']) give('a', type);
  finish('a');
  assert.ok(p('a').items.every((i) => ITEMS[i.type].kind === 'attack'));
});

test('whoever has finished gets some mischief now and then', () => {
  const { finish, advance, p } = race();
  finish('a');
  p('a').items = [];
  advance(15_100);
  assert.equal(p('a').items.length, 1);
});

test('a gold square appears that everyone can solve, and only the first gets the point', () => {
  const { game, advance, fill, p, events } = race();
  advance(26_000);
  const { gold } = game.publicState();
  assert.ok(gold);
  assert.equal(p('a').filled[gold.cell], 0);
  assert.deepEqual(events('gold'), [{ type: 'gold', cell: gold.cell }]);
  fill('a', gold.cell);
  fill('b', gold.cell);
  assert.deepEqual([p('a').golds, p('b').golds], [1, 0]);
  assert.ok(p('a').items.length >= 1);
  assert.equal(game.publicState().gold, null);
  assert.equal(events('gold-won').length, 1);
});

test('a gold square nobody takes goes away', () => {
  const { game, advance, events } = race();
  advance(26_000);
  advance(30_100);
  assert.equal(game.publicState().gold, null);
  assert.equal(events('gold-gone').length, 1);
});

test('whoever is away does not hold back the gold square', () => {
  const { game, advance, blanks, fill } = race();
  const cells = blanks();
  cells.slice(0, -2).forEach((cell) => fill('c', cell));
  advance(26_000, ['a', 'b']);
  assert.ok(game.publicState().gold, 'only the two who are here have to have it open');
});

// ---- the end ----

test('the first to finish starts the last call, and when the time runs out it is over', () => {
  const { game, finish, advance, p, clock, events } = race();
  finish('a');
  assert.equal(p('a').place, 1);
  assert.equal(game.publicState().phase, 'lastcall');
  assert.equal(game.publicState().deadline, clock.t + 60_000);
  finish('b');
  assert.equal(p('b').place, 2);
  assert.deepEqual(events().filter((e) => ['finish', 'lastcall'].includes(e.type)), [
    { type: 'finish', by: 'a', place: 1 }, { type: 'lastcall', by: 'a' }, { type: 'finish', by: 'b', place: 2 },
  ]);
  advance(60_100);
  assert.equal(game.over, true);
  const { rows, phase } = game.publicState();
  assert.equal(phase, 'over');
  assert.deepEqual(rows.map((r) => r.seat), [0, 1, 2]);
  assert.equal(rows[2].finishedMs, null);
  assert.equal(rows[2].points.finish, 0);
  assert.equal(events('stop').length, 1);
});

test('it ends early once everybody who is here has finished', () => {
  const { game, finish, advance } = race();
  finish('a');
  advance(100, ['a', 'b']);
  finish('b');
  advance(3500, ['a', 'b']);
  assert.equal(game.over, true);
});

test('somebody who comes back in time can go on', () => {
  const { game, finish, advance } = race();
  advance(100, ['a', 'b']);
  finish('a');
  finish('b');
  advance(2000, ['a', 'b']);
  advance(2000);
  assert.equal(game.over, false);
});

test('finishing first beats finishing second even if the rival took every flag', () => {
  const { game, finish, advance, p } = race(2);
  p('b').flags = 8;
  game.state.flags = [null, ...Array(8).fill(1)];
  finish('a');
  finish('b');
  advance(3100);
  assert.deepEqual(game.result, { winners: ['a'], title: 'Mr. Henry wins', note: '21 points' });
  assert.deepEqual(game.publicState().rows.map((r) => r.points), [
    { finish: 20, flags: 1, golds: 0, total: 21 }, { finish: 12, flags: 8, golds: 0, total: 20 },
  ]);
});

test('equal points share the win', () => {
  const { game, finish, advance, p } = race(2);
  finish('a');
  finish('b');
  p('a').flags = 0;
  p('b').flags = 8;
  advance(3100);
  assert.deepEqual(game.result, { winners: ['a', 'b'], title: 'Mr. Henry and Peter win', note: '20 points each' });
});

test('awards are only handed out for something worth mentioning', () => {
  const { game, give, use, wrong, blanks, finish, advance } = race();
  use('a', give('a', 'ink'), 'b');
  wrong('c', blanks()[0]);
  wrong('a', blanks()[0]);
  advance(3100);
  finish('a');
  advance(60_100);
  assert.deepEqual(game.publicState().awards, []);
});

test('awards say who was hit and who was careful', () => {
  const { game, give, use, finish, advance } = race();
  use('a', give('a', 'flip'), 'b');
  use('a', give('a', 'fruit'), 'b');
  finish('c');
  advance(60_100);
  assert.deepEqual(game.publicState().awards.map((a) => [a.seat, a.title]), [[0, 'Menace'], [1, 'Punchbag'], [2, 'Spotless']]);
});

test('the club remembers the fastest finish on each level', () => {
  const past = { best: { quick: { ms: 1000, plushie: 'dino' }, mean: { ms: 5000, plushie: 'dino' } } };
  const { game, finish, advance } = race(2, { level: 'classic', keepsake: past });
  assert.equal(game.keepsake, null);
  advance(9900);
  finish('b');
  advance(90_100);
  assert.deepEqual(game.keepsake, { best: { ...past.best, classic: { ms: 9900, plushie: 'peter' } } });
  const other = race(2, { keepsake: past });
  other.advance(5000);
  other.finish('a');
  other.advance(60_100);
  assert.deepEqual(other.game.keepsake, past, 'slower than before');
});

// ---- coming, going and reloading ----

test('while fewer than two are here everything stands still', () => {
  const { game, advance, give, use, wrong, fill, blanks, finish, p } = race(3);
  advance(26_000);
  use('a', give('a', 'flip'), 'b');
  wrong('c', blanks()[0]);
  finish('a');
  const { state } = game;
  const times = () => [state.raceAt, state.deadline, state.gold?.until ?? state.nextGoldAt, p('b').effects[0].until, p('b').effects[0].since, p('c').lockedUntil, p('a').mischiefAt, p('a').finishedAt];
  const before = times();
  advance(5000, ['b']);
  const { isPaused, startsAt, raceAt, deadline, gold } = game.publicState();
  assert.deepEqual([isPaused, startsAt, raceAt, deadline, gold?.until ?? null], [true, null, null, null, null]);
  fill('b', blanks()[0]);
  assert.equal(p('b').left, blanks().length, 'and nobody plays alone');
  advance(35_000, []);
  advance(100);
  assert.deepEqual(times(), before.map((t) => t + 40_100));
  assert.equal(game.publicState().isPaused, false);
  assert.equal(p('b').effects.length, 1);
});

test('the level cannot be chosen while waiting for company', () => {
  const { game, advance } = table(2);
  advance(100, ['a']);
  game.act('a', { do: 'choose', level: 'quick' });
  assert.equal(game.publicState().phase, 'choose');
  advance(100);
  game.act('a', { do: 'choose', level: 'quick' });
  assert.equal(game.publicState().phase, 'countdown');
});

test('a race goes on where it was after a reload', () => {
  const { game, clock, players, blanks, fill, give, use, p } = race();
  blanks().slice(0, 5).forEach((cell) => fill('a', cell));
  use('a', give('a', 'ink'), 'b');
  const ink = p('b').effects[0].until - clock.t;
  const elapsed = clock.t - game.state.raceAt;
  const fresh = reopen(game);
  fresh.tick(clock.t + 45_000, players);
  assert.deepEqual(fresh.publicState().givens, game.publicState().givens);
  assert.deepEqual(fresh.publicState().owners, game.publicState().owners);
  assert.deepEqual(fresh.privateState('a').filled, game.privateState('a').filled);
  assert.equal(fresh.privateState('b').effects[0].until - clock.t - 45_000, ink);
  assert.equal(clock.t + 45_000 - fresh.publicState().raceAt, elapsed);
  assert.equal(fresh.state.nextGoldAt - 45_000, game.state.nextGoldAt);
  fresh.act('a', { do: 'place', cell: blanks()[6], digit: fresh.state.solution[blanks()[6]] });
  assert.notEqual(fresh.privateState('a').filled[blanks()[6]], 0);
});

test('choosing and the end survive a reload too', () => {
  const early = table(2);
  assert.equal(reopen(early.game).publicState().phase, 'choose');
  const { game, finish, advance } = race(2);
  finish('a');
  advance(60_100);
  const fresh = reopen(game);
  assert.equal(fresh.over, true);
  assert.deepEqual(fresh.result, game.result);
  assert.deepEqual(fresh.publicState(), game.publicState());
  fresh.act('b', { do: 'react', emoji: '👏' });
  assert.equal(fresh.events.length, 1);
});

test('nothing changes while nothing happens, so nothing is sent', () => {
  const { game, players, advance, wrong, blanks } = race();
  const print = () => JSON.stringify([game.publicState(), ...players.map((id) => game.privateState(id))]);
  wrong('a', blanks()[0]);
  const before = print();
  for (let i = 0; i < 25; i++) advance(100);
  assert.equal(print(), before);
});

test('nonsense is ignored', () => {
  const { game, players, blanks, give, advance } = race();
  const [cell] = blanks();
  const { uid } = give('a', 'ink');
  const { uid: gift } = give('a', 'gift');
  game.events.length = 0;
  const print = () => JSON.stringify([game.publicState(), ...players.map((id) => game.privateState(id))]);
  const before = print();
  const odd = [undefined, null, -1, 1.5, 99, '0', 'constructor', NaN, Infinity, {}, [], [0], true];
  for (const x of odd) {
    game.act('a', x);
    game.act('a', { do: x });
    game.act('a', { do: 'choose', level: x });
    game.act('a', { do: 'place', cell: x, digit: 1 });
    game.act('a', { do: 'place', cell, digit: x });
    game.act('a', { do: 'use', uid: x, target: 1 });
    game.act('a', { do: 'use', uid, target: x });
    game.act('a', { do: 'clear', effect: x });
    game.act('a', { do: 'react', emoji: x });
    game.act(x, { do: 'place', cell, digit: 1 });
  }
  game.act('a', { do: 'use', uid, target: 0 });
  game.act('a', { do: 'place', cell: game.state.givens.findIndex(Boolean), digit: 1 });
  assert.equal(print(), before);
  assert.deepEqual(game.events, []);
  game.act('a', { do: 'use', uid: gift, target: 'x', cell: 'y' });
  assert.equal(game.state.seats[0].left, blanks().length - 2, 'a gift needs no square');
  advance(100);
});

test('reactions are passed on', () => {
  const { game, events } = race();
  game.act('b', { do: 'react', emoji: '🔥' });
  assert.deepEqual(events(), [{ type: 'react', by: 'b', emoji: '🔥' }]);
});

test('up to eight can race', () => {
  const { game, players, finish, advance } = race(8);
  players.forEach(finish);
  advance(3100);
  assert.equal(game.over, true);
  assert.deepEqual(game.publicState().rows.map((r) => r.points.finish), [20, 12, 8, 6, 5, 4, 3, 2]);
});
