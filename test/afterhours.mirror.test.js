import assert from 'node:assert/strict';
import test from 'node:test';
import { Game } from '../docs/games/afterhours/logic.js';
import { DEN, STARTS, WIDE, createMaze, isOpen, packMaze, unpackMaze } from '../docs/games/afterhours/maze.js';
import { createMirror } from '../docs/shared/mirror.js';
import { mulberry32 } from '../docs/shared/rng.js';
import { Bot, PEOPLE } from './afterhours.bots.js';

const NAMES = ['ann', 'bob', 'cat', 'dan', 'eve', 'fay', 'gus', 'hal'];
const DELAYS = [40, 150, 300];
const PACE = 5.6;
const FRAME = 1000 / 60;
const BEAT = 100;
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const json = (value) => JSON.parse(JSON.stringify(value));
const make = (count, seed, level = 0) => new Game({ players: NAMES.slice(0, count), rng: mulberry32(seed), keepsake: { best: {}, level } });

// A game on one phone, and what bob sees of it on his, with everything taking a while to get from one to the other.
// As in the club, bob's phone thinks that it is as late as the quickest message was.
function pair({ count = 2, delay = 40, seed = 5, level = 0 } = {}) {
  let now = 1e6;
  let here = NAMES.slice(0, count);
  const host = make(count, seed, level);
  const game = make(count, seed + 1000, level);
  const mirror = createMirror(game, { me: 'bob', here: () => here, now: () => now - delay });
  const post = [];
  const later = (what) => post.push({ at: now + delay, what });
  const been = [];
  let said = 0;
  let beatAt = 0;
  host.tick(now, here);
  const both = {
    host,
    game,
    get now() { return now; },
    leave(id) { here = here.filter((one) => one !== id); },
    // Bob's own swipe is there at once on his phone, and later on the host's.
    bob(dir) {
      const msg = { do: 'go', dir, n: said = Math.max(said + 1, Math.round(now - delay)), shown: true };
      mirror.act(msg);
      later(() => host.act('bob', msg));
    },
    ann(dir) { host.act('ann', { do: 'go', dir, n: Math.round(now) }); },
    say(id, msg) { host.act(id, msg); },
    // What the host looked like when it was as late as it is on bob's phone now.
    past: () => been.findLast(({ at }) => at <= now - delay)?.state,
    frame() {
      now += FRAME;
      for (const { what } of post.splice(0).sort((a, b) => a.at - b.at).filter((one) => one.at <= now || void post.push(one))) what();
      host.tick(now, here);
      been.push({ at: now, state: json(host.state) });
      if (been.length > 120) been.shift();
      if (now - beatAt >= BEAT) {
        beatAt = now;
        const msg = json({ at: host.clock, glimpse: host.glimpse() });
        later(() => mirror.hear(msg));
      }
      return mirror.live();
    },
    run(seconds, look = () => {}) { for (let i = 0; i < seconds * 60; i++) look(both.frame()); },
  };
  return both;
}
const shut = (game) => {
  for (const ghost of game.state.ghosts) Object.assign(ghost, { state: 'den', wait: 1e6, x: DEN.x, y: DEN.y });
};
const same = (mine, theirs, most, about) => {
  assert.equal(mine.state.phase, theirs.phase, about);
  mine.state.toys.forEach((toy, seat) => assert.ok(apart(toy, theirs.toys[seat]) <= most, `${about}: plushie ${seat} is ${apart(toy, theirs.toys[seat])} off`));
  mine.state.ghosts.forEach((ghost, i) => assert.ok(apart(ghost, theirs.ghosts[i]) <= most, `${about}: ghost ${i} is ${apart(ghost, theirs.ghosts[i])} off`));
};
// How far a plushie went in one frame beyond what it can run in that time.
const jumps = (seat) => {
  let last = null;
  let most = 0;
  const look = (game) => {
    if (!game) return;
    const { x, y } = game.state.toys[seat];
    const far = last ? apart(last, { x, y }) : 0;
    if (far < WIDE - 3) most = Math.max(most, far - (PACE * FRAME) / 1000);
    last = { x, y };
  };
  return { look, get most() { return most; } };
};

test('a maze goes into a few letters and comes out the same', () => {
  for (let seed = 0; seed < 60; seed++) {
    const count = 2 + (seed % 7);
    const maze = createMaze(mulberry32(seed), count);
    const code = packMaze(maze);
    assert.ok(code.length <= 41, `${code.length} characters`);
    const again = unpackMaze(code, count);
    assert.deepEqual(again.rows, maze.rows);
    assert.deepEqual(again.curtains, maze.curtains);
    assert.deepEqual(again.blocks.map((block) => block.map(String).sort()), maze.blocks.map((block) => block.map(String).sort()));
  }
});

