import { MOODS, PLUSHIES, plushie, plushieHead, warm } from './art/plushies.js';
import { boast } from './games/boasts.js';
import { cover } from './games/covers.js';
import { GAMES, fetchAhead, phoneOf } from './games/index.js';
import { joinRoom } from './net/link.js';
import { cleanCode } from './net/room.js';
import { ICONS } from './shared/icons.js';
import { h, keepAwake, picture, wait } from './shared/ui.js';

const app = document.getElementById('app');
const FINALE_MS = 3400;

const store = {
  get: (key) => { try { return localStorage.getItem(`plushies.${key}`); } catch { return null; } },
  set: (key, value) => { try { localStorage.setItem(`plushies.${key}`, value); } catch { /* private mode */ } },
};

let state = null;
let you = null;
let myId = null;
let view = '';
let ui = {};
let waiting = [];

const code = cleanCode(location.hash);
addEventListener('hashchange', () => location.reload());

const net = code && joinRoom(code, {
  hello: () => ({ token: store.get(`token.${code}`), id: myId }),
  onStatus(up) { document.getElementById('offline').hidden = up; },
  onMessage(msg) {
    if (msg.type === 'joined') {
      myId = msg.id;
      store.set(`token.${code}`, msg.token);
    } else if (msg.type === 'not-joined') {
      myId = null;
      you = null;
    } else if (msg.type === 'state') {
      state = msg.state;
    } else if (msg.type === 'you') {
      you = msg.you;
    } else if (msg.type === 'events') {
      msg.events.forEach(onEvent);
      return;
    }
    render();
  },
});

const me = () => state?.players.find((p) => p.id === myId) ?? null;
// In a game, a player's seat is their place in its line-up.
const lineup = () => state.lineup.map((id, seat) => ({ ...state.players.find((p) => p.id === id), seat }));
const buzz = (pattern) => navigator.vibrate?.(pattern);

function onEvent(e) {
  if (e.type === 'joined' || e.type === 'over') return;
  if (ui.game) ui.game.event(e);
  else waiting.push(e);
}

function show(name, build) {
  if (view === name) return;
  view = name;
  ui.game?.close();
  ui = {};
  app.className = name.split('-')[0];
  document.documentElement.dataset.view = app.className;
  app.replaceChildren();
  build();
}

function render() {
  if (!state) return;
  const plays = state.scene === 'game' && state.lineup.includes(myId);
  const mine = plays ? lineup().find((p) => p.id === myId) : me();
  document.body.className = `phone${mine ? ` seat${mine.seat}` : ''}`;
  if (!mine) return renderJoin();
  if (state.scene === 'lobby') return renderWait(mine);
  if (state.scene === 'menu') return renderMenu(mine);
  if (!plays) return renderWatch(mine);
  if (you?.id === myId && you.gameId === state.gameId && you.game) renderGame(mine);
}

function askForCode() {
  show('code', () => {
    const input = h('input', { id: 'code', maxlength: 8, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go', 'aria-label': 'Code on the TV' });
    const go = h('button', { class: 'plate', type: 'submit', disabled: true }, 'Join');
    input.addEventListener('input', () => { go.disabled = !cleanCode(input.value); });
    app.append(h('form', { onsubmit: (e) => { e.preventDefault(); location.hash = cleanCode(input.value); } }, h('h1', {}, 'Code on the TV'), input, go));
  });
}

function renderJoin() {
  show('join', () => {
    ui.picks = PLUSHIES.map((p) => h('button', { type: 'button', class: 'pick', 'data-id': p.id, 'aria-label': p.name, onclick: () => net.send('join', { plushie: p.id }) }, h('span', { html: plushie(p.id) })));
    app.append(h('h1', {}, 'Pick your plushie'), h('div', { class: 'picks' }, ui.picks));
  });
  PLUSHIES.forEach((p, i) => { ui.picks[i].disabled = state.players.some((x) => x.plushie === p.id && x.online); });
}

const renderIdle = (name, mine, words) => show(`${name}-${mine.plushie}`, () => {
  app.append(
    h('div', { class: 'me', html: plushie(mine.plushie, 'joy') }),
    h('p', { class: 'waiting-for' }, words),
    h('button', { class: 'small-button', type: 'button', onclick: () => net.send('leave') }, 'Swap plushie'),
  );
});
const renderWait = (mine) => renderIdle('wait', mine, 'Waiting for company…');
const renderWatch = (mine) => renderIdle('watch', mine, 'You’re in the next one');

function renderMenu(mine) {
  show('menu', () => {
    fetchAhead('phone');
    app.append(
      h('div', { class: 'cards' }, GAMES.map((g) => h('button', { class: 'card game-card', type: 'button', onclick: () => net.send('open', { game: g.id }) },
        cover(g.id), h('span', { class: 'about' }, h('b', {}, g.name), h('small', {}, boast(g.id, state.keepsakes[g.id], state.players.map((p) => p.plushie))))))),
      h('button', { class: 'small-button', type: 'button', onclick: () => net.send('leave') }, h('span', { class: 'tiny-head', html: plushieHead(mine.plushie) }), 'Swap plushie'),
    );
  });
}

async function buildGame(key, mine) {
  const { gameId } = state;
  if (GAMES.find((g) => g.id === gameId).isSideways) document.documentElement.dataset.view = 'sideways';
  const root = h('div', { class: `game game-${gameId}` });
  const leave = h('div', { class: 'leave', hidden: true },
    h('button', { class: 'chip', type: 'button', 'aria-label': 'Leave this game', html: ICONS.home, onclick: () => net.send('home') }),
    h('button', { class: 'chip quiet', type: 'button', 'aria-label': 'Keep playing', html: ICONS.cross, onclick: () => { leave.hidden = true; } }));
  app.append(
    h('header', {},
      h('span', { class: 'tiny-head', html: plushieHead(mine.plushie) }),
      h('button', { class: 'corner-button', type: 'button', 'aria-label': 'Games', html: ICONS.home, onclick: () => { leave.hidden = false; } })),
    root,
    leave,
  );
  const players = lineup();
  for (const p of players) warm(p.plushie, MOODS, '-head');
  warm(mine.plushie, ['joy', 'oops']);
  waiting = [];
  const mount = await phoneOf(gameId);
  if (view !== key) return;
  const send = (act) => net.send('game', { act });
  ui.game = mount(root, { me: mine, players, send, buzz, picture, now: net.now });
  ui.game.update(state.game, you.game);
  waiting.splice(0).forEach((e) => ui.game.event(e));
}

async function finale(key, mine, { winners, title, note }) {
  await wait(FINALE_MS);
  if (view !== key) return;
  app.append(h('div', { class: 'ending' },
    h('div', { class: 'me', html: plushie(mine.plushie, winners.includes(mine.id) ? 'joy' : 'oops') }),
    h('h1', { class: 'brass-text' }, title),
    note && h('p', {}, note),
    h('div', { class: 'ending-buttons' },
      h('button', { class: 'chip', type: 'button', 'aria-label': 'Play again', html: ICONS.again, onclick: () => net.send('again') }),
      h('button', { class: 'chip quiet', type: 'button', 'aria-label': 'Other games', html: ICONS.home, onclick: () => net.send('home') }))));
}

function renderGame(mine) {
  const key = `playing-${state.opened}`;
  show(key, () => buildGame(key, mine));
  ui.game?.update(state.game, you.game);
  if (state.over && !ui.ended) {
    ui.ended = true;
    finale(key, mine, state.result);
  }
}

if (code) {
  keepAwake();
  show('finding', () => app.append(h('div', { class: 'finding-ring' })));
} else askForCode();
