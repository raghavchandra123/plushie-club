import { nameOf, plushieHead } from '../../art/plushies.js';
import { ICONS } from '../../shared/icons.js';
import { h } from '../../shared/ui.js';
import { mountHand } from './hand.js';
import { createRing } from './ring.js';
import { steer } from './steer.js';

const ARROWS = { up: 0, right: 90, down: 180, left: 270 };
const ARROW = '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 13L49 38Q50 43 45 43H15Q10 43 11 38Z" fill="currentColor" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/></svg>';

export const mount = (root, club) => (club.hasTV ? mountPad : mountHand)(root, club);

// The TV shows the game, and the phone only steers.
function mountPad(root, { me, players, send, buzz, now }) {
  let state = null;
  let latest = 0;
  let head = '';
  let timed = '';

  const cue = h('p', { class: 'ah-cue' });
  const face = h('span', { class: 'ah-face' });
  const arrows = Object.fromEntries(Object.entries(ARROWS).map(([dir, turn]) => [dir, h('i', { class: 'ah-arrow', style: `--turn:${turn}deg`, html: ARROW })]));
  const ring = createRing();
  const pad = h('div', { class: 'ah-pad' }, Object.values(arrows), face, ring.node);
  const pause = h('button', { class: 'corner-button ah-pause', type: 'button', onclick: () => send({ do: 'pause' }) });
  const reach = h('div', { class: 'ah-reach' }, pad);
  root.append(h('div', { class: 'ah-phone' }, cue, reach, pause));

  // Each direction carries a rising number, so that the TV can tell a late one from a new one.
  function go(dir) {
    latest = Math.max(latest + 1, Math.round(now()));
    send({ do: 'go', dir, n: latest });
    buzz(8);
    for (const [name, arrow] of Object.entries(arrows)) arrow.classList.toggle('on', name === dir);
  }
  const letGo = steer(reach, pad, go);

  const others = () => players.filter((p) => p.id !== me.id);
  const names = (list) => (list.length > 2 ? 'the others' : list.map((p) => nameOf(p.plushie)).join(' and '));

  function cueFor({ phase, paused, alone, down, away, brave, safe }) {
    const asleep = others().filter((p) => down[p.seat] && !away[p.seat]);
    if (alone) return `Waiting for ${names(others().filter((p) => away[p.seat]))}`;
    if (paused) return 'Paused';
    if (phase === 'ready') return 'Swipe to run';
    if (phase === 'cleared') return 'All gone!';
    if (phase === 'lost') return 'A candle goes out';
    if (phase !== 'play') return '';
    if (down[me.seat]) return `Asleep! ${others().length > 1 ? 'Somebody' : names(others())} can wake you`;
    if (brave) return 'Eat the blue ghosts!';
    if (safe[me.seat]) return 'Ghosts can’t catch you';
    return asleep.length ? `Go and wake ${names(asleep)}` : '';
  }

  // The pad turns gold while the ghosts can be eaten, and to glass while they cannot catch its owner.
  function showMode({ down, brave, safe }) {
    const mode = down[me.seat] ? null : brave ?? safe[me.seat];
    root.classList.toggle('ah-hunting', Boolean(mode && brave));
    root.classList.toggle('ah-untouchable', Boolean(mode && !brave));
    const print = JSON.stringify(mode);
    if (print === timed) return;
    timed = print;
    if (mode?.ends) ring.drain(mode.ends - now(), mode.all * 1000);
    else if (mode) ring.hold(mode.left / (mode.all * 1000));
  }

  function draw() {
    const { phase, paused, down, brave } = state;
    const isDown = down[me.seat];
    showMode(state);
    const mood = isDown ? 'sleepy' : phase === 'lost' ? 'oops' : brave || phase === 'cleared' ? 'joy' : 'happy';
    if (head !== mood) face.innerHTML = plushieHead(me.plushie, mood);
    head = mood;
    cue.textContent = cueFor(state);
    root.classList.toggle('ah-down', isDown);
    pause.innerHTML = paused ? ICONS.play : ICONS.pause;
    pause.setAttribute('aria-label', paused ? 'Go on' : 'Pause');
  }

  return {
    update(next) {
      state = next;
      draw();
    },
    event(e) {
      if (e.type === 'caught') buzz(e.seat === me.seat ? [90, 60, 160] : 60);
      else if (e.type === 'woke' && e.seat === me.seat) buzz([30, 40, 30]);
      else if (e.type === 'drink') buzz([60, 40, 60]);
      if ((e.type === 'caught' && e.seat === me.seat) || e.type === 'cleared' || e.type === 'lost') Object.values(arrows).forEach((arrow) => arrow.classList.remove('on'));
    },
    close: letGo,
  };
}
