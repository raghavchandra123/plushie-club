import { LENGTH } from './hill.js';
import { AHEAD, HEADROOM, look } from './view.js';

const GATE = { ahead: 12, room: 9, over: 1.6 };
// Leaves a place for the plaque above everybody.
const FINAL = { ahead: AHEAD - 3.4, room: HEADROOM + 3.4 };
const RACE = { ahead: AHEAD, room: HEADROOM };
// Without a TV.
const OWN = { ahead: 27, seconds: 2.45, room: 15.5 };
const HOME = { ahead: 24, room: 11 };
// More than four at the lodge need all the room beside the board.
const MANY = { ahead: 29, room: 15.5, aside: 0.13 };
const BEHIND = 12;
const LAST = LENGTH - 6;

export const ease = (from, to, dt, quick) => from + (to - from) * (1 - Math.exp(-dt * quick));

// From the first to the last of those who are still under way.
export function everybody({ state: { sleds, isFinal } }, riders) {
  const here = riders.filter((_, seat) => !sleds[seat].away).map(({ me }) => me.s);
  const under = riders.filter((_, seat) => !sleds[seat].away && sleds[seat].time === null).map(({ me }) => me.s);
  return { first: Math.min(Math.max(...here, 0), LAST), last: Math.min(...(under.length ? under : [LENGTH]), LAST), ...(isFinal ? FINAL : RACE) };
}

// One's own sled, for as long as it is under way, with more of the hill ahead the faster it goes. Then those who come in after it, and the lodge.
export const only = (seat) => (game, riders) => {
  const { sled, s } = riders[seat].me;
  if (game.state.phase === 'home') return { first: LAST, last: LAST, ...(riders.length > 4 ? MANY : HOME) };
  if (sled.time !== null) return { first: LAST, last: Math.max(everybody(game, riders).last, LAST - BEHIND), ...HOME };
  const first = Math.min(s, LAST);
  return { first, last: first, room: OWN.room, ahead: Math.max(OWN.ahead, sled.v * OWN.seconds) };
};

// What is to be seen, and gently from there to what is to be seen next.
export function createCamera(choose) {
  let now = null;
  return {
    speed: 0,
    restart() { now = null; },
    aim(game, riders, dt, { width, height }) {
      const { phase, timer } = game.state;
      const { first, last, ...wide } = choose(game, riders);
      // A close look at everybody first, and then at the hill below them.
      const { room, ahead, aside = 0 } = phase === 'gate' && timer > GATE.over ? GATE : wide;
      now ??= { first, gap: 0, room, ahead, aside };
      // The picture never goes back up the hill, and changes its size gently.
      const next = Math.max(now.first, phase === 'home' ? ease(now.first, first, dt, 3) : first);
      this.speed = (next - now.first) / Math.max(dt, 1e-3);
      now.first = next;
      const gap = Math.max(0, now.first - last);
      now.gap = ease(now.gap, gap, dt, gap > now.gap ? 3.2 : 0.9);
      now.room = ease(now.room, room, dt, 3);
      now.ahead = ease(now.ahead, ahead, dt, 3);
      now.aside = ease(now.aside, aside, dt, 3);
      return look(now.first, now.first - now.gap, width, height, now.room, now.ahead, now.aside);
    },
  };
}
