import { h, replay } from '../../shared/ui.js';

const FROM = 3;

// Three, two, one, and the music around it. The drums roll while the last seconds are counted, and on "go" the race has a tune of its own.
export function createCount({ play, tune }) {
  let state = null;
  let shown = '';
  let heard = '';
  const node = h('div', { class: 'br-count', hidden: true });

  function setTune() {
    const { phase, run, alone } = state;
    const wanted = phase === 'run' && !alone ? ['blackrun', run] : ['slope', shown ? 1 : 0];
    if (heard === wanted.join()) return;
    heard = wanted.join();
    tune(...wanted);
  }

  return {
    node,
    update(next) {
      state = next;
      setTune();
    },
    show({ phase, timer, alone }) {
      const left = phase === 'gate' && !alone ? Math.ceil(timer) : 0;
      const text = left > 0 && left <= FROM ? String(left) : '';
      if (text === shown) return;
      shown = text;
      node.hidden = !text;
      node.textContent = text;
      setTune();
      if (!text) return;
      replay(node, 'br-beat');
      play('beep', left);
    },
  };
}
