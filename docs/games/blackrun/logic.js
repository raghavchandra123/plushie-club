import { mulberry32, shuffle } from '../../shared/rng.js';
import { winTitle } from '../../shared/winners.js';
import { HALF, LENGTH, RAMP, ROUND, SLED, createHill, isHit, isOnIce } from './hill.js';

export const RUNS = 3;
export const GATE_S = 3.6;
// Before the first run there is time to turn the phone.
export const FIRST_GATE_S = 5.6;
export const SAFE_S = 1.6;
export const TUMBLE_S = 1;
export const AIR_S = 0.8;
// A phone that holds says so again and again. If it falls silent for so long, the thumb is off.
export const SILENT_S = 1.2;
// A thumb's message takes a while to arrive. Up to so late, in seconds, it counts from when it was sent.
export const LATE_S = 0.35;
// A mirror looks back from a glimpse, which is late itself, and so every sled's way is kept for longer than that.
const KEPT_S = 1.2;
export const EDGE = HALF - 0.6;
export const HOME_S = 6.5;
// So long after a run its points are added, and after the last they line up by all their points.
export const COUNTED_S = 2.6;
const WAIT_S = 11;
const COMPANY = 2;
const STEP = 1 / 60;
const MOMENT = 1e-4;
const LONGEST_TICK = 0.25;
const SEEDS = 1e6;
// What a glimpse says of each sled, in this order.
const SEEN = ['heard', 'away', 'x', 's', 'v', 'vx', 'want', 'tuck', 'said', 'tumble', 'safe', 'air', 'bumped', 'draft', 'pull', 'roll', 'time', 'place', 'rank', 'won'];

const PACE = { upright: 8, tucked: 11 };
const GAIN = { up: 0.95, down: 2.2 };
// How fast a sled can move sideways, and how quickly it gets there.
const STEER = { upright: [7.6, 55], tucked: [1.1, 9], ice: [2, 6], air: [2.8, 9] };
const ICE = 0.7;
// Even the slowest sled gets over the log.
const AIR_PACE = 11.5;
const LEAP = 10.5;
const POWDER = 0.65;
const DRAFT = { gain: 0.9, near: 1.3, far: 7, wide: 1.1 };
const PULL = { from: 9.5, full: 17, gain: 1.5, far: 6 };
// Whoever tumbles far behind the first does not lie there, but rolls after the others.
const ROLL = { from: 11, by: 1.6, most: 17 };
const BRUSH = 0.6;
const BUMP = { wide: 1.5, long: 1.3, force: 5, again: 0.7 };
const BRAKE = 1.6;
// They stop like geese in the sky: the first in front, and the others by turns to the left and the right behind.
const LINE_UP = { from: 13, behind: 1.25, beside: 2.1, quick: 2.4 };
const APART = 2.1;
const PLACES_EVERY = 0.4;

const near = (value, target, most) => (Math.abs(target - value) <= most ? target : value + Math.sign(target - value) * most);
const lessen = (seconds, dt) => Math.max(0, seconds - dt);
const shorten = (all) => JSON.parse(JSON.stringify(all, (_, value) => (typeof value === 'number' ? Math.round(value * 1e5) / 1e5 : value)));
const snapshot = ({ x, s, v, vx, want, tuck, tumble, safe, air, draft, pull, roll }, ran) => ({ x, s, v, vx, want, tuck, tumble, safe, air, draft, pull, roll, ran });

// What a mirror remembers of a sled, so long before a glimpse of it. If only one of the two knows of a fall, the glimpse is right.
function agree(one, sled, ago) {
  const down = sled.tumble ? sled.tumble + ago : sled.safe + ago - SAFE_S;
  const tumble = down > 0 && down <= TUMBLE_S ? down : 0;
  return Boolean(tumble) === Boolean(one.tumble) ? one : { ...snapshot(sled, one.ran), tumble, x: sled.x - sled.vx * ago, s: sled.s - sled.v * ago };
}

