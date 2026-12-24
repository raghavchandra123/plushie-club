import { makeQuilt, search } from '../docs/games/patchwork/board.js';
import { COMMON, EVERYDAY, Lexicon } from '../docs/games/patchwork/lexicon.js';
import { Game } from '../docs/games/patchwork/logic.js';
import { hasRoom, joins, tally } from '../docs/games/patchwork/score.js';
import { WORDS } from '../docs/games/patchwork/words.js';
import { mulberry32, pick } from '../docs/shared/rng.js';

// Made-up players who cannot talk. Each knows nearly all everyday words and most common ones, but not the same ones, and
// only notices some of what is there: the more letters are still missing, the less likely.
const CLOTHS = [0, 1, 2, 3];
const LONGEST = 7;
const lexicon = new Lexicon(WORDS);
const knows = (who, node) => mulberry32(node * 104729 + who)() < (lexicon.levels[node] === EVERYDAY ? 0.97 : 0.65);

// What sewing a word in a cloth is worth to somebody who thinks ahead: a first piece may well be joined later on,
// and a second piece that does not touch has spoilt that.
function worth({ size, pieces }, cells, cloth) {
  const first = pieces.find((piece) => piece.cloth === cloth);
  if (joins(size, pieces, cloth, cells)) return 2 * cells.length + first.cells.length;
  return first ? cells.length - 0.5 * first.cells.length : 1.4 * cells.length;
}
const rooms = ({ pieces }) => CLOTHS.filter((cloth) => hasRoom(pieces, cloth));
const bestCloth = (state, cells) => rooms(state).reduce((a, b) => (worth(state, cells, b) > worth(state, cells, a) ? b : a));

const planning = {
  value: (state, cells) => worth(state, cells, bestCloth(state, cells)),
  cloth: bestCloth,
};

const KINDS = {
  careless: {
    value: (state, cells) => cells.length,
    cloth: (state, cells, rng) => pick(rooms(state), rng),
  },
  planning,
  // On its next turn it still sees the word it had in mind. That helps two more than eight, who seldom get a second letter.
  steady: { ...planning, remembers: true },
};

export function playAs(kind, seed, count = 2) {
  const { value, cloth, remembers = false } = KINDS[kind];
  const rng = mulberry32(seed + 5000);
  const players = Array.from({ length: count }, (_, i) => i);
  const game = new Game({ players, round: 0, first: 0, rng: mulberry32(seed), keepsake: null });
  const quilt = makeQuilt(game.state.size, game.state.letters);
  const aims = players.map(() => null);
  while (!game.over) {
    const state = game.publicState();
    if (state.phase !== 'play') { game.tick(0, players); game.tick(1e5, players); continue; }
    const say = (what, rest) => game.act(state.turn, { do: what, n: state.moves, ...rest });
    const from = state.path.map((p) => p.at);
    const gone = state.pieces.flatMap((piece) => piece.cells);
    const seen = [];
    search(quilt, lexicon, COMMON, from, (cells, node) => {
      const missing = Math.max(0, cells.length - 2 - from.length * 0.7);
      if (cells.length <= LONGEST && knows(state.turn, node) && (rng() < 0.6 ** missing || (remembers && aims[state.turn] === cells.join()))) seen.push([...cells]);
    }, gone);
    const values = seen.map((cells) => value(state, cells) ** 2);
    const nowWorth = state.finishable ? value(state, from) ** 2 : 0;
    if (nowWorth && rng() < nowWorth / (nowWorth + 0.5 * Math.max(0, ...values))) say('sew', { cloth: cloth(state, from, rng) });
    else if (seen.length) {
      let roll = rng() * values.reduce((sum, v) => sum + v, 0);
      const aim = seen[Math.max(0, values.findIndex((v) => (roll -= v) <= 0))];
      aims[state.turn] = aim.join();
      say('add', { at: aim[from.length] });
    } else if (nowWorth) say('sew', { cloth: cloth(state, from, rng) });
    else {
      const free = (from.length ? quilt.near[from.at(-1)] : quilt.letters.map((_, at) => at)).filter((at) => !from.includes(at) && !gone.includes(at));
      const likely = free.filter((at) => search(quilt, lexicon, COMMON, [...from, at], () => true, gone));
      if (likely.length && rng() < 0.8) say('add', { at: pick(likely, rng) });
      else if (from.length) say('cut');
      else say('add', { at: pick(free, rng) });
    }
  }
  const { pieces, needles } = game.state;
  const { total, cloths } = tally(game.state);
  return { points: total, words: pieces.length, needles, joined: cloths.filter((c) => c.joined).length };
}
