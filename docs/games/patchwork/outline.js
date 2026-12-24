// The outline of a piece of cloth, as an SVG path in patches: the patches of one or more words, with rounded corners.
// Where a word goes from corner to corner, a narrow neck holds the two patches together.
const ROUND = 0.15;
const NECK = 0.3;
const PINCH = 0.02;
const EAST = [1, 0], SOUTH = [0, 1], WEST = [-1, 0], NORTH = [0, -1];
const rightOf = ([x, y]) => [-y, x];
const same = ([ax, ay], [bx, by]) => ax === bx && ay === by;
const corner = (size, a, b) => `${Math.max(a % size, b % size)},${Math.max(Math.floor(a / size), Math.floor(b / size))}`;
const isDiagonal = (size, a, b) => a % size !== b % size && Math.floor(a / size) !== Math.floor(b / size);

export function outline(size, words, inset) {
  const cells = new Set(words.flat());
  const necks = new Set(words.flatMap((word) => word.slice(1).flatMap((at, i) => (isDiagonal(size, word[i], at) ? [corner(size, word[i], at)] : []))));

  // The sides that show, each walked with the cloth on its right.
  const sides = new Map();
  const side = (x, y, way) => {
    const from = `${x},${y}`;
    sides.set(from, [...(sides.get(from) ?? []), { x, y, way }]);
  };
  for (const at of cells) {
    const [x, y] = [at % size, Math.floor(at / size)];
    if (!cells.has(at - size)) side(x, y, EAST);
    if (x === size - 1 || !cells.has(at + 1)) side(x + 1, y, SOUTH);
    if (!cells.has(at + size)) side(x + 1, y + 1, WEST);
    if (x === 0 || !cells.has(at - 1)) side(x, y + 1, NORTH);
  }

  const take = (from, last) => {
    const options = sides.get(from);
    const wanted = options.length === 1 ? options[0] : options.find(({ way }) => same(way, rightOf(last)) !== necks.has(from));
    if (options.length === 1) sides.delete(from);
    else sides.set(from, options.filter((option) => option !== wanted));
    return wanted;
  };

  const shapes = [];
  while (sides.size) {
    const loop = [];
    const first = [...sides.values()].find((options) => options.length === 1)[0];
    let next = take(`${first.x},${first.y}`);
    while (next) {
      loop.push(next);
      const [x, y] = [next.x + next.way[0], next.y + next.way[1]];
      next = x === first.x && y === first.y ? null : take(`${x},${y}`, next.way);
    }
    shapes.push(draw(loop));
  }

  function draw(loop) {
    const parts = loop.map(({ x, y, way }, i) => {
      const before = loop.at(i - 1).way;
      if (same(before, way)) return '';
      const isConvex = same(way, rightOf(before));
      const isNeck = !isConvex && necks.has(`${x},${y}`);
      const [nx, ny] = [rightOf(before)[0] + rightOf(way)[0], rightOf(before)[1] + rightOf(way)[1]];
      const point = (dx, dy) => `${+(x + dx).toFixed(3)} ${+(y + dy).toFixed(3)}`;
      if (isNeck) {
        const [a, b] = [rightOf(before), rightOf(way)];
        const pinch = inset - PINCH;
        return `L${point(a[0] * inset - before[0] * NECK, a[1] * inset - before[1] * NECK)}Q${point(nx * pinch, ny * pinch)} ${point(b[0] * inset + way[0] * NECK, b[1] * inset + way[1] * NECK)}`;
      }
      const round = Math.max(0.02, isConvex ? ROUND - inset : ROUND + inset);
      const [px, py] = [nx * inset, ny * inset];
      return `L${point(px - before[0] * round, py - before[1] * round)}A${+round.toFixed(3)} ${+round.toFixed(3)} 0 0 ${isConvex ? 1 : 0} ${point(px + way[0] * round, py + way[1] * round)}`;
    });
    return `M${parts.join('').slice(1)}Z`;
  }
  return shapes.join('');
}
