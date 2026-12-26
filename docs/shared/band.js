// The dance band of the club: drums, a bass, chords and a lead, in sixteenths. Sixteen steps make a bar, eight bars a part.
const midi = (n) => 440 * 2 ** ((n - 69) / 12);
const _ = null;
const times = (text, count) => text.repeat(count);
const OCTAVES = [0, _, 12, _, 0, _, 12, _, 0, _, 12, _, 0, _, 12, _];
const FUNK = [0, _, _, 0, _, _, 12, _, 0, _, _, 12, _, 7, 12, _];
const GALLOP = [_, 0, 0, 12, _, 0, 0, 12, _, 0, 0, 12, _, 0, 0, 12];
const CREEP = [0, _, 0, 12, _, 0, 12, _, 0, _, 0, 12, _, 7, 12, _];

const DISCO = { kick: times('x...', 4), clap: '....x.......x...', hat: times('x.xx', 4), open: times('..x.', 4) };
const EASY = { kick: times('x...', 4), clap: '....x.......x...', hat: times('..x.', 4) };
const RACE = { kick: times('x...', 4), snare: '....x.......x..x', hat: times('xxxx', 4), open: times('..x.', 4), bells: times('x.x.', 4) };
const LIFT = { kick: 'x...x...x...x...', clap: '....x.......x...', bells: times('x.x.', 4) };
const TIPTOE = { kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: times('x.x.', 4) };
const CHASE = { kick: times('x...', 4), snare: '....x..x....x...', hat: times('xxxx', 4), open: times('..x.', 4) };

// A part: which chords, what the drums, bass and chords do, and the lead, bar by bar. A nought lets the note before it ring.
const part = (chords, { drums, bass, stabs, lead, arp = false, build = false }) => chords.split(' ').map((chord, bar) => ({ chord, drums, bass, stabs, arp, build, lead: lead?.[bar % lead.length], bar }));

// ---- between games, and quieter under them: disco in G minor ----

const HOOK = [
  [79, 0, 0, 79, 0, 0, 77, 0, 79, 0, 0, 82, 0, 0, 79, 0], [77, 0, 0, 77, 0, 0, 74, 0, 77, 0, 0, 81, 0, 0, 77, 0],
  [74, 0, 0, 74, 0, 0, 72, 0, 74, 0, 77, 0, 79, 0, 0, 0], [82, 0, 81, 0, 79, 0, 77, 0, 74, 0, 0, 0, 0, 0, 72, 74],
  [79, 0, 0, 79, 0, 0, 77, 0, 79, 0, 0, 82, 0, 0, 79, 0], [81, 0, 0, 81, 0, 0, 79, 0, 81, 0, 0, 84, 0, 0, 81, 0],
  [81, 0, 0, 81, 0, 0, 78, 0, 81, 0, 0, 84, 0, 0, 78, 0], [79, 0, 0, 0, 0, 0, 0, 0, 0, 0, 74, 0, 77, 0, 78, 0],
];
const RIFF = [
  [67, 0, 70, 0, 0, 72, 0, 73, 0, 74, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 77, 0, 74, 0, 72, 0, 70, 0, 67, 0, 0, 0],
  [67, 0, 70, 0, 0, 72, 0, 73, 0, 76, 0, 0, 0, 0, 0, 0], [75, 0, 0, 75, 0, 74, 0, 70, 0, 0, 74, 0, 75, 0, 0, 0],
];
const CLUB = {
  chords: { Gm: [43, [58, 62, 65, 67]], C9: [36, [58, 62, 64, 67]], Eb: [39, [55, 58, 62, 67]], F: [41, [57, 60, 65, 69]], Bb: [38, [58, 62, 65, 70]], D7: [42, [57, 60, 62, 66]] },
  parts: [
    part('Eb F Gm Bb Eb F D7 Gm', { drums: DISCO, bass: OCTAVES, stabs: 'x..x..x...x..x..', lead: HOOK }),
    part('Gm Gm C9 Eb Gm Gm C9 Eb', { drums: DISCO, bass: FUNK, stabs: '..x...x...x...x.', lead: RIFF }),
    part('Eb F Gm Bb Eb F D7 D7', { drums: EASY, bass: OCTAVES, stabs: 'x.......x.......', arp: true, build: true }),
    part('Eb F Gm Bb Eb F D7 Gm', { drums: DISCO, bass: OCTAVES, stabs: 'x..x..x...x..x..', lead: HOOK, arp: true }),
  ],
  voice: 'brass', swing: 0.55, beats: [124, 116], up: [0, 0],
};

// ---- the sled race: as fast as it gets, in E minor ----

