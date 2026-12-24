import { CLOTH_COUNT } from '../../shared/fabric.js';

export const PLACES = 2;
export const NEEDLES = 3;
export const NEEDLE_POINTS = 3;

// Whether two pieces share an edge. A corner is not enough.
export const touch = (size, a, b) => a.some((at) => (
  b.includes(at - size) || b.includes(at + size) || (at % size > 0 && b.includes(at - 1)) || (at % size < size - 1 && b.includes(at + 1))
));

const inCloth = (pieces, cloth) => pieces.filter((piece) => piece.cloth === cloth);
export const hasRoom = (pieces, cloth) => inCloth(pieces, cloth).length < PLACES;

// Whether sewing these patches in this cloth would join them to the piece already there.
export const joins = (size, pieces, cloth, cells) => hasRoom(pieces, cloth) && inCloth(pieces, cloth).some((piece) => touch(size, piece.cells, cells));

// A patch is a point, and two if the pieces of its cloth touch. A needle that is still whole is three.
export function tally({ size, pieces, needles }) {
  const cloths = Array.from({ length: CLOTH_COUNT }, (_, cloth) => {
    const [a, b] = inCloth(pieces, cloth).map((piece) => piece.cells);
    const patches = (a?.length ?? 0) + (b?.length ?? 0);
    const joined = Boolean(b) && touch(size, a, b);
    return { pieces: [a, b].filter(Boolean).map((cells) => cells.length), joined, points: joined ? 2 * patches : patches };
  });
  return { cloths, total: cloths.reduce((sum, cloth) => sum + cloth.points, needles * NEEDLE_POINTS) };
}

// What the word that has just ended brought in or cost, or nothing while a word is being made.
export function gainOf(state) {
  if (state.phase === 'sewn') return tally(state).total - tally({ ...state, pieces: state.pieces.slice(0, -1) }).total;
  return state.phase === 'snapped' || state.phase === 'cut' ? -NEEDLE_POINTS : 0;
}
