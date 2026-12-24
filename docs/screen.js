import { PLUSHIES, plushie, warm } from './art/plushies.js';
import { cover } from './games/covers.js';
import { GAMES, screenOf } from './games/index.js';
import { hostClub } from './host.js';
import { createAudio } from './shared/audio.js';
import { createCast } from './shared/cast.js';
import { fabric, quiltFabrics } from './shared/fabric.js';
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
  audio ??= createAudio();
  audio.ctx.resume();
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

// ---- the bed: joining, and choosing a game ----

function bunting(text) {
  const letters = [...text];
  const middle = (letters.length - 1) / 2;
  return h('div', { class: 'bunting', role: 'img', 'aria-label': text }, letters.map((letter, i) => {
    const far = (i - middle) / middle;
    const drop = `--drop:${(1 - far * far) * 2.2}rem;--lean:${-far * 9}deg`;
    return letter === ' ' ? h('i', { style: drop }) : h('span', { style: `${drop};background:${fabric(i * 3)}` }, h('b', {}, letter));
  }));
}

function bedQuilt(made) {
  const across = 14;
  const letters = made?.letters ?? [];
  const cloth = quiltFabrics(across * 2, across, letters.length);
  return h('div', { class: 'bed-quilt' },
    h('div', { class: 'bed-fold' }),
    h('div', { class: 'bed-patches' }, cloth.map((f, i) => {
      const letter = letters.length && letters[(i * 5) % letters.length];
      return h('span', { style: `background:${fabric(f)}` }, letter ? h('b', {}, letter) : null);
    })));
}

function buildBed() {
  PLUSHIES.forEach((p) => warm(p.id, ['sleepy', 'happy']));
  ui.toys = new Map(PLUSHIES.map((p) => [p.id, h('div', { class: 'sleeper', 'data-mood': '', 'aria-label': p.name })]));
  ui.hanging = h('div', { class: 'hanging' });
  stage.append(
    h('div', { class: 'lamp-glow' }),
    bunting('PLUSHIE CLUB'),
    ui.hanging,
    h('div', { class: 'bed-scene' }, h('div', { class: 'headboard' }), h('div', { class: 'sleepers' }, [...ui.toys.values()]), bedQuilt(state.keepsakes.patchwork)),
  );
}

const joinCard = () => h('div', { class: 'felt join-card' },
  h('div', { class: 'qr', html: join.svg }),
  h('div', { class: 'join-how' }, h('span', { html: ICONS.phone }), h('b', {}, 'Scan me'), h('code', {}, join.code)));

const gameCards = () => h('div', { class: 'game-cards' }, GAMES.map((g) => (
  h('button', { class: 'felt game-card', type: 'button', onclick: () => net.open(g.id) }, cover(g.id), h('b', {}, g.name))
)));

function renderBed() {
  show('bed', buildBed);
  const hanging = state.scene === 'menu' ? 'menu' : 'join';
  if (ui.hanging.dataset.what !== hanging) {
    ui.hanging.dataset.what = hanging;
    ui.hanging.replaceChildren(hanging === 'menu' ? gameCards() : joinCard());
  }
  for (const [id, toy] of ui.toys) {
    const player = state.players.find((p) => p.plushie === id);
    const mood = player?.online ? 'happy' : 'sleepy';
    toy.className = `sleeper${player ? ` picked seat${player.seat}` : ''}`;
    if (toy.dataset.mood === mood) continue;
    toy.dataset.mood = mood;
    toy.innerHTML = plushie(id, mood);
  }
}

// ---- a game ----

async function buildGame(key) {
  const { players, gameId } = state;
  const cast = createCast(players);
  const root = h('div', { class: `game game-${gameId}` });
  stage.append(root, ...cast.nodes);
  ui.cast = cast;
  waiting = [];
  const mount = await screenOf(gameId);
  if (view !== key) return;
  ui.game = mount(root, { players, cast, play, picture, other: (id) => players.find((p) => p.id !== id).id });
  ui.game.update(state.game);
  waiting.splice(0).forEach((e) => ui.game.event(e));
}

async function finale(key, stars) {
  await wait(FINALE_MS);
  if (view !== key) return;
  const row = h('div', { class: 'stars', role: 'img', 'aria-label': `${stars} stars out of 3` }, [0, 1, 2].map((i) => h('i', { class: i < stars ? 'won' : '', style: `--i:${i}` })));
  stage.append(h('div', { class: 'ending' }, row));
  for (let i = 0; i < stars; i++) {
    await wait(420);
    if (view === key) play('star', i);
  }
  state.players.forEach((p) => { ui.cast?.mood(p.id, 'joy'); ui.cast?.hop(p.id); });
}

function renderGame() {
  const key = `game-${state.opened}`;
  show(key, () => buildGame(key));
  ui.cast.online(state.players);
  ui.game?.update(state.game);
  if (state.over && !ui.ended) {
    ui.ended = true;
    finale(key, state.stars);
  }
}

function onEvent(e) {
  if (e.type === 'joined') {
    const player = state.players.find((p) => p.id === e.id);
    play('wake', player?.seat * 2);
    if (view === 'bed') replay(ui.toys.get(player.plushie), 'woke');
    return;
  }
  if (e.type === 'over') return play('win');
  if (ui.game) ui.game.event(e);
  else waiting.push(e);
}

function show(name, build) {
  if (view === name) return;
  view = name;
  ui.game?.close();
  ui = {};
  stage.className = `at-${name.split('-')[0]}`;
  stage.replaceChildren();
  build();
}

function render() {
  if (!state || !join) return;
  homeButton.hidden = state.scene !== 'game';
  if (state.scene === 'game') renderGame();
  else renderBed();
}
