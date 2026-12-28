const URGENT = 10;

export const FLIGHT_MS = 560;

// What a moment of the race sounds like. A throw has several, see below.
export const soundOf = ({ type, by }, players) => ({
  go: ['yes'],
  fill: ['crumb', players.findIndex((p) => p.id === by)],
  wrong: ['no'],
  flag: ['cheers'],
  gold: ['wake', 6],
  'gold-won': ['cheers'],
  gift: ['wake', 2],
  finish: ['yes'],
  lastcall: ['trap'],
  react: ['pop'],
})[type];

// The seconds before the start and the last ten. It gives the number to show before the start, and whether a second
// that can be heard has just begun.
export function createTicker(play) {
  let last = null;
  return ({ phase, isPaused, startsAt, deadline }, now) => {
    const start = phase === 'countdown' && !isPaused ? Math.min(3, Math.max(1, Math.ceil((startsAt - now) / 1000))) : 0;
    const seconds = deadline === null ? 0 : Math.max(0, Math.ceil((deadline - now) / 1000));
    const beat = start ? 'start' : seconds && seconds <= URGENT ? 'end' : null;
    const second = beat && `${beat} ${start || seconds}`;
    if (second === last) return { start, beat: null };
    last = second;
    if (beat === 'start') play('pluck', 6 - start * 2);
    if (beat === 'end') play('chip');
    return { start, beat };
  };
}

// A throw goes over, perhaps against a mirror and back, and then it hits somebody.
export async function playThrow({ from, target, to, item, bounced, landed }, { play, isOpen, fly, mirror, hit }) {
  play('whoosh');
  await fly(from, target, item);
  if (!isOpen()) return;
  if (bounced) {
    play('chip');
    mirror(target);
    if (to === from) await fly(target, from, item);
    if (!isOpen()) return;
  }
  if (!landed) return;
  play('thump');
  hit(to);
}
