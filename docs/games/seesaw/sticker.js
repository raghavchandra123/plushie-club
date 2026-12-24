import { h } from '../../shared/ui.js';

const EDGE = 1.15;
const made = new Map();

// A picture cut out with a cream felt edge and no empty space around it, so that it really sits on things.
export function sticker(name) {
  if (!made.has(name)) made.set(name, cut(name));
  return made.get(name);
}

async function cut(name) {
  const text = await (await fetch(`art/pictures/${name}.svg`)).text();
  const probe = h('div', { class: 'ss-probe', html: text });
  document.body.append(probe);
  const svg = probe.querySelector('svg');
  const { x, y, width, height } = svg.getBBox();
  const edge = (EDGE * svg.viewBox.baseVal.width) / 32;
  const body = svg.innerHTML;
  probe.remove();
  const wide = width + 2 * edge;
  const tall = height + 2 * edge;
  const cutOut = `<svg xmlns="http://www.w3.org/2000/svg" width="${wide * 20}" height="${tall * 20}" viewBox="${x - edge} ${y - edge} ${wide} ${tall}">
    <style>.edge *{fill:#fff6e4!important;stroke:#fff6e4!important;stroke-width:${edge * 2}px!important;stroke-linejoin:round}</style>
    <g class="edge">${body}</g>${body}</svg>`;
  return { src: URL.createObjectURL(new Blob([cutOut], { type: 'image/svg+xml' })), wide, tall };
}
