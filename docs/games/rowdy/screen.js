import { nameOf, plushieHead } from '../../art/plushies.js';
import { mulberry32, shuffle } from '../../shared/rng.js';
import { h, replay } from '../../shared/ui.js';
import { ICONS } from './icons.js';
import { DIFFICULTIES } from './rules.js';

const URGENT = 10;
const FLIGHT_MS = 560;
const STEPS = 12;
const COVERS = ['ink', 'ice', 'fruit'];
const TURNS = ['flip', 'jumble'];

const CROWN = '<svg viewBox="0 0 40 26" aria-hidden="true"><path d="M3 23L1 6l10 7L20 1l9 12 10-7-2 17z"/></svg>';
const CELLS = Array.from({ length: 81 }, (_, cell) => cell);
const boxOf = (cell) => Math.floor(cell / 27) * 3 + Math.floor((cell % 9) / 3);
const clockFace = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const ordinal = (n) => `${n}${['', 'st', 'nd', 'rd'][n] ?? 'th'}`;
const byBox = (nodes) => Array.from({ length: 9 }, (_, box) => nodes.filter((_node, cell) => boxOf(cell) === box));

// A choice shows how empty its board is.
const SCATTERED = shuffle(CELLS, mulberry32(3));
const miniature = ({ blanks }) => h('div', { class: 'rw-mini' }, byBox(CELLS.map((cell) => h('i', { class: SCATTERED.indexOf(cell) < blanks && 'gap' })))
  .map((cells) => h('span', {}, cells)));

