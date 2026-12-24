import { nextLevel } from '../../shared/level.js';
import { shuffle } from '../../shared/rng.js';
import { WORDS } from './words.js';

// The players sit on two sides, across from each other. Everyone on a side sees the same map, and the side plays as one.
const SIDES = [0, 1];
// How many words mean what on the two maps, the first side's and then the second's.
const DEAL = [
  [3, 'own', 'own'], [1, 'own', 'trap'], [1, 'trap', 'own'], [5, 'own', 'blank'], [5, 'blank', 'own'],
  [1, 'trap', 'trap'], [1, 'trap', 'blank'], [1, 'blank', 'trap'], [7, 'blank', 'blank'],
];
const BOARD = 25;
const GOAL = 15;
const CLUES = [9, 8, 7, 6];
const REMEMBER = 4 * BOARD;
const REST_MS = { found: 1700, miss: 2600 };
const PATIENCE_MS = 4000;
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen'];

const short = (left) => `${NUMBERS[left]} ${left === 1 ? 'word' : 'words'} short`;

// Which word on the board forbids this clue, or -1.
export function clash(clue, words, found) {
  const said = clue.toLowerCase();
  return words.findIndex((word, i) => !found[i] && said.length > 2 && (word.includes(said) || said.includes(word)));
}

export class Game {
  constructor({ players, first, rng, keepsake }) {
    const { level = 0, recent = [] } = keepsake ?? {};
    const pairs = shuffle(DEAL.flatMap(([count, ...pair]) => Array(count).fill(pair)), rng);
    const order = [...players.slice(first), ...players.slice(0, first)];
    this.players = players;
    this.here = players;
    this.level = level;
    this.recent = recent;
    this.limit = CLUES[level];
    this.words = shuffle(WORDS.filter((word) => !recent.includes(word)), rng).slice(0, BOARD);
    this.maps = SIDES.map((side) => pairs.map((pair) => pair[side]));
    // In which order the players of each side give their clues.
    this.lines = SIDES.map((side) => order.filter((id) => this.sideOf(id) === side));
    this.found = this.words.map(() => null);
    this.misses = SIDES.map(() => this.words.map(() => null));
    // How often each side has picked or stopped.
    this.moves = SIDES.map(() => 0);
    this.clues = [];
    this.events = [];
    this.over = false;
    this.result = null;
    this.keepsake = null;
    this.openTurn(this.sideOf(players[first]));
  }

  sideOf(id) {
    return this.players.indexOf(id) % 2;
  }

  // How many words this side still has to get across.
  left(side) {
    return this.maps[side].filter((kind, i) => kind === 'own' && !this.found[i]).length;
  }

  get allLeft() {
    return GOAL - this.found.filter(Boolean).length;
  }

  putDown() {
    this.held = Object.fromEntries(this.players.map((id) => [id, null]));
  }

  openTurn(side) {
    Object.assign(this, { phase: 'clue', side, giver: this.nextGiver(side), miss: null, trap: null, restUntil: null, passAt: null });
    this.putDown();
  }

  // The first in line who is here gives the clue, and goes to the back of the line.
  nextGiver(side) {
    const line = this.lines[side];
    const giver = line.find((id) => this.here.includes(id)) ?? line[0];
    this.lines[side] = [...line.filter((id) => id !== giver), giver];
    return giver;
  }

  nextTurn() {
    if (this.clues.length === this.limit) return this.lastChance();
    this.openTurn(this.left(1 - this.side) ? 1 - this.side : this.side);
    this.events.push({ type: 'turn', giver: this.giver });
  }

  lastChance() {
    Object.assign(this, { phase: 'last', side: null, giver: null, miss: null });
    this.putDown();
    this.events.push({ type: 'last' });
  }

  act(playerId, msg) {
    if (msg?.do === 'clue') this.clue(playerId, msg);
    else if (msg?.do === 'lift') this.lift(playerId, msg.i);
    else if (msg?.do === 'pick') this.pick(playerId, msg);
    else if (msg?.do === 'stop') this.stop(playerId, msg);
  }

  clue(playerId, { word, n }) {
    if (this.phase !== 'clue' || playerId !== this.giver) return;
    if (typeof word !== 'string' || !/^[a-z]{2,14}$/i.test(word) || clash(word, this.words, this.found) >= 0) return;
    if (!Number.isInteger(n) || n < 1 || n > this.left(this.side)) return;
    this.phase = 'guess';
    this.clues.push({ by: playerId, word: word.toLowerCase(), n, got: 0 });
    this.events.push({ type: 'clue', by: playerId });
  }

