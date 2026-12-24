const midi = (n) => 440 * 2 ** ((n - 69) / 12);
const SCALE = [60, 62, 65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89, 91, 93];

const CHORDS = [[53, 60, 65, 69], [50, 57, 62, 65], [46, 58, 62, 65], [48, 55, 60, 64], [53, 60, 65, 69], [57, 60, 64, 69], [46, 58, 62, 67], [48, 58, 60, 64]];
const TUNE = [
  [81, 0, 0, 77, 0, 0, 72, 0], [74, 0, 0, 77, 0, 0, 0, 0],
  [74, 0, 70, 0, 74, 0, 77, 0], [76, 0, 0, 72, 0, 0, 0, 0],
  [81, 0, 0, 84, 0, 0, 81, 0], [76, 0, 0, 72, 0, 0, 0, 0],
  [79, 0, 77, 0, 74, 0, 70, 0], [72, 0, 0, 0, 0, 0, 0, 0],
];

export function createAudio() {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
  const music = ctx.createGain();
  music.gain.value = 0.32;
  music.connect(master);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  function tone({ freq, at = 0, long = 0.3, type = 'sine', gain = 0.3, to = null, out = master, attack = 0.004 }) {
    const t = Math.max(ctx.currentTime, at);
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + long);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + long);
    osc.connect(env).connect(out);
    osc.start(t);
    osc.stop(t + long + 0.02);
  }

  function hiss({ at = 0, long = 0.1, gain = 0.2, filter = 'bandpass', freq = 3000, to = null }) {
    const t = Math.max(ctx.currentTime, at);
    const src = ctx.createBufferSource();
    const shape = ctx.createBiquadFilter();
    const env = ctx.createGain();
    src.buffer = noise;
    src.loop = true;
    shape.type = filter;
    shape.frequency.setValueAtTime(freq, t);
    if (to) shape.frequency.exponentialRampToValueAtTime(to, t + long);
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + long);
    src.connect(shape).connect(env).connect(master);
    src.start(t);
    src.stop(t + long + 0.02);
  }

  const kalimba = (note, at = 0, gain = 0.3, out = master) => {
    tone({ freq: midi(note), at, long: 1.1, gain, out });
    tone({ freq: midi(note) * 2.01, at, long: 0.35, gain: gain * 0.3, out });
    tone({ freq: midi(note) * 5.4, at, long: 0.06, gain: gain * 0.18, out });
  };
  const run = (notes, gap, gain) => {
    const t = ctx.currentTime;
    notes.forEach((n, i) => kalimba(n, t + i * gap, gain));
  };

  let step = 0;
  let nextAt = 0;

  function playStep(s, t) {
    const bar = Math.floor(s / 8) % 8;
    const i = s % 8;
    if (i % 2 === 0) kalimba(CHORDS[bar][i / 2], t, 0.13, music);
    if (TUNE[bar][i] && Math.floor(s / 64) % 3 !== 2) kalimba(TUNE[bar][i], t, 0.17, music);
  }

  const sounds = {
    pluck: (i = 0) => kalimba(SCALE[Math.max(0, Math.min(i, SCALE.length - 1))], 0, 0.3),
    stitch: (i = 0) => { hiss({ long: 0.05, gain: 0.16, freq: 5200 }); kalimba(SCALE[Math.min(i, SCALE.length - 1)], 0, 0.22); },
    snip: () => { hiss({ long: 0.05, gain: 0.3, freq: 6500 }); hiss({ at: ctx.currentTime + 0.11, long: 0.07, gain: 0.35, freq: 4200 }); },
    yes: () => run([77, 81, 84], 0.08, 0.28),
    no: () => { tone({ freq: 220, to: 130, long: 0.34, type: 'triangle', gain: 0.3 }); },
    thump: () => { tone({ freq: 150, to: 46, long: 0.26, gain: 0.6 }); hiss({ long: 0.09, gain: 0.14, filter: 'lowpass', freq: 900 }); },
    pop: () => tone({ freq: 420, to: 980, long: 0.09, gain: 0.22 }),
    creak: () => { tone({ freq: 170, to: 240, long: 0.42, type: 'sawtooth', gain: 0.035 }); tone({ freq: 176, to: 228, long: 0.42, type: 'sawtooth', gain: 0.03 }); },
    whoosh: () => hiss({ long: 0.4, gain: 0.35, freq: 500, to: 2600 }),
    star: (i = 0) => run([84 + i * 4, 91 + i * 4], 0.07, 0.3),
    win: () => run([65, 69, 72, 77, 81, 84, 89], 0.09, 0.3),
    wake: (i = 0) => run([SCALE[4 + i], SCALE[7 + i]], 0.1, 0.3),
  };

  return {
    ctx,
    sounds,
    schedule(until) {
      if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
      while (nextAt < until) {
        playStep(step++, nextAt);
        nextAt += 0.36;
      }
    },
  };
}
