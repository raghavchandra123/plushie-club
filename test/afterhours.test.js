import test from 'node:test';
import assert from 'node:assert/strict';
import { aim } from '../docs/games/afterhours/ghosts.js';
import { Game } from '../docs/games/afterhours/logic.js';
import { DEN, DOOR, SNACK, STARTS, WIDE, isOpen } from '../docs/games/afterhours/maze.js';
import { CANDLES, NIGHTS, ROOMS, rulesFor } from '../docs/games/afterhours/nights.js';
import { mulberry32 } from '../docs/shared/rng.js';

const A = 'ann';
const B = 'bob';
const make = (more = {}) => new Game({ players: [A, B], round: 0, first: 0, rng: mulberry32(5), keepsake: null, ...more });

let clock = 1000;
const run = (game, seconds) => {
  game.tick(clock, game.players);
  for (let i = 0; i < Math.round(seconds * 60); i++) game.tick(clock += 1000 / 60, game.players);
};
const NAMES = ['ann', 'bob', 'cat', 'dan', 'eve', 'fay', 'gus', 'hal'];
// Past the start, with every ghost shut away, so that a test can put things where it wants them.
const quiet = (more) => {
  const game = make(more);
  game.state.phase = 'play';
  for (const ghost of game.state.ghosts) Object.assign(ghost, { state: 'den', wait: 1e9, x: DEN.x, y: DEN.y });
  return game;
};
let said = 0;
// late: how many milliseconds ago the finger moved.
const go = (game, id, dir, late = 0) => game.act(id, { do: 'go', dir, n: said = Math.max(said + 1, Math.round(clock) - late) });
const place = (thing, x, y, more = {}) => Object.assign(thing, { x, y, ...more });
const roam = (ghost, x, y, dir = 'left') => place(ghost, x, y, { state: 'roam', dir, wait: 0 });
const types = (game) => game.events.splice(0).map((e) => e.type);

test('a night starts with everyone in place, and holds still for a moment', () => {
  const game = make();
  const { phase, room, candles, toys } = game.state;
  assert.deepEqual([phase, room, candles], ['ready', 0, CANDLES]);
  assert.deepEqual(toys.map(({ x, y }) => ({ x, y })), STARTS.slice(0, 2));
  go(game, A, 'left');
  run(game, 0.5);
  assert.equal(game.state.toys[0].x, STARTS[0].x);
  run(game, 4);
  assert.equal(game.state.phase, 'play');
  assert.ok(game.state.toys[0].x < STARTS[0].x);
});

test('a plushie runs until it meets a wall, and stops in the middle of the corridor', () => {
  const game = quiet();
  go(game, A, 'left');
  run(game, 4);
  assert.deepEqual([game.state.toys[0].x, game.state.toys[0].y], [1, 16]);
});

test('a turn that is asked for early happens at the next opening', () => {
  const game = quiet();
  const [toy] = game.state.toys;
  go(game, A, 'left');
  run(game, 1.4);
  assert.ok(toy.x > 1.4 && toy.x < 4);
  go(game, A, 'up');
  run(game, 1.2);
  assert.equal(toy.x, 1);
  assert.ok(toy.y < 15);
});

test('a turn that comes a little late still happens', () => {
  const game = quiet();
  const [toy] = game.state.toys;
  const side = [4, 7, 10, 13].find((y) => isOpen(game.state.maze, 2, y));
  place(toy, 1, side + 0.4, { dir: 'down', want: 'down' });
  go(game, A, 'right');
  run(game, 0.3);
  assert.ok(toy.x > 2);
  assert.equal(toy.y, side);
});

// Runs down the left side for a quarter of a second, and passes an opening on its right after a twentieth.
const passing = () => {
  const game = quiet();
  const [toy] = game.state.toys;
  const side = [4, 7, 10, 13].find((y) => isOpen(game.state.maze, 2, y));
  place(toy, 1, side - 0.28, { dir: 'down', want: 'down' });
  run(game, 0.25);
  assert.ok(toy.y > side + 0.9);
  return { game, toy, side };
};

test('a swipe that was made in time but arrives late turns at the corner that was meant', () => {
  const { game, toy, side } = passing();
  go(game, A, 'right', 200);
  assert.equal(toy.y, side);
  assert.ok(Math.abs(toy.x - 2.12) < 0.2, `as far as it would have come by now: ${toy.x}`);
  assert.equal(toy.dir, 'right');
});

