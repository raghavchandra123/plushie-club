import test from 'node:test';
import assert from 'node:assert/strict';
import { cues } from '../docs/games/seesaw/cues.js';
import { ARM, SHELF, arrange } from '../docs/games/seesaw/layout.js';
import { Loose, MAX_TILT, SAFE_TILT, Seesaw, tiltFor } from '../docs/games/seesaw/physics.js';

const run = (saw, seconds, look = () => {}) => {
  const seen = [];
  for (let t = 0; t < seconds; t += 1 / 60) { seen.push(...saw.step(1 / 60)); look(saw); }
  return seen;
};
const at = (lean) => Object.assign(new Seesaw(), { angle: tiltFor(lean), goal: tiltFor(lean) });

// Goes through everything that follows a placement, the way the TV does.
function play(saw, lean, look) {
  const t = cues(lean);
  const seen = run(saw, t.release, look);
  saw.swing(t.hover ? Math.sign(lean) : lean);
  if (t.hover) {
    seen.push(...run(saw, t.decide - t.release, look));
    saw.swing(lean);
  }
  seen.push(...run(saw, t.told - t.decide, look));
  return seen;
}

test('the beam leans in proportion, and at the limit its end is just about to touch', () => {
  assert.equal(tiltFor(0), 0);
  assert.ok(Math.abs(tiltFor(0.5) * 2 - tiltFor(1)) < 1e-9);
  assert.equal(tiltFor(-0.7), -tiltFor(0.7));
  assert.ok(tiltFor(1) < SAFE_TILT && SAFE_TILT < MAX_TILT);
  assert.ok(tiltFor(1) > 0.88 * MAX_TILT);
});

test('a safe thing never brings the beam to the ground, from anywhere to anywhere', () => {
  for (let from = -1; from <= 1; from += 0.2) {
    for (let to = -1; to <= 1.0001; to += 0.1) {
      const saw = at(from);
      saw.add({ x: 14, drop: 24 });
      let most = 0;
      const seen = play(saw, to, () => { most = Math.max(most, Math.abs(saw.angle)); });
      const name = `${from.toFixed(1)} to ${to.toFixed(1)}`;
      assert.ok(most <= SAFE_TILT, `${name} went to ${most / MAX_TILT}`);
      assert.ok(!seen.some((e) => e.type === 'slam'), name);
      run(saw, 3);
      assert.ok(Math.abs(saw.angle - tiltFor(to)) < 0.003, `${name} ended at ${saw.angle}`);
    }
  }
});

test('with room to spare it overshoots a little, and it has settled by the time the weight is told', () => {
  const saw = at(0);
  let most = 0;
  play(saw, 0.5, () => { most = Math.max(most, saw.angle); });
  assert.ok(most > tiltFor(0.5) * 1.1 && most < tiltFor(0.5) * 1.6, `${most / tiltFor(0.5)}`);
  assert.ok(Math.abs(saw.angle - tiltFor(0.5)) < 0.03);
});

test('a losing thing slams its end into the ground, and stays there', () => {
  for (const lean of [1.001, 1.2, 1.24, 1.3, 1.9, -1.001, -1.3, -2.8]) {
    const saw = at(-Math.sign(lean) * 0.6);
    const seen = play(saw, lean);
    const slams = seen.filter((e) => e.type === 'slam');
    assert.ok(slams.length >= 1 && slams[0].side === Math.sign(lean) && slams[0].speed > 0.45, `${lean}: ${slams[0]?.speed}`);
    run(saw, 2);
    assert.ok(Math.abs(saw.angle - Math.sign(lean) * MAX_TILT) < 1e-6, `${lean} ended at ${saw.angle}`);
  }
});

test('nobody can tell a close call from a crash until it is decided', () => {
  const path = (lean) => {
    const saw = at(-0.3);
    const seen = [];
    const t = cues(lean);
    run(saw, t.release, () => seen.push(saw.angle));
    saw.swing(t.hover ? Math.sign(lean) : lean);
    run(saw, t.decide - t.release, () => seen.push(saw.angle));
    return seen.join();
  };
  assert.equal(path(0.95), path(1.05));
});

