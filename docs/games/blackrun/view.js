// The camera stands further down the piste and looks up at it, so the sleds come towards us and what is ahead of them lies below.
const DEGREE = Math.PI / 180;
const TILT = 24 * DEGREE;
const FOCUS = 3;
const HALF_VIEW = Math.atan(0.5 / FOCUS);
const [SIN, COS] = [Math.sin(TILT), Math.cos(TILT)];
const cot = (angle) => 1 / Math.tan(angle);
const [TOP, BOTTOM] = [cot(TILT - HALF_VIEW), cot(TILT + HALF_VIEW)];

// How much of the hill is always to be seen below the first sled.
export const AHEAD = 28.5;
export const HEADROOM = 13;

// How wide the piste may be in the last line of the picture, in units, before the sides of it are cut off.
const ACROSS = 17;

// Shows everything from the last sled to well ahead of the first, whatever that takes.
export function look(first, last, wide, tall, room = HEADROOM, ahead = AHEAD) {
  const long = ahead + room + first - last;
  const high = Math.max(long / (TOP - BOTTOM), (ACROSS * FOCUS * tall) / (wide * (BOTTOM * COS + SIN)));
  return { high, eye: first + ahead + high * BOTTOM, wide, tall };
}

// Where a place on the hill is in the picture, and how many pixels a unit is there.
export function project({ high, eye, wide, tall }, x, s, z = 0) {
  const [along, down] = [eye - s, high - z];
  const size = (FOCUS * tall) / (along * COS + down * SIN);
  return { x: wide / 2 + x * size, y: tall / 2 - (along * SIN - down * COS) * size, size };
}

// Which part of the snow a line of the picture shows.
export function rowAt({ high, eye, tall }, y) {
  const angle = TILT + Math.atan((y / tall - 0.5) / FOCUS);
  const along = high * cot(angle);
  return { s: eye - along, size: (FOCUS * tall) / (along * COS + high * SIN) };
}
