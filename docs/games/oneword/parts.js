import { plushieHead } from '../../art/plushies.js';
import { fabric } from '../../shared/fabric.js';
import { h, picture } from '../../shared/ui.js';

// The pictures on their felt patches, drawn the same way on the TV and on the phones.
export function createBoard({ pictures }, { across, players, tag }) {
  const patches = pictures.map((name, i) => h(tag, { class: 'ow-patch', type: tag === 'button' && 'button', 'aria-label': name, 'data-i': i, style: `--i:${i};--lean:${((i * 7) % 5 - 2) * 0.55}deg` },
    h('span', { class: 'ow-picture' }, picture(name))));
  const grid = h('div', { class: 'ow-grid', style: `--across:${across};--down:${Math.ceil(pictures.length / across)};--cloth0:${fabric(0)};--cloth1:${fabric(1)}` }, patches);
  const marks = new Map();

  // A small head, struck through: this picture is not one of theirs.
  function mark(patch, i, player, wanted) {
    const key = `${i} ${player.id}`;
    if (wanted === marks.has(key)) return;
    if (wanted) {
      marks.set(key, h('span', { class: `ow-mark seat${player.seat}`, html: plushieHead(player.plushie, 'oops') }));
      patch.append(marks.get(key));
    } else {
      marks.get(key).remove();
      marks.delete(key);
    }
  }

  return {
    node: h('div', { class: 'ow-board' }, grid),
    patches,
    draw({ phase, found, misses, wrong }, { held, marksOf }) {
      const missed = (p, i) => phase !== 'over' && !found[i] && misses[p.id].includes(i);
      patches.forEach((patch, i) => {
        const owner = players.find((p) => p.id === found[i]);
        patch.classList.toggle('sewn', Boolean(owner));
        patch.classList.toggle('seat0', owner?.seat === 0);
        patch.classList.toggle('seat1', owner?.seat === 1);
        patch.classList.toggle('held', i === held);
        patch.classList.toggle('wrong', i === wrong);
        patch.classList.toggle('nobodys', players.every((p) => missed(p, i)));
        for (const p of players) mark(patch, i, p, marksOf.includes(p.id) && missed(p, i));
      });
    },
  };
}

const pips = (count, got = 0) => h('span', { class: 'ow-pips' }, Array.from({ length: count }, (_, i) => h('i', { class: i < got ? 'done' : '' })));

export const number = (count, got) => h('span', { class: 'ow-number' }, h('b', {}, String(count)), pips(count, got));

export const voice = () => h('span', { class: 'ow-voice' }, [0, 1, 2, 3, 4].map((i) => h('i', { style: `--i:${i}` })));

export const sayOneWord = () => h('span', { class: 'ow-say' }, h('b', {}, 'Say one word'), voice());
