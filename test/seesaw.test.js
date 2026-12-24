import test from 'node:test';
import assert from 'node:assert/strict';
import { PATIENCE, chipsFor } from '../docs/games/seesaw/cues.js';
import { MOST_DRAWS, TABLES, deal, route, sizesFor } from '../docs/games/seesaw/deal.js';
import { Game } from '../docs/games/seesaw/logic.js';
import { THINGS } from '../docs/games/seesaw/things.js';
import { tryOut } from '../docs/games/seesaw/trial.js';
import { onTag, say, unitFor } from '../docs/games/seesaw/weights.js';
import { mulberry32, shuffle } from '../docs/shared/rng.js';

const [ANN, BOB] = ['ann', 'bob'];
const [LEFT, RIGHT] = [0, 1];
const byId = new Map(THINGS.map((t) => [t.id, t]));
const thing = (kg, i = 0) => ({ id: `t${kg}-${i}`, name: `Thing of ${kg}, number ${i}`, picture: 'cat', kg });
const hand = (...weights) => weights.map(thing);
const make = ({ seed = 1, first = 0, keepsake = null } = {}) => new Game({ players: [ANN, BOB], plushies: ['henry', 'peter'], round: 0, first, rng: mulberry32(seed), keepsake });
const EVERYONE = ['ann', 'bob', 'cat', 'dan', 'eve', 'fay', 'gus', 'hal'];
const PLUSHIES = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];
const party = (count, { seed = 1, first = 0, keepsake = null } = {}) => new Game({ players: EVERYONE.slice(0, count), plushies: PLUSHIES.slice(0, count), round: 0, first, rng: mulberry32(seed), keepsake });
const copy = (game) => Game.load(JSON.parse(JSON.stringify(game.save())), { rng: mulberry32(9) });
// A game in which both hands and the limit are known.
const rig = (limit, ann, bob, options) => {
  const saved = make(options).save();
  return Game.load({ ...saved, limit, hands: [hand(...ann), hand(...bob)] }, { rng: mulberry32(5) });
};
let clock = 1_000_000;
const settle = (game, here = game.save().players) => { game.tick(clock += 1000, here); game.tick(clock += 60_000, here); };
const seen = (game) => game.publicState();
const mine = (game, id) => game.privateState(id).hand;
const put = (game, id, card, side) => game.act(id, { do: 'place', at: game.publicState().at, card, side });
function place(game, id, kg, side) {
  put(game, id, game.save().hands[EVERYONE.indexOf(id)].find((t) => t.kg === kg).id, side);
  settle(game);
}
const next = (game, id = ANN) => game.act(id, { do: 'next', at: game.publicState().at });

// Whoever has the turn puts everything on until something crashes or the hands are empty.
function finishRound(game, { crash }) {
  while (seen(game).phase === 'move') {
    const { turn, lean } = seen(game);
    const { hands, limit } = game.save();
    const options = hands[turn].flatMap((t) => [LEFT, RIGHT].map((side) => ({ t, side, after: Math.abs(lean + ((side ? 1 : -1) * t.kg) / limit) })));
    options.sort((a, b) => (crash ? b.after - a.after : a.after - b.after));
    put(game, EVERYONE[turn], options[0].t.id, options[0].side);
    settle(game);
  }
}

test('weights are written in two figures, and in one unit all round', () => {
  assert.equal(onTag(0.0584), 0.058);
  assert.equal(onTag(1.45), 1.5);
  assert.equal(onTag(13_700), 14_000);
  assert.equal([0.05, 0.9, 1.2, 2, 60, 600].map(unitFor).join(' '), 'g g g kg kg kg');
  assert.equal(say(0.0088, 'g'), '8.8 g');
  assert.equal(say(1.6, 'g'), '1,600 g');
  assert.equal(say(0.42, 'kg'), '0.42 kg');
  assert.equal(say(1000, 'kg'), '1,000 kg');
  assert.equal(say(0.1 + 0.2, 'kg'), '0.3 kg');
  assert.equal(say(1, 'g'), '1,000 g');
});

test('a round starts with an empty, level beam and five secret cards each', () => {
  const game = make();
  const state = seen(game);
  assert.equal(state.phase, 'move');
  assert.equal(state.lean, 0);
  assert.deepEqual(state.sides, [[], []]);
  assert.deepEqual(state.chips, [3, 3]);
  assert.deepEqual(state.backs.map((b) => b.length), [5, 5]);
  assert.equal(mine(game, ANN).length, 5);
  assert.equal(mine(game, BOB).length, 5);
  assert.match(state.limit, /^[\d,.]+ (g|kg)$/);
  assert.equal(seen(make({ first: 0 })).turn, 0);
  assert.equal(seen(make({ first: 1 })).turn, 1);
});

