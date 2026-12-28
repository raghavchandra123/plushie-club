import assert from 'node:assert/strict';
import test from 'node:test';
import { EDGE, FIRST_GATE_S, Game, RUNS } from '../docs/games/blackrun/logic.js';
import { mulberry32 } from '../docs/shared/rng.js';
import { wire } from './blackrun.wire.js';

const FRAME = 1000 / 60;
const PLUSHIES = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];

function pair(count = 3) {
  const players = Array.from({ length: count }, (_, i) => `p${i}`);
  const make = (seed) => new Game({ players, plushies: PLUSHIES.slice(0, count), rng: mulberry32(seed), keepsake: null });
  const [host, other] = [make(1), make(2)];
  const table = {
    host, other, players, now: 1_000_000,
    go(seconds, games = [host], here = players) {
      for (let left = Math.round(seconds * 60); left > 0; left--) {
        table.now += FRAME;
        games.forEach((game) => game.tick(table.clock(), here));
      }
      return table;
    },
    clock: () => Math.floor(table.now),
    ride: (game, seat, x, tuck = false) => game.act(players[seat], { do: 'ride', x, tuck, n: table.clock() }),
    look: () => ({ at: host.clock, glimpse: JSON.parse(JSON.stringify(host.glimpse())) }),
    show() { const { at, glimpse } = table.look(); other.take(glimpse, at); return table; },
  };
  host.tick(table.now, players);
  return table;
}
const isClose = (a, b, most, about = '') => assert.ok(Math.abs(a - b) <= most, `${about} ${a} and ${b}`);

test('a glimpse is enough to go on exactly as the game itself does', () => {
  const table = pair(3).go(FIRST_GATE_S + 4).show();
  const { host, other } = table;
  assert.deepEqual(other.hill, host.hill);
  assert.deepEqual(other.publicState(), host.publicState());
  assert.equal(other.clock, host.clock);
  table.go(30, [host, other]);
  assert.deepEqual(other.publicState(), host.publicState());
  other.state.sleds.forEach((sled, seat) => {
    isClose(sled.s, host.state.sleds[seat].s, 0.05);
    isClose(sled.x, host.state.sleds[seat].x, 0.05);
  });
});

test('a glimpse of eight sleds is short', () => {
  const table = pair(8);
  let longest = 0;
  for (let i = 0; i < 40; i++) {
    table.players.forEach((_, seat) => table.ride(table.host, seat, Math.sin(i + seat), i % 3 === 0));
    longest = Math.max(longest, JSON.stringify(table.go(0.5).host.glimpse()).length);
  }
  assert.ok(longest < 1300, `${longest}`);
});

test('the hill stays the same one until the next run, also when a glimpse from before comes late', () => {
  const table = pair();
  const { host, other } = table;
  table.show();
  const { hill } = other;
  table.go(1).show();
  assert.equal(other.hill, hill);
  const before = table.look();
  host.line(1);
  table.show();
  assert.equal(other.hill.run, 1);
  const next = other.hill;
  other.take(before.glimpse, before.at);
  assert.equal(other.hill, hill);
  table.show();
  assert.equal(other.hill, next);
});

test('everybody knows the places at the next start before the game says so', () => {
  const { host, other } = pair(8).show();
  host.line(1);
  other.line(1);
  assert.deepEqual(other.state.sleds.map((sled) => sled.x), host.state.sleds.map((sled) => sled.x));
});

test('a mirror that was over too soon goes on', () => {
  const table = pair(2).show();
  table.other.finish();
  table.go(0.1).show();
  assert.equal(table.other.over, false);
  assert.equal(table.other.result, null);
});

test('it says which message it heard last', () => {
  const table = pair().go(FIRST_GATE_S + 1);
  assert.equal(table.host.heard('p1'), 0);
  table.ride(table.host, 1, 0.3);
  assert.equal(table.host.heard('p1'), table.clock());
  assert.equal(table.show().other.heard('p1'), table.clock());
});

test('a thumb that the glimpse does not know of yet still counts from when it moved', () => {
  const table = pair(2).go(FIRST_GATE_S + 0.1);
  const { host, other } = table;
  Object.assign(host.state.sleds[0], { x: 8, want: 8 });
  table.show();
  [host, other].forEach((game) => { game.hill.things = []; });
  table.go(1, [host, other]);
  const n = table.clock();
  table.ride(other, 1, -0.7);
  table.go(0.15, [host, other]);
  const mine = { ...other.state.sleds[1] };
  table.show();
  assert.notEqual(other.state.sleds[1].want, mine.want);
  other.act('p1', { do: 'ride', x: -0.7, tuck: false, n });
  isClose(other.state.sleds[1].want, -0.7 * EDGE, 1e-9);
  isClose(other.state.sleds[1].x, mine.x, 0.001);
  isClose(other.state.sleds[1].s, mine.s, 0.001);
});

