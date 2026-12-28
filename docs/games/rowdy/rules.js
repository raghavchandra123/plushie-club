export const DIFFICULTIES = {
  quick: { name: 'Quick', blanks: 32, lastCallMs: 60_000 },
  classic: { name: 'Classic', blanks: 44, lastCallMs: 90_000 },
  mean: { name: 'Mean', blanks: 52, lastCallMs: 120_000 },
};

export const FINISH_POINTS = [20, 12, 8, 6, 5, 4, 3, 2];
export const FLAG_POINTS = 1;
export const GOLD_POINTS = 1;

export const LOCK_MS = [3000, 4000, 6000, 8000, 10_000];
export const POCKETS = 3;
export const MAX_EFFECTS = 2;
export const COUNTDOWN_MS = 4000;
export const ICE_TAPS = 12;

export const ITEMS = {
  ink: { name: 'Ink', kind: 'attack', ms: 12_000, does: 'Splats their board. They have to rub it clean.', verb: 'inked' },
  flip: { name: 'Flip', kind: 'attack', ms: 10_000, does: 'Turns their board upside down.', verb: 'flipped' },
  jumble: { name: 'Jumble', kind: 'attack', ms: 10_000, does: 'Shuffles their number keys.', verb: 'jumbled' },
  ice: { name: 'Ice', kind: 'attack', ms: 8000, does: 'Freezes them until they tap it to pieces.', verb: 'froze' },
  fruit: { name: 'Fruit salad', kind: 'attack', ms: 12_000, does: 'Swaps their numbers for fruit.', verb: 'fruit-saladed' },
  mirror: { name: 'Mirror', kind: 'help', does: 'Bounces the next attack back. Works by itself.' },
  gift: { name: 'Gift', kind: 'help', does: 'Fills your selected square, plus one more.' },
};

export function clockFace(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export const ordinal = (n) => `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n] ?? 'th'}`;

export const FRUIT = ['🍎', '🍌', '🍇', '🍉', '🥝', '🍊', '🍍', '🍒', '🥥'];
export const REACTIONS = ['😂', '😱', '🔥', '👏', '😭', '🫵'];
