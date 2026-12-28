import { plushieHead } from '../../art/plushies.js';
import { h } from '../../shared/ui.js';
import { ICONS } from './icons.js';
import { clockFace } from './rules.js';

const cells = (tag, ...all) => all.map((one) => h(tag, {}, one));
const icon = (name) => h('span', { html: ICONS[name] });

// Who got what for what, the best first, and the awards.
export function createEnd(players, { rows, awards }) {
  const inOrder = [...rows].sort((a, b) => b.points.total - a.points.total);
  const most = inOrder[0].points.total;
  return [
    h('table', { class: 'card' },
      h('thead', {}, h('tr', {}, cells('th', '', 'Time', 'Finish', icon('flag'), icon('gold'), 'Total'))),
      h('tbody', {}, inOrder.map(({ seat, place, left, finishedMs, points }) => h('tr', { class: `seat${seat}${points.total === most ? ' first' : ''}` },
        h('td', { html: plushieHead(players[seat].plushie) }),
        cells('td', place ? clockFace(finishedMs) : `${left} to go`, points.finish || '–', points.flags || '–', points.golds || '–', h('b', { class: 'display' }, points.total)))))),
    h('div', { class: 'rw-awards' }, awards.map(({ seat, title, why }) => h('div', { class: `rw-award seat${seat}` },
      h('span', { html: plushieHead(players[seat].plushie, 'joy') }), h('p', {}, h('b', { class: 'display' }, title), h('small', {}, why))))),
  ];
}
