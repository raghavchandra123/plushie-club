import { nameOf, plushieHead } from '../../art/plushies.js';
import { h, replay } from '../../shared/ui.js';
import { capital, clueNumber, createBoard, drawStakes, pips } from './parts.js';

const DARK_MS = 2500;

export function mount(root, { players, cast, play }) {
  const top = h('div', { class: 'ow-top' });
  const stakes = h('div', { class: 'ow-stakes' });
  const lists = players.map((p) => h('div', { class: `card ow-list seat${p.seat}` }));
  let state = null;
  let board = null;
  let shown = '';
  let lights = 0;
  root.append(h('div', { class: 'ow-table baize' }), top, stakes, ...lists);

  const on = (id) => players.find((p) => p.id === id);

  function look(i) {
    const { found, misses, held, miss, trap, maps } = state;
    if (maps) {
      const kinds = players.map((p) => [maps[p.id][i] === 'blank' && i === miss && misses[p.id].includes(i) ? 'missed' : maps[p.id][i], p]).filter(([kind]) => kind !== 'blank');
      return {
        classes: [i === trap && 'sprung', i === miss && 'missed', found[i] ? 'found' : !kinds.length && 'dead'].filter(Boolean),
        signs: i === trap ? [['sprung', players[0]], ...kinds] : kinds,
      };
    }
    if (found[i]) return { classes: ['found'], signs: [['found', on(found[i])]] };
    const not = players.filter((p) => misses[p.id].includes(i));
    const hands = players.filter((p) => held[p.id] === i);
    return {
      classes: [i === miss && 'missed', hands.length && `held seat${hands[0].seat}`, not.length === 2 && 'dead'].filter(Boolean),
      signs: [...not.map((p) => ['missed', p]), ...hands.map((p) => ['held', p])],
    };
  }

  // The clue everyone is working on, or whose turn it is to give one.
  function drawTop() {
    const { phase, giver, clues } = state;
    const key = `${giver} ${phase === 'clue'} ${clues.length}`;
    if (shown === key) return;
    shown = key;
    if (!giver) return top.replaceChildren(h('b', { class: 'display brass-text' }, 'Last chance'));
    const { seat, plushie } = on(giver);
    const head = h('span', { class: `ow-head seat${seat}`, html: plushieHead(plushie, phase === 'clue' ? 'think' : 'shh') });
    if (phase === 'clue') return top.replaceChildren(head, h('span', { class: 'display ow-whose' }, `${nameOf(plushie)}’s clue`));
    const { word, n } = clues.at(-1);
    top.replaceChildren(head, h('b', { class: `display brass-text ow-word${word.length > 10 ? ' long' : ''}` }, capital(word)), clueNumber(n));
  }

  function drawList(list, player) {
    const { clues, phase } = state;
    const theirs = clues.filter((c) => c.by === player.id);
    const now = ['guess', 'rest'].includes(phase) ? clues.at(-1) : null;
    const key = JSON.stringify([theirs, now?.by]);
    if (list.dataset.key === key) return;
    list.dataset.key = key;
    list.hidden = !theirs.length;
    list.replaceChildren(...theirs.map((c) => h('div', { class: c === now ? 'now' : '' }, h('b', { class: c.word.length > 9 ? 'long' : '' }, c.word), pips(c.n, c.got))));
  }

  function drawCast() {
    const { phase, giver, guesser, held, miss, trap } = state;
    const lost = miss !== null || trap !== null;
    const mood = {
      clue: (id) => (id === giver ? 'think' : 'happy'),
      guess: (id) => (id === giver ? 'shh' : held[id] === null ? 'happy' : 'think'),
      last: () => 'think',
      rest: () => (lost ? 'oops' : 'joy'),
      over: () => (lost ? 'oops' : 'joy'),
    }[phase];
    for (const { id } of players) cast.mood(id, mood(id));
    cast.turn({ clue: giver, guess: guesser }[phase] ?? null);
  }

  function deal() {
    board.cards.forEach((card, i) => card.animate([{ transform: 'translateY(-3rem) rotate(-6deg)', opacity: 0 }, {}], { duration: 380, delay: 200 + i * 28, easing: 'cubic-bezier(.2, .9, .3, 1)', fill: 'backwards' }));
  }

  // The lights go down on the trap, and come up again on both maps.
  function lightsOut(i) {
    const { x, y, width, height } = board.cards[i].getBoundingClientRect();
    root.style.cssText = `--x:${x + width / 2}px;--y:${y + height / 2}px`;
    root.classList.add('ow-dark');
    lights = setTimeout(() => root.classList.remove('ow-dark'), DARK_MS);
  }

  const EVENTS = {
    clue({ by }) {
      play('chip');
      cast.hop(by);
      replay(top, 'ow-said');
      replay(stakes.querySelector('.spent'), 'ow-paid');
    },
    lift({ i }) { play('pluck', 4 + (i % 5)); },
    right({ by, i }) {
      play('yes');
      cast.hop(by);
      replay(board.cards[i], 'ow-turned');
    },
    miss({ by, i }) {
      play('no');
      cast.shake(by);
      replay(board.cards[i], 'ow-shaken');
    },
    trap({ i }) {
      play('trap');
      lightsOut(i);
    },
    stop() { play('card'); },
    turn({ giver }) {
      play('card');
      cast.hop(giver);
    },
    last() { play('thump'); },
  };

  return {
    update(next) {
      state = next;
      if (!board) {
        board = createBoard(state.words, 'div');
        root.append(board.node);
        if (!state.clues.length) deal();
      }
      root.classList.toggle('ow-last', !state.giver);
      root.classList.toggle('ow-over', state.phase === 'over');
      root.classList.toggle('ow-won', state.left === 0);
      board.draw(look);
      drawTop();
      drawStakes(stakes, state);
      players.forEach((p, k) => drawList(lists[k], p));
      drawCast();
    },
    event(e) { EVENTS[e.type](e); },
    close() { clearTimeout(lights); },
  };
}
