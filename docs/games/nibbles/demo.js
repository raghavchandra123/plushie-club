import { h } from '../../shared/ui.js';
import { createTray } from './tray.js';

const SIZE = 3;
const STEP_MS = 380;
const STEPS = 6;
const WORDS = ['CAT', 'PIG'];
const REST = 'SREODN';
const [TOP, DOWN] = [[0, 1, 2], [4, 5, 7]];

// A small tray that plays by itself, to show what becomes of the letters of a word.
export function createDemo(kind, seat) {
  const isFresh = kind === 'fresh';
  const tray = createTray(SIZE);
  const lay = (round) => tray.update([...WORDS[round % 2], ...REST].map((letter, cell) => ({ id: TOP.includes(cell) ? cell + round * SIZE * SIZE : cell, letter })));
  let step = 0;
  lay(0);
  const timer = setInterval(() => {
    step++;
    const [round, at] = [Math.floor(step / STEPS), step % STEPS];
    tray.trace(at === STEPS - 1 ? [] : (isFresh || round % 2 === 0 ? TOP : DOWN).slice(0, at));
    if (!isFresh || at !== STEPS - 1) return;
    lay(round + 1);
    tray.ate(TOP, seat);
  }, STEP_MS);
  return {
    node: h('div', { class: `nb-demo seat${seat}` }, tray.node),
    close() {
      clearInterval(timer);
      tray.close();
    },
  };
}
