import { Lexicon, RARE } from '../patchwork/lexicon.js';
import { RUDE, WORDS } from '../patchwork/words.js';
import { winTitle } from '../../shared/winners.js';
import { KINDS } from './kinds.js';
import { larderOf, serve } from './letters.js';

export const READY_MS = 3500;
const SHORTEST = 3;

export const lexicon = new Lexicon(WORDS);
const kitchen = { lexicon, rude: new Lexicon(RUDE), larder: larderOf(lexicon) };

const points = (n) => `${n} ${n === 1 ? 'point' : 'points'}`;
const bestOf = (words) => words.reduce((best, one) => (!best || one.word.length > best.word.length ? one : best), null);

export class Game {
  constructor({ players, plushies, rng, keepsake }) {
    this.rng = rng;
    this.events = [];
    this.ends = null;
    this.now = null;
    this.state = {
      players, plushies, past: keepsake?.best ?? null,
      phase: 'choose', kind: null, size: null, tiles: [], left: null, scores: players.map(() => 0), words: [],
    };
  }

  get over() { return this.state.phase === 'over'; }

  get isClassic() { return this.state.kind === 'classic'; }

  get result() {
    if (!this.over) return null;
    const { players, plushies, scores, words } = this.state;
    const most = Math.max(...scores);
    if (!most) {
      const [title, note] = !this.isClassic ? ['Still peckish', 'Nobody ate a word'] : words.length ? ['Great minds', 'Every word cancelled out'] : ['Lost for words', 'Nobody found one'];
      return { winners: [], title, note };
    }
    const seats = [...scores.keys()].filter((seat) => scores[seat] === most);
    return { winners: seats.map((seat) => players[seat]), title: winTitle(seats.map((seat) => plushies[seat])), note: `${points(most)}${seats[1] ? ' each' : ''}` };
  }

  get keepsake() {
    if (!this.over) return null;
    const { words, plushies, past } = this.state;
    const best = bestOf(words);
    return { best: best && best.word.length > (past?.word.length ?? 0) ? { word: best.word, plushie: plushies[best.seat] } : past };
  }

  act(playerId, msg) {
    const seat = this.state.players.indexOf(playerId);
    if (seat < 0) return;
    if (msg?.do === 'choose') this.choose(msg.kind);
    if (msg?.do !== 'eat' || this.state.phase !== 'play' || this.ends === null || !this.isPath(msg.ids)) return;
    if (this.isClassic) this.find(seat, msg.ids);
    else this.eat(seat, msg.ids);
  }

  choose(kind) {
    const { state } = this;
    if (state.phase !== 'choose' || typeof kind !== 'string' || !Object.hasOwn(KINDS, kind)) return;
    const size = KINDS[kind].sizes[state.players.length > 3 ? 1 : 0];
    const cells = Array.from({ length: size * size }, (_, i) => i);
    const tiles = serve(size, cells.map(() => ''), cells, kitchen, this.rng).map((letter, id) => ({ id, letter }));
    Object.assign(state, { kind, size, tiles, phase: 'ready', left: READY_MS });
    if (this.now) this.ends = this.now + READY_MS;
  }

  // A biscuit's number says where it lies, and a fresh one in the same place has another number.
  cellOf(id) { return id % this.state.tiles.length; }

  isPath(ids) {
    const { size, tiles } = this.state;
    if (!Array.isArray(ids) || ids.length > tiles.length || !ids.every((id) => Number.isInteger(id) && id >= 0)) return false;
    const cells = ids.map((id) => this.cellOf(id));
    const touch = (a, b) => Math.max(Math.abs((a % size) - (b % size)), Math.abs(Math.floor(a / size) - Math.floor(b / size))) === 1;
    const long = cells.reduce((sum, cell) => sum + tiles[cell].letter.length, 0);
    return long >= SHORTEST && new Set(cells).size === cells.length && cells.slice(1).every((cell, i) => touch(cells[i], cell));
  }

  eat(seat, ids) {
    const { players, tiles, words, scores } = this.state;
    const by = players[seat];
    const eaten = ids.map((id) => tiles[this.cellOf(id)]);
    const refuse = (why) => this.events.push({ type: 'no', by, why, ids });
    if (eaten.some((tile, i) => tile.id !== ids[i])) return refuse('gone');
    const word = this.read(ids);
    if (lexicon.level(word) < RARE) return refuse('word');
    const points = KINDS.fresh.worth(word.length);
    words.push({ seat, word, points });
    scores[seat] += points;
    this.refill(ids.map((id) => this.cellOf(id)));
    this.events.push({ type: 'ate', by, word, points, ids });
  }

  // Everybody hears that something was found, and only the finder what it was.
  find(seat, ids) {
    const { players, words } = this.state;
    const by = players[seat];
    const word = this.read(ids);
    const why = lexicon.level(word) < RARE ? 'word' : words.some((one) => one.seat === seat && one.word === word) && 'had';
    if (why) return this.events.push({ type: 'no', by, why, ids });
    words.push({ seat, word, points: KINDS.classic.worth(word.length) });
    this.events.push({ type: 'found', by, ids });
  }

  read(ids) { return ids.map((id) => this.state.tiles[this.cellOf(id)].letter).join('').toLowerCase(); }

  isShared({ word }) { return this.state.words.filter((one) => one.word === word).length > 1; }

  // The clock only runs while at least two are here.
  tick(now, here) {
    const { state } = this;
    this.now = now;
    if (this.over || state.phase === 'choose') return;
    if (here.length < 2) {
      this.ends = null;
      return;
    }
    this.ends ??= now + state.left;
    state.left = Math.max(0, this.ends - now);
    if (!state.left) this.next(now);
  }

  next(now) {
    const { state } = this;
    if (state.phase === 'ready') {
      Object.assign(state, { phase: 'play', left: KINDS[state.kind].seconds * 1000 });
      this.ends = now + state.left;
      this.events.push({ type: 'start' });
    } else {
      state.phase = 'over';
      this.ends = null;
      if (this.isClassic) for (const one of state.words) if (!this.isShared(one)) state.scores[one.seat] += one.points;
      this.events.push({ type: 'stop' });
    }
  }

  refill(gaps) {
    const { size, tiles } = this.state;
    const letters = serve(size, tiles.map((tile) => tile.letter), gaps, kitchen, this.rng);
    for (const cell of gaps) tiles[cell] = { id: tiles[cell].id + tiles.length, letter: letters[cell] };
  }

  publicState() {
    const { kind, size, tiles, phase, left, scores, words } = this.state;
    const of = (seat) => words.filter((one) => one.seat === seat);
    return {
      kind, size, phase, scores,
      tiles,
      ends: this.ends,
      left: this.ends === null ? left : null,
      counts: scores.map((_, seat) => of(seat).length),
      best: this.isClassic ? null : scores.map((_, seat) => bestOf(of(seat))),
      lists: this.isClassic && this.over ? scores.map((_, seat) => this.listOf(of(seat))) : null,
    };
  }

  // What counts comes first, and the longest words before the others.
  listOf(words) {
    return words.map((one) => ({ word: one.word, shared: this.isShared(one) }))
      .sort((a, b) => a.shared - b.shared || b.word.length - a.word.length || (a.word < b.word ? -1 : 1));
  }

  privateState(playerId) {
    const { players, words } = this.state;
    return { words: this.isClassic ? words.filter((one) => players[one.seat] === playerId).map((one) => one.word) : [] };
  }

  save() { return this.state; }

  static load(saved, { rng }) {
    return Object.assign(Object.create(Game.prototype), { state: structuredClone(saved), rng, events: [], ends: null, now: null });
  }
}
