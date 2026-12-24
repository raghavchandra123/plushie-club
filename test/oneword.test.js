import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { Game, dealBoard, starsFor } from '../docs/games/oneword/logic.js';
import { KINDS, LOOKALIKES, PICTURES } from '../docs/games/oneword/pictures.js';
import { mulberry32 } from '../docs/shared/rng.js';

const [A, B] = ['anna', 'bert'];
const make = (over = {}) => new Game({ players: [A, B], round: 0, first: 0, rng: mulberry32(7), ...over });
const mine = (game, id) => game.privateState(id).mine;
const nobodys = (game) => game.pictures.map((_, i) => i).filter((i) => !mine(game, A).includes(i) && !mine(game, B).includes(i));
const types = (game) => game.events.splice(0).map((e) => e.type).join(' ');

let clock = 1000;
const rest = (game) => { game.tick(clock); game.tick(clock += 10_000); };
const say = (game, n) => game.act(game.giver, { do: 'clue', n });
const pick = (game, i) => game.act(game.guesser, { do: 'pick', i });
const sew = (game, i) => { pick(game, i); game.act(game.guesser, { do: 'sew', i }); };
const next = (game) => mine(game, game.giver).find((i) => !game.found[i]);

test('boards grow with the rounds, and nobody shares a picture', () => {
  for (const [round, count, each] of [[0, 9, 2], [1, 12, 3], [2, 16, 4], [4, 16, 4], [5, 20, 5], [40, 20, 5]]) {
    const game = make({ round });
    assert.equal(game.publicState().pictures.length, count);
    assert.equal(mine(game, A).length, each);
    assert.equal(mine(game, B).length, each);
    assert.equal(nobodys(game).length, count - 2 * each);
  }
});

test('the first player gives the first clue', () => {
  assert.equal(make({ first: 0 }).publicState().giver, A);
  assert.equal(make({ first: 1 }).publicState().giver, B);
});

test('a clue opens the guessing, and only the giver can give one', () => {
  const game = make();
  for (const [who, msg] of [[B, { do: 'clue', n: 1 }], [A, { do: 'clue', n: 0 }], [A, { do: 'clue', n: 3 }], [A, { do: 'clue', n: 1.5 }], [A, { do: 'clue', n: '1' }], [A, { do: 'clue' }], ['zed', { do: 'clue', n: 1 }]]) {
    game.act(who, msg);
    assert.equal(game.phase, 'clue');
  }
  say(game, 2);
  const { phase, count, got, clues } = game.publicState();
  assert.equal(`${phase} ${count} ${got} ${clues.join()}`, `guess 2 0 ${A}`);
  assert.equal(types(game), 'clue');
  say(game, 1);
  assert.equal(game.count, 2);
});

test('picking lifts a picture, and picking another changes the choice', () => {
  const game = make();
  const [first, second] = mine(game, A);
  pick(game, first);
  assert.equal(game.held, null);
  say(game, 1);
  game.act(A, { do: 'pick', i: first });
  assert.equal(game.held, null);
  for (const i of [-1, 9, 0.5, '0', null, undefined]) pick(game, i);
  assert.equal(game.held, null);
  pick(game, first);
  assert.equal(game.publicState().held, first);
  pick(game, second);
  assert.equal(game.publicState().held, second);
  assert.equal(types(game), 'clue pick pick');
  game.act(B, { do: 'sew', i: 9 });
  assert.equal(game.found.includes(true), false);
  game.act(B, { do: 'sew', i: first });
  assert.equal(`${game.found[first]} ${game.found[second]}`, 'true false');
});

test('right guesses are sewn down until the number is reached, then the roles swap', () => {
  const game = make();
  const [first, second] = mine(game, A);
  say(game, 2);
  sew(game, first);
  let state = game.publicState();
  assert.equal(`${state.phase} ${state.got} ${state.held} ${state.found[first]} ${state.hidden[A]}`, `guess 1 null ${A} 1`);
  pick(game, first);
  assert.equal(game.held, null);
  sew(game, second);
  state = game.publicState();
  assert.equal(`${state.phase} ${state.got} ${state.hidden[A]}`, 'rest 2 0');
  assert.equal(types(game), 'clue pick right pick right');
  rest(game);
  state = game.publicState();
  assert.equal(`${state.phase} ${state.giver} ${state.guesser} ${state.count}`, `clue ${B} ${A} null`);
});

