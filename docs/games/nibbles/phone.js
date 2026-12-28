import { plushieHead } from '../../art/plushies.js';
import { standings } from '../../shared/standings.js';
import { createTaps } from '../../shared/taps.js';
import { h, replay } from '../../shared/ui.js';
import { ordinal } from '../rowdy/rules.js';
import { createCompany } from './company.js';
import { createDemo } from './demo.js';
import { KINDS, worth } from './kinds.js';
import { URGENT, createKitchen } from './kitchen.js';
import { createTray } from './tray.js';

const SHORTEST = 3;
const SAY_MS = 1300;
const GIVE_UP_MS = 2500;
const WHY = { gone: 'Too late', word: 'Not a word', had: 'Already found' };

export function mount(root, { me, players, send, buzz, now, hasTV, play, tune }) {
  const clock = h('b', { class: 'nb-clock display' });
  const score = h('b', { class: 'nb-score display' }, '0');
  const word = h('div', { class: 'nb-word display' });
  const cover = h('div', { class: 'nb-cover display' });
  const table = h('div', { class: 'nb-table' });
  const found = h('div', { class: 'nb-found' });
  const demos = [];
  const choice = h('div', { class: 'nb-choose' }, Object.entries(KINDS).map(([kind, { name, says }]) => {
    const demo = createDemo(kind, me.seat);
    demos.push(demo);
    return h('button', { class: 'card nb-kind', type: 'button', 'data-kind': kind, onclick: () => { buzz(15); send({ do: 'choose', kind }); } },
      demo.node, h('span', {}, h('b', {}, name), says.map((line) => h('small', {}, line))));
  }));
  // Without a TV this is where the others are.
  const company = hasTV ? null : createCompany(players, me);
  const news = h('div', { class: 'nb-news' });
  root.append(choice, h('div', { class: 'nb-top' }, clock, score), ...company ? [company.node, news] : [], word, table, found);
  let state = null;
  let tray = null;
  let path = [];
  let finger = null;
  let sent = null;
  let quiet = null;
  const taps = createTaps();
  const kitchen = createKitchen({ play, tune });

  const letters = (cells) => cells.map((cell) => state.tiles[cell].letter).join('');
  const isClassic = () => state.kind === 'classic';
  const isOpen = (cell) => isClassic() || !sent?.cells.includes(cell);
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
    tray.trace(path.length ? path : sent?.cells ?? []);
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
    if (!state || state.phase === 'choose') return;
    const { phase, ends, left } = state;
    const seconds = phase === 'over' ? 0 : Math.max(0, Math.ceil((ends === null ? left : ends - now()) / 1000));
    kitchen.hear(state, seconds);
    const print = `${phase} ${seconds} ${ends === null}`;
    if (print === shown) return;
    shown = print;
    clock.textContent = phase === 'ready' ? '' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    clock.classList.toggle('hurry', phase === 'play' && seconds <= URGENT);
    const isWaiting = ends === null && phase !== 'over';
    cover.hidden = phase !== 'ready' && !isWaiting;
    cover.classList.toggle('words', isWaiting);
    cover.textContent = isWaiting ? 'Waiting for company' : Math.min(3, seconds);
  }
  const timer = setInterval(tell, 100);

  function endChoice() {
    demos.splice(0).forEach((demo) => demo.close());
    choice.remove();
  }

  function drawFound(words) {
    const list = state.lists?.[me.seat] ?? words.map((one) => ({ word: one })).reverse();
    found.replaceChildren(...list.map((one) => h('span', { class: one.shared && 'shared' }, one.word)));
  }

  function update(next, mine) {
    const isEaten = (cell) => next.tiles[cell].id !== state.tiles[cell].id;
    const lost = finger && path.some(isEaten) ? path : null;
    state = next;
    root.dataset.phase = state.phase;
    if (state.phase === 'choose') return;
    const isFirst = !tray;
    if (isFirst) {
      endChoice();
      tray = createTray(state.size);
      table.append(tray.node, cover);
      root.dataset.kind = state.kind;
    }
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
    if (isClassic()) drawFound(mine.words);
    const numbers = isClassic() && state.phase !== 'over' ? state.counts : state.scores;
    company?.update(numbers, state.scores);
    const mark = String(numbers[me.seat]);
    if (score.textContent !== mark) {
      score.textContent = mark;
      if (!isFirst) replay(score, 'nb-up');
    }
    score.classList.toggle('nb-first', state.scores[me.seat] > 0 && state.scores[me.seat] === Math.max(...state.scores));
    tell();
    if (!finger && !word.matches('.good, .bad')) hint();
  }

  // What the others do. Their own bite everybody hears from their own finger.
  function hearOf(e) {
    if (e.type === 'start') play('yes');
    if (e.type === 'stop') play('thump');
    if (e.by === me.id) return;
    if (e.type === 'found') play('eat', 1);
    if (e.type !== 'ate') return;
    const { seat, plushie } = players.find((p) => p.id === e.by);
    news.replaceChildren(h('p', { class: `seat${seat}` }, h('span', { html: plushieHead(plushie, 'joy') }), h('b', {}, e.word), `+${e.points}`));
    play('eat', e.points);
    play('land', e.ids.length);
  }

  function event(e) {
    hearOf(e);
    if (e.type === 'start') buzz(80);
    if (e.type === 'ate') tray.ate(e.ids, players.find((p) => p.id === e.by).seat);
    if (e.by !== me.id || !['ate', 'found', 'no'].includes(e.type)) return;
    const cells = e.ids.map((id) => id % state.tiles.length);
    if (String(sent?.cells) === String(cells)) {
      clearTimeout(sent.timer);
      sent = null;
    }
    draw();
    if (e.type === 'no') {
      tray.refuse(cells);
      taps.bad();
      buzz(60);
      if (!finger) say(WHY[e.why], 'bad');
      return;
    }
    const made = e.word ?? letters(cells);
    const points = worth(made.length);
    taps.good(points);
    buzz([20, 30, 40]);
    if (!finger) say(`${made.toUpperCase()} +${points}`, 'good');
  }

  // How it ended: everybody's best word, or in the classic kind all of them, with those crossed out that several had.
  function sheet() {
    const { scores, counts, best, lists } = state;
    const most = Math.max(...scores);
    const about = (seat) => {
      if (!counts[seat]) return h('small', {}, 'No words');
      if (lists) return h('p', { class: 'nb-list' }, lists[seat].map((one) => h('span', { class: one.shared && 'shared' }, one.word, !one.shared && h('i', {}, worth(one.word.length)))));
      return h('p', { class: 'nb-best' }, h('b', {}, best[seat].word), h('small', {}, `${ordinal(1 + scores.filter((score) => score > scores[seat]).length)} · ${counts[seat]} ${counts[seat] === 1 ? 'word' : 'words'}`));
    };
    return standings([...players].sort((a, b) => scores[b.seat] - scores[a.seat]).map((player) => (
      { player, about: about(player.seat), score: scores[player.seat], isFirst: most > 0 && scores[player.seat] === most })));
  }

  return {
    update,
    event,
    sheet,
    close() {
      endChoice();
      tray?.close();
      taps.close();
      clearInterval(timer);
      clearTimeout(quiet);
      clearTimeout(sent?.timer);
    },
  };
}