test('a swipe that was made after the corner does not go back to it', () => {
  const { game, toy, side } = passing();
  const { y } = toy;
  go(game, A, 'right', 20);
  assert.equal(toy.y, y);
  assert.equal(toy.x, 1);
  assert.ok(toy.y > side);
});

test('however late a swipe is, it goes back a third of a second at most', () => {
  const { game, toy, side } = passing();
  run(game, 0.4);
  go(game, A, 'right', 5000);
  assert.ok(toy.y > side + 1);
});

test('turning round works anywhere', () => {
  const game = quiet();
  const [toy] = game.state.toys;
  go(game, A, 'left');
  run(game, 0.65);
  const there = toy.x;
  go(game, A, 'right');
  run(game, 0.2);
  assert.ok(toy.x > there);
});

test('directions that are old, odd or from a stranger are ignored', () => {
  const game = quiet();
  const [toy] = game.state.toys;
  game.act(A, { do: 'go', dir: 'left', n: 1e6 });
  for (const msg of [{ dir: 'right', n: 5 }, { dir: 'right', n: 1e6 }, { dir: 'right' }, { dir: 'sideways', n: 2e6 }, { dir: 'constructor', n: 2e6 }, { dir: null, n: 'x' }]) game.act(A, { do: 'go', ...msg });
  game.act('stranger', { do: 'go', dir: 'right', n: 3e6 });
  game.act(A, { do: 'dance' });
  assert.equal(toy.want, 'left');
  game.act(A, { do: 'go', dir: 'right', n: 1e6 + 1 });
  assert.equal(toy.want, 'right');
});

test('the curtains lead to the other side', () => {
  const game = quiet();
  const [toy] = game.state.toys;
  const y = game.state.maze.curtains[0];
  place(toy, 1, y);
  go(game, A, 'left');
  run(game, 0.6);
  assert.ok(toy.x > WIDE - 4 && toy.x < WIDE - 1, `at ${toy.x}`);
});

test('crumbs are worth ten each, to whoever ate them', () => {
  const game = quiet();
  const before = game.state.left;
  go(game, B, 'right');
  run(game, 3);
  const [ann, bob] = game.state.toys;
  assert.equal(ann.points, 0);
  assert.equal(bob.points, 90);
  assert.equal(before - game.state.left, 9);
  run(game, 1);
  assert.equal(bob.points, 90);
});

test('a drink scares the ghosts, and each one caught is worth twice the last', () => {
  const game = quiet({ keepsake: { best: {}, level: 1 } });
  const { ghosts, toys } = game.state;
  place(toys[0], 1, 14);
  roam(ghosts[0], 20, 1);
  roam(ghosts[1], 22, 1);
  go(game, A, 'up');
  run(game, 0.25);
  assert.ok(game.state.brave > 5);
  assert.ok(ghosts[0].scared && ghosts[1].scared);
  assert.equal(ghosts[0].dir, 'right', 'it turns round');
  assert.equal(game.publicState().brave.all, rulesFor(1, 0, 2).brave);
  for (const ghost of ghosts) {
    roam(ghost, 1, toys[0].y, 'down');
    run(game, 0.5);
  }
  assert.deepEqual(game.events.filter((e) => e.type === 'boo').map((e) => e.points), [200, 400]);
  assert.ok(toys[0].points >= 650);
  assert.ok(!ghosts[0].scared);
});

test('a ghost that turns round on a corner does not walk into the furniture', () => {
  const game = quiet();
  const [ghost] = game.state.ghosts;
  roam(ghost, 1, 16, 'up');
  game.turnRound();
  run(game, 0.5);
  assert.ok(ghost.y < 16);
});

test('courage wears off', () => {
  const game = quiet();
  const { ghosts, toys } = game.state;
  place(toys[0], 1, 14);
  roam(ghosts[0], 20, 1);
  go(game, A, 'up');
  run(game, 0.3);
  assert.ok(ghosts[0].scared);
  place(ghosts[0], 25, 16);
  place(toys[0], 1, 1, { want: null, dir: null });
  game.state.brave = 0.2;
  run(game, 0.3);
  assert.equal(ghosts[0].scared, false);
  assert.equal(game.publicState().brave, null);
});

