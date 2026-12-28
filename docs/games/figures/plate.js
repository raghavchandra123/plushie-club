import { plushieHead } from '../../art/plushies.js';
import { h } from '../../shared/ui.js';
import { awayFrom } from './tiles.js';

// One player when a round is told: what they made, how far off that was, what it brings and what they have by now.
export function createPlate({ seat, plushie }) {
  const number = h('b', { class: 'display' });
  const away = h('small');
  const gain = h('em');
  const score = h('b', { class: 'fg-score display' }, '0');
  const node = h('div', { class: `fg-plate seat${seat}` }, h('div', { class: 'fg-face', html: plushieHead(plushie) }), h('div', { class: 'fg-said' }, number, away), gain, score);
  return {
    node,
    number,
    score,
    tell(answer) {
      number.textContent = answer.value ?? '';
      away.textContent = awayFrom(answer);
    },
    win(gained) {
      node.classList.add('won');
      gain.textContent = `+${gained}`;
    },
    clear() {
      node.classList.remove('won');
      number.textContent = away.textContent = gain.textContent = '';
    },
  };
}