  canPick(playerId, i) {
    const judge = 1 - this.sideOf(playerId);
    const mayPick = this.phase === 'guess' ? judge === this.side : this.phase === 'last' && this.players.includes(playerId) && this.left(judge) > 0;
    return mayPick && Number.isInteger(i) && i in this.words && !this.found[i] && !this.misses[judge][i];
  }

  lift(playerId, i) {
    if (!this.canPick(playerId, i) || this.held[playerId] === i) return;
    this.held[playerId] = i;
    this.events.push({ type: 'lift', by: playerId, i });
  }

  // Each pick is judged by the map of the other side. It says how many moves its own side had made when it was sent,
  // so it does not count if somebody else on that side was faster.
  pick(playerId, { i, move }) {
    const side = this.sideOf(playerId);
    if (!this.canPick(playerId, i) || move !== this.moves[side]) return;
    this.lift(playerId, i);
    this.moves[side]++;
    for (const id of this.players) if (this.held[id] === i) this.held[id] = null;
    const judge = 1 - side;
    const kind = this.maps[judge][i];
    this.events.push({ type: { own: 'right', blank: 'miss', trap: 'trap' }[kind], by: playerId, i });
    if (kind === 'own') return this.findWord(playerId, judge, i);
    if (kind === 'trap') {
      this.trap = i;
      const word = this.words[i];
      return this.finish([], 'A trap', `“${word[0].toUpperCase()}${word.slice(1)}”. ${short(this.allLeft)}`);
    }
    this.misses[judge][i] = this.giver ?? this.players[judge];
    this.miss = i;
    if (this.phase === 'last') this.finish([], 'So close', short(this.allLeft));
    else this.rest();
  }

  rest() {
    this.phase = 'rest';
    this.putDown();
  }

  findWord(playerId, judge, i) {
    this.found[i] = playerId;
    if (this.phase === 'guess') this.clues.at(-1).got++;
    if (!this.allLeft) {
      const spare = this.limit - this.clues.length;
      const note = this.phase === 'last' ? 'With no clues left' : spare ? `${spare} ${spare === 1 ? 'clue' : 'clues'} to spare` : 'On the last clue';
      this.finish(this.players, 'Cracked it', note);
    } else if (this.phase === 'guess' && !this.left(judge)) this.rest();
  }

  stop(playerId, { move }) {
    const side = this.sideOf(playerId);
    if (this.phase !== 'guess' || side !== 1 - this.side || move !== this.moves[side] || !this.clues.at(-1).got) return;
    this.moves[side]++;
    this.events.push({ type: 'stop' });
    this.nextTurn();
  }

  finish(winners, title, note) {
    this.putDown();
    this.phase = 'over';
    this.over = true;
    this.result = { winners, title, note };
    this.keepsake = { level: nextLevel(this.level, winners.length > 0, CLUES.length - 1), recent: [...this.words, ...this.recent].slice(0, REMEMBER) };
  }

  tick(now, here) {
    this.here = here;
    if (this.phase === 'clue') this.standIn(now);
    if (this.phase !== 'rest') return;
    this.restUntil ??= now + REST_MS[this.miss === null ? 'found' : 'miss'];
    if (now >= this.restUntil) this.nextTurn();
  }

  // When the giver stays away, somebody else on that side gives the clue.
  standIn(now) {
    const { side, giver, here } = this;
    if (here.includes(giver) || !this.lines[side].some((id) => here.includes(id))) this.passAt = null;
    else if (now >= (this.passAt ??= now + PATIENCE_MS)) {
      this.openTurn(side);
      this.events.push({ type: 'turn', giver: this.giver });
    }
  }

  publicState() {
    const { words, phase, side, giver, limit, clues, found, misses, held, moves, miss, trap, over } = this;
    return {
      words, phase, side, giver, limit, clues, found, misses, held, moves, miss, trap,
      left: this.allLeft,
      done: SIDES.map((one) => !this.left(one)),
      maps: over ? this.maps : null,
    };
  }

  privateState(playerId) {
    return { map: this.maps[this.sideOf(playerId)] };
  }

  save() {
    const { events, ...rest } = this;
    return rest;
  }

  static load(saved) {
    return Object.assign(Object.create(Game.prototype), structuredClone(saved), { events: [] });
  }
}