const CHORUS = [
  [83, 0, 0, 83, 0, 0, 81, 0, 79, 0, 81, 0, 83, 0, 0, 0], [81, 0, 0, 81, 0, 0, 79, 0, 78, 0, 79, 0, 81, 0, 0, 0],
  [86, 0, 0, 86, 0, 0, 83, 0, 81, 0, 83, 0, 86, 0, 0, 0], [88, 0, 0, 86, 0, 0, 83, 0, 79, 0, 0, 0, 81, 0, 83, 0],
  [84, 0, 0, 84, 0, 0, 83, 0, 79, 0, 83, 0, 84, 0, 0, 0], [86, 0, 0, 86, 0, 0, 84, 0, 81, 0, 84, 0, 86, 0, 0, 0],
  [88, 0, 86, 0, 83, 0, 86, 0, 88, 0, 0, 91, 0, 0, 88, 0], [87, 0, 0, 87, 0, 0, 90, 0, 87, 0, 83, 0, 81, 0, 78, 0],
];
const VERSE = [
  [76, 0, 76, 79, 0, 76, 0, 74, 76, 0, 0, 71, 0, 74, 0, 0], [76, 0, 76, 79, 0, 81, 0, 82, 83, 0, 0, 81, 0, 79, 0, 0],
  [79, 0, 79, 84, 0, 79, 0, 76, 79, 0, 0, 76, 0, 79, 0, 0], [81, 0, 81, 86, 0, 81, 0, 78, 81, 0, 0, 78, 0, 74, 0, 0],
  [76, 0, 76, 79, 0, 76, 0, 74, 76, 0, 0, 71, 0, 74, 0, 0], [76, 0, 76, 79, 0, 81, 0, 82, 83, 0, 0, 81, 0, 79, 0, 0],
  [84, 0, 81, 0, 76, 0, 81, 0, 84, 0, 0, 83, 0, 81, 0, 0], [83, 0, 0, 83, 0, 0, 87, 0, 90, 0, 87, 0, 83, 0, 81, 0],
];
const SOAR = [
  [88, 0, 0, 0, 0, 0, 0, 0, 84, 0, 0, 0, 0, 0, 0, 0], [86, 0, 0, 0, 0, 0, 0, 0, 81, 0, 0, 0, 0, 0, 0, 0],
  [86, 0, 0, 0, 0, 0, 0, 0, 83, 0, 0, 0, 0, 0, 0, 0], [84, 0, 0, 0, 0, 0, 0, 0, 79, 0, 0, 0, 0, 0, 0, 0],
  [81, 0, 0, 0, 0, 0, 0, 0, 84, 0, 0, 0, 0, 0, 0, 0], [87, 0, 0, 0, 0, 0, 0, 0, 83, 0, 0, 0, 0, 0, 0, 0],
  [88, 0, 0, 0, 86, 0, 0, 0, 83, 0, 0, 0, 79, 0, 0, 0], [78, 0, 81, 0, 83, 0, 87, 0, 90, 0, 87, 0, 90, 0, 93, 0],
];
const PEAKS = {
  C: [36, [60, 64, 67, 71]], D: [38, [57, 62, 66, 69]], Bm: [35, [59, 62, 66, 69]], Em: [40, [59, 64, 67, 71]],
  G: [43, [59, 62, 67, 71]], B7: [35, [57, 63, 66, 71]], Am: [45, [57, 60, 64, 69]], Fis: [42, [57, 60, 64, 66]],
};
const DOWNHILL = {
  chords: PEAKS,
  parts: [
    part('C D Bm Em C D G B7', { drums: RACE, bass: GALLOP, stabs: '..x...x...x...x.', lead: CHORUS }),
    part('Em Em C D Em Em Am B7', { drums: RACE, bass: GALLOP, stabs: 'x.....x.....x...', lead: VERSE }),
    part('Am D G C Fis B7 Em B7', { drums: RACE, bass: GALLOP, stabs: '..x...x...x...x.', lead: SOAR, arp: true }),
    part('C D Bm Em C D G B7', { drums: RACE, bass: GALLOP, stabs: '..x...x...x...x.', lead: CHORUS, arp: true }),
  ],
  voice: 'super', swing: 0.5, beats: [160, 160, 172], up: [0, 0, 2],
  // The second run starts with another part.
  from: [0, 1, 0],
};
// Up on the lift and at the gate. The drums roll while the last seconds are counted.
const SLOPE = {
  chords: PEAKS,
  parts: [part('Em C D Em Em C D B7', { drums: LIFT, bass: OCTAVES, stabs: 'x.....x.....x...', arp: true })],
  voice: 'super', swing: 0.5, beats: [160, 160], up: [0, 0], rolls: true,
};

// ---- ghosts after hours: a chase in A minor, and everything goes up when it is the ghosts that run ----

