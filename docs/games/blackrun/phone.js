import { nameOf, plushieHead } from '../../art/plushies.js';
import { standings } from '../../shared/standings.js';
import { createTaps } from '../../shared/taps.js';
import { h, replay } from '../../shared/ui.js';
import { createRace } from './race.js';
import { createThumbs } from './thumbs.js';

const ORDINALS = ['1st', '2nd', '3rd'];
const ordinal = (place) => ORDINALS[place] ?? `${place + 1}th`;
const CHEVRON = '<svg viewBox="0 0 60 30" aria-hidden="true"><path d="M7 6L30 23L53 6" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function mount(root, { me, players, send, buzz, now, hasTV, play, tune, live }) {
  let state = null;
  let latest = 0;
  let mood = '';
  let isTucked = false;
  // Without a TV the race itself is on the phone, with its own sounds, and the thumbs lie on top of it.
  const race = hasTV ? null : createRace(root, { me, players, play, tune, live });
  const taps = hasTV ? createTaps() : null;

  const place = h('b', { class: 'br-rank brass-text' });
  const about = h('p', { class: 'br-about' });
  const face = h('span', { class: 'br-knob-face' });
  const knob = h('span', { class: 'br-knob' }, h('i', { html: CHEVRON }), face, h('i', { html: CHEVRON }));
  const pad = h('div', { class: 'br-pad', role: 'slider', 'aria-label': 'Steer' }, h('span', { class: 'br-lane' }, knob));
  const tuck = h('div', { class: 'br-tuck', role: 'button', 'aria-label': 'Tuck' }, h('span', { html: CHEVRON + CHEVRON }), h('b', {}, hasTV ? 'Tuck' : 'Hold to go faster'));
  root.append(h('div', { class: 'br-phone' }, h('div', { class: 'br-top' }, place, about), pad, tuck));

  const thumbs = createThumbs(pad, tuck, {
    // Every message carries the time at which it was sent, so that the TV can tell how late it is.
    onRide(x, isTuck) {
      latest = Math.max(latest + 1, Math.round(now()));
      send({ do: 'ride', x, tuck: isTuck, n: latest });
    },
    onShow({ x, tuck: isTuck }) {
      knob.style.left = `${50 + x * 50}%`;
      if (isTuck === isTucked) return;
      isTucked = isTuck;
      root.classList.toggle('br-tucked', isTuck);
      if (isTuck) buzz(12);
      draw();
    },
  });

  function moodNow({ phase, is, rank }) {
    const mine = is[me.seat];
    if (mine === 'down') return 'oops';
    if (mine === 'home' || phase === 'home') return rank[me.seat] === 0 ? 'joy' : 'happy';
    return isTucked ? 'think' : 'happy';
  }

  function draw() {
    if (!state) return;
    const { phase, alone, order, points, is, won, rank, isFinal } = state;
    const next = moodNow(state);
    if (next !== mood) face.innerHTML = plushieHead(me.plushie, next);
    mood = next;
    const others = players.filter((p) => is[p.seat] === 'away' && p.id !== me.id);
    const isHome = phase === 'home';
    place.textContent = alone || phase === 'gate' ? '' : ordinal(rank[me.seat] ?? order.indexOf(me.seat));
    about.textContent = alone ? `Waiting for ${others.length > 1 ? 'the others' : nameOf((others[0] ?? me).plushie)}` : isFinal ? `${points[me.seat]} points` : isHome ? `+${won[me.seat]}` : phase === 'gate' ? 'Slide to steer' : '';
    root.dataset.is = alone ? 'waiting' : phase === 'gate' ? 'gate' : isHome || is[me.seat] === 'home' ? 'home' : is[me.seat];
    root.dataset.points = points[me.seat];
  }

  const MINE = {
    crash() { buzz([90, 50, 150]); taps?.bad(); replay(pad, 'br-jolt'); },
    brush() { buzz(35); },
    bump() { buzz(20); },
    jump() { buzz(25); },
    land() { buzz(45); },
    home({ place: at }) { buzz([40, 40, 90]); taps?.good(at ? 3 : 10); },
  };

  return {
    update(next, mine) {
      const isNew = !state || state.run !== next.run || (state.phase !== 'gate' && next.phase === 'gate');
      state = next;
      race?.update(next);
      if (isNew && mine?.x !== undefined && next.phase === 'gate') thumbs.set(mine.x);
      draw();
    },
    event(e) {
      if (race?.isWrong(e)) return;
      race?.event(e);
      if (e.type === 'go') buzz(60);
      else if (e.seat === me.seat || e.other === me.seat) MINE[e.type]?.(e);
    },
    sheet() {
      const { points } = state;
      const rows = players.map((player) => ({ player, score: points[player.seat], isFirst: points[player.seat] === Math.max(...points) }));
      return h('div', { class: `br-sheet${rows.length > 4 ? ' br-sheet-many' : ''}` }, standings(rows.sort((a, b) => b.score - a.score)));
    },
    close() {
      thumbs.close();
      taps?.close();
      race?.close();
    },
  };
}
