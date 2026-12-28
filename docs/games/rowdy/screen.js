import { nameOf, plushieHead } from '../../art/plushies.js';
import { mulberry32, shuffle } from '../../shared/rng.js';
import { h, replay } from '../../shared/ui.js';
import { createEnd } from './end.js';
import { ICONS } from './icons.js';
import { FLIGHT_MS, createTicker, playThrow, soundOf } from './moments.js';
import { createRow } from './row.js';
import { DIFFICULTIES, clockFace } from './rules.js';

const STEPS = 12;
const COVERS = ['ink', 'ice', 'fruit'];
const TURNS = ['flip', 'jumble'];
const CELLS = Array.from({ length: 81 }, (_, cell) => cell);
const boxOf = (cell) => Math.floor(cell / 27) * 3 + Math.floor((cell % 9) / 3);
const byBox = (nodes) => Array.from({ length: 9 }, (_, box) => nodes.filter((_node, cell) => boxOf(cell) === box));

// A choice shows how empty its board is.
const SCATTERED = shuffle(CELLS, mulberry32(3));
const miniature = ({ blanks }) => h('div', { class: 'rw-mini' }, byBox(CELLS.map((cell) => h('i', { class: SCATTERED.indexOf(cell) < blanks && 'gap' })))
  .map((cells) => h('span', {}, cells)));

export function mount(root, { players, cast, play }) {
  const flying = new Set();
  const tick = createTicker(play);
  let state = null;
  let isOpen = true;

  const time = h('div', { class: 'rw-time display' });
  const sand = h('i');
  const count = h('b', { class: 'rw-count display', hidden: true });
  const squares = CELLS.map(() => h('div', { class: 'rw-square' }));
  const boxes = byBox(squares).map((cells) => h('div', { class: 'rw-box' }, cells));
  const picks = h('p', { class: 'rw-picks display' });
  const menu = h('div', { class: 'rw-menu' }, picks, h('div', { class: 'rw-cards' }, Object.values(DIFFICULTIES).map((level) => (
    h('div', { class: 'rw-card card' }, miniature(level), h('b', { class: 'display' }, level.name))))));
  const table = h('div', { class: 'rw-end' });

  const rows = players.map((player) => {
    const row = createRow(player);
    const cover = h('div', { class: 'rw-cover', 'data-with': '' });
    cast.el(player.id).append(cover);
    return { ...row, cover };
  });
  const sides = [0, 1].map((side) => h('div', { class: `rw-side rw-side${side}` }, rows.filter((_, seat) => seat % 2 === side).map((row) => row.node)));

  root.classList.add(players.length > 4 ? 'rw-crowd' : 'rw-few');
  root.append(
    h('div', { class: 'rw-clock' }, time, h('div', { class: 'rw-sand' }, sand)),
    h('div', { class: 'rw-middle' }, h('div', { class: 'rw-board' }, boxes), count), ...sides, menu, table,
  );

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

  // What is done to somebody shows on their plushie too.
  function drawRow({ draw, cover }, seat, { blanks, phase }) {
    const { place, effects } = state.seats[seat];
    const { id } = players[seat];
    draw(state.seats[seat], blanks);
    for (const turn of TURNS) cast.el(id).classList.toggle(`rw-${turn}`, effects.includes(turn));
    const covered = COVERS.find((type) => effects.includes(type)) ?? '';
    if (cover.dataset.with !== covered) {
      cover.dataset.with = covered;
      cover.innerHTML = ICONS[covered] ?? '';
    }
    if (phase !== 'over') cast.mood(id, place ? 'joy' : effects.length ? 'oops' : 'happy');
  }

  function tellTime() {
    const { level, isPaused, raceAt, deadline } = state;
    root.classList.toggle('waiting', isPaused);
    const isClosing = deadline !== null;
    const now = Date.now();
    const ms = Math.max(0, isClosing ? deadline - now : 0);
    root.classList.toggle('closing', isClosing);
    if (isPaused) time.textContent = 'Waiting for company';
    else time.textContent = clockFace(isClosing ? ms + 999 : raceAt === null ? 0 : now - raceAt);
    if (isClosing) sand.style.transform = `scaleX(${ms / DIFFICULTIES[level].lastCallMs})`;
    const { start, beat } = tick(state, now);
    count.hidden = !start;
    if (beat === 'start') {
      count.textContent = start;
      replay(count, 'rw-slam');
    } else if (beat === 'end') replay(time, 'rw-beat');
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

  function flash(id) {
    const [x, y] = middleOf(id);
    animate(h('div', { class: 'rw-flyer', html: ICONS.mirror }), [
      { transform: `translate(${x}px, ${y}px) scale(.4)` }, { transform: `translate(${x}px, ${y}px) scale(2)`, offset: 0.3 },
      { transform: `translate(${x}px, ${y}px) scale(2)`, opacity: 1, offset: 0.7 }, { transform: `translate(${x}px, ${y}px) scale(2.2)`, opacity: 0 },
    ], { duration: 800 });
  }

  function react({ by, emoji }) {
    const [x, y] = middleOf(by);
    const at = (up, size) => `translate(${x}px, ${y - innerHeight * up}px) scale(${size})`;
    animate(h('div', { class: 'rw-flyer rw-emoji' }, emoji), [
      { transform: at(0.05, 0.4), opacity: 1 }, { transform: at(0.24, 1.2), opacity: 1, offset: 0.7 }, { transform: at(0.3, 1), opacity: 0 },
    ], { duration: 1600, easing: 'ease-out' });
  }

  const hop = ({ by }) => cast.hop(by);
  const HAPPENS = {
    wrong: ({ by }) => cast.shake(by),
    flag: hop,
    'gold-won': hop,
    gift: hop,
    finish: hop,
    attack: (thrown) => playThrow(thrown, { play, isOpen: () => isOpen, fly, mirror: flash, hit: cast.shake }),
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
      if (phase === 'over' && !table.firstChild) table.append(...createEnd(players, state));
      tellTime();
    },
    event(e) {
      const sound = soundOf(e, players);
      if (sound) play(...sound);
      HAPPENS[e.type]?.(e);
    },
    close() {
      isOpen = false;
      clearInterval(clock);
      flying.forEach((motion) => motion.cancel());
    },
  };
}
