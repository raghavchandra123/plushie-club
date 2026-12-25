import assert from 'node:assert/strict';
import test from 'node:test';
import { HALF, LENGTH, createHill, isHit, wayDown } from '../docs/games/blackrun/hill.js';
import { EDGE, FIRST_GATE_S, GATE_S, Game, LATE_S, RUNS, SILENT_S } from '../docs/games/blackrun/logic.js';
import { look, project, rowAt } from '../docs/games/blackrun/view.js';
import { mulberry32 } from '../docs/shared/rng.js';
import { play } from './blackrun.bots.js';

const FRAME = 1000 / 60;
const PLUSHIES = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];
const names = (count) => Array.from({ length: count }, (_, i) => `p${i}`);

function begin(count = 2, { seed = 1, keepsake = null } = {}) {
  const players = names(count);
  const game = new Game({ players, plushies: PLUSHIES.slice(0, count), rng: mulberry32(seed), keepsake });
  const table = {
    game, players, now: 1_000_000, here: players, heard: [],
    go(seconds, each = () => {}) {
      for (let left = Math.round(seconds * 60); left > 0; left--) {
        each(table);
        table.now += FRAME;
        game.tick(table.now, table.here);
        table.heard.push(...game.events.splice(0));
      }
      return table;
    },
    ride: (seat, x, tuck = false, late = 0) => game.act(players[seat], { do: 'ride', x, tuck, n: table.now - late }),
    sled: (seat) => game.state.sleds[seat],
    // A hill with only these things on it.
    clear(...things) { game.hill.things = things; return table; },
  };
  game.tick(table.now, players);
  return table;
}
const running = (count, options) => begin(count, options).clear().go(FIRST_GATE_S + 0.05);

test('every hill has a way down from everywhere along the start, with room to spare', () => {
  for (let seed = 0; seed < 40; seed++) {
    for (let run = 0; run < RUNS; run++) {
      const hill = createHill(seed * 7 + 1, run);
      for (let x = -HALF + 1; x <= HALF - 1; x += 2) assert.ok(wayDown(hill, x), `hill ${seed}, run ${run + 1}, from ${x}`);
    }
  }
});

test('a hill is the same for the same seed, and another for another', () => {
  assert.deepEqual(createHill(5, 1), createHill(5, 1));
  assert.notDeepEqual(createHill(5, 1).things, createHill(6, 1).things);
});

test('a hill starts and ends open, and keeps everything on the piste', () => {
  for (let seed = 0; seed < 60; seed++) {
    const { things } = createHill(seed, seed % RUNS);
    assert.ok(things.length > 40, `${things.length} things`);
    for (const { s, x } of things) assert.ok(s > 24 && s < LENGTH - 16 && Math.abs(x) <= HALF, `${s}, ${x}`);
    for (const kind of ['pine', 'rock', 'log', 'ice', 'ramp']) assert.ok(things.some((thing) => thing.kind === kind), `hill ${seed} has a ${kind}`);
  }
});

test('nothing stands where a sled comes down after a ramp', () => {
  for (let seed = 0; seed < 60; seed++) {
    const { things } = createHill(seed, seed % RUNS);
    for (const ramp of things.filter((thing) => thing.kind === 'ramp')) {
      for (let on = 8; on < 17; on += 0.5) assert.ok(!things.some((thing) => isHit(thing, ramp.x, ramp.s + on)), `hill ${seed}`);
    }
  }
});

test('nobody moves before the start', () => {
  const table = begin(3).go(FIRST_GATE_S - 0.1);
  assert.equal(table.game.state.phase, 'gate');
  assert.ok(table.game.state.sleds.every((sled) => sled.s === 0));
  table.go(0.5);
  assert.equal(table.game.state.phase, 'run');
  assert.ok(table.game.state.sleds.every((sled) => sled.s > 0));
});

test('there is time to turn the phone, but only before the first run', () => {
  const table = begin(3);
  assert.ok(table.game.state.timer > GATE_S + 1.5);
  table.game.line(1);
  assert.equal(table.game.state.timer, GATE_S);
});

test('everybody starts somewhere else, and nobody always at the same place', () => {
  const places = new Set();
  for (let seed = 0; seed < 30; seed++) {
    const { sleds } = begin(8, { seed }).game.state;
    const xs = sleds.map((sled) => sled.x).sort((a, b) => a - b);
    xs.slice(1).forEach((x, i) => assert.ok(x - xs[i] > 1.8));
    places.add(sleds[0].x);
  }
  assert.ok(places.size > 5);
});

