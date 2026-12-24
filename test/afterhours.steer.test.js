import assert from 'node:assert/strict';
import test from 'node:test';
import { steer } from '../docs/games/afterhours/steer.js';

// A pad of 200 by 200 with its middle at 100, 100, and a finger to go with it.
function hand(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const listeners = {};
  const listen = (type, fn) => { listeners[type] = fn; };
  Object.assign(globalThis, { addEventListener: listen, removeEventListener: () => {} });
  const given = [];
  steer({ addEventListener: listen }, { getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }) }, (dir) => given.push(dir));
  const touch = (type) => (clientX, clientY) => listeners[type]({ pointerId: 1, clientX, clientY });
  return { given, down: touch('pointerdown'), move: touch('pointermove'), up: touch('pointerup'), wait: (ms) => t.mock.timers.tick(ms) };
}

test('a swipe counts after a short way, and its first arrow does not', (t) => {
  const { given, down, move, up, wait } = hand(t);
  down(40, 100);
  wait(30);
  move(50, 101);
  up(90, 101);
  assert.deepEqual(given, ['right']);
});

test('a finger that stays down turns again only after a longer way', (t) => {
  const { given, down, move } = hand(t);
  down(100, 100);
  move(110, 100);
  move(112, 111);
  assert.deepEqual(given, ['right'], 'a wobble is no turn');
  move(112, 118);
  assert.deepEqual(given, ['right', 'down']);
});

test('the first press waits to see whether it is a swipe', (t) => {
  const { given, down, wait } = hand(t);
  down(100, 20);
  wait(40);
  assert.deepEqual(given, []);
  wait(40);
  assert.deepEqual(given, ['up']);
});

test('whoever presses arrows has the next one obeyed at once, until a swipe comes', (t) => {
  const { given, down, move, up } = hand(t);
  down(100, 20);
  up(100, 20);
  assert.deepEqual(given, ['up']);
  down(180, 100);
  assert.deepEqual(given, ['up', 'right']);
  up(180, 100);
  down(180, 100);
  move(168, 100);
  up(120, 100);
  assert.deepEqual(given, ['up', 'right', 'right', 'left']);
  down(20, 100);
  assert.deepEqual(given.length, 4, 'and now it waits again');
});