test('players take turns to put one thing on, and the beam leans by the true difference', () => {
  const game = rig(10, [5, 2, 4, 6, 12], [3, 1, 7, 8, 13]);
  put(game, ANN, 't5-0', LEFT);
  assert.equal(seen(game).phase, 'fall');
  assert.equal(seen(game).lean, -0.5);
  assert.equal(seen(game).sides[LEFT][0].weight, null);
  assert.equal(mine(game, ANN).length, 4);
  settle(game);
  assert.equal(seen(game).phase, 'move');
  assert.equal(seen(game).turn, 1);
  assert.equal(seen(game).sides[LEFT][0].weight, '5 kg');
  place(game, BOB, 7, RIGHT);
  assert.deepEqual(seen(game).sides.map(([t]) => t.isLast), [false, true]);
  assert.ok(Math.abs(seen(game).lean - 0.2) < 1e-9);
  assert.equal(seen(game).turn, 0);
  place(game, ANN, 12, LEFT);
  assert.ok(Math.abs(seen(game).lean + 1) < 1e-9);
  assert.equal(seen(game).phase, 'move');
  assert.deepEqual(seen(game).sides.map((side) => side.map((t) => t.weight)), [['5 kg', '12 kg'], ['7 kg']]);
});

test('the limit itself is safe, on both sides, whatever the computer makes of the sum', () => {
  for (const side of [LEFT, RIGHT]) {
    const game = rig(0.3, [0.1, 0.05, 0.2, 0.4, 0.5], [0.2, 0.05, 0.15, 0.4, 0.5]);
    place(game, ANN, 0.1, side);
    place(game, BOB, 0.2, side);
    assert.equal(seen(game).phase, 'move');
    assert.ok(Math.abs(Math.abs(seen(game).lean) - 1) < 1e-9);
  }
});

test('a hair over the limit crashes, and whoever put it on loses a chip', () => {
  for (const side of [LEFT, RIGHT]) {
    const game = rig(10, [6, 2, 4, 6.5, 12], [4.1, 1, 7, 8, 13]);
    place(game, ANN, 6, side);
    put(game, BOB, 't4.1-0', side);
    assert.equal(seen(game).phase, 'fall');
    assert.deepEqual(seen(game).chips, [3, 3]);
    assert.equal(seen(game).crash, null);
    settle(game);
    const { phase, turn, chips, crash } = seen(game);
    assert.equal(phase, 'crash');
    assert.deepEqual(chips, [3, 2]);
    assert.deepEqual({ turn, side: crash.side, weight: crash.weight, over: crash.over }, { turn: 1, side, weight: '4.1 kg', over: '0.1 kg' });
  }
});

test('a thing that is too heavy for a level beam can go on one that leans the other way', () => {
  const game = rig(10, [8, 2, 4, 6, 12], [15, 1, 7, 8, 13]);
  place(game, ANN, 8, LEFT);
  place(game, BOB, 15, RIGHT);
  assert.equal(seen(game).phase, 'move');
  assert.ok(Math.abs(seen(game).lean - 0.7) < 1e-9);
});

test('a round with everything on the beam and nothing on the ground is a draw', () => {
  const game = rig(10, [1, 2, 3, 4, 5], [1, 2, 3, 4, 5]);
  finishRound(game, { crash: false });
  assert.equal(seen(game).phase, 'draw');
  assert.deepEqual(seen(game).chips, [3, 3]);
  assert.equal(seen(game).sides.flat().length, 10);
  next(game, BOB);
  assert.equal(seen(game).phase, 'move');
  assert.deepEqual(seen(game).sides, [[], []]);
});

test('who starts goes back and forth, after a draw too', () => {
  for (const first of [0, 1]) {
    const game = make({ first });
    const starts = [];
    while (!game.over) {
      starts.push(seen(game).turn);
      if (starts.length === 2) {
        const saved = game.save();
        Object.assign(game, Game.load({ ...saved, limit: 10, hands: [hand(1, 2, 3, 4, 5), hand(1, 2, 3, 4, 5)] }, { rng: mulberry32(3) }));
        finishRound(game, { crash: false });
        assert.equal(seen(game).phase, 'draw');
      } else finishRound(game, { crash: true });
      next(game);
      settle(game);
    }
    assert.ok(starts.length >= 4);
    starts.forEach((turn, i) => assert.equal(turn, (first + i) % 2));
  }
});