test('the phones know when courage ends, and hear of it only when that changes', () => {
  const game = quiet();
  const { ghosts, toys } = game.state;
  roam(ghosts[0], 20, 1);
  game.drink(0);
  run(game, 0.1);
  const { brave } = game.publicState();
  assert.ok(Math.abs(brave.ends - clock - game.state.brave * 1000) < 30);
  run(game, 1.5);
  assert.deepEqual(game.publicState().brave, brave);
  roam(ghosts[0], toys[0].x, toys[0].y);
  run(game, 0.1);
  assert.ok(game.publicState().brave.ends > brave.ends + 200, 'the short halt when a ghost is eaten counts');
  game.act(A, { do: 'pause' });
  run(game, 0.1);
  const { ends, left } = game.publicState().brave;
  assert.equal(ends, undefined);
  assert.equal(left, Math.round(game.state.brave * 1000));
});

test('and who cannot be caught, and for how long', () => {
  const game = quiet();
  const { toys } = game.state;
  assert.deepEqual(game.publicState().safe, [null, null]);
  Object.assign(toys[0], { down: true });
  place(toys[1], toys[0].x, toys[0].y);
  run(game, 0.1);
  const [ann, bob] = game.publicState().safe;
  assert.ok(ann.ends > clock + 2000 && ann.all > 2);
  assert.equal(bob, null);
  run(game, 3);
  assert.deepEqual(game.publicState().safe, [null, null]);
});

test('a ghost that was caught flies home and comes back out unafraid', () => {
  const game = quiet();
  const { ghosts } = game.state;
  roam(ghosts[0], 1, 1, 'down');
  Object.assign(ghosts[0], { state: 'eyes' });
  run(game, 1);
  assert.equal(ghosts[0].state, 'eyes');
  let home = false;
  for (let i = 0; i < 200 && !home; i++) { run(game, 0.05); home = ghosts[0].state === 'in'; }
  assert.ok(home);
  run(game, 3);
  assert.equal(ghosts[0].state, 'roam');
  assert.equal(ghosts[0].scared, false);
});

test('a plushie that is caught stays down until the other one comes for it', () => {
  const game = quiet();
  const { ghosts, toys } = game.state;
  roam(ghosts[0], STARTS[0].x + 0.3, 16, 'left');
  run(game, 0.05);
  assert.equal(toys[0].down, true);
  assert.deepEqual(types(game), ['caught']);
  assert.deepEqual(game.publicState().down, [true, false]);
  assert.equal(game.state.candles, CANDLES);
  place(ghosts[0], DEN.x, DEN.y, { state: 'den', wait: 1e9 });
  go(game, A, 'left');
  run(game, 0.8);
  assert.equal(toys[0].x, STARTS[0].x, 'it cannot move by itself');
  go(game, B, 'left');
  run(game, 1.4);
  assert.equal(toys[0].down, false);
  assert.ok(types(game).includes('woke'));
  assert.ok(toys[0].safe > 0);
});

test('someone who has just been woken cannot be caught at once', () => {
  const game = quiet();
  const { ghosts, toys } = game.state;
  toys[0].safe = 1;
  roam(ghosts[0], STARTS[0].x + 0.3, 16);
  run(game, 0.05);
  assert.equal(toys[0].down, false);
});

test('after a catch the ghosts back off for a while, which leaves time for a rescue', () => {
  const game = quiet();
  const { ghosts } = game.state;
  game.state.mood = 1;
  roam(ghosts[0], STARTS[0].x + 0.3, 16);
  run(game, 0.05);
  assert.ok(game.state.calm > 2);
  assert.deepEqual(game.targetOf(ghosts[0]), { x: 25, y: 1 });
});

test('when both are caught a candle goes out, and what was eaten stays eaten', () => {
  const game = quiet();
  const { ghosts, toys } = game.state;
  go(game, B, 'right');
  run(game, 1.5);
  const { left } = game.state;
  toys[0].down = true;
  roam(ghosts[0], toys[1].x, toys[1].y);
  run(game, 0.05);
  assert.equal(game.state.phase, 'lost');
  assert.equal(game.state.candles, CANDLES - 1);
  run(game, 3);
  assert.equal(game.state.phase, 'ready');
  assert.equal(game.state.left, left);
  assert.deepEqual(toys.map(({ x, y, down }) => ({ x, y, down })), STARTS.slice(0, 2).map((s) => ({ ...s, down: false })));
});

