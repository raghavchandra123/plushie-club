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

// The shortest way to every number from 101 to 999 that these six can make: about a million sums, done in a blink.
export function explore(tiles) {
  const ways = new Map();
  const values = [...tiles];
  const way = [];
  const reach = (value) => {
    if (value < LOWEST || value > HIGHEST) return;
    if ((ways.get(value)?.length ?? TILES) > way.length) ways.set(value, way.map((step) => [...step]));
  };
  const go = (open) => {
    for (let i = 0; i < open.length; i++) {
      for (let j = i + 1; j < open.length; j++) {
        const [a, b] = [values[open[i]], values[open[j]]];
        const rest = open.filter((_, k) => k !== i && k !== j);
        const least = Math.min(a, b);
        for (const sign of SIGNS) {
          if (least === 1 && (sign === '×' || sign === '÷')) continue;
          const made = combine(a, b, sign);
          if (made === null || made === least) continue;
          way.push([open[i], open[j], sign]);
          values.push(made);
          reach(made);
          if (rest.length) go([...rest, values.length - 1]);
          values.pop();
          way.pop();
        }
      }
    }
  };
  go(tiles.map((_, i) => i));
  return ways;
}
