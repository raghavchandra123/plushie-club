import { pick, shuffle, weighted } from '../../shared/rng.js';
import { winTitle } from '../../shared/winners.js';
import {
  COUNTDOWN_MS, DIFFICULTIES, FINISH_POINTS, FLAG_POINTS, GOLD_POINTS, ITEMS, LOCK_MS, MAX_EFFECTS, POCKETS, REACTIONS,
} from './rules.js';
import { BOXES, boxOf, makePuzzle, singles } from './sudoku.js';

const FIRST_GOLD_MS = 25_000;
const GOLD_GAP_MS = 35_000;
const GOLD_LIFE_MS = 30_000;
const GOLD_RETRY_MS = 5000;
const MISCHIEF_MS = 15_000;
const CLOSING_MS = 3000;
const TIMES = ['startsAt', 'raceAt', 'deadline', 'closesAt', 'nextGoldAt'];
const SEAT_TIMES = ['lastFillAt', 'lockedUntil', 'finishedAt', 'mischiefAt'];
const CLEARED_BY_HAND = ['ink', 'ice'];

const points = (n) => `${n} ${n === 1 ? 'point' : 'points'}`;

export class Game {
  constructor({ players, plushies, first, rng, keepsake }) {
    this.rng = rng;
    this.events = [];
    this.here = [];
    this.isPaused = true;
    this.state = {
      players, plushies, first, past: keepsake?.best ?? {}, now: 0, phase: 'choose', level: null,
      givens: null, solution: null, blanks: 0, owners: Array(81).fill(null), flags: Array(9).fill(null), gold: null,
      startsAt: null, raceAt: null, deadline: null, closesAt: null, nextGoldAt: null, items: 0, rows: null,
      seats: players.map((_, seat) => ({
        seat, filled: Array(81).fill(0), left: 0, items: [], effects: [], mistakes: 0, attacks: 0, hits: 0, flags: 0, golds: 0,
        place: null, lastFillAt: null, lockedUntil: null, finishedAt: null, mischiefAt: null,
      })),
    };
  }

  get over() { return this.state.phase === 'over'; }

  get isStill() { return this.isPaused && !this.over; }

  get isRacing() { return ['race', 'lastcall'].includes(this.state.phase); }

  get result() {
    if (!this.over) return null;
    const { players, plushies, rows } = this.state;
    const most = Math.max(...rows.map((row) => row.points.total));
    const seats = rows.filter((row) => row.points.total === most).map((row) => row.seat).sort((a, b) => a - b);
    return { winners: seats.map((seat) => players[seat]), title: winTitle(seats.map((seat) => plushies[seat])), note: `${points(most)}${seats.length > 1 ? ' each' : ''}` };
  }

  get keepsake() {
    if (!this.over) return null;
    const { rows, plushies, level, past } = this.state;
    const [first] = rows.filter((row) => row.place === 1);
    if (!first || first.finishedMs >= (past[level]?.ms ?? Infinity)) return { best: past };
    return { best: { ...past, [level]: { ms: first.finishedMs, plushie: plushies[first.seat] } } };
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }

  idOf(p) { return this.state.players[p.seat]; }

  // ---- what the phones ask for ----

  act(playerId, msg) {
    const p = this.state.seats[this.state.players.indexOf(playerId)];
    if (!p || !msg || this.isStill) return;
    if (msg.do === 'choose') this.choose(msg.level);
    if (msg.do === 'react' && REACTIONS.includes(msg.emoji)) this.emit('react', { by: playerId, emoji: msg.emoji });
    if (!this.isRacing) return;
    if (msg.do === 'place') this.place(p, msg.cell, msg.digit);
    if (msg.do === 'use') this.use(p, msg);
    if (msg.do === 'clear' && CLEARED_BY_HAND.includes(msg.effect)) p.effects = p.effects.filter((e) => e.type !== msg.effect);
  }

