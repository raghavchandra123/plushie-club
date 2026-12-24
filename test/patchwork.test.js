import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBoard, makeQuilt, nextStep, search, stockOf } from '../docs/games/patchwork/board.js';
import { COMMON, EVERYDAY, Lexicon, pack, RARE } from '../docs/games/patchwork/lexicon.js';
import { Game } from '../docs/games/patchwork/logic.js';
import { RUDE, WORDS } from '../docs/games/patchwork/words.js';
import { mulberry32 } from '../docs/shared/rng.js';

const lexicon = new Lexicon(WORDS);
const rude = new Lexicon(RUDE);
const shelf = { lexicon, rude, stock: stockOf(lexicon) };
const players = ['ann', 'bob'];
const SIZES = [3, 4, 5];

const start = ({ round = 0, first = 0, seed = 1 } = {}) => new Game({ players, round, first, rng: mulberry32(seed) });

// C A T
// S R E
// O D N
const CARDS = ['C', 'A', 'T', 'S', 'R', 'E', 'O', 'D', 'N'];
const on = (letters, extra = {}) => Game.load({ ...start().save(), size: Math.sqrt(letters.length), letters, stitched: letters.map(() => false), ...extra });
const wait = (game) => { game.tick(1000); game.tick(20_000); };
const say = (game, who, what, rest = {}) => game.act(who, { do: what, n: game.publicState().moves, ...rest });
const tap = (game, who, at) => say(game, who, 'add', { at });
const letters = (game) => { const { path, letters: all } = game.publicState(); return path.map((p) => all[p.at]).join(''); };
const tapAll = (game, cells) => cells.forEach((at) => tap(game, game.publicState().turn, at));

// ---- words ----

test('the packed list reads back exactly', () => {
  const words = [['car', 2], ['card', 1], ['cards', 0], ['care', 2], ['dot', 0], ['queen', 1]];
  const small = new Lexicon(pack(words));
  for (const [word, level] of words) assert.equal(small.level(word), level, word);
  for (const word of ['ca', 'cared', 'do', 'x', 'dots']) assert.equal(small.level(word), -1, word);
  assert.equal(small.list(COMMON).join(' '), 'car card care queen');
});

test('British and American spellings are both words, and only British ones are familiar', () => {
  for (const word of ['colour', 'grey', 'apologise', 'jumper', 'cat', 'house']) assert.ok(lexicon.level(word) >= COMMON, word);
  for (const word of ['color', 'gray', 'apologize', 'aalii']) assert.ok(lexicon.level(word) >= RARE, word);
  assert.equal(lexicon.level('color'), RARE);
  for (const word of ['at', 'xzq', 'london', 'ok']) assert.equal(lexicon.level(word), -1, word);
});

test('no familiar word is rude, or contains one that is', () => {
  const bad = rude.list(RARE);
  assert.ok(bad.length > 50);
  assert.equal(lexicon.list(COMMON).filter((word) => bad.some((b) => word.includes(b))).length, 0);
});

// ---- boards ----

test('every board can be finished with familiar words, and nothing on it is a dead end', () => {
  for (const size of SIZES) {
    for (let seed = 0; seed < 300; seed++) {
      const quilt = makeBoard(size, shelf, mulberry32(seed));
      const words = quilt.letters.map(() => new Set());
      const starts = new Set();
      search(quilt, lexicon, COMMON, [], (path, node) => {
        const length = path.map((at) => quilt.letters[at]).join('').length;
        if (length >= 3 && length <= 7) path.forEach((at) => words[at].add(node));
      });
      search(quilt, lexicon, RARE, [], (path) => { starts.add(path[0]); });
      assert.ok(words.every((w) => w.size >= 2), `size ${size} seed ${seed}: a patch in fewer than two familiar words`);
      assert.equal(starts.size, size * size, `size ${size} seed ${seed}: a patch no word starts from`);
      assert.equal(search(quilt, rude, RARE, [], () => true), false, `size ${size} seed ${seed}: a rude word`);
      const vowels = quilt.letters.filter((l) => 'AEIOU'.includes(l)).length / quilt.letters.length;
      assert.ok(vowels >= 0.25 && vowels <= 0.5, `size ${size} seed ${seed}: ${vowels} vowels`);
    }
  }
});

test('boards are quick to make', () => {
  for (const size of SIZES) {
    const times = Array.from({ length: 100 }, (_, seed) => {
      const from = performance.now();
      makeBoard(size, shelf, mulberry32(9000 + seed));
      return performance.now() - from;
    }).sort((a, b) => a - b);
    assert.ok(times[95] < 100, `size ${size}: ${times[95].toFixed(1)} ms`);
  }
});

