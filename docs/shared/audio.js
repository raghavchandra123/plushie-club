const midi = (n) => 440 * 2 ** ((n - 69) / 12);
const FLOURISH = [74, 77, 79, 81, 84, 86, 89, 91];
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

// The tune for a race in the kitchen, in D minor: [the walking bass, the chord that is chopped on the guitar].
const CHORDS = {
  Dm: [[38, 41, 45, 47], [57, 62, 65, 71]],
  A7: [[45, 43, 40, 37], [55, 61, 64, 69]],
  Gm: [[43, 46, 50, 46], [58, 62, 64, 67]],
  E7: [[40, 44, 47, 44], [56, 62, 64, 71]],
  D7: [[38, 42, 45, 48], [57, 60, 62, 66]],
  C7: [[36, 40, 43, 46], [58, 60, 64, 67]],
  F6: [[41, 45, 48, 50], [57, 60, 62, 65]],
  Bb: [[46, 44, 41, 38], [56, 58, 62, 65]],
};
const [ASKING, ANSWERING, BRIDGE] = ['Dm Dm A7 A7 Gm Dm E7 A7', 'Dm Dm A7 A7 Gm Dm A7 Dm', 'D7 D7 Gm Gm C7 F6 Bb A7'].map((line) => line.split(' '));
// Eight bars a line, two steps to a beat. A nought lets the note before it ring.
const VERSES = {
  tiptoe: [[69, 0, 74, 0, 77, 76, 0, 74], [0, 73, 74, 0, 69, 0, 0, 0], [69, 0, 73, 0, 76, 74, 0, 73], [0, 72, 73, 0, 69, 0, 0, 0], [70, 0, 74, 0, 79, 77, 0, 74], [0, 76, 77, 0, 74, 0, 69, 0], [71, 0, 0, 74, 0, 0, 80, 0], [81, 0, 79, 0, 76, 0, 73, 0]],
  scamper: [[69, 0, 74, 0, 77, 76, 0, 74], [0, 73, 74, 0, 81, 0, 0, 0], [79, 0, 76, 0, 73, 76, 0, 73], [0, 70, 69, 0, 64, 0, 0, 0], [70, 0, 74, 0, 79, 77, 0, 74], [77, 0, 0, 76, 0, 74, 0, 0], [76, 0, 73, 0, 69, 0, 71, 73], [74, 0, 0, 0, 0, 0, 0, 0]],
  strut: [[78, 0, 0, 0, 0, 0, 79, 78], [76, 0, 75, 0, 74, 0, 72, 0], [79, 0, 0, 0, 0, 0, 81, 79], [77, 0, 76, 0, 74, 0, 70, 0], [76, 0, 0, 76, 0, 0, 79, 0], [77, 0, 0, 72, 0, 0, 69, 0], [74, 0, 77, 0, 80, 0, 77, 74], [73, 0, 0, 0, 76, 0, 79, 0]],
  tease: [[81, 0, 0, 77, 0, 0, 74, 0], [0, 0, 0, 0, 81, 82, 81, 0], [79, 0, 0, 76, 0, 0, 73, 0], [0, 0, 0, 0, 79, 81, 79, 0], [82, 0, 0, 79, 0, 0, 74, 0], [81, 0, 0, 77, 0, 0, 74, 0], [80, 0, 76, 0, 74, 0, 71, 0], [69, 70, 71, 72, 73, 0, 0, 0]],
  pounce: [[74, 0, 69, 74, 0, 77, 0, 0], [81, 0, 77, 81, 0, 86, 0, 0], [85, 0, 81, 0, 79, 0, 76, 0], [73, 0, 0, 0, 0, 0, 76, 77], [79, 0, 0, 74, 0, 0, 70, 0], [77, 0, 0, 74, 0, 0, 69, 0], [76, 0, 0, 73, 0, 0, 69, 0], [74, 0, 0, 74, 0, 0, 0, 0]],
  sneak: [[66, 0, 69, 0, 72, 0, 74, 0], [0, 0, 72, 74, 72, 0, 69, 0], [67, 0, 70, 0, 74, 0, 76, 0], [0, 0, 74, 76, 74, 0, 70, 0], [72, 0, 0, 76, 0, 0, 79, 0], [81, 0, 0, 77, 0, 0, 72, 0], [80, 0, 77, 0, 74, 0, 70, 0], [69, 0, 73, 0, 76, 0, 79, 0]],
};
const KITCHEN = [
  ['tiptoe', ASKING], ['scamper', ANSWERING], ['strut', BRIDGE], ['scamper', ANSWERING],
  ['tease', ASKING], ['pounce', ANSWERING], ['sneak', BRIDGE], ['scamper', ANSWERING],
].flatMap(([verse, chords]) => VERSES[verse].map((notes, bar) => ({ notes, chord: CHORDS[chords[bar]] })));
// Ten beats of brushes and a run up, while the letters are still under their cover.
const PICKUP = [0, 0, 0, 0, 0, 0, 0, 0, 57, 0, 61, 0, 64, 0, 67, 0, 69, 70, 71, 73];
const LAST_SECONDS = 3;
const pace = (heat) => 60 / (heat === LAST_SECONDS ? 194 : 168);
// For the end everything goes up a tone.
const lift = (heat) => (heat === LAST_SECONDS ? 2 : 0);
const LEAP = 0.6;

