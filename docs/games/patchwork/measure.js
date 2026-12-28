import { CLOTH_COUNT, cloth } from '../../shared/fabric.js';
import { ICONS } from '../../shared/icons.js';
import { h, replay } from '../../shared/ui.js';
import { NEEDLE_POINTS, NEEDLES, tally } from './score.js';

// The tape measure of a phone that plays without a TV: the needles left, and how far the points have come.
export function createMeasure({ target }) {
  const needles = Array.from({ length: NEEDLES }, () => h('i', { html: ICONS.needle }));
  const strips = Array.from({ length: CLOTH_COUNT }, (_, i) => h('i', { class: 'pw-strip', style: `background:${cloth(i)}` }));
  const steel = h('i', { class: 'pw-strip steel' });
  const total = h('b', { class: 'pw-total' });
  const node = h('div', { class: 'pw-measure' }, h('div', { class: 'pw-left' }, needles), h('div', { class: 'pw-tape' }, steel, strips), h('div', { class: 'pw-count' }, total, ` / ${target}`));
  let shown = null;
  const width = (points) => `${(points * 100) / target}%`;

  return {
    node,
    update(state) {
      const { cloths, total: points } = tally(state);
      if (shown === points) return;
      needles.forEach((needle, i) => needle.classList.toggle('broken', i >= state.needles));
      steel.style.width = width(state.needles * NEEDLE_POINTS);
      strips.forEach((strip, i) => { strip.style.width = width(cloths[i].points); });
      total.textContent = points;
      node.classList.toggle('reached', points >= target);
      if (shown !== null) replay(total, 'pw-bump');
      shown = points;
    },
  };
}
