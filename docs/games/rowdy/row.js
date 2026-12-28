import { plushieHead } from '../../art/plushies.js';
import { h, replay } from '../../shared/ui.js';
import { ICONS } from './icons.js';
import { clockFace, ordinal } from './rules.js';

const CROWN = '<svg viewBox="0 0 40 26" aria-hidden="true"><path d="M3 23L1 6l10 7L20 1l9 12 10-7-2 17z"/></svg>';

// The backs of as many cards as somebody holds.
export const cards = (count) => Array.from({ length: count }, () => h('i'));

// One of the racers: how far they are, their flags, what they hold and what has been done to them.
export function createRow({ seat, plushie }) {
  const bar = h('i');
  const left = h('b', { class: 'rw-left display' });
  const flags = h('span', { class: 'rw-flags' });
  const held = h('span', { class: 'rw-held' });
  const effects = h('span', { class: 'rw-effects' });
  const took = h('span', { class: 'rw-took' });
  const face = h('div', { class: 'rw-face' }, h('span', { html: plushieHead(plushie) }), h('i', { html: CROWN }));
  const node = h('div', { class: `rw-row seat${seat}` }, face,
    h('div', { class: 'rw-body' }, h('div', { class: 'rw-bar' }, bar), h('div', { class: 'rw-low' }, flags, took, held, effects)), left);
  const shown = {};

  // Draws a part again only when what it shows is new.
  function fresh(what, value, draw) {
    const print = JSON.stringify(value);
    if (shown[what] === print) return;
    const isFirst = !(what in shown);
    shown[what] = print;
    draw(isFirst);
  }

  return {
    node,
    face,
    draw(racer, blanks) {
      const { place, rank } = racer;
      bar.style.transform = `scaleX(${blanks ? 1 - racer.left / blanks : 0})`;
      node.classList.toggle('done', place !== null);
      node.classList.toggle('lead', rank === 1 && racer.left < blanks);
      node.classList.toggle('locked', racer.locked);
      fresh('left', [racer.left, place, blanks], (isFirst) => {
        left.textContent = place ? ordinal(place) : blanks ? racer.left : '';
        took.textContent = place ? clockFace(racer.finishedMs) : '';
        if (!isFirst) replay(left, 'rw-bump');
      });
      fresh('flags', racer.flags, () => { flags.innerHTML = racer.flags ? `${ICONS.flag}<b>${racer.flags}</b>` : ''; });
      fresh('held', racer.pockets, () => held.replaceChildren(...cards(racer.pockets)));
      fresh('effects', racer.effects, () => { effects.innerHTML = racer.effects.map((type) => ICONS[type]).join(''); });
    },
  };
}