// Plays rounds until somebody has three, with these players losing them.
function playMatch(game, losers) {
  for (const loser of losers) {
    const starter = seen(game).turn;
    const [ann, bob] = [0, 1].map((seat) => (seat === loser ? hand(11, 12, 13, 14, 15) : hand(1, 2, 3, 4, 5)));
    Object.assign(game, Game.load({ ...game.save(), limit: 10, hands: [ann, bob] }, { rng: mulberry32(3) }));
    if (starter !== loser) place(game, [ANN, BOB][starter], 1, LEFT);
    place(game, [ANN, BOB][loser], 15, LEFT);
    next(game);
  }
}

test('between two, the first to win three rounds wins the match', () => {
  for (const [losers, winner, note] of [[[1, 1, 1], ANN, '3–0'], [[1, 0, 1, 1], ANN, '3–1'], [[0, 1, 1, 0, 0], BOB, '3–2']]) {
    const game = make();
    playMatch(game, losers);
    assert.equal(seen(game).phase, 'crash');
    assert.equal(game.over, false);
    settle(game);
    assert.equal(game.over, true);
    assert.equal(seen(game).phase, 'over');
    assert.ok(seen(game).crash);
    assert.deepEqual(game.result, { winners: [winner], title: winner === ANN ? 'Mr. Henry wins' : 'Peter wins', note });
    const before = JSON.stringify(game.save());
    next(game);
    put(game, ANN, 't1-0', LEFT);
    settle(game);
    assert.equal(JSON.stringify(game.save()), before);
  }
});

test('matches won are added up for every plushie, for ever', () => {
  const first = make();
  assert.equal(first.keepsake, null);
  playMatch(first, [1, 1, 1]);
  settle(first);
  assert.deepEqual(first.keepsake, { wins: { henry: 1 } });
  const second = make({ keepsake: { wins: { henry: 1, dino: 4 } } });
  playMatch(second, [1, 1, 1]);
  settle(second);
  assert.deepEqual(second.keepsake, { wins: { henry: 2, dino: 4 } });
  const third = make({ keepsake: second.keepsake });
  playMatch(third, [0, 0, 0]);
  settle(third);
  assert.deepEqual(third.keepsake, { wins: { henry: 2, dino: 4, peter: 1 } });
  assert.deepEqual(second.keepsake, { wins: { henry: 2, dino: 4 } });
});

test('hands stay secret all through a match, and nobody is told a weight too soon', () => {
  for (let seed = 0; seed < 12; seed++) {
    const game = make({ seed, first: seed % 2 });
    const look = () => {
      const { hands } = game.save();
      const open = JSON.stringify([seen(game), game.events]);
      for (const t of hands.flat()) assert.ok(!open.includes(`"name":"${t.name}"`) && !open.includes(`"picture":"${t.picture}"`) && !open.includes(`"id":"${t.id}"`), t.name);
      assert.ok(!open.includes('kg":'));
      [ANN, BOB].forEach((id, seat) => {
        const own = game.privateState(id);
        assert.deepEqual(own.hand.map((c) => c.id), hands[seat].map((t) => t.id));
        assert.deepEqual(Object.keys(own.hand[0] ?? { heavy: 0, id: 0, name: 0, picture: 0 }).sort(), ['heavy', 'id', 'name', 'picture']);
        const other = JSON.stringify(own);
        for (const t of hands[1 - seat]) assert.ok(!other.includes(`"id":"${t.id}"`));
      });
    };
    while (!game.over) {
      look();
      const { turn, phase } = seen(game);
      if (phase === 'move') {
        const card = mine(game, [ANN, BOB][turn])[0];
        put(game, [ANN, BOB][turn], card.id, seen(game).at % 2);
        look();
        assert.equal(seen(game).sides.flat().filter((t) => t.weight === null).length, 1);
        settle(game);
      } else {
        next(game);
        settle(game);
      }
    }
  }
});

