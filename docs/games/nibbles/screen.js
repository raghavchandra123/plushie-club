import { plushieHead } from '../../art/plushies.js';
import { h, replay } from '../../shared/ui.js';
import { READY_MS, SECONDS } from './logic.js';
import { createTray } from './tray.js';

const URGENT = 10;
const WARM = 30;
const JOY_MS = 1100;
const WORD_MS = 2200;
const TOTAL = { ready: READY_MS, play: SECONDS * 1000 };

const CROWN = '<svg viewBox="0 0 40 26" aria-hidden="true"><path d="M3 23L1 6l10 7L20 1l9 12 10-7-2 17z"/></svg>';
const CLOCHE = `<svg viewBox="0 0 100 100" aria-hidden="true">
  <defs><linearGradient id="nb-dome" x1="0" x2="1" y1=".1" y2=".6"><stop offset="0" stop-color="#8c979d"/><stop offset=".22" stop-color="#f4f7f8"/><stop offset=".5" stop-color="#b3bdc2"/><stop offset="1" stop-color="#65717a"/></linearGradient></defs>
  <circle cx="50" cy="13" r="5.2" fill="url(#nb-dome)" stroke="#4d5960" stroke-width=".8"/>
  <path d="M5 83C5 46 24 18 50 18s45 28 45 65z" fill="url(#nb-dome)" stroke="#4d5960" stroke-width=".8"/>
  <path d="M18 74C19 52 28 35 41 27" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".75"/>
  <rect x="1" y="82" width="98" height="6.4" rx="3.2" fill="url(#nb-dome)" stroke="#4d5960" stroke-width=".8"/></svg>`;
const clockFace = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function mount(root, { players, cast, play, tune }) {
  const timers = new Set();
  const later = (ms, what) => {
    const timer = setTimeout(() => { timers.delete(timer); what(); }, ms);
    timers.add(timer);
  };
  const time = h('div', { class: 'nb-time display' });
  const sand = h('i');
  const count = h('b', { class: 'display' });
  const cloche = h('div', { class: 'nb-cloche', html: CLOCHE });
  const board = h('div', { class: 'nb-silver' });
  cloche.append(count);
  const rows = players.map(({ seat, plushie }) => {
    const score = h('b', { class: 'nb-score display' }, '0');
    const word = h('div', { class: 'nb-word', hidden: true });
    const node = h('div', { class: `nb-row seat${seat}` },
      h('div', { class: 'nb-face' }, h('span', { html: plushieHead(plushie) }), h('i', { html: CROWN })), score, word);
    return { node, score, word, said: 0 };
  });
  const sides = [0, 1].map((side) => h('div', { class: `nb-side nb-side${side}` }, rows.filter((_, seat) => seat % 2 === side).map((row) => row.node)));
  root.classList.add(players.length > 4 ? 'nb-crowd' : 'nb-few');
  root.append(h('div', { class: 'nb-clock' }, time, h('div', { class: 'nb-sand' }, sand)), h('div', { class: 'nb-middle' }, board, cloche), ...sides);

  let state = null;
  let tray = null;
  let lastSecond = null;
  let heard = '';

  // The tune of the kitchen warms up as the time runs out, and the lounge has its own again when nobody races.
  function setTune(seconds) {
    const { phase, ends } = state;
    const heat = phase === 'ready' ? 0 : seconds <= URGENT ? 3 : seconds <= WARM ? 2 : 1;
    const wanted = phase === 'over' || ends === null ? ['lounge'] : ['nibbles', heat];
    if (heard === wanted.join()) return;
    heard = wanted.join();
    tune(...wanted);
  }

  function tellTime() {
    const { phase, ends, left } = state;
    if (phase === 'over') return setTune(0);
    const ms = Math.max(0, ends === null ? left : ends - Date.now());
    const seconds = Math.ceil(ms / 1000);
    const isWaiting = ends === null;
    setTune(seconds);
    root.classList.toggle('waiting', isWaiting);
    root.classList.toggle('urgent', phase === 'play' && !isWaiting && seconds <= URGENT);
    time.textContent = isWaiting ? 'Waiting for company' : clockFace(phase === 'ready' ? SECONDS : seconds);
    sand.style.transform = `scaleX(${phase === 'ready' ? 1 : ms / TOTAL.play})`;
    count.textContent = Math.min(3, Math.max(1, seconds));
    const second = phase + seconds;
    if (second === lastSecond || isWaiting) return;
    lastSecond = second;
    if (phase === 'ready' && seconds <= 3) {
      replay(count, 'nb-beat');
      play('pluck', 6 - seconds * 2);
    } else if (phase === 'play' && seconds <= URGENT && seconds) {
      replay(time, 'nb-beat');
      play('chip');
    }
  }

  function say(seat, { word, points }) {
    const { word: label } = rows[seat];
    label.hidden = false;
    label.style.setProperty('--long', word.length);
    label.replaceChildren(h('b', {}, word), h('span', {}, `+${points}`));
  }

  function drawScores({ scores, phase, best }) {
    const most = Math.max(...scores);
    rows.forEach(({ node, score, word }, seat) => {
      if (score.textContent !== String(scores[seat])) {
        score.textContent = scores[seat];
        replay(score, 'nb-bump');
      }
      node.classList.toggle('lead', most > 0 && scores[seat] === most);
      if (phase !== 'over') return;
      word.hidden = !best[seat];
      if (best[seat]) say(seat, best[seat]);
    });
  }

  const clock = setInterval(() => { if (state) tellTime(); }, 100);

  return {
    update(next) {
      state = next;
      if (!tray) {
        tray = createTray(state.size);
        board.style.setProperty('--places', state.size);
        board.append(tray.node);
      }
      root.dataset.phase = state.phase;
      tray.update(state.tiles);
      drawScores(state);
      tellTime();
    },
    event(e) {
      if (e.type === 'start') play('yes');
      else if (e.type === 'stop') play('thump');
      else if (e.type === 'ate') {
        const { seat } = players.find((p) => p.id === e.by);
        const row = rows[seat];
        tray.ate(e.ids, seat);
        const turn = ++row.said;
        say(seat, e);
        replay(row.word, 'nb-pop');
        cast.mood(e.by, 'joy');
        cast.hop(e.by);
        play('eat', e.points);
        play('land', e.ids.length);
        later(JOY_MS, () => { if (row.said === turn && state.phase !== 'over') cast.mood(e.by, 'happy'); });
        later(WORD_MS, () => { if (row.said === turn && state.phase !== 'over') row.word.hidden = true; });
      }
    },
    close() {
      tray?.close();
      clearInterval(clock);
      timers.forEach(clearTimeout);
    },
  };
}
