// The small sounds of a phone itself. They wait for a touch, because no browser lets a page make a sound before one.
const TONES = [62, 65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89];
const WAKERS = ['pointerdown', 'touchend', 'click'];
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

export function createTaps() {
  let ctx = null;

  function wake() {
    ctx ??= new AudioContext();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  // What cannot be heard now is not kept for later.
  function pluck(note, { late = 0, long = 0.2, gain = 0.15, type = 'triangle', to = null } = {}) {
    wake();
    if (ctx.state !== 'running') return;
    const t = ctx.currentTime + late;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(midi(note), t);
    if (to) osc.frequency.exponentialRampToValueAtTime(midi(to), t + long);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + long);
    osc.connect(env).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + long + 0.02);
  }
  const toneOf = (i) => TONES[Math.max(0, Math.min(i, TONES.length - 1))];

  WAKERS.forEach((type) => document.addEventListener(type, wake, { passive: true }));

  return {
    swipe: (i) => pluck(toneOf(i)),
    back: (i) => pluck(toneOf(i), { long: 0.1, gain: 0.09, type: 'sine' }),
    good: (points) => TONES.slice(3, points > 5 ? 8 : 6).forEach((note, i) => pluck(note + 5, { late: i * 0.06, long: 0.3 })),
    bad: () => [0, 0.11].forEach((late) => pluck(57, { late, long: 0.12, gain: 0.26, to: 50 })),
    close() {
      WAKERS.forEach((type) => document.removeEventListener(type, wake));
      ctx?.close();
    },
  };
}