  choose(level) {
    const { state } = this;
    if (state.phase !== 'choose' || typeof level !== 'string' || !Object.hasOwn(DIFFICULTIES, level)) return;
    const { blanks } = DIFFICULTIES[level];
    Object.assign(state, makePuzzle(blanks, this.rng), { level, blanks, phase: 'countdown', startsAt: state.now + COUNTDOWN_MS });
    for (const p of state.seats) p.left = blanks;
    this.emit('countdown');
  }

  place(p, cell, digit) {
    const { now, givens, solution } = this.state;
    const canPlay = p.finishedAt === null && now >= p.lockedUntil && !p.effects.some((e) => e.type === 'ice');
    const isMove = Number.isInteger(cell) && Number.isInteger(digit) && digit >= 1 && digit <= 9 && givens[cell] === 0 && p.filled[cell] === 0;
    if (!canPlay || !isMove) return;
    if (digit === solution[cell]) {
      this.fill(p, cell);
      return;
    }
    p.lockedUntil = now + LOCK_MS[Math.min(p.mistakes, LOCK_MS.length - 1)];
    p.mistakes++;
    this.emit('wrong', { by: this.idOf(p), cell, digit });
  }

  fill(p, cell) {
    const { state } = this;
    const by = this.idOf(p);
    p.filled[cell] = state.solution[cell];
    p.left--;
    p.lastFillAt = state.now;
    state.owners[cell] ??= p.seat;
    this.emit('fill', { by, cell });

    if (state.gold?.cell === cell) {
      p.golds++;
      state.gold = null;
      state.nextGoldAt = state.now + GOLD_GAP_MS;
      this.emit('gold-won', { by, cell, item: this.giveItem(p, this.rollFor(p))?.type ?? null });
    }

    const box = boxOf(cell);
    if (p.left > 0 && BOXES[box].every((c) => state.givens[c] || p.filled[c])) {
      if (this.claim(p, box)) this.emit('flag', { by, box });
      this.giveItem(p, this.rollFor(p));
    } else if (p.left === 0) {
      this.claim(p, box);
      this.finish(p);
    }
  }

  claim(p, box) {
    const { flags } = this.state;
    if (flags[box] !== null) return false;
    flags[box] = p.seat;
    p.flags++;
    return true;
  }

  finish(p) {
    const { state } = this;
    const by = this.idOf(p);
    p.finishedAt = state.now;
    p.place = state.seats.filter((other) => other.place !== null).length + 1;
    p.effects = [];
    p.items = p.items.filter((item) => ITEMS[item.type].kind === 'attack');
    p.mischiefAt = state.now + MISCHIEF_MS;
    this.emit('finish', { by, place: p.place });
    if (state.phase === 'race' && state.seats.some((other) => other.finishedAt === null)) {
      state.phase = 'lastcall';
      state.deadline = state.now + DIFFICULTIES[state.level].lastCallMs;
      this.emit('lastcall', { by });
    }
    this.checkClosing();
  }

  // It ends early once everybody who is here has finished.
  checkClosing() {
    const { state } = this;
    const isDone = state.seats.every((p) => p.finishedAt !== null || !this.isHere(p));
    state.closesAt = isDone ? state.closesAt ?? state.now + CLOSING_MS : null;
  }