// The clock's own tune: two ticks a second, and a step higher every eight seconds. [root, the chord above it] by bar.
const CLOCKWORK = [[45, [69, 72, 76, 81]], [41, [69, 72, 77, 81]], [38, [69, 74, 77, 81]], [40, [68, 74, 76, 80]]];
const CLIMB = [0, 2, 1, 3, 2, 1, 2, 0];
const HALF_BEAT = 0.25;
// The tune for the hill, in G: [the walking bass, the chord on the off-beats].
const PEAKS = {
  G: [[43, 47, 50, 47], [59, 62, 67]], Em: [[40, 43, 47, 43], [59, 64, 67]], Am: [[45, 48, 52, 48], [60, 64, 69]], D7: [[38, 42, 45, 48], [60, 66, 69]],
  E7: [[40, 44, 47, 50], [59, 62, 68]], C: [[36, 40, 43, 40], [60, 64, 67]], Cis: [[37, 40, 43, 46], [61, 64, 70]], A7: [[45, 49, 52, 43], [61, 64, 67]],
};
const RISES = {
  glide: ['G Em Am D7 G E7 Am D7', [[79, 0, 83, 0, 86, 0, 83, 79], [76, 0, 79, 0, 83, 0, 0, 0], [84, 0, 81, 0, 76, 0, 81, 84], [83, 0, 81, 0, 78, 0, 74, 0], [79, 0, 83, 0, 86, 0, 88, 86], [0, 0, 83, 0, 80, 0, 76, 0], [81, 84, 0, 81, 0, 76, 0, 81], [78, 0, 81, 0, 84, 83, 81, 78]]],
  carve: ['C Cis G E7 A7 D7 G D7', [[88, 0, 0, 84, 0, 0, 79, 0], [88, 0, 0, 85, 0, 0, 82, 0], [86, 0, 83, 0, 79, 0, 83, 86], [88, 0, 86, 0, 83, 0, 80, 0], [85, 0, 81, 0, 79, 0, 76, 0], [84, 0, 81, 0, 78, 0, 81, 0], [79, 0, 83, 86, 91, 0, 86, 0], [90, 0, 86, 0, 84, 0, 81, 78]]],
  schuss: ['Em Em Am Am D7 D7 G D7', [[83, 0, 83, 82, 83, 0, 79, 0], [76, 0, 0, 0, 79, 81, 83, 0], [84, 0, 84, 83, 84, 0, 81, 0], [76, 0, 0, 0, 81, 83, 84, 0], [86, 0, 84, 0, 81, 0, 78, 0], [74, 0, 78, 0, 81, 0, 84, 0], [83, 0, 0, 79, 0, 0, 74, 0], [78, 79, 81, 83, 84, 0, 0, 0]]],
};
const HILL = ['glide', 'carve', 'schuss', 'carve'].flatMap((name) => {
  const [chords, verse] = RISES[name];
  return chords.split(' ').map((chord, bar) => ({ notes: verse[bar], chord: PEAKS[chord], isSung: name === 'schuss' }));
});
const HILL_PACE = [60 / 152, 60 / 172];