export function mount(root, { players, cast, play }) {
  const seatOf = (id) => players.find((p) => p.id === id).seat;
  const flying = new Set();
  let state = null;
  let isOpen = true;
  let lastSecond = null;

  const time = h('div', { class: 'rw-time display' });
  const sand = h('i');
  const count = h('b', { class: 'rw-count display', hidden: true });
  const squares = CELLS.map(() => h('div', { class: 'rw-square' }));
  const boxes = byBox(squares).map((cells) => h('div', { class: 'rw-box' }, cells));
  const picks = h('p', { class: 'rw-picks display' });
  const menu = h('div', { class: 'rw-menu' }, picks, h('div', { class: 'rw-cards' }, Object.values(DIFFICULTIES).map((level) => (
    h('div', { class: 'rw-card card' }, miniature(level), h('b', { class: 'display' }, level.name))))));
  const table = h('div', { class: 'rw-end' });

  const rows = players.map(({ id, seat, plushie }) => {
    const bar = h('i');
    const left = h('b', { class: 'rw-left display' });
    const flags = h('span', { class: 'rw-flags' });
    const pockets = h('span', { class: 'rw-pockets' });
    const effects = h('span', { class: 'rw-effects' });
    const took = h('span', { class: 'rw-took' });
    const node = h('div', { class: `rw-row seat${seat}` },
      h('div', { class: 'rw-face' }, h('span', { html: plushieHead(plushie) }), h('i', { html: CROWN })),
      h('div', { class: 'rw-body' }, h('div', { class: 'rw-bar' }, bar), h('div', { class: 'rw-low' }, flags, took, pockets, effects)), left);
    const cover = h('div', { class: 'rw-cover' });
    cast.el(id).append(cover);
    return { node, bar, left, flags, pockets, effects, took, cover, shown: {} };
  });
  const sides = [0, 1].map((side) => h('div', { class: `rw-side rw-side${side}` }, rows.filter((_, seat) => seat % 2 === side).map((row) => row.node)));

  root.classList.add(players.length > 4 ? 'rw-crowd' : 'rw-few');
  root.append(
    h('div', { class: 'rw-clock' }, time, h('div', { class: 'rw-sand' }, sand)),
    h('div', { class: 'rw-middle' }, h('div', { class: 'rw-board' }, boxes), count), ...sides, menu, table,
  );

  // Draws a part of a row again only when what it shows is new.
  function fresh(row, what, value, draw) {
    const print = JSON.stringify(value);
    if (row.shown[what] === print) return;
    const isFirst = !(what in row.shown);
    row.shown[what] = print;
    draw(isFirst);
  }

  function drawBoard({ givens, owners, flags, gold }) {
    squares.forEach((square, cell) => {
      const isGold = gold?.cell === cell;
      const key = givens?.[cell] ? `given ${givens[cell]}` : isGold ? 'gold' : owners[cell] !== null ? `own seat${owners[cell]}` : 'open';
      if (square.dataset.key === key) return;
      square.dataset.key = key;
      square.className = `rw-square ${givens?.[cell] ? 'given' : key}`;
      square.innerHTML = isGold ? ICONS.gold : givens?.[cell] || '';
    });
    boxes.forEach((box, i) => {
      if (flags[i] === null || box.dataset.flag === String(flags[i])) return;
      box.dataset.flag = flags[i];
      box.append(h('div', { class: `rw-claim seat${flags[i]}`, html: plushieHead(players[flags[i]].plushie, 'joy') }));
    });
  }

  function drawRow(row, seat, { blanks, phase }) {
    const { left, place, rank, flags, pockets, effects, locked, finishedMs } = state.seats[seat];
    row.bar.style.transform = `scaleX(${blanks ? 1 - left / blanks : 0})`;
    row.node.classList.toggle('done', place !== null);
    row.node.classList.toggle('lead', rank === 1 && left < blanks);
    row.node.classList.toggle('locked', locked);
    fresh(row, 'left', [left, place, blanks], (isFirst) => {
      row.left.textContent = place ? ordinal(place) : blanks ? left : '';
      row.took.textContent = place ? clockFace(Math.floor(finishedMs / 1000)) : '';
      if (!isFirst) replay(row.left, 'rw-bump');
    });
    fresh(row, 'flags', flags, () => { row.flags.innerHTML = flags ? `${ICONS.flag}<b>${flags}</b>` : ''; });
    fresh(row, 'pockets', pockets, () => row.pockets.replaceChildren(...Array.from({ length: pockets }, () => h('i'))));
    fresh(row, 'effects', effects, () => {
      row.effects.innerHTML = effects.map((type) => ICONS[type]).join('');
      const toy = cast.el(players[seat].id);
      for (const turn of TURNS) toy.classList.toggle(`rw-${turn}`, effects.includes(turn));
      row.cover.innerHTML = ICONS[COVERS.find((type) => effects.includes(type))] ?? '';
    });
    if (phase !== 'over') cast.mood(players[seat].id, place ? 'joy' : effects.length ? 'oops' : 'happy');
  }

  function drawEnd({ rows: lines, awards }) {
    if (table.firstChild) return;
    const inOrder = [...lines].sort((a, b) => b.points.total - a.points.total);
    const most = inOrder[0].points.total;
    const cells = (tag, ...all) => all.map((one) => h(tag, {}, one));
    const icon = (name) => h('span', { html: ICONS[name] });
    table.append(
      h('table', { class: 'card' },
        h('thead', {}, h('tr', {}, cells('th', '', 'Time', 'Finish', icon('flag'), icon('gold'), 'Total'))),
        h('tbody', {}, inOrder.map(({ seat, place, left, finishedMs, points }) => h('tr', { class: `seat${seat}${points.total === most ? ' first' : ''}` },
          h('td', { html: plushieHead(players[seat].plushie) }),
          cells('td', place ? clockFace(Math.floor(finishedMs / 1000)) : `${left} to go`, points.finish || '–', points.flags || '–', points.golds || '–', h('b', { class: 'display' }, points.total)))))),
      h('div', { class: 'rw-awards' }, awards.map(({ seat, title, why }) => h('div', { class: `rw-award seat${seat}` },
        h('span', { html: plushieHead(players[seat].plushie, 'joy') }), h('p', {}, h('b', { class: 'display' }, title), h('small', {}, why))))),
    );
  }

  function tellTime() {
    const { phase, level, isPaused, startsAt, raceAt, deadline } = state;
    root.classList.toggle('waiting', isPaused);
    const isClosing = deadline !== null;
    const now = Date.now();
    const ms = Math.max(0, isClosing ? deadline - now : 0);
    const seconds = Math.ceil(ms / 1000);
    root.classList.toggle('closing', isClosing);
    if (isPaused) time.textContent = 'Waiting for company';
    else if (isClosing) time.textContent = clockFace(seconds);
    else time.textContent = clockFace(raceAt === null ? 0 : Math.max(0, Math.floor((now - raceAt) / 1000)));
    if (isClosing) sand.style.transform = `scaleX(${ms / DIFFICULTIES[level].lastCallMs})`;
    const start = phase === 'countdown' && !isPaused ? Math.min(3, Math.max(1, Math.ceil((startsAt - now) / 1000))) : 0;
    count.hidden = !start;
    const second = start ? `start ${start}` : isClosing ? `end ${seconds}` : null;
    if (second === lastSecond) return;
    lastSecond = second;
    if (start) {
      count.textContent = start;
      replay(count, 'rw-slam');
      play('pluck', 6 - start * 2);
    } else if (isClosing && seconds && seconds <= URGENT) {
      replay(time, 'rw-beat');
      play('chip');
    }
  }

  // ---- things that happen ----

  const middleOf = (id) => {
    const box = cast.el(id).querySelector('.cast-toy').getBoundingClientRect();
    return [box.left + box.width / 2, box.top + box.height / 2];
  };

  async function animate(node, frames, options) {
    root.append(node);
    const motion = node.animate(frames, options);
    flying.add(motion);
    await motion.finished.catch(() => {});
    flying.delete(motion);
    node.remove();
  }

  function fly(from, to, item) {
    const [[ax, ay], [bx, by]] = [middleOf(from), middleOf(to)];
    const lift = innerHeight * 0.3;
    const frames = Array.from({ length: STEPS + 1 }, (_, i) => {
      const t = i / STEPS;
      const up = Math.sin(t * Math.PI);
      return { transform: `translate(${ax + (bx - ax) * t}px, ${ay + (by - ay) * t - up * lift}px) rotate(${t * 720}deg) scale(${1 + up * 0.7})` };
    });
    return animate(h('div', { class: 'rw-flyer', html: ICONS[item] }), frames, { duration: FLIGHT_MS, easing: 'linear' });
  }

  async function attack({ from, target, to, item, bounced, landed }) {
    play('whoosh');
    await fly(from, target, item);
    if (!isOpen) return;
    if (bounced) {
      play('chip');
      const [x, y] = middleOf(target);
      animate(h('div', { class: 'rw-flyer', html: ICONS.mirror }), [
        { transform: `translate(${x}px, ${y}px) scale(.4)` }, { transform: `translate(${x}px, ${y}px) scale(2)`, offset: 0.3 },
        { transform: `translate(${x}px, ${y}px) scale(2)`, opacity: 1, offset: 0.7 }, { transform: `translate(${x}px, ${y}px) scale(2.2)`, opacity: 0 },
      ], { duration: 800 });
      if (to === from) await fly(target, from, item);
      if (!isOpen) return;
    }
    if (!landed) return;
    play('thump');
    cast.shake(to);
  }

  function react({ by, emoji }) {
    play('pop');
    const [x, y] = middleOf(by);
    const at = (up, size) => `translate(${x}px, ${y - innerHeight * up}px) scale(${size})`;
    animate(h('div', { class: 'rw-flyer rw-emoji' }, emoji), [
      { transform: at(0.05, 0.4), opacity: 1 }, { transform: at(0.24, 1.2), opacity: 1, offset: 0.7 }, { transform: at(0.3, 1), opacity: 0 },
    ], { duration: 1600, easing: 'ease-out' });
  }

  const HAPPENS = {
    go: () => play('yes'),
    fill: ({ by }) => play('crumb', seatOf(by)),
    wrong: ({ by }) => { play('no'); cast.shake(by); },
    flag: ({ by }) => { play('cheers'); cast.hop(by); },
    gold: () => play('wake', 6),
    'gold-won': ({ by }) => { play('cheers'); cast.hop(by); },
    gift: ({ by }) => { play('wake', 2); cast.hop(by); },
    finish: ({ by }) => { play('yes'); cast.hop(by); },
    lastcall: () => play('trap'),
    attack,
    react,
  };

  const clock = setInterval(() => { if (state) tellTime(); }, 100);

  return {
    update(next) {
      state = next;
      const { phase, first } = state;
      root.dataset.phase = phase;
      cast.turn(phase === 'choose' ? players[first].id : null);
      picks.textContent = `${nameOf(players[first].plushie)} picks`;
      drawBoard(state);
      rows.forEach((row, seat) => drawRow(row, seat, state));
      if (phase === 'over') drawEnd(state);
      tellTime();
    },
    event(e) { HAPPENS[e.type]?.(e); },
    close() {
      isOpen = false;
      clearInterval(clock);
      flying.forEach((motion) => motion.cancel());
    },
  };
}
