// Plays Nibbles on one TV page and several phones, by swiping. The part called phones does without the TV.
// Usage: node tools/guard.mjs node test/e2e/nibbles.mjs <game|race|classic|sizes|phones> [how many] [fresh|classic]
import { COMMON, Lexicon } from '../../docs/games/patchwork/lexicon.js';
import { makeQuilt, search } from '../../docs/games/patchwork/board.js';
import { WORDS } from '../../docs/games/patchwork/words.js';
import { check, sleep, start, until } from './kit.mjs';

const part = process.argv[2] ?? 'game';
const count = Number(process.argv[3] ?? 2);
const kind = part === 'classic' ? 'classic' : process.argv[4] ?? 'fresh';
const ALL = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];
const lexicon = new Lexicon(WORDS);
const { tv, party, open, watchFor, inClub, done } = await start({ onPhones: part === 'phones' ? ALL[0] : null });
const phones = await party(...ALL.slice(0, count));
const state = () => inClub(({ club }) => club.game.publicState());
const phaseIs = (phase, ms = 9000) => until(async () => (await state()).phase === phase, ms);
const text = (page, what) => page.$eval(what, (n) => n.textContent).catch(() => '');
const shots = async (name) => {
  await tv.shot(`nibbles-${count}-${name}-tv.png`);
  for (const [seat, page] of phones.entries()) if (seat < 3) await page.shot(`nibbles-${count}-${name}-seat${seat}.png`);
};

// Every word with a way to swipe it, the longest first.
function allWordsOn({ size, tiles }) {
  const all = new Map();
  const letters = tiles.map((t) => t.letter);
  search(makeQuilt(size, letters), lexicon, COMMON, [], (path) => { all.set(path.map((cell) => letters[cell]).join('').toLowerCase(), [...path]); });
  return [...all].sort(([a], [b]) => b.length - a.length);
}
// Different words of this length or more that share no letter.
function wordsOn(now, least = 3, most = 8) {
  const taken = new Set();
  return allWordsOn(now).filter(([, path]) => {
    if (path.length < least || path.length > most) return false;
    if (path.some((cell) => taken.has(cell))) return false;
    path.forEach((cell) => taken.add(cell));
    return true;
  });
}

const spots = (page) => page.$$eval('.nb-places .nb-place', (all) => all.map((n) => { const r = n.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }));
async function swipe(page, path, { letGo = true, steps = 3 } = {}) {
  const at = await spots(page);
  await page.touchscreen.touchStart(...at[path[0]]);
  for (let i = 1; i < path.length; i++) {
    const [[ax, ay], [bx, by]] = [at[path[i - 1]], at[path[i]]];
    for (let k = 1; k <= steps; k++) await page.touchscreen.touchMove(ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps);
  }
  if (letGo) await page.touchscreen.touchEnd();
}
async function choose() {
  await phones.at(-1).waitForSelector(`.nb-kind[data-kind=${kind}]`, { timeout: 15_000 });
  await phones.at(-1).tap(`.nb-kind[data-kind=${kind}]`);
}
async function begin() {
  await open(phones, 'nibbles');
  await choose();
  await phaseIs('play');
  await phones[0].waitForSelector('.nb-cover', { hidden: true });
}
const hurry = (ms) => inClub(({ club }, left) => { club.game.ends = Date.now() + left; }, ms);

