// Plays Rowdy Sudoku on one TV page and several phones, by tapping.
// Usage: node tools/guard.mjs node test/e2e/rowdy.mjs <race|items|leaver> [how many]
import { check, sleep, start, until } from './kit.mjs';

const part = process.argv[2] ?? 'race';
const count = Number(process.argv[3] ?? 2);
const ALL = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];
const { tv, party, open, watchFor, inClub, done } = await start();
const phones = await party(...ALL.slice(0, count));
const text = (page, what) => page.$eval(what, (n) => n.textContent).catch(() => '');
const state = () => inClub(({ club }) => club.game.publicState());
const seat = (n) => inClub(({ club }, i) => { const { left, mistakes, effects, items, lockedUntil, place } = club.game.state.seats[i]; return { left, mistakes, effects: effects.map((e) => e.type), items: items.map((i2) => i2.type), isLocked: lockedUntil > Date.now(), place }; }, n);
const blanks = () => inClub(({ club }) => { const { givens, solution } = club.game.state; return givens.flatMap((digit, cell) => (digit ? [] : [{ cell, digit: solution[cell] }])); });
const phaseIs = (phase, ms = 9000) => until(async () => (await state()).phase === phase, ms);
const shots = async (name) => {
  await tv.shot(`rowdy-${count}-${name}-tv.png`);
  for (const [i, page] of phones.entries()) if (i < 2 && !page.isClosed()) await page.shot(`rowdy-${count}-${name}-seat${i}.png`);
};

async function begin(level = 'quick') {
  await open(phones, 'rowdy');
  await phones[0].waitForSelector(`.rw-level[data-level=${level}]`);
  await phones[0].tap(`.rw-level[data-level=${level}]`);
  await phaseIs('race');
  await Promise.all(phones.map((page) => page.waitForSelector('.rw-board')));
}
async function put(page, { cell, digit }) {
  await page.tap(`.rw-cell[data-cell="${cell}"]`);
  await page.tap(`.rw-pad [data-digit="${digit}"]`);
}
// The squares that are still open to somebody, filled one by one.
async function fillAll(n, upTo = 0) {
  const filled = await inClub(({ club }, i) => club.game.state.seats[i].filled, n);
  const open = (await blanks()).filter(({ cell }) => !filled[cell]);
  for (const move of open.slice(0, open.length - upTo)) await put(phones[n], move);
}
const everyoneSees = (words, ms = 12_000) => until(async () => (await Promise.all([tv, ...phones.filter((p) => !p.isClosed())].map((page) => text(page, '.ending')))).every((t) => words.every((word) => t.includes(word))), ms);

if (part === 'race') {
  const hasWaited = await watchFor([tv, ...phones], 'Waiting for company');
  await open(phones, 'rowdy');
  await phones[0].waitForSelector('.rw-level');
  await sleep(700);
  await shots('choose');
  await phones.at(-1).tap('.rw-level[data-level=quick]');
  check('whoever taps a level first starts the race', await phaseIs('countdown'));
  check('nobody gets the puzzle before it starts', (await state()).givens === null);
  await sleep(500);
  await shots('countdown');
  check('nobody was told to wait for company', !await hasWaited());
  await phaseIs('race');
  await Promise.all(phones.map((page) => page.waitForSelector('.rw-board')));

  const [one, two] = await blanks();
  await put(phones[0], one);
  check('a right digit stays', await until(async () => (await seat(0)).left === 31));
  await put(phones[0], { cell: two.cell, digit: (two.digit % 9) + 1 });
  check('a wrong one locks the keys for a moment', await until(async () => (await seat(0)).mistakes === 1 && await phones[0].$eval('.rw-locked', (n) => !n.hidden)));
  await shots('locked');
  check('the TV never gets the solution', !JSON.stringify(await state()).includes('solution'));
  await until(async () => !(await seat(0)).isLocked, 5000);
  await until(() => phones[0].$eval('.rw-locked', (n) => n.hidden));

  await Promise.all(phones.map((_, n) => fillAll(n, 6 + n)));
  check('all of them fill squares at the same time', await until(async () => (await Promise.all(phones.map((_, n) => seat(n)))).every(({ left }, n) => left === 6 + n)), (await Promise.all(phones.map((_, n) => seat(n)))).map((p) => p.left).join());
  await sleep(700);
  await shots('race');
  await fillAll(0);
  check('the first to finish starts the last call', await phaseIs('lastcall'));
  await sleep(900);
  await shots('lastcall');
  await phones[0].tap('.rw-reactions button');
  await Promise.all(phones.slice(1).map((_, n) => fillAll(n + 1)));
  check('it ends once everybody has finished', await phaseIs('over', 9000));
  const { title, note } = await inClub(({ club }) => club.game.result);
  check('the TV and every phone say who won', await everyoneSees([title, note]), `${title}, ${note}`);
  await sleep(1200);
  await shots('over');
  await phones[0].tap('.ending-buttons .chip');
  check('they can play again', await phaseIs('choose', 12_000));
}

