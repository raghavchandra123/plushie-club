import { nextLevel } from '../../shared/level.js';
import { shuffle } from '../../shared/rng.js';
import { WORDS } from './words.js';

// How many words mean what on the two maps, the first player's and then the second's.
const DEAL = [
  [3, 'own', 'own'], [1, 'own', 'trap'], [1, 'trap', 'own'], [5, 'own', 'blank'], [5, 'blank', 'own'],
  [1, 'trap', 'trap'], [1, 'trap', 'blank'], [1, 'blank', 'trap'], [7, 'blank', 'blank'],
];
const BOARD = 25;
const GOAL = 15;
const CLUES = [9, 8, 7, 6];
const REMEMBER = 4 * BOARD;
const REST_MS = { found: 1700, miss: 2600 };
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
    this.players = players;
    this.level = level;
    this.recent = recent;
    this.limit = CLUES[level];
    this.words = shuffle(WORDS.filter((word) => !recent.includes(word)), rng).slice(0, BOARD);
    this.maps = Object.fromEntries(players.map((id, seat) => [id, pairs.map((pair) => pair[seat])]));
    this.found = this.words.map(() => null);
    this.misses = Object.fromEntries(players.map((id) => [id, []]));
    this.clues = [];
    this.events = [];
    this.over = false;
    this.result = null;
    this.keepsake = null;
    this.openTurn(players[first]);
  }

  other(id) {
    return this.players.find((p) => p !== id);
  }

  get guesser() {
    return this.giver && this.other(this.giver);
  }

  // How many words this player still has to get across.
  left(id) {
    return this.maps[id].filter((kind, i) => kind === 'own' && !this.found[i]).length;
  }

  get allLeft() {
    return GOAL - this.found.filter(Boolean).length;
  }

  putDown() {
    this.held = Object.fromEntries(this.players.map((id) => [id, null]));
  }

  openTurn(giver) {
    Object.assign(this, { phase: 'clue', giver, miss: null, trap: null, restUntil: null });
    this.putDown();
  }

  nextTurn() {
    const next = this.left(this.guesser) ? this.guesser : this.giver;
    const spent = this.clues.length === this.limit;
    this.openTurn(spent ? null : next);
    if (spent) this.phase = 'last';
    this.events.push(spent ? { type: 'last' } : { type: 'turn', giver: next });
  }

  act(playerId, msg) {
    if (msg?.do === 'clue') this.clue(playerId, msg);
    else if (msg?.do === 'lift') this.lift(playerId, msg.i);
    else if (msg?.do === 'pick') this.pick(playerId, msg.i);
    else if (msg?.do === 'stop') this.stop(playerId);
  }

  clue(playerId, { word, n }) {
    if (this.phase !== 'clue' || playerId !== this.giver) return;
    if (typeof word !== 'string' || !/^[a-z]{2,14}$/i.test(word) || clash(word, this.words, this.found) >= 0) return;
    if (!Number.isInteger(n) || n < 1 || n > this.left(playerId)) return;
    this.phase = 'guess';
    this.clues.push({ by: playerId, word: word.toLowerCase(), n, got: 0 });
    this.events.push({ type: 'clue', by: playerId });
  }

  canPick(playerId, i) {
    const judge = this.other(playerId);
    const mayPick = this.phase === 'guess' ? playerId === this.guesser : this.phase === 'last' && this.players.includes(playerId) && this.left(judge) > 0;
    return mayPick && Number.isInteger(i) && i in this.words && !this.found[i] && !this.misses[judge].includes(i);
  }

  lift(playerId, i) {
    if (!this.canPick(playerId, i) || this.held[playerId] === i) return;
    this.held[playerId] = i;
    this.events.push({ type: 'lift', by: playerId, i });
  }

  // Each pick is judged by the map of the player who did not make it.
  pick(playerId, i) {
    if (!this.canPick(playerId, i)) return;
    this.lift(playerId, i);
    this.held[playerId] = null;
    const judge = this.other(playerId);
    const kind = this.maps[judge][i];
    this.events.push({ type: { own: 'right', blank: 'miss', trap: 'trap' }[kind], by: playerId, i });
    if (kind === 'own') return this.findWord(playerId, judge, i);
    if (kind === 'trap') {
      this.trap = i;
      const word = this.words[i];
      return this.finish([], 'A trap', `“${word[0].toUpperCase()}${word.slice(1)}”. ${short(this.allLeft)}`);
    }
    this.misses[judge].push(i);
    this.miss = i;
    if (this.phase === 'last') this.finish([], 'So close', short(this.allLeft));
    else this.phase = 'rest';
  }

  findWord(playerId, judge, i) {
    this.found[i] = playerId;
    if (this.phase === 'guess') this.clues.at(-1).got++;
    if (!this.allLeft) {
      const spare = this.limit - this.clues.length;
      const note = this.phase === 'last' ? 'With no clues left' : spare ? `${spare} ${spare === 1 ? 'clue' : 'clues'} to spare` : 'On the last clue';
      this.finish(this.players, 'Cracked it', note);
    } else if (this.phase === 'guess' && !this.left(judge)) this.phase = 'rest';
  }

  stop(playerId) {
    if (this.phase !== 'guess' || playerId !== this.guesser || !this.clues.at(-1).got) return;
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

  tick(now) {
    if (this.phase !== 'rest') return;
    this.restUntil ??= now + REST_MS[this.miss === null ? 'found' : 'miss'];
    if (now >= this.restUntil) this.nextTurn();
  }

  publicState() {
    const { words, phase, giver, guesser, limit, clues, found, misses, held, miss, trap, players, over } = this;
    return {
      words, phase, giver, guesser, limit, clues, found, misses, held, miss, trap,
      left: this.allLeft,
      done: Object.fromEntries(players.map((id) => [id, !this.left(id)])),
      maps: over ? this.maps : null,
    };
  }

  privateState(playerId) {
    return { map: this.maps[playerId] };
  }

  save() {
    const { events, ...rest } = this;
    return rest;
  }

  static load(saved) {
    return Object.assign(Object.create(Game.prototype), structuredClone(saved), { events: [] });
  }
}