test('a sled goes where the thumb is, and stays there', () => {
  const table = running();
  table.ride(0, 0.7);
  table.go(2);
  assert.ok(Math.abs(table.sled(0).x - 0.7 * (HALF - 0.6)) < 0.3, `${table.sled(0).x}`);
  assert.ok(Math.abs(table.sled(0).vx) < 0.3);
});

test('tucking is clearly faster and steers clearly less', () => {
  const table = running();
  Object.assign(table.sled(0), { x: 0, want: 0 });
  Object.assign(table.sled(1), { x: -8, want: -8 });
  table.ride(0, 0, true);
  table.go(2, () => table.ride(0, 0, true));
  assert.ok(table.sled(0).v > table.sled(1).v * 1.3, `${table.sled(0).v} and ${table.sled(1).v}`);
  const from = [table.sled(0).x, table.sled(1).x];
  table.go(0.6, () => { table.ride(0, 0.9, true); table.ride(1, 0.9, false); });
  const [tucked, upright] = [0, 1].map((seat) => table.sled(seat).x - from[seat]);
  assert.ok(upright > tucked * 2.2, `${upright} and ${tucked}`);
});

test('a tree in the way is a tumble, then a safe moment, and then it goes on', () => {
  const table = running();
  const { s } = table.sled(0);
  Object.assign(table.sled(0), { x: 0, want: 0 });
  Object.assign(table.sled(1), { x: 6, want: 6 });
  table.clear({ kind: 'pine', x: 0, s: s + 8 });
  while (table.sled(0).s < s + 9 && !table.sled(0).tumble) table.go(1 / 60);
  assert.ok(table.heard.some((e) => e.type === 'crash' && e.seat === 0));
  assert.ok(table.sled(0).tumble > 0);
  table.go(1);
  assert.equal(table.sled(0).tumble, 0);
  assert.ok(table.sled(0).safe > 0);
  table.go(3);
  assert.equal(table.sled(0).safe, 0);
  assert.ok(table.sled(0).s > s + 12, 'it is past the tree');
  assert.equal(table.heard.filter((e) => e.type === 'crash').length, 1);
});

test('touching a tree with the side only costs some speed, unless tucked', () => {
  const pass = (tuck) => {
    const table = running();
    Object.assign(table.sled(0), { x: 0, want: 0 });
    Object.assign(table.sled(1), { x: 7, want: 7 });
    table.clear({ kind: 'pine', x: 0.85, s: table.sled(0).s + 9 });
    table.go(2, () => table.ride(0, 0, tuck));
    return table.heard.map((e) => e.type);
  };
  assert.ok(pass(false).includes('brush') && !pass(false).includes('crash'));
  assert.ok(pass(true).includes('crash'));
});

test('a ramp lifts a sled over what is behind it', () => {
  const table = running();
  const { s } = table.sled(0);
  Object.assign(table.sled(0), { x: 0, want: 0 });
  Object.assign(table.sled(1), { x: 8, want: 8 });
  table.clear({ kind: 'ramp', x: 0, s: s + 9 }, { kind: 'log', x: 0, s: s + 15, l: 4 });
  while (!table.sled(0).air) table.go(1 / 60);
  table.go(1.4);
  assert.ok(table.sled(0).s > s + 16);
  assert.deepEqual(table.heard.filter((e) => e.seat === 0).map((e) => e.type), ['jump', 'land']);
});

test('ice hardly lets anybody steer', () => {
  const shift = (...things) => {
    const table = running();
    Object.assign(table.sled(0), { x: 0, want: 0 });
    Object.assign(table.sled(1), { x: 8, want: 8 });
    table.clear(...things);
    table.go(1);
    const { x } = table.sled(0);
    table.ride(0, 0.9);
    table.go(0.5);
    return table.sled(0).x - x;
  };
  const { s } = running().sled(0);
  assert.ok(shift() > 2.5 * shift({ kind: 'ice', x: 0, s: s + 10, rx: 9, rs: 10 }));
});