export class Game {
  constructor({ players, plushies, rng, keepsake }) {
    this.players = players;
    this.plushies = plushies;
    this.last = keepsake ?? { wins: {} };
    this.events = [];
    this.over = false;
    this.result = null;
    this.keepsake = null;
    this.spare = 0;
    this.state = {
      seed: Math.floor(rng() * SEEDS),
      alone: false,
      points: players.map(() => 0),
      sleds: players.map(() => ({ heard: 0, away: false })),
    };
    this.line(0);
  }

  // Everybody at the top of a new hill. Its seed says where, so that every phone knows it at the same moment.
  line(run) {
    const { state, players } = this;
    const gates = shuffle(players.map((_, i) => (i - (players.length - 1) / 2) * APART), mulberry32(state.seed + run));
    state.sleds.forEach((sled, seat) => Object.assign(sled, {
      x: gates[seat], s: 0, v: 0, vx: 0, want: gates[seat], tuck: false, said: 0, tumble: 0, safe: 0, air: 0, bumped: 0, draft: false, pull: 0, roll: 0, time: null, place: null, rank: null, won: 0,
    }));
    Object.assign(state, { run, phase: 'gate', isFinal: false, timer: run ? GATE_S : FIRST_GATE_S, ran: 0, first: null, order: players.map((_, seat) => seat), ordered: 0 });
    this.survey();
  }

  // The hill before this one is kept, because a glimpse of it may still be on its way.
  survey() {
    const { seed, run } = this.state;
    const known = [this.hill, this.former].find((hill) => hill?.seed === seed && hill.run === run) ?? createHill(seed, run);
    if (known !== this.hill) [this.former, this.hill] = [this.hill, known];
    this.past = this.players.map(() => []);
  }

  act(playerId, msg) {
    const seat = this.players.indexOf(playerId);
    const sled = this.state.sleds[seat];
    if (!sled || msg.do !== 'ride' || !Number.isFinite(msg.x) || !Number.isFinite(msg.n) || !(msg.n > sled.heard)) return;
    const said = { want: Math.max(-1, Math.min(1, msg.x)) * EDGE, tuck: msg.tuck === true, heard: msg.n, said: 0 };
    const isSame = said.want === sled.want && said.tuck === sled.tuck;
    const late = Math.min(LATE_S, (this.clock - msg.n) / 1000);
    if (!isSame && late > STEP && this.state.phase === 'run' && !sled.away && sled.time === null) this.goBack(sled, seat, said, late);
    else Object.assign(sled, said);
  }

  // Takes the sled back to when the thumb moved, and rides from there again. That may undo a crash, but never makes one.
  goBack(sled, seat, said, late) {
    const past = this.past[seat];
    const since = this.state.ran + this.spare - late;
    const from = past.findLastIndex((one) => one.ran <= since + MOMENT);
    if (from < 0) return void Object.assign(sled, said);
    const { ran, ...then } = past[from];
    const again = { ...sled, ...then, ...said };
    const kept = past.slice(0, from + 1);
    let fell = false;
    for (let at = ran; at < this.state.ran - STEP / 2; at += STEP) {
      fell ||= this.glide(again, STEP).bumps === 'crash';
      kept.push(snapshot(again, at + STEP));
    }
    if (fell || again.s >= LENGTH) return void Object.assign(sled, said);
    Object.assign(sled, again);
    this.past[seat] = kept;
  }

  // Fewer than two people is no company, so then everything waits. Otherwise the race goes on without whoever is gone.
  roll(here) {
    const { state } = this;
    const others = (seat) => state.sleds.filter((sled, i) => i !== seat && !sled.away && sled.time === null);
    state.sleds.forEach((sled, seat) => {
      const away = !here.includes(this.players[seat]);
      if (sled.away && !away && state.phase === 'run' && sled.time === null) {
        const company = others(seat).map((one) => one.s);
        Object.assign(sled, { s: company.length ? Math.max(sled.s, Math.min(...company)) : sled.s, v: PACE.upright, vx: 0, want: sled.x, tuck: false, tumble: 0, air: 0, safe: SAFE_S });
        this.past[seat] = [];
      }
      sled.away = away;
    });
    const alone = here.length < COMPANY;
    if (state.alone && !alone && state.phase === 'run') Object.assign(state, { phase: 'gate', timer: GATE_S });
    state.alone = alone;
  }