test('a glimpse is short, and whoever takes it has the same game', () => {
  const host = make(8, 3, 5);
  const bots = NAMES.map((_, seat) => new Bot(host, seat, PEOPLE.casual, mulberry32(seat)));
  let clock = 1e6;
  let longest = 0;
  host.tick(clock, NAMES);
  for (let i = 0; i < 60 * 60 && !host.over; i++) {
    bots.forEach((bot) => bot.step(FRAME / 1000));
    host.tick(clock += FRAME, NAMES);
    if (i % 40) continue;
    const glimpse = json(host.glimpse());
    longest = Math.max(longest, JSON.stringify(glimpse).length);
    const mine = make(8, 77, 5);
    mine.take(glimpse, host.clock);
    assert.equal(mine.clock, host.clock);
    assert.equal(mine.over, false);
    for (const name of ['phase', 'level', 'room', 'helping', 'candles', 'paused', 'alone', 'left', 'served', 'chain', 'mood', 'bonus']) assert.equal(mine.state[name], host.state[name], name);
    for (const name of ['timer', 'hold', 'brave', 'calm', 'moodLeft', 'snack']) assert.ok(Math.abs(mine.state[name] - host.state[name]) < 1e-3, name);
    assert.deepEqual(mine.state.food, host.state.food);
    assert.deepEqual(mine.state.maze.rows, host.state.maze.rows);
    assert.deepEqual(mine.toDoor, host.toDoor);
    mine.state.toys.forEach((toy, seat) => {
      const { x, y, safe, ...rest } = host.state.toys[seat];
      assert.ok(apart(toy, { x, y }) < 1e-3 && Math.abs(toy.safe - safe) < 1e-3);
      assert.deepEqual({ ...toy, x: 0, y: 0, safe: 0 }, { ...rest, x: 0, y: 0, safe: 0 });
      assert.equal(mine.heard(NAMES[seat]), rest.heard);
    });
    mine.state.ghosts.forEach((ghost, at) => {
      const { x, y, id, kind, dir, state, scared } = host.state.ghosts[at];
      assert.ok(apart(ghost, { x, y }) < 1e-3);
      assert.deepEqual([ghost.id, ghost.kind, ghost.dir, ghost.state, ghost.scared], [id, kind, dir, state, scared]);
    });
  }
  assert.ok(longest < 700, `${longest} characters`);
});

test('nothing is rounded onto the middle of a tile before it gets there', () => {
  const host = make(2, 3);
  Object.assign(host.state.ghosts[0], { x: 5 - 1e-5, y: 1 });
  Object.assign(host.state.toys[0], { x: 5 - 1e-5, y: 16 });
  const mine = make(2, 4);
  host.tick(1000, host.players);
  mine.take(json(host.glimpse()), 1000);
  assert.ok(mine.state.ghosts[0].x < 5);
  assert.ok(mine.state.toys[0].x < 5);
});

test('what has not changed is not built again', () => {
  const host = make(2, 3);
  const mine = make(2, 4);
  host.tick(1000, host.players);
  mine.take(json(host.glimpse()), 1000);
  const { maze, food } = mine.state;
  const { toDoor } = mine;
  const [at] = host.state.food.keys();
  host.state.food[at] = 0;
  mine.take(json(host.glimpse()), 1100);
  assert.equal(mine.state.maze, maze);
  assert.equal(mine.state.food, food);
  assert.equal(mine.toDoor, toDoor);
  assert.deepEqual(mine.state.food, host.state.food);
  host.serve();
  host.state.helping = 1;
  mine.take(json(host.glimpse()), 1200);
  assert.equal(mine.state.maze, maze);
  assert.notEqual(mine.state.food, food);
  host.enter(1);
  mine.take(json(host.glimpse()), 1300);
  assert.notEqual(mine.state.maze, maze);
  assert.deepEqual(mine.state.maze.rows, host.state.maze.rows);
  assert.deepEqual(mine.toDoor, host.toDoor);
});

