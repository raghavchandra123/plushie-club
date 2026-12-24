const midi = (n) => 440 * 2 ** ((n - 69) / 12);
const SCALE = [58, 60, 62, 65, 67, 70, 72, 74, 77, 79, 82, 84, 86, 89, 91];

// A slow tune in B flat for vibraphone, bass and brushes: the walking bass, then the chord above it, bar by bar.
const BARS = [
  { bass: [36, 40, 43, 39], chord: [58, 63, 65, 70] },
  { bass: [41, 45, 48, 47], chord: [57, 63, 65, 68] },
  { bass: [46, 50, 53, 49], chord: [57, 62, 65, 72] },
  { bass: [43, 47, 50, 44], chord: [59, 63, 65, 68] },
  { bass: [36, 39, 43, 42], chord: [58, 63, 65, 74] },
  { bass: [41, 43, 45, 47], chord: [57, 63, 67, 70] },
  { bass: [46, 45, 43, 41], chord: [57, 62, 65, 69] },
  { bass: [38, 42, 43, 37], chord: [59, 63, 65, 71] },
];
const PHRASES = [
  [74, 0, 0, 72, 70, 0, 67, 0], [0, 0, 69, 0, 72, 75, 0, 0], [74, 0, 0, 0, 0, 0, 70, 72], [0, 0, 68, 0, 67, 0, 0, 0],
  [0, 70, 72, 0, 75, 0, 74, 0], [72, 0, 0, 69, 0, 67, 0, 0], [70, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 65, 67, 68],
];
const BEAT = 0.62;
const SWING = 0.64;

export function createAudio() {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
  const music = ctx.createGain();
  music.gain.value = 0.42;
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

  function hiss({ at = 0, long = 0.1, gain = 0.2, filter = 'bandpass', freq = 3000, to = null, out = master }) {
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
    src.connect(shape).connect(env).connect(out);
    src.start(t);
    src.stop(t + long + 0.02);
  }

  const vibes = (note, at = 0, gain = 0.26, out = master, long = 1.5) => {
    tone({ freq: midi(note), at, long, gain, out, attack: 0.006 });
    tone({ freq: midi(note) * 1.003, at, long: long * 0.8, gain: gain * 0.35, out, attack: 0.02 });
    tone({ freq: midi(note) * 3.99, at, long: 0.22, gain: gain * 0.16, out });
  };
  const bass = (note, at) => {
    tone({ freq: midi(note), at, long: 0.58, type: 'triangle', gain: 0.5, out: music, attack: 0.012 });
    tone({ freq: midi(note) * 2, at, long: 0.2, gain: 0.12, out: music });
  };
  const run = (notes, gap, gain) => {
    const t = ctx.currentTime;
    notes.forEach((n, i) => vibes(n, t + i * gap, gain));
  };

  let step = 0;
  let nextAt = 0;

  // Two steps to a beat, and the second one comes late, which is what makes it swing.
  function playStep(s, t) {
    const at = t + (s % 2 ? BEAT * SWING : 0);
    const i = s % 8;
    const count = Math.floor(s / 8);
    const bar = BARS[count % 8];
    if (i % 2 === 0) {
      bass(bar.bass[i / 2], at);
      hiss({ at, long: i % 4 ? 0.12 : 0.3, gain: i % 4 ? 0.05 : 0.022, freq: 5200, out: music });
    } else if (i % 4 === 3) hiss({ at, long: 0.08, gain: 0.02, freq: 7600, out: music });
    if (i === 0 || i === 5) bar.chord.forEach((n, k) => vibes(n, at + k * 0.012, i ? 0.03 : 0.05, music, i ? 0.7 : 2.1));
    const note = PHRASES[(count * 3 + Math.floor(count / 8)) % 8 === 2 ? (count + 4) % 8 : count % 8][i];
    if (note && Math.floor(count / 8) % 3 !== 2) vibes(note, at, 0.12, music);
  }

  const sounds = {
    pluck: (i = 0) => vibes(SCALE[Math.max(0, Math.min(i, SCALE.length - 1))], 0, 0.28, master, 0.9),
    stitch: (i = 0) => { hiss({ long: 0.04, gain: 0.14, freq: 4600 }); vibes(SCALE[Math.min(i, SCALE.length - 1)], 0, 0.2, master, 0.8); },
    snip: () => { hiss({ long: 0.05, gain: 0.3, freq: 6500 }); hiss({ at: ctx.currentTime + 0.11, long: 0.07, gain: 0.35, freq: 4200 }); },
    card: () => { hiss({ long: 0.08, gain: 0.7, freq: 2600, to: 5200 }); tone({ freq: 190, to: 120, long: 0.07, gain: 0.4 }); },
    chip: () => { tone({ freq: 2100, long: 0.05, type: 'triangle', gain: 0.34 }); tone({ freq: 3300, at: ctx.currentTime + 0.035, long: 0.06, type: 'triangle', gain: 0.26 }); },
    yes: () => run([70, 74, 77], 0.08, 0.26),
    no: () => { tone({ freq: 196, to: 116, long: 0.42, type: 'triangle', gain: 0.32 }); tone({ freq: 208, to: 123, long: 0.42, type: 'triangle', gain: 0.16 }); },
    thump: () => { tone({ freq: 150, to: 46, long: 0.26, gain: 0.6 }); hiss({ long: 0.09, gain: 0.14, filter: 'lowpass', freq: 900 }); },
    crash: () => { tone({ freq: 96, to: 28, long: 0.9, gain: 0.85 }); hiss({ long: 0.6, gain: 0.5, filter: 'lowpass', freq: 1800, to: 200 }); },
    pop: () => tone({ freq: 380, to: 760, long: 0.08, gain: 0.2 }),
    creak: () => { tone({ freq: 170, to: 240, long: 0.42, type: 'sawtooth', gain: 0.09 }); tone({ freq: 176, to: 228, long: 0.42, type: 'sawtooth', gain: 0.08 }); },
    whoosh: () => hiss({ long: 0.4, gain: 0.35, freq: 500, to: 2600 }),
    trap: () => { [46, 47, 52, 58].forEach((n) => tone({ freq: midi(n), long: 1.9, type: 'triangle', gain: 0.24, attack: 0.02 })); tone({ freq: 70, to: 30, long: 1.2, gain: 0.7 }); },
    win: () => run([58, 62, 65, 69, 72, 74, 81], 0.1, 0.28),
    lose: () => run([70, 69, 68, 67, 63], 0.19, 0.24),
    crumb: (left = 0) => tone({ freq: left % 2 ? 330 : 262, to: left % 2 ? 247 : 349, long: 0.055, type: 'triangle', gain: 0.13 }),
    cheers: () => { [79, 84, 91].forEach((n, i) => tone({ freq: midi(n), at: ctx.currentTime + i * 0.05, long: 0.7, type: 'triangle', gain: 0.16 })); hiss({ long: 0.25, gain: 0.08, freq: 7200 }); },
    gulp: () => { tone({ freq: 240, to: 880, long: 0.17, type: 'square', gain: 0.09 }); tone({ freq: 880, to: 160, at: ctx.currentTime + 0.17, long: 0.2, type: 'triangle', gain: 0.26 }); },
    wake: (i = 0) => run([SCALE[4 + i], SCALE[7 + i]], 0.1, 0.28),
  };

  return {
    ctx,
    sounds,
    schedule(until) {
      if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
      while (nextAt < until) {
        playStep(step++, nextAt);
        if (step % 2 === 0) nextAt += BEAT;
      }
    },
  };
}
