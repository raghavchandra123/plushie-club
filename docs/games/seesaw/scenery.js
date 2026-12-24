import { h } from '../../shared/ui.js';

const WOOD = `<linearGradient id="ss-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eab377"/><stop offset=".55" stop-color="#d08c4e"/><stop offset="1" stop-color="#a8652f"/></linearGradient>
  <linearGradient id="ss-leg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c17d43"/><stop offset=".5" stop-color="#a9672f"/><stop offset="1" stop-color="#84491f"/></linearGradient>`;

const holes = (r) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => `<circle cx="${x * r}" cy="${y * r}" r="${r * 0.55}" fill="#00000059"/>`).join('');
const coatButton = (r, color, stitched = '') => `<circle r="${r}" cy="${r * 0.12}" fill="#00000040"/><circle r="${r}" fill="${color}"/><circle r="${r * 0.74}" fill="none" stroke="#00000026" stroke-width="${r * 0.14}"/><path d="M${-r * 0.62} ${-r * 0.55}A${r * 0.83} ${r * 0.83} 0 0 1 ${r * 0.2} ${-r * 0.8}" fill="none" stroke="#ffffff8c" stroke-width="${r * 0.12}" stroke-linecap="round"/>${holes(r * 0.27)}${stitched}`;

const grain = ['M16 7Q90 11 170 7T330 8.5T448 6', 'M28 13.5Q120 10 200 14.5T452 12.5', 'M12 18Q80 15 150 18.5T300 17T444 18.5'].map((d) => `<path d="${d}" fill="none" stroke="#8b5122" stroke-width=".9" opacity=".5"/>`).join('');
const lashing = (x) => Array.from({ length: 6 }, (_, i) => `<path d="M${x + i * 3.1} -1.4Q${x + i * 3.1 + 1.9} 12 ${x + i * 3.1} 26.6" fill="none" stroke="${i % 2 ? '#f3e3c7' : '#dcc49c'}" stroke-width="3" stroke-linecap="round"/>`).join('');

const PLANK = `<svg viewBox="-4 -12 472 50"><defs>${WOOD}</defs>
  <rect x="0" y="0" width="464" height="25.4" rx="11" fill="#7c4a22"/><rect x="0" y="0" width="464" height="22" rx="10" fill="url(#ss-wood)"/>
  <path d="M10 2.8H454" stroke="#ffe0b0" stroke-width="1.8" stroke-linecap="round" opacity=".75"/>${grain}${lashing(195)}${lashing(253.5)}
  <g transform="translate(232 12.5)">${coatButton(15, '#ff6b8f', '<path d="M-4-4 4 4M4-4-4 4" stroke="#fff6e4" stroke-width="2.4" stroke-linecap="round"/>')}</g></svg>`;

const TRESTLE = `<svg viewBox="-75 -6 150 96"><defs>${WOOD}</defs>
  <path d="M12 -4-12 -4 34 80 60 80Z" fill="#8f5527"/><path d="M12 -4-12 -4 34 80 60 80Z" fill="url(#ss-leg)" opacity=".7"/>
  <path d="M-12 -4 12 -4-34 80-60 80Z" fill="url(#ss-leg)"/>
  <rect x="-43" y="43" width="86" height="11" rx="5.5" fill="#7c4a22"/><rect x="-43" y="43" width="86" height="9.4" rx="4.7" fill="url(#ss-wood)"/>
  <circle cx="-31" cy="47.8" r="2.4" fill="#6e3f1b"/><circle cx="31" cy="47.8" r="2.4" fill="#6e3f1b"/>
  ${[-69, 25].map((x) => `<rect x="${x}" y="75" width="44" height="12" rx="6" fill="#7c4a22"/><rect x="${x}" y="75" width="44" height="10" rx="5" fill="url(#ss-wood)"/>`).join('')}</svg>`;

const PIN = `<svg viewBox="-14 -14 28 84"><defs><radialGradient id="ss-pearl" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff2cf"/><stop offset=".35" stop-color="#ffc85c"/><stop offset="1" stop-color="#d77f08"/></radialGradient></defs>
  <path d="M-1.8 8H1.8L.5 69H-.5Z" fill="#dfe6f2"/><path d="M.4 8H1.8L.5 69Z" fill="#8f9bb5"/><circle r="12" fill="url(#ss-pearl)"/><circle cx="-4" cy="-5" r="2.6" fill="#fffdf4"/></svg>`;

