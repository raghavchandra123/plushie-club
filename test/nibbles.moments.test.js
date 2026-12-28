import assert from 'node:assert/strict';
import test from 'node:test';
import { createKitchen } from '../docs/games/nibbles/moments.js';

function listen() {
  const heard = [];
  const kitchen = createKitchen({ play: (...what) => heard.push(['play', ...what]), tune: (...what) => heard.push(['tune', ...what]) });
  return { hear: (phase, seconds, ends = 1) => [kitchen.hear({ phase, ends }, seconds), heard.splice(0)] };
}

test('three beats before the start, each higher, and every second only once', () => {
  const { hear } = listen();
  assert.deepEqual(hear('ready', 4), [null, [['tune', 'nibbles', 0]]]);
  assert.deepEqual(hear('ready', 3), ['count', [['play', 'pluck', 0]]]);
  assert.deepEqual(hear('ready', 3), [null, []]);
  assert.deepEqual(hear('ready', 1), ['count', [['play', 'pluck', 4]]]);
});

test('the tune warms up as the time runs out, and the last ten seconds tick', () => {
  const { hear } = listen();
  assert.deepEqual(hear('play', 120), [null, [['tune', 'nibbles', 1]]]);
  assert.deepEqual(hear('play', 30), [null, [['tune', 'nibbles', 2]]]);
  assert.deepEqual(hear('play', 10), ['clock', [['tune', 'nibbles', 3], ['play', 'chip']]]);
  assert.deepEqual(hear('play', 0), [null, []]);
  assert.deepEqual(hear('over', 0, null), [null, [['tune', 'lounge']]]);
});

test('while somebody is missing the lounge plays, and nothing ticks', () => {
  const { hear } = listen();
  hear('play', 9);
  assert.deepEqual(hear('play', 8, null), [null, [['tune', 'lounge']]]);
  assert.deepEqual(hear('play', 8), ['clock', [['tune', 'nibbles', 3], ['play', 'chip']]]);
});
