import { nameOf } from '../art/plushies.js';

// What the club's book says under each game, from what that game left behind the last time.
const BOASTS = {
  patchwork: ({ best }) => (best ? `Best ${best}` : ''),
  oneword: ({ level }) => (level ? `Level ${level + 1}` : ''),
  // Two people see how they stand against each other, and a larger company who has won the most.
  seesaw({ wins }, plushies) {
    const [first, second, ...rest] = plushies.map((id) => ({ id, won: wins[id] ?? 0 })).sort((a, b) => b.won - a.won);
    if (!first?.won) return '';
    if (first.won === second?.won) return rest.length ? `${first.won} each` : `${first.won} all`;
    return rest.length ? `${nameOf(first.id)} ${first.won}` : `${nameOf(first.id)} ${first.won}–${second?.won ?? 0}`;
  },
  afterhours({ best }, plushies) {
    const score = best[plushies.length];
    return score ? `Best ${score.toLocaleString('en-GB')}` : '';
  },
  nibbles: ({ best }) => (best ? `Longest: ${best.word}` : ''),
};

export const boast = (gameId, keepsake, plushies) => (keepsake ? BOASTS[gameId](keepsake, plushies) : '');