test('when the last candle goes out the night is lost, and the next is easier', () => {
  const game = quiet({ keepsake: { best: { 2: 500 }, level: 2 } });
  const { ghosts, toys } = game.state;
  game.state.candles = 1;
  toys[1].down = true;
  toys[0].points = 300;
  roam(ghosts[0], toys[0].x, toys[0].y);
  run(game, 4);
  assert.equal(game.over, true);
  assert.deepEqual(game.result, { winners: [], title: 'Lights out', note: '300 points' });
  assert.deepEqual(game.keepsake, { best: { 2: 500 }, level: 1 });
});

const clear = (game) => {
  const [toy] = game.state.toys;
  const { food } = game.state;
  food.fill(0);
  food[16 * WIDE + 8] = 1;
  game.state.left = 1;
  place(toy, 9, 16, { dir: null, want: null });
  go(game, A, 'left');
  run(game, 0.5);
};

test('an empty room leads to the next one', () => {
  const game = quiet();
  const first = game.state.maze.rows.join();
  clear(game);
  assert.equal(game.state.phase, 'cleared');
  run(game, 4);
  assert.equal(game.state.room, 1);
  assert.notEqual(game.state.maze.rows.join(), first);
  assert.ok(game.state.left > 100);
});

test('after the last room the night is won, the candles count, and the next is harder', () => {
  const game = quiet({ keepsake: { best: { 2: 500 }, level: 1 } });
  game.state.room = ROOMS - 1;
  clear(game);
  run(game, 4);
  assert.equal(game.over, true);
  assert.deepEqual(game.result.winners, [A, B]);
  assert.equal(game.result.title, 'Not a crumb left');
  assert.equal(game.result.note, `${(10 + CANDLES * 1000).toLocaleString('en-GB')} points · New best`);
  assert.deepEqual(game.keepsake, { best: { 2: 10 + CANDLES * 1000 }, level: 2 });
});

test('the hardest night stays the hardest', () => {
  const game = quiet({ keepsake: { best: {}, level: NIGHTS.length - 1 } });
  game.state.room = ROOMS - 1;
  clear(game);
  run(game, 4);
  assert.equal(game.keepsake.level, NIGHTS.length - 1);
});

test('a snack turns up under the den and goes away again', () => {
  const game = quiet();
  game.state.left = Math.floor(game.state.served * 0.65) + 1;
  game.state.food[16 * WIDE + 9] = 1;
  go(game, A, 'left');
  run(game, 0.4);
  assert.ok(game.state.snack > 0);
  const { points } = game.state.toys[1];
  place(game.state.toys[1], SNACK.x, SNACK.y);
  run(game, 0.05);
  assert.equal(game.state.snack, 0);
  assert.ok(game.state.toys[1].points >= points + 100);
  game.state.snack = 0.1;
  place(game.state.toys[1], 25, 16);
  run(game, 0.3);
  assert.equal(game.state.snack, 0);
});

test('anyone can pause, and play starts again after a moment', () => {
  const game = quiet();
  go(game, A, 'left');
  run(game, 0.3);
  game.act(B, { do: 'pause' });
  const { x } = game.state.toys[0];
  run(game, 2);
  assert.equal(game.state.toys[0].x, x);
  assert.equal(game.publicState().paused, true);
  game.act(A, { do: 'pause' });
  assert.equal(game.publicState().paused, false);
  assert.equal(game.state.phase, 'ready');
  run(game, 3);
  assert.ok(game.state.toys[0].x < x);
});

test('with one person left the game waits for company', () => {
  const game = quiet();
  go(game, A, 'left');
  run(game, 0.3);
  const { x } = game.state.toys[0];
  for (let i = 0; i < 60; i++) game.tick(clock += 16, [A]);
  assert.equal(game.state.toys[0].x, x);
  assert.equal(game.publicState().alone, true);
  assert.deepEqual(game.publicState().away, [false, true]);
  game.tick(clock += 16, [A, B]);
  assert.equal(game.state.phase, 'ready');
  assert.equal(game.publicState().alone, false);
});

