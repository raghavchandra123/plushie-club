import { nameOf } from '../../art/plushies.js';
import { shuffle } from '../../shared/rng.js';
import { FINISH, PATIENCE, chipsFor, cues } from './cues.js';
import { TABLES, deal, route, sizesFor } from './deal.js';
import { SLACK } from './trial.js';
import { say, unitFor } from './weights.js';

const NUMBERS = ['', '', '', 'Three', 'Four', 'Five', 'Six', 'Seven'];
const sum = (things) => things.reduce((total, t) => total + t.kg, 0);
const chips = (count) => `${count} ${count === 1 ? 'chip' : 'chips'}`;

export class Game {
  constructor({ players, plushies, first, rng, keepsake }) {
    this.rng = rng;
    this.events = [];
    this.state = { players, plushies, first, past: keepsake?.wins ?? {}, route: [], used: [], risks: players.map(() => 0), at: 0, round: -1, chips: players.map(() => chipsFor(players.length)), until: null };
    this.lay();
  }

  // The next table that can still be laid with things that are new to this match.
  deal(line) {
    const { state, rng } = this;
    for (;;) {
      if (!state.route.length) Object.assign(state, { route: route(rng), used: [] });
      const dealt = deal(TABLES[state.route.shift()], { count: state.players.length, line, used: new Set(state.used), rng });
      if (dealt) return dealt;
    }
  }

  // A new round: another table, another limit, new hands and an empty beam. Whoever has had the fewest dangerous hands
  // is first in line for one.
  lay() {
    const { state, rng } = this;
    const { players, risks } = state;
    const count = players.length;
    const starter = (state.first + ++state.round) % count;
    const seatAt = (place) => (starter + place) % count;
    const line = shuffle([...players.keys()], rng).sort((a, b) => risks[seatAt(a)] - risks[seatAt(b)]);
    const { limit, hands, risky } = this.deal(line);
    for (const place of risky) risks[seatAt(place)]++;
    // A group goes through so many things that those nobody has weighed may come again.
    if (count === 2) state.used.push(...hands.flat().map((t) => t.id));
    Object.assign(state, { limit, turn: starter, hands: players.map((_, seat) => hands[(seat - starter + count) % count]), sides: [[], []], placed: null, phase: 'move', crash: null });
    this.events.push({ type: 'deal' });
  }

  get over() { return this.state.phase === 'over'; }

  get result() {
    if (!this.over) return null;
    const { players, plushies, chips: left } = this.state;
    const [first, second, third] = this.winners.map((seat) => nameOf(plushies[seat]));
    const most = left[this.winners[0]];
    const note = players.length === 2 ? `${chipsFor(2)}–${chipsFor(2) - most}` : `${chips(most)} ${second ? 'each' : 'left'}`;
    const title = third ? `${NUMBERS[this.winners.length]} winners` : second ? `${first} and ${second} win` : `${first} wins`;
    return { winners: this.winners.map((seat) => players[seat]), title, note };
  }

  // The seats with the most chips left.
  get winners() {
    const { chips: left } = this.state;
    return [...left.keys()].filter((seat) => left[seat] === Math.max(...left));
  }

  get keepsake() {
    if (!this.over) return null;
    const { plushies, past } = this.state;
    const won = this.winners.map((seat) => plushies[seat]);
    return { wins: { ...past, ...Object.fromEntries(won.map((id) => [id, (past[id] ?? 0) + 1])) } };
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
    const { hands, turn, sides, players, at, used } = this.state;
    const held = hands[turn].findIndex((t) => t.id === card);
    if (held < 0 || (side !== 0 && side !== 1)) return;
    const [thing] = hands[turn].splice(held, 1);
    sides[side].push(thing);
    used.push(thing.id);
    Object.assign(this.state, { phase: 'fall', placed: side, at: at + 1, until: null });
    this.events.push({ type: 'place', by: players[turn], side });
  }

  get isDecided() { return this.state.chips.includes(0); }

  get canGoOn() {
    const { phase } = this.state;
    return phase === 'draw' || (phase === 'crash' && !this.isDecided);
  }

  goOn() {
    this.state.at++;
    this.lay();
  }

  // What happens by itself after a while, and how long that takes in seconds.
  due(here) {
    const { phase, players, turn } = this.state;
    if (phase === 'fall') return [cues(this.lean).told, () => (this.hasTipped ? this.fall() : this.stay())];
    if (phase === 'crash' && this.isDecided) return [FINISH, () => { this.state.phase = 'over'; }];
    if (phase === 'move' && here.length > 1 && !here.includes(players[turn])) return [PATIENCE, () => this.passOver(here)];
    return null;
  }

  tick(now, here) {
    const { state } = this;
    const due = this.due(here);
    if (!due) {
      state.until = null;
      return;
    }
    const [wait, happen] = due;
    state.until ??= now + wait * 1000;
    if (now < state.until) return;
    state.until = null;
    happen();
  }

  fall() {
    const { state } = this;
    const { limit, sides, turn, players, placed } = state;
    const { name, picture, kg } = sides[placed].at(-1);
    const unit = unitFor(limit);
    state.crash = { side: placed, name, picture, weight: say(kg, unit), over: say((Math.abs(this.lean) - 1) * limit, unit) };
    state.chips[turn]--;
    state.phase = 'crash';
    this.events.push({ type: 'crash', by: players[turn] });
  }

  stay() {
    const { players, sides } = this.state;
    const isFull = sides.flat().length === sizesFor(players.length).room;
    this.moveOn(isFull ? [] : players);
  }

  passOver(here) {
    this.state.at++;
    this.moveOn(here);
  }

  // The turn goes to the next one of these who still has something to put on. If nobody has, the round is a draw.
  moveOn(among) {
    const { state } = this;
    const { players, hands, turn } = state;
    const next = players.map((_, i) => (turn + 1 + i) % players.length).find((seat) => among.includes(players[seat]) && hands[seat].length);
    if (next === undefined) state.phase = 'draw';
    else Object.assign(state, { phase: 'move', turn: next });
    this.events.push({ type: state.phase === 'draw' ? 'draw' : 'safe' });
  }

  publicState() {
    const { at, phase, round, turn, limit, chips: left, sides, hands, crash, placed } = this.state;
    const latest = sides[placed]?.at(-1);
    return {
      at,
      phase,
      round,
      turn,
      limit: say(limit, unitFor(limit)),
      lean: this.lean,
      sides: sides.map((side) => side.map((t) => ({ name: t.name, picture: t.picture, share: t.kg / limit, isLast: t === latest, weight: t === latest && phase === 'fall' ? null : say(t.kg, unitFor(limit)) }))),
      backs: hands.map((hand) => hand.map((t) => t.kg > limit).sort((a, b) => b - a)),
      chips: left,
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
