import { h, picture, replay } from '../../shared/ui.js';
import { createBoard, number, sayOneWord } from './parts.js';

const ACROSS = { 9: 3, 12: 4, 16: 4, 20: 5 };
const CHEER_MS = 900;

export function mount(root, { players, cast, play }) {
  const seatOf = (id) => players.find((p) => p.id === id).seat;
  let state = null;
  let board = null;
  let shelves = null;
  let tally = null;
  let cheering = 0;
  const said = {};

  function build() {
    board = createBoard(state, { across: ACROSS[state.pictures.length], players, tag: 'div' });
    shelves = Object.fromEntries(players.map((p) => [p.id, h('div', { class: `ow-shelf ow-shelf${p.seat}` }, Array.from({ length: state.each }, () => h('i')))]));
    tally = h('div', { class: 'ow-tally' });
    root.append(board.node, tally, ...Object.values(shelves));
  }

  function say(id, what, build) {
    if (said[id] === what) return;
    said[id] = what;
    cast.say(id, build ? build() : null);
  }

  function drawCast() {
    const { phase, giver, guesser, count, got, held, wrong } = state;
    const moods = (a, b) => { cast.mood(giver, a); cast.mood(guesser, b); };
    cast.turn({ clue: giver, guess: guesser, rest: guesser, over: null }[phase]);
    if (phase === 'clue') {
      moods('happy', 'think');
      say(giver, 'word', sayOneWord);
      say(guesser, '');
      return;
    }
    if (phase === 'guess') moods('shh', held === null ? 'happy' : 'think');
    else if (wrong === null) moods('joy', 'joy');
    else moods('oops', 'oops');
    if (phase === 'over') say(giver, '');
    else say(giver, `${count} ${got}`, () => number(count, got));
    if (phase === 'guess') say(guesser, `held ${held}`, () => h('span', { class: 'ow-asking' }, held === null ? null : picture(state.pictures[held]), h('b', {}, '?')));
    else say(guesser, '');
  }

  // Each row is one more star lost: when its places are full, the next clue goes on the row below.
  function drawTally() {
    const { clues, goals: [three, two] } = state;
    const rows = [[3, 0, three], [2, three, two], [1, two, Math.max(two, clues.length)]];
    tally.replaceChildren(...rows.filter(([, from, to]) => to > from).map(([stars, from, to]) => h('div', { class: clues.length > to ? 'spent' : '' },
      h('span', { class: 'ow-stars' }, Array.from({ length: stars }, () => h('i'))),
      h('span', { class: 'ow-clues' }, Array.from({ length: to - from }, (_, i) => h('i', { class: clues[from + i] ? `used seat${seatOf(clues[from + i])}` : '' }))))));
  }

  function draw() {
    root.classList.toggle('ow-over', state.phase === 'over');
    board.node.className = `ow-board seat${seatOf(state.guesser)}`;
    board.draw(state, { held: state.held, marksOf: players.map((p) => p.id) });
    for (const [id, shelf] of Object.entries(shelves)) [...shelf.children].forEach((button, i) => button.classList.toggle('gone', i >= state.hidden[id]));
    drawTally();
    drawCast();
  }

  // A button leaves the cushion and sews the picture down.
  function fly(from, to) {
    const [a, b] = [from, to].map((n) => n.getBoundingClientRect());
    const button = h('i', { class: 'ow-flying' });
    root.append(button);
    const size = button.offsetWidth / 2;
    const at = (x, y) => `translate(${x - size}px, ${y - size}px)`;
    const [start, end] = [at(a.left + size, a.top + size), at(b.right - size * 0.7, b.bottom - size * 0.7)];
    button.animate([
      { transform: start, easing: 'cubic-bezier(.3, 0, .4, 1)' },
      { transform: `${end} scale(1.9) rotate(300deg)`, offset: 0.8, easing: 'ease-in' },
      { transform: `${end} scale(1) rotate(360deg)` },
    ], { duration: 560 }).finished.then(() => button.remove());
  }

  const EVENTS = {
    clue({ giver }) {
      play('pop');
      cast.hop(giver);
      replay([...tally.querySelectorAll('.ow-clues .used')].at(-1), 'ow-pop');
    },
    pick({ i }) {
      play('pluck', 3 + (i % 8));
    },
    right({ giver, i }) {
      play('stitch', 4 + state.got * 2);
      fly(shelves[giver].children[state.hidden[giver]], board.patches[i]);
      replay(board.patches[i], 'ow-sewing');
      players.forEach((p) => { cast.mood(p.id, 'joy'); cast.hop(p.id); });
      clearTimeout(cheering);
      cheering = setTimeout(drawCast, CHEER_MS);
    },
    wrong({ i }) {
      play('no');
      replay(board.patches[i], 'ow-wobble');
      cast.shake(state.guesser);
    },
    stop() {
      play('whoosh');
    },
    turn({ giver }) {
      play('pop');
      cast.hop(giver);
    },
  };

  return {
    update(next) {
      state = next;
      if (!board) build();
      draw();
    },
    event(e) {
      EVENTS[e.type](e);
    },
    close() {
      clearTimeout(cheering);
    },
  };
}
