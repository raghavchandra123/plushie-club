import { fabric, quiltFabrics } from '../../shared/fabric.js';
import { ICONS } from '../../shared/icons.js';
import { h, replay } from '../../shared/ui.js';

const SVG = 'http://www.w3.org/2000/svg';
const RIM = 0.35;
const STITCH = 0.055;
const DIAGONALS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];

const loop = (seat, turn, rx, ry) => ['deep', 'thread'].map((tone, i) => `<ellipse class="seat${seat}" cx="50" cy="${51 - i * 2}" rx="${rx}" ry="${ry}" transform="rotate(${turn} 50 50)" stroke="var(--${tone})"/>`).join('');
const KNOT = `<svg viewBox="0 0 100 100" fill="none" stroke-linecap="round" stroke-width="6.5">
  <g class="seat0"><path stroke="var(--deep)" d="M24 70C8 78 14 94 2 90"/><path stroke="var(--thread)" d="M24 67C8 75 14 91 2 87"/></g>
  <g class="seat1"><path stroke="var(--deep)" d="M76 34C94 28 86 12 98 14"/><path stroke="var(--thread)" d="M76 31C94 25 86 9 98 11"/><circle cx="50" cy="51" r="33" fill="var(--deep)"/></g>
  ${loop(1, 20, 32, 14)}${loop(0, -35, 32, 12)}${loop(1, 80, 32, 13)}${loop(0, 55, 31, 17)}${loop(1, -10, 30, 25)}${loop(0, 100, 33, 30)}
  <g stroke="none"><circle cx="39" cy="46" r="12" fill="#fffdf7"/><circle cx="63" cy="46" r="12" fill="#fffdf7"/><circle cx="43" cy="49" r="5.2" fill="#2c2740"/><circle cx="59" cy="43" r="5.2" fill="#2c2740"/></g>
  <path stroke="#fffdf7" stroke-width="11" d="M41 68q5-6 10 0t10 0"/><path stroke="#2c2740" stroke-width="4.5" d="M41 68q5-6 10 0t10 0"/></svg>`;

const svg = (tag, attrs = {}, ...children) => {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
};

// How many of the pieces already drawn are still right, when a word either grew or was replaced.
const keep = (drawn, path) => (path.length >= drawn.length && drawn.every((at, i) => at === path[i].at) ? drawn.length : 0);