const PROWL = [
  [69, 0, 72, 0, 76, 0, 75, 76, 0, 0, 72, 0, 69, 0, 0, 0], [69, 0, 72, 0, 76, 0, 75, 76, 0, 0, 81, 0, 79, 0, 76, 0],
  [77, 0, 0, 77, 0, 0, 76, 0, 77, 0, 72, 0, 69, 0, 0, 0], [76, 0, 0, 76, 0, 0, 74, 0, 71, 0, 68, 0, 71, 0, 74, 0],
  [69, 0, 72, 0, 76, 0, 75, 76, 0, 0, 72, 0, 69, 0, 0, 0], [69, 0, 72, 0, 76, 0, 75, 76, 0, 0, 81, 0, 79, 0, 76, 0],
  [77, 0, 74, 0, 77, 0, 81, 0, 0, 0, 77, 0, 74, 0, 0, 0], [76, 0, 75, 0, 76, 0, 80, 0, 83, 0, 80, 0, 76, 0, 74, 0],
];
const DASH = [
  [86, 0, 0, 84, 0, 0, 81, 0, 77, 0, 0, 0, 81, 0, 0, 0], [84, 0, 0, 81, 0, 0, 76, 0, 72, 0, 0, 0, 76, 0, 0, 0],
  [83, 0, 0, 80, 0, 0, 76, 0, 74, 0, 76, 0, 80, 0, 83, 0], [81, 0, 0, 0, 0, 0, 76, 0, 81, 0, 83, 0, 84, 0, 0, 0],
  [86, 0, 86, 0, 0, 84, 0, 81, 0, 0, 77, 0, 81, 0, 0, 0], [84, 0, 84, 0, 0, 81, 0, 76, 0, 0, 72, 0, 76, 0, 0, 0],
  [83, 0, 0, 81, 0, 0, 78, 0, 75, 0, 78, 0, 81, 0, 0, 0], [80, 0, 83, 0, 86, 0, 83, 0, 80, 0, 76, 0, 0, 0, 0, 0],
];
const HAUNT = {
  chords: { Am: [45, [57, 60, 64, 69]], F: [41, [57, 60, 65, 69]], E7: [40, [56, 59, 62, 68]], Dm: [38, [57, 62, 65, 69]], B7: [35, [57, 63, 66, 71]] },
  parts: [
    part('Am Am F E7 Am Am Dm E7', { drums: TIPTOE, bass: CREEP, stabs: '......x.......x.', lead: PROWL }),
    part('Dm Am E7 Am Dm Am B7 E7', { drums: CHASE, bass: CREEP, stabs: '..x...x...x...x.', lead: DASH }),
    part('Am F Dm E7 Am F Dm E7', { drums: CHASE, bass: OCTAVES, stabs: 'x..x..x...x..x..', arp: true }),
  ],
  voice: 'chip', swing: 0.5, beats: [138, 154], up: [0, 3], arps: [false, true],
};

const SONGS = { lounge: CLUB, slope: SLOPE, blackrun: DOWNHILL, afterhours: HAUNT };
const STEPS = 16;
const ARP = [0, 1, 2, 3, 2, 1];

