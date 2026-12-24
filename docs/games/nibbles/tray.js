import { h, replay } from '../../shared/ui.js';

const LINK = 0.3;
const BUMPS = 5;
const BITE_MS = 320;

// A square biscuit with a wavy edge, as a picture that takes any colours.
const EDGE = (() => {
  const [from, to] = [7, 93];
  const step = (to - from) / BUMPS;
  const side = (dx, dy) => `a${step / 2} ${step / 2.4} ${dx ? 0 : 90} 0 1 ${dx * step} ${dy * step}`.repeat(BUMPS);
  return `M${from} ${from}${side(1, 0)}${side(0, 1)}${side(-1, 0)}${side(0, -1)}z`;
})();
const HOLES = [[20, 20], [80, 20], [20, 80], [80, 80]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6"/>`).join('');
const biscuit = `<svg viewBox="0 0 100 100" aria-hidden="true"><path class="nb-under" d="${EDGE}" transform="translate(0 4)"/><path class="nb-dough" d="${EDGE}"/><g class="nb-holes">${HOLES}</g></svg>`;

// The tray with its letters, the same on the TV and on the phones. Its font size is the width of one biscuit.
export function createTray(size) {
  const places = Array.from({ length: size * size }, () => h('div', { class: 'nb-place' }));
  const crumbs = h('div', { class: 'nb-crumbs' });
  const links = h('div', { class: 'nb-links' });
  const node = h('div', { class: 'nb-tray', style: `--n:${size}` }, h('div', { class: 'nb-places' }, places), crumbs, links);
  const shown = places.map(() => null);
  const timers = new Set();
  const dress = (letter) => [h('i', { html: biscuit }), h('b', { class: letter.length > 1 && 'wide' }, letter)];

  return {
    node,
    places,
    close: () => timers.forEach(clearTimeout),

    update(tiles) {
      const isFirst = !shown[0];
      tiles.forEach(({ id, letter }, cell) => {
        if (shown[cell]?.id === id) return;
        shown[cell] = { id, letter, old: shown[cell]?.letter };
        places[cell].replaceChildren(...dress(letter));
        places[cell].className = 'nb-place';
        if (!isFirst) replay(places[cell], 'fresh');
      });
    },

    // The biscuits that have just gone, in the colour of whoever ate them, on top of the fresh ones.
    ate(ids, seat) {
      const cells = ids.map((id) => id % places.length).filter((cell) => shown[cell].old);
      const bite = h('div', { class: `seat${seat}` }, cells.map((cell) => (
        h('div', { class: 'nb-place eaten', style: `left:${cell % size}em;top:${Math.floor(cell / size)}em` }, dress(shown[cell].old))
      )));
      crumbs.append(bite);
      const timer = setTimeout(() => { timers.delete(timer); bite.remove(); }, BITE_MS);
      timers.add(timer);
    },

    // Marks the biscuits of a word that is being made, in order, with a line through them.
    trace(cells) {
      places.forEach((place, cell) => place.classList.toggle('on', cells.includes(cell)));
      const middle = (cell) => [(cell % size) + 0.5, Math.floor(cell / size) + 0.5];
      const d = cells.slice(1).map((cell, i) => {
        const [[ax, ay], [bx, by]] = [middle(cells[i]), middle(cell)];
        const long = Math.hypot(bx - ax, by - ay);
        const [dx, dy] = [((bx - ax) / long) * LINK, ((by - ay) / long) * LINK];
        return `M${ax + dx} ${ay + dy}L${bx - dx} ${by - dy}`;
      }).join('');
      links.innerHTML = d && `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><path class="nb-link-edge" d="${d}"/><path class="nb-link" d="${d}"/></svg>`;
    },

    refuse: (cells) => cells.forEach((cell) => replay(places[cell], 'refused')),

    // The biscuit at a point on the screen. Corners belong to nobody, so that a slanting finger does not catch the neighbours.
    cellAt(x, y) {
      const box = node.getBoundingClientRect();
      const one = box.width / size;
      const [column, row] = [(x - box.left) / one, (y - box.top) / one];
      if (column < 0 || row < 0 || column >= size || row >= size) return null;
      return Math.hypot((column % 1) - 0.5, (row % 1) - 0.5) < 0.43 ? Math.floor(row) * size + Math.floor(column) : null;
    },
  };
}