test('whoever falls behind is pulled along, but never past the first', () => {
  const table = running();
  Object.assign(table.sled(0), { x: 5, want: 5, s: 60 });
  Object.assign(table.sled(1), { x: -5, want: -5, s: 38 });
  table.go(5);
  const gap = table.sled(0).s - table.sled(1).s;
  assert.ok(gap < 19, `${gap}`);
  table.go(12);
  assert.ok(table.sled(0).s - table.sled(1).s > 5);
});

test('riding right behind somebody is a little faster', () => {
  const table = running();
  Object.assign(table.sled(0), { x: 0, want: 0, s: 60 });
  Object.assign(table.sled(1), { x: 0, want: 0, s: 56 });
  table.go(0.5);
  assert.ok(table.sled(1).draft);
  assert.ok(table.sled(1).v > table.sled(0).v + 0.3);
});

test('two sleds push each other aside, and nobody falls', () => {
  const table = running();
  Object.assign(table.sled(0), { x: 0, want: 0, s: 60 });
  Object.assign(table.sled(1), { x: 0.4, want: 0.4, s: 60 });
  table.go(0.6);
  assert.ok(Math.abs(table.sled(0).x - table.sled(1).x) > 0.9);
  assert.ok(table.heard.some((e) => e.type === 'bump'));
  assert.ok(!table.heard.some((e) => e.type === 'crash'));
});

const dodge = (late) => {
  const table = running();
  const { s } = table.sled(0);
  Object.assign(table.sled(0), { x: 0, want: 0 });
  Object.assign(table.sled(1), { x: 8, want: 8 });
  table.clear({ kind: 'pine', x: 0, s: s + 9 });
  const meant = table.now + 700;
  table.go(0.7 + late);
  table.game.act('p0', { do: 'ride', x: -0.6, tuck: false, n: meant });
  table.go(1 - late);
  return table;
};

test('a message that was on its way for a while still counts from when it was sent', () => {
  const [soon, late] = [dodge(0), dodge(0.25)];
  assert.ok([soon, late].every(({ heard }) => heard.every((e) => e.type !== 'crash')));
  assert.ok(Math.abs(soon.sled(0).x - late.sled(0).x) < 0.25, `${soon.sled(0).x} and ${late.sled(0).x}`);
  assert.ok(Math.abs(soon.sled(0).s - late.sled(0).s) < 0.2);
});

test('if the message comes just after the crash that it avoids, there was no crash', () => {
  const table = running();
  const { s } = table.sled(0);
  Object.assign(table.sled(0), { x: 0, want: 0 });
  Object.assign(table.sled(1), { x: 8, want: 8 });
  table.clear({ kind: 'pine', x: 0, s: s + 12 });
  let crashed = null;
  let sent = null;
  while (!crashed) {
    table.go(1 / 60);
    crashed = table.heard.find((e) => e.type === 'crash');
  }
  sent = table.now - 300;
  table.ride(0, 0.8, false, table.now - sent);
  assert.equal(table.sled(0).tumble, 0);
  assert.ok(table.sled(0).x > 0.9);
});

test('saying the same thing again changes nothing', () => {
  const table = running();
  Object.assign(table.sled(0), { x: 0, s: 60 });
  Object.assign(table.sled(1), { x: 0.4, want: 0.4, s: 60 });
  table.ride(0, 0);
  table.go(0.3);
  const { x, s } = table.sled(0);
  table.ride(0, 0, false, 200);
  assert.deepEqual([table.sled(0).x, table.sled(0).s], [x, s]);
});

test('only the newest message counts, and a very late one is not taken back further than that', () => {
  const table = running();
  table.ride(0, 0.5, false, 0);
  table.ride(0, -0.5, false, 50);
  assert.ok(table.sled(0).want > 0);
  const { s } = table.sled(1);
  table.go(1);
  table.ride(1, 0.2, true, 900);
  assert.ok(table.sled(1).s - s < 9 * (1 + LATE_S * 0.5));
});

test('nonsense from a phone changes nothing', () => {
  const table = running();
  const before = structuredClone(table.game.state.sleds);
  for (const msg of [{ do: 'ride' }, { do: 'ride', x: 'a', n: 1e15 }, { do: 'ride', x: NaN, tuck: true, n: 2e15 }, { do: 'hop' }, { do: 'ride', x: 3, tuck: true, n: 'soon' }]) table.game.act('p0', msg);
  table.game.act('stranger', { do: 'ride', x: 1, tuck: true, n: 1e15 });
  assert.deepEqual(table.game.state.sleds, before);
  table.ride(0, 40, false);
  assert.ok(table.sled(0).want <= HALF);
});

