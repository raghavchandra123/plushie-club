import assert from 'node:assert/strict';
import test from 'node:test';
import { Game, clash } from '../docs/games/oneword/logic.js';
import { WORDS } from '../docs/games/oneword/words.js';
import { mulberry32, shuffle, weighted } from '../docs/shared/rng.js';

const [A, B, ...REST] = ['anna', 'bert', 'cleo', 'dave', 'emma', 'finn', 'gwen', 'hugo'];
const company = (n) => [A, B, ...REST].slice(0, n);
const make = ({ players = [A, B], level = 0, recent = [], seed = 7, ...over } = {}) => new Game({ players, plushies: [], round: 0, first: 0, rng: mulberry32(seed), keepsake: { level, recent }, ...over });
const sideOf = (id) => company(8).indexOf(id) % 2;
const other = (id) => (sideOf(id) ? A : B);
const map = (game, id) => game.privateState(id).map;
// The words of a kind on the map of one player's side that are still on the board, and if asked, of a kind on the other map too.
const open = (game, id, kind, others) => [...game.words.keys()].filter((i) => map(game, id)[i] === kind && !game.found[i]
  && !game.misses[sideOf(id)][i] && (!others || map(game, other(id))[i] === others));
const types = (game) => game.events.splice(0).map((e) => e.type).join(' ');

let clock = 1000;
const wait = (game, ms, here = game.players) => { for (let left = ms; left > 0; left -= 100) game.tick(clock += 100, here); };
const rest = (game) => wait(game, 3000);
const say = (game, n = 1, word = 'zz') => game.act(game.giver, { do: 'clue', word, n });
const pick = (game, i, who = other(game.giver), move = game.moves[sideOf(who)]) => game.act(who, { do: 'pick', i, move });
const stop = (game, who = other(game.giver), move = game.moves[sideOf(who)]) => game.act(who, { do: 'stop', move });
const right = (game) => pick(game, open(game, game.giver, 'own')[0]);
const blank = (game) => pick(game, open(game, game.giver, 'blank')[0]);
// Gives clues and misses on purpose until there are none left.
function spend(game) {
  while (game.phase !== 'last') { say(game); blank(game); rest(game); }
}
// Takes turns, one word each, and tells who gave the clues.
const givers = (game, turns) => Array.from({ length: turns }, () => {
  const { giver } = game;
  say(game);
  right(game);
  stop(game);
  return giver;
});

test('every deal overlaps exactly as it should', () => {
  for (let seed = 0; seed < 500; seed++) {
    const game = make({ seed });
    const pairs = {};
    map(game, A).forEach((kind, i) => { const key = `${kind} ${map(game, B)[i]}`; pairs[key] = (pairs[key] ?? 0) + 1; });
    assert.deepEqual(pairs, {
      'own own': 3, 'own trap': 1, 'trap own': 1, 'own blank': 5, 'blank own': 5,
      'trap trap': 1, 'trap blank': 1, 'blank trap': 1, 'blank blank': 7,
    });
    for (const id of [A, B]) assert.equal(['own', 'trap', 'blank'].map((kind) => map(game, id).filter((k) => k === kind).length).join(), '9,3,13');
    assert.equal(game.words.length, 25);
    assert.equal(new Set(game.words).size, 25);
    assert.equal(game.publicState().left, 15);
  }
});

test('the maps land anywhere on the board', () => {
  const traps = new Set(Array.from({ length: 300 }, (_, seed) => map(make({ seed }), A).indexOf('trap')));
  assert.ok(traps.size > 12);
});

test('whoever is first gives the first clue', () => {
  assert.equal(make({ first: 0 }).publicState().giver, A);
  assert.equal(make({ first: 1 }).publicState().giver, B);
});

test('there are fewer clues at each level, down to six', () => {
  assert.equal([0, 1, 2, 3].map((level) => make({ level }).publicState().limit).join(), '9,8,7,6');
  assert.equal(make({ keepsake: null }).publicState().limit, 9);
});