test('boards differ, even when the dice are stuck', () => {
  assert.notEqual(start({ seed: 1 }).letters.join(''), start({ seed: 2 }).letters.join(''));
  assert.equal(new Game({ players, round: 4, first: 0, rng: () => 0.5 }).letters.length, 16);
});

test('Qu is one patch and two letters', () => {
  const quilt = makeQuilt(3, ['Qu', 'I', 'T', 'E', 'N', 'S', 'A', 'R', 'D']);
  const found = new Set();
  search(quilt, lexicon, EVERYDAY, [0], (path) => { found.add(path.map((at) => quilt.letters[at]).join('').toLowerCase()); });
  assert.ok(found.has('quit'));
  assert.ok(found.has('quiet') === false, 'the letters are not joined up for that');
});

test('the lamp follows one familiar word to its end, wherever it is picked up', () => {
  const quilt = makeQuilt(3, CARDS);
  const path = [];
  const stitched = CARDS.map(() => false);
  for (let step = nextStep(quilt, lexicon, path, stitched); step !== 'finish'; step = nextStep(quilt, lexicon, path, stitched)) path.push(step);
  assert.ok(lexicon.level(path.map((at) => CARDS[at]).join('').toLowerCase()) >= COMMON);
  assert.ok(path.length >= 5, 'it covers many patches');
});

// ---- the rules ----

test('the first quilt is 3 by 3, then 4 by 4 twice, then 5 by 5 and 4 by 4 in turn', () => {
  assert.equal([0, 1, 2, 3, 4, 5, 6].map((round) => start({ round }).publicState().size).join(''), '3445454');
});

test('players add one letter each, in turn', () => {
  const game = on(CARDS);
  assert.equal(game.publicState().turn, 'ann');
  tap(game, 'bob', 0);
  assert.equal(letters(game), '', 'not his turn');
  tap(game, 'ann', 0);
  assert.equal(letters(game), 'C');
  assert.equal(game.publicState().turn, 'bob');
  tap(game, 'ann', 1);
  assert.equal(letters(game), 'C', 'no second letter');
  tap(game, 'bob', 1);
  assert.equal(letters(game), 'CA');
  assert.equal(game.publicState().path.map((p) => p.by).join(), 'ann,bob');
});

test('the second player can be the one to start', () => {
  assert.equal(on(CARDS, { turn: 1 }).publicState().turn, 'bob');
  assert.equal(start({ first: 1 }).publicState().turn, 'bob');
});

test('only an unused neighbour can be added', () => {
  const game = on(CARDS);
  tapAll(game, [0, 1]);
  for (const at of [0, 1, 6, 8, -1, 9, 1.5, '4', null, undefined, NaN, {}]) tap(game, 'ann', at);
  assert.equal(letters(game), 'CA');
  tap(game, 'ann', 4);
  assert.equal(letters(game), 'CAR');
});

test('nonsense and late messages are ignored', () => {
  const game = on(CARDS);
  for (const msg of [undefined, null, {}, 7, { do: 'add' }, { do: 'add', at: 0 }, { do: 'add', at: 0, n: 5 }, { do: 'dance', n: 0 }, { do: 'finish', n: 0 }, { do: 'cut', n: 0 }]) game.act('ann', msg);
  game.act('nobody', { do: 'add', at: 0, n: 0 });
  assert.equal(letters(game), '');
  assert.equal(game.publicState().threads.length, 0);
  tap(game, 'ann', 0);
  game.act('bob', { do: 'add', at: 1, n: 0 });
  assert.equal(letters(game), 'C', 'meant for an earlier moment');
});

test('a word can be finished instead of adding a letter, and that uses the turn', () => {
  const game = on(CARDS);
  tapAll(game, [0, 1]);
  assert.equal(game.publicState().finishable, false);
  say(game, 'ann', 'finish');
  assert.equal(game.publicState().phase, 'play', 'CA is not a word');
  tap(game, 'ann', 4);
  assert.equal(game.publicState().finishable, true);
  say(game, 'ann', 'finish');
  assert.equal(game.publicState().phase, 'play', 'not her turn');
  say(game, 'bob', 'finish');
  assert.equal(game.publicState().phase, 'sewn');
  assert.equal(game.publicState().stitched.map(Number).join(''), '110010000');
  assert.equal(letters(game), 'CAR', 'the word stays up for a moment');
  tap(game, 'ann', 8);
  assert.equal(letters(game), 'CAR');
  wait(game);
  assert.equal(letters(game), '');
  assert.equal(game.publicState().turn, 'ann');
  assert.equal(game.publicState().threads.map((t) => `${t.kind} ${t.letters.join('')} ${t.first}`).join(), 'sewn CAR ann');
});

