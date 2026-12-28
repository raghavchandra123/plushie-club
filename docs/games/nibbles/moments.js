export const URGENT = 10;
const WARM = 30;

// What a moment of the game sounds like.
export const soundsOf = ({ type, points, ids }) => ({
  start: [['yes']],
  stop: [['thump']],
  ate: [['eat', points], ['land', ids?.length]],
  found: [['eat', 1]],
})[type] ?? [];

// What the kitchen sounds like while the time goes by, the same on the TV and on a phone without one.
export function createKitchen({ play, tune }) {
  let heard = '';
  let last = '';

  // The tune warms up as the time runs out, and the lounge has its own again when nobody races.
  function setTune({ phase, ends }, seconds) {
    const isQuiet = ends === null || phase === 'over';
    const heat = phase === 'ready' ? 0 : seconds <= URGENT ? 3 : seconds <= WARM ? 2 : 1;
    const wanted = isQuiet ? ['lounge'] : ['nibbles', heat];
    if (heard === wanted.join()) return;
    heard = wanted.join();
    tune(...wanted);
  }

  return {
    // Says what beats in this second: the count before the start, the clock near the end, or nothing.
    hear(state, seconds) {
      setTune(state, seconds);
      const { phase, ends } = state;
      const second = phase + seconds;
      if (ends === null || second === last) return null;
      last = second;
      if (phase === 'ready' && seconds <= 3) {
        play('pluck', 6 - seconds * 2);
        return 'count';
      }
      if (phase !== 'play' || !seconds || seconds > URGENT) return null;
      play('chip');
      return 'clock';
    },
  };
}
