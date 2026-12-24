import { DEN, PITCH, TALL, WIDE } from './maze.js';

// The room from above, in tiles: billiard tables, sofas and the den, each with the corridor's crumbs between them.
// The middle of a tile has whole numbers for its place, so the picture starts half a tile before that.
export const VIEW = { x: 0.1, y: 0.1, wide: WIDE - 1.2, tall: TALL - 1.2 };
const GAP = 0.17;
const ROUND = 0.5;
const ACROSS = 8;

const n = (value) => value.toFixed(3);
const first = (cell) => 1.5 + PITCH * cell + GAP + ROUND;
const last = (cell) => 3.5 + PITCH * cell - GAP - ROUND;
const rect = (c1, r1, c2, r2) => `M${n(first(c1))} ${n(first(r1))}H${n(last(c2))}V${n(last(r2))}H${n(first(c1))}Z`;

// A block is its cells and the bridges between neighbours. Its rounded corners come from a thick outline.
function outline(block) {
  const has = (c, r) => block.some(([a, b]) => a === c && b === r);
  return block.flatMap(([c, r]) => [rect(c, r, c, r), has(c + 1, r) && rect(c, r, c + 1, r), has(c, r + 1) && rect(c, r, c, r + 1)]).filter(Boolean).join('');
}

const layer = (d, paint, inset, more = '') => `<path d="${d}" fill="${paint}" stroke="${paint}" stroke-width="${n(2 * (ROUND - inset))}" stroke-linejoin="round" ${more}/>`;
const middle = ([c, r]) => [2.5 + PITCH * c, 2.5 + PITCH * r];

const BALLS = ['#f5eedc', '#c93a45', '#e9b23f', '#1d1b20'];
function table(block, d) {
  const balls = block.filter(([c, r]) => (c * 7 + r * 5) % 3 === 0).map((cell) => {
    const [x, y] = middle(cell);
    const [c, r] = cell;
    const side = c * 2 < ACROSS ? 1 : -1;
    return `<circle cx="${n(x + 0.3 * side)}" cy="${n(y + 0.12)}" r=".17" fill="${BALLS[(r + 1) % 4]}"/><circle cx="${n(x - 0.22 * side)}" cy="${n(y - 0.2)}" r=".17" fill="${BALLS[(r + 2) % 4]}"/>`;
  });
  return `${layer(d, '#7a4c30', 0)}${layer(d, '#5a3521', 0.07)}${layer(d, '#c99a45', 0.21)}${layer(d, '#1d6049', 0.26)}${layer(d, '#236f55', 0.4)}${balls.join('')}`;
}

function sofa(block, d) {
  const buttons = block.map((cell) => {
    const [x, y] = middle(cell);
    return [[-0.36, -0.36], [0.36, -0.36], [0, 0], [-0.36, 0.36], [0.36, 0.36]].map(([dx, dy]) => `<circle cx="${n(x + dx)}" cy="${n(y + dy)}" r=".075" fill="#3d0f1a"/>`).join('');
  });
  return `${layer(d, '#8f3245', 0)}${layer(d, '#5a1826', 0.1)}${layer(d, '#7c2638', 0.22)}${layer(d, '#8a2e42', 0.36)}${buttons.join('')}`;
}

// The same on the left as on the right.
const isSofa = (block) => {
  const [c, r] = block.map(([x, y]) => [Math.min(x, ACROSS - 1 - x), y]).sort(([a, b], [x, y]) => a - x || b - y)[0];
  return (c * 3 + r * 2 + block.length) % 5 < 2;
};

const den = `<g class="ah-den"><rect x="10.62" y="7.68" width="4.76" height="1.68" rx=".5" fill="#0b0912" stroke="#8b6424" stroke-width=".2"/><rect x="10.72" y="7.78" width="4.56" height="1.48" rx=".42" fill="none" stroke="#f6dfa3" stroke-width=".05"/>
  <rect x="12.2" y="7.55" width="1.6" height=".26" rx=".08" fill="#d9c2ff"/></g>`;

export function drawRoom({ blocks }) {
  const drawn = blocks.map((block) => ({ d: outline(block), block }));
  return `<svg class="ah-floor" viewBox="${VIEW.x} ${VIEW.y} ${VIEW.wide} ${VIEW.tall}" aria-hidden="true">
    ${drawn.map(({ d }) => layer(d, '#000', -0.04, 'opacity=".42" transform="translate(0 .16)"')).join('')}
    ${drawn.map(({ d, block }) => (isSofa(block) ? sofa(block, d) : table(block, d))).join('')}
    <g transform="translate(${DEN.x - 13} ${DEN.y - 8.5})">${den}</g></svg>`;
}
