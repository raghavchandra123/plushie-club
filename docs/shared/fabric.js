const dots = (dot, cloth) => `radial-gradient(circle at 25% 25%, ${dot} 13%, transparent 14.5%) 0 0/.9em .9em, radial-gradient(circle at 75% 75%, ${dot} 13%, transparent 14.5%) 0 0/.9em .9em, ${cloth}`;
const stripes = (line, cloth, angle) => `repeating-linear-gradient(${angle}deg, ${line} 0 .22em, transparent .22em .62em), ${cloth}`;
const gingham = (line, cloth) => `repeating-linear-gradient(0deg, ${line} 0 .35em, transparent .35em .7em), repeating-linear-gradient(90deg, ${line} 0 .35em, transparent .35em .7em), ${cloth}`;

const FABRICS = [
  dots('#fff1cf', '#f3a72b'),
  gingham('#ffffff55', '#e85f7c'),
  stripes('#dff0c9', '#74a95c', 90),
  dots('#ffffff', '#5aa9cf'),
  gingham('#ffffff4a', '#8a63a8'),
  stripes('#ffd9c4', '#e0603f', 45),
  gingham('#ffffff55', '#3f9a92'),
  dots('#e85f7c', '#f9ead0'),
];

export const FABRIC_COUNT = FABRICS.length;
export const fabric = (i) => FABRICS[((i % FABRICS.length) + FABRICS.length) % FABRICS.length];

// A fabric for each patch of a quilt, so that no two neighbours match.
export function quiltFabrics(count, across, seed = 0) {
  const out = [];
  for (let i = 0; i < count; i++) {
    let pick = (i * 3 + Math.floor(i / across) * 2 + seed) % FABRICS.length;
    while (pick === out[i - across] || (i % across && pick === out[i - 1])) pick = (pick + 1) % FABRICS.length;
    out.push(pick);
  }
  return out;
}