test('a card shows whether its thing is over the limit by itself, and its back shows only that', () => {
  const game = rig(10, [5, 12, 10, 13, 1], [3, 1, 7, 8, 15]);
  assert.deepEqual(mine(game, ANN).map((c) => c.heavy), [false, true, false, true, false]);
  assert.deepEqual(seen(game).backs, [[true, true, false, false, false], [true, false, false, false, false]]);
  place(game, ANN, 5, LEFT);
  assert.deepEqual(seen(game).backs[0], [true, true, false, false]);
});

test('anything that is not allowed just now is ignored', () => {
  const game = rig(10, [5, 2, 4, 6, 12], [3, 1, 7, 8, 13]);
  const start = JSON.stringify(game.save());
  const odd = [
    [BOB, { do: 'place', at: 0, card: 't3-0', side: 0 }], ['stranger', { do: 'place', at: 0, card: 't5-0', side: 0 }],
    [ANN, { do: 'place', at: 1, card: 't5-0', side: 0 }], [ANN, { do: 'place', card: 't5-0', side: 0 }],
    [ANN, { do: 'place', at: 0, card: 't3-0', side: 0 }], [ANN, { do: 'place', at: 0, card: 0, side: 0 }], [ANN, { do: 'place', at: 0, card: null, side: 0 }],
    ...[2, -1, '0', null, undefined, true, {}, [0], NaN, 0.5].map((side) => [ANN, { do: 'place', at: 0, card: 't5-0', side }]),
    [ANN, { do: 'next', at: 0 }], [ANN, { do: 'constructor', at: 0 }], [ANN, {}], [ANN, null], [ANN, undefined], [ANN, 'place'],
  ];
  for (const [id, msg] of odd) game.act(id, msg);
  assert.equal(JSON.stringify(game.save()), start);
  assert.equal(game.events.length, 0);
  put(game, ANN, 't5-0', LEFT);
  const falling = JSON.stringify(game.save());
  put(game, ANN, 't2-0', LEFT);
  put(game, BOB, 't3-0', LEFT);
  next(game);
  assert.equal(JSON.stringify(game.save()), falling);
});

test('a tap that arrives twice only counts once', () => {
  const game = rig(10, [6, 2, 4, 6.5, 12], [5, 1, 7, 8, 13]);
  const msg = { do: 'place', at: seen(game).at, card: 't6-0', side: LEFT };
  game.act(ANN, msg);
  settle(game);
  game.act(ANN, msg);
  assert.equal(seen(game).phase, 'move');
  place(game, BOB, 5, LEFT);
  const { at } = seen(game);
  game.act(ANN, { do: 'next', at });
  game.act(BOB, { do: 'next', at });
  assert.equal(seen(game).phase, 'move');
  assert.equal(seen(game).round, 1);
});

test('a thing takes its time to land, however often the clock ticks', () => {
  const game = rig(10, [5, 2, 4, 6, 12], [3, 1, 7, 8, 13]);
  put(game, ANN, 't5-0', LEFT);
  game.tick(5000, [ANN, BOB]);
  game.tick(5000, [ANN, BOB]);
  game.tick(6000, [ANN, BOB]);
  assert.equal(seen(game).phase, 'fall');
  game.tick(15_000, [ANN, BOB]);
  assert.equal(seen(game).phase, 'move');
});

test('a game can be put away and taken out again at any moment', () => {
  const visit = (game) => {
    const again = copy(game);
    assert.deepEqual(again.publicState(), game.publicState());
    [ANN, BOB].forEach((id) => assert.deepEqual(again.privateState(id), game.privateState(id)));
    assert.equal(again.over, game.over);
    assert.deepEqual(again.result, game.result);
    assert.deepEqual(again.keepsake, game.keepsake);
    return again;
  };
  let game = make({ seed: 4 });
  const phases = new Set();
  for (let i = 0; !game.over; i++) {
    game = visit(game);
    const { phase, turn } = seen(game);
    phases.add(phase);
    if (phase === 'move' && seen(game).round === 0) {
      Object.assign(game, Game.load({ ...game.save(), limit: 10, hands: [hand(1, 2, 3, 4, 5), hand(1, 2, 3, 4, 5)] }, { rng: mulberry32(3) }));
      while (seen(game).phase === 'move') {
        const { hands } = game.save();
        const { turn: seat, lean } = seen(game);
        put(game, [ANN, BOB][seat], hands[seat][0].id, lean > 0 ? LEFT : RIGHT);
        game = visit(game);
        phases.add(seen(game).phase);
        settle(game);
      }
    } else if (phase === 'move') put(game, [ANN, BOB][turn], mine(game, [ANN, BOB][turn])[0].id, RIGHT);
    else if (phase === 'fall') settle(game);
    else {
      next(game);
      settle(game);
    }
  }
  visit(game);
  phases.add(seen(game).phase);
  assert.deepEqual([...phases].sort(), ['crash', 'draw', 'fall', 'move', 'over']);
});

