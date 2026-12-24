import { shuffle } from '../../shared/rng.js';
import { howMany } from './weights.js';

export const ORDER = ['which', 'which', 'many', 'which', 'many', 'which', 'many'];

// How many times heavier the heavy one is, for each "which" of a game, then the answers for each "many".
// One row per round: the first ever game starts with a gimme, and later ones get closer.
const LEVELS = [
  { which: [[1000, Infinity], [3, 6.5], [2.5, 6], [2, 5]], many: [[3, 8], [5, 12], [10, 20]] },
  { which: [[2.5, 6], [2, 5], [1.7, 4], [1.5, 3]], many: [[4, 20], [10, 50], [20, 120]] },
  { which: [[2, 5], [1.7, 3.5], [1.4, 2.6], [1.25, 2.2]], many: [[5, 50], [15, 150], [40, 500]] },
];

// A baby should not be dropped on a seesaw, even a felt one.
const LEFT_OUT = new Set(['newborn-baby']);
// Other parts of the body are only ever weighed against each other.
const ORGANS = new Set(['brain', 'heart', 'liver', 'lungs', 'kidney', 'skeleton']);
const NOT_WITH_ORGANS = new Set(['chefs-knife', 'claw-hammer', 'elbow-crutch', 'wheelchair', 'toilet', 'toilet-roll', 'ten-year-old', 'adult-man']);

// Things that weigh more, or less, than they look. Those are the ones people argue about.
const HEAVIER_THAN_IT_LOOKS = new Set(['pound-coin', 'aa-battery', 'mushroom', 'soap', 'baseball', 'us-pool-ball', 'medium-potato', 'butter', 'smartphone', 'olympic-gold', 'claw-hammer', 'champagne', 'laptop', 'liver', 'brain', 'coronation-crown', 'laying-hen', 'blood', 'cat', 'badger', 'piano-accordion', 'mute-swan', 'dodo', 'curling-stone', 'beaver', 'emperor-penguin', 'toilet', 'common-seal', 'giant-panda', 'vespa', 'cast-iron-bath', 'motorbike', 'adult-pig', 'upright-piano', 'dairy-cow', 'family-car', 'hippo', 'white-rhino', 'big-ben']);
const LIGHTER_THAN_IT_LOOKS = new Set(['monarch', 'pipistrelle', 'cd', 'light-bulb', 'glasses', 'day-old-chick', 'doughnut', 'croissant', 'badminton-racket', 'bagel', 'medium-fries', 'toilet-roll', 't-shirt', 'ultimate-frisbee', 'baguette', 'headphones', 'volleyball', 'games-controller', 'heart', 'tennis-racket', 'boxing-glove', 'tawny-owl', 'violin', 'elbow-crutch', 'basketball', 'jeans', 'hedgehog', 'lungs', 'scarlet-macaw', 'trumpet', 'cricket-bat', 'wild-rabbit', 'alto-sax', 'flamingo', 'skateboard', 'greylag-goose', 'electric-guitar', 'peacock', 'bald-eagle', 'dining-chair', 'sloth', 'red-fox', 'skeleton', 'bicycle', 'empty-oil-drum', 'grey-wolf', 'tuk-tuk', 'light-aircraft', 'formula-1-car', 'giraffe', 'great-white', 'empty-a320']);

const within = (x, [from, to]) => x >= from && x <= to;
const isBody = (t) => t.kind === 'body';
const goesWithOrgans = (t) => t.kind !== 'food' && t.kind !== 'animal' && !NOT_WITH_ORGANS.has(t.id);
const decent = (a, b) => (isBody(a) && isBody(b)) || (ORGANS.has(a.id) && goesWithOrgans(b)) || (ORGANS.has(b.id) && goesWithOrgans(a));
const spread = (t) => t.high / t.low;

function suits(heavy, light, { ask, range, gimme, body }) {
  if (heavy.low <= light.high || (isBody(heavy) || isBody(light)) !== body) return false;
  if (body && !decent(heavy, light)) return false;
  if (gimme && !(heavy.kind === 'animal' && light.kind === 'animal' && heavy.kg > 400)) return false;
  const ratio = heavy.kg / light.kg;
  if (ask === 'which') return within(ratio, range);
  if (!light.counter || isBody(light) || spread(heavy) * spread(light) > 4.5) return false;
  const count = howMany(heavy.kg, light.kg);
  return within(count, range) && Math.abs(ratio / count - 1) < 0.08;
}

function choose(things, slot, rng) {
  const pairs = things.flatMap((light) => {
    const heavier = things.filter((heavy) => suits(heavy, light, slot));
    return heavier.map((heavy) => {
      const surprises = HEAVIER_THAN_IT_LOOKS.has(heavy.id) + LIGHTER_THAN_IT_LOOKS.has(light.id);
      return { heavy, light, odds: slot.ask === 'which' ? [1, 3, 9][surprises] : 1 / heavier.length };
    });
  });
  let roll = rng() * pairs.reduce((sum, p) => sum + p.odds, 0);
  return pairs.find((p) => (roll -= p.odds) < 0);
}

export function makeQuestions({ things, round, rng }) {
  const level = LEVELS[Math.min(round, LEVELS.length - 1)];
  const nth = { which: 0, many: 0 };
  const slots = ORDER.map((ask, at) => ({ ask, at, range: level[ask][nth[ask]++], gimme: round === 0 && at === 0, body: false }));
  const about = shuffle(slots.filter((s) => !s.gimme), rng)[0];
  about.body = true;

  let left = things.filter((t) => !LEFT_OUT.has(t.id));
  const questions = [];
  for (const slot of [about, ...slots.filter((s) => s !== about)]) {
    const { heavy, light } = choose(left, slot, rng);
    left = left.filter((t) => t !== heavy && t !== light);
    const big = rng() < 0.5 ? 0 : 1;
    const pair = [heavy, light].map(({ name, many, picture, kg }) => ({ name, many, picture, kg }));
    questions[slot.at] = { ask: slot.ask, things: big ? pair.reverse() : pair, big, ...(slot.ask === 'many' && { count: howMany(heavy.kg, light.kg) }) };
  }
  return questions;
}
