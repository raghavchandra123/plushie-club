// Plays thousands of rounds and matches between four kinds of player and prints how good the games are.
// Usage: node tools/guard.mjs node test/seesaw.balance.mjs [rounds per line for two] [matches per line] [deals per size]
import { BANDS, HANDS, TABLES, deal, sizesFor } from '../docs/games/seesaw/deal.js';
import { Game } from '../docs/games/seesaw/logic.js';
import { SLACK, comfort, misjudge, playOut } from '../docs/games/seesaw/trial.js';
import { mulberry32, pick, shuffle } from '../docs/shared/rng.js';

const ROUNDS = Number(process.argv[2] ?? 1000);
const MATCHES = Number(process.argv[3] ?? 200);
const DEALS = Number(process.argv[4] ?? 200);
const LOOKS = 60;
const EYE = 0.27;
const rng = mulberry32(2024);
const moves = (hand) => hand.flatMap((card) => [-1, 1].map((side) => ({ card, side })));
const best = (list, score) => list.map((move) => [score(move), move]).reduce((a, b) => (b[0] > a[0] ? b : a))[1];
const within = (share, band) => share >= BANDS[band][0] - SLACK && share <= BANDS[band][1] + SLACK;
const heavyOnes = (bands) => bands.filter((band) => BANDS[band][0] > 1).length;
const some = ([least, most]) => least + (most - least) * rng();

// What a player can tell about the other hand: how many cards are left, how many of them are marked as heavy,
// and what has already come out of it.
function imagine({ left, heavy, out }) {
  const fits = HANDS[5].map((hand) => {
    const rest = [...hand];
    for (const share of out) {
      const at = rest.findIndex((band) => within(share, band));
      if (at < 0) return null;
      rest.splice(at, 1);
    }
    return rest;
  }).filter((rest) => rest?.length === left && heavyOnes(rest) === heavy);
  return pick(fits, rng).map((band) => some(BANDS[band]));
}

const PLAYERS = {
  // Puts just anything on the side that is up.
  thoughtless: ({ lean, hand }) => ({ card: pick(hand, rng), side: lean > 0 ? -1 : 1 }),
  // Always makes the beam as level as it can.
  leveller: ({ lean, hand }) => best(moves(hand), ({ card, side }) => -Math.abs(lean + side * card.guess)),
  // Puts on anything that seems safe.
  careless(view) {
    const fine = moves(view.hand).filter(({ card, side }) => Math.abs(view.lean + side * card.guess) <= 0.85);
    return fine.length ? pick(fine, rng) : PLAYERS.leveller(view);
  },
  // Between two, imagines how the round could go on after each move, and leaves the other one the worst of it.
  thinker(view) {
    const { lean, hand, eye, other, room } = view;
    const ease = ({ card, side }) => Math.min(1.1, comfort(lean, card.guess, side));
    const most = Math.max(...moves(hand).map(ease));
    const worlds = Array.from({ length: LOOKS }, () => ({
      mine: hand.map((card) => ({ card, guess: card.guess, share: misjudge(card.guess, eye, rng) })),
      theirs: imagine(other).map((share) => ({ share, guess: misjudge(share, eye, rng) })),
    }));
    return best(moves(hand).filter((move) => ease(move) >= most * 0.75), ({ card, side }) => {
      let won = rng() * 1e-6;
      for (const { mine, theirs } of worlds) {
        const after = lean + side * mine.find((c) => c.card === card).share;
        if (Math.abs(after) > 1) continue;
        const loser = playOut(after, [mine.filter((c) => c.card !== card), [...theirs]], 1, room - 1, rng);
        won += loser === 0 ? 0 : loser === null ? 0.5 : 1;
      }
      return won;
    });
  },
};

// Plays the round that a game has just dealt. Players are given by seat. Returns the seat that loses, or null.
function playRound({ limit, hands, turn }, players) {
  const count = hands.length;
  const { room } = sizesFor(count);
  const held = hands.map((hand, seat) => hand.map((t) => ({ t, share: t.kg / limit, guess: misjudge(t.kg / limit, players[seat].eye, rng) })));
  const out = hands.map(() => []);
  let lean = 0;
  for (let placed = 0; placed < room; placed++) {
    const seat = (turn + placed) % count;
    const next = (seat + 1) % count;
    const other = { left: held[next].length, heavy: held[next].filter((c) => c.share > 1).length, out: out[next] };
    const { eye, is } = players[seat];
    const { card, side } = PLAYERS[is]({ lean, hand: held[seat], eye, other, room: room - placed });
    held[seat].splice(held[seat].indexOf(card), 1);
    out[seat].push(card.share);
    lean += side * card.share;
    if (Math.abs(lean) > 1 + SLACK) return { loser: seat, placed: placed + 1, used: out.flat() };
  }
  return { loser: null, placed: room };
}

const percent = (part, whole) => `${Math.round((100 * part) / whole)}%`;
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