test('a wrong guess ends the turn and leaves a mark', () => {
  const game = make();
  const [nobody] = nobodys(game);
  say(game, 2);
  sew(game, nobody);
  const state = game.publicState();
  assert.equal(`${state.phase} ${state.wrong} ${state.misses[A].join()} ${state.misses[B].join()}`, `rest ${nobody} ${nobody} `);
  assert.equal(types(game), 'clue pick wrong');
  rest(game);
  assert.equal(game.giver, B);
  assert.equal(game.publicState().wrong, null);
  assert.equal(game.publicState().misses[A].join(), `${nobody}`);
});

test('a missed picture cannot be guessed again for the same person, but can for the other', () => {
  const game = make();
  const [hers] = mine(game, B);
  say(game, 1);
  sew(game, hers);
  rest(game);
  say(game, 1);
  sew(game, hers);
  assert.equal(game.publicState().found[hers], B);
  rest(game);
  const [nobody] = nobodys(game);
  say(game, 1);
  sew(game, nobody);
  rest(game);
  say(game, 1);
  sew(game, next(game));
  rest(game);
  say(game, 1);
  pick(game, nobody);
  assert.equal(game.held, null);
});

test('a miss looks the same whether the picture is nobody\'s or belongs to the guesser', () => {
  const seen = ['nobody', 'guesser'].map((whose) => {
    const game = make();
    const i = whose === 'nobody' ? nobodys(game)[0] : mine(game, B)[0];
    say(game, 1);
    sew(game, i);
    const { wrong, misses, ...others } = game.publicState();
    assert.equal(wrong, i);
    return JSON.stringify([others, game.events.map(({ i: _, ...e }) => e)]);
  });
  assert.equal(seen[0], seen[1]);
});

test('stopping is allowed only after a right guess', () => {
  const game = make({ round: 2 });
  say(game, 3);
  game.act(B, { do: 'stop' });
  assert.equal(game.phase, 'guess');
  sew(game, next(game));
  game.act(A, { do: 'stop' });
  assert.equal(game.phase, 'guess');
  pick(game, next(game));
  game.act(B, { do: 'stop' });
  const state = game.publicState();
  assert.equal(`${state.phase} ${state.giver} ${state.held} ${state.got}`, `clue ${B} null 0`);
  assert.ok(types(game).endsWith('stop turn'));
});

test('when one player has no pictures left, the other keeps giving', () => {
  const game = make();
  say(game, 2);
  sew(game, next(game));
  sew(game, next(game));
  rest(game);
  assert.equal(game.giver, B);
  say(game, 1);
  sew(game, next(game));
  rest(game);
  assert.equal(game.giver, B);
  say(game, 1);
  sew(game, next(game));
  assert.equal(game.over, false);
  rest(game);
  assert.equal(game.over, true);
  assert.equal(game.stars, 3);
  const state = game.publicState();
  assert.equal(state.phase, 'over');
  assert.equal(mine(game, A).every((i) => state.found[i] === A) && mine(game, B).every((i) => state.found[i] === B), true);
  assert.equal(state.found.filter(Boolean).length, 4);
});

test('the pause after a turn lasts a moment, and nothing can be done in it', () => {
  const game = make();
  say(game, 1);
  sew(game, nobodys(game)[0]);
  game.tick(5000);
  game.tick(5100);
  assert.equal(game.phase, 'rest');
  for (const id of [A, B]) for (const msg of [{ do: 'clue', n: 1 }, { do: 'pick', i: 1 }, { do: 'sew', i: 1 }, { do: 'stop' }]) game.act(id, msg);
  assert.equal(game.phase, 'rest');
  game.tick(9000);
  assert.equal(game.phase, 'clue');
});

test('stars reward few clues', () => {
  assert.equal([2, 3, 4, 5, 6].map((n) => starsFor(2, n)).join(''), '33221');
  assert.equal([4, 5, 6, 7].map((n) => starsFor(3, n)).join(''), '3221');
  assert.equal([5, 6, 7, 8].map((n) => starsFor(4, n)).join(''), '3221');
  assert.equal([6, 7, 9, 10].map((n) => starsFor(5, n)).join(''), '3221');
});

test('rubbish from a phone never throws', () => {
  const game = make();
  for (const msg of [null, undefined, 3, 'clue', {}, { do: 'constructor' }, { do: 'clue', n: {} }, { do: 'pick', i: [1] }, { do: 'sew', i: null }]) {
    game.act(A, msg);
    game.act(B, msg);
  }
  assert.equal(game.phase, 'clue');
  say(game, 1);
  game.act(B, { do: 'sew', i: null });
  assert.equal(game.phase, 'guess');
});