// The quilt itself, the same on the TV and on the phones. Its font size is the width of one patch.
export function createQuilt({ size, letters, seed, stitched }, { seatOf, onTap = null }) {
  const cloth = quiltFabrics(size * size, size, seed);
  const middle = (at) => [(at % size) + 0.5, Math.floor(at / size) + 0.5];

  const discs = letters.map((letter) => h('b', { class: `pw-disc${letter.length > 1 ? ' pw-wide' : ''}` }, letter));
  const patches = letters.map((letter, at) => h(onTap ? 'button' : 'div', {
    class: `pw-patch${stitched[at] ? ' stitched' : ''}`,
    type: onTap && 'button',
    'data-at': at,
    style: `--lean:${((at * 7 + seed) % 5) - 2};--wave:${(at % size) + Math.floor(at / size)}`,
    onclick: onTap && (() => onTap(at)),
  }, h('i', { class: 'pw-felt' }), h('i', { class: 'pw-print', style: `background:${fabric(cloth[at])}` }), discs[at]));

  const seams = svg('g');
  const needle = svg('g', { class: 'pw-needle' },
    svg('path', { class: 'pw-tail', d: 'M0 0C.24-.1.3.12.44.01' }),
    svg('path', { class: 'pw-steel', d: 'M.4-.034C.5-.05.66-.03.98 0C.66.03.5.05.4.034C.37.02.37-.02.4-.034Z' }),
    svg('path', { class: 'pw-eye', d: 'M.42 0H.5' }));
  const thread = svg('svg', { class: 'pw-thread', viewBox: `0 0 ${size} ${size}`, 'aria-hidden': 'true' }, seams, needle);
  const node = h('div', { class: 'pw-quilt', style: `--n:${size}` }, h('div', { class: 'pw-patches' }, patches), thread);

  const between = (path) => {
    const next = Math.floor(path.length / 2);
    const [[ax, ay], [bx, by]] = [path[Math.max(0, next - 1)], path[next]].map((p) => middle(p.at));
    return [(ax + bx) / 2, (ay + by) / 2];
  };

  let drawn = [];
  let trouble = null;

  function seam(from, to, seat) {
    const [ax, ay] = middle(from);
    const [bx, by] = middle(to);
    const long = Math.hypot(bx - ax, by - ay);
    const [ux, uy] = [(bx - ax) / long, (by - ay) / long];
    const room = long - 2 * RIM;
    const count = long > 1.2 ? 4 : 2;
    const gap = (room - count * STITCH) / count;
    return svg('g', { class: `pw-seam seat${seat}` }, ...Array.from({ length: count }, (_, i) => {
      const start = RIM + gap / 2 + i * (STITCH + gap);
      const line = (cls) => svg('line', { class: cls, x1: ax + ux * start, y1: ay + uy * start, x2: ax + ux * (start + STITCH), y2: ay + uy * (start + STITCH) });
      return svg('g', { class: 'pw-stitch', style: `--i:${i};--fall:${((from * 5 + to * 3 + i * 7) % 9) - 4}` }, line('pw-under'), line('pw-over'));
    }));
  }

  function drawThread(path) {
    const kept = keep(drawn, path);
    if (!kept) seams.replaceChildren();
    for (let i = Math.max(kept, 1); i < path.length; i++) seams.append(seam(path[i - 1].at, path[i].at, seatOf(path[i].by)));
    drawn = path.map((p) => p.at);
  }

  function drawNeedle(path, shown) {
    needle.classList.toggle('away', !shown);
    if (!shown) return;
    const { at, by } = path.at(-1);
    const [x, y] = middle(at);
    const inside = ([dx, dy]) => x + dx > 0 && x + dx < size && y + dy > 0 && y + dy < size;
    const spots = path.map((p) => p.at);
    const crossed = (one, other) => Math.abs(spots.indexOf(one) - spots.indexOf(other)) === 1 && spots.includes(one) && spots.includes(other);
    const free = ([dx, dy]) => !spots.includes(at + dx + dy * size) && !crossed(at + dx, at + dy * size);
    const [dx, dy] = DIAGONALS.find((d) => inside(d) && free(d)) ?? DIAGONALS.find(inside);
    needle.setAttribute('class', `pw-needle seat${seatOf(by)}`);
    needle.style.transform = `translate(${x}px, ${y}px) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI}deg)`;
  }

  function drawTrouble(phase, path) {
    const kind = phase === 'tangled' || phase === 'cut' ? phase : null;
    if (trouble?.kind === kind) return;
    trouble?.node.remove();
    trouble = null;
    if (!kind) return;
    const [x, y] = kind === 'cut' ? between(path) : middle(path.at(-1).at);
    trouble = { kind, node: h('div', { class: `pw-${kind}`, style: `left:${x}em;top:${y}em`, html: kind === 'cut' ? ICONS.scissors : KNOT }) };
    node.append(trouble.node);
  }

  return {
    node,
    refuse: (at) => replay(discs[at], 'pw-refuse'),

    // open: the patches that can be tapped now. lit: the one the lamp shows.
    update({ stitched: sewn, path, phase }, { open = [], lit = null } = {}) {
      const place = new Map(path.map((p, i) => [p.at, i]));
      patches.forEach((patch, at) => {
        const step = place.get(at);
        if (sewn[at] && !patch.classList.contains('stitched')) patch.style.setProperty('--step', step ?? 0);
        const used = step !== undefined;
        patch.className = ['pw-patch', sewn[at] && 'stitched', used && `on seat${seatOf(path[step].by)}`, used && step === path.length - 1 && 'last', open.includes(at) && 'open', lit === at && 'lit'].filter(Boolean).join(' ');
      });
      node.dataset.phase = phase;
      node.classList.toggle('empty', !path.length);
      drawThread(path);
      drawNeedle(path, phase === 'play' && path.length > 0);
      drawTrouble(phase, path);
    },
  };
}

// The letters so far, each in the colour of the person who added it, with a gap where the next one goes.
export function createWord(seatOf) {
  const slot = h('span', { class: 'pw-slot' });
  const node = h('div', { class: 'pw-word' }, slot);
  let drawn = [];
  return {
    node,
    update({ letters, path, phase }, next) {
      const kept = keep(drawn, path);
      if (drawn.length && !kept) node.replaceChildren(slot);
      path.slice(kept).forEach(({ at, by }, i) => slot.before(h('b', { class: `pw-letter seat${seatOf(by)}`, style: `--i:${kept + i};--fall:${((at * 5) % 7) - 3}` }, letters[at])));
      drawn = path.map((p) => p.at);
      slot.className = `pw-slot seat${seatOf(next)}`;
      node.dataset.phase = phase;
      node.style.setProperty('--count', path.reduce((sum, { at }) => sum + letters[at].length, 1));
    },
  };
}