  tick(now, here) {
    const seconds = Math.min(LONGEST_TICK, Math.max(0, now - (this.clock ?? now)) / 1000);
    this.clock = now;
    this.roll(here);
    if (this.state.alone) return;
    this.spare += seconds;
    while (this.spare >= STEP - 1e-9 && !this.over) {
      this.spare -= STEP;
      this.step();
    }
  }

  step() {
    const { state } = this;
    if (state.phase === 'run') return this.race();
    state.timer -= STEP;
    if (state.phase === 'home') {
      if (state.run + 1 === RUNS && !state.isFinal && state.timer < HOME_S - COUNTED_S) this.lineUp();
      state.sleds.forEach((sled) => { if (sled.time !== null) this.runOut(sled); });
    }
    if (state.timer > 0) return;
    if (state.phase === 'gate') {
      state.phase = 'run';
      this.events.push({ type: 'go' });
    } else if (state.run + 1 < RUNS) this.line(state.run + 1);
    else this.finish();
  }

  race() {
    const { state } = this;
    state.ran += STEP;
    this.help();
    state.sleds.forEach((sled, seat) => {
      if (sled.away) return;
      if (sled.time !== null) return this.runOut(sled);
      sled.said += STEP;
      if (sled.said > SILENT_S) sled.tuck = false;
      const before = sled.s;
      const { bumps, jump, land } = this.glide(sled, STEP);
      if (bumps) this.events.push({ type: bumps, seat });
      if (jump) this.events.push({ type: 'jump', seat });
      if (land) this.events.push({ type: 'land', seat });
      this.past[seat].push(snapshot(sled, state.ran));
      if (this.past[seat].length > KEPT_S / STEP) this.past[seat].shift();
      if (sled.s >= LENGTH) this.arrive(sled, seat, before);
    });
    this.jostle();
    this.rank();
    const under = state.sleds.filter((sled) => !sled.away && sled.time === null);
    if (!under.length || (state.first !== null && state.ran - state.first > WAIT_S)) this.score();
  }

  // One step of one sled down the hill, which nobody else has a part in.
  glide(sled, dt) {
    const { things } = this.hill;
    const out = {};
    const close = things.filter((thing) => Math.abs(thing.s - sled.s) < 8);
    const isIcy = !sled.air && close.some((thing) => isOnIce(thing, sled.x, sled.s));
    if (sled.tumble) {
      sled.tumble = lessen(sled.tumble, dt);
      sled.v += (sled.roll - sled.v) * 5 * dt;
      sled.vx += (0 - sled.vx) * 5 * dt;
      if (!sled.tumble) Object.assign(sled, { safe: SAFE_S, v: Math.max(3, Math.min(sled.v, PACE.tucked)) });
    } else {
      const tucked = sled.tuck && !sled.air;
      const [most, grip] = STEER[sled.air ? 'air' : isIcy ? 'ice' : tucked ? 'tucked' : 'upright'];
      const wish = Math.max(-most, Math.min(most, (sled.want - sled.x) * 7));
      sled.vx = near(sled.vx, wish, grip * dt);
      let pace = (sled.tuck ? PACE.tucked : PACE.upright) + (sled.draft ? DRAFT.gain : 0) + sled.pull + (isIcy ? ICE : 0);
      if (sled.air) pace = Math.max(pace, AIR_PACE);
      if (Math.abs(sled.x) > HALF - SLED - 0.05) pace *= POWDER;
      sled.v += (pace - sled.v) * (pace > sled.v ? GAIN.up : GAIN.down) * dt;
    }
    sled.safe = sled.tumble ? 0 : lessen(sled.safe, dt);
    sled.x = Math.max(-HALF + SLED, Math.min(HALF - SLED, sled.x + sled.vx * dt));
    sled.s = Math.max(0, sled.s + sled.v * dt);
    if (sled.air) {
      sled.air = lessen(sled.air, dt);
      if (!sled.air) out.land = true;
    } else if (!sled.tumble) {
      const ramp = close.find((thing) => thing.kind === 'ramp' && Math.abs(thing.x - sled.x) < RAMP + 0.2 && sled.s >= thing.s && sled.s - sled.v * dt < thing.s);
      if (ramp) {
        Object.assign(sled, { air: AIR_S, v: Math.max(sled.v, LEAP) });
        out.jump = true;
      } else if (!sled.safe) out.bumps = this.meet(sled, close);
    }
    return out;
  }