test('a word that nothing can extend finishes by itself', () => {
  const game = on(CARDS);
  tapAll(game, [0, 1, 4, 7]);
  assert.equal(game.publicState().phase, 'play', 'CARD could still be CARDS');
  tap(game, 'ann', 3);
  assert.equal(game.publicState().phase, 'sewn');
  wait(game);
  assert.equal(game.publicState().turn, 'bob');
});

test('letters that cannot become a word tangle at once', () => {
  const game = on(CARDS);
  tapAll(game, [0, 3]);
  assert.equal(game.publicState().phase, 'tangled');
  assert.equal(letters(game), 'CS');
  assert.equal(game.publicState().stitched.some(Boolean), false);
  assert.equal(game.publicState().turn, 'ann');
  assert.equal(game.events.at(-1).type, 'tangled');
  wait(game);
  assert.equal(letters(game), '');
  assert.equal(game.publicState().threads[0].kind, 'tangled');
});

test('it only tangles when no path is left, not when the word is merely hard to see', () => {
  const game = on(['C', 'A', 'T', 'X', 'X', 'X', 'X', 'X', 'X']);
  tapAll(game, [0, 1]);
  assert.equal(game.publicState().phase, 'play');
  tap(game, 'ann', 2);
  assert.equal(game.publicState().phase, 'sewn', 'CAT, and nothing follows');
});

test('scissors drop the word, use a thread and pass the turn', () => {
  const game = on(CARDS);
  tapAll(game, [0, 1]);
  say(game, 'ann', 'cut');
  assert.equal(game.publicState().phase, 'cut');
  wait(game);
  assert.equal(letters(game), '');
  assert.equal(game.publicState().turn, 'bob');
  assert.equal(game.publicState().threads[0].kind, 'cut');
});

test('stitched patches can be used again', () => {
  const game = on(CARDS);
  tapAll(game, [0, 1, 4]);
  say(game, 'bob', 'finish');
  wait(game);
  tapAll(game, [0, 1, 2]);
  assert.equal(letters(game), 'CAT');
});

test('the lamp lights a patch for the person who asked, and nobody else', () => {
  const game = on(CARDS);
  say(game, 'bob', 'hint');
  assert.equal(game.privateState('bob').hint, null, 'not his turn');
  say(game, 'ann', 'hint');
  const { hint } = game.privateState('ann');
  assert.ok(Number.isInteger(hint));
  assert.equal(game.privateState('bob').hint, null);
  assert.equal(JSON.stringify(game.publicState()).includes('hint'), false);
  assert.equal(game.publicState().threads.length, 0, 'it is free');
  assert.equal(game.publicState().turn, 'ann');
  tap(game, 'ann', hint);
  assert.equal(game.privateState('ann').hint, null, 'it goes out after a move');
  assert.equal(game.privateState('bob').hint, null);
});

test('the lamp points at the tick when the word is as good as it gets', () => {
  const game = on(['C', 'A', 'T', 'X', 'X', 'S', 'X', 'X', 'X'], { stitched: [false, false, false, true, true, true, true, true, true] });
  tapAll(game, [0, 1, 2]);
  assert.equal(game.publicState().phase, 'play', 'CATS is still possible');
  say(game, 'bob', 'hint');
  assert.equal(game.privateState('bob').hint, 'finish');
});

test('the lamp never leaves a good word for a strange one', () => {
  const game = on(['C', 'A', 'X', 'X', 'R', 'X', 'X', 'L', 'X']);
  tapAll(game, [0, 1, 4]);
  assert.equal(game.publicState().phase, 'play', 'CARL is a word, just not one that people know');
  say(game, 'bob', 'hint');
  assert.equal(game.privateState('bob').hint, 'finish');
});

test('the quilt is done when every patch is stitched', () => {
  const game = on(['C', 'A', 'T', 'X', 'X', 'X', 'X', 'X', 'X'], { stitched: [false, false, false, true, true, true, true, true, true] });
  tapAll(game, [0, 1, 2]);
  assert.equal(game.over, false, 'the last word is shown first');
  wait(game);
  assert.equal(game.over, true);
  assert.equal(game.stars, 3);
  assert.equal(game.publicState().phase, 'done');
  assert.equal(game.keepsake.letters.join(''), 'CATXXXXXX');
  assert.equal(game.keepsake.size, 3);
});

