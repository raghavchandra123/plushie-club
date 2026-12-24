import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { closeness, howMany, sayWeight } from '../docs/games/seesaw/weights.js';
import { Game } from '../docs/games/seesaw/logic.js';
import { ORDER, makeQuestions } from '../docs/games/seesaw/questions.js';
import { MARKS, placeOf } from '../docs/games/seesaw/tape.js';
import { mulberry32 } from '../docs/shared/rng.js';
import { THINGS } from '../docs/games/seesaw/things.js';

const byName = new Map(THINGS.map((t) => [t.name, t]));
const eachGame = (rounds, seeds, look) => {
  for (const round of rounds) for (let seed = 0; seed < seeds; seed++) look(makeQuestions({ things: THINGS, round, rng: mulberry32(seed * 31 + round) }), round);
};
const heavyLight = ({ things: [a, b] }) => (a.kg > b.kg ? [a, b] : [b, a]).map((t) => byName.get(t.name));

test('weights are written the way people say them', () => {
  const said = {
    0.0000022: '2.2 mg', 0.00005: '0.05 g', 0.0003: '0.3 g', 0.0045: '4.5 g', 0.0584: '58 g', 0.32: '320 g', 0.999: '1 kg', 1: '1 kg', 4.5: '4.5 kg', 7.26: '7.3 kg', 24: '24 kg', 218: '220 kg', 998: '1 tonne', 1000: '1 tonne', 1.45: '1.5 kg', 1450: '1.5 tonnes', 6000: '6 tonnes', 12_500: '13 tonnes', 140_000: '140 tonnes',
  };
  for (const [kg, words] of Object.entries(said)) assert.equal(sayWeight(Number(kg)), words);
});

test('how many is worked out from the weights people are shown', () => {
  assert.equal(howMany(220, 4.5), 49);
  assert.equal(howMany(6000, 4.5), 1300);
  assert.equal(howMany(1450, 4.5), 330);
  assert.equal(howMany(24, 4.5), 5);
  assert.equal(howMany(1.4, 0.058), 24);
  assert.equal(howMany(90, 4.5), 20);
});

test('closeness goes by ratio, the same both ways, and the edges count', () => {
  const grade = { 3: [[50, 40], [50, 50], [40, 50], [4, 5]], 2: [[50, 39], [50, 80], [10, 16], [16, 10]], 1: [[50, 31], [50, 81], [50, 125], [50, 20]], 0: [[50, 126], [50, 19], [3, 1000], [500, 1]] };
  for (const [points, pairs] of Object.entries(grade)) for (const [truth, guess] of pairs) assert.equal(closeness(guess, truth), Number(points), `${guess} for ${truth}`);
});

test('a game is seven questions, and nothing turns up twice', () => {
  eachGame([0, 1, 2, 5], 60, (questions) => {
    assert.equal(questions.map((q) => q.ask).join(), ORDER.join());
    const names = questions.flatMap((q) => q.things.map((t) => t.name));
    assert.equal(new Set(names).size, 14);
  });
});

test('which is heavier can never be argued with', () => {
  eachGame([0, 1, 2, 5], 60, (questions) => {
    for (const q of questions.filter((x) => x.ask === 'which')) {
      const [heavy, light] = heavyLight(q);
      assert.ok(heavy.low > light.high, `${heavy.name} and ${light.name}`);
      assert.equal(q.big, q.things.findIndex((t) => t.name === heavy.name));
    }
  });
});

test('the very first question is a gimme, and later ones make people think', () => {
  eachGame([0, 1, 3], 80, (questions, round) => {
    questions.filter((q) => q.ask === 'which').forEach((q, i) => {
      const [heavy, light] = heavyLight(q);
      const ratio = heavy.kg / light.kg;
      if (round === 0 && i === 0) {
        assert.ok(ratio >= 1000, `${heavy.name} and ${light.name}`);
        assert.equal(`${heavy.kind} ${light.kind}`, 'animal animal');
      } else assert.ok(ratio >= 1.25 && ratio <= 6.5, `${heavy.name} and ${light.name}: ${ratio}`);
    });
  });
});

