import { pick, shuffle } from '../../shared/rng.js';
import { winTitle } from '../../shared/winners.js';
import { TILES, explore, follow, sumsFor } from './sums.js';

export const LARGE = [25, 50, 75, 100];
const SMALL = Array.from({ length: 20 }, (_, i) => (i % 10) + 1);

export const PICK_MS = 12_000;
export const DEAL_MS = 4600;
export const COUNT_MS = 45_000;
// A tap at the last moment needs a while to get here.
export const GRACE_MS = 600;
export const LAST_MS = 9000;
// The TV takes so long to tell who came closest.
export const TOLD_MS = 2800;
const ABSENT_MS = 1500;
const ENOUGH_MS = 700;

const FAIR_MATCH = 5;
export const roundsFor = (count) => count * Math.ceil(FAIR_MATCH / count);
export const pointsFor = (away) => (away === 0 ? 10 : away <= 5 ? 7 : away <= 10 ? 5 : 0);

// How many sums the shortest way takes, from the first third of a match to the last.
const STEPS = [[2, 3], [3], [3, 4]];

const newSeat = () => ({ way: [], n: 0, best: null, done: false });

export class Game {
  constructor({ players, plushies, first, rng, keepsake }) {
    this.rng = rng;
    this.events = [];
    this.ends = null;
    this.state = { players, plushies, first, past: keepsake?.wins ?? {}, scores: players.map(() => 0), round: -1 };
    this.open();
  }

  get rounds() { return roundsFor(this.state.players.length); }
  get chooser() { return (this.state.first + this.state.round) % this.state.players.length; }
  get isLast() { return this.state.round === this.rounds - 1; }
  get over() { return this.state.phase === 'over'; }

  get result() {
    if (!this.over) return null;
    const { players, plushies, scores } = this.state;
    const { winners } = this;
    if (!winners.length) return { winners: [], title: 'Lost count', note: 'Nobody scored' };
    return { winners: winners.map((seat) => players[seat]), title: winTitle(winners.map((seat) => plushies[seat])), note: `${scores[winners[0]]} points${winners[1] === undefined ? '' : ' each'}` };
  }

  get winners() {
    const { scores } = this.state;
    const most = Math.max(...scores);
    return most ? [...scores.keys()].filter((seat) => scores[seat] === most) : [];
  }

  get keepsake() {
    if (!this.over) return null;
    const { plushies, past } = this.state;
    return { wins: { ...past, ...Object.fromEntries(this.winners.map((seat) => [plushies[seat], (past[plushies[seat]] ?? 0) + 1])) } };
  }

  enter(phase, ms) {
    this.state.phase = phase;
    this.state.left = ms;
    this.ends = null;
  }

  open() {
    const { state } = this;
    Object.assign(state, { round: state.round + 1, tiles: null, target: null, way: null, seats: state.players.map(newSeat), gained: null });
    this.enter('pick', PICK_MS);
    this.events.push({ type: 'open' });
  }

  deal(large) {
    const { state, rng } = this;
    const steps = pick(STEPS[Math.floor((state.round / this.rounds) * STEPS.length)], rng);
    let ways = [];
    while (!ways.length) {
      state.tiles = [...shuffle(LARGE, rng).slice(0, large), ...shuffle(SMALL, rng).slice(0, TILES - large)];
      ways = [...explore(state.tiles)].filter(([, way]) => way.length === steps);
    }
    [state.target, state.way] = pick(ways, rng);
    this.enter('deal', DEAL_MS);
    this.events.push({ type: 'deal' });
  }

  act(playerId, msg) {
    const { players, phase, round } = this.state;
    const seat = players.indexOf(playerId);
    if (seat < 0 || msg?.round !== round) return;
    if (msg.do === 'large' && phase === 'pick' && seat === this.chooser && [0, 1, 2, 3, 4].includes(msg.n)) this.deal(msg.n);
    else if (msg.do === 'work' && phase === 'count') this.work(seat, msg);
    else if (msg.do === 'done' && phase === 'count') this.state.seats[seat].done = msg.done === true;
    else if (msg.do === 'next' && phase === 'show' && !this.isLast) this.open();
  }

