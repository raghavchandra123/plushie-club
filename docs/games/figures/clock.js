import { h } from '../../shared/ui.js';
import { COUNT_MS } from './logic.js';

const SECONDS = COUNT_MS / 1000;
const URGENT = 10;
const mark = (i) => `<i style="transform:rotate(${(i * 360) / SECONDS}deg)"></i>`;

// A wall clock with the number to make on its face. Its hand goes round once, and puts out a light for every second.
export function createClock() {
  const number = h('b', { class: 'fg-number display' }, '?');
  const marks = h('div', { class: 'fg-marks', html: Array.from({ length: SECONDS }, (_, i) => mark(i)).join('') });
  const hand = h('div', { class: 'fg-hand' });
  const node = h('div', { class: 'fg-dial' }, marks, hand, number);

  return {
    node,
    say(text) { number.textContent = text; },
    number,
    show(ms) {
      const gone = SECONDS - ms / 1000;
      hand.style.transform = `rotate(${(gone * 360) / SECONDS}deg)`;
      [...marks.children].forEach((one, i) => one.classList.toggle('out', i < gone - 0.05));
      node.classList.toggle('urgent', ms > 0 && ms <= URGENT * 1000);
    },
  };
}
