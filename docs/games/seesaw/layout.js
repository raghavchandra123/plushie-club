// Where things stand on the beam, in rem from the pivot. Each arm takes a row of three, and a second row on a shelf.
export const ARM = { from: 3, to: 25, tall: 19.4 };
export const SHELF = 10.8;
export const TAG = 5;
const LENGTH = ARM.to - ARM.from;
const GAP = 0.5;
const ROW = 3;
const LOW = SHELF - 2.5;
const ONE_ROW = 13;
const BIGGEST = 10;
// A piano dwarfs a cat, but a thing thirty times as heavy is drawn about three times as big.
const CURVE = 0.3;

function boxFor({ share, wide, tall }, scale) {
  const size = scale * share ** CURVE;
  const shape = Math.sqrt(wide / tall);
  return { wide: size * shape, tall: size / shape };
}

// The first things stand on the beam, and the rest on the shelf.
function rowsOf(side) {
  const across = Math.max(ROW, Math.ceil(side.length / 2));
  return [side.slice(0, across), side.slice(across)].filter((row) => row.length);
}

// A row in the middle of its arm, with room for the tag under every thing.
function setOut(row, scale) {
  const tag = Math.min(TAG, (LENGTH + GAP) / row.length - GAP);
  const boxes = row.map((thing) => boxFor(thing, scale));
  const slots = boxes.map((box) => Math.max(box.wide, tag) + GAP);
  const wide = slots.reduce((a, b) => a + b, 0) - GAP;
  let edge = (ARM.from + ARM.to - wide) / 2;
  const spots = boxes.map((box, i) => ({ ...box, tag, x: (edge += slots[i]) - (slots[i] + GAP) / 2 }));
  return { wide, tall: Math.max(...boxes.map((box) => box.tall)), spots };
}

// Everything on both sides is drawn to one scale, the largest at which it all fits.
export function arrange(sides) {
  for (let scale = BIGGEST; ; scale *= 0.98) {
    const laid = sides.map((side) => rowsOf(side).map((row) => setOut(row, scale)));
    const fits = laid.every((side) => side.every((row) => row.wide <= LENGTH + 1e-6 && row.tall <= (side.length > 1 ? LOW : ONE_ROW)));
    if (fits) return laid.map((side) => side.flatMap((row, level) => row.spots.map((spot) => ({ ...spot, h: level * SHELF }))));
  }
}
