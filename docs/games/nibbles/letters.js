import { makeQuilt, neighbours, search, stockOf } from '../patchwork/board.js';
import { EVERYDAY, RARE } from '../patchwork/lexicon.js';
import { pick } from '../../shared/rng.js';

const TRIES = 80;
// At most so many of one letter, by the size of the tray.
const SAME_LETTER = { 4: 3, 5: 4, 6: 6 };
// So many everyday words of four letters or more on a tray are plenty, by its size.
const PLENTY = { 4: 30, 5: 45, 6: 80 };

// Every letter as often as everyday words have it.
export const larderOf = (lexicon) => stockOf(lexicon).flat(2);

function richness(size, letters, near, { lexicon, rude }) {
  const quilt = makeQuilt(size, letters, near);
  if (letters.some((l) => letters.filter((other) => other === l).length > SAME_LETTER[size])) return 0;
  if (search(quilt, rude, RARE, [], () => true)) return 0;
  const words = new Set();
  search(quilt, lexicon, EVERYDAY, [], (_, node) => words.add(node).size >= PLENTY[size]);
  return words.size;
}

// Letters for the empty places: of several draws the first one that leaves plenty of words, or else the best.
export function serve(size, letters, gaps, kitchen, rng) {
  const near = neighbours(size);
  let best = null;
  for (let i = 0; i < TRIES; i++) {
    const tray = [...letters];
    for (const at of gaps) tray[at] = pick(kitchen.larder, rng);
    const rich = richness(size, tray, near, kitchen);
    if (!best || rich > best.rich) best = { tray, rich };
    if (rich >= PLENTY[size]) break;
  }
  return best.tray;
}
