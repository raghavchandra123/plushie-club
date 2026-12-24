// What the rules, the TV and the phones have to agree on.
import { SLACK } from './trial.js';

export const TO_WIN = 3;

const CLOSE = [0.8, 1.25];

// What happens after a thing is let go, in seconds. The TV plays it out, and the logic waits just as long.
// It lands, the beam is held for a moment, and then it swings. When it is close, it hangs just above the table first.
export function cues(lean) {
  const far = Math.abs(lean);
  const hover = far > CLOSE[0] && far < CLOSE[1];
  const release = 1.35;
  const decide = hover ? 2.75 : release;
  return { release, hover, decide, told: decide + (far > 1 + SLACK ? 2 : hover ? 0.7 : 1.7) };
}

// How long the last crash of a match is looked at.
export const FINISH = 3.6;