const NOT_WITH_ORGANS = /knife|hammer|crutch|wheelchair|toilet|year-old|man$|baby/i;
const isBody = (t) => byId.get(t.id).kind === 'body';
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const chances = (limit, hands, times, rng) => tryOut(hands.map((h) => h.map((t) => t.kg / limit)), sizesFor(hands.length).room, times, rng);

test('every deal for two is fair, full and in good taste', () => {
  const rng = mulberry32(77);
  const spread = [];
  for (let i = 0; i < 600; i++) {
    const table = TABLES[i % TABLES.length];
    const { limit, hands } = deal(table, { rng });
    const things = hands.flat();
    assert.equal(new Set(things.map((t) => t.id)).size, 10);
    assert.ok(table.limits.includes(limit));
    for (const h of hands) {
      const heavy = h.filter((t) => t.kg > limit).length;
      assert.ok(heavy === 2 || heavy === 3, `${heavy} heavy things`);
    }
    for (const t of things) {
      const { kg, low, high, name } = byId.get(t.id);
      assert.equal(t.kg, onTag(kg));
      assert.ok(high / low <= 2.5, name);
      assert.ok(t.kg >= 0.05 * limit - 1e-9 && t.kg <= 1.85 * limit + 1e-9, `${name} at ${limit}`);
      assert.ok(t.kg <= 0.9 * limit + 1e-9 || t.kg >= 1.05 * limit - 1e-9, `${name} at ${limit}`);
      assert.doesNotMatch(name, /baby/i);
    }
    const organs = things.filter(isBody);
    if (table.id === 'anatomy') {
      assert.ok(organs.length >= 6, `${organs.length} organs`);
      for (const t of things.filter((x) => !isBody(x))) {
        assert.ok(['home', 'other'].includes(byId.get(t.id).kind), t.name);
        assert.doesNotMatch(t.name, NOT_WITH_ORGANS);
      }
    } else assert.equal(organs.length, 0);
    if (i < 400) spread.push(chances(limit, hands, 120, rng));
  }
  const starter = mean(spread.map((s) => s.lost[0]));
  assert.ok(starter > 0.46 && starter < 0.54, `starter ${starter}`);
  const draws = mean(spread.map((s) => s.draws));
  assert.ok(draws < MOST_DRAWS, `draws ${draws}`);
  for (const { lost } of spread) assert.ok(lost[0] > 0.25 && lost[0] < 0.75, `one deal ${lost[0]}`);
});

test('a match travels: the anatomy drawer early on, and never two tables of about the same size in a row', () => {
  for (let seed = 0; seed < 500; seed++) {
    const order = route(mulberry32(seed));
    assert.deepEqual([...order].sort((a, b) => a - b), TABLES.map((_, i) => i));
    assert.ok(order.findIndex((i) => TABLES[i].id === 'anatomy') < 3);
    order.slice(1).forEach((table, i) => assert.ok(Math.abs(table - order[i]) > 1));
  }
});

test('in a match nothing turns up twice, and the anatomy drawer always comes in the first three rounds', () => {
  for (let seed = 0; seed < 60; seed++) {
    const game = make({ seed });
    const met = new Set();
    let anatomy = 0;
    for (let round = 0; round < 6; round++) {
      const things = game.save().hands.flat();
      for (const t of things) {
        assert.ok(!met.has(t.id), t.name);
        met.add(t.id);
      }
      if (things.some(isBody)) {
        anatomy++;
        assert.ok(round < 3);
      }
      Object.assign(game, Game.load({ ...game.save(), limit: 10, hands: [hand(1, 2, 3, 4, 5), hand(1, 2, 3, 4, 5)] }, { rng: mulberry32(seed * 100 + round) }));
      finishRound(game, { crash: false });
      next(game);
    }
    assert.equal(anatomy, 1);
  }
});

test('a match goes on for as long as it takes', () => {
  const game = make({ seed: 8 });
  for (let round = 0; round < 25; round++) {
    assert.equal(seen(game).round, round);
    Object.assign(game, Game.load({ ...game.save(), limit: 10, hands: [hand(1, 2, 3, 4, 5), hand(1, 2, 3, 4, 5)] }, { rng: mulberry32(round) }));
    finishRound(game, { crash: false });
    next(game);
  }
});

