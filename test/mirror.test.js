import assert from 'node:assert/strict';
import test from 'node:test';
import { createMirror } from '../docs/shared/mirror.js';

// Everybody walks one unit in a second, to the left or to the right.
class Walk {
  constructor({ players }) {
    this.players = players;
    this.events = [];
    this.over = false;
    this.walkers = players.map(() => ({ x: 0, way: 1, heard: 0 }));
    this.longest = 0;
  }
  act(id, { way, n }) {
    const walker = this.walkers[this.players.indexOf(id)];
    if (n > walker.heard) Object.assign(walker, { way, heard: n });
  }
  tick(now, here) {
    const ms = now - (this.clock ?? now);
    this.clock = now;
    this.longest = Math.max(this.longest, ms);
    if (here.length < 2) return;
    for (const walker of this.walkers) walker.x += (walker.way * ms) / 1000;
    this.events.push({ type: 'step' });
  }
  heard(id) { return this.walkers[this.players.indexOf(id)].heard; }
  glimpse() { return structuredClone(this.walkers); }
  take(glimpse, at) { Object.assign(this, { walkers: structuredClone(glimpse), clock: at }); }
}

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
const PLAYERS = ['a', 'b'];

function pair({ here = PLAYERS } = {}) {
  let now = 0;
  const host = new Walk({ players: PLAYERS });
  const game = new Walk({ players: PLAYERS });
  const mirror = createMirror(game, { me: 'b', here: () => here, now: () => now });
  return { host, game, mirror, at(ms) { now = ms; }, look: () => ({ at: host.clock, glimpse: host.glimpse() }) };
}

test('a mirror shows nothing until it has seen the game', () => {
  const { host, mirror, at, look } = pair();
  at(1000);
  assert.equal(mirror.live(), null);
  host.tick(1000, PLAYERS);
  mirror.hear(look());
  assert.equal(mirror.live().walkers[0].x, 0);
});

test('between two looks it goes on by the same rules, in small steps, and keeps what happens to itself', () => {
  const { host, game, mirror, at, look } = pair();
  host.tick(0, PLAYERS);
  mirror.hear(look());
  at(1500);
  near(mirror.live().walkers[0].x, 1.5);
  assert.ok(game.longest <= 250);
  assert.equal(game.events.length, 0);
});

test('my own thumb counts at once, and is not undone by a look from before the host heard of it', () => {
  const { host, mirror, at, look } = pair();
  host.tick(0, PLAYERS);
  mirror.hear(look());
  at(1000);
  mirror.live();
  mirror.act({ way: -1, n: 1000 });
  at(1100);
  near(mirror.live().walkers[1].x, 0.9);
  host.tick(1050, PLAYERS);
  mirror.hear(look());
  at(1200);
  near(mirror.live().walkers[1].x, 1.05 - 0.15);
  host.act('b', { way: -1, n: 1000 });
  host.tick(1200, PLAYERS);
  mirror.hear(look());
  at(1300);
  near(mirror.live().walkers[1].x, 1.05 - 0.25);
  near(mirror.live().walkers[0].x, 1.3);
});

test('what I did after the look is done again at its own moment', () => {
  const { host, mirror, at, look } = pair();
  host.tick(0, PLAYERS);
  const old = look();
  mirror.hear(old);
  at(600);
  mirror.act({ way: -1, n: 600 });
  mirror.live();
  mirror.hear(old);
  at(1000);
  near(mirror.live().walkers[1].x, 0.2);
});

test('what has no time of its own is left to the host', () => {
  const { host, mirror, at, look } = pair();
  host.tick(0, PLAYERS);
  mirror.hear(look());
  mirror.act({ do: 'pause' });
  at(500);
  near(mirror.live().walkers[1].x, 0.5);
});

test('nobody moves while the host is away', () => {
  const { host, mirror, at, look } = pair({ here: [] });
  host.tick(0, PLAYERS);
  mirror.hear(look());
  at(900);
  near(mirror.live().walkers[0].x, 0);
});
