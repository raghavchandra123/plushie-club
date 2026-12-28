import { nameOf, plushieHead } from '../../art/plushies.js';
import { cloth, clothName } from '../../shared/fabric.js';
import { ICONS } from '../../shared/icons.js';
import { createTimers, h, replay } from '../../shared/ui.js';
import { neighbours } from './board.js';
import { hintFor } from './hint.js';
import { createMeasure } from './measure.js';
import { soundsOf } from './moments.js';
import { createGain, createQuilt, createWord } from './quilt.js';
import { hasRoom, joins, PLACES, tally } from './score.js';
import { inTurn } from './turns.js';

const GIVE_UP_MS = 5000;
const FACE = { sewn: 'joy', snapped: 'oops', cut: 'oops', done: 'happy' };

export function mount(root, { me, players, send, buzz, hasTV, play }) {
  const timers = createTimers();
  let ui = null;
  let near = null;
  let state = null;
  // What this phone has just done and the TV has not confirmed yet, so that a tap shows at once.
  let sent = null;
  let isArmed = false;
  let wasMyTurn = false;

  const shown = () => sent?.view ?? state;
  const isMyTurn = () => shown().phase === 'play' && shown().turn === me.id;
  const cells = () => state.path.map((p) => p.at);
  // Whoever holds this phone is here, even if the TV has yet to notice that they are back.
  const coming = (view) => inTurn(players, { ...view, skipped: view.skipped.filter((id) => id !== me.id) });

  // Whose turn it is, everyone after that, and me at the end. Of two, only the other one.
  function queueOf(view) {
    const order = coming(view);
    return players.length > 2 ? order.slice(0, order.findIndex((p) => p.id === me.id) + 1) : order.filter((p) => p.id !== me.id);
  }

  function openPatches() {
    if (!isMyTurn()) return [];
    const taken = new Set([...cells(), ...state.pieces.flatMap((piece) => piece.cells)]);
    const options = state.path.length ? near[state.path.at(-1).at] : state.letters.map((_, at) => at);
    return options.filter((at) => !taken.has(at));
  }

  function act(what, change) {
    const timer = setTimeout(() => { sent = null; draw(); }, GIVE_UP_MS);
    sent = { moves: state.moves, view: { ...state, finishable: false, turn: coming(state)[1].id, ...change }, timer };
    send({ ...what, n: state.moves });
    draw();
  }

  function arm(on) {
    isArmed = on;
    draw();
  }

  function tapPatch(at) {
    if (openPatches().includes(at)) act({ do: 'add', at }, { path: [...state.path, { at, by: me.id }] });
    else if (isMyTurn()) ui.quilt.refuse(at);
    else replay(ui.heads[queueOf(shown())[0].seat].node, 'shake');
  }

  function tapCloth(i) {
    if (isMyTurn() && state.finishable && hasRoom(state.pieces, i)) act({ do: 'sew', cloth: i }, { phase: 'sewn', pieces: [...state.pieces, { cloth: i, cells: cells() }] });
  }

  function tapScissors() {
    if (!isMyTurn() || !state.path.length) return;
    if (isArmed) act({ do: 'cut' }, { phase: 'cut', needles: state.needles - 1 });
    else arm(true);
  }

  function buildSwatch(i) {
    const places = Array.from({ length: PLACES }, () => h('i'));
    const gain = h('b', { class: 'pw-plate' });
    const node = h('button', { class: 'pw-swatch', type: 'button', 'data-cloth': i, 'aria-label': clothName(i), onclick: () => tapCloth(i) },
      h('span', { class: 'pw-bolt', style: `background:${cloth(i)}` }), gain, h('b', { class: 'pw-twice' }, '×2'), h('span', { class: 'pw-pips' }, places));
    return { node, places, gain };
  }

  function buildHead({ id, seat }) {
    const face = h('span');
    return { face, node: h('div', { class: `pw-who seat${seat}` }, face, id === me.id && h('b', {}, 'You')), mood: '' };
  }

  function build() {
    const quilt = createQuilt(state, { players, onTap: tapPatch });
    const word = createWord(players);
    const gain = createGain();
    const banner = h('div', { class: 'pw-banner display' });
    const scissors = h('button', { class: 'pw-scissors', type: 'button', 'aria-label': 'Cut the thread', onclick: tapScissors },
      h('span', { html: ICONS.scissors }), h('b', {}, 'Cut, and break a needle'));
    const swatches = tally(state).cloths.map((_, i) => buildSwatch(i));
    const heads = players.map(buildHead);
    root.addEventListener('pointerdown', (e) => { if (isArmed && !scissors.contains(e.target)) arm(false); });
    root.addEventListener('touchstart', () => {}, { passive: true });
    const measure = hasTV ? null : createMeasure(state);
    const hint = h('p', { class: 'pw-first' });
    root.append(banner, ...(measure ? [measure.node] : []), h('div', { class: 'pw-line' }, hint, word.node, gain.node, scissors), h('div', { class: 'pw-frame' }, quilt.node),
      h('div', { class: 'pw-tray' }, h('div', { class: 'pw-swatches' }, swatches.map((s) => s.node)), h('div', { class: 'pw-queue' }, heads.map((one) => one.node))));
    return { quilt, word, gain, banner, measure, hint, scissors, swatches, heads };
  }

  // Without a TV the phone also says how to play. The way to finish a word is only of use to whoever can.
  const hint = (view) => (hasTV ? null : hintFor(view)?.join(' '));

  function bannerFor(view) {
    if (view.turn === me.id && view.finishable && hint(view)) return hint(view);
    if (view.phase === 'play') return view.turn === me.id ? 'Your letter' : `${nameOf(players.find((p) => p.id === view.turn).plushie)}’s letter`;
    return `${tally(view).total} of ${view.target}`;
  }

  function drawSwatches(view, isAwake) {
    const { cloths, total } = tally(view);
    ui.swatches.forEach(({ node, places, gain }, i) => {
      const { pieces, joined } = cloths[i];
      const isOpen = isAwake && pieces.length < PLACES;
      const after = isOpen ? tally({ ...view, pieces: [...view.pieces, { cloth: i, cells: cells() }] }).total : total;
      node.disabled = !isOpen;
      node.classList.toggle('full', pieces.length === PLACES);
      node.classList.toggle('joined', joined);
      node.classList.toggle('joining', isOpen && joins(view.size, view.pieces, i, cells()));
      gain.textContent = isOpen ? `+${after - total}` : '';
      places.forEach((place, k) => place.classList.toggle('used', k < pieces.length));
    });
  }

  function drawQueue(view) {
    const queue = queueOf(view);
    ui.heads.forEach((head, seat) => {
      const place = queue.indexOf(players[seat]);
      const mood = FACE[view.phase] ?? (place ? 'happy' : view.path.length ? 'shh' : 'think');
      head.node.hidden = place < 0;
      head.node.style.order = place;
      head.node.classList.toggle('now', !place);
      if (mood !== head.mood) head.face.innerHTML = plushieHead(players[seat].plushie, mood);
      head.mood = mood;
    });
  }

  function draw() {
    const view = shown();
    const { phase, path, finishable } = view;
    const going = isMyTurn();
    root.classList.toggle('pw-mine', going);
    root.dataset.phase = phase;
    ui.quilt.update(view, openPatches());
    ui.word.update(view);
    ui.gain.update(view);
    ui.banner.textContent = bannerFor(view);
    ui.banner.style.setProperty('--long', ui.banner.textContent.length);
    drawSwatches(view, going && finishable);
    ui.scissors.disabled = !going || !path.length;
    ui.scissors.classList.toggle('armed', isArmed && going);
    drawQueue(view);
    ui.measure?.update(view);
    ui.hint.textContent = path.length ? '' : hint(view) ?? '';
    if (going && !wasMyTurn) buzz(40);
    wasMyTurn = going;
  }

  return {
    update(next) {
      if (state?.moves !== next.moves) isArmed = false;
      state = next;
      if (sent && sent.moves !== state.moves) {
        clearTimeout(sent.timer);
        sent = null;
      }
      near ??= neighbours(state.size);
      ui ??= build();
      draw();
    },
    event(e) {
      const { type, joined } = e;
      for (const [ms, ...sound] of soundsOf(e)) timers.after(ms, () => play(...sound));
      if (type === 'snapped' || type === 'cut') buzz([60, 50, 60]);
      if (type === 'sewn') buzz(joined ? [20, 60, 20, 60, 20, 60, 80] : [20, 60, 20]);
    },
    // The finished quilt, in a frame.
    sheet() {
      const quilt = createQuilt(state, { players });
      quilt.update(state);
      return h('div', { class: 'pw-hung' }, h('div', { class: 'pw-frame' }, quilt.node));
    },
    close() {
      clearTimeout(sent?.timer);
      timers.clear();
    },
  };
}