test('what falls on the beam lands before it is let go, and it all takes a few seconds at most', () => {
  for (const lean of [0, 0.4, 0.9, 1, 1.1, 1.8, -2.5]) {
    const saw = at(0.8);
    const load = saw.add({ x: -14, h: SHELF, drop: 24 });
    const t = cues(lean);
    run(saw, t.release - 0.3);
    assert.ok(load.landed);
    assert.ok(t.release < t.decide + 1e-9 && t.decide < t.told && t.told < 5);
  }
});

test('the things on the other end hop when the beam slams, and come down again', () => {
  const saw = at(0.8);
  const load = saw.add({ x: 14, drop: 0 });
  let hop = 0;
  play(saw, -2, () => { hop = Math.max(hop, load.lift); });
  assert.ok(hop > 0.8 && hop < 6, `${hop}`);
  run(saw, 2);
  assert.ok(load.lift < 0.05);
});

test('what tumbles off comes to rest on the table, on the screen, and never goes through it', () => {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      for (const [wide, tall] of [[8, 8], [12, 4], [4, 11], [3, 3]]) {
        const thing = new Loose({ x: side * (5 + i * 4), up: 2 + (i % 2) * SHELF, wide, tall, side, i });
        let lowest = Infinity;
        for (let t = 0; t < 4; t += 1 / 60) {
          thing.step(1 / 60);
          lowest = Math.min(lowest, thing.up - thing.floor - thing.reach());
        }
        assert.ok(lowest > -0.01, `${lowest}`);
        assert.ok(Math.abs(thing.speed) < 0.05 && Math.abs(thing.up - thing.floor - thing.reach()) < 0.05, 'still moving');
        assert.ok(Math.abs(thing.x) <= 29, `${thing.x}`);
      }
    }
  }
});

const SHAPES = [[1, 1], [2.6, 1], [0.4, 1], [1.4, 1], [0.8, 1]];
const some = (n, seed) => Array.from({ length: n }, (_, i) => {
  const [wide, tall] = SHAPES[(i * 3 + seed) % SHAPES.length];
  return { wide, tall, share: [0.06, 1.8, 0.5, 0.2, 1.2, 0.8][(i * 5 + seed) % 6] };
});

test('twelve things stand apart however they are spread, with room for every tag, and heavier ones are bigger', () => {
  for (let left = 0; left <= 12; left++) {
    for (let right = 0; left + right <= 12; right++) {
      for (let seed = 0; seed < 6; seed++) {
        const sides = [some(left, seed), some(right, seed + 1)];
        const spots = arrange(sides);
        spots.forEach((side, s) => side.forEach((a, i) => {
          const name = `${left} and ${right}, ${s ? 'right' : 'left'} ${i}`;
          const slot = Math.max(a.wide, a.tag);
          assert.ok(a.tag >= (side.length > 10 ? 3.2 : side.length > 8 ? 3.9 : 4.9), `${name} has a narrow tag`);
          assert.ok(a.x - slot / 2 >= ARM.from - 0.01 && a.x + slot / 2 <= ARM.to + 0.01, `${name} sticks out`);
          assert.ok(a.h + a.tall <= ARM.tall + 0.01, `${name} is too high`);
          assert.ok(a.h > 0 || a.tall <= SHELF - 2 || side.every((b) => b.h === 0), `${name} touches the shelf`);
          assert.ok(Math.max(left, right) > 6 || (Math.min(a.wide, a.tall) > 1 && Math.max(a.wide, a.tall) > 1.8), `${name} is tiny: ${a.wide} by ${a.tall}`);
          for (const b of side.slice(i + 1)) if (a.h === b.h) assert.ok(Math.abs(a.x - b.x) >= (slot + Math.max(b.wide, b.tag)) / 2 - 0.01, `${name} overlaps`);
        }));
        const all = [0, 1].flatMap((s) => sides[s].map((t, i) => ({ ...t, area: spots[s][i].wide * spots[s][i].tall })));
        for (const a of all) for (const b of all) if (a.share > b.share) assert.ok(a.area > b.area);
      }
    }
  }
});

test('things keep their row when more arrive', () => {
  for (let n = 1; n < 6; n++) {
    const [before] = arrange([some(n, 2), []]);
    const [after] = arrange([some(n + 1, 2), []]);
    before.forEach((spot, i) => assert.equal(after[i].h, spot.h));
  }
});
