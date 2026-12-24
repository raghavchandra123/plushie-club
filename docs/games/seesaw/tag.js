import { h } from '../../shared/ui.js';

// An iron weight: the mark of a thing that is over the limit by itself.
export const iron = () => h('span', { class: 'ss-iron', html: '<svg viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M12 2.5a4.2 4.2 0 0 1 3.7 6.2H17.6a1.8 1.8 0 0 1 1.75 1.4L21.5 19.7A1.8 1.8 0 0 1 19.75 21.9H4.25A1.8 1.8 0 0 1 2.5 19.7L4.65 10.1A1.8 1.8 0 0 1 6.4 8.7H8.3A4.2 4.2 0 0 1 12 2.5Zm0 2.2a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"/></svg>' });

// '1,600 g' as a big number with a small unit.
export function weightOf(weight) {
  const [number, unit] = weight.split(' ');
  return [h('b', {}, number), h('small', {}, unit)];
}