test('a clue is one word and a number, and only the giver can give it', () => {
  const game = make();
  const bad = [{}, { word: 'zz' }, { n: 1 }, { word: 'zz', n: 0 }, { word: 'zz', n: 10 }, { word: 'zz', n: 1.5 }, { word: 'zz', n: '1' }, { word: 'z', n: 1 },
    { word: 'z'.repeat(15), n: 1 }, { word: 'two words', n: 1 }, { word: 'zz1', n: 1 }, { word: 'zz-z', n: 1 }, { word: 'é'.repeat(4), n: 1 }, { word: ['zz'], n: 1 }, { word: null, n: 1 }];
  for (const msg of bad) game.act(A, { do: 'clue', ...msg });
  game.act(B, { do: 'clue', word: 'zz', n: 1 });
  game.act('zed', { do: 'clue', word: 'zz', n: 1 });
  assert.equal(game.phase, 'clue');
  assert.equal(game.clues.length, 0);
  game.act(A, { do: 'clue', word: 'Zebu', n: 9 });
  assert.equal(game.phase, 'guess');
  assert.deepEqual(game.publicState().clues, [{ by: A, word: 'zebu', n: 9, got: 0 }]);
  assert.equal(types(game), 'clue');
  say(game);
  assert.equal(game.clues.length, 1);
});

test('a clue may not be, contain or sit inside a word still on the board', () => {
  const words = ['cell', 'pitch', 'organ'];
  const none = [null, null, null];
  assert.equal(clash('cell', words, none), 0);
  assert.equal(clash('cellar', words, none), 0);
  assert.equal(clash('PITCHES', words, none), 1);
  assert.equal(clash('pit', words, none), 1);
  assert.equal(clash('itch', words, none), 1);
  assert.equal(clash('an', words, none), -1);
  assert.equal(clash('kidney', words, none), -1);
  assert.equal(clash('cellar', words, [A, null, null]), -1);

  const game = make();
  const [word] = game.words;
  for (const clue of [word, word.toUpperCase(), `${word}s`, word.slice(0, 3)]) say(game, 1, clue);
  assert.equal(game.phase, 'clue');
});

test('right picks are found for good, and may go on past the number', () => {
  const game = make();
  say(game, 1);
  types(game);
  const [first, second, third] = open(game, A, 'own');
  pick(game, first);
  pick(game, second);
  assert.equal(game.phase, 'guess');
  assert.equal(game.publicState().found[first], B);
  assert.equal(game.publicState().left, 13);
  assert.equal(game.clues[0].got, 2);
  pick(game, second);
  assert.equal(game.clues[0].got, 2);
  assert.equal(types(game), 'lift right lift right');
  pick(game, third, A);
  assert.equal(game.found[third], null);
});

test('a word that is both players\' own counts for both', () => {
  const game = make();
  const [both] = open(game, A, 'own', 'own');
  const mine = [0, 1].map((side) => game.left(side));
  say(game);
  pick(game, both);
  assert.deepEqual([0, 1].map((side) => game.left(side)), mine.map((n) => n - 1));
});

test('a blank ends the turn and is marked as not one of this giver\'s', () => {
  const game = make();
  const [hers] = open(game, A, 'blank', 'own');
  say(game, 2);
  pick(game, hers);
  let state = game.publicState();
  assert.equal(`${state.phase} ${state.miss}`, `rest ${hers}`);
  assert.deepEqual(state.misses, [game.words.map((_, i) => (i === hers ? A : null)), game.words.map(() => null)]);
  assert.equal(types(game), 'clue lift miss');
  rest(game);
  state = game.publicState();
  assert.equal(`${state.phase} ${state.giver} ${state.side} ${state.miss}`, `clue ${B} 1 null`);
  assert.equal(types(game), 'turn');
  // It may still be the other's.
  say(game);
  pick(game, hers);
  assert.equal(game.found[hers], A);
});

test('a word ruled out for a giver cannot be picked for them again', () => {
  const game = make();
  const [i] = open(game, A, 'blank', 'blank');
  say(game);
  pick(game, i);
  rest(game);
  say(game);
  right(game);
  stop(game);
  say(game);
  game.act(B, { do: 'lift', i });
  assert.equal(game.held[B], null);
  pick(game, i);
  assert.equal(game.phase, 'guess');
});