test('what a mirror remembers of a sled is never newer than the glimpse', () => {
  const table = pair(2).go(FIRST_GATE_S + 1).show();
  const { host, other } = table;
  table.go(0.2, [host]);
  const old = table.look();
  table.go(0.2, [host, other]);
  table.go(0.1, [other]);
  other.take(old.glimpse, old.at);
  for (const past of other.past) assert.ok(past.every(({ ran }) => ran <= other.state.ran + 1e-3));
  assert.equal(RUNS, 3);
});

test('a fall that the host knows nothing of is forgotten, even if the thumb has moved since', () => {
  const table = pair(2).go(FIRST_GATE_S + 1).show();
  const { host, other } = table;
  host.hill.things = [];
  const { x, s } = other.state.sleds[1];
  other.hill.things = [{ kind: 'pine', x, s: s + 3 }];
  while (!other.state.sleds[1].tumble) table.go(1 / 60, [host, other]);
  table.go(0.3, [host, other]);
  const n = table.clock();
  table.ride(other, 1, 0.4);
  table.go(0.1, [host, other]).show();
  other.act('p1', { do: 'ride', x: 0.4, tuck: false, n });
  assert.equal(other.state.sleds[1].tumble, 0);
  isClose(other.state.sleds[1].want, 0.4 * EDGE, 1e-9);
  isClose(other.state.sleds[1].s, host.state.sleds[1].s, 0.1);
});

const share = (list, k) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * k)];

// How far my own sled is moved in one picture beyond what its speed says, and how far it is from where the host has it.
function watch(table) {
  const [jerks, apart, before] = [[], [], new Map()];
  const each = () => table.phones.slice(1).forEach(({ seat, game, hill, riders }) => {
    if (!hill) return;
    const sled = game.state.sleds[seat];
    const { me } = riders[seat];
    const was = before.get(seat);
    if (was?.hill === hill && !was.away && !sled.away) jerks.push(Math.hypot(me.x - was.x - (sled.vx + was.vx) / 120, me.s - was.s - (sled.v + was.v) / 120));
    before.set(seat, { hill, x: me.x, s: me.s, v: sled.v, vx: sled.vx, away: sled.away });
    const real = table.host.state.sleds[seat];
    if (table.host.hill.run === hill.run && !real.away) apart.push(Math.hypot(sled.x - real.x, sled.s - real.s));
  });
  return { jerks, apart, each };
}

for (const [delay, most] of [[40, { often: 0.1, ever: 0.3, apart: 0.1 }], [150, { often: 0.12, ever: 0.6, apart: 0.5 }], [300, { often: 0.2, ever: 1, apart: 1.6 }]]) {
  test(`with ${delay} ms on the way a phone shows the same race as the host, and its own sled goes smoothly`, () => {
    const table = wire(['keen', 'casual', 'shaky'], { delay, seed: 2 });
    const { jerks, apart, each } = watch(table);
    const steps = [];
    while (!table.host.over) {
      table.go(1, each);
      const { run, phase, ran } = table.host.state;
      steps.push(`${run} ${phase}`);
      // One of them is gone for a while in the second run.
      table.here = run === 1 && phase === 'run' && ran > 8 && ran < 13 ? ['p0', 'p1'] : ['p0', 'p1', 'p2'];
      assert.ok(steps.length < 300);
    }
    for (const type of ['go', 'crash', 'jump', 'land', 'home', 'home-all']) assert.ok(table.events.some((e) => e.type === type), type);
    assert.deepEqual([...new Set(steps)], ['0 gate', '0 run', '0 home', '1 gate', '1 run', '1 home', '2 gate', '2 run', '2 home']);
    assert.ok(share(jerks, 0.99) < most.often && share(jerks, 1) < most.ever, `${share(jerks, 0.99)} and at most ${share(jerks, 1)}`);
    assert.ok(share(apart, 0.99) < most.apart, `${share(apart, 0.99)}`);
    table.phones.forEach(({ game }) => assert.deepEqual(game.state.points, table.host.state.points));
  });
}

test('when the host says that I fell, my phone shows it already, or it is not true any more', () => {
  const all = { shown: 0, untrue: 0, missing: 0 };
  for (const seed of [1, 2, 3]) {
    const table = wire(['keen', 'casual', 'shaky'], { delay: 150, seed });
    while (!table.host.over) table.go(5, () => table.phones.slice(1).forEach(({ seat, heard, game }) => {
      for (const e of heard.splice(0)) {
        if (e.type !== 'crash' || e.seat !== seat) continue;
        all[game.state.sleds[seat].tumble ? 'shown' : table.host.state.sleds[seat].tumble ? 'missing' : 'untrue']++;
      }
    }));
  }
  assert.ok(all.shown > 20 && all.missing === 0, JSON.stringify(all));
});
