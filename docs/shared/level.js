// One level up after a win and one down after a loss, so that a game settles where this pair wins about half the time.
export const nextLevel = (level, won, top) => Math.max(0, Math.min(top, level + (won ? 1 : -1)));