test('a trap loses the game at once', () => {
  const game = make({ level: 2 });
  say(game, 3);
  right(game);
  const [trap] = open(game, A, 'trap');
  pick(game, trap);
  assert.equal(game.over, true);
  assert.equal(game.publicState().trap, trap);
  const word = game.words[trap];
  assert.deepEqual(game.result, { winners: [], title: 'A trap', note: `“${word[0].toUpperCase()}${word.slice(1)}”. Fourteen words short` });
  assert.equal(types(game), 'clue lift right lift trap');
  assert.deepEqual(game.keepsake, { level: 1, recent: game.words }, 'one level down');
});

test('the guesser is judged by the giver\'s map, not their own', () => {
  const game = make();
  say(game);
  pick(game, open(game, A, 'own', 'trap')[0]);
  assert.equal(game.over, false);
  assert.equal(game.clues[0].got, 1);
  pick(game, open(game, A, 'trap', 'own')[0]);
  assert.equal(game.over, true);
});

test('stopping is allowed after at least one right pick', () => {
  const game = make();
  say(game, 3);
  stop(game, B);
  assert.equal(game.phase, 'guess');
  right(game);
  stop(game, A);
  assert.equal(game.phase, 'guess');
  game.act(B, { do: 'lift', i: open(game, A, 'own')[0] });
  stop(game, B);
  const state = game.publicState();
  assert.equal(`${state.phase} ${state.giver} ${state.held[B]}`, `clue ${B} null`);
  assert.ok(types(game).endsWith('stop turn'));
});

test('lifting a word only shows it, and lifting another changes the choice', () => {
  const game = make();
  const [first, second] = open(game, A, 'own');
  game.act(B, { do: 'lift', i: first });
  assert.equal(game.held[B], null);
  say(game);
  game.act(A, { do: 'lift', i: first });
  for (const i of [-1, 25, 0.5, '0', null, undefined, 'length']) game.act(B, { do: 'lift', i });
  assert.deepEqual(game.publicState().held, { [A]: null, [B]: null });
  game.act(B, { do: 'lift', i: first });
  game.act(B, { do: 'lift', i: second });
  assert.deepEqual(game.publicState().held, { [A]: null, [B]: second });
  assert.equal(game.found.some(Boolean), false);
  pick(game, second, B);
  assert.equal(game.held[B], null);
});

test('a giver with nothing left is skipped, and the turn ends when their last word is found', () => {
  const game = make();
  say(game, 9);
  while (game.phase === 'guess') right(game);
  assert.equal(game.left(0), 0);
  let state = game.publicState();
  assert.equal(`${state.phase} ${state.miss} ${state.done}`, 'rest null true,false');
  rest(game);
  assert.equal(game.giver, B);
  assert.equal(game.left(1), 6);
  say(game, 2);
  right(game);
  stop(game);
  state = game.publicState();
  assert.equal(`${state.phase} ${state.giver}`, `clue ${B}`);
});

test('finding all fifteen wins, moves up a level, and says how many clues were left', () => {
  for (const [level, wasted, note] of [[0, 0, '7 clues to spare'], [0, 6, '1 clue to spare'], [3, 4, 'On the last clue']]) {
    const game = make({ level });
    for (let i = 0; i < wasted; i++) { say(game); blank(game); rest(game); }
    while (!game.over) {
      if (game.phase === 'clue') say(game, game.left(game.side));
      else if (game.phase === 'rest') rest(game);
      else right(game);
    }
    assert.deepEqual(game.result, { winners: [A, B], title: 'Cracked it', note });
    assert.equal(game.keepsake.level, Math.min(level + 1, 3), 'one level up, as far as there are levels');
    assert.equal(game.publicState().left, 0);
  }
});

