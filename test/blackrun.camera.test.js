import assert from 'node:assert/strict';
import test from 'node:test';
import { createCamera, only } from '../docs/games/blackrun/camera.js';
import { LENGTH } from '../docs/games/blackrun/hill.js';
import { project, rowAt } from '../docs/games/blackrun/view.js';
import { wire } from './blackrun.wire.js';

const SCREEN = { width: 664, height: 390 };
const KINDS = ['keen', 'casual', 'shaky', 'reckless'];

// What every phone shows of a whole match, frame by frame.
function watch(many, see) {
  const table = wire(Array.from({ length: many }, (_, i) => KINDS[i % 4]), { delay: 60, seed: many });
  const cameras = table.phones.map(({ seat }) => createCamera(only(seat)));
  const hills = [];
  table.go(400, () => table.phones.forEach((phone, seat) => {
    const game = phone.live();
    if (!game) return;
    if (hills[seat] !== game.hill) cameras[seat].restart();
    hills[seat] = game.hill;
    const view = cameras[seat].aim(game, phone.riders, 1 / 60, SCREEN);
    see({ seat, view, state: game.state, me: phone.riders[seat].me, riders: phone.riders, lowest: rowAt(view, SCREEN.height).s });
  }));
  return table;
}

test('on a phone without a TV the own sled is always in the same place, with enough of the hill below it', () => {
  let frames = 0;
  let least = Infinity;
  watch(4, ({ view, state, me, lowest }) => {
    if (state.phase !== 'run' || state.ran < 1 || me.sled.time !== null || me.s > LENGTH - 8) return;
    frames++;
    const { y, size } = project(view, me.x, me.s);
    assert.ok(y > 64 && y < 112, `the sled stands at ${y}`);
    assert.ok(size > 15, `a unit is ${size} pixels`);
    assert.ok(lowest - me.s > 25, `${lowest - me.s} ahead`);
    least = Math.min(least, (lowest - me.s) / Math.max(1, me.sled.v));
  });
  assert.ok(frames > 8000, `${frames}`);
  assert.ok(least > 2.1, `${least} seconds ahead at the least`);
});

test('and the picture never goes back up the hill, nor jumps', () => {
  const before = [];
  watch(4, ({ seat, view, state }) => {
    const last = before[seat];
    if (last?.run === state.run) {
      assert.ok(Math.abs(view.high - last.high) < 0.45, `from ${last.high} to ${view.high} high in the ${state.phase} at ${state.ran}`);
      assert.ok(view.eye - last.eye < 0.75 && view.eye - last.eye > -0.45, `from ${last.eye} to ${view.eye} in the ${state.phase} at ${state.ran}`);
    }
    before[seat] = { run: state.run, high: view.high, eye: view.eye };
  });
});

test('whoever is home sees the others come in, and then everybody at the lodge', () => {
  let [arrivals, frames] = [0, 0];
  watch(8, ({ seat, view, state, me, riders }) => {
    if (me.sled.time === null || state.timer > 0 && state.phase !== 'home') return;
    riders.forEach(({ me: other }, i) => {
      if (i === seat || other.sled.away) return;
      const { x, y, size } = project(view, other.x, other.s);
      if (state.phase === 'home' && state.timer < 5.5) {
        frames++;
        assert.ok(y - size * 2.6 > 0 && y < SCREEN.height && x > 0 && x < SCREEN.width, `${i} stands at ${x}, ${y}`);
      } else if (other.sled.time === null && other.s > LENGTH - 20 && other.s < LENGTH && me.s > LENGTH + 3) {
        arrivals++;
        assert.ok(y > 0 && y < SCREEN.height, `${i} arrives at ${y}`);
      }
    });
  });
  assert.ok(arrivals > 300 && frames > 5000, `${arrivals} ${frames}`);
});

test('and whoever is still far up the hill when a run is over is taken down there', () => {
  const table = wire(KINDS, { delay: 60, seed: 5 });
  const camera = createCamera(only(1));
  const phone = table.phones[1];
  let last = null;
  let frames = 0;
  table.go(60, () => {
    const { state } = table.host;
    if (state.phase === 'run' && state.ran < 0.1) state.sleds.forEach((sled, seat) => { if (seat !== 1) sled.s = 430; });
    const game = phone.live();
    if (!game || game.state.run || game.over) return;
    const view = camera.aim(game, phone.riders, 1 / 60, SCREEN);
    if (last) assert.ok(view.eye - last.eye < 25 && view.eye - last.eye > -0.45, `from ${last.eye} to ${view.eye}`);
    last = view;
    if (game.state.phase !== 'home' || game.state.timer > 4) return;
    assert.equal(game.state.sleds[1].time, null);
    frames++;
    const { y } = project(view, 0, LENGTH + 12);
    assert.ok(y > 200 && y < 330, `the lodge is at ${y}`);
  });
  assert.ok(frames > 100, `${frames}`);
});