for (const delay of DELAYS) {
  test(`with ${delay} ms on the way, a plushie does on its owner's phone what the thumb says, without a jump`, () => {
    const both = pair({ delay });
    shut(both.host);
    both.run(3);
    const own = jumps(1);
    const rng = mulberry32(9);
    for (let i = 0; i < 60; i++) {
      const { maze, toys: [, bob] } = both.game.state;
      const [x, y] = [Math.round(bob.x), Math.round(bob.y)];
      const open = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]].filter(([, dx, dy]) => isOpen(maze, x + dx, y + dy));
      both.bob(open[Math.floor(rng() * open.length)][0]);
      both.run(0.05 + rng() * 0.6, own.look);
    }
    assert.ok(own.most < 0.12, `${own.most} of a tile`);
    both.run(1 + delay / 250, own.look);
    same(both.game, both.past(), 0.05, 'in the end');
  });

  test(`with ${delay} ms on the way, the others are where they are for the host`, () => {
    const both = pair({ delay });
    shut(both.host);
    both.run(3);
    for (const dir of ['left', 'right', 'left', 'up', 'right']) {
      both.ann(dir);
      both.run(0.2 + delay / 1000);
      both.run(0.5, (game) => same(game, both.past(), 0.14, `ann goes ${dir}`));
    }
  });

  test(`with ${delay} ms on the way, whoever eats the last crumb sees it at once`, () => {
    const both = pair({ delay, count: 4 });
    const { host, game } = both;
    shut(host);
    both.run(3);
    const own = jumps(1);
    const last = () => {
      const [x, y] = [Math.round(host.state.toys[1].x), 16];
      host.state.food.fill(0);
      host.state.food[y * WIDE + x + 2] = 1;
      host.state.left = 1;
    };
    last();
    both.run(0.3 + delay / 1000, own.look);
    both.bob('right');
    both.run(0.45, own.look);
    assert.equal(game.state.helping, 1);
    assert.ok(game.state.left > 100);
    both.run(0.6 + delay / 250, own.look);
    assert.equal(host.state.helping, 1);
    same(game, both.past(), 0.1, 'another helping');
    assert.ok(own.most < 0.12, `${own.most} of a tile`);

    const { maze } = game.state;
    both.bob('left');
    both.run(1, own.look);
    host.state.helping = host.rules.helpings - 1;
    host.state.food.fill(0);
    host.state.left = 1;
    const { x, y } = host.state.toys[1];
    host.state.food[y * WIDE + Math.round(x) - 5] = 1;
    both.run(1.2 + delay / 250, own.look);
    assert.equal(game.state.phase, 'cleared');
    assert.equal(game.state.maze, maze, 'the next room is up to the host');
    both.run(4);
    assert.equal(game.state.room, 1);
    assert.deepEqual(game.state.maze.rows, host.state.maze.rows);
    assert.ok(own.most < 0.12, `${own.most} of a tile`);
    both.bob('right');
    both.run(2.4);
    same(game, both.past(), 0.1, 'the next room');
  });

  test(`with ${delay} ms on the way, scared ghosts go the same way on both phones`, () => {
    for (let seed = 0; seed < 6; seed++) {
      const both = pair({ delay, seed, count: 8 });
      both.run(16 + delay / 1000);
      // Nobody is up, so that no ghost runs into anybody.
      both.host.state.toys.forEach((toy) => { toy.down = true; });
      both.host.drink(0);
      both.run(0.4 + delay / 1000);
      assert.ok(both.game.state.ghosts.some((ghost) => ghost.scared));
      both.run(6, (game) => same(game, both.past(), 0.1, `seed ${seed}`));
    }
  });

  test(`with ${delay} ms on the way, who is caught lies in the same place on both phones`, () => {
    const both = pair({ delay, count: 3 });
    const { host, game } = both;
    shut(host);
    both.run(3);
    const own = jumps(1);
    both.bob('right');
    both.run(0.6 + delay / 500, own.look);
    Object.assign(host.state.ghosts[0], { state: 'roam', x: 25, y: 14, dir: 'down', wait: 0 });
    both.run(2 + delay / 500, own.look);
    assert.equal(host.state.toys[1].down, true);
    assert.equal(game.state.toys[1].down, true);
    assert.ok(own.most < 0.12, `${own.most} of a tile`);
    same(game, both.past(), 0.1, 'caught');
    assert.equal(game.state.candles, 3);
  });
}