test('when the clues run out, anyone may pick, each by the other\'s map', () => {
  const game = make({ level: 3 });
  spend(game);
  const state = game.publicState();
  assert.equal(`${state.phase} ${state.giver} ${state.side} ${state.clues.length}`, 'last null null 6');
  assert.ok(types(game).endsWith('last'));
  say(game);
  assert.equal(game.phase, 'last');
  const [forB] = open(game, A, 'own', 'blank');
  const [forA] = open(game, B, 'own', 'blank');
  game.act(A, { do: 'lift', i: forA });
  game.act(B, { do: 'lift', i: forB });
  assert.deepEqual(game.publicState().held, { [A]: forA, [B]: forB });
  pick(game, forA, A);
  pick(game, forB, B);
  assert.equal(`${game.found[forA]} ${game.found[forB]} ${game.over}`, `${A} ${B} false`);
  while (!game.over) {
    const who = game.left(0) ? B : A;
    pick(game, open(game, other(who), 'own')[0], who);
  }
  assert.deepEqual(game.result, { winners: [A, B], title: 'Cracked it', note: 'With no clues left' });
  assert.equal(game.keepsake.level, 3);
});

test('any miss in the last chance loses', () => {
  let game = make({ level: 1 });
  spend(game);
  pick(game, open(game, B, 'own')[0], A);
  const [miss] = open(game, A, 'blank');
  pick(game, miss, B);
  assert.equal(game.over, true);
  assert.equal(game.publicState().miss, miss);
  assert.deepEqual(game.result, { winners: [], title: 'So close', note: 'Fourteen words short' });
  assert.equal(game.keepsake.level, 0);

  game = make({ level: 0 });
  spend(game);
  pick(game, open(game, B, 'trap')[0], A);
  assert.equal(game.result.title, 'A trap');
  assert.equal(game.keepsake.level, 0, 'never below the first');
});

test('in the last chance nobody can pick for a player who has nothing left', () => {
  const game = make({ level: 3 });
  say(game, 9);
  while (game.phase === 'guess') right(game);
  rest(game);
  spend(game);
  pick(game, open(game, A, 'blank')[0], B);
  game.act(B, { do: 'lift', i: open(game, B, 'own')[0] });
  assert.equal(`${game.phase} ${game.held[B]}`, 'last null');
  pick(game, open(game, B, 'own')[0], A);
  assert.equal(game.found.filter(Boolean).length, 10);
});

test('one word short is said properly', () => {
  const game = make();
  while (game.publicState().left > 1) {
    if (game.phase === 'clue') say(game);
    else if (game.phase === 'rest') rest(game);
    else right(game);
  }
  if (game.phase === 'rest') rest(game);
  if (game.phase === 'clue') say(game);
  pick(game, open(game, game.giver, 'trap')[0]);
  assert.ok(game.result.note.endsWith('One word short'));
});

test('the pause after a turn lasts a moment, and nothing can be done in it', () => {
  const game = make();
  say(game);
  blank(game);
  wait(game, 200);
  const before = JSON.stringify(game.save());
  for (const id of [A, B]) for (const msg of [{ do: 'clue', word: 'zz', n: 1 }, { do: 'lift', i: 1 }, { do: 'pick', i: 1, move: game.moves[sideOf(id)] }, { do: 'stop', move: game.moves[sideOf(id)] }]) game.act(id, msg);
  assert.equal(JSON.stringify(game.save()), before);
  rest(game);
  assert.equal(game.phase, 'clue');
});

test('rubbish from a phone never throws or changes anything', () => {
  const rubbish = [null, undefined, 3, 'clue', {}, { do: 'constructor' }, { do: 'act' }, { do: 'clue', word: {}, n: {} }, { do: 'lift', i: [1] }, { do: 'pick', i: null }, { do: 'pick', i: '1', move: 0 }, { do: 'pick', i: 25, move: 0 }, { do: 'pick', i: 1 }, { do: 'pick', i: 1, move: '0' }, { do: 'stop' }];
  const games = { clue: make(), guess: make(), rest: make(), last: make({ level: 3 }), over: make() };
  say(games.guess);
  say(games.rest);
  blank(games.rest);
  spend(games.last);
  say(games.over);
  pick(games.over, open(games.over, A, 'trap')[0]);
  for (const [phase, game] of Object.entries(games)) {
    assert.equal(game.phase, phase);
    const before = JSON.stringify(game.save());
    for (const msg of rubbish) for (const id of [A, B, 'zed', undefined]) game.act(id, msg);
    for (const msg of [{ do: 'pick', i: 1, move: 0 }, { do: 'lift', i: 1 }]) game.act('zed', msg);
    assert.equal(JSON.stringify(game.save()), before);
  }
});

