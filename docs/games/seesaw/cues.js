// What happens after a thing is let go, in seconds. The TV plays it out, and the logic waits just as long.
export const CUES = {
  release: 1.4, // it has landed, and the beam has been held for a moment
  safe: 3.2, // the beam has found its place, and the weight is told
  crash: 4, // everything has come down
  finish: 3.6, // the last crash of a match has been looked at
};