const BUTTON_COLORS = ['#ffb42e', '#ff6b8f', '#7dbb63', '#5aa9cf', '#f3e3c7', '#a883c9', '#e0603f'];
export const looseButton = (i) => `<svg viewBox="-11 -11 22 22">${coatButton(9.4, BUTTON_COLORS[i % BUTTON_COLORS.length])}</svg>`;

const ROWS = [4, 3, 4, 3, 3];
const SPOTS = ROWS.flatMap((n, row) => Array.from({ length: n }, (_, i) => [50 + (i - (n - 1) / 2) * 19, 102.5 - row * 16.6]));

function createJar() {
  const node = h('div', { class: 'ss-jar', html: `<svg viewBox="0 0 100 118">
    <path d="M22 12H78V22Q92 27 92 42V102Q92 115 79 115H21Q8 115 8 102V42Q8 27 22 22Z" fill="#dcecff" opacity=".2"/>
    <g class="ss-buttons"></g>
    <path d="M22 12H78V22Q92 27 92 42V102Q92 115 79 115H21Q8 115 8 102V42Q8 27 22 22Z" fill="none" stroke="#eaf3ff" stroke-width="3" stroke-linejoin="round" opacity=".85"/>
    <path d="M17 44V96" stroke="#fff" stroke-width="4.5" stroke-linecap="round" opacity=".5"/>
    <rect x="17" y="6" width="66" height="10" rx="5" fill="#eaf3ff" opacity=".9"/></svg>` });
  const inside = node.querySelector('.ss-buttons');
  return {
    node,
    fill(count) {
      while (inside.childElementCount < count) {
        const i = inside.childElementCount;
        const [x, y] = SPOTS[i];
        const button = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        button.innerHTML = `<g class="ss-drop"><g transform="translate(${x} ${y}) rotate(${(i * 67) % 90})">${coatButton(9.4, BUTTON_COLORS[i % BUTTON_COLORS.length])}</g></g>`;
        inside.append(button);
      }
    },
  };
}

const star = (x, y, size, turn) => `<path transform="translate(${x} ${y}) rotate(${turn}) scale(${size})" d="M0-10 2.9-3.6 9.7-3 4.5 1.6 6 8.4 0 4.8-6 8.4-4.5 1.6-9.7-3-2.9-3.6Z" fill="#ffd98a" stroke="#ffd98a" stroke-width="2.4" stroke-linejoin="round"/>`;
const SKY = `<svg viewBox="0 0 800 450" preserveAspectRatio="xMidYMax slice">
  <g opacity=".8">${star(236, 92, 0.62, 12)}${star(566, 120, 0.75, -14)}${star(684, 206, 0.5, 20)}${star(196, 148, 0.5, -8)}${star(258, 44, 0.4, 30)}${star(548, 48, 0.42, 8)}</g>
  <g transform="translate(664 90)"><circle r="33" fill="#1d2a4d55" cy="4"/><circle r="33" fill="#fbe7bd"/><circle r="28.5" fill="none" stroke="#dcbd83" stroke-width="1.6" stroke-dasharray="5 4"/><circle cx="-10" cy="-8" r="6" fill="#efd6a2"/><circle cx="11" cy="7" r="8" fill="#efd6a2"/><circle cx="-7" cy="14" r="4" fill="#efd6a2"/></g></svg>`;
const hill = (name, d) => `<svg class="${name}" viewBox="0 0 100 20" preserveAspectRatio="none"><path d="${d}V20H0Z"/><path class="ss-seam" d="${d}" transform="translate(0 .9)"/></svg>`;

export function createScene(root) {
  const plank = h('div', { class: 'ss-plank', html: PLANK });
  const pin = h('div', { class: 'ss-pin', html: PIN });
  const loads = h('div', { class: 'ss-loads' });
  const front = h('div', { class: 'ss-front' });
  const sign = h('div', { class: 'ss-sign felt' });
  const scene = h('div', { class: 'ss-scene' }, sign, h('div', { class: 'ss-trestle', html: TRESTLE }), pin, loads, plank, front);
  const jar = createJar();
  root.append(
    h('div', { class: 'ss-sky', html: SKY }),
    h('div', { class: 'ss-hills', html: hill('ss-far', 'M0 9Q14 1 30 7T60 6T100 8') + hill('ss-near', 'M0 12Q18 15 38 10T74 9T100 13') }),
    h('div', { class: 'ss-ground' }),
    h('div', { class: 'ss-shelf' }, jar.node),
    scene,
  );
  return { scene, plank, pin, loads, front, sign, jar };
}