  ranking() {
    return [...this.state.seats].sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || a.left - b.left || a.lastFillAt - b.lastFillAt);
  }

  // ---- items ----

  rollFor(p) {
    const ranked = this.ranking();
    const behind = ranked.indexOf(p) / (ranked.length - 1);
    const help = { mirror: 3 - 2 * behind, gift: 0.5 + 4.5 * behind };
    const hasRivals = ranked.some((other) => other !== p && other.finishedAt === null);
    return weighted(hasRivals ? { ink: 3, flip: 3, jumble: 3, ice: 2, fruit: 3, ...help } : help, this.rng);
  }

  giveItem(p, type) {
    if (p.items.length >= POCKETS) return null;
    const item = { uid: ++this.state.items, type };
    p.items.push(item);
    this.emit('item', { by: this.idOf(p), item: type });
    return item;
  }

  isBusy(target, type) {
    return target.effects.length >= MAX_EFFECTS || target.effects.some((e) => e.type === type);
  }

  use(p, { uid, target: at, cell }) {
    const item = p.items.find((one) => one.uid === uid);
    if (!item || item.type === 'mirror') return;
    if (item.type === 'gift') this.unwrap(p, item, cell);
    else if (Number.isInteger(at)) this.attack(p, item, this.state.seats[at]);
  }

  unwrap(p, item, cell) {
    const { givens } = this.state;
    p.items = p.items.filter((one) => one !== item);
    this.emit('gift', { by: this.idOf(p) });
    const open = [...givens.keys()].filter((c) => !givens[c] && !p.filled[c]);
    const inOrder = shuffle(open, this.rng).sort((a, b) => (b === cell) - (a === cell));
    for (const c of inOrder.slice(0, 2)) this.fill(p, c);
  }

  attack(p, item, target) {
    if (!target || target === p || target.finishedAt !== null) return;
    if (this.isBusy(target, item.type)) {
      this.emit('busy', { by: this.idOf(p) });
      return;
    }
    p.items = p.items.filter((one) => one !== item);
    let [from, to] = [p, target];
    let mirror = null;
    let isBounced = false;
    while ((mirror = to.items.find((one) => one.type === 'mirror'))) {
      const used = mirror;
      to.items = to.items.filter((one) => one !== used);
      [from, to] = [to, from];
      isBounced = true;
    }
    const isLanded = to.finishedAt === null && !this.isBusy(to, item.type);
    if (isLanded) {
      const { now } = this.state;
      to.effects.push({ uid: ++this.state.items, type: item.type, from: from.seat, since: now, until: now + ITEMS[item.type].ms });
      to.hits++;
      from.attacks++;
    }
    this.emit('attack', { from: this.idOf(p), target: this.idOf(target), to: this.idOf(to), item: item.type, bounced: isBounced, landed: isLanded });
  }

  // ---- the clock, which only runs while at least two are here ----

  tick(now, here) {
    const { state } = this;
    if (this.over) return;
    this.here = here;
    if (here.length < 2) {
      this.isPaused = true;
      return;
    }
    if (this.isPaused) this.moveOn(now - state.now);
    this.isPaused = false;
    state.now = now;
    if (state.phase === 'countdown' && now >= state.startsAt) {
      Object.assign(state, { phase: 'race', raceAt: now, nextGoldAt: now + FIRST_GOLD_MS });
      this.emit('go');
    }
    if (this.isRacing) this.race(now);
  }

  moveOn(gap) {
    const { state } = this;
    const later = (thing, keys) => { for (const key of keys) if (thing[key] !== null) thing[key] += gap; };
    later(state, TIMES);
    if (state.gold) later(state.gold, ['until']);
    for (const p of state.seats) {
      later(p, SEAT_TIMES);
      for (const effect of p.effects) later(effect, ['since', 'until']);
    }
  }

  race(now) {
    const { state } = this;
    this.tickGold(now);
    for (const p of state.seats) {
      p.effects = p.effects.filter((e) => e.until > now);
      if (p.mischiefAt === null || now < p.mischiefAt) continue;
      p.mischiefAt = now + MISCHIEF_MS;
      this.giveItem(p, pick(['ink', 'flip', 'jumble', 'ice', 'fruit'], this.rng));
    }
    this.checkClosing();
    if ([state.deadline, state.closesAt].some((end) => end !== null && now >= end)) this.stop();
  }

  isHere(p) { return this.here.includes(this.idOf(p)); }

  tickGold(now) {
    const { state } = this;
    if (state.gold && now >= state.gold.until) {
      state.gold = null;
      state.nextGoldAt = now + GOLD_GAP_MS;
      this.emit('gold-gone');
    }
    if (state.gold || state.phase !== 'race' || now < state.nextGoldAt) return;
    const racers = state.seats.filter((p) => p.finishedAt === null && this.isHere(p));
    const shared = state.givens.map((digit, cell) => digit || (racers.every((p) => p.filled[cell]) ? state.solution[cell] : 0));
    const open = singles(shared).filter(({ cell }) => racers.every((p) => !p.filled[cell]));
    if (!racers.length || !open.length) {
      state.nextGoldAt = now + GOLD_RETRY_MS;
      return;
    }
    state.gold = { cell: pick(open, this.rng).cell, until: now + GOLD_LIFE_MS };
    this.emit('gold', { cell: state.gold.cell });
  }

  // ---- the end ----

  stop() {
    const { state } = this;
    state.rows = this.ranking().map((p) => {
      const scored = { finish: p.place ? FINISH_POINTS[p.place - 1] : 0, flags: p.flags * FLAG_POINTS, golds: p.golds * GOLD_POINTS };
      Object.assign(p, { effects: [], items: [], mischiefAt: null, lockedUntil: null });
      return {
        seat: p.seat, place: p.place, left: p.left, points: { ...scored, total: scored.finish + scored.flags + scored.golds },
        finishedMs: this.timeOf(p), mistakes: p.mistakes, attacks: p.attacks, hits: p.hits,
      };
    });
    Object.assign(state, { phase: 'over', gold: null, deadline: null, closesAt: null });
    this.emit('stop');
  }

  timeOf(p) { return p.finishedAt === null ? null : p.finishedAt - this.state.raceAt; }

  get awards() {
    const { rows } = this.state;
    if (!rows) return [];
    const most = (key) => rows.reduce((best, row) => (row[key] > best[key] ? row : best));
    const [menace, punchbag, butter] = [most('attacks'), most('hits'), most('mistakes')];
    const spotless = rows.find((row) => row.place && row.mistakes === 0);
    const times = (n) => (n === 2 ? 'twice' : `${n} times`);
    return [
      menace.attacks > 1 && { seat: menace.seat, title: 'Menace', why: `Hit people ${times(menace.attacks)}` },
      punchbag.hits > 1 && { seat: punchbag.seat, title: 'Punchbag', why: `Got hit ${times(punchbag.hits)}` },
      spotless && { seat: spotless.seat, title: 'Spotless', why: 'Finished with no mistakes' },
      butter.mistakes > 1 && { seat: butter.seat, title: 'Butterfingers', why: `Got it wrong ${times(butter.mistakes)}` },
    ].filter(Boolean).slice(0, 3);
  }

  // ---- what gets sent out ----

  publicState() {
    const { state, isStill } = this;
    const ranked = this.ranking();
    const isHidden = ['choose', 'countdown'].includes(state.phase);
    const at = (time) => (isStill ? null : time);
    return {
      phase: state.phase, level: state.level, first: state.first, isPaused: isStill,
      givens: isHidden ? null : state.givens, blanks: state.blanks, owners: state.owners, flags: state.flags,
      gold: state.gold && { cell: state.gold.cell, until: at(state.gold.until) },
      startsAt: at(state.startsAt), raceAt: at(state.raceAt), deadline: at(state.deadline),
      seats: state.seats.map((p) => ({
        rank: ranked.indexOf(p) + 1, left: p.left, place: p.place, flags: p.flags, golds: p.golds,
        effects: p.effects.map((e) => e.type), pockets: p.items.length, locked: p.lockedUntil > state.now, finishedMs: this.timeOf(p),
        points: (p.place ? FINISH_POINTS[p.place - 1] : 0) + p.flags * FLAG_POINTS + p.golds * GOLD_POINTS,
      })),
      rows: state.rows, awards: this.awards,
    };
  }

  privateState(playerId) {
    const { filled, items, effects, lockedUntil, mistakes } = this.state.seats[this.state.players.indexOf(playerId)];
    return { filled, items, effects, lockedUntil: lockedUntil ?? 0, mistakes };
  }

  save() { return this.state; }

  // Whatever has a time goes on from where it was at the last tick.
  static load(saved, { rng }) {
    return Object.assign(Object.create(Game.prototype), { state: structuredClone(saved), rng, events: [], here: [], isPaused: true });
  }
}
