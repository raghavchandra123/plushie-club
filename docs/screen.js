import { PLUSHIES, plushie, plushieHead, warm } from './art/plushies.js';
import { boast } from './games/boasts.js';
import { cover } from './games/covers.js';
import { GAMES, fetchAhead, screenOf } from './games/index.js';
import { framedQuilt } from './games/patchwork/frame.js';
import { hostClub } from './host.js';
import { createAudio } from './shared/audio.js';
import { createCast } from './shared/cast.js';
import { ICONS } from './shared/icons.js';
import { h, keepAwake, picture, replay, wait } from './shared/ui.js';
import qrcode from './vendor/qrcode.js';

const stage = document.getElementById('stage');
const homeButton = document.getElementById('home');
const soundButton = document.getElementById('sound');
const fullButton = document.getElementById('full');
const FINALE_MS = 2600;

let state = null;
let join = null;
let view = '';
let ui = {};
let audio = null;
let muted = false;
let tuned = ['lounge'];
let waiting = [];

const net = hostClub({
  onReady(code) {
    const address = new URL('play', document.baseURI);
    const qr = qrcode(0, 'M');
    qr.addData(`${address}#${code}`);
    qr.make();
    join = { code, svg: qr.createSvgTag({ margin: 0, scalable: true }) };
  },
  onOnline(up) { document.getElementById('offline').hidden = up; },
  onTakenOver() {
    document.getElementById('elsewhere').hidden = false;
    audio?.ctx.suspend();
    muted = true;
  },
  onMessage(msg) {
    if (msg.type === 'state') {
      state = msg.state;
      render();
    } else if (msg.type === 'events') msg.events.forEach(onEvent);
  },
});

keepAwake();
document.getElementById('here').addEventListener('click', () => location.reload());

// ---- sound ----

function wakeAudio() {
  if (muted) return;
  if (!audio) {
    audio = createAudio();
    audio.tune(...tuned);
  }
  audio.ctx.resume();
}
function tune(...what) {
  tuned = what;
  audio?.tune(...tuned);
}
document.addEventListener('pointerdown', (e) => { if (!soundButton.contains(e.target)) wakeAudio(); });
document.addEventListener('keydown', wakeAudio);
soundButton.addEventListener('click', () => {
  muted = audio?.ctx.state === 'running';
  if (muted) audio.ctx.suspend();
  else wakeAudio();
});
fullButton.innerHTML = ICONS.full;
fullButton.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
});
homeButton.innerHTML = ICONS.home;
homeButton.addEventListener('click', () => net.home());

let soundShown = null;
setInterval(() => {
  const playing = audio?.ctx.state === 'running';
  if (soundShown !== playing) {
    soundShown = playing;
    soundButton.innerHTML = playing ? ICONS.soundOn : ICONS.soundOff;
  }
  if (playing) audio.schedule(audio.ctx.currentTime + 0.5);
}, 100);
const play = (name, ...args) => { if (audio?.ctx.state === 'running') audio.sounds[name](...args); };

// ---- the lounge: joining, and choosing a game ----

const frame = (side, inside) => h('div', { class: `frame frame-${side}` }, inside);
const portrait = (id) => h('div', { class: 'canvas', html: plushieHead(id, 'think') });

function buildLounge() {
  PLUSHIES.forEach((p) => warm(p.id, ['sleepy', 'happy']));
  ui.toys = new Map(PLUSHIES.map((p) => [p.id, h('div', { class: 'sitter', 'data-mood': '', 'aria-label': p.name })]));
  ui.hanging = h('div', { class: 'hanging' });
  ui.scene = h('div', {});
  ui.left = frame('left', portrait('henry'));
  const quilt = state.keepsakes.patchwork;
  ui.scene.append(
    h('div', { class: 'lounge' }, h('div', { class: 'panels' }, h('i'), h('i'), h('i')), h('div', { class: 'floor' })),
    h('div', { class: 'sign' }, h('h1', { class: 'brass-text' }, 'Plushie Club'), h('p', {}, 'Members only')),
    ui.left,
    frame('right', quilt ? framedQuilt(quilt) : portrait('jeffrey')),
    ui.hanging,
    h('div', { class: 'sofa' },
      h('div', { class: 'sofa-back' }),
      h('div', { class: 'sitters' }, [...ui.toys.values()]),
      h('div', { class: 'sofa-seat' }),
      h('span', { class: 'sofa-arm' }),
      h('i', { class: 'sofa-foot', style: 'left:4rem' }), h('i', { class: 'sofa-foot', style: 'right:4rem' }),
      h('span', { class: 'sofa-arm' })),
  );
  stage.append(ui.scene);
}

