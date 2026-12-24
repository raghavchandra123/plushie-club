import { plushieHead } from '../../art/plushies.js';
import { ICONS } from '../../shared/icons.js';
import { h, replay } from '../../shared/ui.js';
import { neighbours } from './board.js';
import { createQuilt, createWord } from './quilt.js';

const GIVE_UP_MS = 5000;
const FACE = { sewn: 'joy', tangled: 'oops', cut: 'oops', done: 'joy' };

export function mount(root, { me, partner, send, buzz }) {
  const seatOf = (id) => (id === me.id ? me.seat : partner.seat);
  let ui = null;
  let near = null;
  let state = null;
  let mine = null;
  // What this phone has just done and the TV has not confirmed yet, so that a tap shows at once.
  let sent = null;
  let wasMyTurn = false;

  const shown = () => (sent ? { ...state, path: sent.path, turn: partner.id, finishable: false } : state);
  const myTurn = () => { const { phase, turn } = shown(); return phase === 'play' && turn === me.id; };
  const canTap = () => {
    if (!myTurn()) return [];
    const path = state.path.map((p) => p.at);
    return path.length ? near[path.at(-1)].filter((at) => !path.includes(at)) : state.letters.map((_, at) => at);
  };

  function act(what, path = state.path) {
    if (!myTurn()) return;
    const timer = setTimeout(() => { sent = null; draw(); }, GIVE_UP_MS);
    sent = { moves: state.moves, path, timer };
    send({ ...what, n: state.moves });
    draw();
  }

  function tapPatch(at) {
    if (canTap().includes(at)) act({ do: 'add', at }, [...state.path, { at, by: me.id }]);
    else if (myTurn()) ui.quilt.refuse(at);
    else replay(ui.head, 'shake');
  }

  function build() {
    const button = (name, label, icon, onclick) => h('button', { class: `sew-button pw-${name}`, type: 'button', 'aria-label': label, html: icon, onclick });
    const quilt = createQuilt(state, { seatOf, onTap: tapPatch });
    const word = createWord(seatOf);
    const cut = button('cut-button quiet', 'Cut the thread', ICONS.scissors, () => act({ do: 'cut' }));
    const finish = button('finish-button', 'Finish the word', ICONS.tick, () => act({ do: 'finish' }));
    const lamp = button('lamp-button quiet', 'Show me a patch', ICONS.lamp, () => { if (myTurn()) send({ do: 'hint', n: state.moves }); });
    const head = h('div', { class: `pw-head seat${partner.seat}` });
    const tray = h('div', { class: 'pw-tray' }, h('div', { class: 'pw-tools' }, cut, finish, lamp), h('div', { class: 'pw-partner' }, head));
    root.addEventListener('touchstart', () => {}, { passive: true });
    root.append(word.node, quilt.node, tray);
    return { quilt, word, cut, finish, lamp, head, tray, face: '' };
  }

  function draw() {
    const view = shown();
    const { phase, path, finishable } = view;
    const going = myTurn();
    const hint = going ? mine.hint : null;
    root.classList.toggle('pw-mine', going);
    ui.quilt.update(view, { open: canTap(), lit: hint });
    ui.word.update(view, view.turn);
    ui.cut.classList.toggle('away', !path.length);
    ui.finish.classList.toggle('away', !path.length);
    ui.finish.disabled = !finishable;
    ui.finish.classList.toggle('lit', hint === 'finish');
    ui.lamp.classList.toggle('lit', hint !== null);
    const face = FACE[phase] ?? (path.length ? 'shh' : 'think');
    if (face !== ui.face) ui.head.innerHTML = plushieHead(partner.plushie, face);
    ui.face = face;
    if (going && !wasMyTurn) buzz(40);
    wasMyTurn = going;
  }

  return {
    update(next, own) {
      state = next;
      mine = own;
      if (sent && sent.moves !== state.moves) {
        clearTimeout(sent.timer);
        sent = null;
      }
      near ??= neighbours(state.size);
      ui ??= build();
      draw();
    },
    event({ type }) {
      if (type === 'tangled') buzz([60, 50, 60]);
      if (type === 'sewn') buzz([20, 60, 20, 60, 20]);
    },
    close() { clearTimeout(sent?.timer); },
  };
}
