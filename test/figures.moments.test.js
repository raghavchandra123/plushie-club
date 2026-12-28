import assert from 'node:assert/strict';
import test from 'node:test';
import { DEAL_MS, TOLD_MS } from '../docs/games/figures/logic.js';
import { createTune, playDeal, playTelling, tellingOrder } from '../docs/games/figures/moments.js';

// Runs what was lined up for later, in order, and says when each thing happened.
function rehearse(act) {
  const lined = [];
  let now = 0;
  const seen = [];
  const note = (what) => (...rest) => seen.push([now, what, ...rest]);
  act({ timers: { after: (ms, what) => lined.push([ms, what]) }, play: note('play'), note });
  lined.sort(([a], [b]) => a - b).forEach(([ms, what]) => { now = ms; what(); });
  return seen;
}

test('the deal turns six tiles, spins and lands on the number before the count begins', () => {
  const seen = rehearse(({ timers, play, note }) => playDeal({ timers, play, turn: note('turn'), spin: note('spin'), land: note('land') }));
  const at = (what) => seen.filter(([, one]) => one === what);
  assert.deepEqual(at('turn').map(([, , tile]) => tile), [0, 1, 2, 3, 4, 5]);
  assert.ok(at('spin').length > 10 && at('spin').every(([ms, , number]) => ms > at('turn').at(-1)[0] && number >= 101 && number <= 999));
  assert.equal(at('land').length, 1);
  assert.ok(at('land')[0][0] > at('spin').at(-1)[0] && at('land')[0][0] < DEAL_MS);
  assert.deepEqual(seen.filter(([, what, sound]) => what === 'play' && sound !== 'crumb').map(([, , sound]) => sound), [...Array(6).fill('card'), 'yes']);
});

test('the answers are told from the furthest to the closest, and whoever has nothing first', () => {
  const answers = [{ away: 3 }, { away: null }, { away: 0 }, { away: 40 }];
  assert.deepEqual(tellingOrder(answers), [1, 3, 0, 2]);
  const seen = rehearse(({ timers, play, note }) => playTelling(answers, { timers, play, answer: note('answer') }));
  assert.deepEqual(seen.filter(([, what]) => what === 'answer').map(([, , seat]) => seat), [1, 3, 0, 2]);
  assert.ok(seen.every(([ms]) => ms > 0 && ms < TOLD_MS), 'and all of it before the points');
});

test('the clock has a tune of its own while it runs, and a hotter one near the end', () => {
  const heard = [];
  const setTune = createTune((...what) => heard.push(what.join(' ')));
  setTune({ phase: 'pick', ends: 1 }, 9000);
  setTune({ phase: 'count', ends: 1 }, 45_000);
  setTune({ phase: 'count', ends: 1 }, 20_000);
  setTune({ phase: 'count', ends: 1 }, 10_000);
  setTune({ phase: 'count', ends: null }, 10_000);
  setTune({ phase: 'show', ends: null }, 0);
  assert.deepEqual(heard, ['lounge 1', 'figures 1', 'figures 2', 'lounge 1']);
});