  meet(sled, close) {
    const thing = close.find((one) => isHit(one, sled.x, sled.s));
    if (!thing) return undefined;
    const off = sled.x - thing.x;
    const side = Math.sign(off || (sled.x > 0 ? -1 : 1));
    const isSide = thing.kind === 'log' ? Math.abs(off) > thing.l : Math.abs(off) > (ROUND[thing.kind] + SLED) * BRUSH;
    if (isSide && !sled.tuck) {
      Object.assign(sled, { v: sled.v * 0.6, vx: side * 5, safe: 0.5 });
      return 'brush';
    }
    Object.assign(sled, { tumble: TUMBLE_S, safe: 0, v: -4, vx: side * 3 });
    return 'crash';
  }

  // Whoever is behind somebody rides in their wake, and whoever is far behind gets a tow, so that nobody drops out of the picture.
  help() {
    const { sleds } = this.state;
    const racing = sleds.filter((sled) => !sled.away && sled.time === null);
    const lead = Math.max(...racing.map((sled) => sled.s));
    for (const sled of racing) {
      const gap = lead - sled.s;
      sled.pull = PULL.gain * Math.max(0, Math.min(1, (gap - PULL.from) / (PULL.full - PULL.from))) + Math.max(0, Math.min(1, (gap - PULL.full) / 6)) * PULL.far;
      sled.roll = Math.max(0, Math.min(ROLL.most, (gap - ROLL.from) * ROLL.by));
      sled.draft = !sled.tumble && racing.some((one) => one.s - sled.s > DRAFT.near && one.s - sled.s < DRAFT.far && Math.abs(one.x - sled.x) < DRAFT.wide && !one.tumble);
    }
  }

  jostle() {
    const { sleds } = this.state;
    for (const sled of sleds) sled.bumped = lessen(sled.bumped, STEP);
    const isSolid = (sled) => !sled.away && sled.time === null && !sled.air && !sled.tumble && !sled.safe;
    for (let a = 0; a < sleds.length; a++) {
      for (let b = a + 1; b < sleds.length; b++) {
        const [one, two] = [sleds[a], sleds[b]];
        if (!isSolid(one) || !isSolid(two) || Math.abs(one.s - two.s) > BUMP.long || Math.abs(one.x - two.x) > BUMP.wide) continue;
        const side = Math.sign(one.x - two.x) || (a % 2 ? 1 : -1);
        const by = Math.min(BUMP.force * STEP, (BUMP.wide - Math.abs(one.x - two.x)) / 2);
        one.x = Math.max(-HALF + SLED, Math.min(HALF - SLED, one.x + side * by));
        two.x = Math.max(-HALF + SLED, Math.min(HALF - SLED, two.x - side * by));
        if (!one.bumped && !two.bumped) this.events.push({ type: 'bump', seat: a, other: b });
        one.bumped = two.bumped = BUMP.again;
      }
    }
  }

  arrive(sled, seat, before) {
    const { state } = this;
    sled.time = state.ran - STEP * ((sled.s - LENGTH) / Math.max(1e-6, sled.s - before));
    Object.assign(sled, { tumble: 0, safe: 0, air: 0, draft: false, pull: 0, tuck: false });
    state.first ??= state.ran;
    sled.place = state.sleds.filter((one) => one.time !== null).length - 1;
    sled.rank = sled.place;
    this.events.push({ type: 'home', seat, place: sled.place });
  }

  runOut(sled) {
    const row = Math.ceil(sled.place / 2);
    const stop = { x: (sled.place % 2 ? 1 : -1) * row * LINE_UP.beside, s: LENGTH + LINE_UP.from - row * LINE_UP.behind };
    sled.v = this.state.isFinal ? (stop.s - sled.s) * LINE_UP.quick : Math.max(0, Math.min(sled.v, (stop.s - sled.s) * BRAKE));
    sled.vx = near(sled.vx, (stop.x - sled.x) * LINE_UP.quick, STEER.upright[1] * STEP);
    sled.s += sled.v * STEP;
    sled.x += sled.vx * STEP;
  }

