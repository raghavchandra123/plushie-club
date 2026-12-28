import assert from 'node:assert/strict';
import test from 'node:test';
import { createTicker, playThrow, soundOf } from '../docs/games/rowdy/moments.js';
import { clockFace } from '../docs/games/rowdy/rules.js';

test('a clock face', () => {
  assert.deepEqual([-5, 0, 999, 61_000, 600_000].map(clockFace), ['0:00', '0:00', '0:00', '1:01', '10:00']);
});

test('one can hear the three seconds before the start and the last ten, each of them once', () => {
  const heard = [];
  const tick = createTicker((...what) => heard.push(what.join(' ')));
  const racing = { phase: 'countdown', isPaused: false, startsAt: 4000, deadline: null };
  const beats = [0, 500, 1000, 1100, 2000, 3000, 3100].map((now) => tick(racing, now));
  assert.deepEqual(beats.map(({ start }) => start), [3, 3, 3, 3, 2, 1, 1]);
  assert.deepEqual(beats.map(({ beat }) => beat), ['start', null, null, null, 'start', 'start', null]);
  assert.deepEqual(heard, ['pluck 0', 'pluck 2', 'pluck 4']);

  heard.length = 0;
  const closing = { phase: 'lastcall', isPaused: false, startsAt: 4000, deadline: 60_000 };
  for (let now = 45_000; now <= 60_000; now += 100) tick(closing, now);
  assert.deepEqual(heard, Array(10).fill('chip'));
  assert.deepEqual(tick({ ...racing, isPaused: true, startsAt: null }, 0), { start: 0, beat: null });
});

test('what happens has its sound, and a square a note for whoever filled it', () => {
  const players = ['a', 'b', 'c'].map((id) => ({ id }));
  assert.deepEqual(soundOf({ type: 'fill', by: 'c' }, players), ['crumb', 2]);
  assert.deepEqual(soundOf({ type: 'gold' }, players), ['wake', 6]);
  assert.equal(soundOf({ type: 'item', by: 'a' }, players), undefined);
});

async function rehearse(thrown, isOpen = () => true) {
  const seen = [];
  const note = (what) => async (...rest) => { seen.push([what, ...rest].join(' ')); };
  await playThrow({ from: 'a', target: 'b', item: 'ink', ...thrown }, { play: note('play'), isOpen, fly: note('fly'), mirror: note('mirror'), hit: note('hit') });
  return seen;
}

test('a throw flies over and lands, or comes back from a mirror', async () => {
  assert.deepEqual(await rehearse({ to: 'b', bounced: false, landed: true }), ['play whoosh', 'fly a b ink', 'play thump', 'hit b']);
  assert.deepEqual(await rehearse({ to: 'a', bounced: true, landed: true }), ['play whoosh', 'fly a b ink', 'play chip', 'mirror b', 'fly b a ink', 'play thump', 'hit a']);
  assert.deepEqual(await rehearse({ to: 'b', bounced: true, landed: false }), ['play whoosh', 'fly a b ink', 'play chip', 'mirror b']);
  assert.deepEqual(await rehearse({ to: 'b', bounced: false, landed: true }, () => false), ['play whoosh', 'fly a b ink']);
});
