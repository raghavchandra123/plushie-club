// Plays thousands of rounds between three kinds of player and prints how good the games are.
// Usage: node tools/guard.mjs node test/seesaw.balance.mjs [rounds per line]
import { BANDS, HANDS, TABLES, deal } from '../docs/games/seesaw/deal.js';
import { SLACK, comfort, misjudge, playOut } from '../docs/games/seesaw/trial.js';
import { mulberry32, pick } from '../docs/shared/rng.js';

const ROUNDS = Number(process.argv[2] ?? 1000);
const LOOKS = 60;
const rng = mulberry32(2024);
const moves = (hand) => hand.flatMap((card) => [-1, 1].map((side) => ({ card, side })));
const best = (list, score) => list.map((move) => [score(move), move]).reduce((a, b) => (b[0] > a[0] ? b : a))[1];
const bandOf = (share) => Object.keys(BANDS).find((band) => share <= BANDS[band][1] + SLACK);
const heavyOnes = (bands) => bands.filter((band) => band === 'h').length;

// What a player can tell about the other hand: how many cards are left, how many of them are marked as heavy,
// and what has already come out of it.
function imagine({ left, heavy, out }) {
  const fits = HANDS.map((hand) => {
    const rest = [...hand];
    for (const share of out) {
      const at = rest.indexOf(bandOf(share));
      if (at < 0) return null;
      rest.splice(at, 1);
    }
    return rest;
  }).filter((rest) => rest?.length === left && heavyOnes(rest) === heavy);
  return pick(fits, rng).map((band) => BANDS[band][0] + (BANDS[band][1] - BANDS[band][0]) * rng());
}

const PLAYERS = {
  // Always makes the beam as level as it can.
  leveller: ({ lean, hand }) => best(moves(hand), ({ card, side }) => -Math.abs(lean + side * card.guess)),
  // Puts on anything that seems safe.
  careless(view) {
    const fine = moves(view.hand).filter(({ card, side }) => Math.abs(view.lean + side * card.guess) <= 0.85);
    return fine.length ? pick(fine, rng) : PLAYERS.leveller(view);
  },
  // Imagines how the round could go on after each move, and leaves the other player the worst of it.
  thinker(view) {
    const { lean, hand, eye } = view;
    const ease = ({ card, side }) => Math.min(1.1, comfort(lean, card.guess, side));
    const most = Math.max(...moves(hand).map(ease));
    const worlds = Array.from({ length: LOOKS }, () => ({
      mine: hand.map((card) => ({ card, guess: card.guess, share: misjudge(card.guess, eye, rng) })),
      theirs: imagine(view.other).map((share) => ({ share, guess: misjudge(share, eye, rng) })),
    }));
    return best(moves(hand).filter((move) => ease(move) >= most * 0.75), ({ card, side }) => {
      let won = rng() * 1e-6;
      for (const { mine, theirs } of worlds) {
        const after = lean + side * mine.find((c) => c.card === card).share;
        if (Math.abs(after) > 1) continue;
        const loser = playOut(after, [mine.filter((c) => c.card !== card), [...theirs]], 1, rng);
        won += loser === 1 ? 1 : loser === null ? 0.5 : 0;
      }
      return won;
    });
  },
};

function round({ limit, hands }, players) {
  const held = hands.map((hand, seat) => hand.map((t) => ({ share: t.kg / limit, guess: misjudge(t.kg / limit, players[seat].eye, rng) })));
  const out = [[], []];
  let lean = 0;
  for (let placed = 0; placed < 10; placed++) {
    const seat = placed % 2;
    const { eye, is } = players[seat];
    const { card, side } = PLAYERS[is]({ lean, hand: held[seat], eye, other: { left: held[1 - seat].length, heavy: held[1 - seat].filter((c) => c.share > 1).length, out: out[1 - seat] } });
    held[seat].splice(held[seat].indexOf(card), 1);
    out[seat].push(card.share);
    lean += side * card.share;
    if (Math.abs(lean) > 1 + SLACK) return { winner: 1 - seat, placed: placed + 1 };
  }
  return { winner: null, placed: 10 };
}

const PAIRS = [
  ['thinker', 0.27, 'thinker', 0.27], ['thinker', 0.27, 'leveller', 0.27], ['thinker', 0.27, 'careless', 0.27], ['leveller', 0.27, 'careless', 0.27],
  ['thinker', 0.15, 'thinker', 0.4], ['leveller', 0.15, 'leveller', 0.4], ['thinker', 0.15, 'thinker', 0.15], ['thinker', 0.4, 'thinker', 0.4],
];
const percent = (part, whole) => `${Math.round((100 * part) / whole)}%`;
const lengths = Array(11).fill(0);
const rows = PAIRS.map(([a, eyeA, b, eyeB]) => {
  const seen = { won: 0, starter: 0, draws: 0, placed: 0, inside: 0 };
  for (let i = 0; i < ROUNDS; i++) {
    const starter = i % 2;
    const players = [{ is: a, eye: eyeA }, { is: b, eye: eyeB }];
    const { winner, placed } = round(deal(TABLES[(i >> 1) % TABLES.length], { rng }), starter ? players.reverse() : players);
    seen.placed += placed;
    lengths[placed]++;
    seen.inside += placed >= 5 && placed <= 9;
    if (winner === null) seen.draws++;
    else {
      seen.won += winner === starter;
      seen.starter += winner === 0;
    }
  }
  const decided = ROUNDS - seen.draws;
  return { first: `${a} ±${eyeA * 100}%`, second: `${b} ±${eyeB * 100}%`, 'first wins': percent(seen.won, decided), 'starter wins': percent(seen.starter, decided), draws: percent(seen.draws, ROUNDS), placed: (seen.placed / ROUNDS).toFixed(1), '5 to 9': percent(seen.inside, ROUNDS) };
});
console.table(rows);
console.log(`things placed: ${lengths.map((n, i) => (n ? `${i}: ${percent(n, ROUNDS * PAIRS.length)}` : '')).filter(Boolean).join(', ')}`);