test('stars fall as threads are used', () => {
  const stars = (used) => {
    const thread = { kind: 'cut', letters: ['C'], first: 'ann' };
    const game = on(['C', 'A', 'T', 'X', 'X', 'X', 'X', 'X', 'X'], { limits: [3, 5], threads: Array(used - 1).fill(thread), stitched: [false, false, false, true, true, true, true, true, true] });
    tapAll(game, [0, 1, 2]);
    wait(game);
    return game.stars;
  };
  assert.equal([1, 3, 4, 5, 6, 20].map(stars).join(''), '332211');
});

test('a saved game carries on from the same place, even in the middle of a word', () => {
  const game = start({ round: 3, seed: 5 });
  say(game, 'ann', 'hint');
  tap(game, 'ann', game.privateState('ann').hint);
  say(game, 'bob', 'hint');
  const copy = Game.load(JSON.parse(JSON.stringify(game.save())));
  assert.equal(JSON.stringify(copy.publicState()), JSON.stringify(game.publicState()));
  assert.equal(copy.privateState('bob').hint, game.privateState('bob').hint);
  tap(copy, 'bob', copy.privateState('bob').hint);
  assert.equal(copy.publicState().path.length, 2);
});

test('a save made while a word is being shown moves on after loading', () => {
  const game = on(CARDS);
  tapAll(game, [0, 3]);
  game.tick(5000);
  const copy = Game.load(JSON.parse(JSON.stringify(game.save())));
  wait(copy);
  assert.equal(copy.publicState().phase, 'play');
});

// ---- whole games ----

test('two people who only follow the lamp always finish, with three stars', () => {
  for (const round of [0, 1, 3]) {
    for (let seed = 0; seed < 60; seed++) {
      const game = start({ round, seed });
      for (let i = 0; i < 400 && !game.over; i++) {
        const { turn, phase } = game.publicState();
        if (phase !== 'play') { wait(game); continue; }
        say(game, turn, 'hint');
        const { hint } = game.privateState(turn);
        if (hint === 'finish') say(game, turn, 'finish');
        else tap(game, turn, hint);
      }
      assert.ok(game.over, `round ${round} seed ${seed} never ended`);
      assert.equal(game.stars, 3, `round ${round} seed ${seed}`);
      assert.ok(game.publicState().threads.every((t) => t.kind === 'sewn'));
    }
  }
});

// A pair who know most familiar words, only notice some of them, aim for bare patches, and cannot talk.
function playAsPeople(round, seed) {
  const rng = mulberry32(seed + 5000);
  const game = start({ round, seed });
  const knows = (who, node) => mulberry32(node * 104729 + (who === 'ann' ? 1 : 2))() < (lexicon.levels[node] === EVERYDAY ? 0.97 : 0.7);
  for (let i = 0; i < 3000 && !game.over; i++) {
    const { phase, turn, letters: all, stitched, path, finishable, size } = game.publicState();
    if (phase !== 'play') { wait(game); continue; }
    const from = path.map((p) => p.at);
    const bare = (cells) => cells.filter((at) => !stitched[at]).length;
    const seen = [];
    search(makeQuilt(size, all), lexicon, COMMON, from, (cells, node) => {
      const hard = Math.max(0, cells.length - 2 - from.length * 0.7);
      if (cells.length <= 7 && knows(turn, node) && rng() < 0.65 ** hard) seen.push({ at: cells[from.length], weight: (bare(cells) + 0.15) ** 2, bare: bare(cells) });
    });
    if (finishable && (rng() < 0.35 || !seen.some((word) => word.bare > bare(from)))) say(game, turn, 'finish');
    else if (seen.length) {
      let roll = rng() * seen.reduce((sum, word) => sum + word.weight, 0);
      tap(game, turn, seen.find((word) => (roll -= word.weight) <= 0).at);
    } else if (from.length && rng() < 0.6) say(game, turn, 'cut');
    else {
      say(game, turn, 'hint');
      tap(game, turn, game.privateState(turn).hint);
    }
  }
  assert.ok(game.over, `round ${round} seed ${seed} never ended`);
  return game.stars;
}

test('a plausible pair usually earns two stars, and has to work for three', () => {
  for (const round of [0, 1, 3]) {
    const stars = Array.from({ length: 200 }, (_, seed) => playAsPeople(round, seed));
    const share = (n) => stars.filter((s) => s >= n).length / stars.length;
    assert.ok(share(2) > 0.7, `round ${round}: two stars ${share(2)}`);
    assert.ok(share(3) > 0.1 && share(3) < 0.5, `round ${round}: three stars ${share(3)}`);
  }
});