test('what others may still get out of is left to the host', () => {
  const both = pair({ delay: 40, count: 4 });
  const { host, game } = both;
  shut(host);
  both.run(3);
  game.take(json(host.glimpse()), host.clock);
  const { ghosts, toys } = game.state;
  Object.assign(ghosts[0], { state: 'roam', x: toys[0].x + 0.4, y: toys[0].y, dir: 'left' });
  game.tick(game.clock + 20, game.players);
  assert.equal(toys[0].down, false, 'ann may have turned away by now');
  Object.assign(ghosts[0], { x: toys[1].x + 0.4, y: toys[1].y });
  game.tick(game.clock + 20, game.players);
  assert.equal(toys[1].down, true, 'but bob would know');
});

test('a pause stops both, and so does a phone that leaves', () => {
  const both = pair({ delay: 150, count: 3 });
  const { host, game } = both;
  shut(host);
  both.run(3);
  both.bob('right');
  both.ann('left');
  both.run(0.8);
  both.say('ann', { do: 'pause' });
  both.run(0.5);
  assert.equal(game.state.paused, true);
  same(game, host.state, 0.001, 'paused');
  both.say('ann', { do: 'pause' });
  both.run(3);
  assert.equal(game.state.phase, 'play');
  both.leave('cat');
  both.run(0.5);
  assert.equal(game.state.toys[2].away, true);
  assert.equal(game.state.alone, false);
  both.bob('left');
  both.run(1);
  same(game, both.past(), 0.1, 'without cat');
  both.leave('ann');
  both.run(0.5);
  assert.equal(game.state.alone, true);
  same(game, host.state, 0.001, 'alone');
});

test('through whole nights, nobody jumps under their own thumb unless a ghost was there first', () => {
  for (const delay of DELAYS) {
    let [frames, leaps, most] = [0, 0, 0];
    for (let seed = 0; seed < 4; seed++) {
      const both = pair({ delay, seed, count: 4, level: 2 });
      const { host, game } = both;
      both.run(0.5);
      const others = [0, 2, 3].map((seat) => new Bot(host, seat, PEOPLE.casual, mulberry32(seat + seed)));
      const eyes = { players: NAMES, act: (_, { dir }) => both.bob(dir), get state() { return game.state; }, get clock() { return both.now; } };
      const me = new Bot(eyes, 1, PEOPLE.casual, mulberry32(seed + 50));
      let last = null;
      for (let i = 0; i < 60 * 60 && !host.over; i++) {
        others.forEach((bot) => bot.step(FRAME / 1000));
        me.step(FRAME / 1000);
        both.frame();
        const { phase, room, toys: [, { x, y, down }] } = game.state;
        const next = { x, y, down, phase, room };
        if (last && !down && !last.down && phase === 'play' && last.phase === 'play' && last.room === room) {
          const far = apart(last, next) - (PACE * FRAME) / 1000;
          frames++;
          if (far > 0.3 && far < WIDE - 3) leaps++;
          else if (far < 1) most = Math.max(most, far);
        }
        last = next;
      }
    }
    assert.ok(frames > 3000, `${frames} frames`);
    assert.ok(leaps / frames < 0.002, `${delay} ms: ${leaps} leaps in ${frames} frames`);
  }
});

test('the phones know at the end how much everybody ate', () => {
  const game = make(2, 5);
  assert.equal(game.publicState().eaten, null);
  Object.assign(game.state, { candles: 1, phase: 'play' });
  game.state.toys.forEach((toy, seat) => { toy.points = 100 * (seat + 1); toy.down = true; });
  game.finish(false);
  assert.deepEqual(game.publicState().eaten, [100, 200]);
});

test('without a TV a swipe counts from when it was made, also one that turns round or starts from rest', () => {
  const game = make(2, 5);
  let clock = 1000;
  const run = (seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) game.tick(clock += FRAME, game.players); };
  game.tick(clock, game.players);
  game.state.phase = 'play';
  shut(game);
  const [ann] = game.state.toys;
  run(0.5);
  game.act('ann', { do: 'go', dir: 'left', n: Math.round(clock - 200), shown: true });
  assert.ok(Math.abs(STARTS[0].x - ann.x - PACE * 0.2) < 0.02, `from rest: ${ann.x}`);
  run(0.3);
  const { x } = ann;
  game.act('ann', { do: 'go', dir: 'right', n: Math.round(clock - 200), shown: true });
  assert.ok(Math.abs(ann.x - x - 2 * PACE * 0.2) < 0.02, `turned round: ${ann.x - x}`);
  run(0.3);
  const there = ann.x;
  game.act('ann', { do: 'go', dir: 'left', n: Math.round(clock - 200) });
  assert.equal(ann.x, there, 'on the TV it does not go back for that');
  assert.equal(ann.want, 'left');
});