const joinCard = () => h('div', { class: 'card join-card' },
  h('div', { class: 'qr', html: join.svg }),
  h('div', { class: 'join-how' }, h('span', { html: ICONS.phone }), h('b', {}, 'Scan to join'), h('code', {}, join.code)));

// Once the games hang on the wall, the code moves into a frame, for whoever comes later.
const scanFrame = () => h('div', { class: 'canvas scan' }, h('div', { class: 'qr', html: join.svg }), h('code', {}, join.code));

const gameCards = () => h('div', { class: 'game-cards' }, GAMES.map((g) => (
  h('button', { class: 'card game-card', type: 'button', onclick: () => net.open(g.id) },
    cover(g.id), h('b', {}, g.name), h('small', {}, boast(g.id, state.keepsakes[g.id], state.players.map((p) => p.plushie))))
)));

function renderLounge() {
  show('lounge', buildLounge);
  const hanging = state.scene === 'menu' ? 'menu' : 'join';
  if (ui.hanging.dataset.what !== hanging) {
    ui.hanging.dataset.what = hanging;
    ui.hanging.replaceChildren(hanging === 'menu' ? gameCards() : joinCard());
    ui.left.replaceChildren(hanging === 'menu' ? scanFrame() : portrait('henry'));
    ui.scene.classList.toggle('with-menu', hanging === 'menu');
    if (hanging === 'menu') fetchAhead('logic', 'screen');
  }
  for (const [id, toy] of ui.toys) {
    const player = state.players.find((p) => p.plushie === id);
    const mood = player?.online ? 'happy' : 'sleepy';
    toy.className = `sitter${player ? ` picked seat${player.seat}` : ''}`;
    if (toy.dataset.mood === mood) continue;
    toy.dataset.mood = mood;
    toy.innerHTML = plushie(id, mood);
  }
}

// ---- a game ----

// In a game, a player's seat is their place in its line-up. Whoever came in later only watches.
const lineup = () => state.lineup.map((id, seat) => ({ ...state.players.find((p) => p.id === id), seat }));

async function buildGame(key) {
  const { gameId } = state;
  const players = lineup();
  const cast = createCast(players);
  const root = h('div', { class: `game game-${gameId}` });
  stage.append(root, ...cast.nodes);
  ui.cast = cast;
  waiting = [];
  const mount = await screenOf(gameId);
  if (view !== key) return;
  ui.game = mount(root, { players, cast, play, tune, picture, live: net.live });
  ui.game.update(state.game);
  waiting.splice(0).forEach((e) => ui.game.event(e));
}

async function finale(key, { winners, title, note }) {
  await wait(FINALE_MS);
  if (view !== key) return;
  stage.append(h('div', { class: 'ending' }, h('div', { class: 'plaque' }, h('h1', { class: 'brass-text' }, title), note && h('p', {}, note))));
  tune('lounge');
  play(winners.length ? 'win' : 'lose');
  for (const id of state.lineup) {
    const won = winners.includes(id);
    ui.cast.turn(null);
    ui.cast.mood(id, won ? 'joy' : 'oops');
    if (won) ui.cast.hop(id);
    else ui.cast.shake(id);
  }
}

function renderGame() {
  const key = `game-${state.opened}`;
  show(key, () => buildGame(key));
  ui.cast.online(state.players);
  ui.game?.update(state.game);
  if (state.over && !ui.ended) {
    ui.ended = true;
    finale(key, state.result);
  }
}

function onEvent(e) {
  if (e.type === 'joined') {
    const player = state.players.find((p) => p.id === e.id);
    play('wake', player?.seat * 2);
    if (view === 'lounge') replay(ui.toys.get(player.plushie), 'woke');
    return;
  }
  if (e.type === 'over') return;
  if (ui.game) ui.game.event(e);
  else waiting.push(e);
}

function show(name, build) {
  if (view === name) return;
  view = name;
  ui.game?.close();
  tune('lounge', name === 'lounge' ? 0 : 1);
  ui = {};
  stage.className = `at-${name.split('-')[0]}`;
  stage.replaceChildren();
  build();
}

function render() {
  if (!state || !join) return;
  homeButton.hidden = state.scene !== 'game';
  if (state.scene === 'game') renderGame();
  else renderLounge();
}
