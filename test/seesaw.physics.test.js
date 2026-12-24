import test from 'node:test';
import assert from 'node:assert/strict';
import { cues } from '../docs/games/seesaw/cues.js';
import { MAX_TILT, Seesaw, heap, tiltFor } from '../docs/games/seesaw/physics.js';

const run = (saw, seconds, look = () => {}) => {
  const seen = [];
  for (let t = 0; t < seconds; t += 1 / 60) { seen.push(...saw.step(1 / 60)); look(saw); }
  return seen;
};
const loaded = () => {
  const saw = new Seesaw();
  const left = saw.add({ x: -16, drop: 20 });
  const right = saw.add({ x: 16, drop: 20 });
  run(saw, 3);
  return { saw, left, right };
};

test('while it is pinned, things land on it and it stays level', () => {
  const { saw, left, right } = loaded();
  assert.ok(Math.abs(saw.angle) < 0.002);
  assert.equal(left.landed && right.landed, true);
  assert.ok(left.lift < 0.01 && right.lift < 0.01);
});

test('with the pin out, the heavy side hits the ground and the light one hops', () => {
  const { saw, right } = loaded();
  saw.release(-1.5 * MAX_TILT);
  let hop = 0;
  let lowest = 0;
  const seen = run(saw, 4, () => { hop = Math.max(hop, right.lift); lowest = Math.min(lowest, saw.angle); });
  assert.ok(seen.some((e) => e.type === 'thump' && e.side === -1));
  assert.ok(hop > 2 && hop < 9, `hop ${hop}`);
  assert.ok(lowest >= -MAX_TILT);
  assert.ok(Math.abs(saw.angle + MAX_TILT) < 0.004, `${saw.angle}`);
  assert.ok(right.lift < 0.05);
});

test('near enough balances, and anything else is plainly tipped the right way', () => {
  assert.ok(Math.abs(tiltFor(1.25)) < 0.08 * MAX_TILT);
  assert.ok(Math.abs(tiltFor(1.3)) > 0.3 * MAX_TILT);
  assert.ok(tiltFor(1.3) > 0 && tiltFor(1 / 1.3) < 0);
  assert.ok(tiltFor(2.4) < MAX_TILT);
  assert.ok(tiltFor(2.6) > MAX_TILT);
  assert.ok(Math.abs(tiltFor(3) + tiltFor(1 / 3)) < 1e-9);
});

test('a balanced seesaw overshoots, then settles', () => {
  const { saw } = loaded();
  saw.release(-1.5 * MAX_TILT);
  run(saw, 2);
  saw.goal = 0;
  let over = 0;
  run(saw, 5, () => { over = Math.max(over, saw.angle); });
  assert.ok(over > 0.02, `${over}`);
  assert.ok(Math.abs(saw.angle) < 0.01, `${saw.angle}`);
});

test('any number of things, of any shape, makes a heap that fits, with nothing floating', () => {
  for (const shape of [{ wide: 32, tall: 32 }, { wide: 30, tall: 14 }, { wide: 9, tall: 31 }]) {
    for (let n = 1; n <= 40; n++) {
      const { box, spots } = heap(n, shape);
      const name = `${n} of ${shape.wide} by ${shape.tall}`;
      assert.equal(spots.length, n);
      assert.ok(Math.abs(box.wide / box.tall - shape.wide / shape.tall) < 1e-9);
      assert.ok(Math.max(...spots.map((s) => s.h)) + box.tall <= 14.3, `${name} is too tall`);
      assert.ok(Math.max(...spots.map((s) => Math.abs(s.x))) + box.wide / 2 <= 7, `${name} is too wide`);
      for (const s of spots) assert.ok(s.h === 0 || spots.some((o) => o.h < s.h && s.h - o.h < box.tall && Math.abs(o.x - s.x) < box.wide), `${name} floats`);
    }
  }
});

test('everything has landed well before the answer is told', () => {
  for (const average of [1, 2, 3, 10, 40, 700]) {
    const t = cues('many', average);
    const pieces = Math.min(average, 40);
    const saw = new Seesaw();
    const all = heap(pieces, { wide: 1, tall: 1 }).spots.slice(1).map((s) => ({ x: 16 + s.x, h: s.h, drop: 26 }));
    let now = 0;
    all.forEach((spot, i) => { spot.at = t.rain + i * t.gap; });
    const falling = [];
    for (; now < t.weights; now += 1 / 60) {
      while (all.length && all[0].at <= now) falling.push(saw.add(all.shift()));
      saw.step(1 / 60);
    }
    assert.equal(all.length, 0);
    assert.ok(falling.every((p) => p.landed), `${average}`);
    assert.ok(t.weights < t.verdict && t.verdict < t.told && t.told < 14);
  }
});
