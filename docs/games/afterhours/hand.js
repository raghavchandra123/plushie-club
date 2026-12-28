import { plushieHead } from '../../art/plushies.js';
import { ICONS } from '../../shared/icons.js';
import { standings } from '../../shared/standings.js';
import { h, replay } from '../../shared/ui.js';
import { createFloor } from './floor.js';
import { SAFE } from './logic.js';
import { WIDE } from './maze.js';
import { rulesFor } from './nights.js';
import { createRing } from './ring.js';
import { swipes } from './steer.js';

// So few can be told what to do about a plushie that sleeps without the maze filling up with words.
const FEW = 4;
// This close to an edge, in tiles, there is no room for what stands above a plushie.
const EDGE = 3;
const ARROW = '<svg viewBox="0 0 40 30" aria-hidden="true"><path d="M20 25L5 6H35Z" stroke-width="5" stroke-linejoin="round"/></svg>';
const FINGER = '<svg viewBox="0 0 60 76" aria-hidden="true"><path d="M20 44V13a6.5 6.5 0 0 1 13 0V34L46 37Q54 39 53 47L50 62Q48 72 38 72H28Q21 72 17 66L6 49Q3 44 8 41T17 43Z" fill="#fffaf0" stroke="#1d1b20" stroke-width="3.4" stroke-linejoin="round"/></svg>';
const CHEVRON = '<svg viewBox="0 0 40 24" aria-hidden="true"><path d="M5 19L20 5L35 19" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// The whole game on a phone that is held sideways, for when there is no TV.
export function mountHand(root, { me, players, send, buzz, now, play, tune, live }) {
  let latest = 0;
  let state = null;
  let head = '';
  let points = null;

  const floor = createFloor(root, { players, play, tune, live, onDraw, isPhone: true });
  const face = h('span');
  const ring = createRing();
  const score = h('b', {}, '0');
  const night = h('small');
  const pause = h('button', { class: 'corner-button', type: 'button', onclick: () => send({ do: 'pause' }) });
  const hint = h('div', { class: 'ah-hint' }, [0, 90, 180, 270].map((turn) => h('i', { style: `--turn:${turn}deg`, html: CHEVRON })), h('span', { html: FINGER }));
  const tip = h('p', { class: 'ah-tip' }, 'Eat it all. Mind the ghosts.');

  const mine = floor.toys[me.seat];
  mine.classList.add('mine');
  mine.append(h('q', { class: 'ah-here', html: ARROW }));
  if (players.length <= FEW) floor.toys.forEach((toy) => toy.append(h('q', { class: 'ah-call' }, 'Wake me!')));
  floor.maze.append(tip, hint);
  root.classList.add('ah-hand');
  root.append(
    floor.night,
    h('div', { class: 'ah-side' }, h('div', { class: 'ah-me' }, face, ring.node), score, floor.candles),
    floor.maze,
    h('div', { class: 'ah-side ah-side-right' }, pause, floor.clock, night),
    floor.dawn,
  );

  // Each direction carries the moment at which it was made. From then on this phone shows it, and the host catches up with that.
  const upright = matchMedia('(orientation: portrait)');
  const letGo = swipes(root, (dir) => {
    latest = Math.max(latest + 1, Math.round(now()));
    send({ do: 'go', dir, n: latest, shown: true });
    buzz(8);
    hint.hidden = true;
  }, () => upright.matches);

  function onDraw({ state: { level, room, brave, toys } }) {
    const toy = toys[me.seat];
    const isUp = !toy.down && !toy.away;
    root.dataset.mode = !isUp ? '' : brave ? 'brave' : toy.safe ? 'safe' : '';
    if (isUp && (brave || toy.safe)) ring.set(brave ? brave / rulesFor(level, room, players.length).brave : toy.safe / SAFE);
    toys.forEach(({ x, y }, seat) => {
      const { classList } = floor.toys[seat];
      classList.toggle('high', y < EDGE);
      classList.toggle('far-left', x < EDGE);
      classList.toggle('far-right', x > WIDE - 1 - EDGE);
    });
    if (toy.points !== points) score.textContent = toy.points.toLocaleString('en-GB');
    points = toy.points;
  }

  const MOMENTS = {
    caught({ seat }) { buzz(seat === me.seat ? [90, 60, 160] : 60); },
    woke({ seat }) { if (seat === me.seat) buzz([30, 40, 30]); },
    drink() { buzz([60, 40, 60]); },
    lost() { replay(floor.candles, 'ah-jolt'); },
  };

  return {
    update(next) {
      state = next;
      const { level, room, phase, paused, down, brave } = state;
      floor.update(state);
      root.dataset.phase = phase;
      const mood = down[me.seat] ? 'sleepy' : phase === 'lost' ? 'oops' : brave || phase === 'cleared' ? 'joy' : 'happy';
      if (head !== mood) face.innerHTML = plushieHead(me.plushie, mood);
      head = mood;
      night.textContent = `Night ${level + 1}`;
      tip.hidden = level > 0 || room > 0 || phase !== 'ready' || paused;
      pause.innerHTML = paused ? ICONS.play : ICONS.pause;
      pause.setAttribute('aria-label', paused ? 'Go on' : 'Pause');
    },
    event(e) {
      floor.event(e);
      MOMENTS[e.type]?.(e);
    },
    sheet() {
      const most = Math.max(...state.eaten);
      const rows = players.map((player, seat) => ({ player, score: state.eaten[seat].toLocaleString('en-GB'), isFirst: state.eaten[seat] === most }));
      return standings(rows.sort((a, b) => state.eaten[b.player.seat] - state.eaten[a.player.seat]));
    },
    close() {
      floor.close();
      letGo();
    },
  };
}
