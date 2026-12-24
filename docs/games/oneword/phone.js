import { plushieHead } from '../../art/plushies.js';
import { ICONS } from '../../shared/icons.js';
import { h, replay } from '../../shared/ui.js';
import { createBoard, number, sayOneWord, voice } from './parts.js';

const ACROSS = { 9: 3, 12: 3, 16: 4, 20: 4 };
const TRUST_MS = 1500;

export function mount(root, { me, partner, send, buzz }) {
  const panel = h('div', { class: 'ow-panel' });
  const phone = h('div', { class: 'ow-phone' }, panel);
  let state = null;
  let mine = [];
  let board = null;
  let ui = {};
  let shown = '';
  // The picture just tapped, lifted at once without waiting for the TV to answer.
  let tapped = null;
  root.append(phone);

  const held = () => (tapped ? tapped.i : state.held);
  const role = () => ({ clue: state.giver === me.id ? 'talk' : 'listen', guess: state.giver === me.id ? 'hush' : 'guess', rest: 'rest', over: 'over' }[state.phase]);
  const canPick = (i) => role() === 'guess' && !state.found[i] && !state.misses[state.giver].includes(i);

  function tapPicture(i) {
    if (!canPick(i)) {
      replay(board.patches[i], 'ow-nudge');
      replay(panel, 'ow-nudge');
      return;
    }
    if (i === held()) return replay(ui.tick, 'ow-nudge');
    tapped = { i, at: Date.now() };
    send({ do: 'pick', i });
    draw();
  }

  function giveClue(n, button) {
    if (panel.classList.contains('sent')) return;
    panel.classList.add('sent');
    button.classList.add('chosen');
    send({ do: 'clue', n });
    setTimeout(() => panel.classList.remove('sent'), TRUST_MS);
  }

  const head = (player, mood) => h('div', { class: `ow-head seat${player.seat}`, html: plushieHead(player.plushie, mood) });
  const bubble = (...inside) => h('div', { class: `ow-bubble seat${state.giver === me.id ? me.seat : partner.seat}` }, inside);

  const PANELS = {
    talk: () => [
      head(me, 'happy'),
      h('div', { class: 'ow-turn' },
        bubble(sayOneWord()),
        h('div', { class: 'ow-numbers', style: `--each:${state.hidden[me.id]}` }, Array.from({ length: state.hidden[me.id] }, (_, i) => (
          h('button', { class: 'ow-pick-number', type: 'button', style: `--i:${i}`, onclick: (e) => giveClue(i + 1, e.currentTarget) }, number(i + 1, i + 1)))))),
    ],
    listen: () => [head(partner, 'happy'), bubble(voice()), head(me, 'think')],
    hush: () => [head(me, 'shh'), ui.number = bubble(), h('b', { class: 'ow-shh' }, 'Shh!')],
    guess() {
      ui.stop = h('button', { class: 'sew-button quiet ow-stop', type: 'button', 'aria-label': 'Stop here', html: ICONS.stop, onclick: () => send({ do: 'stop' }) });
      ui.tick = h('button', { class: 'sew-button ow-tick', type: 'button', 'aria-label': 'This one', html: ICONS.tick, onclick: () => send({ do: 'sew', i: held() }) });
      return [head(partner, 'shh'), ui.number = bubble(), ui.stop, ui.tick];
    },
    rest: () => (state.wrong === null ? [head(me, 'joy'), head(partner, 'joy')] : [head(me, 'oops'), head(partner, 'oops')]),
    over: () => [head(me, 'joy'), head(partner, 'joy')],
  };

  function drawPanel() {
    const now = role();
    const key = `${now} ${state.clues.length}`;
    if (shown !== key) {
      shown = key;
      ui = {};
      panel.className = `ow-panel ow-${now}`;
      panel.replaceChildren(...PANELS[now]());
    }
    if (ui.number && ui.got !== state.got) {
      ui.got = state.got;
      ui.number.replaceChildren(number(state.count, state.got));
    }
    if (now !== 'guess') return;
    ui.stop.hidden = state.got === 0;
    ui.tick.disabled = held() === null;
  }

  function draw() {
    const secret = state.giver === me.id && state.phase !== 'over';
    phone.dataset.view = secret ? 'secret' : role();
    board.draw(state, { held: held(), marksOf: [state.giver] });
    board.patches.forEach((patch, i) => {
      patch.classList.toggle('mine', secret && mine.includes(i) && !state.found[i]);
      patch.classList.toggle('missed', state.phase !== 'over' && !state.found[i] && state.misses[state.giver].includes(i));
    });
    drawPanel();
  }

  const EVENTS = {
    clue() { if (state.guesser === me.id) buzz(60); },
    right({ i }) {
      replay(board.patches[i], 'ow-sewing');
      buzz([30, 40, 30]);
    },
    wrong({ i }) {
      replay(board.patches[i], 'ow-wobble');
      buzz(200);
    },
    turn({ giver }) { if (giver === me.id) buzz(60); },
  };

  return {
    update(next, secret) {
      state = next;
      mine = secret.mine;
      if (!board) {
        board = createBoard(state, { across: ACROSS[state.pictures.length], players: [me, partner], tag: 'button' });
        board.patches.forEach((patch, i) => patch.addEventListener('click', () => tapPicture(i)));
        phone.prepend(board.node);
      }
      if (tapped && (tapped.i === state.held || !canPick(tapped.i) || Date.now() - tapped.at > TRUST_MS)) tapped = null;
      draw();
    },
    event(e) {
      EVENTS[e.type]?.(e);
    },
    close() {},
  };
}
