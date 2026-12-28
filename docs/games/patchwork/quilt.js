import { CLOTH_COUNT, cloth } from '../../shared/fabric.js';
import { h, replay } from '../../shared/ui.js';
import { outline } from './outline.js';
import { gainOf, tally } from './score.js';
import { inTurn } from './turns.js';

const SHORTEST = 4;
const EDGE = 0.03;
const PICKED = 0.095;
const PIPED = 0.075;
const LINK = 0.36;

const svg = (size, body) => `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${body}</svg>`;
// Counts the shapes of all quilts on the page, because each needs a name of its own.
let made = 0;
const cellsOf = (path) => path.map((p) => p.at);
const seatOf = (players, id) => players.find((p) => p.id === id).seat;

// What shows as one shape: every sewn word, except that two words of a cloth that touch are one.
function shapesOf(state) {
  const { cloths } = tally(state);
  return Array.from({ length: CLOTH_COUNT }, (_, i) => {
    const words = state.pieces.filter((piece) => piece.cloth === i).map((piece) => piece.cells);
    return cloths[i].joined ? [{ cloth: i, words, joined: true }] : words.map((word) => ({ cloth: i, words: [word], joined: false }));
  }).flat();
}

// The middle one of the edges that two words share, as the point between its two patches.
function joint(size, [a, b]) {
  const edges = a.flatMap((at) => [1, -1, size, -size].filter((step) => b.includes(at + step) && (Math.abs(step) > 1 || Math.floor(at / size) === Math.floor((at + step) / size)))
    .map((step) => [((at % size) + ((at + step) % size) + 1) / 2, (Math.floor(at / size) + Math.floor((at + step) / size) + 1) / 2]));
  const middle = [0, 1].map((k) => edges.reduce((sum, edge) => sum + edge[k], 0) / edges.length);
  const far = ([x, y]) => Math.hypot(x - middle[0], y - middle[1]);
  return edges.reduce((best, edge) => (far(edge) < far(best) ? edge : best));
}

function drawShape(size, { cloth: i, words, joined }, id, isNew) {
  const edge = outline(size, words, EDGE);
  const line = outline(size, words, joined ? PIPED : PICKED);
  const [x, y] = joined ? joint(size, words) : [];
  return h('div', { class: `pw-shape${joined ? ' joined' : ''}${isNew ? ' new' : ''}`, style: `--count:${words.at(-1).length}` },
    h('div', { class: 'pw-cloth', style: `background:${cloth(i)};clip-path:url(#${id})` }),
    h('div', { class: 'pw-seam', html: svg(size, `
      <clipPath id="${id}" clipPathUnits="objectBoundingBox"><path d="${edge}" transform="scale(${1 / size})"/></clipPath>
      <clipPath id="${id}-in"><path d="${edge}"/></clipPath>
      <g class="pw-shade" clip-path="url(#${id}-in)"><path d="${edge}"/><path d="${edge}"/><path d="${edge}"/></g>
      ${joined ? `<path class="pw-pipe-edge" d="${line}"/><path class="pw-pipe" d="${line}" pathLength="1"/>` : `<path class="pw-pick" d="${line}"/>`}`) }),
    joined && h('b', { class: 'pw-twice', style: `left:${(x * 100) / size}%;top:${(y * 100) / size}%` }, '×2'));
}

