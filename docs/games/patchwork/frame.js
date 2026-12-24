import { cloth } from '../../shared/fabric.js';
import { h } from '../../shared/ui.js';

// The last quilt the two of them made, hung on the club's wall. Bare patches stay linen.
export const framedQuilt = ({ size, cloths }) => h('div', { class: 'framed-quilt', style: `--size:${size}` },
  cloths.map((c) => h('i', { style: c === null ? '' : `background:${cloth(c)}` })));
