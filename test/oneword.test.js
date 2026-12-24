import assert from 'node:assert/strict';
import test from 'node:test';
import { Game, clash } from '../docs/games/oneword/logic.js';
import { WORDS } from '../docs/games/oneword/words.js';
import { mulberry32, shuffle, weighted } from '../docs/shared/rng.js';

const [A, B] = ['anna', 'bert'];
const make = ({ level = 0, recent = [], seed = 7, ...over } = {}) => new Game({ players: [A, B], plushies: ['henry', 'peter'], round: 0, first: 0, rng: mulberry32(seed), keepsake: { level, recent }, ...over });
const other = (id) => (id === A ? B : A);
const map = (game, id) => game.privateState(id).map;
// The words of a kind on one player's map that are still on the board, and if asked, of a kind on the other's too.
const open = (game, id, kind, others) => [...game.words.keys()].filter((i) => map(game, id)[i] === kind && !game.found[i]
  && !game.misses[id].includes(i) && (!others || map(game, other(id))[i] === others));
const types = (game) => game.events.splice(0).map((e) => e.type).join(' ');

let clock = 1000;
const rest = (game) => { game.tick(clock); game.tick(clock += 10_000); };
const say = (game, n = 1, word = 'zz') => game.act(game.giver, { do: 'clue', word, n });
const pick = (game, i, who = game.guesser) => game.act(who, { do: 'pick', i });
const right = (game) => pick(game, open(game, game.giver, 'own')[0]);
const blank = (game) => pick(game, open(game, game.giver, 'blank')[0]);
// Gives clues and misses on purpose until there are none left.
function spend(game) {
  while (game.phase !== 'last') { say(game); blank(game); rest(game); }
}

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
  const mine = [A, B].map((id) => game.left(id));
  say(game);
  pick(game, both);
  assert.deepEqual([A, B].map((id) => game.left(id)), mine.map((n) => n - 1));
});

test('a blank ends the turn and is marked as not one of this giver\'s', () => {
  const game = make();
  const [hers] = open(game, A, 'blank', 'own');
  say(game, 2);
  pick(game, hers);
  let state = game.publicState();
  assert.equal(`${state.phase} ${state.miss}`, `rest ${hers}`);
  assert.deepEqual(state.misses, { [A]: [hers], [B]: [] });
  assert.equal(types(game), 'clue lift miss');
  rest(game);
  state = game.publicState();
  assert.equal(`${state.phase} ${state.giver} ${state.guesser} ${state.miss}`, `clue ${B} ${A} null`);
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
  game.act(game.guesser, { do: 'stop' });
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
  game.act(B, { do: 'stop' });
  assert.equal(game.phase, 'guess');
  right(game);
  game.act(A, { do: 'stop' });
  assert.equal(game.phase, 'guess');
  game.act(B, { do: 'lift', i: open(game, A, 'own')[0] });
  game.act(B, { do: 'stop' });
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
  game.act(B, { do: 'pick', i: second });
  assert.equal(game.held[B], null);
});

test('a giver with nothing left is skipped, and the turn ends when their last word is found', () => {
  const game = make();
  say(game, 9);
  while (game.phase === 'guess') right(game);
  assert.equal(game.left(A), 0);
  let state = game.publicState();
  assert.equal(`${state.phase} ${state.miss} ${state.done[A]} ${state.done[B]}`, 'rest null true false');
  rest(game);
  assert.equal(game.giver, B);
  assert.equal(game.left(B), 6);
  say(game, 2);
  right(game);
  game.act(A, { do: 'stop' });
  state = game.publicState();
  assert.equal(`${state.phase} ${state.giver}`, `clue ${B}`);
});

