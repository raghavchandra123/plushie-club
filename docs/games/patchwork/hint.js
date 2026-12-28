import { NEEDLES } from './score.js';

// How to play, for as long as nothing has been sewn and nothing has gone wrong.
export function hintFor({ phase, path, finishable, pieces, needles }) {
  if (phase !== 'play' || pieces.length || needles < NEEDLES) return null;
  if (!path.length) return ['One letter each.', 'No talking.'];
  return finishable ? ['Pick a cloth,', 'or go on.'] : null;
}