test('the heavy one is as often on the left as on the right', () => {
  const sides = { which: [0, 0], many: [0, 0] };
  eachGame([1], 200, (questions) => questions.forEach((q) => { sides[q.ask][q.big]++; }));
  for (const [left, right] of Object.values(sides)) assert.ok(left / (left + right) > 0.4 && left / (left + right) < 0.6, `${left} to ${right}`);
});

test('how many: something fun to pile up against something heavier, with an answer in reach', () => {
  eachGame([0, 1, 2, 5], 60, (questions, round) => {
    for (const q of questions.filter((x) => x.ask === 'many')) {
      const [heavy, light] = heavyLight(q);
      assert.ok(light.counter && light.kind !== 'body', light.name);
      assert.ok(heavy.low > light.high);
      assert.equal(q.count, howMany(heavy.kg, light.kg));
      assert.ok(q.count >= 3 && q.count <= (round === 0 ? 20 : 500), `${q.count}`);
    }
  });
});

test('babies are left out, and people are never piled up', () => {
  eachGame([0, 1, 2], 60, (questions) => questions.forEach((q) => {
    q.things.forEach((t) => assert.doesNotMatch(t.name, /baby/i));
    if (q.ask === 'many') assert.doesNotMatch(q.things[1 - q.big].name, /man|year-old/i);
  }));
});

test('every name in the lists of odd ones is a real thing', async () => {
  const source = await readFile(new URL('../docs/games/seesaw/questions.js', import.meta.url), 'utf8');
  const listed = [...source.matchAll(/new Set\(\[(.*?)\]\)/g)].flatMap(([, list]) => list.match(/[\w-]+/g));
  const known = new Set(THINGS.map((t) => t.id));
  assert.equal(listed.filter((id) => !known.has(id)).join(), '');
});

test('one question in every game is about the body, and never next to food', () => {
  eachGame([0, 1, 2, 5], 60, (questions) => {
    const about = questions.filter((q) => heavyLight(q).some((t) => t.kind === 'body'));
    assert.equal(about.length, 1);
    assert.ok(heavyLight(about[0]).every((t) => t.kind !== 'food' && t.kind !== 'animal' && !/knife|hammer|crutch|wheelchair|toilet/i.test(t.name)));
  });
});

const [ANN, BOB] = ['ann', 'bob'];
const make = (seed = 1, round = 0) => new Game({ players: [ANN, BOB], round, first: 0, rng: mulberry32(seed) });
const answer = (game, id, value, at = game.at) => game.act(id, { do: 'answer', at, value });
const next = (game, id = ANN) => game.act(id, { do: 'next', at: game.at });
const asked = (game) => game.questions[game.at];
let clock = 1_000_000;
const settle = (game) => { game.tick(clock); game.tick(clock += 60_000); };

// Plays one question: each person's answer comes from choose(question, seat).
function play(game, choose) {
  const question = asked(game);
  [ANN, BOB].forEach((id, seat) => answer(game, id, choose(question, seat)));
  settle(game);
  const { truth } = game.publicState();
  next(game);
  return truth;
}
const perfect = (q) => (q.ask === 'which' ? q.big : q.count);
const hopeless = (q) => (q.ask === 'which' ? 1 - q.big : 1000);

test('the answer is shown once both people have locked in, and then either of them moves on', () => {
  const game = make();
  assert.equal(game.publicState().phase, 'ask');
  answer(game, ANN, 0);
  assert.equal(game.publicState().phase, 'ask');
  assert.deepEqual(game.publicState().locked, [true, false]);
  answer(game, BOB, 1);
  assert.equal(game.publicState().phase, 'tip');
  next(game);
  assert.equal(game.at, 0);
  game.tick(clock);
  game.tick(clock + 1000);
  assert.equal(game.publicState().phase, 'tip');
  game.tick(clock + 60_000);
  assert.equal(game.publicState().phase, 'told');
  next(game, BOB);
  assert.equal(game.publicState().phase, 'ask');
  assert.equal(game.at, 1);
  assert.deepEqual(game.publicState().locked, [false, false]);
});

