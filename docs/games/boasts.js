import { nameOf } from '../art/plushies.js';

// What the club's book says under each game, from what that game left behind the last time.
const BOASTS = {
  patchwork: ({ best }) => (best ? `Best ${best}` : ''),
  oneword: ({ level }) => (level ? `Level ${level + 1}` : ''),
  seesaw({ wins }, [a, b]) {
    const [x, y] = [wins[a] ?? 0, wins[b] ?? 0];
    if (x === y) return x ? `${x} all` : '';
    return x > y ? `${nameOf(a)} ${x}–${y}` : `${nameOf(b)} ${y}–${x}`;
  },
};

export const boast = (gameId, keepsake, plushies) => (keepsake ? BOASTS[gameId](keepsake, plushies) : '');
