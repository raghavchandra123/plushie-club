// The four ghosts, drawn on a 100 by 116 sheet with the hem at the bottom. What each one wears stays on when the
// rest of it is scared or has gone, so that everybody can be told apart at all times.
const BODY = 'M12 100V52C12 27 28 10 50 10S88 27 88 52V100';
const HEMS = [
  'Q82 109 75.3 100Q69 91 62.7 100Q56 109 50 100Q44 91 37.3 100Q31 109 24.7 100Q18 91 12 100Z',
  'Q82 91 75.3 100Q69 109 62.7 100Q56 91 50 100Q44 109 37.3 100Q31 91 24.7 100Q18 109 12 100Z',
];

const eye = (x) => `<g class="ah-eye"><ellipse cx="${x}" cy="50" rx="10" ry="12.5" fill="#fff"/><circle class="ah-pupil" cx="${x}" cy="51" r="5.6" fill="#1c1630"/></g>`;
const curls = (x, ys) => ys.map((y) => `<circle cx="${x}" cy="${y}" r="7.6"/>`).join('');

const TOP_HAT = `<g class="ah-hat"><path d="M31 -16Q50 -21 69 -16L66 16H34Z" fill="#17131f"/><path d="M33.6 7.5L33.8 14H66.2L66.4 7.5Q50 11 33.6 7.5Z" fill="#a32c3f"/><path d="M36 -13Q40 -15 43 -15.4L43.5 6Q40 6 38 5.4Z" fill="#fff" opacity=".16"/><ellipse cx="50" cy="15.5" rx="31" ry="5.4" fill="#231d2e"/></g>`;
const MOUSTACHE = '<path d="M50 70C44 63 34 64 30 70C27 75 21 75 18 71C20 81 33 84 41 79C46 76 49 74 50 73C51 74 54 76 59 79C67 84 80 81 82 71C79 75 73 75 70 70C66 64 56 63 50 70Z" fill="#fff7e8"/>';
const MONOCLE = '<circle cx="66" cy="50" r="14.5" fill="none" stroke="#f0c869" stroke-width="3.2"/><path d="M80 54Q86 72 79 90" fill="none" stroke="#f0c869" stroke-width="1.8"/>';