// Everybody swipes words at the same time until the time is up, and then once more.
if (part === 'game') {
  const hasWaited = await watchFor([tv, ...phones], 'Waiting for company');
  await open(phones, 'nibbles');
  await sleep(2000);
  await shots('choose');
  await choose();
  await sleep(900);
  check('nobody can read the letters before it starts', (await Promise.all(phones.map((page) => page.$eval('.nb-cover', (n) => !n.hidden)))).every(Boolean));
  await shots('ready');
  check('it starts by itself', await phaseIs('play'));
  check('and nobody was told to wait for company', !await hasWaited());
  await sleep(400);
  check('whoever has no word yet is told what to do', await text(phones[0], '.nb-word') === 'Swipe a word');
  let eaten = 0;
  for (let round = 0; round < 6; round++) {
    const words = wordsOn(await state()).slice(0, count);
    await Promise.all(words.map(([, path], i) => swipe(phones[(i + round) % count], path)));
    eaten += words.length;
    const isDone = await until(async () => (await state()).counts.reduce((a, b) => a + b, 0) >= eaten, 4000);
    if (!isDone) check('every word that was swiped is eaten', false, `${(await state()).counts} of ${eaten}: ${words.map(([word]) => word)}`);
    if (round === 1) await shots('eating');
    const isSame = await until(async () => {
      const letters = (await state()).tiles.map((t) => t.letter).join();
      return (await Promise.all([tv, ...phones].map((page) => page.$$eval('.nb-places .nb-place > b', (all) => all.map((n) => n.textContent).join())))).every((shown) => shown === letters);
    }, 1500);
    if (!isSame) check('the same fresh letters are on every screen', false, `round ${round}`);
  }
  const { scores, counts, best } = await state();
  check('everybody has eaten something', counts.every(Boolean), `${counts.join()} words, ${scores.join()} points, ${best.map((b) => b?.word).join()}`);
  check('the phones show the same score as the TV', await until(async () => (await Promise.all(phones.map((page) => text(page, '.nb-score')))).join() === scores.join()));
  await hurry(6000);
  await sleep(2500);
  await shots('hurry');
  check('it ends when the time is up', await phaseIs('over', 8000));
  const { title, note } = await inClub(({ club }) => club.game.result);
  check('the TV and every phone say who won', await until(async () => (await Promise.all([tv, ...phones].map((page) => text(page, '.ending')))).every((t) => t.includes(title) && t.includes(note)), 12_000), `${title}, ${note}`);
  await sleep(900);
  await shots('over');
  await phones[0].tap('.ending-buttons .chip');
  check('they can play again, and choose again', await phaseIs('choose', 12_000) && (await state()).scores.every((n) => n === 0));
}

if (part === 'race') {
  await begin();
  const [ann, bob] = phones;
  const [[word, path]] = wordsOn(await state(), 4);
  await swipe(bob, path.slice(0, -1), { letGo: false });
  const half = (await state()).tiles.map((t) => t.letter);
  check('the word shows on the phone while it is swiped', await text(bob, '.nb-word') === path.slice(0, -1).map((cell) => half[cell]).join(''), await text(bob, '.nb-word'));
  await swipe(ann, path);
  check('whoever is first gets it', await until(async () => (await state()).counts[0] === 1), word);
  check('and the other one is too late at once', await until(async () => await text(bob, '.nb-word') === 'Too late' && !await bob.$('.nb-place.on'), 2000), await text(bob, '.nb-word'));
  await bob.touchscreen.touchEnd();

  // Both let go in the same moment.
  const [[, same]] = wordsOn(await state(), 4);
  await Promise.all([swipe(ann, same), swipe(bob, same)]);
  check('only one of two gets the same word', await until(async () => (await state()).counts.reduce((a, b) => a + b, 0) === 2) && !await until(async () => (await state()).counts.reduce((a, b) => a + b, 0) > 2, 800));

  const now = await state();
  const nonsense = [[0, 1, 2], [2, 1, 0], [5, 6, 7], [7, 6, 5], [0, 5, 10], [10, 5, 0]].find((cells) => lexicon.level(cells.map((cell) => now.tiles[cell].letter).join('').toLowerCase()) < 0);
  await swipe(ann, nonsense);
  check('what is no word is refused', await until(async () => await text(ann, '.nb-word') === 'Not a word', 2000), await text(ann, '.nb-word'));
  await ann.shot('nibbles-refused.png');
  const [[, long]] = wordsOn(await state(), 4);
  await swipe(ann, [...long, long.at(-2)], { letGo: false });
  check('going back takes a letter off', (await ann.$$('.nb-place.on')).length === long.length - 1);
  await ann.touchscreen.touchEnd();

  const before = await state();
  await tv.reload();
  await tv.waitForSelector('.nb-tray', { timeout: 15_000 });
  await until(() => inClub(({ club }) => club.players.every((p) => p.online)), 15_000);
  check('the game goes on after the TV reloads', await until(async () => (await state()).ends !== null) && (await state()).scores.join() === before.scores.join() && (await state()).phase === 'play', before.scores.join());
  await bob.reload();
  check('and so does a phone', Boolean(await bob.waitForSelector('.nb-tray', { timeout: 20_000 })));
  await bob.waitForSelector('.nb-cover', { hidden: true });
  const total = (await state()).counts.reduce((a, b) => a + b, 0);
  const [[, last]] = wordsOn(await state(), 4);
  await swipe(bob, last);
  check('with which one can go on eating', await until(async () => (await state()).counts.reduce((a, b) => a + b, 0) === total + 1));
  await bob.goto('about:blank');
  check('the clock stands still once one of two is gone', await until(async () => (await state()).ends === null, 12_000) && await until(async () => (await text(ann, '.nb-cover')) === 'Waiting for company'));
  await tv.shot('nibbles-alone-tv.png');
  await ann.shot('nibbles-alone-phone.png');
}