// ---- three to eight ----

const CROWDS = [3, 4, 5, 6, 7, 8];
// A round for a group in which every hand is known.
const rigParty = (limit, hands, options) => Game.load({ ...party(hands.length, options).save(), limit, hands: hands.map((weights) => hand(...weights)) }, { rng: mulberry32(5) });

test('up to six players start with three chips and more of them with two, so that a match does not drag on', () => {
  assert.deepEqual([2, ...CROWDS].map(chipsFor), [3, 3, 3, 3, 3, 2, 2]);
});

test('everyone in a group starts with their chips and enough cards to choose from', () => {
  for (const count of CROWDS) {
    const state = seen(party(count));
    assert.deepEqual(state.chips, Array(count).fill(chipsFor(count)));
    const { hand: size, room } = sizesFor(count);
    assert.ok(size >= 3);
    assert.ok(room >= count, 'everyone gets a turn');
    assert.ok(room <= count * size, 'there is enough to fill the beam');
    assert.deepEqual(state.backs.map((b) => b.length), Array(count).fill(size));
  }
});

test('in a group the turns go round the table, and so does who starts', () => {
  for (const count of CROWDS) {
    const first = count - 2;
    const game = party(count, { first });
    for (let round = 0; round < count + 1; round++) {
      Object.assign(game, Game.load({ ...game.save(), limit: 100, hands: Array.from({ length: count }, () => hand(1, 2, 3, 4)) }, { rng: mulberry32(round) }));
      const turns = [];
      while (seen(game).phase === 'move') {
        turns.push(seen(game).turn);
        place(game, EVERYONE[seen(game).turn], mine(game, EVERYONE[seen(game).turn]).map((c) => Number(c.id.slice(1, -2)))[0], seen(game).at % 2);
      }
      assert.equal(turns.length, sizesFor(count).room);
      turns.forEach((turn, i) => assert.equal(turn, (first + round + i) % count));
      assert.equal(seen(game).phase, 'draw');
      assert.deepEqual(seen(game).chips, Array(count).fill(chipsFor(count)));
      next(game, EVERYONE[count - 1]);
    }
  }
});

test('a round also ends in a draw when nobody has anything left', () => {
  const game = rigParty(100, [[1], [2], [3]]);
  for (const [i, id] of ['ann', 'bob', 'cat'].entries()) place(game, id, i + 1, LEFT);
  assert.equal(seen(game).phase, 'draw');
});

// Lets these seats lose, one round after another.
function loseRounds(game, losers) {
  for (const loser of losers) {
    const { players } = game.save();
    Object.assign(game, Game.load({ ...game.save(), limit: 10, turn: loser, hands: players.map(() => hand(1, 2, 15)) }, { rng: mulberry32(3) }));
    place(game, players[loser], 15, LEFT);
    if (!game.save().chips.includes(0)) next(game);
  }
  settle(game);
}

test('whoever tips the beam loses a chip, and the match ends when somebody has none left', () => {
  const game = party(4);
  loseRounds(game, [1, 3, 1]);
  assert.deepEqual(seen(game).chips, [3, 1, 3, 2]);
  assert.equal(game.over, false);
  loseRounds(game, [1]);
  assert.equal(game.over, true);
  assert.deepEqual(seen(game).chips, [3, 0, 3, 2]);
});

test('whoever has the most chips left wins, alone or with others', () => {
  const cases = [
    [3, [0, 1, 0, 0], ['cat'], 'Kenny wins', '3 chips left'],
    [3, [0, 1, 2, 0, 1, 0], ['cat'], 'Kenny wins', '2 chips left'],
    [3, [0, 1, 1, 2, 2, 0, 0], ['bob', 'cat'], 'Peter and Kenny win', '1 chip each'],
    [4, [0, 1, 0, 0], ['cat', 'dan'], 'Kenny and Mr. Green Dinosaur win', '3 chips each'],
    [4, [3, 3, 3], ['ann', 'bob', 'cat'], 'Three winners', '3 chips each'],
    [8, [7, 7], ['ann', 'bob', 'cat', 'dan', 'eve', 'fay', 'gus'], 'Seven winners', '2 chips each'],
    [6, [0, 1, 2, 3, 4, 0, 0], ['fay'], 'Brock wins', '3 chips left'],
  ];
  for (const [count, losers, winners, title, note] of cases) {
    const game = party(count);
    loseRounds(game, losers);
    assert.deepEqual(game.result, { winners, title, note });
  }
});