const TIARA = `<g class="ah-hat"><path d="M24 19L22 -1L34 9L41 -8L50 6L59 -8L66 9L78 -1L76 19Q50 9 24 19Z" fill="#f0c869" stroke="#a9772b" stroke-width="1.6" stroke-linejoin="round"/><circle cx="50" cy="8.5" r="3.6" fill="#e0476a"/><circle cx="41" cy="-8" r="2.6" fill="#fff"/><circle cx="59" cy="-8" r="2.6" fill="#fff"/><circle cx="22" cy="-1" r="2.6" fill="#fff"/><circle cx="78" cy="-1" r="2.6" fill="#fff"/></g>`;
const PEARLS = [[20, 79], [27, 84.5], [34.5, 88.4], [42.2, 90.6], [50, 91.4], [57.8, 90.6], [65.5, 88.4], [73, 84.5], [80, 79]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.3" fill="#fffaf0" stroke="#b8a6c9" stroke-width=".8"/>`).join('');
const LASHES = '<path d="M24 42L18 36M28 37L24 30M76 42L82 36M72 37L76 30" stroke="#1c1630" stroke-width="2.6" stroke-linecap="round"/>';

const WIG = `<g class="ah-hat" fill="#fbf6ea" stroke="#c9bfa8" stroke-width="1.6"><path d="M10 48C6 20 26 -4 50 -4S94 20 90 48C80 34 66 27 50 27S20 34 10 48Z"/>${curls(10, [50, 63, 76])}${curls(90, [50, 63, 76])}<path d="M27 12Q50 -2 73 12M22 24Q50 6 78 24" fill="none"/></g>`;

const BOW_TIE = '<path d="M50 84L30 74V95ZM50 84L70 74V95Z" fill="#17131f"/><rect x="45" y="79.5" width="10" height="9.5" rx="2.6" fill="#332b40"/>';
const PARTING = '<g class="ah-hat"><path d="M15 38C14 14 34 3 56 7C76 10 86 24 85 38C80 25 71 20 58 22C44 24 28 23 15 38Z" fill="#17131f"/><path d="M40 9Q52 12 60 21" fill="none" stroke="#fff" stroke-width="1.6" opacity=".35"/></g>';

const LOOKS = {
  colonel: { tint: ['#ff9a8f', '#e2504f', '#a5273a'], worn: TOP_HAT + MOUSTACHE + MONOCLE },
  dowager: { tint: ['#e3c4ff', '#b583f0', '#7443b8'], worn: LASHES + TIARA + PEARLS },
  judge: { tint: ['#ffe2ad', '#f0a03a', '#b0611a'], worn: WIG },
  butler: { tint: ['#c5f5d3', '#66cc93', '#2c8a5b'], worn: PARTING + BOW_TIE },
};

const fill = (id, [light, middle, dark]) => `<radialGradient id="${id}" cx=".36" cy=".26" r=".95"><stop offset="0" stop-color="${light}"/><stop offset=".5" stop-color="${middle}"/><stop offset="1" stop-color="${dark}"/></radialGradient>`;
const hems = (paint) => HEMS.map((hem, i) => `<path class="ah-hem${i}" d="${BODY}${hem}" fill="${paint}"/>`).join('');

export function ghost(kind) {
  const { tint, worn } = LOOKS[kind];
  return `<svg class="ah-sheet" viewBox="-6 -24 112 140" aria-hidden="true"><defs>${fill(`ah-${kind}`, tint)}${fill('ah-fear', ['#8f9bff', '#3b3fb0', '#1e1f66'])}</defs>
    <g class="ah-calm">${hems(`url(#ah-${kind})`)}</g>
    <g class="ah-fear">${hems('url(#ah-fear)')}<path d="M27 76L34.5 70L42 76L50 70L58 76L65.5 70L73 76" fill="none" stroke="#ffd9c2" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="36" cy="50" r="5.6" fill="#ffd9c2"/><circle cx="64" cy="50" r="5.6" fill="#ffd9c2"/></g>
    <g class="ah-eyes">${eye(34)}${eye(66)}</g><g class="ah-worn">${worn}</g></svg>`;
}

// What a plushie has behind it while it may eat ghosts.
export const BLAZE = `<svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="${Array.from({ length: 24 }, (_, i) => {
  const turn = (i * Math.PI) / 12;
  const far = i % 2 ? 34 : 49;
  return `${i ? 'L' : 'M'}${(Math.sin(turn) * far).toFixed(1)} ${(-Math.cos(turn) * far).toFixed(1)}`;
}).join('')}Z"/></svg>`;

// One flame for each candle that still burns.
export const CANDELABRA = `<svg viewBox="0 0 120 170" aria-hidden="true"><defs>
    <linearGradient id="ah-brass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8b6424"/><stop offset=".4" stop-color="#f6dfa3"/><stop offset=".6" stop-color="#d9ae55"/><stop offset="1" stop-color="#7a561d"/></linearGradient>
    <radialGradient id="ah-flame" cx=".5" cy=".72" r=".7"><stop offset="0" stop-color="#fffbe2"/><stop offset=".45" stop-color="#ffd46b"/><stop offset="1" stop-color="#f07b22"/></radialGradient></defs>
  <path d="M60 84V146M24 88Q24 116 60 116Q96 116 96 88" fill="none" stroke="url(#ah-brass)" stroke-width="6"/>
  <path d="M36 158Q38 144 60 144Q82 144 84 158Z" fill="url(#ah-brass)"/><circle cx="60" cy="116" r="7" fill="url(#ah-brass)"/>
  ${[[24, 84], [60, 74], [96, 84]].map(([x, y]) => `<g class="ah-candle"><rect x="${x - 6.5}" y="${y - 34}" width="13" height="34" rx="2" fill="#f5eedc"/><rect x="${x + 1.5}" y="${y - 34}" width="5" height="34" fill="#d5c8a6"/><path d="M${x - 11} ${y}H${x + 11}L${x + 7} ${y + 8}H${x - 7}Z" fill="url(#ah-brass)"/><path d="M${x} ${y - 34}V${y - 39}" stroke="#1d1b20" stroke-width="1.8"/>
    <path class="ah-flame" d="M${x} ${y - 62}C${x + 9} ${y - 50} ${x + 7.5} ${y - 38} ${x} ${y - 38}S${x - 9} ${y - 50} ${x} ${y - 62}Z" fill="url(#ah-flame)"/></g>`).join('')}</svg>`;