const anyone = (game, side, rng) => shuffle(game.players.filter((id) => sideOf(id) === side), rng)[0];

// Plays at random, looking at everything that leaves the TV after each step.
function playOut(game, rng, look) {
  for (let steps = 0; !game.over; steps++) {
    assert.ok(steps < 2000, 'the game should end');
    const judge = game.phase === 'last' ? [0, 1].find((side) => game.left(side)) : game.side;
    const [asker, guesser] = [anyone(game, judge, rng), anyone(game, 1 - judge, rng)];
    const roll = rng();
    const kind = roll < 0.6 ? 'own' : roll < 0.985 ? 'blank' : 'trap';
    if (game.phase === 'clue') say(game, 1 + Math.floor(rng() * game.left(judge)));
    else if (game.phase === 'rest') rest(game);
    else if (roll < 0.1) stop(game, guesser);
    else if (roll < 0.3) game.act(guesser, { do: 'lift', i: open(game, asker, 'blank')[0] });
    else pick(game, open(game, asker, kind)[0] ?? open(game, asker, 'own')[0], guesser);
    look?.(game);
  }
}

test('nothing sent before the end depends on a map, beyond what the picks have shown', () => {
  let swaps = 0;
  for (let seed = 0; seed < 210; seed++) {
    const rng = mulberry32(seed);
    const game = make({ players: company(2 + (seed % 7)), level: seed % 4, rng });
    const across = game.players.filter((id) => sideOf(id) === 1);
    const seen = () => JSON.stringify([game.publicState(), game.events, ...across.map((id) => game.privateState(id))]);
    playOut(game, rng, () => {
      if (game.over) return;
      const [kinds] = game.maps;
      // What the second side cannot know about the first one's map: words nobody has tried there, and words the first side found.
      const untried = shuffle([...game.words.keys()].filter((i) => !game.found[i] && !game.misses[0][i]), rng);
      const foundByThem = shuffle([...game.words.keys()].filter((i) => game.found[i] && sideOf(game.found[i]) === 0), rng);
      for (const group of [untried, foundByThem]) {
        const before = seen();
        const was = [...kinds];
        group.forEach((i, k) => { kinds[i] = was[group[(k + 1) % group.length]]; });
        if (kinds.join() !== was.join()) swaps++;
        assert.equal(seen() === before, true);
        kinds.splice(0, 25, ...was);
      }
    });
  }
  assert.ok(swaps > 1000);
});

test('each phone is told its own map only, and both maps are shown at the end', () => {
  const game = make();
  assert.deepEqual(game.privateState(A), { map: game.maps[0] });
  assert.deepEqual(game.privateState(B), { map: game.maps[1] });
  assert.equal(game.publicState().maps, null);
  say(game);
  pick(game, open(game, A, 'trap')[0]);
  assert.deepEqual(game.publicState().maps, game.maps);
});

test('a game saved at any moment carries on the same', () => {
  const phases = new Set();
  for (let seed = 0; seed < 42; seed++) {
    const rng = mulberry32(seed);
    playOut(make({ players: company(2 + (seed % 7)), level: 3, rng }), rng, (game) => {
      const look = (g) => JSON.stringify([g.publicState(), ...g.players.map((id) => g.privateState(id)), g.over, g.result, g.keepsake]);
      const copy = Game.load(JSON.parse(JSON.stringify(game.save())), { rng });
      assert.equal(look(copy), look(game));
      assert.deepEqual(copy.events, []);
      phases.add(game.phase);
      if (game.over) return;
      for (const g of [game, copy]) {
        if (g.phase === 'guess') g.act(other(g.giver), { do: 'lift', i: open(g, g.giver, 'own')[0] });
        else if (g.phase === 'clue') wait(g, 8000, g.players.filter((id) => id !== g.giver));
      }
      assert.equal(look(copy), look(game));
    });
  }
  assert.equal([...phases].sort().join(), 'clue,guess,last,over,rest');
});

