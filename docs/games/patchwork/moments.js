const REVEAL_MS = 130;

// What a moment of the game sounds like: how long to wait, which sound, and how it is played.
export function soundsOf({ type, count, joined }) {
  if (type === 'added') return [[0, 'stitch', count + 1]];
  if (type !== 'sewn') return [[0, type === 'cut' ? 'snip' : 'no'], [500, 'creak']];
  return [...Array.from({ length: count }, (_, i) => [150 + i * REVEAL_MS, 'pluck', i + 4]), [sewnAfter(count), joined ? 'win' : 'yes']];
}

// When the last letter of a word has turned into cloth.
export const sewnAfter = (count) => 250 + count * REVEAL_MS;
