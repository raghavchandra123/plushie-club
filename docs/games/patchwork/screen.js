import { h } from '../../shared/ui.js';
import { createQuilt, createWord } from './quilt.js';

const PATCH_MS = 130;
const LANDING_MS = 1500;

export function mount(root, { players, cast, play }) {
  const seatOf = (id) => players.find((p) => p.id === id).seat;
  const each = (what) => players.forEach((p) => what(p.id));
  const timers = new Set();
  const later = (ms, what) => {
    const timer = setTimeout(() => { timers.delete(timer); what(); }, ms);
    timers.add(timer);
  };
  let ui = null;

  function build(state) {
    const quilt = createQuilt(state, { seatOf });
    const word = createWord(seatOf);
    const spool = Array.from({ length: state.limits[1] }, () => h('i', { class: 'pw-spool' }));
    const star = state.limits.map(() => h('i', { class: 'pw-star' }));
    const spools = h('div', { class: 'pw-spools' }, spool.slice(0, state.limits[0]), star[0], spool.slice(state.limits[0]), star[1], h('i', { class: 'pw-star' }));
    const words = h('div', { class: 'pw-words' });
    const table = h('div', { class: 'pw-table' }, h('div', { class: 'pw-bed' }), words, word.node, h('div', { class: 'pw-frame' }, quilt.node), spools);
    root.append(table);
    return { table, quilt, word, spool, star, words, phase: null };
  }

  // A shelf of thread, used up from the left. Each star stays lit until the spools before it have run out.
  function drawSpools({ limits, threads, path, phase }) {
    const used = threads.length;
    ui.spool.forEach((node, i) => {
      node.classList.toggle('used', i < used);
      node.classList.toggle('busy', i === used && phase === 'play' && path.length > 0);
    });
    ui.star.forEach((node, i) => node.classList.toggle('lost', used > limits[i]));
  }

  function drawCast({ phase, path, turn }) {
    cast.turn(phase === 'play' ? turn : null);
    each((id) => {
      if (phase === 'sewn' || phase === 'done') cast.mood(id, 'joy');
      else if (phase === 'tangled' || phase === 'cut') cast.mood(id, 'oops');
      else if (path.length) cast.mood(id, 'shh');
      else cast.mood(id, id === turn ? 'think' : 'happy');
    });
  }

  function tuckIn({ threads }, animate) {
    const sewn = threads.filter((t) => t.kind === 'sewn');
    ui.words.append(...sewn.map(({ letters, first }, i) => h('span', { class: 'pw-made', style: `--i:${i}` },
      letters.map((letter, k) => h('b', { class: `seat${(seatOf(first) + k) % 2}` }, letter)))));
    ui.words.style.setProperty('--rows', Math.ceil(sewn.length / 2));
    ui.table.classList.add('done');
    if (!animate) ui.table.classList.add('still');
    each((id) => cast.el(id).classList.add('pw-tucked'));
    if (!animate) return;
    play('whoosh');
    later(LANDING_MS, () => { play('thump'); each(cast.hop); });
  }

  return {
    update(state) {
      ui ??= build(state);
      ui.quilt.update(state);
      ui.word.update(state, state.turn);
      drawSpools(state);
      drawCast(state);
      if (state.phase === 'done' && ui.phase !== 'done') tuckIn(state, ui.phase !== null);
      ui.phase = state.phase;
    },
    event({ type, by, count }) {
      if (type === 'stitch') {
        play('stitch', count + 1);
        cast.hop(by);
      } else if (type === 'sewn') {
        for (let i = 0; i < count; i++) later(250 + i * PATCH_MS, () => play('pluck', i + 4));
        later(250 + count * PATCH_MS, () => { play('yes'); each(cast.hop); });
      } else if (type === 'tangled') {
        play('no');
        play('creak');
        each(cast.shake);
      } else if (type === 'cut') play('snip');
      else if (type === 'lamp') play('pluck', 9);
    },
    close() { timers.forEach(clearTimeout); },
  };
}
