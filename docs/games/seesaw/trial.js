// Plays a deal out in no time with sensible but fallible players, to see whether it makes a fair fight.
// Weights are in shares of the limit. A positive lean means that the right side is down.
export const SLACK = 1e-9;
const EYE = 0.25;
const CAUTION = 1.15;

const bell = (rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());

// A guess at a weight, give or take. A card shows whether its thing is over the limit by itself, so that much is never wrong.
export function misjudge(share, eye, rng) {
  const guess = share * Math.exp(eye * bell(rng));
  return share > 1 ? Math.min(2, Math.max(1.02, guess)) : Math.min(0.95, guess);
}

// Room left on that side, compared with what the thing seems to need. Above 1 it ought to stay up.
export const comfort = (lean, guess, side) => (1 - lean * side) / (guess * CAUTION);

// Of what ought to stay up, prefers what leaves the beam level, with a little whim. Otherwise takes the best chance.
function choose(lean, hand, rng) {
  let choice = null;
  for (const card of hand) {
    for (const side of [-1, 1]) {
      const ease = comfort(lean, card.guess, side);
      const score = ease < 1 ? ease : 2 - Math.abs(lean + side * card.guess) * 0.6 + rng() * 0.5;
      if (!choice || score > choice.score) choice = { card, side, score };
    }
  }
  return choice;
}

// Which of the hands loses, with so much room left on the beam, or null if everything stays up.
export function playOut(start, hands, turn, room, rng) {
  let lean = start;
  for (let left = room, seat = turn; left && hands[seat].length; left--, seat = (seat + 1) % hands.length) {
    const { card, side } = choose(lean, hands[seat], rng);
    hands[seat].splice(hands[seat].indexOf(card), 1);
    lean += side * card.share;
    if (Math.abs(lean) > 1 + SLACK) return seat;
  }
  return null;
}

// Each hand's share of the rounds that somebody loses, and how often nobody does. The first hand starts.
export function tryOut(hands, room, times, rng) {
  const lost = hands.map(() => 0);
  for (let i = 0; i < times; i++) {
    const loser = playOut(0, hands.map((hand) => hand.map((share) => ({ share, guess: misjudge(share, EYE, rng) }))), 0, room, rng);
    if (loser !== null) lost[loser]++;
  }
  const played = lost.reduce((a, b) => a + b, 0);
  return { lost: lost.map((n) => (played ? n / played : 0)), draws: 1 - played / times };
}
