import { nameOf, plushieHead } from '../../art/plushies.js';
import { ICONS } from '../../shared/icons.js';
import { h, replay } from '../../shared/ui.js';
import { clash } from './logic.js';
import { capital, clueNumber, createBoard, drawStakes, fitDisplay, pips } from './parts.js';

const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const LONGEST = 14;
const TRUST_MS = 1500;

export function mount(root, { me, partner, send, buzz }) {
  const them = nameOf(partner.plushie);
  const top = h('div', { class: 'ow-top' });
  const foot = h('div', { class: 'ow-foot' });
  const phone = h('div', { class: 'ow-phone' }, top, foot);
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
  root.append(phone);

  const trusted = (at) => Date.now() - at < TRUST_MS;
  const held = () => asked?.i ?? lifted?.i ?? state.held[me.id];
  const picking = () => role === 'guess' || role === 'last';
  const canPick = (i) => picking() && !state.found[i] && !state.misses[partner.id].includes(i);

  function roleNow() {
    const { phase, giver, done } = state;
    if (phase === 'clue') return giver === me.id ? 'give' : 'wait';
    if (phase === 'guess') return giver === me.id ? 'watch' : 'guess';
    if (phase === 'last') return done[partner.id] ? 'rely' : 'last';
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
    asked = { i: held(), at: Date.now() };
    send({ do: 'pick', i: asked.i });
    draw();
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
      ui.stop = h('button', { class: 'chip quiet', type: 'button', onclick: () => send({ do: 'stop' }) }, h('b', {}, 'Stop'));
      return [h('div', { class: 'ow-actions' }, ui.stop, ...looking())];
    },
    last: () => [h('div', { class: 'ow-actions' }, h('span'), ...looking())],
  };

  // The eye shows this player's own map while it is held. The tick commits to the lifted word.
  function looking() {
    ui.eye = h('button', { class: 'ow-eye', type: 'button', 'aria-label': 'Hold to see your own map', html: ICONS.eye, onpointerdown: (e) => { e.currentTarget.setPointerCapture(e.pointerId); peek(true); }, onlostpointercapture: () => peek(false), oncontextmenu: (e) => e.preventDefault() });
    ui.tick = h('button', { class: 'chip', type: 'button', 'aria-label': 'Pick this word', html: ICONS.tick, onclick: commit });
    return [ui.eye, ui.tick];
  }

  // ---- drawing ----

  function cue() {
    const { clues, miss, trap, giver, done } = state;
    const { n, got } = clues.at(-1) ?? {};
    const whose = giver === me.id ? 'yours' : `${them}’s`;
    if (peeking) return `Your map, not ${them}’s`;
    if (role === 'give') {
      if (!links.size) return 'Link your gold words';
      if (word.length < 2) return links.size === 1 ? 'One word for this' : links.size === 2 ? 'One word for both' : `One word for all ${links.size}`;
      return 'Send it, and say it aloud';
    }
    if (role === 'guess') return !got ? `Which did ${them} mean?` : got < n ? 'Which else?' : 'Press your luck, or stop';
    return {
      wait: () => (done[me.id] ? 'All yours are found' : 'Plan your next clue'),
      watch: () => 'Keep a straight face',
      last: () => 'One miss and it’s over',
      rely: () => `It’s all down to ${them}`,
      rest: () => (miss === null ? `That’s all of ${whose}` : `Not one of ${whose}`),
      over: () => (trap !== null ? 'That was a trap' : miss !== null ? 'That was a miss' : 'Every word found'),
    }[role]();
  }

  function heading() {
    if (role === 'over') return h('b', { class: 'display brass-text' }, cue());
    if (role === 'last' || role === 'rely') return h('b', { class: 'display brass-text' }, 'Last chance');
    if (!['guess', 'watch', 'rest'].includes(role)) return null;
    const clue = state.clues.at(-1);
    const by = clue.by === me.id ? me : partner;
    return h('div', { class: `ow-clue seat${by.seat}` },
      h('span', { class: 'ow-head', html: plushieHead(by.plushie, 'shh') }),
      h('b', { class: 'display brass-text', style: fitDisplay(clue.word, 5.6) }, capital(clue.word)),
      clueNumber(clue.n), pips(clue.n, clue.got));
  }

  const showsMap = () => peeking || !(picking() || (role === 'rest' && state.giver === partner.id));

  // Whose map ruled out the word that has just been missed.
  const missedBy = () => (state.giver === me.id || (!state.giver && state.misses[me.id].at(-1) === state.miss) ? me : partner);

  function look(i) {
    const { found, misses, held: hands, miss, trap } = state;
    const mapped = showsMap();
    const judge = mapped ? me : partner;
    const ruledOut = misses[judge.id].includes(i);
    if (found[i]) return { classes: ['found'], signs: [['tick', me]] };
    if (i === trap) return { classes: ['trap', 'sprung'], signs: [['sprung', me]] };
    const theirs = role !== 'over' && hands[partner.id] === i;
    return {
      classes: [mapped ? map[i] : '', ruledOut && 'dead', i === miss && 'missed', role === 'give' && links.has(i) && 'linked', i === held() && `held seat${me.seat}`, asked?.i === i && 'asked', theirs && `held seat${partner.seat}`].filter(Boolean),
      signs: [mapped && map[i] === 'trap' && i !== miss && ['trap', me], i === miss ? ['missed', missedBy()] : ruledOut && !mapped && ['missed', judge], theirs && ['held', partner]].filter(Boolean),
    };
  }

  function drawTop() {
    const clue = role === 'give' ? null : state.clues.at(-1);
    const key = JSON.stringify([role, cue(), clue]);
    if (ui.top === key) return;
    ui.top = key;
    top.replaceChildren(...[heading(), role !== 'over' && h('p', {}, cue())].filter(Boolean));
  }

  function drawFoot() {
    if (role === 'give') {
      ui.slate.replaceChildren(h('span', { style: fitDisplay(word, 8.2) }, word ? capital(word) : ''), h('i'), clueNumber(links.size));
      ui.slate.classList.toggle('none', !links.size);
      ui.send.classList.toggle('unready', !links.size || word.length < 2);
      phone.classList.toggle('sent', trusted(sentAt));
    } else if (picking()) {
      if (ui.stop) ui.stop.disabled = !state.clues.at(-1).got || Boolean(asked);
      ui.tick.disabled = held() === null || Boolean(asked);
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
    drawFoot();
  }

  const EVENTS = {
    clue({ by }) { if (by !== me.id) buzz(60); },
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
    update(next, mine) {
      state = next;
      map = mine.map;
      if (!board) {
        board = createBoard(state.words, 'button');
        board.cards.forEach((card, i) => card.addEventListener('click', () => { if (role === 'give') link(i); else if (picking()) lift(i); }));
        foot.before(board.node);
      }
      if (lifted && (lifted.i === state.held[me.id] || !trusted(lifted.at))) lifted = null;
      if (asked && (state.found[asked.i] || state.miss === asked.i || !trusted(asked.at))) asked = null;
      draw();
    },
    event(e) { EVENTS[e.type]?.(e); },
    close() {},
  };
}