test('everyone who shares a win has it written in the book', () => {
  const game = party(4, { keepsake: { wins: { kenny: 2, jeffrey: 5 } } });
  loseRounds(game, [0, 1, 0, 0]);
  assert.deepEqual(game.keepsake, { wins: { kenny: 3, jeffrey: 5, dino: 1 } });
});

test('a player whose phone is gone is passed over, and simply joins in again', () => {
  const game = rigParty(100, [[1, 2, 3], [1, 2, 3], [1, 2, 3]]);
  const without = ['ann', 'cat'];
  place(game, 'ann', 1, LEFT);
  assert.equal(seen(game).turn, 1);
  const before = seen(game).at;
  game.tick(clock += 1000, without);
  game.tick(clock += PATIENCE * 1000 - 100, without);
  assert.equal(seen(game).turn, 1, 'a moment is left for coming back');
  game.tick(clock += 200, without);
  assert.equal(seen(game).turn, 2);
  assert.ok(seen(game).at > before, 'a late tap no longer counts');
  assert.deepEqual(game.save().hands.map((h) => h.length), [2, 3, 3]);
  place(game, 'cat', 1, RIGHT);
  place(game, 'ann', 2, LEFT);
  game.tick(clock += 60_000, EVERYONE.slice(0, 3));
  assert.equal(seen(game).turn, 1);
  place(game, 'bob', 1, RIGHT);
  assert.equal(seen(game).turn, 2);
});

test('someone who comes back in time keeps the turn, and starts with a fresh clock the next time', () => {
  const game = rigParty(100, [[1, 2, 3], [1, 2, 3], [1, 2, 3]]);
  const [all, without] = [['ann', 'bob', 'cat'], ['bob', 'cat']];
  game.tick(clock += 1000, without);
  game.tick(clock += PATIENCE * 900, all);
  game.tick(clock += 60_000, without);
  assert.equal(seen(game).turn, 0);
  put(game, 'ann', 't1-0', LEFT);
  game.tick(clock += 100, all);
  assert.equal(seen(game).phase, 'fall', 'a thing still takes its time to land');
});

test('the game waits as long as fewer than two are here, and between two it always waits', () => {
  const group = rigParty(100, [[1, 2, 3], [1, 2, 3], [1, 2, 3]]);
  const two = rig(100, [1, 2, 3], [1, 2, 3]);
  for (const here of [[], ['bob']]) {
    for (const game of [group, two]) {
      const before = JSON.stringify(game.save());
      for (let i = 0; i < 5; i++) game.tick(clock += 60_000, here);
      assert.equal(JSON.stringify(game.save()), before);
    }
  }
});

test('when only the ones who are gone have anything left, the round is over', () => {
  const game = rigParty(100, [[1], [1], [1, 2]]);
  place(game, 'ann', 1, LEFT);
  place(game, 'bob', 1, RIGHT);
  settle(game, ['ann', 'bob']);
  assert.equal(seen(game).phase, 'draw');
  assert.deepEqual(seen(game).chips, [3, 3, 3]);
});

test('a group’s hands stay secret as well, and everyone gets their own', () => {
  for (const count of CROWDS) {
    const game = party(count, { seed: count });
    for (let i = 0; i < 40 && !game.over; i++) {
      const { hands } = game.save();
      const open = JSON.stringify([seen(game), game.events]);
      for (const t of hands.flat()) assert.ok(!open.includes(`"name":"${t.name}"`) && !open.includes(`"id":"${t.id}"`), t.name);
      EVERYONE.slice(0, count).forEach((id, seat) => assert.deepEqual(mine(game, id).map((c) => c.id), hands[seat].map((t) => t.id)));
      assert.deepEqual(game.privateState('stranger').hand, []);
      const { turn, phase } = seen(game);
      if (phase === 'move') put(game, EVERYONE[turn], mine(game, EVERYONE[turn])[0].id, i % 2);
      else next(game);
      settle(game);
    }
  }
});