  // The order of the race. It is looked at now and then only, so that two who are level do not swap all the time.
  rank() {
    const { state } = this;
    state.ordered -= STEP;
    if (state.ordered > 0) return;
    state.ordered = PLACES_EVERY;
    state.order = this.standing();
  }

  standing() {
    const { sleds } = this.state;
    const rank = (sled) => (sled.time !== null ? [0, sled.time] : sled.away ? [2, 0] : [1, -sled.s]);
    return sleds.map((_, seat) => seat).sort((a, b) => {
      const [[one, by], [two, than]] = [rank(sleds[a]), rank(sleds[b])];
      return one - two || by - than;
    });
  }

  score() {
    const { state, players } = this;
    state.order = this.standing();
    state.order.forEach((seat, place) => {
      const sled = state.sleds[seat];
      Object.assign(sled, { place, rank: place, won: sled.away && sled.time === null ? 0 : players.length - place, tuck: false });
      state.points[seat] += sled.won;
    });
    Object.assign(state, { phase: 'home', timer: HOME_S });
    this.events.push({ type: 'home-all' });
  }

  lineUp() {
    const { state } = this;
    const { points, sleds } = state;
    state.isFinal = true;
    sleds.map((_, seat) => seat).sort((a, b) => points[b] - points[a] || sleds[a].place - sleds[b].place).forEach((seat, place) => {
      Object.assign(sleds[seat], { place, rank: points.filter((sum) => sum > points[seat]).length });
    });
  }

  finish() {
    const { points } = this.state;
    const most = Math.max(...points);
    const winners = points.flatMap((sum, seat) => (sum === most ? [seat] : []));
    const plushies = winners.map((seat) => this.plushies[seat]);
    const wins = { ...this.last.wins };
    for (const id of plushies) wins[id] = (wins[id] ?? 0) + 1;
    this.over = true;
    this.result = {
      winners: winners.map((seat) => this.players[seat]),
      title: winTitle(plushies),
      note: `${most} points${winners[1] === undefined ? '' : ' each'}`,
    };
    this.keepsake = { wins };
  }

  // Goes to the phones over the network, so it holds only what changes now and then. The TV reads the rest directly.
  publicState() {
    const { phase, run, alone, points, order, sleds, isFinal } = this.state;
    return {
      phase, run, alone, points, order, isFinal,
      rank: sleds.map((sled) => sled.rank),
      is: sleds.map((sled) => (sled.away ? 'away' : sled.time !== null ? 'home' : sled.tumble ? 'down' : sled.safe > 0.5 ? 'safe' : 'up')),
      won: sleds.map((sled) => sled.won),
    };
  }

  // Where the thumb is to begin.
  privateState(playerId) {
    if (this.state.phase !== 'gate') return {};
    return { x: Math.round((this.state.sleds[this.players.indexOf(playerId)].want / EDGE) * 1000) / 1000 };
  }

  // Everything that moves, for the phones that show it without a TV. What was sent since is acted again by the mirror there.
  glimpse() {
    return shorten({ ...this.state, spare: this.spare, sleds: this.state.sleds.map((sled) => SEEN.map((name) => sled[name])) });
  }

  take({ spare, sleds, ...rest }, at) {
    const { state, hill } = this;
    Object.assign(state, rest);
    state.sleds.forEach((sled, seat) => SEEN.forEach((name, i) => { sled[name] = sleds[seat][i]; }));
    Object.assign(this, { clock: at, spare, over: false, result: null });
    if (hill.seed !== state.seed || hill.run !== state.run) this.survey();
    else this.past = this.past.map((past, seat) => past.filter(({ ran }) => ran < state.ran + MOMENT).map((one) => agree(one, state.sleds[seat], state.ran - one.ran)));
  }

  heard(playerId) {
    return this.state.sleds[this.players.indexOf(playerId)].heard;
  }

  save() {
    const { players, plushies, last, state, over, result, keepsake } = this;
    return { players, plushies, last, state, over, result, keepsake };
  }

  static load(saved) {
    const game = Object.assign(Object.create(Game.prototype), structuredClone(saved), { events: [], spare: 0 });
    game.survey();
    return game;
  }
}