test('words from the last four boards are not dealt again', () => {
  const rng = mulberry32(11);
  let keepsake = null;
  const boards = [];
  for (let n = 0; n < 30; n++) {
    const game = make({ rng, keepsake });
    playOut(game, rng);
    const recent = boards.slice(-4).flat();
    assert.equal(game.words.some((word) => recent.includes(word)), false);
    boards.push(game.words);
    keepsake = JSON.parse(JSON.stringify(game.keepsake));
    assert.equal(keepsake.recent.length, Math.min(4, n + 1) * 25);
  }
});

test('the words are sound', () => {
  assert.ok(WORDS.length >= 420);
  assert.equal(new Set(WORDS).size, WORDS.length);
  assert.equal(WORDS.filter((word) => !/^[a-z]{3,9}$/.test(word)).join(), '');
  // Longer words that only look as if they grew from a shorter one.
  const strangers = ['castle', 'market', 'paddle', 'pickle', 'pine', 'pipe', 'racket', 'rocket', 'spine', 'tackle', 'tape'];
  const grown = WORDS.flatMap((word) => WORDS.filter((stem) => new RegExp(`^${stem}${stem.at(-1)}?(s|es|e?d|e?r|or|ing|e?y|ly|ist|ion|age|ment|ful|al|e?n|et|le|e)$`).test(word) && !strangers.includes(word)).map((stem) => `${stem} ${word}`));
  assert.equal(grown.join(), '');
});

// Made-up players, to check that nine clues can be won but not by sleepwalking. A clue for n words gets each of them
// across with a chance that falls as n grows. A pick that goes astray usually hits a blank, since givers steer clear of
// traps. Words left over from earlier clues are picked up half of the time, once the number has been reached.
function simulate(level, seed, players = [A, B]) {
  const rng = mulberry32(seed);
  const hands = mulberry32(seed + 1);
  const game = make({ players, level, rng });
  const across = [0, 0.95, 0.86, 0.72, 0.58];
  const owed = [0, 0];
  const attempt = (judge, chance) => {
    const [asker, who] = [anyone(game, judge, hands), anyone(game, 1 - judge, hands)];
    if (rng() < chance) return pick(game, open(game, asker, 'own')[0], who);
    const [traps, blanks] = ['trap', 'blank'].map((kind) => open(game, asker, kind));
    const kind = weighted({ trap: traps.length * 0.3, blank: blanks.length }, rng);
    return pick(game, (kind === 'trap' ? traps : blanks)[0], who);
  };
  while (!game.over) {
    const { side } = game;
    if (game.phase === 'rest') rest(game);
    else if (game.phase === 'last') {
      const judge = game.left(0) ? 0 : 1;
      attempt(judge, owed[judge]-- > 0 ? 0.7 : 0.35);
    } else {
      const n = Math.min(game.left(side), Number(weighted({ 1: 15, 2: 50, 3: 28, 4: 7 }, rng)));
      say(game, n);
      let got = 0;
      while (got < n && game.phase === 'guess') { attempt(side, across[n]); got = game.clues.at(-1).got; }
      if (game.phase === 'guess' && owed[side] > 0 && rng() < 0.5) { owed[side]--; attempt(side, 0.8); }
      if (got < n) owed[side] += n - got;
      stop(game);
    }
  }
  return game;
}

test('nine clues can be won, but not for certain', (t) => {
  const rounds = 2000;
  const wins = [0, 1, 2, 3].map((level) => {
    const titles = Array.from({ length: rounds }, (_, seed) => simulate(level, seed).result.title);
    const share = (title) => Math.round((100 * titles.filter((x) => x === title).length) / rounds);
    t.diagnostic(`level ${level}: won ${share('Cracked it')}%, trap ${share('A trap')}%, missed at the end ${share('So close')}%`);
    return share('Cracked it');
  });
  assert.ok(wins[0] >= 35 && wins[0] <= 75, `${wins[0]}% at level 0`);
  assert.ok(wins[0] > wins[1] && wins[1] > wins[2] && wins[2] > wins[3]);
});

// ---- three or more ----

test('even seats are one side and odd seats the other, and a side shares its map', () => {
  for (let n = 3; n <= 8; n++) {
    const game = make({ players: company(n) });
    for (const id of game.players) assert.deepEqual(map(game, id), game.maps[sideOf(id)]);
    const state = game.publicState();
    assert.equal([state.maps, state.misses.length, state.done.length, state.moves.length].join(), ',2,2,2');
  }
});