export function createAudio(ctx = new AudioContext()) {
  const master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
  let music = null;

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

  const clarinet = (note, at, long, gain) => {
    tone({ freq: midi(note), at, long, type: 'triangle', gain, out: music, attack: 0.018 });
    tone({ freq: midi(note), at, long: long * 0.9, type: 'square', gain: gain * 0.2, out: music, attack: 0.025 });
  };
  const chop = (chord, at, gain) => {
    chord.forEach((n, k) => tone({ freq: midi(n), at: at + k * 0.004, long: 0.2, type: 'sawtooth', gain, out: music }));
    hiss({ at, long: 0.03, gain: gain * 1.2, freq: 2400, out: music });
  };

  let tuned = null;
  let warmth = 0;
  let step = 0;
  let loungeAt = 0;
  let nextAt = 0;

  // Both tunes have two steps to a beat, and the second one comes late, which is what makes them swing.
  // Each plays one step and returns how long it lasts.
  function lounge(s, at) {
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
    return BEAT * (s % 2 ? 1 - SWING : SWING);
  }

  function kitchen(s, at) {
    const beat = pace(warmth);
    const up = lift(warmth);
    const isOff = s % 2 === 1;
    const eighth = beat * (isOff ? 1 - LEAP : LEAP);
    const isFull = warmth > 1;
    const inPickup = s < PICKUP.length;
    const now = (inPickup ? s : s - PICKUP.length) % 8;
    if (isOff) {
      if (now % 4 === 3) hiss({ at, long: 0.05, gain: 0.07, freq: 7200, out: music });
    } else hiss({ at, long: now % 4 ? 0.09 : 0.05, gain: now % 4 ? 0.13 : 0.06, freq: 5400, out: music });

    if (inPickup) {
      if (now % 4 === 2) chop(CHORDS.A7[1], at, 0.1);
      if (s >= 8 && s % 4 === 0) bass(45 - (s - 8) / 2, at);
      if (PICKUP[s]) clarinet(PICKUP[s], at, eighth * 1.6, 0.2);
      return eighth;
    }

    const bar = Math.floor((s - PICKUP.length) / 8) % KITCHEN.length;
    const { notes, chord: [walk, strings] } = KITCHEN[bar];
    if (!isOff && (isFull || now % 4 === 0)) bass(walk[now / 2] + up, at);
    if (!isOff && (isFull || now % 4 === 2)) chop(strings.map((n) => n + up), at, now % 4 === 2 ? 0.12 : 0.05);
    const note = notes[now];
    if (note) {
      const rests = notes.slice(now + 1).findIndex(Boolean);
      const long = Math.min(3, rests < 0 ? 8 - now : rests + 1) * beat * 1.1;
      clarinet(note + up, at, long, 0.24);
      if (isFull) vibes(note + up + 12, at, 0.07, music, 0.5);
    }
    return eighth;
  }
  function clockwork(s, at) {
    const i = s % 8;
    const bar = Math.floor(s / 8);
    const lift = Math.min(6, Math.floor(bar / 4));
    const [root, chord] = CLOCKWORK[bar % 4];
    const isLate = warmth > 1;
    if (i % 2 === 0) {
      tone({ freq: i % 4 ? 980 : 1310, at, long: 0.045, type: 'triangle', gain: 0.34, out: music });
      hiss({ at, long: 0.02, gain: 0.12, freq: 4200, out: music });
    } else if (isLate) hiss({ at, long: 0.04, gain: 0.09, freq: 7000, out: music });
    if (isLate || i % 4 === 0 || (bar > 3 && i % 4 === 2)) bass(root + lift + (i % 4 === 2 ? 7 : 0), at);
    const isHeard = isLate || bar > 7 || (bar > 3 ? i % 4 !== 3 : i % 4 === 2);
    if (isHeard) vibes(chord[CLIMB[i]] + lift, at, isLate ? 0.13 : 0.1, music, 0.55);
    if (isLate && i % 2 === 0) chop(chord.slice(0, 3).map((n) => n + lift - 12), at, 0.045);
    return HALF_BEAT;
  }
  // Sleigh bells all the way, and the last run faster and a tone higher.
  function hill(s, at) {
    const beat = HILL_PACE[Math.min(warmth, 1)];
    const up = warmth ? 2 : 0;
    const now = s % 8;
    const { notes, chord: [walk, strings], isSung } = HILL[Math.floor(s / 8) % HILL.length];
    hiss({ at, long: 0.045, gain: now % 2 ? 0.05 : 0.1, freq: 8600, out: music });
    if (now % 4 === 0) tone({ freq: 3150, at, long: 0.05, type: 'triangle', gain: 0.022, out: music });
    if (now % 2 === 0) bass(walk[now / 2] + up, at);
    else chop(strings.map((n) => n + up), at, now % 4 === 3 ? 0.075 : 0.045);
    if (notes[now]) {
      if (isSung) clarinet(notes[now] + up - 12, at, beat * 0.62, 0.2);
      vibes(notes[now] + up, at, isSung ? 0.08 : 0.17, music, 0.55);
    }
    return beat / 2;
  }
  const TUNES = { lounge, nibbles: kitchen, figures: clockwork, blackrun: hill };

  // Another tune starts on a gain of its own, so that what was already lined up of the old one fades with the old gain.
  function tune(name, heat = 0) {
    warmth = heat;
    if (name === tuned) return;
    if (tuned === 'lounge') loungeAt = step;
    tuned = name;
    music?.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    music = ctx.createGain();
    music.gain.value = 0.42;
    music.connect(master);
    // The band in the lounge goes on where it was, and a race always starts from the top.
    step = name === 'lounge' ? loungeAt : 0;
    nextAt = 0;
  }
  tune('lounge');

  // One biscuit on silver.
  const clink = (at, gain) => {
    const freq = 1150 + Math.random() * 700;
    tone({ freq, to: freq * 0.86, at, long: 0.045, type: 'triangle', gain });
    tone({ freq: freq * 2.76, at, long: 0.2, gain: gain * 0.3 });
    hiss({ at, long: 0.025, gain: gain * 0.7, freq: 3600 });
  };

  const sounds = {
    pluck: (i = 0) => vibes(SCALE[Math.max(0, Math.min(i, SCALE.length - 1))], 0, 0.28, master, 0.9),
    stitch: (i = 0) => { hiss({ long: 0.04, gain: 0.14, freq: 4600 }); vibes(SCALE[Math.min(i, SCALE.length - 1)], 0, 0.2, master, 0.8); },
    snip: () => { hiss({ long: 0.05, gain: 0.3, freq: 6500 }); hiss({ at: ctx.currentTime + 0.11, long: 0.07, gain: 0.35, freq: 4200 }); },
    card: () => { hiss({ long: 0.08, gain: 0.7, freq: 2600, to: 5200 }); tone({ freq: 190, to: 120, long: 0.07, gain: 0.4 }); },
    chip: () => { tone({ freq: 2100, long: 0.05, type: 'triangle', gain: 0.34 }); tone({ freq: 3300, at: ctx.currentTime + 0.035, long: 0.06, type: 'triangle', gain: 0.26 }); },
    yes: () => run([70, 74, 77], 0.08, 0.26),
    no: () => { tone({ freq: 196, to: 116, long: 0.42, type: 'triangle', gain: 0.32 }); tone({ freq: 208, to: 123, long: 0.42, type: 'triangle', gain: 0.16 }); },
    thump: () => { tone({ freq: 150, to: 46, long: 0.26, gain: 0.6 }); hiss({ long: 0.09, gain: 0.14, filter: 'lowpass', freq: 900 }); },
    pop: () => tone({ freq: 380, to: 760, long: 0.08, gain: 0.2 }),
    creak: () => { tone({ freq: 170, to: 240, long: 0.42, type: 'sawtooth', gain: 0.09 }); tone({ freq: 176, to: 228, long: 0.42, type: 'sawtooth', gain: 0.08 }); },
    whoosh: () => hiss({ long: 0.4, gain: 0.35, freq: 500, to: 2600 }),
    trap: () => { [46, 47, 52, 58].forEach((n) => tone({ freq: midi(n), long: 1.9, type: 'triangle', gain: 0.24, attack: 0.02 })); tone({ freq: 70, to: 30, long: 1.2, gain: 0.7 }); },
    win: () => run([58, 62, 65, 69, 72, 74, 81], 0.1, 0.28),
    lose: () => run([70, 69, 68, 67, 63], 0.19, 0.24),
    crumb: (left = 0) => tone({ freq: left % 2 ? 330 : 262, to: left % 2 ? 247 : 349, long: 0.055, type: 'triangle', gain: 0.13 }),
    cheers: () => { [79, 84, 91].forEach((n, i) => tone({ freq: midi(n), at: ctx.currentTime + i * 0.05, long: 0.7, type: 'triangle', gain: 0.16 })); hiss({ long: 0.25, gain: 0.08, freq: 7200 }); },
    gulp: () => { tone({ freq: 240, to: 880, long: 0.17, type: 'square', gain: 0.09 }); tone({ freq: 880, to: 160, at: ctx.currentTime + 0.17, long: 0.2, type: 'triangle', gain: 0.26 }); },
    // The points say how long the word was: one more note for each letter more.
    eat: (points = 1) => {
      const t = ctx.currentTime;
      const size = Math.min(FLOURISH.length, Math.round((Math.sqrt(8 * points + 1) - 1) / 2));
      [0, 0.045, 0.1].forEach((late, i) => hiss({ at: t + late, long: 0.09 + size * 0.008, gain: 0.42 - i * 0.08, freq: 1500 + i * 700, to: 900 }));
      tone({ freq: 210, to: 90, long: 0.09, gain: 0.24 });
      FLOURISH.slice(0, size).forEach((n, i) => vibes(n + (tuned === 'nibbles' ? lift(warmth) : 0), t + 0.09 + i * 0.05, 0.18, master, 0.5 + size * 0.05));
    },
    // Fresh biscuits, just after the bite.
    land: (count = 1) => {
      for (let i = 0; i < count; i++) clink(ctx.currentTime + 0.1 + ((i + Math.random() * 0.6) * 0.15) / count, 0.36 / Math.sqrt(count) + 0.1);
    },
    gong: () => { [57, 64, 69, 76].forEach((n, i) => tone({ freq: midi(n), long: 2.4 - i * 0.4, gain: 0.3 - i * 0.05, attack: 0.008 })); tone({ freq: midi(81) * 1.37, long: 0.5, gain: 0.1 }); hiss({ long: 0.16, gain: 0.2, freq: 2400 }); },
    // The hill.
    beep: (left = 1) => { tone({ freq: midi(left > 1 ? 74 : 79), long: 0.22, type: 'triangle', gain: 0.4 }); hiss({ long: 0.03, gain: 0.12, freq: 4000 }); },
    horn: () => [55, 62, 67, 71].forEach((n) => { tone({ freq: midi(n), long: 0.75, type: 'sawtooth', gain: 0.1, attack: 0.03 }); tone({ freq: midi(n + 12) * 1.004, long: 0.6, type: 'triangle', gain: 0.1, attack: 0.03 }); }),
    tumble: () => {
      const t = ctx.currentTime;
      tone({ freq: 170, to: 42, long: 0.3, gain: 0.6 });
      hiss({ long: 0.55, gain: 0.45, filter: 'lowpass', freq: 3200, to: 300 });
      [0.12, 0.34, 0.53].forEach((late, i) => tone({ freq: 520 - i * 90, to: 190 - i * 25, at: t + late, long: 0.16, type: 'triangle', gain: 0.17 - i * 0.03 }));
    },
    rustle: () => [0, 0.06, 0.13].forEach((late, i) => hiss({ at: ctx.currentTime + late, long: 0.12, gain: 0.26 - i * 0.05, freq: 3200 - i * 600, to: 1400 })),
    jump: (i = 0) => { tone({ freq: 330 + i * 18, to: 990 + i * 40, long: 0.42, type: 'triangle', gain: 0.17 }); hiss({ long: 0.3, gain: 0.2, freq: 700, to: 3000 }); },
    landing: () => { tone({ freq: 130, to: 60, long: 0.16, gain: 0.4 }); hiss({ long: 0.22, gain: 0.32, filter: 'lowpass', freq: 2600, to: 500 }); },
    clack: () => { tone({ freq: 820, to: 610, long: 0.05, type: 'triangle', gain: 0.24 }); tone({ freq: 1240, at: ctx.currentTime + 0.03, long: 0.045, type: 'triangle', gain: 0.15 }); },
    bell: (place = 0) => run(place ? [79, 83] : [79, 83, 86, 91], 0.07, place ? 0.2 : 0.28),
    wake: (i = 0) => run([SCALE[4 + i], SCALE[7 + i]], 0.1, 0.28),
  };

  return {
    ctx,
    sounds,
    tune,
    schedule(until) {
      if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
      while (nextAt < until) {
        // The race can begin before the run up to it is over.
        if (tuned === 'nibbles' && warmth && step % 2 === 0) step = Math.max(step, PICKUP.length);
        nextAt += TUNES[tuned](step++, nextAt);
      }
    },
  };
}