// The letters stay, words are secret, and what two have found is crossed out in the end.
const EACH = Number(process.env.EACH ?? 6);
if (part === 'classic') {
  await begin();
  const before = await state();
  check('the board is one of the classic game', before.size === 5 && before.tiles.length === before.size ** 2);
  const [shared, ...own] = allWordsOn(before);
  const [ann, bob] = phones;
  await swipe(ann, shared[1]);
  check('a word shows with its points on the phone of its finder', await until(async () => (await text(ann, '.nb-word')).startsWith(`${shared[0].toUpperCase()} +`), 2000), await text(ann, '.nb-word'));
  check('and stays among the words found', await until(async () => await text(ann, '.nb-found') === shared[0], 2000));
  await sleep(300);
  check('nobody else can read it', !(await Promise.all([tv, ...phones.slice(1)].map((page) => page.$eval('body', (n) => n.innerText)))).some((t) => t.toLowerCase().includes(shared[0])));
  check('but the TV counts it', await until(async () => await text(tv, '.nb-row.seat0 .nb-score') === '1') && await text(tv, '.nb-row.seat0 .nb-unit') === 'word');
  await swipe(ann, shared[1]);
  check('the same word counts only once', await until(async () => await text(ann, '.nb-word') === 'Already found', 2000) && (await state()).counts[0] === 1);
  await swipe(bob, shared[1]);
  check('the others can find it too', await until(async () => (await state()).counts[1] === 1));
  // Everybody swipes at once, without waiting for an answer in between.
  await Promise.all(phones.map(async (page, i) => { for (const [, path] of own.filter((_, k) => k % count === i).slice(0, EACH)) await swipe(page, path); }));
  const wanted = phones.map((_, i) => own.filter((_word, k) => k % count === i).slice(0, EACH).length + (i < 2 ? 1 : 0));
  check('fast words all arrive', await until(async () => (await state()).counts.join() === wanted.join(), 5000), `${(await state()).counts} of ${wanted}`);
  check('and the letters have stayed', JSON.stringify((await state()).tiles) === JSON.stringify(before.tiles));
  await shots('classic');
  await ann.reload();
  await ann.waitForSelector('.nb-found span', { timeout: 20_000 });
  check('a phone that comes back still has its words', (await ann.$$('.nb-found span')).length === wanted[0]);
  await hurry(1500);
  await phaseIs('over', 8000);
  await sleep(500);
  await tv.shot(`nibbles-${count}-classic-reveal-tv.png`);
  await sleep(1500);
  await shots('classic-struck');
  const { scores, lists } = await state();
  check('the shared word is crossed out for both', lists.slice(0, 2).every((list) => list.some((one) => one.word === shared[0] && one.shared)) && (count > 4 || (await tv.$$('.nb-list .shared')).length === 2));
  const { title, note } = await inClub(({ club }) => club.game.result);
  check('the TV and every phone say who won', await until(async () => (await Promise.all([tv, ...phones].map((page) => text(page, '.ending')))).every((t) => t.includes(title) && t.includes(note)), 12_000), `${title}, ${note}, ${scores}`);
  await sleep(700);
  const isClear = await tv.evaluate(() => {
    const box = (n) => document.querySelector(n).getBoundingClientRect();
    const [plaque, sheet] = [box('.plaque'), box('.nb-sheet')];
    return plaque.bottom <= sheet.top && [...document.querySelectorAll('.nb-list')].every((n) => n.scrollHeight <= n.clientHeight + 1 && n.getBoundingClientRect().bottom <= sheet.bottom);
  });
  check('and all of it is readable', isClear);
  await shots('classic-over');
}