test('deals for a group are full and in good taste, and as fair as they can be', () => {
  for (const count of CROWDS) {
    const rng = mulberry32(40 + count);
    const { hand: size } = sizesFor(count);
    const [losses, off, draws] = [Array(count).fill(0), [], []];
    const DEALS = 60;
    for (let i = 0; i < DEALS; i++) {
      const table = TABLES[i % TABLES.length];
      const { limit, hands, risky } = deal(table, { count, line: shuffle([...Array(count).keys()], rng), rng });
      const things = hands.flat();
      assert.equal(things.length, count * size);
      assert.equal(new Set(things.map((t) => t.id)).size, count * size);
      assert.ok(risky.length >= 2, `${table.id} for ${count} has ${risky.length} dangerous hands`);
      assert.ok(hands[0].some((t) => t.kg < limit), 'whoever starts can put something on');
      for (const t of things) assert.ok(t.kg <= 0.9 * limit + 1e-9 || (t.kg >= 1.05 * limit - 1e-9 && t.kg <= 4 * limit + 1e-9), `${t.name} at ${limit}`);
      const organs = things.filter(isBody);
      if (table.id === 'anatomy') {
        assert.ok(organs.length >= 6, `${organs.length} organs`);
        for (const t of things.filter((x) => !isBody(x))) assert.doesNotMatch(t.name, NOT_WITH_ORGANS);
      } else assert.equal(organs.length, 0);
      const seenChances = chances(limit, hands, 200, rng);
      seenChances.lost.forEach((share, i2) => { losses[i2] += share / DEALS; });
      off.push(Math.max(...risky.map((i2) => Math.abs(seenChances.lost[i2] - 1 / risky.length))));
      draws.push(seenChances.draws);
    }
    assert.ok(mean(off) < 0.2, `${count}: off by ${mean(off)}`);
    assert.ok(mean(draws) < MOST_DRAWS, `${count}: draws ${mean(draws)}`);
    for (const share of losses) assert.ok(share > 0.6 / count && share < 1.5 / count, `${count}: ${losses.map((x) => x.toFixed(2))}`);
  }
});

test('dangerous hands go round, so that nobody gets many more of them than anybody else', () => {
  for (const count of CROWDS) {
    const game = party(count, { seed: 3 });
    for (let round = 0; round < 8; round++) {
      const { risks } = game.save();
      assert.ok(Math.max(...risks) - Math.min(...risks) <= 2, `${count}: ${risks}`);
      Object.assign(game.save(), { phase: 'draw' });
      next(game);
    }
  }
});

test('in a match for eight, with eight things weighed in each round, none of them turns up again', () => {
  for (let seed = 0; seed < 10; seed++) {
    const game = party(8, { seed });
    const weighed = new Set();
    for (let round = 0; round < 7; round++) {
      for (const t of game.save().hands.flat()) assert.ok(!weighed.has(t.id), t.name);
      for (let i = 0; i < 8; i++) {
        const { turn, lean } = seen(game);
        const { hands, limit } = game.save();
        const light = [...hands[turn]].sort((a, b) => a.kg - b.kg)[0];
        Object.assign(game.save(), { limit: Math.max(limit, light.kg * 100) });
        put(game, EVERYONE[turn], light.id, lean > 0 ? LEFT : RIGHT);
        settle(game);
      }
      for (const t of game.save().sides.flat()) weighed.add(t.id);
      Object.assign(game.save(), { phase: 'draw' });
      next(game);
    }
  }
});

test('the anatomy drawer can mostly still be laid for eight when two other tables came first, even with the limit that few things exceed', () => {
  const drawer = TABLES.find((table) => table.id === 'anatomy');
  const others = TABLES.filter((table) => table !== drawer);
  const laid = Array.from({ length: 20 }, (_, seed) => {
    const rng = mulberry32(seed);
    const round = () => ({ count: 8, line: shuffle([0, 1, 2, 3, 4, 5, 6, 7], rng), rng });
    const used = new Set();
    for (const table of shuffle(others, rng).slice(0, 2)) for (const t of deal(table, { ...round(), used }).hands.flat().slice(0, 8)) used.add(t.id);
    return deal({ ...drawer, limits: [3] }, { ...round(), used });
  }).filter(Boolean);
  assert.ok(laid.length >= 15, `${laid.length} of 20`);
});

test('dealing is quick enough to do while everybody is looking', () => {
  for (const count of [2, 3, 5, 8]) {
    const rng = mulberry32(8);
    const times = TABLES.flatMap((table) => [0, 1].map(() => {
      const from = performance.now();
      deal(table, { count, rng });
      return performance.now() - from;
    }));
    assert.ok(mean(times) < 60, `${count}: ${mean(times)} ms`);
  }
});
