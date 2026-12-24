import { cloth } from '../shared/fabric.js';
import { h, picture } from '../shared/ui.js';
import { plushieHead } from '../art/plushies.js';
import { ghost } from './afterhours/figures.js';

const swatch = (letter, i) => h('span', { style: `background:${cloth(i)}` }, h('b', {}, letter));

const COVERS = {
  patchwork: () => h('div', { class: 'cover cover-patchwork' }, swatch('S', 0), swatch('E', 1), swatch('A', 3), swatch('M', 2)),
  oneword: () => h('div', { class: 'cover cover-oneword' }, h('span', { class: 'trap' }, 'Pitch'), h('span', {}, 'Cell'), h('span', { class: 'ours' }, 'Draft')),
  seesaw: () => h('div', { class: 'cover cover-seesaw' },
    h('div', { class: 'cover-beam' }, picture('musical-keyboard'), picture('swan')), h('div', { class: 'cover-post' })),
  afterhours: () => h('div', { class: 'cover cover-afterhours' },
    h('span', { html: ghost('colonel') }), h('span', { html: plushieHead('henry', 'joy') }), h('i'), h('i')),
};
export const COVER_PICTURES = ['musical-keyboard', 'swan'];
export const cover = (id) => COVERS[id]();