if (part === 'items') {
  await begin();
  const give = (n, type) => inClub(({ club }, [i, item]) => { club.game.giveItem(club.game.state.seats[i], item); }, [n, type]);
  const [ann, bob] = phones;
  async function hit(type) {
    await give(0, type);
    await (await ann.waitForSelector(`.rw-pocket[data-item=${type}]`)).tap();
    await sleep(450);
    await (await ann.waitForSelector('.rw-targets [data-seat="1"]:not([disabled])')).tap();
    check(`${type} lands on whoever was tapped`, await until(async () => (await seat(1)).effects.includes(type)));
    await sleep(500);
    await bob.shot(`rowdy-hit-${type}.png`);
  }
  const calm = () => inClub(({ club }) => { club.game.state.seats[1].effects = []; });

  await hit('ink');
  const box = await bob.$eval('.rw-ink', (n) => { const r = n.getBoundingClientRect(); return { x: r.left, y: r.top, size: r.width }; });
  await bob.touchscreen.touchStart(box.x + 4, box.y + 4);
  for (let row = 0; row < 9; row++) {
    const y = box.y + (box.size * (row + 0.5)) / 9;
    for (let i = 0; i <= 6; i++) await bob.touchscreen.touchMove(box.x + 4 + ((box.size - 8) * (row % 2 ? 6 - i : i)) / 6, y);
  }
  await bob.touchscreen.touchEnd();
  check('ink can be rubbed off', await until(async () => !(await seat(1)).effects.includes('ink') && !await bob.$('.rw-ink')));

  await hit('ice');
  for (let i = 0; i < 12; i++) await bob.tap('.rw-ice');
  check('ice can be smashed', await until(async () => !(await seat(1)).effects.includes('ice') && !await bob.$('.rw-ice')));

  for (const type of ['flip', 'jumble', 'fruit']) {
    await hit(type);
    const [move] = (await blanks()).slice({ flip: 0, jumble: 1, fruit: 2 }[type]);
    const { left } = await seat(1);
    await put(bob, move);
    check(`and one can play on through ${type}`, await until(async () => (await seat(1)).left === left - 1));
    await calm();
    await until(() => bob.evaluate(() => !document.querySelector('.rw-board.flip, .rw-pad.jumble')));
  }

  await give(1, 'mirror');
  await bob.waitForSelector('.rw-pocket[data-item=mirror]');
  await give(0, 'flip');
  await (await ann.waitForSelector('.rw-pocket[data-item=flip]')).tap();
  await sleep(450);
  await (await ann.waitForSelector('.rw-targets [data-seat="1"]:not([disabled])')).tap();
  check('a mirror sends it back', await until(async () => (await seat(0)).effects.includes('flip') && !(await seat(1)).effects.length));

  const { left } = await seat(1);
  await give(1, 'gift');
  await (await bob.waitForSelector('.rw-pocket[data-item=gift]')).tap();
  check('a gift fills two squares', await until(async () => (await seat(1)).left === left - 2));

  const free = (await blanks()).at(-1);
  await bob.tap(`.rw-cell[data-cell="${free.cell}"]`);
  await bob.tap('.rw-notes-key');
  await bob.tap('.rw-pad [data-digit="4"]');
  check('notes can be jotted down', await until(async () => (await text(bob, `.rw-cell[data-cell="${free.cell}"]`)) === '4'));
  await bob.reload();
  await bob.waitForSelector('.rw-board', { timeout: 20_000 });
  check('a phone that reloads finds its squares and its notes', await until(async () => (await text(bob, `.rw-cell[data-cell="${free.cell}"]`)) === '4' && (await seat(1)).left === left - 2));

  const before = await state();
  await tv.reload();
  await tv.waitForSelector('.game-rowdy > *', { timeout: 15_000 });
  check('the race goes on after the TV reloads', await until(async () => { const now = await state(); return now.phase === 'race' && !now.isPaused && now.seats[1].left === before.seats[1].left; }, 15_000));
  await tv.shot('rowdy-reloaded-tv.png');
  await bob.goto('about:blank');
  check('it waits once one of two is gone', await until(async () => (await state()).isPaused, 12_000) && await until(() => ann.$eval('.rw-pause', (n) => !n.hidden)));
  await sleep(400);
  await tv.shot('rowdy-alone-tv.png');
}

// One of several leaves for good: the others finish without them.
if (part === 'leaver') {
  await begin('classic');
  await phones.at(-1).close();
  await until(() => inClub(({ club }) => club.players.filter((p) => p.online).length < club.players.length), 15_000);
  await Promise.all(phones.slice(0, -1).map((_, n) => fillAll(n)));
  check('the others finish without whoever left', await phaseIs('over', 9000), (await state()).phase);
  check('and see who won', await everyoneSees([(await inClub(({ club }) => club.game.result)).title]));
}
await done();
