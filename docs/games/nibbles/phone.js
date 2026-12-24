import { createTaps } from '../../shared/taps.js';
import { h, replay } from '../../shared/ui.js';
import { createTray } from './tray.js';

const SHORTEST = 3;
const SAY_MS = 1300;
const GIVE_UP_MS = 2500;
const WHY = { gone: 'Too late', word: 'Not a word' };

export function mount(root, { me, players, send, buzz, now }) {
  const clock = h('b', { class: 'nb-clock display' });
  const score = h('b', { class: 'nb-score display' }, '0');
  const word = h('div', { class: 'nb-word display' });
  const cover = h('div', { class: 'nb-cover display' });
  const table = h('div', { class: 'nb-table' });
  root.append(h('div', { class: 'nb-top' }, clock, score), word, table);
  let state = null;
  let tray = null;
  let path = [];
  let finger = null;
  let sent = null;
  let quiet = null;
  const taps = createTaps();

  const letters = (cells) => cells.map((cell) => state.tiles[cell].letter).join('');
  const isOpen = (cell) => !sent?.cells.includes(cell);
  const touches = (a, b) => Math.max(Math.abs((a % state.size) - (b % state.size)), Math.abs(Math.floor(a / state.size) - Math.floor(b / state.size))) === 1;

  function say(text, kind = '') {
    clearTimeout(quiet);
    word.className = `nb-word display ${kind}`;
    word.textContent = text;
    word.style.setProperty('--long', Math.max(8, text.length));
    if (kind) quiet = setTimeout(hint, SAY_MS);
  }

  function hint() {
    const isNew = state.phase === 'play' && state.ends !== null && !state.counts[me.seat];
    say(isNew ? 'Swipe a word' : '', '');
    word.classList.toggle('nb-hint', isNew);
  }

  function draw() {
    tray.trace(sent?.cells ?? path);
  }

  function extend(cell) {
    if (cell === null || !isOpen(cell)) return;
    if (cell === path.at(-2)) {
      path.pop();
      taps.back(path.length - 1);
    } else if (path.includes(cell) || (path.length && !touches(path.at(-1), cell))) return;
    else {
      path.push(cell);
      taps.swipe(path.length - 1);
    }
    buzz(8);
    say(letters(path));
    draw();
  }

  // A fast finger skips places between two reports, so the line between them is walked in small steps.
  function follow(e) {
    const steps = Math.max(1, Math.ceil(Math.hypot(e.clientX - finger.x, e.clientY - finger.y) / 8));
    for (let i = 1; i <= steps; i++) extend(tray.cellAt(finger.x + ((e.clientX - finger.x) * i) / steps, finger.y + ((e.clientY - finger.y) * i) / steps));
    Object.assign(finger, { x: e.clientX, y: e.clientY });
  }

  function start(e) {
    if (finger || state.phase !== 'play' || state.ends === null) return;
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
    table.setPointerCapture(e.pointerId);
    path = [];
    extend(tray.cellAt(e.clientX, e.clientY));
  }

  function drop() {
    path = [];
    finger = null;
    draw();
  }

  function finish(e) {
    if (e.pointerId !== finger?.id) return;
    const cells = path;
    const isLong = cells.length > 0 && letters(cells).length >= SHORTEST;
    drop();
    if (!isLong) return hint();
    clearTimeout(sent?.timer);
    sent = { cells, timer: setTimeout(settle, GIVE_UP_MS) };
    send({ do: 'eat', ids: cells.map((cell) => state.tiles[cell].id) });
    draw();
  }

  function settle() {
    clearTimeout(sent?.timer);
    sent = null;
    draw();
    if (!finger) hint();
  }

  table.addEventListener('pointerdown', start);
  table.addEventListener('pointermove', (e) => { if (e.pointerId === finger?.id) follow(e); });
  table.addEventListener('pointerup', finish);
  table.addEventListener('pointercancel', (e) => { if (e.pointerId === finger?.id) { drop(); hint(); } });
  root.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  let shown = '';
  function tell() {
    if (!state) return;
    const { phase, ends, left } = state;
    const seconds = phase === 'over' ? 0 : Math.max(0, Math.ceil((ends === null ? left : ends - now()) / 1000));
    const print = `${phase} ${seconds} ${ends === null}`;
    if (print === shown) return;
    shown = print;
    clock.textContent = phase === 'ready' ? '' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    clock.classList.toggle('hurry', phase === 'play' && seconds <= 10);
    const isWaiting = ends === null && phase !== 'over';
    cover.hidden = phase !== 'ready' && !isWaiting;
    cover.classList.toggle('words', isWaiting);
    cover.textContent = isWaiting ? 'Waiting for company' : Math.min(3, seconds);
  }
  const timer = setInterval(tell, 100);

  function update(next) {
    const isFirst = !state;
    const isEaten = (cell) => next.tiles[cell].id !== state.tiles[cell].id;
    const lost = finger && path.some(isEaten) ? path : null;
    state = next;
    if (isFirst) {
      tray = createTray(state.size);
      table.append(tray.node, cover);
    }
    root.dataset.phase = state.phase;
    root.style.setProperty('--n', state.size);
    tray.update(state.tiles);
    if (state.phase === 'over') drop();
    // Somebody else was faster: what is left of the word is no use.
    if (lost) {
      drop();
      tray.refuse(lost);
      say(WHY.gone, 'bad');
      taps.bad();
      buzz(60);
    }
    const mine = String(state.scores[me.seat]);
    if (score.textContent !== mine) {
      score.textContent = mine;
      if (!isFirst) replay(score, 'nb-up');
    }
    score.classList.toggle('nb-first', state.scores[me.seat] > 0 && state.scores[me.seat] === Math.max(...state.scores));
    tell();
    if (!finger && !word.matches('.good, .bad')) hint();
  }

  function event(e) {
    if (e.type === 'start') buzz(80);
    if (e.type === 'ate') tray.ate(e.ids, players.find((p) => p.id === e.by).seat);
    if (e.by !== me.id || !['ate', 'no'].includes(e.type)) return;
    const { cells } = sent ?? { cells: e.ids.map((id) => id % state.tiles.length) };
    clearTimeout(sent?.timer);
    sent = null;
    draw();
    if (e.type === 'no') {
      tray.refuse(cells);
      taps.bad();
    } else taps.good(e.points);
    buzz(e.type === 'ate' ? [20, 30, 40] : 60);
    if (!finger) say(e.type === 'ate' ? `${e.word.toUpperCase()} +${e.points}` : WHY[e.why], e.type === 'ate' ? 'good' : 'bad');
  }

  return {
    update,
    event,
    close() {
      tray?.close();
      taps.close();
      clearInterval(timer);
      clearTimeout(quiet);
      clearTimeout(sent?.timer);
    },
  };
}
