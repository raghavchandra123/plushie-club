import { fabric } from '../shared/fabric.js';
import { h, picture } from '../shared/ui.js';

const patch = (letter, i) => h('span', { class: 'cover-patch', style: `background:${fabric(i)}` }, h('b', {}, letter));

const COVERS = {
  patchwork: () => h('div', { class: 'cover cover-patchwork' }, patch('W', 1), patch('O', 3), patch('R', 0), patch('D', 6)),
  oneword: () => h('div', { class: 'cover cover-oneword' },
    h('div', { class: 'cover-bubble' }, '?'), picture('snowman'), picture('ice-cream'), picture('penguin')),
  seesaw: () => h('div', { class: 'cover cover-seesaw' },
    h('div', { class: 'cover-beam' }, picture('elephant'), picture('cat')), h('div', { class: 'cover-post' })),
};
export const COVER_PICTURES = ['snowman', 'ice-cream', 'penguin', 'elephant', 'cat'];
export const cover = (id) => COVERS[id]();
