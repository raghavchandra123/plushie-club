import { DEAL_MS, TOLD_MS } from './logic.js';
import { HIGHEST, LOWEST, TILES } from './sums.js';

export const URGENT_MS = 10_000;
const FLIP_FROM = 300;
const FLIP_EACH = 340;
const SPIN_FROM = FLIP_FROM + TILES * FLIP_EACH + 150;
const SPIN_MS = 1300;
const SPIN_EACH = 70;
const TELL_FROM = 500;

// What a moment of the game sounds like.
export const soundOf = ({ type }) => ({ start: 'chip', found: 'cheers', stop: 'gong' })[type];

// The clock's own tune while it runs, and the lounge's otherwise.
export function createTune(tune) {
  let heard = '';
  return ({ phase, ends }, ms) => {
    const wanted = phase === 'count' && ends !== null ? ['figures', ms <= URGENT_MS ? 2 : 1] : ['lounge', 1];
    if (heard === wanted.join()) return;
    heard = wanted.join();
    tune(...wanted);
  };
}

// Whoever comes when a round is well on its way sees it as it is by then. Only the deal waits for them a moment.
export const isUnderWay = ({ phase, ends }, now) => phase !== 'deal' || (ends !== null && ends - now < DEAL_MS - 1000);

// The tiles are turned over one by one, and then the clock looks for a number.
export function playDeal({ timers, play, turn, spin, land }) {
  for (let i = 0; i < TILES; i++) timers.after(FLIP_FROM + i * FLIP_EACH, () => { turn(i); play('card'); });
  for (let ms = 0; ms < SPIN_MS; ms += SPIN_EACH) timers.after(SPIN_FROM + ms, () => { spin(LOWEST + Math.floor(Math.random() * (HIGHEST - LOWEST + 1))); play('crumb', ms / SPIN_EACH); });
  timers.after(SPIN_FROM + SPIN_MS, () => { land(); play('yes'); });
}

// From whoever was furthest away to the closest.
export const tellingOrder = (answers) => [...answers.keys()].sort((a, b) => (answers[b].away ?? Number.MAX_VALUE) - (answers[a].away ?? Number.MAX_VALUE));

// What everybody made, one after the other. The points come after that, at TOLD_MS.
export function playTelling(answers, { timers, play, answer }) {
  const each = (TOLD_MS - TELL_FROM - 500) / answers.length;
  tellingOrder(answers).forEach((seat, i) => timers.after(TELL_FROM + i * each, () => {
    answer(seat);
    play('pluck', 2 + Math.round((i * 8) / answers.length));
  }));
}
