import { nameOf, plushieHead } from '../../art/plushies.js';
import { ICONS } from '../../shared/icons.js';
import { h } from '../../shared/ui.js';
import { steer } from './steer.js';

const ARROWS = { up: 0, right: 90, down: 180, left: 270 };
const ARROW = '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 13L49 38Q50 43 45 43H15Q10 43 11 38Z" fill="currentColor" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/></svg>';

export function mount(root, { me, players, send, buzz, now }) {
  let state = null;
  let latest = 0;
  let head = '';

  const cue = h('p', { class: 'ah-cue' });
  const face = h('span', { class: 'ah-face' });
  const arrows = Object.fromEntries(Object.entries(ARROWS).map(([dir, turn]) => [dir, h('i', { class: 'ah-arrow', style: `--turn:${turn}deg`, html: ARROW })]));
  const pad = h('div', { class: 'ah-pad' }, Object.values(arrows), face);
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

  function cueFor({ phase, paused, alone, down, away, brave }) {
    const asleep = others().filter((p) => down[p.seat] && !away[p.seat]);
    if (alone) return `Waiting for ${names(others().filter((p) => away[p.seat]))}`;
    if (paused) return 'Paused';
    if (phase === 'ready') return 'Swipe to run';
    if (phase === 'cleared') return 'All gone!';
    if (phase === 'lost') return 'A candle goes out';
    if (phase !== 'play') return '';
    if (down[me.seat]) return `Asleep! ${others().length > 1 ? 'Somebody' : names(others())} can wake you`;
    if (asleep.length) return `Go and wake ${names(asleep)}`;
    return brave ? 'Chase the ghosts!' : '';
  }

  function draw() {
    const { phase, paused, down, brave } = state;
    const isDown = down[me.seat];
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
      else if (e.type === 'drink') buzz(40);
      if ((e.type === 'caught' && e.seat === me.seat) || e.type === 'cleared' || e.type === 'lost') Object.values(arrows).forEach((arrow) => arrow.classList.remove('on'));
    },
    close: letGo,
  };
}
