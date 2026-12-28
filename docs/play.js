import { MOODS, PLUSHIES, nameOf, plushie, plushieHead, warm } from './art/plushies.js';
import { boast } from './games/boasts.js';
import { cover } from './games/covers.js';
import { GAMES, fetchAhead, logicOf, phoneOf } from './games/index.js';
import { joinRoom } from './net/link.js';
import { cleanCode, newCode } from './net/room.js';
import { ICONS } from './shared/icons.js';
import { invite } from './shared/invite.js';
import { createMirror } from './shared/mirror.js';
import { createSound } from './shared/sound.js';
import { keep, recall } from './shared/store.js';
import { h, keepAwake, picture, wait } from './shared/ui.js';

const app = document.getElementById('app');
const offline = document.getElementById('offline');
const FINALE_MS = 3400;
const COMPANY = 2;
const COPIED_MS = 1800;

let state = null;
let you = null;
let myId = null;
let view = '';
let ui = {};
let waiting = [];
let isUp = true;

const code = cleanCode(location.hash);
addEventListener('hashchange', () => location.reload());
// A phone may be the one that runs the club, and then there is no TV.
const isHost = Boolean(code) && recall('host') === 'phone' && code === recall('room');
let isInviting = isHost;

const link = {
  hello: () => ({ token: recall(`token.${code}`), id: myId }),
  onMessage(msg) {
    if (msg.type === 'live') return void ui.mirror?.hear(msg);
    if (msg.type === 'joined') {
      myId = msg.id;
      keep(`token.${code}`, msg.token);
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
};

async function connect() {
  if (!code) return null;
  if (!isHost) return joinRoom(code, { ...link, onStatus(up) { isUp = up; tellStatus(); } });
  const { hostClub } = await import('./host.js');
  return hostClub({
    ...link,
    onReady() {},
    onOnline(up) { isUp = up; tellStatus(); },
    onTakenOver() {
      document.getElementById('elsewhere').hidden = false;
      sound.stop();
    },
  });
}
document.querySelector('#elsewhere button').addEventListener('click', () => location.reload());

// With a TV all the sound comes from there. Without one it comes from the phone that runs the club, and from whoever wants it.
const sound = createSound({
  isOn: recall('sound') ?? isHost,
  onChange(isPlaying) { document.querySelectorAll('[data-sound] i').forEach((node) => { node.innerHTML = soundIcon(isPlaying); }); },
});
const soundIcon = (isPlaying) => (isPlaying ? ICONS.soundOn : ICONS.soundOff);
const soundButton = (className) => h('button', { class: className, type: 'button', 'data-sound': true, 'aria-label': 'Sound', onclick: () => keep('sound', sound.toggle()) }, h('i', { html: soundIcon(sound.isPlaying) }));
document.addEventListener('visibilitychange', () => sound.hush(document.hidden));
const tune = (...what) => { if (!state.hasTV) sound.tune(...what); };
const play = (...what) => { if (!state.hasTV) sound.play(...what); };

const hostToy = () => state?.players.find((p) => p.id === state.host)?.plushie;
const isGone = () => Boolean(state) && !isHost && !state.hasTV && (!isUp || state.isAsleep);

function tellStatus() {
  offline.hidden = isUp || (isGone() && state.scene === 'game');
  offline.textContent = isHost ? 'No internet' : lookingFor();
  if (ui.gone) ui.gone.hidden = !isGone();
}
const lookingFor = () => (hostToy() ? `Waiting for ${nameOf(hostToy())}…` : state?.hasTV ? 'Looking for the TV…' : 'Looking for the club…');

const me = () => state?.players.find((p) => p.id === myId) ?? null;
// In a game, a player's seat is their place in its line-up.
const lineup = () => state.lineup.map((id, seat) => ({ ...state.players.find((p) => p.id === id), seat }));
const buzz = (pattern) => navigator.vibrate?.(pattern);

function onEvent(e) {
  if (!state) return;
  if (e.type === 'joined') play('wake', state.players.find((p) => p.id === e.id)?.seat);
  if (e.type === 'joined' || e.type === 'over') return;
  if (ui.game) ui.game.event(e);
  else waiting.push(e);
}

function show(name, build) {
  if (view === name) return;
  view = name;
  ui.game?.close();
  ui = {};
  if (state) tune('lounge', name.startsWith('playing') ? 1 : 0);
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
  tellStatus();
  if (!mine) return renderJoin();
  if (state.scene === 'game') isInviting = false;
  if (!state.hasTV && (state.scene === 'lobby' || isInviting)) return renderInvite(mine);
  if (state.scene === 'lobby') return renderWait(mine);
  if (state.scene === 'menu') return renderMenu(mine);
  if (!plays) return renderWatch(mine);
  if (you?.id === myId && you.gameId === state.gameId && you.game) renderGame(mine);
}

// This phone runs the club from now on, also after the page is opened again.
function startClub() {
  const room = cleanCode(recall('room')) ?? newCode();
  keep('room', room);
  keep('host', 'phone');
  location.hash = room;
}

function welcome() {
  show('welcome', () => {
    const input = h('input', { id: 'code', maxlength: 8, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go', placeholder: 'Code', 'aria-label': 'Code' });
    const go = h('button', { class: 'plate', type: 'submit', disabled: true }, 'Join');
    input.addEventListener('input', () => { go.disabled = !cleanCode(input.value); });
    app.append(
      h('div', { class: 'pals' }, ['henry', 'pugly', 'peter'].map((id) => h('span', { html: plushie(id, 'joy') }))),
      h('h1', { class: 'brass-text' }, 'Plushie Club'),
      h('button', { class: 'plate start', type: 'button', onclick: startClub }, 'Play on phones'),
      h('form', { onsubmit: (e) => { e.preventDefault(); location.hash = cleanCode(input.value); } }, input, go),
      h('p', { class: 'aside' }, 'For a big screen, open this page on it.'),
    );
  });
}

// A code to scan and a link to send, until everybody is in.
function renderInvite(mine) {
  show('invite', () => {
    const { qr, link: address } = invite(code);
    const label = h('span', {}, navigator.share ? 'Share link' : 'Copy link');
    const share = async () => {
      if (navigator.share) return navigator.share({ title: 'Plushie Club', url: address }).catch((error) => { if (error.name !== 'AbortError') throw error; });
      await navigator.clipboard.writeText(address);
      label.textContent = 'Copied';
      await wait(COPIED_MS);
      label.textContent = 'Copy link';
    };
    ui.guests = h('div', { class: 'guests' });
    ui.go = h('button', { class: 'plate', type: 'button', onclick: () => { isInviting = false; render(); } }, 'Choose a game');
    ui.alone = h('p', { class: 'aside' }, 'Waiting for company…');
    app.append(
      h('h1', {}, 'Scan to join'),
      h('div', { class: 'card ticket' }, h('div', { class: 'qr', html: qr }), h('code', {}, code)),
      h('button', { class: 'small-button share', type: 'button', onclick: share }, h('i', { html: navigator.share ? ICONS.share : ICONS.copy }), label),
      ui.guests,
      ui.go,
      ui.alone,
    );
  });
  const here = state.players.filter((p) => p.online);
  const print = here.map((p) => p.plushie).join();
  if (ui.guests.dataset.who !== print) {
    ui.guests.dataset.who = print;
    ui.guests.replaceChildren(...here.map((p) => h('span', { class: `seat${p.seat}${p.id === mine.id ? ' mine' : ''}`, html: plushieHead(p.plushie, 'joy') })));
  }
  ui.go.hidden = here.length < COMPANY;
  ui.alone.hidden = !ui.go.hidden;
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
    fetchAhead('phone', ...(isHost ? ['logic'] : []));
    app.append(
      h('div', { class: 'cards' }, GAMES.map((g) => h('button', { class: 'card game-card', type: 'button', onclick: () => net.send('open', { game: g.id }) },
        cover(g.id), h('span', { class: 'about' }, h('b', {}, g.name), h('small', {}, boast(g.id, state.keepsakes[g.id], state.players.map((p) => p.plushie))))))),
      h('div', { class: 'menu-foot' },
        h('button', { class: 'small-button', type: 'button', onclick: () => net.send('leave') }, h('span', { class: 'tiny-head', html: plushieHead(mine.plushie) }), 'Swap plushie'),
        !state.hasTV && h('button', { class: 'small-button invite-more', type: 'button', onclick: () => { isInviting = true; render(); } }, h('i', { html: ICONS.friends }), 'Invite'),
        !state.hasTV && soundButton('small-button')),
    );
  });
}

async function buildGame(key, mine) {
  const { gameId, hasTV } = state;
  const { isMoving, isSideways } = GAMES.find((g) => g.id === gameId);
  if (isSideways?.(hasTV)) document.documentElement.dataset.view = 'sideways';
  const root = h('div', { class: `game game-${gameId}` });
  const leave = h('div', { class: 'leave', hidden: true },
    h('button', { class: 'chip', type: 'button', 'aria-label': 'Leave this game', html: ICONS.home, onclick: () => net.send('home') }),
    !hasTV && soundButton('chip quiet'),
    h('button', { class: 'chip quiet', type: 'button', 'aria-label': 'Keep playing', html: ICONS.cross, onclick: () => { leave.hidden = true; } }));
  app.append(
    h('header', {},
      h('span', { class: 'tiny-head', html: plushieHead(mine.plushie) }),
      h('button', { class: 'corner-button', type: 'button', 'aria-label': 'Games', html: ICONS.home, onclick: () => { leave.hidden = false; } })),
    root,
    leave,
  );
  if (!hasTV && !isHost) {
    ui.gone = h('div', { class: 'gone', hidden: true }, hostToy() && h('div', { class: 'me', html: plushie(hostToy(), 'sleepy') }), h('p', { class: 'waiting-for' }, lookingFor()));
    app.append(ui.gone);
    tellStatus();
  }
  const players = lineup();
  for (const p of players) warm(p.plushie, MOODS, '-head');
  warm(mine.plushie, ['joy', 'oops']);
  waiting = [];
  const isMirrored = isMoving && !hasTV && !isHost;
  const [mount, Logic] = await Promise.all([phoneOf(gameId), isMirrored && logicOf(gameId)]);
  if (view !== key) return;
  if (isMirrored) ui.mirror = createMirror(mirrorOf(Logic, players), { me: mine.id, now: net.now, here: () => (isGone() ? [] : players.filter((p) => state.players.find((one) => one.id === p.id)?.online).map((p) => p.id)) });
  const { mirror } = ui;
  const send = (act) => {
    net.send('game', { act });
    mirror?.act(act);
  };
  // Without a TV a phone shows everything itself. It draws a game that moves from live(), which is null until there is something to see.
  const live = hasTV ? null : isHost ? net.live : () => mirror?.live() ?? null;
  ui.game = mount(root, { me: mine, players, send, buzz, picture, now: net.now, hasTV, play, tune, live });
  ui.game.update(state.game, you.game);
  waiting.splice(0).forEach((e) => ui.game.event(e));
}

const mirrorOf = (Logic, players) => new Logic({
  players: players.map((p) => p.id), plushies: players.map((p) => p.plushie), round: 0, first: 0, rng: Math.random, keepsake: state.keepsakes[state.gameId] ?? null,
});

async function finale(key, mine, { winners, title, note }) {
  await wait(FINALE_MS);
  if (view !== key) return;
  // Without a TV a game may have a sheet to show, with how everybody did.
  const sheet = state.hasTV ? null : ui.game?.sheet?.();
  tune('lounge');
  play(winners.length ? 'win' : 'lose');
  app.append(h('div', { class: `ending${sheet ? ' with-sheet' : ''}` },
    h('div', { class: 'me', html: plushie(mine.plushie, winners.includes(mine.id) ? 'joy' : 'oops') }),
    h('h1', { class: 'brass-text' }, title),
    note && h('p', {}, note),
    sheet && h('div', { class: 'ending-sheet' }, sheet),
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
} else welcome();
const net = await connect();
