import { plushie, plushieHead } from '../../art/plushies.js';
import { ICONS } from '../../shared/icons.js';
import { h, replay } from '../../shared/ui.js';
import { SIGNS } from './signs.js';
import { MARKS, createTape } from './tape.js';

const START = 10;
const MOST = MARKS.at(-1);
const AGAIN_MS = 2500;

export function mount(root, { me, partner, send, buzz, picture }) {
  let state = null;
  let answer = null;
  let sentAt = 0;
  let shown = '';
  let view = null;

  function say(msg) {
    sentAt = Date.now();
    send({ ...msg, at: state.at });
  }
  function choose(value) {
    answer = value;
    say({ do: 'answer', value });
    view.draw();
  }

  const thing = ({ name, picture: art }, weight) => [h('span', { class: 'ss-art' }, picture(art, name)), h('b', {}, name), weight && h('em', {}, weight)];
  const head = (who, mood) => h('span', { class: `ss-head seat${who.seat}`, html: plushieHead(who.plushie, mood) });

  // The other player, once there is something to say: still thinking, or in.
  function createFriend() {
    const node = h('div', { class: `ss-friend seat${partner.seat}` });
    let is = '';
    return {
      node,
      draw() {
        const now = state.phase !== 'ask' ? '' : state.locked[partner.seat] ? 'in' : answer === null ? '' : 'thinking';
        if (is === now) return;
        is = now;
        node.classList.toggle('on', now !== '');
        if (!now) return;
        node.replaceChildren(head(partner, now === 'in' ? 'happy' : 'think'), now === 'in' ? h('i', { class: 'ss-in', html: ICONS.tick }) : h('i', { class: 'ss-dots' }, h('u'), h('u'), h('u')));
      },
    };
  }

  function askWhich() {
    const friend = createFriend();
    const cards = state.things.map((t, side) => h('button', { class: 'felt ss-card', type: 'button', onclick: () => {
      if (state.phase !== 'ask' || answer === side) return;
      choose(side);
      replay(cards[side], 'ss-press');
      buzz(15);
    } }, thing(t), h('i', { class: 'ss-badge', html: ICONS.tick })));
    root.append(h('div', { class: 'ss-page ss-which' }, h('p', { class: 'ss-title' }, 'Which is heavier?'), friend.node, h('div', { class: 'ss-cards' }, cards)));
    return {
      draw() {
        cards.forEach((card, side) => {
          card.classList.toggle('up', answer === side);
          card.classList.toggle('down', answer === 1 - side);
        });
        friend.draw();
      },
    };
  }

  function askMany() {
    const friend = createFriend();
    const number = bigNumber(answer ?? START);
    const change = (n) => {
      number.write(n);
      if (answer !== null) choose(null);
      buzz(4);
    };
    const tape = createTape({ start: answer ?? START, onTurn: change });
    const step = (by) => {
      const n = Math.max(1, Math.min(MOST, tape.value + by));
      if (n === tape.value) return;
      tape.set(n);
      change(n);
    };
    const lock = h('button', { class: 'sew-button ss-lock', type: 'button', 'aria-label': 'Lock in', html: ICONS.tick, onclick: () => {
      if (state.phase !== 'ask') return;
      tape.hold();
      choose(answer === null ? tape.value : null);
      buzz(20);
    } });
    const page = h('div', { class: 'ss-page ss-many' }, friend.node, equation(state, number), tape.node,
      h('div', { class: 'ss-keys' }, stepper(SIGNS.minus, 'One fewer', () => step(-1)), lock, stepper(SIGNS.plus, 'One more', () => step(1))));
    root.append(page);
    return {
      draw() {
        lock.classList.toggle('down', answer !== null);
        page.classList.toggle('locked', answer !== null);
        page.classList.toggle('done', state.phase !== 'ask');
        if (state.phase !== 'ask') {
          if (tape.value !== answer) tape.set(answer);
          number.write(answer);
        }
        friend.draw();
      },
      close: tape.close,
    };
  }

  // Steps once, then keeps going faster and faster while it is held.
  function stepper(sign, label, run) {
    let timer = 0;
    const stop = () => clearTimeout(timer);
    const button = h('button', { class: 'sew-button quiet ss-step', type: 'button', 'aria-label': label, html: sign, onpointerdown: (e) => {
      button.setPointerCapture(e.pointerId);
      stop();
      run();
      let pause = 420;
      const again = () => {
        run();
        pause = Math.max(40, Math.min(130, pause * 0.93));
        timer = setTimeout(again, pause);
      };
      timer = setTimeout(again, pause);
    }, onpointerup: stop, onpointercancel: stop, onlostpointercapture: stop, oncontextmenu: (e) => e.preventDefault() });
    return button;
  }

  function bigNumber(start) {
    const node = h('b', { class: 'ss-number' });
    const write = (n) => {
      node.textContent = n;
      node.dataset.digits = String(n).length;
    };
    write(start);
    return { node, write };
  }

  // The big one = this many × the small one.
  function equation({ things, pile, truth }, number) {
    return h('div', { class: 'ss-equation' },
      h('div', { class: 'felt ss-big' }, thing(things[1 - pile], truth?.weights[1 - pile])),
      h('div', { class: 'ss-row' }, h('span', { class: 'ss-sym', html: truth ? SIGNS.about : SIGNS.equals }), number.node, h('span', { class: 'ss-sym', html: SIGNS.times }), h('div', { class: 'felt ss-small' }, thing(things[pile], truth?.weights[pile]))));
  }

  function told() {
    const { truth, things, pile } = state;
    const people = [me, partner].map((who) => ({ who, face: head(who, truth.right[who.seat] ? 'joy' : 'oops'), said: truth.answers[who.seat] }));
    const next = h('button', { class: 'sew-button ss-next', type: 'button', 'aria-label': 'Go on', html: ICONS.tick, onclick: () => {
      next.disabled = true;
      say({ do: 'next' });
      buzz(20);
    } });
    const page = h('div', { class: 'ss-page ss-told' });
    if (pile === undefined) {
      page.append(h('div', { class: 'ss-cards' }, things.map((t, side) => h('div', { class: `felt ss-card ${side === truth.big ? 'heavy' : 'light'}` }, thing(t, truth.weights[side]),
        h('div', { class: 'ss-pickers' }, people.filter((p) => p.said === side).map((p) => p.face))))));
    } else {
      page.append(equation(state, bigNumber(truth.count)),
        h('div', { class: 'ss-guesses' }, people.map(({ who, face, said }) => h('div', { class: `ss-guess seat${who.seat}` }, face, h('b', {}, said)))));
    }
    page.append(next);
    root.append(page);
    return { draw() { if (Date.now() - sentAt > AGAIN_MS) next.disabled = false; } };
  }

  function over() {
    root.append(h('div', { class: 'ss-page ss-over', html: plushie(me.plushie, 'joy') }));
    return { draw() {} };
  }

  function build(name, make) {
    if (shown === name) return;
    shown = name;
    view?.close?.();
    root.replaceChildren();
    view = make();
  }

  return {
    update(next, mine) {
      if (mine.at !== next.at) return;
      state = next;
      const { at, phase, ask } = state;
      if (shown !== `ask ${at}` || phase !== 'ask') answer = mine.answer;
      if (phase === 'over') build('over', over);
      else if (phase === 'told') build(`told ${at}`, told);
      else build(`ask ${at}`, ask === 'which' ? askWhich : askMany);
      view.draw();
      if (phase === 'ask' && answer !== mine.answer && Date.now() - sentAt > AGAIN_MS) choose(answer);
    },
    event(e) {
      if (e.type === 'tip') buzz(30);
    },
    close() { view?.close?.(); },
  };
}
