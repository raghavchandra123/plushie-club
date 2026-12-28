import { check, sleep, start, until } from './kit.mjs';

// One evening with all the games in a row. The turns are played on the TV itself, by the real rules, to save time:
// every game has a test of its own that taps its way through on the phones.
// Usage: node tools/guard.mjs node test/e2e/evening.mjs [phones]     With "phones" there is no TV.
const { tv, inClub, pair, open, done } = await start({ onPhones: process.argv[2] === 'phones' ? 'henry' : null });
const phones = await pair();
const club = tv ?? phones[0];
const boasts = () => club.$$eval('.game-card small', (all) => all.map((n) => n.textContent).join(' | '));
const over = () => until(() => inClub(({ club }) => club.game?.over), 20_000);
const go = async (what) => {
  for (const page of phones) await page.waitForSelector('.ending-buttons', { timeout: 12_000 });
  if (!tv) check('with how it went on both phones', (await Promise.all(phones.map((page) => page.$('.ending-sheet > *')))).every(Boolean));
  await phones[0].tap(what === 'again' ? '.ending-buttons .chip' : '.ending-buttons .chip.quiet');
};
const inMenu = async () => {
  for (const page of phones) await page.waitForSelector('.cards', { timeout: 8000 });
  await tv?.waitForSelector('.game-cards', { timeout: 8000 });
};
const ending = () => club.$eval('.ending', (n) => n.textContent);

check('an evening starts with an empty book', await boasts() === ' |  |  |  |  |  | ');

// Say One Word: the first game is won, and the next is lost to a trap.
const starters = [];
await open(phones, 'oneword');
starters.push(await inClub(({ club }) => club.players.findIndex((p) => p.id === club.game.giver)));
await inClub(({ club }) => {
  const { game } = club;
  for (let clock = 0; !game.over;) {
    const { giver, side, players } = game;
    if (game.phase === 'clue') club.act(giver, { do: 'clue', word: 'zz', n: game.left(side) });
    else if (game.phase === 'guess') club.act(players[1 - side], { do: 'pick', i: game.maps[side].findIndex((kind, i) => kind === 'own' && !game.found[i]), move: game.moves[1 - side] });
    else club.tick(clock += 5000);
  }
});
check('Say One Word is won', await over() && await until(async () => (await ending().catch(() => '')).includes('Cracked it'), 8000));
await go('home');
await inMenu();
check('the book says that the next one is level 2', await boasts() === ' | Level 2 |  |  |  |  | ', await boasts());

await open(phones, 'oneword');
starters.push(await inClub(({ club }) => club.players.findIndex((p) => p.id === club.game.giver)));
check('which has eight clues', await inClub(({ club }) => club.game.limit) === 8);
check('and the other player goes first', starters.join() === '0,1', starters.join());
await inClub(({ club }) => {
  const { giver, side, players, maps, moves } = club.game;
  club.act(giver, { do: 'clue', word: 'zz', n: 1 });
  club.act(players[1 - side], { do: 'pick', i: maps[side].indexOf('trap'), move: moves[1 - side] });
});
check('a trap loses it', await over());
await go('home');
await inMenu();
check('and the level goes down again', await boasts() === ' |  |  |  |  |  | ', await boasts());

// Patchwork: one word is sewn, and then the needles go.
await open(phones, 'patchwork');
await inClub(async ({ club }) => {
  const { search } = await import(new URL('games/patchwork/board.js', document.baseURI));
  const { Lexicon, COMMON } = await import(new URL('games/patchwork/lexicon.js', document.baseURI));
  const { WORDS } = await import(new URL('games/patchwork/words.js', document.baseURI));
  const { game } = club;
  const act = (msg) => club.act(game.state.players[game.state.turn], { ...msg, n: game.state.moves });
  let word = null;
  search(game.quilt, new Lexicon(WORDS), COMMON, [], (path) => { word = [...path]; return true; });
  word.forEach((at) => act({ do: 'add', at }));
  act({ do: 'sew', cloth: 2 });
});
const playing = () => until(() => inClub(({ club }) => club.game.state.phase === 'play'), 8000);
for (let i = 0; i < 3; i++) {
  await playing();
  await inClub(({ club }) => {
    const { state } = club.game;
    const act = (msg) => club.act(state.players[state.turn], { ...msg, n: state.moves });
    act({ do: 'add', at: state.letters.findIndex((_, at) => club.game.canAdd(at)) });
    act({ do: 'cut' });
  });
}
check('Patchwork is lost with three broken needles', await over() && await until(async () => (await ending().catch(() => '')).includes('Frayed'), 8000));
await go('home');
await inMenu();
check('its best score is in the book', /^Best \d+ \|  \|  \|  \|  \|  \| $/.test(await boasts()), await boasts());
if (tv) check('and what was sewn hangs on the wall', await tv.$$eval('.framed-quilt i', (all) => all.filter((n) => n.style.background).length) >= 4);