  // A phone always sends its whole way, so one that got lost is made good by the next.
  work(playerSeat, { way, n }) {
    const { tiles, target, seats, players } = this.state;
    const seat = seats[playerSeat];
    if (!Number.isInteger(n) || n <= seat.n || !Array.isArray(way) || way.length >= TILES) return;
    const made = follow(tiles, way);
    if (!made) return;
    Object.assign(seat, { way, n });
    made.values.forEach((value, place) => {
      const away = Math.abs(target - value);
      if (place < TILES || away >= (seat.best?.away ?? Infinity)) return;
      seat.best = { value, away, way, place };
      if (!away) this.events.push({ type: 'found', by: players[playerSeat] });
    });
  }

  // The clock only runs while at least two are here.
  tick(now, here) {
    const { state } = this;
    if (this.over || (state.phase === 'show' && !this.isLast)) return;
    if (here.length < 2) {
      this.ends = null;
      return;
    }
    this.ends ??= now + state.left;
    this.ends = Math.min(this.ends, now + this.longest(here));
    state.left = Math.max(0, this.ends - now);
    const grace = state.phase === 'count' ? GRACE_MS : 0;
    if (now < this.ends + grace) return;
    this.next();
    if (state.phase === 'count') this.ends = now + state.left;
  }

  // How much longer it makes sense to wait for these.
  longest(here) {
    const { phase, players, seats } = this.state;
    if (phase === 'pick' && !here.includes(players[this.chooser])) return ABSENT_MS;
    const hasEnough = (id) => { const { best, done } = seats[players.indexOf(id)]; return done || best?.away === 0; };
    return phase === 'count' && here.every(hasEnough) ? ENOUGH_MS : Infinity;
  }

  next() {
    const { phase } = this.state;
    if (phase === 'pick') this.deal(pick([1, 2], this.rng));
    else if (phase === 'deal') {
      this.enter('count', COUNT_MS);
      this.events.push({ type: 'start' });
    } else if (phase === 'count') this.settle();
    else this.enter('over', 0);
  }

  settle() {
    const { state } = this;
    const closest = Math.min(...state.seats.map(({ best }) => best?.away ?? Infinity));
    state.gained = state.seats.map(({ best }) => (best?.away === closest ? pointsFor(closest) : 0));
    state.scores = state.scores.map((score, seat) => score + state.gained[seat]);
    this.enter('show', LAST_MS);
    this.events.push({ type: 'stop' });
  }

  get show() {
    const { phase, tiles, target, way, seats, gained } = this.state;
    if (phase !== 'show' && phase !== 'over') return null;
    const answers = seats.map(({ best }, seat) => ({
      value: best?.value ?? null, away: best?.away ?? null, gained: gained[seat], sums: best ? sumsFor(tiles, best.way, best.place) : [],
    }));
    const isExact = answers.some(({ away }) => away === 0);
    return { answers, example: isExact ? null : sumsFor(tiles, way, TILES + way.length - 1), target };
  }

  publicState() {
    const { round, phase, tiles, target, scores, seats, left } = this.state;
    return {
      round, rounds: this.rounds, phase, chooser: this.chooser, tiles, target, scores,
      ends: this.ends,
      left: this.ends === null ? left : null,
      found: seats.map(({ best }) => best?.away === 0),
      done: seats.map(({ done }) => done),
      isLast: this.isLast,
      show: this.show,
    };
  }

  privateState(playerId) {
    const { players, seats, round } = this.state;
    const { way, n, done, best } = seats[players.indexOf(playerId)] ?? newSeat();
    return { round, way, n, done, best: best && { value: best.value, away: best.away } };
  }

  save() { return this.state; }

  static load(saved, { rng }) {
    return Object.assign(Object.create(Game.prototype), { state: structuredClone(saved), rng, events: [], ends: null });
  }
}
