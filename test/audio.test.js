import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudio } from '../docs/shared/audio.js';

// Counts what is played instead of playing it.
function deafContext() {
  const notes = [];
  const check = (...numbers) => numbers.forEach((n) => assert.ok(Number.isFinite(n), 'every sound has real numbers'));
  const param = () => ({ value: 0, setValueAtTime: check, exponentialRampToValueAtTime: (value, at) => { check(value, at); assert.ok(value > 0); }, linearRampToValueAtTime: check, setTargetAtTime: check });
  const node = () => ({ gain: param(), frequency: param(), Q: param(), connect: (to) => to, start: (at) => { check(at); notes.push(at); }, stop: check });
  return {
    notes, currentTime: 0, sampleRate: 100, destination: {},
    createGain: node, createOscillator: node, createBufferSource: node, createBiquadFilter: node, createDynamicsCompressor: node,
    createBuffer: () => ({ getChannelData: () => new Float32Array(100) }),
  };
}
function listen(seconds, moves = {}) {
  const ctx = deafContext();
  const audio = createAudio(ctx);
  for (let i = 0; i < seconds * 10; i++) {
    ctx.currentTime = i / 10;
    moves[ctx.currentTime]?.(audio);
    audio.schedule(ctx.currentTime + 0.5);
  }
  return ctx.notes.sort((a, b) => a - b);
}
const longestGap = (notes) => Math.max(...notes.slice(1).map((at, i) => at - notes[i]));

test('the kitchen tune goes on without a hole for three minutes, whatever the heat', () => {
  const notes = listen(180, { 0: (a) => a.tune('nibbles', 0), 3.5: (a) => a.tune('nibbles', 1), 90: (a) => a.tune('nibbles', 2), 110: (a) => a.tune('nibbles', 3) });
  assert.ok(notes.at(-1) > 179);
  assert.ok(longestGap(notes) < 0.4, `${longestGap(notes)}`);
});

test('the tune of the clock ticks twice a second to the very end, and gets fuller', () => {
  const notes = listen(45, { 0: (a) => a.tune('figures', 1), 35: (a) => a.tune('figures', 2) });
  assert.ok(notes.at(-1) > 44.5 && longestGap(notes) < 0.51, `${longestGap(notes)}`);
  const heardIn = (from, to) => notes.filter((at) => at >= from && at < to).length / (to - from);
  assert.ok(heardIn(0, 8) < heardIn(9, 16) && heardIn(9, 16) < heardIn(20, 32) && heardIn(20, 32) < heardIn(36, 44));
});

test('the band in the lounge goes on where it was after a race', () => {
  const heard = (moves) => listen(30, moves).filter((at) => at > 20).length;
  assert.notEqual(heard({ 0: (a) => a.tune('lounge'), 9: (a) => a.tune('figures', 1), 20: (a) => a.tune('lounge') }), heard({ 0: (a) => a.tune('figures', 1), 20: (a) => a.tune('lounge') }));
});

const perSecond = (notes, from, to) => notes.filter((at) => at >= from && at < to).length / (to - from);

for (const [name, heats] of [['lounge', [0, 1]], ['slope', [0, 1]], ['blackrun', [0, 1, 2]], ['afterhours', [0, 1]]]) {
  test(`${name} never leaves a hole, whatever the heat`, () => {
    for (const heat of heats) {
      const notes = listen(120, { 0: (a) => a.tune(name, heat) });
      assert.ok(notes.at(-1) > 119);
      const gap = longestGap(notes.filter((at) => at < 119));
      assert.ok(gap < 0.3, `${heat}: ${gap}`);
    }
  });
}

test('the band plays less under a game than between games', () => {
  const [between, under] = [0, 1].map((heat) => perSecond(listen(60, { 0: (a) => a.tune('lounge', heat) }), 5, 55));
  assert.ok(under < between * 0.8, `${under} and ${between}`);
});

test('the ride starts from the top the moment it is allowed to', () => {
  const notes = listen(12, { 0: (a) => a.tune('slope', 0), 3: (a) => a.tune('slope', 1), 6: (a) => a.tune('blackrun', 0) });
  assert.ok(perSecond(notes, 3.6, 6) > perSecond(notes, 0, 3), 'the drums roll before the start');
  assert.ok(notes.filter((at) => at >= 6 && at < 6.1).length > 6, 'and everybody comes in at once');
});

test('the last run is faster, and so is hunting ghosts', () => {
  const steps = (name, heat) => new Set(listen(40, { 0: (a) => a.tune(name, heat) }).map((at) => at.toFixed(2))).size;
  assert.ok(steps('blackrun', 2) > steps('blackrun', 0));
  assert.ok(steps('afterhours', 1) > steps('afterhours', 0));
});

test('every sound can be played, however long the word was', () => {
  const ctx = deafContext();
  const { sounds } = createAudio(ctx);
  Object.values(sounds).forEach((play) => play());
  for (const points of [1, 3, 6, 10, 15, 21, 28, 91]) sounds.eat(points);
  for (let seat = 0; seat < 8; seat++) sounds.wake(seat);
  for (let count = 1; count <= 12; count++) sounds.land(count);
  for (let at = 0; at < 8; at++) {
    sounds.bell(at);
    sounds.jump(at);
    sounds.beep(at);
  }
});

test('a longer word sounds richer', () => {
  const count = (points) => {
    const ctx = deafContext();
    createAudio(ctx).sounds.eat(points);
    return ctx.notes.length;
  };
  assert.ok(count(1) < count(6) && count(6) < count(21));
});
