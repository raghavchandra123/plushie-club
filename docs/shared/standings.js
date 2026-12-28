import { plushieHead } from '../art/plushies.js';
import { h } from './ui.js';

// How everybody did, for the end of a game that is played without a TV. The rows come in order, the best first.
export const standings = (rows) => h('div', { class: 'standings' }, rows.map(({ player, about = '', score, isFirst }) => (
  h('div', { class: `standing seat${player.seat}${isFirst ? ' first' : ''}` },
    h('span', { html: plushieHead(player.plushie, isFirst ? 'joy' : 'happy') }), h('div', {}, about), h('b', {}, String(score))))));