// bus() gives where to play to at this moment: straight to the music, or to what makes room for each beat of the drum.
export function createBand(ctx, { tone, hiss, bus }) {
  let rolling = 0;

  const straight = () => bus().music;
  function voice(notes, at, long, { gain, wave = 'sawtooth', wide = 0.006, bright, dark = bright / 4, attack = 0.005, out }) {
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    filter.type = 'lowpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(bright, at);
    filter.frequency.exponentialRampToValueAtTime(dark, at + long);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain, at + attack);
    env.gain.setValueAtTime(gain, at + Math.max(attack, long * 0.55));
    env.gain.exponentialRampToValueAtTime(0.0001, at + long);
    filter.connect(env).connect(out);
    for (const note of notes) {
      for (const bend of wide ? [1 - wide, 1 + wide] : [1]) {
        const osc = ctx.createOscillator();
        osc.type = wave;
        osc.frequency.setValueAtTime(midi(note) * bend, at);
        osc.connect(filter);
        osc.start(at);
        osc.stop(at + long + 0.02);
      }
    }
  }

  const drum = {
    kick(at, gain = 1) {
      const { pump, music } = bus();
      tone({ freq: 165, to: 46, at, long: 0.24, gain: 0.95 * gain, attack: 0.002, out: music });
      hiss({ at, long: 0.012, gain: 0.25 * gain, freq: 3500, out: music });
      pump.gain.setValueAtTime(0.4, at);
      pump.gain.linearRampToValueAtTime(1, at + 0.2);
    },
    snare(at, gain = 1) {
      tone({ freq: 240, to: 150, at, long: 0.12, type: 'triangle', gain: 0.34 * gain, out: straight() });
      hiss({ at, long: 0.16, gain: 0.5 * gain, filter: 'highpass', freq: 1700, out: straight() });
    },
    clap(at, gain = 1) {
      [0, 0.011, 0.024].forEach((late, i) => hiss({ at: at + late, long: i === 2 ? 0.17 : 0.02, gain: 0.62 * gain, freq: 1500, out: straight() }));
    },
    hat: (at, gain = 1) => hiss({ at, long: 0.035, gain: 0.17 * gain, filter: 'highpass', freq: 8200, out: straight() }),
    open: (at) => hiss({ at, long: 0.14, gain: 0.22, filter: 'highpass', freq: 7200, out: straight() }),
    bells(at, gain = 1) {
      hiss({ at, long: 0.05, gain: 0.09 * gain, freq: 9000, out: straight() });
      tone({ freq: 3150, at, long: 0.06, type: 'triangle', gain: 0.035 * gain, out: straight() });
    },
    crash: (at) => hiss({ at, long: 1.3, gain: 0.32, filter: 'highpass', freq: 4800, out: straight() }),
  };

  const LEADS = {
    brass: (note, at, long, gain) => voice([note], at, long, { gain: 0.29 * gain, bright: 4200, dark: 1500, attack: 0.012, out: bus().music }),
    super: (note, at, long, gain) => {
      voice([note], at, long, { gain: 0.22 * gain, wide: 0.009, bright: 6500, dark: 2600, out: bus().music });
      voice([note - 12], at, long, { gain: 0.1 * gain, wave: 'square', wide: 0.003, bright: 3200, out: bus().music });
    },
    chip: (note, at, long, gain) => voice([note], at, long, { gain: 0.18 * gain, wave: 'square', wide: 0.002, bright: 5200, dark: 3000, attack: 0.002, out: bus().music }),
  };

  // Plays one sixteenth and says how long it lasts.
  function play(song, s, at, heat) {
    const { chords, parts, voice: singer, swing, beats, up, arps, from, rolls } = song;
    const step = 15 / beats[heat];
    const long = step * 2 * (s % 2 ? 1 - swing : swing);
    const i = s % STEPS;
    const count = Math.floor(s / STEPS) + (from?.[heat] ?? 0) * 8;
    const { chord, drums, bass, stabs, lead, arp, build, bar } = parts[Math.floor(count / 8) % parts.length][count % 8];
    const [root, notes] = chords[chord];
    const lift = up[heat];
    const isUnder = song === CLUB && heat === 1;
    const isRoll = (build && bar === 7) || (rolls && heat === 1);
    rolling = isRoll ? rolling + 1 : 0;

    for (const [name, line] of Object.entries(isUnder ? EASY : drums)) if (line[i] === 'x' && !(isRoll && name !== 'kick' && name !== 'bells')) drum[name](at, name === 'hat' && i % 4 ? 0.6 : 1);
    if (isRoll) drum.snare(at, Math.min(0.75, 0.15 + rolling * 0.02) * (i % 4 ? 0.7 : 1));
    if (bar === 7 && i > 11 && !isRoll && !isUnder) drum.snare(at, 0.4 + (i - 12) * 0.12);
    if (bar === 0 && i === 0 && !rolls && !isUnder) drum.crash(at);

    if (bass[i] !== _) voice([root + lift + bass[i]], at, step * (bass[i + 1] === _ ? 1.8 : 1), { gain: 0.42, wide: 0.003, bright: isUnder ? 520 : 1100, dark: 160, out: bus().pump });
    if (stabs[i] === 'x') voice(notes.map((n) => n + lift), at, step * 1.9, { gain: isUnder ? 0.045 : 0.07, bright: isUnder ? 1400 : 3400, dark: 700, out: bus().pump });
    if (arp || arps?.[heat]) voice([notes[ARP[s % ARP.length]] + 12 + lift], at, step * 0.9, { gain: isUnder ? 0.025 : 0.05, wave: 'square', wide: 0, bright: 3600, out: bus().pump });

    if (lead?.[i] && !isUnder) {
      const rests = lead.slice(i + 1).findIndex(Boolean);
      const rings = Math.min(7, rests < 0 ? STEPS - i : rests + 1) * step * 0.95;
      LEADS[singer](lead[i] + lift, at, rings, 1);
      // An echo, a little later.
      LEADS[singer](lead[i] + lift, at + step * 3, Math.min(rings, step * 2), 0.28);
    }
    return long;
  }

  return Object.fromEntries(Object.entries(SONGS).map(([name, song]) => [name, (s, at, heat) => play(song, s, at, Math.min(heat, song.beats.length - 1))]));
}
