import { nameOf } from '../../art/plushies.js';
import { CUES } from './cues.js';
import { TABLES, deal, route } from './deal.js';
import { SLACK } from './trial.js';
import { say, unitFor } from './weights.js';

const TO_WIN = 3;
const sum = (things) => things.reduce((total, t) => total + t.kg, 0);

export class Game {
  constructor({ players, plushies, first, rng, keepsake }) {
    this.rng = rng;
    this.events = [];
    this.state = { players, plushies, first, past: keepsake?.wins ?? {}, route: [], used: [], at: 0, round: -1, wins: [0, 0], until: null };
    this.lay();
  }

  // The next table that can still be laid with things nobody has seen in this match.
  deal() {
    const { state, rng } = this;
    for (;;) {
      if (!state.route.length) Object.assign(state, { route: route(rng), used: [] });
      const dealt = deal(TABLES[state.route.shift()], { used: new Set(state.used), rng });
      if (dealt) return dealt;
    }
  }

  // A new round: another table, another limit, two new hands and an empty beam.
  lay() {
    const { state } = this;
    const { limit, hands } = this.deal();
    const starter = (state.first + ++state.round) % 2;
    Object.assign(state, { limit, turn: starter, hands: starter ? hands.reverse() : hands, sides: [[], []], placed: null, phase: 'move', crash: null });
    state.used.push(...hands.flat().map((t) => t.id));
    this.events.push({ type: 'deal' });
  }

  get over() { return this.state.phase === 'over'; }

  get result() {
    if (!this.over) return null;
    const { players, plushies, wins } = this.state;
    const winner = wins.indexOf(TO_WIN);
    return { winners: [players[winner]], title: `${nameOf(plushies[winner])} wins`, note: `${TO_WIN}–${wins[1 - winner]}` };
  }

  get keepsake() {
    if (!this.over) return null;
    const { plushies, wins, past } = this.state;
    const winner = plushies[wins.indexOf(TO_WIN)];
    return { wins: { ...past, [winner]: (past[winner] ?? 0) + 1 } };
  }

  // How far the beam leans, in shares of the limit. More than 1 either way and that end is on the ground.
  get lean() {
    const [left, right] = this.state.sides.map(sum);
    return (right - left) / this.state.limit;
  }
  get hasTipped() { return Math.abs(this.lean) > 1 + SLACK; }

  act(playerId, msg) {
    const { players, phase, turn, at } = this.state;
    const seat = players.indexOf(playerId);
    if (seat < 0 || msg?.at !== at) return;
    if (msg.do === 'place' && phase === 'move' && seat === turn) this.place(msg);
    else if (msg.do === 'next' && this.canGoOn) this.goOn();
  }

  place({ card, side }) {
    const { hands, turn, sides, players, at } = this.state;
    const held = hands[turn].findIndex((t) => t.id === card);
    if (held < 0 || (side !== 0 && side !== 1)) return;
    sides[side].push({ ...hands[turn].splice(held, 1)[0], by: turn });
    Object.assign(this.state, { phase: 'fall', placed: side, at: at + 1 });
    this.events.push({ type: 'place', by: players[turn], side });
  }

  get canGoOn() {
    const { phase, wins } = this.state;
    return phase === 'draw' || (phase === 'crash' && !wins.includes(TO_WIN));
  }

  goOn() {
    this.state.at++;
    this.lay();
  }

  tick(now) {
    const { state } = this;
    const wait = state.phase === 'fall' ? CUES[this.hasTipped ? 'crash' : 'safe'] : state.phase === 'crash' && !this.canGoOn ? CUES.finish : null;
    if (wait === null) return;
    state.until ??= now + wait * 1000;
    if (now < state.until) return;
    state.until = null;
    if (state.phase === 'crash') state.phase = 'over';
    else if (this.hasTipped) this.fall();
    else this.stay();
  }

  fall() {
    const { state } = this;
    const { limit, sides, turn, players, placed } = state;
    const { name, picture, kg } = sides[placed].at(-1);
    const unit = unitFor(limit);
    state.crash = { by: turn, side: placed, name, picture, weight: say(kg, unit), over: say((Math.abs(this.lean) - 1) * limit, unit) };
    state.wins[1 - turn]++;
    state.phase = 'crash';
    this.events.push({ type: 'crash', by: players[turn] });
  }

  stay() {
    const { state } = this;
    state.turn = 1 - state.turn;
    state.phase = state.hands[state.turn].length ? 'move' : 'draw';
    this.events.push({ type: state.phase === 'draw' ? 'draw' : 'safe' });
  }

  publicState() {
    const { at, phase, round, turn, limit, wins, sides, hands, crash, placed } = this.state;
    const inAir = phase === 'fall' ? sides[placed].at(-1) : null;
    return {
      at,
      phase,
      round,
      turn,
      limit: say(limit, unitFor(limit)),
      lean: this.lean,
      sides: sides.map((side) => side.map((t) => ({ name: t.name, picture: t.picture, by: t.by, share: t.kg / limit, weight: t === inAir ? null : say(t.kg, unitFor(limit)) }))),
      backs: hands.map((hand) => hand.map((t) => t.kg > limit).sort((a, b) => b - a)),
      wins,
      crash,
    };
  }

  privateState(playerId) {
    const { players, hands, limit, at } = this.state;
    const hand = hands[players.indexOf(playerId)] ?? [];
    return { at, hand: hand.map(({ id, name, picture, kg }) => ({ id, name, picture, heavy: kg > limit })) };
  }

  save() { return this.state; }

  static load(saved, { rng }) {
    return Object.assign(Object.create(Game.prototype), { state: structuredClone(saved), rng, events: [] });
  }
}
