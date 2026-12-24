import { nameOf, plushieHead } from '../../art/plushies.js';
import { cloth, clothName } from '../../shared/fabric.js';
import { ICONS } from '../../shared/icons.js';
import { h, replay } from '../../shared/ui.js';
import { neighbours } from './board.js';
import { createGain, createQuilt, createWord } from './quilt.js';
import { hasRoom, joins, PLACES, tally } from './score.js';

const GIVE_UP_MS = 5000;
const FACE = { sewn: 'joy', snapped: 'oops', cut: 'oops', done: 'happy' };

export function mount(root, { me, partner, send, buzz }) {
  const seatOf = (id) => (id === me.id ? me.seat : partner.seat);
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

  function openPatches() {
    if (!isMyTurn()) return [];
    const taken = new Set([...cells(), ...state.pieces.flatMap((piece) => piece.cells)]);
    const options = state.path.length ? near[state.path.at(-1).at] : state.letters.map((_, at) => at);
    return options.filter((at) => !taken.has(at));
  }

  function act(what, change) {
    const timer = setTimeout(() => { sent = null; draw(); }, GIVE_UP_MS);
    sent = { moves: state.moves, view: { ...state, finishable: false, turn: partner.id, ...change }, timer };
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
    else replay(ui.head, 'shake');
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

  function build() {
    const quilt = createQuilt(state, { seatOf, onTap: tapPatch });
    const word = createWord(seatOf);
    const gain = createGain();
    const banner = h('div', { class: 'pw-banner display' });
    const scissors = h('button', { class: 'pw-scissors', type: 'button', 'aria-label': 'Cut the thread', onclick: tapScissors },
      h('span', { html: ICONS.scissors }), h('b', {}, 'Cut, and break a needle'));
    const swatches = tally(state).cloths.map((_, i) => buildSwatch(i));
    const head = h('div', { class: `pw-partner seat${partner.seat}` });
    root.addEventListener('pointerdown', (e) => { if (isArmed && !scissors.contains(e.target)) arm(false); });
    root.addEventListener('touchstart', () => {}, { passive: true });
    root.append(banner, h('div', { class: 'pw-line' }, word.node, gain.node, scissors), h('div', { class: 'pw-frame' }, quilt.node),
      h('div', { class: 'pw-tray' }, h('div', { class: 'pw-swatches' }, swatches.map((s) => s.node)), head));
    return { quilt, word, gain, banner, scissors, swatches, head, face: '' };
  }

  function bannerFor(view) {
    if (view.phase === 'play') return view.turn === me.id ? 'Your letter' : `${nameOf(partner.plushie)}’s letter`;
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
    drawSwatches(view, going && finishable);
    ui.scissors.disabled = !going || !path.length;
    ui.scissors.classList.toggle('armed', isArmed && going);
    const face = FACE[phase] ?? (path.length ? 'shh' : 'think');
    if (face !== ui.face) ui.head.innerHTML = plushieHead(partner.plushie, face);
    ui.face = face;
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
    event({ type, joined }) {
      if (type === 'snapped' || type === 'cut') buzz([60, 50, 60]);
      if (type === 'sewn') buzz(joined ? [20, 60, 20, 60, 20, 60, 80] : [20, 60, 20]);
    },
    close() { clearTimeout(sent?.timer); },
  };
}