test('a thumb that lifted off without a word is let go', () => {
  const table = running();
  table.ride(0, 0, true);
  table.go(0.4);
  assert.equal(table.sled(0).tuck, true);
  table.go(SILENT_S);
  assert.equal(table.sled(0).tuck, false);
});

const straight = (seconds) => (table) => table.go(seconds, () => table.players.forEach((_, seat) => table.ride(seat, table.sled(seat).x / (HALF - 0.6), seat === 0)));

test('places give points, and three runs make a match', () => {
  const table = begin(3).clear();
  for (let run = 0; run < RUNS; run++) {
    assert.equal(table.game.state.run, run);
    table.clear();
    straight(GATE_S + 60)(table);
    while (table.game.state.run === run && !table.game.over) table.go(0.2);
  }
  assert.ok(table.game.over);
  const { points } = table.game.state;
  assert.equal(points[0], 3 * RUNS);
  assert.equal(points.reduce((a, b) => a + b), 6 * RUNS);
  assert.deepEqual(table.game.result.winners, ['p0']);
  assert.match(table.game.result.title, /Mr. Henry/);
  assert.deepEqual(table.game.keepsake, { wins: { henry: 1 } });
});

test('wins add up over the evening', () => {
  const table = begin(2, { keepsake: { wins: { peter: 2, henry: 1 } } });
  table.game.state.points = [5, 3];
  table.game.finish();
  assert.deepEqual(table.game.keepsake, { wins: { peter: 2, henry: 2 } });
  assert.equal(table.game.result.note, '5 points');
});

test('whoever is level at the end shares the win', () => {
  const table = begin(3);
  table.game.state.points = [7, 7, 4];
  table.game.finish();
  assert.deepEqual(table.game.result.winners, ['p0', 'p1']);
  assert.equal(table.game.result.note, '7 points each');
});

test('a run ends some time after the first is down, for whoever is still under way', () => {
  const table = running(2);
  table.sled(0).s = LENGTH - 3;
  table.sled(1).s = 30;
  table.go(1);
  assert.equal(table.sled(0).place, 0);
  table.go(14);
  assert.equal(table.game.state.phase, 'home');
  assert.equal(table.sled(1).place, 1);
});

test('when a phone is gone the others race on, and it is let in again', () => {
  const table = running(3);
  table.here = ['p0', 'p1'];
  table.go(2);
  assert.ok(table.sled(2).away);
  assert.ok(!table.game.state.alone);
  const { s } = table.sled(0);
  table.go(1);
  assert.ok(table.sled(0).s > s);
  table.here = table.players;
  table.go(0.1);
  assert.ok(!table.sled(2).away && table.sled(2).safe > 0);
  assert.ok(Math.abs(table.sled(2).s - Math.min(table.sled(0).s, table.sled(1).s)) < 3, 'beside the last of the others');
});

test('whoever is not there when the run ends gets nothing for it', () => {
  const table = running(3);
  table.here = ['p0', 'p1'];
  table.sled(0).s = LENGTH - 3;
  table.sled(1).s = LENGTH - 6;
  table.go(3);
  assert.equal(table.game.state.phase, 'home');
  assert.deepEqual(table.game.state.points, [3, 2, 0]);
});

test('with one person left everything waits, and starts again with a short count', () => {
  const table = running(2);
  table.go(1);
  table.here = ['p0'];
  table.go(0.1);
  assert.ok(table.game.state.alone);
  const { s } = table.sled(0);
  table.go(3);
  assert.equal(table.sled(0).s, s);
  table.here = table.players;
  table.go(0.5);
  assert.equal(table.game.state.phase, 'gate');
  assert.equal(table.sled(0).s, s);
  table.go(GATE_S);
  assert.ok(table.sled(0).s > s);
});

test('a phone hears where its plushie stands before the start', () => {
  const table = begin(2);
  assert.ok(Math.abs(table.game.privateState('p1').x * EDGE - table.sled(1).x) < 0.01);
  table.go(FIRST_GATE_S + 1);
  assert.deepEqual(table.game.privateState('p1'), {});
});

