import { nameOf } from '../../art/plushies.js';
import { ICONS } from '../../shared/icons.js';
import { h, replay } from '../../shared/ui.js';
import { TO_WIN } from './cues.js';
import { MAX_TILT, tiltFor } from './physics.js';
import { iron, weightOf } from './tag.js';

const GIVE_UP_MS = 5000;
const ONE_ROW = 3;
const ROOMY = 6;
const clamp = (angle) => Math.max(-MAX_TILT, Math.min(MAX_TILT, angle));

export function mount(root, { me, partner, send, buzz, picture }) {
  const them = nameOf(partner.plushie);
  let state = null;
  let hand = null;
  let picked = null;
  // What this phone has just done and the TV has not confirmed yet, so that a tap shows at once.
  let sent = null;
  let wasMyTurn = false;

  const cue = h('p', { class: 'ss-say' });
  const chips = [0, 1].map((seat) => h('span', { class: `ss-chips seat${seat}` }, Array.from({ length: TO_WIN }, () => h('i'))));
  const limit = h('b');
  const beam = h('div', { class: 'ss-mini-beam' }, h('i'), h('i'));
  const ledgers = [0, 1].map(() => h('div', { class: 'ss-ledger' }));
  const sides = ['Left', 'Right'].map((word, side) => h('button', { class: 'plate ss-side', type: 'button', onclick: () => put(side) },
    h('span', { html: side ? ICONS.right : ICONS.left }), word));
  const cards = h('div', { class: 'ss-hand' });
  const after = h('div', { class: 'ss-after' });
  root.append(h('div', { class: 'ss-phone' },
    cue,
    h('div', { class: 'ss-panel' },
      h('div', { class: 'ss-head' }, chips[0], h('p', { class: 'ss-limit' }, h('small', {}, 'Tips at'), limit), chips[1]),
      h('div', { class: 'ss-mini' }, h('i', { class: 'ss-mini-post' }), beam),
      h('div', { class: 'ss-ledgers' }, ledgers)),
    h('div', { class: 'ss-sides' }, sides),
    cards,
    after));
  root.addEventListener('touchstart', () => {}, { passive: true });

  const isMyTurn = () => !sent && state.phase === 'move' && state.turn === me.seat;
  const held = () => hand.filter((t) => t.id !== sent?.card?.id);

  function act(msg, what) {
    const timer = setTimeout(() => { sent = null; draw(); }, GIVE_UP_MS);
    sent = { at: state.at, timer, ...what };
    send({ ...msg, at: state.at });
    draw();
  }

  function pick(card) {
    picked = picked === card.id ? null : card.id;
    buzz(10);
    draw();
  }

  function put(side) {
    const card = hand.find((t) => t.id === picked);
    if (!card || !isMyTurn()) return;
    picked = null;
    buzz(25);
    act({ do: 'place', card: card.id, side }, { card, side });
  }

  function cueFor({ phase, turn }) {
    if (sent?.card || phase === 'fall') return 'Will it hold?';
    if (phase === 'move') return turn === me.seat ? 'Your move' : `${them} is thinking`;
    if (phase === 'draw') return 'All on. Nobody scores.';
    return turn === me.seat ? `${them} takes the round` : 'You take the round';
  }

  // Until a thing has settled, the beam stays as it was before: the TV tells first.
  function leanNow() {
    if (state.phase !== 'fall') return state.lean;
    return state.sides.flatMap((side, s) => side.map((t) => (t.isLast ? 0 : (s ? 1 : -1) * t.share))).reduce((a, b) => a + b, 0);
  }

  function drawSides() {
    ledgers.forEach((ledger, s) => {
      const things = [...state.sides[s], ...(sent?.card && sent.side === s ? [{ ...sent.card, weight: null, isLast: true }] : [])];
      const print = things.map((t) => `${t.name} ${t.weight} ${t.isLast}`).join();
      if (ledger.dataset.print === print) return;
      ledger.dataset.print = print;
      ledger.classList.toggle('many', things.length > ROOMY);
      ledger.replaceChildren(...things.map((t) => h('span', { class: `ss-entry${t.isLast ? ' last' : ''}`, 'aria-label': t.name }, picture(t.picture), t.weight ? weightOf(t.weight) : h('b', {}, '?'))));
    });
  }

  function drawHand() {
    const things = held();
    const print = [state.limit, ...things.map((t) => t.id)].join();
    if (cards.dataset.print !== print) {
      cards.dataset.print = print;
      cards.classList.toggle('one-row', things.length <= ONE_ROW);
      cards.replaceChildren(...things.map((t) => h('button', { class: `card ss-card${t.heavy ? ' heavy' : ''}`, type: 'button', 'data-id': t.id, onclick: () => pick(t) },
        h('em', {}, t.heavy && [iron(), `Over ${state.limit}`]), picture(t.picture), h('span', {}, t.name))));
    }
    for (const card of cards.children) card.classList.toggle('picked', card.dataset.id === picked);
  }

  function drawAfter({ phase, crash, wins, at }) {
    const isDone = ['draw', 'crash', 'over'].includes(phase);
    after.hidden = !isDone;
    cards.hidden = isDone;
    sides.forEach((button) => { button.parentNode.hidden = isDone; });
    if (!isDone) after.replaceChildren();
    else if (!after.firstChild || after.dataset.at !== String(at)) {
      after.dataset.at = at;
      after.replaceChildren(crash
        ? h('div', { class: 'card ss-told' }, picture(crash.picture), h('span', {}, crash.name), h('b', {}, weightOf(crash.weight)), h('em', {}, `${crash.over} over`))
        : h('div', { class: 'card ss-told' }, picture('balance-scale'), h('b', {}, 'A draw')));
      if (!wins.includes(TO_WIN)) after.append(h('button', { class: 'plate ss-next', type: 'button', onclick: () => act({ do: 'next' }, {}) }, 'Next round'));
    }
    const next = after.querySelector('.ss-next');
    if (next) next.disabled = Boolean(sent);
  }

  function draw() {
    const going = isMyTurn();
    if (!held().some((t) => t.id === picked)) picked = null;
    root.classList.toggle('ss-mine', going);
    root.dataset.phase = state.phase;
    cue.textContent = cueFor(state);
    limit.replaceChildren(...weightOf(state.limit));
    chips.forEach((row, seat) => [...row.children].forEach((chip, i) => chip.classList.toggle('in', i < state.wins[seat])));
    beam.style.transform = `rotate(${clamp(tiltFor(leanNow()))}rad)`;
    drawSides();
    drawHand();
    sides.forEach((button) => { button.disabled = !going || !picked; });
    drawAfter(state);
    if (going && !wasMyTurn) {
      buzz(40);
      replay(cue, 'ss-nudge');
    }
    wasMyTurn = going;
  }

  return {
    update(next, mine) {
      // The hand arrives a moment after the rest. Until then, what was just put down stays down.
      hand = hand && mine.at < next.at ? held() : mine.hand;
      state = next;
      if (sent && sent.at !== state.at) {
        clearTimeout(sent.timer);
        sent = null;
      }
      draw();
    },
    event(e) {
      if (e.type === 'crash') buzz([80, 60, 160]);
      else if (e.type === 'safe') buzz(20);
    },
    close() { clearTimeout(sent?.timer); },
  };
}