// Plays at random, looking at everything that leaves the TV after each step.
function playOut(game, rng, look) {
  for (let steps = 0; !game.over; steps++) {
    assert.ok(steps < 2000, 'the game should end');
    if (game.phase === 'clue') say(game, 1 + Math.floor(rng() * game.publicState().hidden[game.giver]));
    else if (game.phase === 'rest') rest(game);
    else if (game.got && rng() < 0.15) game.act(game.guesser, { do: 'stop' });
    else sew(game, rng() < 0.6 ? next(game) : Math.floor(rng() * game.pictures.length));
    look?.(game);
  }
}

test('nothing public gives a secret away', () => {
  for (let seed = 0; seed < 40; seed++) {
    const rng = mulberry32(seed);
    const game = make({ round: seed % 7, rng });
    // Swapping one player's hidden picture with nobody's must not change a single public letter.
    playOut(game, rng, () => {
      if (game.over) return;
      const [hidden] = mine(game, A).filter((i) => !game.found[i]);
      const free = nobodys(game).find((i) => !game.misses[A].includes(i));
      if (hidden === undefined || free === undefined) return;
      const before = JSON.stringify([game.publicState(), game.events, game.privateState(B)]);
      [game.owner[hidden], game.owner[free]] = [game.owner[free], game.owner[hidden]];
      const after = JSON.stringify([game.publicState(), game.events, game.privateState(B)]);
      [game.owner[hidden], game.owner[free]] = [game.owner[free], game.owner[hidden]];
      assert.equal(before === after, true);
    });
  }
});

test('a phone is told only its own pictures', () => {
  const game = make({ round: 3 });
  assert.equal(Object.keys(game.privateState(A)).join(), 'mine');
  assert.equal(mine(game, A).some((i) => mine(game, B).includes(i)), false);
});

test('a game saved at any moment carries on the same', () => {
  const rng = mulberry32(3);
  let game = make({ round: 2, rng });
  for (let steps = 0; !game.over && steps < 500; steps++) {
    const before = JSON.stringify([game.publicState(), game.privateState(A), game.privateState(B)]);
    game = Game.load(JSON.parse(JSON.stringify(game.save())), { rng });
    assert.equal(JSON.stringify([game.publicState(), game.privateState(A), game.privateState(B)]) === before, true);
    if (game.phase === 'clue') say(game, 2 <= game.publicState().hidden[game.giver] ? 2 : 1);
    else if (game.phase === 'rest') rest(game);
    else sew(game, rng() < 0.7 ? next(game) : nobodys(game)[Math.floor(rng() * 8)]);
  }
  assert.equal(game.over, true);
});

test('boards mix their kinds, never hold look-alikes, and sometimes hold near relations', () => {
  const kindOf = (name) => Object.keys(KINDS).find((kind) => KINDS[kind].includes(name));
  let relations = 0;
  for (let seed = 0; seed < 1500; seed++) {
    const count = [9, 12, 16, 20][seed % 4];
    const board = dealBoard(count, [], mulberry32(seed));
    assert.equal(new Set(board).size, count);
    const tally = {};
    for (const name of board) tally[kindOf(name)] = (tally[kindOf(name)] ?? 0) + 1;
    assert.ok(Math.max(...Object.values(tally)) <= Math.ceil(count / 6));
    assert.equal(LOOKALIKES.some((group) => group.filter((name) => board.includes(name)).length > 1), false);
    if (board.includes('spouting-whale') && board.includes('dolphin')) relations++;
  }
  assert.ok(relations > 0);
});

test('the keepsake keeps recent pictures off the next boards', () => {
  const rng = mulberry32(11);
  let keepsake = null;
  const boards = [];
  for (let round = 0; round < 60; round++) {
    const game = make({ round, rng, keepsake });
    boards.push(game.pictures);
    playOut(game, rng);
    keepsake = JSON.parse(JSON.stringify(game.keepsake));
    const recent = boards.slice(-5, -1).flat();
    assert.equal(game.pictures.some((name) => recent.includes(name)), false);
  }
  assert.ok(JSON.stringify(keepsake).length < 2000);
});

test('the picture list is sound', () => {
  assert.ok(PICTURES.length >= 230 && PICTURES.length <= 280);
  assert.equal(new Set(PICTURES).size, PICTURES.length);
  assert.equal(LOOKALIKES.flat().filter((name) => !PICTURES.includes(name)).join(), '');
  const art = new URL('../docs/art/pictures/', import.meta.url);
  assert.equal(PICTURES.filter((name) => !fs.existsSync(new URL(`${name}.svg`, art))).join(), '');
});