if (part === 'sizes') {
  await open(phones, 'nibbles');
  await phones[0].waitForSelector('.nb-kind');
  for (const [width, height] of [[360, 560], [430, 800], [390, 664]]) {
    await phones[0].setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await sleep(350);
    check(`both kinds fit a phone of ${width} by ${height}`, await phones[0].$$eval('.nb-kind, .nb-kind > *', (all) => all.every((n) => { const r = n.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && n.scrollWidth <= n.clientWidth + 1; })));
    await phones[0].shot(`nibbles-choose-${width}-phone.png`);
  }
  await choose();
  await phaseIs('play');
  await phones[0].waitForSelector('.nb-cover', { hidden: true });
  const words = wordsOn(await state());
  await swipe(phones[0], words[0][1], { letGo: false });
  for (const [width, height] of [[1024, 768], [1280, 720], [1920, 1080]]) {
    await tv.setViewport({ width, height });
    await sleep(350);
    await tv.shot(`nibbles-${count}-${width}-tv.png`);
  }
  await phones[0].touchscreen.touchEnd();
  for (const [width, height] of [[360, 560], [390, 664], [430, 800]]) {
    await phones[0].setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await sleep(350);
    const { bite, inside } = await phones[0].evaluate(() => {
      const all = [...document.querySelectorAll('.nb-table .nb-place, .nb-top > *, .nb-table, .nb-found')].map((n) => n.getBoundingClientRect());
      return { bite: document.querySelector('.nb-table .nb-place').getBoundingClientRect().width, inside: all.every((r) => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight) };
    });
    check(`everything fits a phone of ${width} by ${height}, and the biscuits are big enough to hit`, inside && bite >= 48, `${bite.toFixed(0)}px`);
    await phones[0].shot(`nibbles-${count}-${width}-phone.png`);
  }
}
// Without a TV every phone shows how the others are doing, and at the end how everybody did.
if (part === 'phones') {
  const SIZES = [[360, 560], [430, 800], [390, 664]];
  const [ann, bob] = phones;
  const shape = (page, [width, height]) => page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const row = (page) => page.$$eval('.co-one', (all) => all.map((n) => [Number(n.style.getPropertyValue('--at')), Number(n.querySelector('b').textContent)]).sort(([a], [b]) => a - b).map(([, number]) => number));
  const inOrder = (numbers) => [...numbers].sort((a, b) => b - a).join();
  const total = async () => (await state()).counts.reduce((a, b) => a + b, 0);

  await begin();
  check('every phone has everybody in a row', (await Promise.all(phones.map(row))).every((all) => all.length === count && all.every((n) => n === 0)));
  for (let turn = 0; turn < 3; turn++) {
    const words = kind === 'fresh' ? wordsOn(await state()).slice(0, count) : allWordsOn(await state()).slice(turn * count, (turn + 1) * count);
    const before = await total();
    await Promise.all(words.map(([, path], i) => swipe(phones[(i + turn) % count], path)));
    await until(async () => await total() === before + words.length);
  }
  const shown = async () => { const now = await state(); return kind === 'fresh' ? now.scores : now.counts; };
  check('with the best on the left', await until(async () => { const wanted = inOrder(await shown()); return (await Promise.all(phones.map(row))).every((all) => all.join() === wanted); }), (await row(ann)).join());

  if (kind === 'fresh') {
    await sleep(2000);
    const now = await state();
    const [[word, path]] = wordsOn(now);
    const beside = now.tiles.findIndex((_, cell) => (cell + 1) % now.size && !path.includes(cell) && !path.includes(cell + 1));
    await swipe(ann, [beside, beside + 1], { letGo: false });
    await swipe(bob, path);
    check('who eats what is told on the phones of the others', await until(async () => (await Promise.all(phones.filter((page) => page !== bob).map((page) => text(page, '.nb-news')))).every((t) => t.startsWith(word) && t.includes('+')), 1500), `${word}, ${await text(ann, '.nb-news')}`);
    await sleep(250);
    for (const [i, page] of [ann, bob].entries()) await page.shot(`nibbles-phones-${count}-news-seat${i}.png`);
    check('but not on the phone of whoever ate it', !(await text(bob, '.nb-news')).startsWith(word));
    await ann.touchscreen.touchEnd();
  } else {
    const found = await inClub(({ club }) => club.game.state.words.map((one) => [one.seat, one.word]));
    const read = await Promise.all(phones.map((page) => page.$eval('#app', (n) => n.innerText.toLowerCase().split(/\s+/))));
    check('nobody can read what the others have found', found.every(([seat, word]) => read.every((all, i) => all.includes(word) === (i === seat))), found.map(([, word]) => word).join());
    const [, same] = allWordsOn(await state()).at(-1);
    const before = await total();
    await Promise.all([swipe(ann, same), swipe(bob, same)]);
    await until(async () => await total() === before + 2);
  }

  for (const [width, height] of SIZES) {
    await shape(ann, [width, height]);
    await sleep(350);
    const { bite, wrong } = await ann.evaluate(() => {
      const boxes = ['.nb-top', '.co-row', '.nb-table', '.nb-found'].map((what) => [what, document.querySelector(what).getBoundingClientRect()]).filter(([, r]) => r.height);
      const heads = [...document.querySelectorAll('.co-one > *')].map((n) => ['a head', n.getBoundingClientRect()]);
      return {
        bite: document.querySelector('.nb-table .nb-place').getBoundingClientRect().width,
        wrong: [
          ...[...boxes, ...heads].filter(([, r]) => r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight).map(([what]) => `${what} is outside`),
          ...boxes.slice(1).filter(([, r], i) => r.top < boxes[i][1].bottom - 1).map(([what]) => `${what} is too high`),
        ],
      };
    });
    check(`everything fits ${width} by ${height}, and the biscuits are as large as with a TV`, !wrong.length && bite >= (kind === 'fresh' && count > 3 ? 55 : 63), wrong.join() || `${bite.toFixed(0)}px`);
    await ann.shot(`nibbles-phones-${count}-${kind}-${width}.png`);
  }

  await hurry(1200);
  await phaseIs('over', 8000);
  const { scores, counts, lists } = await state();
  const { title } = await inClub(({ club }) => club.game.result);
  check('the end comes to every phone', await until(async () => (await Promise.all(phones.map((page) => text(page, '.ending')))).every((t) => t.includes(title)), 12_000), title);
  const sheets = await Promise.all(phones.map((page) => page.$$eval('.ending-sheet .standing', (all) => all.map((n) => ({ score: n.querySelector(':scope > b').textContent, words: n.innerText.toLowerCase(), crossed: n.querySelectorAll('.shared').length })))));
  check('with everybody on it, the best first', sheets.every((rows) => rows.map((one) => one.score).join() === inOrder(scores)), sheets[0].map((one) => one.score).join());
  if (lists) check('and all the words, those of several crossed out', sheets[0].reduce((sum, one) => sum + one.crossed, 0) === lists.flat().filter((one) => one.shared).length && lists.flat().every(({ word }) => sheets[0].some(({ words }) => words.includes(word))), lists.flat().filter((one) => one.shared).map((one) => one.word).join());
  else check('and how many words each has eaten', counts.every((n) => sheets[0].some(({ words }) => words.includes(n ? `· ${n} word` : 'no words'))), counts.join());
  for (const size of SIZES) {
    await shape(ann, size);
    await sleep(700);
    check(`the end fits ${size.join(' by ')}`, await ann.$$eval('.ending h1, .ending-sheet, .ending-buttons > *', (all) => all.every((n) => { const r = n.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; })));
    await ann.shot(`nibbles-phones-${count}-${kind}-over-${size[0]}.png`);
  }
  check('no phone speaks of a TV', !(await Promise.all(phones.map((page) => page.evaluate(() => document.body.innerText)))).join(' ').includes('TV'));
  await bob.tap('.ending-buttons .chip');
  check('they can play again', await phaseIs('choose', 12_000));
}
await done();