test('the clue goes from side to side, and round within each side', () => {
  const turns = (n, first) => givers(make({ players: company(n), first }), 8).map((id) => company(8).indexOf(id)).join('');
  assert.equal(turns(2, 0), '01010101');
  assert.equal(turns(2, 1), '10101010');
  assert.equal(turns(3, 0), '01210121');
  assert.equal(turns(3, 2), '21012101');
  assert.equal(turns(4, 3), '30123012');
  assert.equal(turns(5, 4), '41032143');
  assert.equal(turns(8, 5), '56701234');
});

test('only the giver gives the clue, and only the side across may guess', () => {
  const [, , C, D, E] = company(5);
  const game = make({ players: company(5) });
  for (const id of [B, C, D, E]) game.act(id, { do: 'clue', word: 'zz', n: 1 });
  assert.equal(game.phase, 'clue');
  say(game, 3);
  const [one, two, three] = open(game, A, 'own');
  for (const id of [A, C, E]) {
    game.act(id, { do: 'lift', i: one });
    pick(game, one, id);
  }
  assert.deepEqual(game.publicState().held, Object.fromEntries(company(5).map((id) => [id, null])));
  game.act(B, { do: 'lift', i: one });
  game.act(D, { do: 'lift', i: two });
  assert.equal(`${game.held[B]} ${game.held[D]}`, `${one} ${two}`, 'everybody sees whose hand is on what');
  pick(game, one, D);
  pick(game, three, B);
  assert.deepEqual([one, two, three].map((i) => game.found[i]), [D, null, B]);
  stop(game, C);
  assert.equal(game.phase, 'guess');
  stop(game, D);
  assert.equal(`${game.phase} ${game.giver}`, `clue ${B}`);
});

test('of two who pick at the same moment, only the first counts', () => {
  const [, , , D] = company(4);
  const start = () => {
    const game = make({ players: company(4) });
    say(game, 1);
    return { game, move: game.moves[1], own: open(game, A, 'own'), blanks: open(game, A, 'blank'), traps: open(game, A, 'trap') };
  };

  let { game, move, own, blanks, traps } = start();
  game.act(D, { do: 'lift', i: own[1] });
  pick(game, own[0], B, move);
  pick(game, own[1], D, move);
  assert.equal(`${game.clues[0].got} ${game.found[own[1]]} ${game.held[D]}`, `1 null ${own[1]}`, 'the second word is still in hand');
  stop(game, D, move);
  assert.equal(game.phase, 'guess');
  pick(game, own[1], D);
  assert.equal(game.clues[0].got, 2, 'and can be picked again');

  ({ game, move, own, blanks, traps } = start());
  pick(game, blanks[0], B, move);
  pick(game, traps[0], D, move);
  assert.equal(`${game.phase} ${game.miss}`, `rest ${blanks[0]}`);

  ({ game, move, own, blanks, traps } = start());
  right(game);
  move = game.moves[1];
  stop(game, B, move);
  pick(game, traps[0], D, move);
  stop(game, D, move);
  assert.equal(`${game.phase} ${game.giver}`, `clue ${B}`);
});

test('a pick or a stop that arrives turns later does nothing', () => {
  const [, , , D] = company(4);
  const game = make({ players: company(4) });
  say(game);
  right(game);
  const move = game.moves[1];
  stop(game, B);
  say(game);
  right(game);
  stop(game);
  say(game);
  assert.equal(`${game.phase} ${game.side}`, 'guess 0');
  pick(game, open(game, A, 'trap')[0], D, move);
  assert.equal(game.over, false);
  right(game);
  stop(game, D, move);
  assert.equal(game.phase, 'guess');
});

test('a word that is found leaves every hand, and other words stay lifted', () => {
  const [, , , D, , F] = company(6);
  const game = make({ players: company(6) });
  say(game, 2);
  const [one, two] = open(game, A, 'own');
  for (const [id, i] of [[B, one], [D, one], [F, two]]) game.act(id, { do: 'lift', i });
  pick(game, one, B);
  assert.deepEqual([B, D, F].map((id) => game.held[id]), [null, null, two]);
  pick(game, open(game, A, 'blank')[0], D);
  assert.ok(Object.values(game.held).every((i) => i === null), 'after a miss nobody holds anything');
});

