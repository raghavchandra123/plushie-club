import { CLOTH_COUNT } from '../../shared/fabric.js';
import { nextLevel } from '../../shared/level.js';
import { mulberry32 } from '../../shared/rng.js';
import { isWord, makeBoard, makeQuilt, search, stockOf } from './board.js';
import { COMMON, Lexicon, RARE } from './lexicon.js';
import { hasRoom, joins, NEEDLES, PLACES, tally } from './score.js';
import { RUDE, WORDS } from './words.js';

const lexicon = new Lexicon(WORDS);
const shelf = { lexicon, rude: new Lexicon(RUDE), stock: stockOf(lexicon) };

// How long the end of a word stays up, so that everybody sees what happened.
const HOLD_MS = {
  sewn: (letters) => 1500 + letters * 130,
  snapped: () => 1900,
  cut: () => 1500,
};

// Set by letting made-up pairs who cannot talk sew 1500 quilts (test/patchwork.bots.js). Those who plan their cloths reach
// the first target 56 times in 100 and the last one 4 times. Those who do not plan reach the first one 17 times.
const FIRST_TARGET = 48;
const STEP = 3;
const LAST_TARGET = 63;
const TOP = (LAST_TARGET - FIRST_TARGET) / STEP;
export const targetFor = (level) => FIRST_TARGET + STEP * Math.min(level, TOP);

function begin({ players, first, rng, keepsake }) {
  const { size, letters } = makeBoard(shelf, mulberry32(Math.floor(rng() * 2 ** 32)));
  const level = keepsake?.level ?? 0;
  return {
    players, size, letters, level,
    target: targetFor(level),
    best: keepsake?.best ?? 0,
    pieces: [],
    needles: NEEDLES,
    phase: 'play',
    path: [],
    starter: first,
    turn: first,
    moves: 0,
  };
}

export class Game {
  constructor({ saved, ...setup }) {
    this.state = saved ?? begin(setup);
    this.quilt = makeQuilt(this.state.size, this.state.letters);
    this.heldSince = null;
    this.events = [];
  }

  get over() { return this.state.phase === 'done'; }
  get points() { return tally(this.state).total; }
  get won() { return this.over && this.points >= this.state.target; }

  get result() {
    if (!this.over) return null;
    const { players, target, best } = this.state;
    const isBest = this.won && best > 0 && this.points > best;
    return {
      winners: this.won ? players : [],
      title: this.won ? 'Sewn up' : 'Frayed',
      note: isBest ? `New best: ${this.points}` : `${this.points}, and you needed ${target}`,
    };
  }

  get keepsake() {
    if (!this.over) return null;
    const { size, letters, pieces, best, level } = this.state;
    const cloths = letters.map((_, at) => pieces.find((piece) => piece.cells.includes(at))?.cloth ?? null);
    return { size, letters, cloths, best: Math.max(best, this.points), level: nextLevel(level, this.won, TOP) };
  }

  get sewn() { return this.state.pieces.flatMap((piece) => piece.cells); }
  isWord() { return isWord(this.quilt, lexicon, this.state.path); }
  canGrow() { return search(this.quilt, lexicon, RARE, this.state.path, () => true, this.sewn); }

  canAdd(at) {
    const { path, letters } = this.state;
    return Number.isInteger(at) && at >= 0 && at < letters.length && !path.includes(at) && !this.sewn.includes(at)
      && (!path.length || this.quilt.near[path.at(-1)].includes(at));
  }

  canSew(cloth) {
    return Number.isInteger(cloth) && cloth >= 0 && cloth < CLOTH_COUNT && hasRoom(this.state.pieces, cloth) && this.isWord();
  }

  act(playerId, msg) {
    const { phase, players, turn, moves, path } = this.state;
    if (phase !== 'play' || playerId !== players[turn] || msg?.n !== moves) return;
    if (msg.do === 'add' && this.canAdd(msg.at)) this.add(msg.at);
    else if (msg.do === 'sew' && this.canSew(msg.cloth)) this.sew(msg.cloth);
    else if (msg.do === 'cut' && path.length) this.lose('cut');
  }

  add(at) {
    const { path, players, turn } = this.state;
    if (!path.length) this.state.starter = turn;
    path.push(at);
    this.events.push({ type: 'added', by: players[turn], count: path.length });
    if (this.isWord() || this.canGrow()) this.pass();
    else this.lose('snapped');
  }

  sew(cloth) {
    const { path, size, pieces } = this.state;
    const joined = joins(size, pieces, cloth, path);
    pieces.push({ cloth, cells: [...path] });
    this.close('sewn', { cloth, joined });
  }

  lose(how) {
    this.state.needles--;
    this.close(how);
  }

  close(phase, more = {}) {
    const { path, players, turn } = this.state;
    this.events.push({ type: phase, by: players[turn], count: path.length, ...more });
    this.state.phase = phase;
    this.pass();
  }

  pass() {
    this.state.turn = 1 - this.state.turn;
    this.state.moves++;
  }

  tick(now) {
    const { phase, path } = this.state;
    if (!HOLD_MS[phase]) return;
    this.heldSince ??= now;
    if (now - this.heldSince < HOLD_MS[phase](path.length)) return;
    this.heldSince = null;
    this.state.path = [];
    this.state.phase = this.isFinished() ? 'done' : 'play';
  }

  isFinished() {
    const { needles, pieces } = this.state;
    return !needles || pieces.length === CLOTH_COUNT * PLACES || !search(this.quilt, lexicon, COMMON, [], () => true, this.sewn);
  }

  publicState() {
    const { size, letters, target, pieces, needles, phase, path, players, starter, turn, moves } = this.state;
    return {
      size, letters, target, pieces, needles, phase, moves,
      path: path.map((at, i) => ({ at, by: players[(starter + i) % 2] })),
      turn: players[turn],
      finishable: phase === 'play' && this.isWord(),
    };
  }

  privateState() { return {}; }
  save() { return this.state; }
  static load(saved) { return new Game({ saved }); }
}
