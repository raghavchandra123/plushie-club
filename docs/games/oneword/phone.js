import { nameOf, plushieHead } from '../../art/plushies.js';
import { ICONS } from '../../shared/icons.js';
import { h, replay } from '../../shared/ui.js';
import { clash } from './logic.js';
import { soundOf } from './moments.js';
import { capital, clueNumber, createBoard, drawStakes, fitDisplay, lookBack, pips, sideOf } from './parts.js';

const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const LONGEST = 14;
const TRUST_MS = 1500;
const SEEN_MS = 1500;

export function mount(root, { me, players, send, buzz, hasTV, play }) {
  const on = (id) => players.find((p) => p.id === id);
  const mine = sideOf(me);
  const across = 1 - mine;
  const [others, mates] = [across, mine].map((side) => players.filter((p) => sideOf(p) === side && p.id !== me.id));
  const pair = players.length === 2;
  const top = h('div', { class: 'ow-top' });
  const foot = h('div', { class: 'ow-foot' });
  const past = h('div', { class: 'ow-past' });
  const stakes = h('div', { class: 'ow-stakes ow-above' });
  const phone = h('div', { class: 'ow-phone' }, !hasTV && stakes, top, !hasTV && past, foot);
  let state = null;
  let map = null;
  let board = null;
  let ui = {};
  let role = '';
  let peeking = false;
  // The clue being put together, which stays on this phone until it is sent.
  let word = '';
  let links = new Set();
  // What was just tapped, shown at once without waiting for the TV to answer.
  let lifted = null;
  let asked = null;
  let sentAt = 0;
  let pause = 0;
  root.append(phone);

  const trusted = (at) => Date.now() - at < TRUST_MS;
  const held = () => asked?.i ?? lifted?.i ?? state.held[me.id];
  const picking = () => role === 'guess' || role === 'last';
  const canPick = (i) => picking() && !state.found[i] && !state.misses[across][i];

  function roleNow() {
    const { phase, side, giver, done } = state;
    if (phase === 'clue') return giver === me.id ? 'give' : side === mine ? 'help' : 'wait';
    if (phase === 'guess') return side === mine ? 'watch' : 'guess';
    if (phase === 'last') return done[across] ? 'rely' : 'last';
    return phase;
  }

  // ---- giving a clue ----

  function type(letter) {
    if (word.length === LONGEST) return replay(ui.slate, 'ow-nudge');
    word += letter;
    draw();
  }

  function link(i) {
    if (map[i] !== 'own' || state.found[i]) return replay(board.cards[i], 'ow-nudge');
    if (!links.delete(i)) links.add(i);
    draw();
  }

  function sendClue() {
    if (trusted(sentAt)) return;
    if (!links.size) return board.cards.filter((card) => card.matches('.own')).forEach((card) => replay(card, 'ow-nudge'));
    if (word.length < 2) return replay(ui.slate, 'ow-nudge');
    const clashing = clash(word, state.words, state.found);
    if (clashing >= 0) {
      buzz(120);
      replay(ui.slate, 'ow-nudge');
      return replay(board.cards[clashing], 'ow-shaken');
    }
    sentAt = Date.now();
    send({ do: 'clue', word, n: links.size });
    draw();
  }

  // ---- picking ----

  function lift(i) {
    if (!canPick(i)) return replay(board.cards[i], 'ow-nudge');
    if (i === held()) return replay(ui.tick, 'ow-nudge');
    asked = null;
    lifted = { i, at: Date.now() };
    send({ do: 'lift', i });
    draw();
  }

  function commit() {
    asked = { i: held(), move: state.moves[mine], at: Date.now() };
    send({ do: 'pick', i: asked.i, move: asked.move });
    draw();
  }

  // The others on this side see a lifted word for a moment before it can be picked, so that they can speak up.
  function giveTime(i) {
    if (ui.shown === i) return;
    ui.shown = i;
    clearTimeout(pause);
    pause = mates.length && i !== null ? setTimeout(() => { pause = 0; draw(); }, SEEN_MS) : 0;
  }

  function peek(on) {
    if (peeking === on) return;
    peeking = on;
    draw();
  }

  const FEET = {
    give() {
      const key = (letter) => h('button', { type: 'button', 'data-key': letter, onpointerdown: () => type(letter) }, letter);
      ui.slate = h('div', { class: 'ow-slate' });
      ui.send = h('button', { class: 'chip', type: 'button', 'aria-label': 'Send the clue', html: ICONS.tick, onclick: sendClue });
      return [
        h('div', { class: 'ow-compose' }, ui.slate, ui.send),
        h('div', { class: 'ow-keys' },
          KEYS.map((row) => h('div', {}, [...row].map(key), row === KEYS.at(-1) && h('button', { type: 'button', class: 'wide', 'aria-label': 'Delete', html: ICONS.back, onpointerdown() { word = word.slice(0, -1); draw(); } })))),
      ];
    },
    guess() {
      ui.stop = h('button', { class: 'chip quiet', type: 'button', onclick: () => send({ do: 'stop', move: state.moves[mine] }) }, h('b', {}, 'Stop'));
      return [h('div', { class: 'ow-actions' }, ui.stop, ...looking())];
    },
    last: () => [h('div', { class: 'ow-actions' }, h('span'), ...looking())],
  };

  // The eye shows this player's own map while it is held. The tick commits to the lifted word.
  function looking() {
    ui.eye = h('button', { class: 'ow-eye', type: 'button', 'aria-label': 'Hold to see your own map', html: ICONS.eye, onpointerdown: (e) => { e.currentTarget.setPointerCapture(e.pointerId); peek(true); }, onlostpointercapture: () => peek(false), oncontextmenu: (e) => e.preventDefault() });
    ui.tick = h('button', { class: 'chip', type: 'button', 'aria-label': 'Pick this word', style: `--pause:${SEEN_MS}ms`, html: ICONS.tick, onclick: commit });
    return [ui.eye, ui.tick];
  }

  // ---- drawing ----

  function cue() {
    const { clues, miss, trap, side, giver, done } = state;
    const { n, got } = clues.at(-1) ?? {};
    const them = nameOf((on(giver) ?? others[0]).plushie);
    const whose = side === mine ? 'yours' : `${them}’s`;
    if (peeking) return others.length > 1 ? 'Your map, not theirs' : `Your map, not ${them}’s`;
    if (role === 'give') {
      if (!links.size) return 'Link your gold words';
      if (word.length < 2) return links.size === 1 ? 'One word for this' : links.size === 2 ? 'One word for both' : `One word for all ${links.size}`;
      return 'Send it, and say it aloud';
    }
    if (role === 'guess') return !got ? `Which did ${them} mean?` : got < n ? 'Which else?' : 'Press your luck, or stop';
    return {
      help: () => `${them} is thinking`,
      wait: () => (!pair ? `${them} is thinking` : done[mine] ? 'All yours are found' : 'Plan your next clue'),
      watch: () => 'Keep a straight face',
      last: () => 'One miss and it’s over',
      rely: () => `It’s all down to ${others.length > 1 ? 'the others' : them}`,
      rest: () => (miss === null ? `That’s all of ${whose}` : `Not one of ${whose}`),
      over: () => (trap !== null ? 'That was a trap' : miss !== null ? 'That was a miss' : 'Every word found'),
    }[role]();
  }

  const title = (words, style) => h('b', { class: 'display brass-text', style }, words);
  const headed = (player, mood, ...rest) => h('div', { class: `ow-clue seat${player.seat}` }, h('span', { class: 'ow-head', html: plushieHead(player.plushie, mood) }), ...rest);

  function heading() {
    if (role === 'over') return title(cue());
    if (role === 'last' || role === 'rely') return title('Last chance');
    if (role === 'help') return headed(on(state.giver), 'think', title('Whisper ideas'));
    if (role === 'wait' && !pair) return title('You guess next');
    if (!['guess', 'watch', 'rest'].includes(role)) return null;
    const { by, word: said, n, got } = state.clues.at(-1);
    return headed(on(by), 'shh', title(capital(said), fitDisplay(said, 5.6)), clueNumber(n), pips(n, got));
  }

  const showsMap = () => peeking || !(picking() || (role === 'rest' && state.side === across));

  // Whose word the one just missed turned out not to be.
  const missedFor = () => on(state.misses[state.side ?? (state.misses[mine][state.miss] ? mine : across)][state.miss]);

  function look(i) {
    const { found, misses, held: hands, miss, trap } = state;
    const mapped = showsMap();
    const ruledOut = misses[mapped ? mine : across][i];
    if (found[i]) return { classes: ['found'], signs: [['tick', me]] };
    if (i === trap) return { classes: ['trap', 'sprung'], signs: [['sprung', me]] };
    const holding = role === 'over' ? [] : players.filter((p) => p.id !== me.id && hands[p.id] === i);
    const [first] = i === held() ? [me] : holding;
    return {
      classes: [mapped ? map[i] : '', ruledOut && 'dead', i === miss && 'missed', role === 'give' && links.has(i) && 'linked', first && `held seat${first.seat}`, asked?.i === i && 'asked'].filter(Boolean),
      signs: [mapped && map[i] === 'trap' && i !== miss && ['trap', me], i === miss ? ['missed', missedFor()] : ruledOut && !mapped && ['missed', on(ruledOut)]].filter(Boolean),
      hands: holding,
    };
  }

  function drawTop() {
    const clue = role === 'give' ? null : state.clues.at(-1);
    const key = JSON.stringify([role, cue(), clue]);
    if (ui.top === key) return;
    ui.top = key;
    top.replaceChildren(...[heading(), role !== 'over' && h('p', {}, cue())].filter(Boolean));
  }

  // The clues before this one that somebody still has words to find for.
  function drawPast() {
    const { side, clues, phase } = state;
    const whose = { last: across, rely: mine }[role] ?? side;
    const open = (['guess', 'rest'].includes(phase) ? clues.slice(0, -1) : clues).filter(({ by, n, got }) => sideOf(on(by)) === whose && got < n);
    const key = JSON.stringify(role === 'give' || role === 'over' ? [] : open);
    if (past.dataset.key === key) return;
    past.dataset.key = key;
    past.replaceChildren(...JSON.parse(key).map(({ by, word: said, n, got }) => h('span', { class: `seat${on(by).seat}` }, said, pips(n, got))));
  }

  function drawFoot() {
    if (role === 'give') {
      ui.slate.replaceChildren(h('span', { style: fitDisplay(word, 8.2) }, word ? capital(word) : ''), h('i'), clueNumber(links.size));
      ui.slate.classList.toggle('none', !links.size);
      ui.send.classList.toggle('unready', !links.size || word.length < 2);
      phone.classList.toggle('sent', trusted(sentAt));
    } else if (picking()) {
      if (ui.stop) ui.stop.disabled = !state.clues.at(-1).got || Boolean(asked);
      giveTime(held());
      ui.tick.disabled = held() === null || Boolean(asked) || Boolean(pause);
      ui.tick.classList.toggle('early', Boolean(pause));
    } else drawStakes(ui.stakes, state);
  }

  function draw() {
    const next = roleNow();
    if (role !== next) {
      role = next;
      ui = {};
      word = '';
      links = new Set();
      sentAt = 0;
      peeking = false;
      lifted = null;
      asked = null;
      phone.className = 'ow-phone';
      phone.dataset.role = role;
      foot.replaceChildren(...(FEET[role]?.() ?? [ui.stakes = h('div', { class: 'ow-stakes' })]));
    }
    phone.classList.toggle('late', !state.giver);
    board.draw(look);
    drawTop();
    drawPast();
    drawStakes(stakes, state);
    drawFoot();
  }

  const EVENTS = {
    clue({ by }) { if (sideOf(on(by)) === across) buzz(60); },
    right({ i }) {
      replay(board.cards[i], 'ow-turned');
      buzz([30, 40, 30]);
    },
    miss({ i }) {
      replay(board.cards[i], 'ow-shaken');
      buzz(220);
    },
    trap({ i }) {
      replay(board.cards[i], 'ow-turned');
      buzz([400, 90, 600]);
    },
    turn({ giver }) { if (giver === me.id) buzz(60); },
    last() { buzz([60, 80, 60]); },
  };

  return {
    update(next, own) {
      state = next;
      map = own.map;
      if (!board) {
        board = createBoard(state.words, 'button');
        board.cards.forEach((card, i) => card.addEventListener('click', () => { if (role === 'give') link(i); else if (picking()) lift(i); }));
        foot.before(board.node);
      }
      if (lifted && (lifted.i === state.held[me.id] || state.found[lifted.i] || !trusted(lifted.at))) lifted = null;
      if (asked && (asked.move !== state.moves[mine] || !trusted(asked.at))) asked = null;
      draw();
    },
    event(e) {
      play(...soundOf(e));
      EVENTS[e.type]?.(e);
    },
    // Both maps, with whose word was whose.
    sheet() {
      const all = createBoard(state.words, 'div');
      all.draw(lookBack(state, players));
      return h('div', { class: 'ow-sheet' }, all.node);
    },
    close() { clearTimeout(pause); },
  };
}