test('in a larger company the others go on without a phone that is gone', () => {
  const game = quiet({ players: NAMES.slice(0, 3) });
  const { toys, ghosts } = game.state;
  const some = NAMES.slice(0, 2);
  const step = (seconds) => { for (let i = 0; i < seconds * 60; i++) game.tick(clock += 1000 / 60, some); };
  go(game, 'cat', 'left');
  step(0.1);
  assert.equal(toys[2].away, true);
  assert.equal(toys[2].x, STARTS[2].x, 'it stays where it was');
  roam(ghosts[0], toys[2].x + 0.3, 16);
  step(0.05);
  assert.equal(toys[2].down, false, 'and is left alone');
  toys[0].down = true;
  roam(ghosts[0], toys[1].x, toys[1].y);
  step(0.05);
  assert.equal(game.state.phase, 'lost', 'only those who are here count');
});

test('a phone that comes back joins in again, and is safe for a moment', () => {
  const game = quiet({ players: NAMES.slice(0, 3) });
  const [, , cat] = game.state.toys;
  cat.down = true;
  game.tick(clock += 16, NAMES.slice(0, 2));
  assert.equal(cat.away, true);
  game.tick(clock += 16, NAMES.slice(0, 3));
  assert.deepEqual([cat.away, cat.down, cat.safe > 1], [false, false, true]);
  assert.equal(game.state.phase, 'play', 'nobody else is stopped for it');
});

test('up to eight play, and any of them can wake any other', () => {
  const game = quiet({ players: NAMES });
  const { toys } = game.state;
  assert.equal(toys.length, 8);
  assert.equal(new Set(toys.map(({ x }) => x)).size, 8);
  toys[7].down = true;
  toys[4].down = true;
  place(toys[2], toys[7].x, toys[7].y);
  run(game, 0.05);
  assert.deepEqual(toys.map((toy) => toy.down), [false, false, false, false, true, false, false, false]);
  assert.equal(game.state.candles, CANDLES);
});

test('a candle goes out once more than half of them are asleep', () => {
  for (const [count, asleep] of [[2, 2], [3, 2], [4, 3], [5, 3], [8, 5]]) {
    const game = quiet({ players: NAMES.slice(0, count) });
    const { toys, ghosts } = game.state;
    for (let seat = 0; seat < asleep; seat++) {
      assert.equal(game.state.phase, 'play', `${seat} of ${count}`);
      game.state.hold = 0;
      roam(ghosts[0], toys[seat].x, toys[seat].y);
      run(game, 0.02);
      assert.equal(toys[seat].down, true);
    }
    assert.equal(game.state.phase, 'lost', `${asleep} of ${count}`);
    assert.equal(game.state.candles, CANDLES - 1);
  }
});

test('a larger company meets more ghosts and gets more to eat', () => {
  for (const level of NIGHTS.keys()) {
    for (let room = 0; room < ROOMS; room++) {
      const all = [2, 3, 4, 5, 6, 7, 8].map((count) => rulesFor(level, room, count));
      assert.equal(all[0].helpings, 1);
      all.slice(1).forEach((rules, i) => assert.ok(rules.ghosts >= all[i].ghosts && rules.helpings >= all[i].helpings));
      assert.ok(all.at(-1).ghosts > all[0].ghosts && all.at(-1).ghosts <= 8);
    }
  }
});

test('when the plates are empty and there is another helping, they are filled again', () => {
  const game = quiet({ players: NAMES });
  const { helpings } = rulesFor(0, 0, 8);
  assert.ok(helpings > 1);
  const { served } = game.state;
  const { rows } = game.state.maze;
  clear(game);
  assert.equal(game.state.phase, 'play');
  assert.equal(game.state.helping, 1);
  assert.ok(types(game).includes('helping'));
  assert.ok(game.state.left > served - 12, 'all but what is being eaten already');
  assert.equal(game.state.maze.rows, rows);
  for (let i = 1; i < helpings; i++) clear(game);
  assert.equal(game.state.phase, 'cleared');
});

test('a long gap between ticks does not throw everyone forward', () => {
  const game = quiet();
  go(game, B, 'left');
  game.tick(clock, game.players);
  const { x } = game.state.toys[1];
  game.tick(clock += 60_000, game.players);
  assert.ok(x - game.state.toys[1].x < 2);
});

