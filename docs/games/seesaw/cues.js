export const MOST_PIECES = 40;

// When each thing happens once both answers are in, in seconds. The TV plays it out,
// and the logic waits until "told" before the phones say anything.
export function cues(ask, average) {
  if (ask === 'which') return { show: 0.1, pin: 1.5, weights: 3, verdict: 3.7, told: 4.9 };
  const pieces = Math.min(average, MOST_PIECES);
  const gap = Math.min(0.34, 3 / pieces);
  const full = 3.9 + gap * pieces + 0.8;
  return { show: 0.1, fly: 1.2, merge: 1.9, pin: 2.7, rain: 3.9, gap, weights: full + 1.2, verdict: full + 2, told: full + 3.4 };
}
