import { mulberry32 } from '../../shared/rng.js';
import { isWord, makeBoard, makeQuilt, nextStep, parFor, search, stockOf } from './board.js';
import { Lexicon, RARE } from './lexicon.js';
import { RUDE, WORDS } from './words.js';

const lexicon = new Lexicon(WORDS);
const shelf = { lexicon, rude: new Lexicon(RUDE), stock: stockOf(lexicon) };

// How long the end of a word stays up, so that everybody sees what happened.
const HOLD_MS = {
  sewn: (letters) => 1000 + letters * 170,
  tangled: () => 1900,
  cut: () => 1100,
};

const FIRST_SIZES = [3, 4, 4];
const sizeFor = (round) => FIRST_SIZES[round] ?? (round % 2 ? 5 : 4);

// The most threads that still earn three stars, and two. Set by letting made-up pairs who cannot talk play
// hundreds of quilts (see the test): about one in four gets three stars, and over four in five get at least two.
const limitsFor = (size, par) => [par + 2 * size - 5, par + 3 * size - 5];

function begin({ players, round, first, rng }) {
  const seed = Math.floor(rng() * 2 ** 32);
  const quilt = makeBoard(sizeFor(round), shelf, mulberry32(seed));
  return {
    players,
    size: quilt.size,
    letters: quilt.letters,
    seed: seed % 1000,
    limits: limitsFor(quilt.size, parFor(quilt, lexicon)),
    stitched: quilt.letters.map(() => false),
    threads: [],
    phase: 'play',
    path: [],
    starter: first,
    turn: first,
    moves: 0,
    hint: null,
  };
}

export class Game {
  constructor({ saved, ...setup }) {
    this.state = saved ?? begin(setup);
    this.quilt = makeQuilt(this.state.size, this.state.letters);
    this.heldSince = null;
    this.events = [];
  }

  get letters() { return this.state.letters; }
  get over() { return this.state.phase === 'done'; }
  get stars() {
    const { threads, limits } = this.state;
    return this.over ? 1 + limits.filter((limit) => threads.length <= limit).length : 0;
  }
  get keepsake() { return this.over ? { size: this.state.size, letters: this.state.letters } : null; }

  isWord() {
    return isWord(this.quilt, lexicon, this.state.path);
  }

  canGrow() {
    return search(this.quilt, lexicon, RARE, this.state.path, () => true);
  }

  canAdd(at) {
    const { path, letters } = this.state;
    return Number.isInteger(at) && at >= 0 && at < letters.length && !path.includes(at) && (!path.length || this.quilt.near[path.at(-1)].includes(at));
  }

  act(playerId, msg) {
    const { phase, players, turn, moves, path } = this.state;
    if (phase !== 'play' || playerId !== players[turn] || msg?.n !== moves) return;
    if (msg.do === 'add' && this.canAdd(msg.at)) this.add(msg.at);
    else if (msg.do === 'finish' && this.isWord()) this.end('sewn');
    else if (msg.do === 'cut' && path.length) this.end('cut');
    else if (msg.do === 'hint') this.light();
  }

  add(at) {
    const { path, players, turn } = this.state;
    if (!path.length) this.state.starter = turn;
    path.push(at);
    this.events.push({ type: 'stitch', by: players[turn], count: path.length });
    if (this.canGrow()) this.pass();
    else this.end(this.isWord() ? 'sewn' : 'tangled');
  }

  end(kind) {
    const { path, letters, players, starter, turn, stitched, threads } = this.state;
    threads.push({ kind, letters: path.map((at) => letters[at]), first: players[starter] });
    if (kind === 'sewn') path.forEach((at) => { stitched[at] = true; });
    this.events.push({ type: kind, by: players[turn], count: path.length });
    this.state.phase = kind;
    this.pass();
  }

  pass() {
    this.state.turn = 1 - this.state.turn;
    this.state.moves++;
    this.state.hint = null;
  }

  light() {
    const { path, stitched, players, turn } = this.state;
    this.state.hint = nextStep(this.quilt, lexicon, path, stitched);
    this.events.push({ type: 'lamp', by: players[turn] });
  }

  tick(now) {
    const { phase, path, stitched } = this.state;
    if (!HOLD_MS[phase]) return;
    this.heldSince ??= now;
    if (now - this.heldSince < HOLD_MS[phase](path.length)) return;
    this.heldSince = null;
    this.state.path = [];
    this.state.phase = stitched.includes(false) ? 'play' : 'done';
  }

  publicState() {
    const { size, letters, seed, limits, stitched, threads, phase, path, players, starter, turn, moves } = this.state;
    return {
      size, letters, seed, limits, stitched, threads, phase, moves,
      path: path.map((at, i) => ({ at, by: players[(starter + i) % 2] })),
      turn: players[turn],
      finishable: phase === 'play' && this.isWord(),
    };
  }

  privateState(playerId) {
    const { players, turn, hint } = this.state;
    return { hint: playerId === players[turn] ? hint : null };
  }

  save() { return this.state; }

  static load(saved) { return new Game({ saved }); }
}
