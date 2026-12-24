import { Lexicon, RARE } from '../patchwork/lexicon.js';
import { RUDE, WORDS } from '../patchwork/words.js';
import { winTitle } from '../../shared/winners.js';
import { larderOf, serve } from './letters.js';

export const READY_MS = 3500;
export const SECONDS = 120;
const SHORTEST = 3;

export const lexicon = new Lexicon(WORDS);
const kitchen = { lexicon, rude: new Lexicon(RUDE), larder: larderOf(lexicon) };

export const pointsFor = (length) => ((length - 1) * (length - 2)) / 2;
const points = (n) => `${n} ${n === 1 ? 'point' : 'points'}`;
const bestOf = (words) => words.reduce((best, one) => (!best || one.points > best.points ? one : best), null);

export class Game {
  constructor({ players, plushies, rng, keepsake }) {
    const size = players.length > 3 ? 6 : 5;
    const cells = Array.from({ length: size * size }, (_, i) => i);
    this.rng = rng;
    this.events = [];
    this.ends = null;
    this.state = {
      players, plushies, size, past: keepsake?.best ?? null,
      tiles: serve(size, cells.map(() => ''), cells, kitchen, rng).map((letter, id) => ({ id, letter })),
      phase: 'ready', left: READY_MS, scores: players.map(() => 0), words: [],
    };
  }

  get over() { return this.state.phase === 'over'; }

  get result() {
    if (!this.over) return null;
    const { players, plushies, scores } = this.state;
    const most = Math.max(...scores);
    if (!most) return { winners: [], title: 'Still peckish', note: 'Nobody ate a word' };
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
    if (seat < 0 || msg?.do !== 'eat' || this.state.phase !== 'play' || this.ends === null || !this.isPath(msg.ids)) return;
    this.eat(seat, msg.ids);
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
    const word = eaten.map((tile) => tile.letter).join('').toLowerCase();
    if (lexicon.level(word) < RARE) return refuse('word');
    const worth = pointsFor(word.length);
    words.push({ seat, word, points: worth });
    scores[seat] += worth;
    this.refill(ids.map((id) => this.cellOf(id)));
    this.events.push({ type: 'ate', by, word, points: worth, ids });
  }

  // The clock only runs while at least two are here.
  tick(now, here) {
    const { state } = this;
    if (this.over) return;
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
      Object.assign(state, { phase: 'play', left: SECONDS * 1000 });
      this.ends = now + state.left;
      this.events.push({ type: 'start' });
    } else {
      state.phase = 'over';
      this.ends = null;
      this.events.push({ type: 'stop' });
    }
  }

  refill(gaps) {
    const { size, tiles } = this.state;
    const letters = serve(size, tiles.map((tile) => tile.letter), gaps, kitchen, this.rng);
    for (const cell of gaps) tiles[cell] = { id: tiles[cell].id + tiles.length, letter: letters[cell] };
  }

  publicState() {
    const { size, tiles, phase, left, scores, words } = this.state;
    return {
      size, phase, scores,
      tiles,
      ends: this.ends,
      left: this.ends === null ? left : null,
      counts: scores.map((_, seat) => words.filter((one) => one.seat === seat).length),
      best: scores.map((_, seat) => bestOf(words.filter((one) => one.seat === seat))),
    };
  }

  // Nothing is secret here: everybody sees the same tray.
  privateState() { return {}; }

  save() { return this.state; }

  static load(saved, { rng }) {
    return Object.assign(Object.create(Game.prototype), { state: structuredClone(saved), rng, events: [], ends: null });
  }
}
