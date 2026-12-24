import { PLUSHIES, plushieHead } from '../../art/plushies.js';
import { h } from '../../shared/ui.js';
import { ARM, SHELF } from './layout.js';
import { tiltFor } from './physics.js';

// The balance stands on a walnut table under a lamp. Everything here is measured in rem on an 80 by 45 picture.
export const PIVOT = { x: 40, y: 30.4 };
export const TOUCH = 36.6; // where the end of the beam meets the table
export const BEAM = 0.55; // from the middle of the beam to its top

// The dial under the needle: a piece of a ring around the pivot. With a side, only the part past the limit.
const degrees = (angle) => (angle * 180) / Math.PI;
function sector(wide, inner, outer, side = 0) {
  const [from, to] = side ? [degrees(tiltFor(1)) * side, wide / 2 * side] : [-wide / 2, wide / 2];
  const at = (r, turn) => `${(r * Math.sin((turn * Math.PI) / 180)).toFixed(2)} ${(r * Math.cos((turn * Math.PI) / 180)).toFixed(2)}`;
  const [a, b] = [Math.min(from, to), Math.max(from, to)];
  return `M${at(inner, a)}A${inner} ${inner} 0 0 0 ${at(inner, b)}L${at(outer, b)}A${outer} ${outer} 0 0 1 ${at(outer, a)}Z`;
}

const LAMP = `<svg viewBox="0 0 240 78"><defs>
    <linearGradient id="ss-glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c5a44"/><stop offset=".6" stop-color="#0f3a2b"/><stop offset="1" stop-color="#2f7d5f"/></linearGradient>
    <linearGradient id="ss-brass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8b6424"/><stop offset=".35" stop-color="#f6dfa3"/><stop offset=".6" stop-color="#d9ae55"/><stop offset="1" stop-color="#7a561d"/></linearGradient></defs>
  <rect x="117.5" width="5" height="22" fill="url(#ss-brass)"/><rect x="102" y="20" width="36" height="9" rx="3" fill="url(#ss-brass)"/>
  <path d="M82 28H158L228 66H12Z" fill="url(#ss-glass)"/><path d="M90 31H124L112 62H34Z" fill="#fff" opacity=".07"/>
  <rect x="8" y="64" width="224" height="6" rx="3" fill="url(#ss-brass)"/><path d="M40 70H200L186 77H54Z" fill="#fff3cf"/></svg>`;

const POST = `<svg viewBox="-80 -16 160 100"><defs>
    <linearGradient id="ss-post" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6f4d18"/><stop offset=".3" stop-color="#f6dfa3"/><stop offset=".55" stop-color="#d9ae55"/><stop offset="1" stop-color="#6f4d18"/></linearGradient>
    <linearGradient id="ss-foot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6d452d"/><stop offset="1" stop-color="#2c1910"/></linearGradient></defs>
  <path d="M-52 62Q-52 45-30 43H30Q52 45 52 62Z" fill="url(#ss-foot)"/><path d="M-50 60Q-49 47-30 45H30Q49 47 50 60" fill="none" stroke="#fff" stroke-width=".8" opacity=".18"/>
  <path d="${sector(34, 40, 61)}" fill="#f5eedc" stroke="#8b6424" stroke-width="1.6"/><path d="${sector(33, 41, 60, 1)}${sector(33, 41, 60, -1)}" fill="#8f3245"/>
  ${[0, 0.5, -0.5].map((lean) => `<path d="M0 ${lean ? 46 : 43}V${lean ? 52 : 56}" transform="rotate(${-degrees(tiltFor(lean))})" stroke="#1d1b20" stroke-width="1.1"/>`).join('')}
  <path d="M-4 0H4L5 36H-5Z" fill="url(#ss-post)"/><rect x="-9" y="34" width="18" height="5" rx="2.5" fill="url(#ss-post)"/>
  <rect x="-74" y="61" width="148" height="20" rx="3" fill="url(#ss-foot)"/><path d="M-72 62H72" stroke="#fff" stroke-width="1" opacity=".2"/></svg>`;

const hung = (side, id) => h('div', { class: `frame frame-${side}` }, h('div', { class: 'canvas', html: plushieHead(id, 'think') }));
const across = (x) => `left:calc(50% + ${x}rem)`;

function createArm(side) {
  const way = side ? 1 : -1;
  const shelf = h('div', { class: 'ss-shelf', style: `${across((way * (ARM.from + ARM.to)) / 2)};width:${ARM.to - ARM.from + 0.6}rem;height:${SHELF}rem` });
  return { shelf, nodes: [shelf, h('i', { class: 'ss-end', style: across(way * (ARM.to + 0.3)) })] };
}

// Two members who are not playing look on from the wall, as far as there are any.
export function createScene(root, players) {
  const [left, right] = PLUSHIES.map((p) => p.id).filter((id) => players.every((p) => p.plushie !== id));
  const arms = [createArm(0), createArm(1)];
  const tags = h('div', { class: 'ss-tags' });
  const plank = h('div', { class: 'ss-plank' }, arms.flatMap((arm) => arm.nodes), h('i', { class: 'ss-needle' }), h('i', { class: 'ss-hub' }), tags);
  const loads = h('div', { class: 'ss-loads' });
  const front = h('div', { class: 'ss-front' });
  const limit = h('b', {});
  const plate = h('div', { class: 'ss-plate' }, h('small', {}, 'Tips at'), limit);
  const scene = h('div', { class: 'ss-scene' },
    h('i', { class: 'ss-pad', style: across(-ARM.to - 0.3) }), h('i', { class: 'ss-pad', style: across(ARM.to + 0.3) }),
    loads, h('div', { class: 'ss-post', html: POST }), plank, plate, front);
  root.append(
    h('div', { class: 'ss-wall' }, h('i'), h('i'), h('i')),
    h('div', { class: 'ss-hung' }, left && hung('left', left), right && hung('right', right)),
    h('div', { class: 'ss-table' }),
    h('div', { class: 'ss-glow' }),
    h('div', { class: 'ss-lamp', html: LAMP }),
    scene,
  );
  return { scene, plank, tags, loads, front, plate, limit, shelves: arms.map((arm) => arm.shelf) };
}
