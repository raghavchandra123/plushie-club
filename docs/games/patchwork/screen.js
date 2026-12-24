import { cloth } from '../../shared/fabric.js';
import { h, replay } from '../../shared/ui.js';
import { createGain, createQuilt, createWord } from './quilt.js';
import { joins, NEEDLE_POINTS, NEEDLES, PLACES, tally } from './score.js';

const REVEAL_MS = 130;
const TAPE = 84;
const LIFT_MS = 1300;
const NEEDLE = `<svg viewBox="0 0 24 120" aria-hidden="true">
  <path class="pw-tail" d="M12 11C19 15 22 24 17 34S9 52 16 62"/>
  <path class="pw-head" fill-rule="evenodd" d="M12 1C14.4 1 14.8 6 14.7 14L14.1 62L11.6 58L10 63L9.3 14C9.2 6 9.6 1 12 1ZM12 5.5C11 5.5 10.7 8 10.7 11S11 16.5 12 16.5 13.3 14 13.3 11 13 5.5 12 5.5Z"/>
  <path class="pw-point" d="M10 63L11.6 58L14.1 62L12.3 119H11.7Z"/></svg>`;

export function mount(root, { players, cast, play }) {
  const each = (what) => players.forEach((p) => what(p.id));
  const timers = new Set();
  const later = (ms, what) => {
    const timer = setTimeout(() => { timers.delete(timer); what(); }, ms);
    timers.add(timer);
  };
  let ui = null;

  function buildRow(i) {
    const places = Array.from({ length: PLACES }, () => h('span', { class: 'pw-place' }, h('i', { style: `background:${cloth(i)}` }), h('b')));
    const twice = h('b', { class: 'pw-twice' }, '×2');
    const sum = h('b', { class: 'pw-sum display' });
    return { places, twice, sum, node: h('div', { class: 'pw-row' }, h('div', { class: 'pw-places' }, places, twice), sum) };
  }

  function build(state) {
    const quilt = createQuilt(state, { players });
    const word = createWord(players);
    const gain = createGain();
    const rows = Array.from({ length: tally(state).cloths.length }, (_, i) => buildRow(i));
    const needles = Array.from({ length: NEEDLES }, () => h('div', { class: 'pw-needle', html: NEEDLE }, h('b', {}, `+${NEEDLE_POINTS}`)));
    const total = h('b', { class: 'pw-total display' });
    const strips = rows.map((_, i) => h('i', { class: 'pw-strip', style: `background:${cloth(i)}` }));
    const steel = h('i', { class: 'pw-strip steel' });
    const marks = Array.from({ length: 8 }, (_, i) => h('span', { style: `bottom:${((i + 1) * 1000) / TAPE}%` }, String((i + 1) * 10)));
    const tape = h('div', { class: 'pw-tape' }, marks, h('div', { class: 'pw-strips' }, strips.toReversed(), steel),
      h('b', { class: 'pw-target display', style: `bottom:${(state.target * 100) / TAPE}%` }, String(state.target)));
    const frame = h('div', { class: 'pw-frame' }, quilt.node);
    const hint = h('div', { class: 'pw-hint', hidden: true });
    const table = h('div', { class: 'pw-table' },
      h('div', { class: 'pw-wall' }),
      h('div', { class: 'pw-rows' }, rows.map((row) => row.node), hint),
      h('div', { class: 'pw-middle' }, h('div', { class: 'pw-line' }, word.node, gain.node), frame),
      tape,
      h('div', { class: 'pw-side' }, h('div', { class: 'card pw-card' }, total, h('span', { class: 'pw-of' }, 'of ', h('b', {}, String(state.target)))), h('div', { class: 'pw-needles' }, needles)));
    root.append(table);
    return { table, frame, quilt, word, gain, hint, rows, needles, total, strips, steel };
  }

  function drawScore(state) {
    const { cloths, total } = tally(state);
    cloths.forEach(({ pieces, joined, points }, i) => {
      const { node, places, sum } = ui.rows[i];
      node.classList.toggle('joined', joined);
      node.classList.toggle('apart', pieces.length === PLACES && !joined);
      node.classList.toggle('ready', state.finishable && pieces.length < PLACES);
      node.classList.toggle('joining', state.finishable && joins(state.size, state.pieces, i, state.path.map((p) => p.at)));
      places.forEach((place, k) => {
        place.classList.toggle('full', k < pieces.length);
        place.lastChild.textContent = pieces[k] ?? '';
      });
      sum.textContent = points || '';
      ui.strips[i].style.height = `${(points * 100) / TAPE}%`;
    });
    ui.steel.style.height = `${(state.needles * NEEDLE_POINTS * 100) / TAPE}%`;
    ui.needles.forEach((needle, i) => needle.classList.toggle('broken', i >= state.needles));
    ui.total.textContent = total;
    ui.table.classList.toggle('reached', total >= state.target);
  }

  function drawCast({ phase, path, turn }) {
    cast.turn(phase === 'play' ? turn : null);
    each((id) => {
      if (phase === 'sewn') cast.mood(id, 'joy');
      else if (phase === 'snapped' || phase === 'cut') cast.mood(id, 'oops');
      else if (phase === 'play') cast.mood(id, id === turn ? 'think' : path.length ? 'shh' : 'happy');
    });
  }

  function hintFor({ phase, path, finishable, pieces, needles }) {
    if (phase !== 'play' || pieces.length || needles < NEEDLES) return null;
    if (!path.length) return ['One letter each.', 'No talking.'];
    return finishable ? ['Pick a cloth,', 'or go on.'] : null;
  }

  // One of two says it. In a larger company a bubble would cover whoever sits behind, so there it hangs under the cloths.
  function drawHint(state) {
    const lines = hintFor(state);
    const hint = lines && h('div', { class: 'pw-cue' }, lines.map((line) => h('div', {}, line)));
    if (players.length === 2) each((id) => cast.say(id, id === state.turn ? hint : null));
    else {
      ui.hint.hidden = !hint;
      if (hint) ui.hint.replaceChildren(hint);
    }
  }

  // Lifts the quilt off the table and hangs it on the wall.
  function hang() {
    const from = ui.frame.getBoundingClientRect();
    ui.table.classList.add('done');
    const to = ui.frame.getBoundingClientRect();
    const [dx, dy] = [from.left + from.width / 2 - to.left - to.width / 2, from.top + from.height / 2 - to.top - to.height / 2];
    const big = from.width / to.width;
    ui.frame.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${big})` },
      { transform: `translate(${dx}px, ${dy - 12}px) scale(${big * 1.03})`, offset: 0.35 },
      { transform: 'none' },
    ], { duration: LIFT_MS, easing: 'cubic-bezier(.5, 0, .2, 1)' });
    play('whoosh');
    later(LIFT_MS - 150, () => play('thump'));
  }

  return {
    update(state) {
      const isFirst = !ui;
      ui ??= build(state);
      ui.quilt.update(state);
      ui.word.update(state);
      drawScore(state);
      ui.gain.update(state);
      drawCast(state);
      drawHint(state);
      if (state.phase !== 'done' || ui.table.classList.contains('done')) return;
      if (isFirst) ui.table.classList.add('done');
      else hang();
    },
    event({ type, by, count, joined }) {
      if (type === 'added') {
        play('stitch', count + 1);
        cast.hop(by);
      } else if (type === 'sewn') {
        for (let i = 0; i < count; i++) later(150 + i * REVEAL_MS, () => play('pluck', i + 4));
        later(250 + count * REVEAL_MS, () => {
          play(joined ? 'win' : 'yes');
          each(cast.hop);
          if (joined) replay(ui.total, 'pw-bump');
        });
      } else {
        play(type === 'cut' ? 'snip' : 'no');
        later(500, () => play('creak'));
        each(cast.shake);
      }
    },
    close() { timers.forEach(clearTimeout); },
  };
}
