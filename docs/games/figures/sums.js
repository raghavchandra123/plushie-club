// The arithmetic. A way to a number is a list of steps [one, other, sign], where the six tiles are 0 to 5 and what
// each step makes is 6, 7 and so on. Whatever is used is used up.
export const SIGNS = ['+', '−', '×', '÷'];
export const TILES = 6;
export const LOWEST = 101;
export const HIGHEST = 999;

// The larger number always goes first, so nothing is ever below zero, and only whole numbers count.
export function combine(a, b, sign) {
  const [more, less] = a < b ? [b, a] : [a, b];
  if (sign === '+') return a + b;
  if (sign === '×') return a * b;
  if (sign === '−') return more - less || null;
  if (sign === '÷') return more % less ? null : more / less;
  return null;
}

// Every number on the table after these steps, by its place. A step that cannot be done ends it with null.
export function follow(tiles, way) {
  const values = [...tiles];
  const used = new Set();
  for (const step of way) {
    if (!Array.isArray(step)) return null;
    const [one, other, sign] = step;
    if (one === other || ![one, other].every((i) => Number.isInteger(i) && i >= 0 && i < values.length && !used.has(i))) return null;
    const made = combine(values[one], values[other], sign);
    if (made === null) return null;
    used.add(one).add(other);
    values.push(made);
  }
  return { values, used };
}

// Only the steps that lead to this place, as sums to read: larger number first, in the order they were done.
export function sumsFor(tiles, way, place) {
  const { values } = follow(tiles, way);
  const needed = new Set();
  const need = (at) => {
    if (at < TILES || needed.has(at)) return;
    needed.add(at);
    way[at - TILES].slice(0, 2).forEach(need);
  };
  need(place);
  return [...needed].sort((a, b) => a - b).map((at) => {
    const [one, other, sign] = way[at - TILES];
    const [a, b] = [values[one], values[other]];
    return { a: Math.max(a, b), b: Math.min(a, b), sign, makes: values[at] };
  });
}

// The shortest way to every number from 101 to 999 that these six can make: about a million sums. Everybody waits for
// this, on a phone too, so it makes no lists on the way, only for a way worth keeping.
export function explore(tiles) {
  const ways = new Map();
  const steps = TILES - 1;
  const shortest = new Uint8Array(HIGHEST + 1).fill(TILES);
  const values = new Float64Array(TILES + steps);
  const [ones, others, signs] = [0, 1, 2].map(() => new Uint8Array(steps));
  const tables = Array.from({ length: steps }, () => new Uint8Array(TILES));
  values.set(tiles);
  tables[0].forEach((_, i, table) => { table[i] = i; });

  function go(step, lie) {
    const table = tables[step];
    const next = tables[step + 1];
    const place = TILES + step;
    for (let i = 0; i < lie; i++) {
      for (let j = i + 1; j < lie; j++) {
        ones[step] = table[i];
        others[step] = table[j];
        const more = Math.max(values[table[i]], values[table[j]]);
        const less = Math.min(values[table[i]], values[table[j]]);
        if (lie > 2) {
          for (let k = 0, rest = 0; k < lie; k++) if (k !== i && k !== j) next[rest++] = table[k];
          next[lie - 2] = place;
        }
        // Times one and divided by one lead nowhere.
        for (let sign = 0; sign < (less === 1 ? 2 : 4); sign++) {
          const made = sign === 0 ? more + less : sign === 1 ? more - less : sign === 2 ? more * less : more / less;
          if (made === 0 || made === less || made !== Math.floor(made)) continue;
          signs[step] = sign;
          values[place] = made;
          if (made >= LOWEST && made <= HIGHEST && shortest[made] > step + 1) {
            shortest[made] = step + 1;
            ways.set(made, Array.from({ length: step + 1 }, (_, n) => [ones[n], others[n], SIGNS[signs[n]]]));
          }
          if (lie > 2) go(step + 1, lie - 1);
        }
      }
    }
  }
  go(0, TILES);
  return ways;
}