test('finding all fifteen wins, moves up a level, and says how many clues were left', () => {
  for (const [level, wasted, note] of [[0, 0, '7 clues to spare'], [0, 6, '1 clue to spare'], [3, 4, 'On the last clue']]) {
    const game = make({ level });
    for (let i = 0; i < wasted; i++) { say(game); blank(game); rest(game); }
    while (!game.over) {
      if (game.phase === 'clue') say(game, game.left(game.giver));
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
  assert.equal(`${state.phase} ${state.giver} ${state.guesser} ${state.clues.length}`, 'last null null 6');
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
    const who = game.left(A) ? B : A;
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
  game.tick(5000);
  game.tick(5100);
  const before = JSON.stringify(game.save());
  for (const id of [A, B]) for (const msg of [{ do: 'clue', word: 'zz', n: 1 }, { do: 'lift', i: 1 }, { do: 'pick', i: 1 }, { do: 'stop' }]) game.act(id, msg);
  assert.equal(JSON.stringify(game.save()), before);
  game.tick(9000);
  assert.equal(game.phase, 'clue');
});

test('rubbish from a phone never throws or changes anything', () => {
  const rubbish = [null, undefined, 3, 'clue', {}, { do: 'constructor' }, { do: 'act' }, { do: 'clue', word: {}, n: {} }, { do: 'lift', i: [1] }, { do: 'pick', i: null }, { do: 'pick', i: '1' }, { do: 'pick', i: 25 }];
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
    for (const msg of [{ do: 'pick', i: 1 }, { do: 'lift', i: 1 }]) game.act('zed', msg);
    assert.equal(JSON.stringify(game.save()), before);
  }
});

// Plays at random, looking at everything that leaves the TV after each step.
function playOut(game, rng, look) {
  for (let steps = 0; !game.over; steps++) {
    assert.ok(steps < 2000, 'the game should end');
    const judge = game.phase === 'last' ? [A, B].find((id) => game.left(id)) : game.giver;
    const roll = rng();
    const kind = roll < 0.6 ? 'own' : roll < 0.985 ? 'blank' : 'trap';
    if (game.phase === 'clue') say(game, 1 + Math.floor(rng() * game.left(judge)));
    else if (game.phase === 'rest') rest(game);
    else if (roll < 0.1) game.act(other(judge), { do: 'stop' });
    else pick(game, open(game, judge, kind)[0] ?? open(game, judge, 'own')[0], other(judge));
    look?.(game);
  }
}

test('nothing sent before the end depends on a map, beyond what the picks have shown', () => {
  const seen = (game) => JSON.stringify([game.publicState(), game.events, game.privateState(B)]);
  let swaps = 0;
  for (let seed = 0; seed < 150; seed++) {
    const rng = mulberry32(seed);
    const game = make({ level: seed % 4, rng });
    playOut(game, rng, () => {
      if (game.over) return;
      const kinds = game.maps[A];
      // What B cannot know about A's map: words nobody has tried for A, and words found by A for B.
      const untried = shuffle([...game.words.keys()].filter((i) => !game.found[i] && !game.misses[A].includes(i)), rng);
      const foundByA = shuffle([...game.words.keys()].filter((i) => game.found[i] === A), rng);
      for (const group of [untried, foundByA]) {
        const before = seen(game);
        const was = [...kinds];
        group.forEach((i, k) => { kinds[i] = was[group[(k + 1) % group.length]]; });
        if (kinds.join() !== was.join()) swaps++;
        assert.equal(seen(game) === before, true);
        kinds.splice(0, 25, ...was);
      }
    });
  }
  assert.ok(swaps > 1000);
});

test('each phone is told its own map only, and both maps are shown at the end', () => {
  const game = make();
  assert.deepEqual(game.privateState(A), { map: game.maps[A] });
  assert.deepEqual(game.privateState(B), { map: game.maps[B] });
  assert.equal(game.publicState().maps, null);
  say(game);
  pick(game, open(game, A, 'trap')[0]);
  assert.deepEqual(game.publicState().maps, game.maps);
});

test('a game saved at any moment carries on the same', () => {
  const phases = new Set();
  for (let seed = 0; seed < 40; seed++) {
    const rng = mulberry32(seed);
    playOut(make({ level: 3, rng }), rng, (game) => {
      const look = (g) => JSON.stringify([g.publicState(), g.privateState(A), g.privateState(B), g.over, g.result, g.keepsake]);
      const copy = Game.load(JSON.parse(JSON.stringify(game.save())), { rng });
      assert.equal(look(copy), look(game));
      assert.deepEqual(copy.events, []);
      phases.add(game.phase);
      if (game.over) return;
      for (const g of [game, copy]) if (g.phase === 'guess') g.act(g.guesser, { do: 'lift', i: open(g, g.giver, 'own')[0] });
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

// A made-up pair, to check that nine clues can be won but not by sleepwalking. A clue for n words gets each of them
// across with a chance that falls as n grows. A pick that goes astray usually hits a blank, since givers steer clear of
// traps. Words left over from earlier clues are picked up half of the time, once the number has been reached.
function simulate(level, seed) {
  const rng = mulberry32(seed);
  const game = make({ level, rng });
  const across = [0, 0.95, 0.86, 0.72, 0.58];
  const owed = { [A]: 0, [B]: 0 };
  const attempt = (who, judge, chance) => {
    if (rng() < chance) return pick(game, open(game, judge, 'own')[0], who);
    const [traps, blanks] = ['trap', 'blank'].map((kind) => open(game, judge, kind));
    const kind = weighted({ trap: traps.length * 0.3, blank: blanks.length }, rng);
    return pick(game, (kind === 'trap' ? traps : blanks)[0], who);
  };
  while (!game.over) {
    const { giver, guesser } = game;
    if (game.phase === 'rest') rest(game);
    else if (game.phase === 'last') {
      const judge = game.left(A) ? A : B;
      attempt(other(judge), judge, owed[judge]-- > 0 ? 0.7 : 0.35);
    } else {
      const n = Math.min(game.left(giver), Number(weighted({ 1: 15, 2: 50, 3: 28, 4: 7 }, rng)));
      say(game, n);
      let got = 0;
      while (got < n && game.phase === 'guess') { attempt(guesser, giver, across[n]); got = game.clues.at(-1).got; }
      if (game.phase === 'guess' && owed[giver] > 0 && rng() < 0.5) { owed[giver]--; attempt(guesser, giver, 0.8); }
      if (got < n) owed[giver] += n - got;
      game.act(guesser, { do: 'stop' });
    }
  }
  return game.result;
}

test('nine clues can be won, but not for certain', (t) => {
  const rounds = 2000;
  const wins = [0, 1, 2, 3].map((level) => {
    const titles = Array.from({ length: rounds }, (_, seed) => simulate(level, seed).title);
    const share = (title) => Math.round((100 * titles.filter((x) => x === title).length) / rounds);
    t.diagnostic(`level ${level}: won ${share('Cracked it')}%, trap ${share('A trap')}%, missed at the end ${share('So close')}%`);
    return share('Cracked it');
  });
  assert.ok(wins[0] >= 35 && wins[0] <= 75, `${wins[0]}% at level 0`);
  assert.ok(wins[0] > wins[1] && wins[1] > wins[2] && wins[2] > wins[3]);
});
