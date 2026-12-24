import { h } from '../../shared/ui.js';

// A ring that empties from the top. It stands for the time that is left of something.
const RING = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="ah-ring-bed" cx="50" cy="50" r="46" pathLength="100"/><circle class="ah-ring-left" cx="50" cy="50" r="46" pathLength="100" stroke-dasharray="100"/></svg>';

export function createRing() {
  const node = h('div', { class: 'ah-ring', html: RING });
  const left = node.querySelector('.ah-ring-left');
  let shown = null;
  let run = null;
  const at = (share) => 100 * (1 - Math.max(0, Math.min(1, share)));
  return {
    node,
    set(share) {
      const offset = Math.round(at(share));
      if (offset !== shown) left.style.strokeDashoffset = offset;
      shown = offset;
    },
    // Empties by itself, from what is left now.
    drain(ms, all) {
      run?.cancel();
      run = left.animate([{ strokeDashoffset: at(ms / all) }, { strokeDashoffset: 100 }], { duration: Math.max(0, ms), fill: 'both' });
    },
    hold(share) {
      run?.cancel();
      run = null;
      left.style.strokeDashoffset = at(share);
    },
  };
}