test('both people tapping the tick at once moves on by one', () => {
  const game = make();
  [ANN, BOB].forEach((id) => answer(game, id, 0));
  settle(game);
  game.act(ANN, { do: 'next', at: 0 });
  game.act(BOB, { do: 'next', at: 0 });
  assert.equal(game.at, 1);
});

test('nobody can see an answer, or the weights, before both are in', () => {
  const game = make(3);
  for (let i = 0; i < 7; i++) {
    const before = JSON.stringify({ ...game.publicState(), locked: 0 });
    const events = game.events.length;
    answer(game, ANN, asked(game).ask === 'which' ? 1 : 437);
    const state = game.publicState();
    assert.equal(JSON.stringify({ ...state, locked: 0 }), before);
    assert.equal(state.truth, null);
    assert.equal(JSON.stringify(state).includes('kg'), false);
    assert.equal(JSON.stringify(state).includes('count'), false);
    assert.equal(JSON.stringify(game.events.slice(events)), JSON.stringify([{ type: 'locked', by: ANN }]));
    assert.deepEqual(game.privateState(BOB), { at: i, answer: null });
    assert.deepEqual(game.privateState(ANN), { at: i, answer: asked(game).ask === 'which' ? 1 : 437 });
    answer(game, BOB, asked(game).ask === 'which' ? 0 : 5);
    settle(game);
    next(game);
  }
});

test('an answer can be changed or taken back until the other one is in, and nobody else is told', () => {
  const game = make();
  answer(game, ANN, 0);
  answer(game, ANN, 1);
  assert.equal(game.privateState(ANN).answer, 1);
  assert.equal(game.events.length, 1);
  answer(game, ANN, null);
  assert.deepEqual(game.publicState().locked, [false, false]);
  answer(game, BOB, 0);
  assert.equal(game.publicState().phase, 'ask');
  answer(game, ANN, 1);
  assert.equal(game.publicState().phase, 'tip');
  answer(game, ANN, 0);
  assert.deepEqual(game.publicState().truth.answers, [1, 0]);
});

test('anything odd is ignored', () => {
  const game = make();
  const odd = [2, -1, 0.5, '0', true, NaN, {}, [], undefined];
  for (const value of odd) answer(game, ANN, value);
  answer(game, 'stranger', 0);
  answer(game, ANN, 0, 1);
  for (const msg of [{}, { do: 'answer' }, { do: '__proto__', at: 0 }, { do: 'next', at: 0 }, { do: 7, at: 0 }]) game.act(ANN, msg);
  assert.deepEqual(game.publicState().locked, [false, false]);
  play(game, perfect);
  play(game, perfect);
  for (const value of [...odd, 0, 1001, 1e9]) if (value !== 2) answer(game, ANN, value);
  assert.deepEqual(game.publicState().locked, [false, false]);
  answer(game, ANN, 1000);
  assert.deepEqual(game.publicState().locked, [true, false]);
});

test('how many goes by the ordinary average of the two numbers', () => {
  const game = make();
  play(game, perfect);
  play(game, perfect);
  const { count } = asked(game);
  const truth = play(game, (q, seat) => (seat ? 1 : 2 * count - 1));
  assert.deepEqual(truth.answers, [2 * count - 1, 1]);
  assert.equal(truth.average, count);
  assert.equal(truth.gained, 3);
  play(game, perfect);
  assert.equal(play(game, (q, seat) => 10 + seat).average, 11);
});

test('points: one each for which, up to three together for how many', () => {
  const game = make();
  assert.equal(play(game, perfect).gained, 2);
  assert.equal(play(game, (q, seat) => (seat ? q.big : 1 - q.big)).gained, 1);
  assert.equal(game.publicState().points, 3);
  assert.equal(play(game, perfect).gained, 3);
  assert.equal(play(game, hopeless).gained, 0);
  assert.equal(play(game, hopeless).gained, 0);
  assert.equal(game.publicState().points, 6);
});