test('a saved night carries on where it was', () => {
  const game = make({ keepsake: { best: { 2: 700 }, level: 1 } });
  go(game, A, 'left');
  go(game, B, 'right');
  run(game, 6);
  const copy = Game.load(JSON.parse(JSON.stringify(game.save())), { rng: mulberry32(1) });
  assert.equal(JSON.stringify(copy.state), JSON.stringify(game.state));
  assert.equal(copy.last.best[2], 700);
  assert.equal(JSON.stringify(copy.publicState()), JSON.stringify(game.publicState()));
  run(copy, 1);
});

test('the last hunt of a room never ends, not even after a reload of the TV', () => {
  const game = quiet();
  Object.assign(game.state, { mood: 4, moodLeft: 0.1 });
  run(game, 0.2);
  assert.equal(game.state.mood, 5);
  const copy = Game.load(JSON.parse(JSON.stringify(game.save())), { rng: mulberry32(1) });
  run(copy, 60);
  assert.equal(copy.state.mood, 5);
});

test('what the phones are sent changes only when something happens', () => {
  const game = make();
  const seen = new Set();
  go(game, A, 'left');
  go(game, B, 'right');
  game.tick(clock, game.players);
  for (let i = 0; i < 60 * 6; i++) {
    game.tick(clock += 1000 / 60, game.players);
    seen.add(JSON.stringify(game.publicState()));
  }
  assert.ok(seen.size <= 5, `${seen.size} different states`);
  assert.ok([...seen].every((s) => s.length < 300));
  assert.ok(JSON.stringify(quiet({ players: NAMES }).publicState()).length < 400);
  assert.deepEqual(game.privateState(A), {});
});

test('ghosts keep to the corridors and all come out in the end', () => {
  for (let seed = 0; seed < 12; seed++) {
    const game = new Game({ players: seed % 2 ? NAMES : [A, B], round: 0, first: 0, rng: mulberry32(seed), keepsake: { best: {}, level: 3 } });
    const out = new Set();
    game.state.toys.forEach((toy) => { toy.safe = 1e9; });
    game.tick(clock, game.players);
    for (let i = 0; i < 60 * 40; i++) {
      game.tick(clock += 1000 / 60, game.players);
      for (const ghost of game.state.ghosts) {
        if (ghost.state !== 'roam') continue;
        out.add(ghost.id);
        assert.ok(isOpen(game.state.maze, Math.round(ghost.x), Math.round(ghost.y)), `${ghost.id} at ${ghost.x},${ghost.y}`);
        assert.ok(Number.isInteger(ghost.x) || Number.isInteger(ghost.y));
      }
    }
    assert.equal(out.size, game.state.ghosts.length);
  }
});

test('each ghost hunts in its own way', () => {
  const toys = [{ x: 4, y: 4, dir: 'right', down: false }, { x: 22, y: 13, dir: 'up', down: false }];
  const ghosts = [{ kind: 'colonel', x: 7, y: 4 }, { kind: 'dowager', x: 7, y: 7 }, { kind: 'judge', x: 20, y: 13 }, { kind: 'butler', x: 4, y: 10 }];
  const at = (i, more = toys) => aim(ghosts[i], { toys: more, ghosts });
  assert.deepEqual(at(0), { x: 4, y: 4 }, 'the colonel goes straight for the nearest');
  assert.deepEqual(at(1), { x: 22, y: 9 }, 'the dowager heads off the other one');
  assert.deepEqual(at(2), { x: 37, y: 18 }, 'the judge comes at it from the far side of the colonel');
  assert.deepEqual(at(3), { x: 1, y: 16 }, 'the butler loses his nerve up close');
  ghosts[3].y = 16;
  assert.deepEqual(at(3), { x: 4, y: 4 }, 'but not from further away');
  toys[1].down = true;
  assert.deepEqual(at(1), { x: 8, y: 4 }, 'nobody bothers with a plushie that is down');
});

test('the door of the den lets ghosts out and nobody in', () => {
  const game = quiet();
  const [toy] = game.state.toys;
  place(toy, DOOR.x, DOOR.y, { dir: null });
  go(game, A, 'down');
  run(game, 0.5);
  assert.deepEqual([toy.x, toy.y], [DOOR.x, DOOR.y]);
});