// Six Figures: two matches, and only one of them ever makes a number.
async function match(best) {
  await until(() => inClub(({ club }) => club.game && !club.game.over), 8000);
  return inClub(({ club }, seat) => {
    const { game } = club;
    const { state } = game;
    for (let i = 0; i < 99 && !(game.isLast && state.phase === 'show'); i++) {
      const { round } = state;
      if (state.phase === 'pick') club.act(state.players[game.chooser], { do: 'large', n: 2, round });
      else if (state.phase === 'show') club.act(state.players[0], { do: 'next', round });
      else {
        if (state.phase === 'count') club.act(state.players[seat], { do: 'work', way: state.way, n: 1, round });
        game.next();
      }
    }
  }, best);
}
await open(phones, 'figures');
await match(1);
check('Peter wins at Six Figures', await over() && await until(async () => (await ending().catch(() => '')).includes('Peter wins'), 12_000));
await go('again');
await until(() => inClub(({ club }) => club.game && !club.game.over), 8000);
check('playing again starts from nothing, and the other one chooses first', await inClub(({ club }) => `${club.game.state.scores.join()} ${club.game.chooser}`) === '0,0 1');
await match(0);
check('and Mr. Henry wins the next', await over() && await until(async () => (await ending().catch(() => '')).includes('Mr. Henry wins'), 12_000));
await go('home');
await inMenu();
check('the book says one all', (await boasts()).endsWith('| 1 all |  |  |  | '), await boasts());

// After Hours: the last crumb of the last room.
await open(phones, 'afterhours');
await inClub(({ club }) => {
  const { game } = club;
  game.enter(4);
  const { state } = game;
  state.food = state.food.map((_, at) => (at === 16 * 27 + 9 ? 1 : 0));
  Object.assign(state, { left: 1, timer: 0 });
  club.act(club.lineup[0], { do: 'go', dir: 'left', n: Date.now() });
});
check('After Hours is won', await over() && await until(async () => (await ending().catch(() => '')).includes('Not a crumb left'), 8000));
await go('home');
await inMenu();
check('and its best score is in the book', /\| Best 3,010 \|  \|  \| $/.test(await boasts()), await boasts());

// Nibbles: one word, and then the time is up.
await open(phones, 'nibbles');
await phones[1].waitForSelector('.nb-kind[data-kind=fresh]', { timeout: 15_000 });
await phones[1].tap('.nb-kind[data-kind=fresh]');
await until(() => inClub(({ club }) => club.game.state.phase === 'play'), 8000);
const eaten = await inClub(async ({ club }) => {
  const { makeQuilt, search } = await import(new URL('games/patchwork/board.js', document.baseURI));
  const { EVERYDAY } = await import(new URL('games/patchwork/lexicon.js', document.baseURI));
  const { lexicon } = await import(new URL('games/nibbles/logic.js', document.baseURI));
  const { game } = club;
  const { size, tiles, players } = game.state;
  let cells = null;
  search(makeQuilt(size, tiles.map((tile) => tile.letter)), lexicon, EVERYDAY, [], (path) => { cells = [...path]; return true; });
  const word = cells.map((cell) => tiles[cell].letter).join('').toLowerCase();
  club.act(players[1], { do: 'eat', ids: cells.map((cell) => tiles[cell].id) });
  return word;
});
await sleep(600);
await inClub(({ club }) => { club.game.ends = Date.now() - 1; });
check('Nibbles ends when the time is up', await over() && await until(async () => (await ending().catch(() => '')).includes('Peter wins'), 8000));
await go('home');
await inMenu();
check('and the longest word is in the book', (await boasts()).endsWith(`| Longest: ${eaten} |  | `), await boasts());

// Rowdy Sudoku: Peter fills every square, and Mr. Henry runs out of time.
await open(phones, 'rowdy');
await inClub(({ club }) => { club.act(club.game.state.players[0], { do: 'choose', level: 'quick' }); });
await until(() => inClub(({ club }) => club.game.state.phase === 'race'), 9000);
await inClub(({ club }) => {
  const { givens, solution, players } = club.game.state;
  givens.forEach((digit, cell) => { if (!digit) club.act(players[1], { do: 'place', cell, digit: solution[cell] }); });
});
check('whoever is left gets a last call', await until(() => inClub(({ club }) => club.game.state.phase === 'lastcall')));
await inClub(({ club }) => { club.game.state.deadline = Date.now() - 1; });
check('Peter wins at Rowdy Sudoku', await over() && await until(async () => (await ending().catch(() => '')).includes('Peter wins'), 8000));
await go('home');
await inMenu();
check('and that time is in the book', /\| Quick 0:0\d \| $/.test(await boasts()), await boasts());

// The Black Run: Mr. Henry is just above the lodge on the last run, and Peter a little behind.
await open(phones, 'blackrun');
await inClub(({ club }) => {
  const { game } = club;
  game.line(2);
  Object.assign(game.state, { phase: 'run', points: [4, 2] });
  game.state.sleds.forEach((sled, seat) => { sled.s = 455 - seat * 4; });
});
check('Mr. Henry wins the Black Run', await over() && await until(async () => (await ending().catch(() => '')).includes('Mr. Henry wins'), 8000));
await go('home');
await inMenu();
check('and that is in the book', (await boasts()).endsWith('| Mr. Henry 1–0'), await boasts());

// Leaving in the middle of a game, and a TV that is switched off and on.
const before = await boasts();
await open(phones, 'figures');
await phones[1].tap('.playing .corner-button');
await phones[1].waitForSelector('.leave:not([hidden]) .chip:not(.quiet)');
await phones[1].tap('.leave .chip:not(.quiet)');
await inMenu();
check('a game that is left changes nothing in the book', await boasts() === before, await boasts());
await club.reload();
if (!tv) {
  await club.waitForSelector('.invite > .plate:not([hidden])', { timeout: 15_000 });
  await club.tap('.invite > .plate');
}
await inMenu();
check('the book and the quilt survive a reload', await until(async () => await boasts() === before && (!tv || Boolean(await tv.$('.framed-quilt'))), 12_000), await boasts());
check('and both players are back', await until(() => inClub(({ club }) => club.players.every((p) => p.online)), 15_000));
await sleep(700);
await tv?.shot('evening-tv.png');
await phones[0].shot('evening-phone.png');
await done();
