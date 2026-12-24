import { h } from '../../shared/ui.js';
import { LARGE } from './logic.js';

// The large numbers of the show are black and brass, and the small ones ivory. What has been made is in the player's colour.
export const kindOf = (value) => (LARGE.includes(value) ? 'large' : 'small');
export const face = (value) => h('b', { class: 'display', style: `--long:${String(value).length}` }, value);

export const sumLine = ({ a, sign, b, makes }) => h('p', { class: 'fg-sum' }, h('span', {}, a), h('i', {}, sign), h('span', {}, b), h('i', {}, '='), h('b', {}, makes));

export function awayFrom({ value, away }) {
  if (value === null) return 'Nothing';
  return away ? `${away} away` : 'Exact';
}