test('it goes on where it was after the TV has been reloaded', () => {
  const table = begin(3).go(FIRST_GATE_S + 6);
  const saved = JSON.parse(JSON.stringify(table.game.save()));
  const other = Game.load(saved, { rng: mulberry32(2) });
  assert.deepEqual(other.hill, table.game.hill);
  assert.deepEqual(other.publicState(), table.game.publicState());
  other.tick(table.now + 60_000, table.players);
  assert.ok(Math.abs(other.state.sleds[0].s - table.sled(0).s) < 1);
  for (let i = 1; i < 120; i++) other.tick(table.now + 60_000 + i * FRAME, table.players);
  assert.ok(other.state.sleds.some((sled, seat) => sled.s > table.sled(seat).s + 5));
});

test('what goes over the network is small and seldom changes', () => {
  const table = begin(8).go(FIRST_GATE_S);
  let changes = 0;
  let last = '';
  table.go(20, () => {
    const print = JSON.stringify(table.game.publicState());
    assert.ok(print.length < 700, `${print.length}`);
    if (print !== last) changes++;
    last = print;
  });
  assert.ok(changes < 140, `${changes} in 20 seconds`);
});

test('knowing when to tuck beats always and never', () => {
  const points = [0, 0, 0];
  for (let seed = 0; seed < 8; seed++) play(['keen', 'always', 'never'], seed).points.forEach((sum, seat) => { points[seat] += sum; });
  assert.ok(points[0] > points[1] * 1.08 && points[1] > points[2], `${points}`);
});

test('everybody stays in the same picture', () => {
  assert.ok(play(['keen', 'shaky', 'timid'], 3).gap < 28);
});

test('when everybody was gone, each goes on from where they were', () => {
  const table = running(2);
  table.sled(0).s = 60;
  table.sled(1).s = 50;
  table.game.tick(table.now + 20, []);
  table.game.tick(table.now + 40, ['p0']);
  table.game.tick(table.now + 60, ['p0', 'p1']);
  assert.deepEqual([table.sled(0).s, table.sled(1).s], [60, 60]);
});

test('at the lodge everybody stops beside the others, with the first in front', () => {
  const table = running(8);
  table.game.state.sleds.forEach((sled, seat) => Object.assign(sled, { x: seat % 3, s: LENGTH - 1 - seat * 1.5, v: 9 }));
  table.go(5);
  assert.equal(table.game.state.phase, 'home');
  const { sleds } = table.game.state;
  for (const one of sleds) for (const two of sleds) if (one !== two) assert.ok(Math.abs(one.x - two.x) > 1.9);
  assert.equal(Math.max(...sleds.map((sled) => sled.s)), sleds.find((sled) => sled.place === 0).s);
  assert.ok(sleds.every((sled) => sled.v < 0.3 && Math.abs(sled.x) < HALF));
});

test('at the very end they stand by what they have won altogether', () => {
  const table = running(3);
  const { game } = table;
  game.line(RUNS - 1);
  Object.assign(game.state, { phase: 'run', points: [6, 5, 0] });
  game.state.sleds.forEach((sled, seat) => { sled.s = LENGTH - 1 - [4, 2, 0][seat]; });
  table.go(20);
  assert.ok(game.over);
  assert.deepEqual(game.state.points, [7, 7, 3]);
  assert.deepEqual(game.state.sleds.map((sled) => sled.rank), [0, 0, 2]);
  const [one, two, last] = game.state.sleds;
  assert.ok(Math.min(one.s, two.s) >= last.s - 0.1 && Math.max(one.s, two.s) > last.s + 1);
});

test('there is always enough of the hill to be seen, and nobody is out of the picture', () => {
  for (const gap of [0, 6, 14, 24]) {
    const view = look(100, 100 - gap, 1920, 1080);
    const below = rowAt(view, 1080).s - 100;
    assert.ok(below / 11 >= 2.5, `${below}`);
    const last = project(view, 0, 100 - gap);
    assert.ok(last.y - 3.2 * last.size > 0, `the last has its head in the picture: ${last.y}, ${last.size}`);
    assert.ok(project(view, 9, 100).x < 1920 && project(view, 0, 100).size > 34);
  }
});

test('a line of the picture and a place on the snow agree', () => {
  const view = look(50, 40, 1920, 1080);
  for (const y of [0, 300, 700, 1080]) {
    const { s, size } = rowAt(view, y);
    const spot = project(view, 3, s);
    assert.ok(Math.abs(spot.y - y) < 1e-6 && Math.abs(spot.size - size) < 1e-6);
  }
});
