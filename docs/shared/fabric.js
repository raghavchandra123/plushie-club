// Four suit cloths, woven thread by thread the way a loom would, so they look like cloth and not like clip art.
// A thread runs over or under the one it crosses, and each crossing takes the colour of the thread on top.
function weave(size, colourAt) {
  const runs = {};
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size;) {
      const colour = colourAt(x, y);
      let end = x;
      while (end < size && colourAt(end, y) === colour) end++;
      runs[colour] = `${runs[colour] ?? ''}M${x} ${y}h${end - x}v1h${x - end}z`;
      x = end;
    }
  }
  const paths = Object.entries(runs).map(([colour, d]) => `<path fill="${colour}" d="${d}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">${paths}</svg>`;
}
const twill = (x, y) => (((x + y) % 4) + 4) % 4 < 2;

const SETT = [...'rrrrrrggggggkkrrckkrrrrr'];
const TARTAN = { r: ['#8e2338', '#7c1d30'], g: ['#24493f', '#1c3b33'], k: ['#241a22', '#1b131a'], c: ['#ecdcb4', '#d9c698'] };

const CLOTHS = [
  { name: 'Tartan', size: 2.6, svg: weave(24, (x, y) => TARTAN[twill(x, y) ? SETT[x] : SETT[y]][twill(x, y) ? 0 : 1]) },
  { name: 'Houndstooth', size: 0.95, svg: weave(8, (x, y) => ((twill(x, y) ? x : y) < 4 ? '#2a272d' : '#efe6d2')) },
  { name: 'Pinstripe', size: 0.95, svg: weave(12, (x, y) => (x === 5 ? (y % 3 ? '#a9b8d6' : '#8496bd') : twill(x, y) ? '#29406e' : '#233860')) },
  { name: 'Herringbone', size: 1.5, svg: weave(16, (x, y) => (twill(x < 8 ? x : 15 - x, y) ? '#d29a34' : '#a87420')) },
];

export const CLOTH_COUNT = CLOTHS.length;
export const clothName = (i) => CLOTHS[i].name;
const looks = CLOTHS.map(({ size, svg }) => `url("data:image/svg+xml,${encodeURIComponent(svg)}") 0 0/${size}em ${size}em`);
export const cloth = (i) => looks[i];