// The quilt itself, the same on the TV and on the phones. Its font size is the width of one patch.
export function createQuilt({ size, letters }, { players, onTap = null }) {
  const tiles = letters.map((letter, at) => h(onTap ? 'button' : 'div', {
    class: 'pw-tile', type: onTap && 'button', 'data-at': at, onclick: onTap && (() => onTap(at)),
  }, h('i'), h('b', { class: letter.length > 1 && 'wide' }, letter)));
  const linen = letters.map(() => h('i'));
  const shapes = h('div', { class: 'pw-shapes' });
  const links = h('div', { class: 'pw-links' });
  const node = h('div', { class: 'pw-quilt', style: `--n:${size}` }, h('div', { class: 'pw-linen' }, linen), shapes, h('div', { class: 'pw-tiles' }, tiles), links);
  const drawn = new Map();
  let linked = '';
  let isDrawn = false;

  function drawShapes(state) {
    const wanted = new Map(shapesOf(state).map((shape) => [`${shape.cloth} ${shape.words.join('/')}`, shape]));
    for (const [key, old] of drawn) {
      if (wanted.has(key)) continue;
      old.remove();
      drawn.delete(key);
    }
    for (const [key, shape] of wanted) {
      if (drawn.has(key)) continue;
      drawn.set(key, drawShape(size, shape, `pw-shape-${made++}`, isDrawn));
      shapes.append(drawn.get(key));
    }
  }

  // A short bar from each letter to the next, in the colour of whoever went there.
  function drawLinks(path) {
    if (linked === cellsOf(path).join()) return;
    linked = cellsOf(path).join();
    const middle = (at) => [(at % size) + 0.5, Math.floor(at / size) + 0.5];
    links.innerHTML = svg(size, path.slice(1).map(({ at, by }, i) => {
      const [[ax, ay], [bx, by_]] = [middle(path[i].at), middle(at)];
      const long = Math.hypot(bx - ax, by_ - ay);
      const [dx, dy] = [((bx - ax) / long) * LINK, ((by_ - ay) / long) * LINK];
      const line = `M${ax + dx} ${ay + dy}L${bx - dx} ${by_ - dy}`;
      return `<g class="seat${seatOf(players, by)}" style="--i:${i}"><path class="pw-link-edge" d="${line}"/><path class="pw-link" d="${line}"/></g>`;
    }).join(''));
  }

  return {
    node,
    refuse: (at) => replay(tiles[at], 'pw-refuse'),

    // open: the patches that can be tapped now.
    update(state, open = []) {
      const { pieces, path, phase } = state;
      const sewn = new Set(pieces.flatMap((piece) => piece.cells));
      const step = new Map(path.map((p, i) => [p.at, i]));
      tiles.forEach((tile, at) => {
        const i = step.get(at);
        const used = i !== undefined;
        if (used) tile.style.setProperty('--step', i);
        tile.className = ['pw-tile', sewn.has(at) && 'sewn', used && `on seat${seatOf(players, path[i].by)}`, used && i === path.length - 1 && 'last', open.includes(at) && 'open'].filter(Boolean).join(' ');
      });
      node.dataset.phase = phase;
      linen.forEach((patch, at) => patch.classList.toggle('bare', !sewn.has(at)));
      drawShapes(state);
      isDrawn = true;
      drawLinks(phase === 'sewn' ? [] : path);
    },
  };
}

// The letters so far, each in the colour of whoever added it, and a place for each one still needed, in the colour of
// whoever will add that one.
export function createWord(players) {
  const node = h('div', { class: 'pw-word' });
  let shown = '';
  let last = [];
  return {
    node,
    update(state) {
      const { letters, path, phase, finishable } = state;
      const coming = inTurn(players, state).map((p) => p.seat);
      const long = path.reduce((sum, { at }) => sum + letters[at].length, 0);
      const missing = phase === 'play' ? Math.max(1, SHORTEST - long) : 0;
      const print = [cellsOf(path), phase, finishable, coming].join();
      if (print === shown) return;
      shown = print;
      const fresh = last.every((at, i) => at === path[i]?.at) ? last.length : 0;
      last = cellsOf(path);
      node.dataset.phase = phase;
      node.classList.toggle('ready', finishable);
      node.style.setProperty('--long', long + missing);
      node.replaceChildren(
        ...path.map(({ at, by }, i) => h('b', { class: `pw-letter seat${seatOf(players, by)}${i >= fresh ? ' new' : ''}`, style: `--i:${i}` }, letters[at])),
        ...Array.from({ length: missing }, (_, i) => h('i', { class: `pw-blank seat${coming[i % coming.length]}${i ? '' : ' next'}` })),
      );
    },
  };
}

// A plate with the points that the word brought in or cost.
export function createGain() {
  const node = h('b', { class: 'pw-gain' });
  return {
    node,
    update(state) {
      const gain = gainOf(state);
      node.textContent = gain ? `${gain > 0 ? '+' : '−'}${Math.abs(gain)}` : '';
      node.classList.toggle('loss', gain < 0);
    },
  };
}