const PAIRS = [
  ['thinker', 0.27, 'thinker', 0.27], ['thinker', 0.27, 'leveller', 0.27], ['thinker', 0.27, 'careless', 0.27], ['leveller', 0.27, 'careless', 0.27],
  ['thinker', 0.15, 'thinker', 0.4], ['leveller', 0.15, 'leveller', 0.4], ['thinker', 0.15, 'thinker', 0.15], ['thinker', 0.4, 'thinker', 0.4],
];
const lengths = Array(11).fill(0);
console.table(PAIRS.map(([a, eyeA, b, eyeB]) => {
  const seen = { won: 0, starter: 0, draws: 0, placed: 0, inside: 0 };
  for (let i = 0; i < ROUNDS; i++) {
    const turn = i % 2;
    const { limit, hands } = deal(TABLES[(i >> 1) % TABLES.length], { rng });
    const { loser, placed } = playRound({ limit, hands: turn ? hands.reverse() : hands, turn }, [{ is: a, eye: eyeA }, { is: b, eye: eyeB }]);
    seen.placed += placed;
    lengths[placed]++;
    seen.inside += placed >= 5 && placed <= 9;
    if (loser === null) seen.draws++;
    else {
      seen.won += loser === 1;
      seen.starter += loser !== turn;
    }
  }
  const decided = ROUNDS - seen.draws;
  return { first: `${a} ±${eyeA * 100}%`, second: `${b} ±${eyeB * 100}%`, 'first wins': percent(seen.won, decided), 'starter wins': percent(seen.starter, decided), draws: percent(seen.draws, ROUNDS), placed: (seen.placed / ROUNDS).toFixed(1), '5 to 9': percent(seen.inside, ROUNDS) };
}));
console.log(`things placed: ${lengths.map((n, i) => (n ? `${i}: ${percent(n, ROUNDS * PAIRS.length)}` : '')).filter(Boolean).join(', ')}`);

// Whole matches in the real game between so many players of a kind.
function playMatch(count, is) {
  const ids = Array.from({ length: count }, (_, seat) => `p${seat}`);
  const first = Math.floor(rng() * ids.length);
  const game = new Game({ players: ids, plushies: ids.map(() => 'henry'), first, rng, keepsake: null });
  const rounds = [];
  while (!game.isDecided) {
    const { state } = game;
    const starter = state.turn;
    const { loser, placed } = playRound(state, ids.map(() => ({ is, eye: EYE })));
    rounds.push({ loser, placed, place: loser === null ? null : (loser - starter + count) % count });
    state.used.push(...state.hands.flat().slice(0, placed).map((t) => t.id));
    if (loser !== null) state.chips[loser]--;
    state.phase = loser === null ? 'draw' : 'crash';
    if (!game.isDecided) game.goOn();
  }
  return { rounds, winners: game.winners };
}

const SIZES = [2, 3, 4, 5, 6, 7, 8];
console.table(SIZES.flatMap((count) => ['leveller', 'careless'].map((kind) => {
  const matches = Array.from({ length: MATCHES }, () => playMatch(count, kind));
  const rounds = matches.flatMap((m) => m.rounds);
  const lost = rounds.filter((r) => r.loser !== null);
  const long = matches.map((m) => m.rounds.length).sort((a, b) => a - b);
  const sharesOf = (key) => Array.from({ length: count }, (_, i) => Math.round((100 * lost.filter((r) => r[key] === i).length) / lost.length)).join(' ');
  return {
    players: `${count} ${kind}`,
    rounds: `${mean(long).toFixed(1)} (${long[Math.floor(MATCHES * 0.1)]} to ${long[Math.floor(MATCHES * 0.9)]})`,
    draws: percent(rounds.length - lost.length, rounds.length),
    'tips at': mean(lost.map((r) => r.placed)).toFixed(1),
    'loses, by seat': sharesOf('loser'),
    'loses, by place': sharesOf('place'),
    winners: mean(matches.map((m) => m.winners.length)).toFixed(1),
  };
})));

// How often one player loses a round among careless ones, on the same deals and in the same seats.
const WAYS = [['thoughtless', 0.27], ['careless', 0.4], ['careless', 0.27], ['leveller', 0.27], ['leveller', 0.15]];
console.table(SIZES.map((count) => {
  const deals = Array.from({ length: DEALS }, (_, i) => deal(TABLES[i % TABLES.length], { count, line: shuffle([...Array(count).keys()], rng), rng })).filter(Boolean);
  const losses = ({ limit, hands }, one) => hands.filter((_, seat) => playRound({ limit, hands, turn: 0 }, hands.map((_, i) => (i === seat ? one : { is: 'careless', eye: EYE }))).loser === seat).length;
  const share = (one) => mean(deals.map((d) => losses(d, one))) / count;
  return { players: count, ...Object.fromEntries(WAYS.map(([is, eye]) => [`${is} ±${eye * 100}%`, percent(share({ is, eye }), 1)])) };
}));