test('the truth comes with weights that match the sum', () => {
  const game = make(9, 2);
  for (let i = 0; i < 7; i++) {
    const { ask, big, things } = asked(game);
    const truth = play(game, perfect);
    assert.deepEqual(truth.weights, things.map((t) => sayWeight(t.kg)));
    assert.equal(truth.big, big);
    if (ask === 'many') assert.equal(truth.count, howMany(things[big].kg, things[1 - big].kg));
  }
});

const finish = (choose, seed, round) => {
  const game = make(seed, round);
  while (!game.over) play(game, choose);
  return game;
};

test('a game ends after the seventh question, with stars', () => {
  const best = finish(perfect);
  assert.equal(best.publicState().phase, 'over');
  assert.equal(best.points, 17);
  assert.equal(best.stars, 3);
  const worst = finish(hopeless);
  assert.equal(worst.points, 0);
  assert.equal(worst.stars, 1);
});

test('the stars feel fair', () => {
  // Everyone misjudges each thing by some factor: partly the same way as their partner, partly their own way.
  const stars = (together, alone) => {
    const rng = mulberry32(5);
    const normal = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
    const tally = [0, 0, 0, 0];
    for (let seed = 0; seed < 60; seed++) {
      let shared;
      const guess = (q, seat) => {
        if (seat === 0) shared = q.things.map(() => normal() * together);
        const [left, right] = q.things.map((t, i) => t.kg * Math.exp(shared[i] + normal() * alone));
        if (q.ask === 'which') return Number(right > left);
        return Math.min(1000, Math.max(1, Math.round(q.big ? right / left : left / right)));
      };
      tally[finish(guess, seed, seed % 3).stars]++;
    }
    return tally.map((n) => n / 60);
  };
  const [good, typical, lost] = [[0.2, 0.2], [0.4, 0.35], [1, 0.9]].map((skill) => stars(...skill));
  assert.ok(good[3] > 0.7, `${good}`);
  assert.ok(typical[2] > 0.3 && typical[3] > 0.25 && typical[1] < 0.15, `${typical}`);
  assert.ok(lost[1] > 0.25 && lost[3] < 0.1, `${lost}`);
});

test('a game carries on from where it was saved', () => {
  const game = make(4, 1);
  play(game, perfect);
  play(game, hopeless);
  answer(game, BOB, 48);
  const again = Game.load(JSON.parse(JSON.stringify(game.save())), { rng: Math.random });
  assert.equal(JSON.stringify(again.publicState()), JSON.stringify(game.publicState()));
  assert.equal(again.privateState(BOB).answer, 48);
  answer(again, ANN, 48);
  assert.equal(again.publicState().phase, 'tip');
  const later = Game.load(JSON.parse(JSON.stringify(again.save())), { rng: Math.random });
  settle(later);
  assert.equal(later.publicState().phase, 'told');
  next(later);
  assert.equal(later.at, 3);
});

test('the tape goes from 1 to 1000, with every fifth mark a round number', () => {
  assert.deepEqual([MARKS[0], MARKS.at(-1), MARKS.length], [1, 1000, 150]);
  assert.deepEqual(MARKS.slice(0, 50), Array.from({ length: 50 }, (_, i) => i + 1));
  MARKS.filter((_, i) => i % 5 === 4).forEach((n) => assert.equal(n % 5, 0));
  assert.deepEqual([60, 100, 200, 500].filter((n) => MARKS.indexOf(n) % 5 !== 4), []);
});

test('a number between two marks sits part of the way along', () => {
  assert.equal(placeOf(1), 0);
  assert.equal(placeOf(48), 47);
  assert.equal(placeOf(51), 49.5);
  assert.equal(MARKS[placeOf(1000)], 1000);
});