test('a giver who is gone for a while hands over to somebody else on that side', () => {
  const [, , C, D, E] = company(5);
  const game = make({ players: company(5) });
  wait(game, 2000, [B, C, D, E]);
  assert.equal(game.giver, A, 'a moment does not count');
  wait(game, 1000);
  wait(game, 3500, [B, C, D, E]);
  assert.equal(game.giver, A, 'nor do two moments');
  wait(game, 1000, [B, C, D, E]);
  assert.equal(`${game.phase} ${game.giver} ${game.side}`, `clue ${C} 0`);
  assert.equal(types(game), 'turn');
  game.act(A, { do: 'clue', word: 'zz', n: 1 });
  assert.equal(game.phase, 'clue');
  wait(game, 100);
  assert.equal(givers(game, 5).join(), [C, B, E, D, A].join(), 'and has a turn again later');
});

test('whoever is gone when their turn comes is passed over at once', () => {
  const [, , C, D] = company(4);
  const game = make({ players: company(4) });
  say(game);
  blank(game);
  wait(game, 3000, [A, C, D]);
  assert.equal(game.giver, D);
  say(game);
  right(game);
  wait(game, 100);
  stop(game);
  assert.equal(givers(game, 3).join(), [C, B, A].join(), 'and is first in line once back');
});

test('when a whole side is gone the game waits for one of them', () => {
  const [, , C] = company(3);
  const game = make({ players: company(3) });
  wait(game, 60_000, [B]);
  wait(game, 60_000, []);
  assert.equal(`${game.phase} ${game.giver}`, `clue ${A}`);
  wait(game, 1000, [A, B]);
  assert.equal(game.giver, A);
  wait(game, 5000, [B, C]);
  assert.equal(game.giver, C);
  say(game);
  right(game);
  stop(game);
  wait(game, 60_000, [A, C]);
  assert.equal(`${game.phase} ${game.giver}`, `clue ${B}`, 'nobody can stand in for a side of one');
  assert.equal(types(game), 'turn clue lift right stop turn');
});

test('with two players the game waits for the giver for as long as it takes', () => {
  const game = make();
  wait(game, 60_000, [B]);
  assert.equal(`${game.phase} ${game.giver}`, `clue ${A}`);
  assert.equal(types(game), '');
});

test('in the last chance everybody may pick, by the map across', () => {
  const [, , C, D] = company(5);
  const game = make({ players: company(5), level: 3 });
  spend(game);
  const forRight = open(game, A, 'own', 'blank');
  const forLeft = open(game, B, 'own', 'blank');
  const moves = [...game.moves];
  game.act(C, { do: 'lift', i: forLeft[0] });
  game.act(D, { do: 'lift', i: forRight[0] });
  pick(game, forLeft[0], C, moves[0]);
  pick(game, forRight[0], D, moves[1]);
  assert.equal(`${game.found[forLeft[0]]} ${game.found[forRight[0]]}`, `${C} ${D}`, 'the sides do not get in each other\'s way');
  pick(game, open(game, B, 'trap')[0], A, moves[0]);
  assert.equal(game.over, false, 'but two on one side do');
  const [miss] = open(game, A, 'blank');
  pick(game, miss, B);
  assert.equal(`${game.result.title} ${game.misses[1][miss]} ${game.publicState().miss}`, `So close null ${miss}`);
  assert.equal(sideOf(game.misses[0][miss]), 0);
});

test('a side plays as one: with more people every game ends just as it does with two', (t) => {
  for (const n of [3, 5, 8]) {
    let gave = 0;
    for (let seed = 0; seed < 400; seed++) {
      const game = simulate(seed % 4, seed, company(n));
      assert.deepEqual(game.result.title, simulate(seed % 4, seed).result.title);
      gave += new Set(game.clues.map((clue) => clue.by)).size / n / 400;
    }
    t.diagnostic(`${n} players: ${Math.round(100 * gave)}% of them give a clue in a game`);
  }
});
