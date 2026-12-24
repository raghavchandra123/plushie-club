import { shuffle } from '../../shared/rng.js';
import { KINDS, LOOKALIKES, PICTURES } from './pictures.js';

const BOARDS = [{ count: 9, each: 2 }, { count: 12, each: 3 }, { count: 16, each: 4 }, { count: 16, each: 4 }, { count: 16, each: 4 }, { count: 20, each: 5 }];
// The most clues that still earn three and two stars, by how many pictures each player has.
const GOALS = { 2: [3, 5], 3: [4, 6], 4: [5, 7], 5: [6, 9] };
const REST_MS = { right: 1800, wrong: 2800 };
const RECENT = 100;

const kindOf = new Map(Object.entries(KINDS).flatMap(([kind, names]) => names.map((name) => [name, kind])));

export function starsFor(each, clues) {
  const [three, two] = GOALS[each];
  return clues <= three ? 3 : clues <= two ? 2 : 1;
}

export function dealBoard(count, recent, rng) {
  const most = Math.ceil(count / 6);
  const board = [];
  const fits = (name) => board.filter((other) => kindOf.get(other) === kindOf.get(name)).length < most
    && !LOOKALIKES.some((group) => group.includes(name) && group.some((other) => board.includes(other)));
  for (const name of shuffle(PICTURES.filter((p) => !recent.includes(p)), rng)) {
    if (board.length < count && fits(name)) board.push(name);
  }
  return board;
}

export class Game {
  constructor({ players, round, first, rng, keepsake = null }) {
    const { count, each } = BOARDS[Math.min(round, BOARDS.length - 1)];
    const recent = keepsake?.recent ?? [];
    this.players = players;
    this.each = each;
    this.pictures = dealBoard(count, recent, rng);
    this.owner = shuffle(this.pictures.map((_, i) => (i < each ? players[0] : i < 2 * each ? players[1] : null)), rng);
    this.found = this.pictures.map(() => false);
    this.misses = { [players[0]]: [], [players[1]]: [] };
    this.clues = [];
    this.giver = players[first];
    this.keepsake = { recent: [...this.pictures, ...recent].slice(0, RECENT) };
    this.events = [];
    this.over = false;
    this.stars = 0;
    this.openTurn();
  }

  get guesser() {
    return this.players.find((id) => id !== this.giver);
  }

  hidden(id) {
    return this.owner.filter((owner, i) => owner === id && !this.found[i]).length;
  }

  openTurn() {
    Object.assign(this, { phase: 'clue', count: null, got: 0, held: null, wrong: null, restUntil: null });
  }

  rest() {
    this.phase = 'rest';
  }

  nextTurn() {
    if (this.found.filter(Boolean).length === 2 * this.each) return this.finish();
    if (this.hidden(this.guesser)) this.giver = this.guesser;
    this.openTurn();
    this.events.push({ type: 'turn', giver: this.giver });
  }

  finish() {
    this.phase = 'over';
    this.over = true;
    this.stars = starsFor(this.each, this.clues.length);
  }

  act(playerId, msg) {
    if (this.phase === 'clue' && playerId === this.giver && msg?.do === 'clue') this.clue(msg.n);
    else if (this.phase === 'guess' && playerId === this.guesser) {
      if (msg?.do === 'pick') this.pick(msg.i);
      else if (msg?.do === 'sew') this.sew(msg.i);
      else if (msg?.do === 'stop') this.stop();
    }
  }

  clue(n) {
    if (!Number.isInteger(n) || n < 1 || n > this.hidden(this.giver)) return;
    this.phase = 'guess';
    this.count = n;
    this.clues.push(this.giver);
    this.events.push({ type: 'clue', giver: this.giver, n });
  }

  pick(i) {
    if (!Number.isInteger(i) || !(i in this.pictures) || i === this.held) return;
    if (this.found[i] || this.misses[this.giver].includes(i)) return;
    this.held = i;
    this.events.push({ type: 'pick', i });
  }

  // The phone names the picture it showed lifted, in case its last pick has not arrived yet.
  sew(i) {
    this.pick(i);
    if (this.held === null || i !== this.held) return;
    this.held = null;
    if (this.owner[i] !== this.giver) {
      this.misses[this.giver].push(i);
      this.wrong = i;
      this.events.push({ type: 'wrong', giver: this.giver, i });
      return this.rest();
    }
    this.found[i] = true;
    this.got++;
    this.events.push({ type: 'right', giver: this.giver, i });
    if (this.got === this.count) this.rest();
  }

  stop() {
    if (!this.got) return;
    this.events.push({ type: 'stop' });
    this.nextTurn();
  }

  tick(now) {
    if (this.phase !== 'rest') return;
    this.restUntil ??= now + REST_MS[this.wrong === null ? 'right' : 'wrong'];
    if (now >= this.restUntil) this.nextTurn();
  }

  publicState() {
    const { pictures, phase, giver, guesser, count, got, held, wrong, misses, clues, players, each } = this;
    return {
      pictures, phase, giver, guesser, count, got, held, wrong, misses, clues, each,
      goals: GOALS[each],
      found: this.found.map((done, i) => (done ? this.owner[i] : null)),
      hidden: Object.fromEntries(players.map((id) => [id, this.hidden(id)])),
    };
  }

  privateState(playerId) {
    return { mine: [...this.owner.keys()].filter((i) => this.owner[i] === playerId) };
  }

  save() {
    const { events, ...rest } = this;
    return rest;
  }

  static load(saved) {
    return Object.assign(Object.create(Game.prototype), structuredClone(saved), { events: [] });
  }
}
