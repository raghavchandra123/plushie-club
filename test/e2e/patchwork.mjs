import { makeBoard, makeQuilt, search, stockOf } from '../../docs/games/patchwork/board.js';
import { Lexicon, RARE } from '../../docs/games/patchwork/lexicon.js';
import { touch } from '../../docs/games/patchwork/score.js';
import { RUDE, WORDS } from '../../docs/games/patchwork/words.js';
import { mulberry32 } from '../../docs/shared/rng.js';
import { check, sleep, start, until } from './kit.mjs';

const lexicon = new Lexicon(WORDS);
const shelf = { lexicon, rude: new Lexicon(RUDE), stock: stockOf(lexicon) };
const { site, code, tv, inClub, phone, pair, open, done } = await start();
const phones = await pair();
const ids = await inClub(({ club }) => club.players.map((p) => p.id));

async function invite(...plushies) {
  for (const plushie of plushies) phones.push(await phone(plushie));
  ids.splice(0, ids.length, ...await inClub(({ club }) => club.players.map((p) => p.id)));
}

const game = () => inClub(({ club }) => club.game.publicState());
const seat = (state) => ids.indexOf(state.turn);
const mine = (state) => phones[seat(state)];
const other = (state) => phones[(seat(state) + 1) % phones.length];
const patch = (at) => `.pw-tile[data-at="${at}"]`;
const spelled = (page) => page.$$eval('.pw-letter', (all) => all.map((n) => n.textContent).join(''));
const everywhere = (word) => until(async () => (await Promise.all([tv, ...phones].map(spelled))).every((w) => w === word));
const countOn = (page, what) => page.$$eval(what, (all) => all.length);
const onAll = async (what, n) => until(async () => (await Promise.all([tv, ...phones].map((page) => countOn(page, what)))).every((k) => k === n));
const total = () => tv.$eval('.pw-total', (n) => Number(n.textContent));
const playing = () => until(async () => (await game()).phase === 'play', 8000);
const everyoneBack = () => until(() => inClub(({ club }) => club.players.every((p) => p.online)), 15_000);
const shots = async (name) => {
  await tv.shot(`patchwork-${name}-tv.png`);
  for (const [i, page] of phones.entries()) await page.shot(`patchwork-${name}-seat${i}.png`);
};

// The phone of the person whose turn it is, once it has heard so itself.
async function ready(state) {
  const page = mine(state);
  if (!await until(() => page.$('.pw-mine'), 10_000)) throw new Error('the phone never heard that it is its turn');
  return page;
}

async function move(what) {
  const before = await game();
  await what(await ready(before));
  if (!await until(async () => (await game()).moves > before.moves)) throw new Error('a tap never reached the TV');
}
const add = (at) => move((page) => page.tap(patch(at)));
const choose = (cloth) => move((page) => page.tap(`.pw-swatch[data-cloth="${cloth}"]`));
async function cut() {
  await move(async (page) => {
    await page.tap('.pw-scissors');
    await page.tap('.pw-scissors');
  });
}
async function spell(cells) {
  for (const at of cells) await add(at);
}
async function sew({ cells, cloth }) {
  await spell(cells);
  await choose(cloth);
  await playing();
}

// Fixes the dice, so that the test knows the board and one perfect way to sew it: pairs of touching words, a cloth each.
async function fixBoard(dice) {
  await inClub(({ club }, value) => { club.rng = () => value; }, dice);
  const board = makeBoard(shelf, mulberry32(Math.floor(dice * 2 ** 32)));
  const pairs = (left) => {
    if (!left.length) return [];
    for (const one of left.slice(1)) {
      const rest = touch(6, left[0], one) && pairs(left.filter((cells) => cells !== left[0] && cells !== one));
      if (rest) return [[left[0], one], ...rest];
    }
    return null;
  };
  return { board, plan: pairs(board.words).map((two, cloth) => two.map((cells) => ({ cells, cloth }))) };
}

function deadPair({ size, letters, pieces }) {
  const quilt = makeQuilt(size, letters);
  const gone = pieces.flatMap((piece) => piece.cells);
  const free = letters.map((_, at) => at).filter((at) => !gone.includes(at));
  for (const a of free) for (const b of quilt.near[a]) if (free.includes(b) && !search(quilt, lexicon, RARE, [a, b], () => true, gone)) return [a, b];
  throw new Error('no dead pair on this board');
}

const boxes = (where, what) => where.evaluate((names) => names.flatMap((name) => [...document.querySelectorAll(name)].filter((n) => n.checkVisibility({ opacityProperty: true })).map((n) => {
  const { left, right, top, bottom } = n.getBoundingClientRect();
  return { name, left, right, top, bottom };
})).filter((r) => r.right > r.left), what);
const apart = (a, b) => a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
const clashes = (list) => list.flatMap((a, i) => list.slice(i + 1).filter((b) => !apart(a, b)).map((b) => `${a.name} on ${b.name}`));
const outside = (list, width, height) => list.filter((r) => r.left < 0 || r.right > width || r.top < 0 || r.bottom > height + 1).map((r) => r.name);

async function phonesFit(some, name) {
  for (const [width, height] of [[390, 664], [360, 560], [430, 800]]) {
    for (const page of some) await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await sleep(500);
    for (const page of some) {
      const list = await boxes(page, ['.pw-banner', '.pw-word', '.pw-scissors', '.pw-quilt', '.pw-swatch', '.pw-who', '.pw-swatch .pw-twice', '.pw-who b']);
      const faults = [...outside(list, width, height), ...clashes(list.filter((r) => !/ /.test(r.name)))];
      if (await page.$eval('.pw-banner', (n) => n.scrollWidth > n.clientWidth)) faults.push('the banner is cut off');
      const least = async (what) => Math.min(...(await boxes(page, [what])).map((r) => r.right - r.left));
      const [patches, heads] = [await least('.pw-tile'), await least('.pw-who')];
      check(`everything fits a ${width}x${height} phone${name}, with patches big enough to hit and heads big enough to know`, !faults.length && patches >= 48 && heads >= 30, [`${patches.toFixed(0)}px`, `${heads.toFixed(0)}px`, ...faults].join(', '));
      await page.shot(`patchwork-18${name.replaceAll(' ', '-')}-${width}-seat${phones.indexOf(page)}.png`);
    }
  }
}

async function tvFits(name) {
  for (const [width, height] of [[1920, 1080], [1024, 768], [1280, 720]]) {
    await tv.setViewport({ width, height });
    await sleep(400);
    const list = await boxes(tv, ['.pw-row', '.pw-hint', '.pw-word', '.pw-frame', '.pw-tape', '.pw-card', '.pw-needles', '.cast-toy', '#corner']);
    // A plushie's picture is a little larger than the plushie.
    for (const toy of list.filter((r) => r.name === '.cast-toy')) {
      toy.left += 5;
      toy.right -= 5;
    }
    const faults = [...outside(list, width, height), ...clashes(list).filter((clash) => clash !== '.cast-toy on .cast-toy')];
    check(`nothing is cut off or overlaps on a ${width}x${height} TV${name}`, !faults.length, faults.join(', '));
    await tv.shot(`patchwork-18${name.replaceAll(' ', '-')}-${width}-tv.png`);
  }
}

// A phone shows whoever comes before its owner, and the owner last. So it says how many letters it will take.
const queues = () => Promise.all(phones.map((page) => boxes(page, ['.pw-who']).then((all) => all.length)));
async function queuesAre(...lengths) {
  return until(async () => (await queues()).join() === lengths.join());
}

// Each part starts from the menu and stands alone, so they can run side by side: node test/e2e/patchwork.mjs won
const PARTS = { won, lost, sizes, group };
for (const name of process.argv[2] ? [process.argv[2]] : Object.keys(PARTS)) {
  await inClub(({ club }) => { club.home(); });
  await phones[0].waitForSelector('.cards');
  await PARTS[name]();
}
await done();

// Everything goes wrong on the way, and the quilt is still won.
async function won() {
  await tv.mouse.click(8, 8);
  check('the sound is on, so that a wrong sound would be noticed', await until(() => tv.$eval('#sound', (b) => b.innerHTML.includes('M15.5 9'))));
  const { board, plan } = await fixBoard(0.31);
  const words = board.words.map((cells) => cells.map((at) => board.letters[at]).join(''));
  console.log('     the board hides', words.join(' '));
  await open(phones, 'patchwork');
  await sleep(600);
  let state = await game();
  check('the first quilt is 6 by 6', state.size === 6 && state.letters.join('') === board.letters.join(''));
  check('every patch can be tapped by the person who starts', await countOn(await ready(state), '.pw-tile.open') === 36);
  check('and none by the other', await countOn(other(state), '.pw-tile.open') === 0);
  check('three needles are worth nine points', await total() === 9);
  await shots('1-start');
  const fetched = (page) => page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name));
  check('only the TV downloads the dictionary', (await fetched(tv)).some((f) => f.endsWith('patchwork/words.js')) && !(await fetched(phones[0])).some((f) => f.endsWith('patchwork/words.js')));

  await other(state).tap(patch(0));
  await sleep(300);
  check('tapping out of turn does nothing', (await game()).path.length === 0);

  const [[first, second], ...others] = plan;
  const letters = (cells) => cells.map((at) => state.letters[at]).join('');
  const starter = mine(state);
  await starter.tap(patch(first.cells[0]));
  check('a tap shows at once on the phone that made it', await spelled(starter) === state.letters[first.cells[0]]);
  await starter.tap(patch(first.cells[1]));
  check('the letter arrives on all three screens', await everywhere(state.letters[first.cells[0]]));
  check('a second quick tap does not add another letter', (await game()).path.length === 1);
  await add(first.cells[1]);
  state = await game();
  const page = await ready(state);
  check('only neighbours can be added now', await countOn(page, '.pw-tile.open') === board.near[first.cells[1]].filter((at) => at !== first.cells[0]).length);
  check('the cloths sleep until there is a word', await countOn(page, '.pw-swatch:not(:disabled)') === 0);
  await sleep(300);
  await shots('2-letters');
  await spell(first.cells.slice(2));
  state = await game();
  check('the cloths wake up once there is a word', state.finishable && await until(async () => await countOn(mine(state), '.pw-swatch:not(:disabled)') === 4), letters(first.cells));
  check('but not on the other phone', await countOn(other(state), '.pw-swatch:not(:disabled)') === 0);
  await sleep(500);
  await shots('3-word');
  await choose(first.cloth);
  check('one tap on a cloth sews the word', (await game()).phase === 'sewn');
  await sleep(500);
  await tv.shot('patchwork-4-sewing-tv.png');
  check('its patches turn into cloth on every screen', await onAll('.pw-tile.sewn', first.cells.length));
  await sleep(900);
  await shots('4-sewn');
  await playing();
  check('the points count up', await total() === 9 + first.cells.length);
  check('and the partner starts the next word', (await game()).turn !== state.turn);

  const dead = deadPair(await game());
  await spell(dead);
  check('letters that lead nowhere snap the thread', (await game()).phase === 'snapped', letters(dead));
  await sleep(700);
  await shots('5-snapped');
  await playing();
  check('a needle breaks', await countOn(tv, '.pw-needle.broken') === 1 && await total() === 6 + first.cells.length);
  check('and the word falls apart', await everywhere(''));

  await spell(second.cells.slice(0, 2));
  state = await game();
  const cutter = await ready(state);
  await cutter.tap('.pw-scissors');
  await sleep(300);
  check('the scissors ask first', (await game()).phase === 'play' && Boolean(await cutter.$('.pw-scissors.armed')));
  await shots('6-scissors');
  await cutter.tap('.pw-tile:not(.open)');
  check('tapping elsewhere puts them away', !await cutter.$('.pw-scissors.armed'));
  await cut();
  check('two taps cut the thread', (await game()).phase === 'cut');
  await sleep(600);
  await shots('7-cut');
  await playing();
  check('that costs a needle too', await countOn(tv, '.pw-needle.broken') === 2);

  await spell(second.cells);
  state = await game();
  check('the cloth that would join says so', await until(async () => await mine(state).$$eval('.pw-swatch.joining', (all) => all.map((n) => n.dataset.cloth).join()) === String(second.cloth)));
  await sleep(400);
  await shots('8-joining');
  const before = await total();
  await choose(second.cloth);
  check('two pieces of a cloth that touch count double', await until(async () => await total() === before + first.cells.length + 2 * second.cells.length), `${before} to ${await total()}`);
  check('and are one shape', await onAll('.pw-shape', 1) && await onAll('.pw-shape.joined', 1));
  await sleep(700);
  await tv.shot('patchwork-9-joined-a-tv.png');
  check('the points jump when a cloth joins', await until(() => tv.$eval('.pw-total', (n) => n.getAnimations().some((a) => a.animationName === 'pw-bump'))));
  await tv.shot('patchwork-9-joined-b-tv.png');
  await sleep(900);
  await shots('9-joined');
  await playing();

  const third = others[0][0];
  await spell(third.cells.slice(0, 2));
  state = await game();
  await mine(state).reload();
  const soFar = letters(third.cells.slice(0, 2));
  check('a phone that reloads in the middle of a word sees it again', await until(async () => await spelled(mine(state)).catch(() => '') === soFar, 12_000), soFar);
  await add(third.cells[2]);
  const kept = await game();
  await tv.reload();
  check('the TV reloads in the middle of a word', await until(async () => await spelled(tv).catch(() => '') === letters(third.cells.slice(0, 3)), 12_000));
  await everyoneBack();
  check('with the same quilt, needles and turn', JSON.stringify(await game()) === JSON.stringify(kept));
  await tv.mouse.click(8, 8);
  await spell(third.cells.slice(3));
  await choose(third.cloth);
  await tv.reload();
  await everyoneBack();
  check('the TV reloads while a word is being sewn', await playing() && (await game()).pieces.length === 3);
  await tv.mouse.click(8, 8);
  await sleep(600);
  await shots('10-reloaded');

  const rest = others.flat().slice(1);
  for (const piece of rest.slice(0, -1)) await sew(piece);
  await sleep(400);
  await shots('11-nearly');
  await spell(rest.at(-1).cells);
  await choose(rest.at(-1).cloth);
  check('the eighth word ends the game', await until(async () => (await game()).phase === 'done', 8000));
  for (let i = 0; i < 6; i++) {
    await tv.shot(`patchwork-12-hanging-${i}-tv.png`);
    await sleep(180);
  }
  check('every patch is sewn, and all four cloths are joined', await onAll('.pw-shape.joined', 4));
  check('with one needle left that makes 75', await total() === 75);
  check('the TV says that it is won', await until(async () => await tv.$('.ending') && await tv.$eval('.ending', (n) => n.textContent.includes('Sewn up')), 8000));
  check('both phones offer another go', await until(async () => await phones[0].$('.ending-buttons') && await phones[1].$('.ending-buttons'), 8000));
  await sleep(1200);
  await shots('13-won');
  await tv.reload();
  check('a TV that reloads after the end still shows the framed quilt', await until(async () => Boolean(await tv.$('.pw-table.done .pw-shape.joined')), 12_000));
  await everyoneBack();
  await sleep(3200);
  await tv.shot('patchwork-14-won-reloaded-tv.png');

  await phones[0].tap('.ending-buttons .chip');
  check('another game starts with a higher target', await until(async () => await tv.$eval('.pw-target', (n) => n.textContent).catch(() => '') === '51', 8000));
}

// The needles run out.
async function lost() {
  const { plan: next } = await fixBoard(0.77);
  await inClub(({ club }) => { club.keepsakes.patchwork = { best: 75, level: 1 }; });
  await open(phones, 'patchwork');
  await sleep(500);
  await sew(next[0][0]);
  await sew(next[1][0]);
  await sew(next[0][1]);
  for (let i = 0; i < 2; i++) {
    await spell(next[2][0].cells.slice(0, 2));
    await cut();
    await playing();
  }
  await spell(deadPair(await game()));
  check('the third needle breaks', (await game()).phase === 'snapped' && (await game()).needles === 0);
  await sleep(600);
  await shots('15-last-needle');
  check('and that is the end', await until(async () => (await game()).phase === 'done', 8000));
  check('the TV says that it is lost', await until(async () => await tv.$('.ending') && await tv.$eval('.ending', (n) => n.textContent.includes('Frayed')), 8000));
  await phones[1].waitForSelector('.ending-buttons', { timeout: 8000 });
  await sleep(1200);
  await shots('16-lost');

  // ---- what is left in the lounge ----

  await phones[1].tap('.ending-buttons .chip.quiet');
  await tv.waitForSelector('.framed-quilt', { timeout: 8000 });
  check('the last quilt hangs in the lounge, bare patches and all', await tv.$$eval('.framed-quilt i', (all) => all.length === 36 && all.some((n) => n.style.background) && all.some((n) => !n.style.background)));
  check('and the best score stays in the book', await tv.$eval('.game-card small', (n) => n.textContent) === 'Best 75');
  await sleep(700);
  await tv.shot('patchwork-17-lounge-tv.png');
}

async function sizes() {
  const { plan } = await fixBoard(0.52);
  await open(phones, 'patchwork');
  await sew(plan[0][0]);
  await sew(plan[1][0]);
  await spell(plan[0][1].cells);
  await phonesFit(phones, '');
  await tvFits('');
}

// Three play a whole game, and then five and eight the beginning of one.
async function group() {
  await invite('dino');
  const { board, plan } = await fixBoard(0.31);
  await open(phones, 'patchwork');
  await sleep(600);
  check('one of three has the turn, and the others see how soon they have it', await queuesAre(0, 2, 3), (await queues()).join());
  await shots('20-three-start');
  const [first, second] = plan[0];
  await spell(first.cells.slice(0, 2));
  check('the turn goes to the third', seat(await game()) === 2 && await queuesAre(2, 3, 0));
  await sleep(300);
  await shots('21-three-letters');
  await spell(first.cells.slice(2));
  const colours = (page) => page.$$eval('.pw-letter', (all) => all.map((n) => n.className.match(/seat\d/)[0].at(-1)).join(''));
  check('every letter has the colour of whoever placed it', await until(async () => (await Promise.all([tv, ...phones].map(colours))).every((c) => c === '0120')));
  check('a hint for everybody hangs under the cloths', await tv.$eval('.pw-hint:not([hidden])', (n) => n.textContent) === 'Pick a cloth,or go on.' && !await tv.$('.cast-bubble:not([hidden])'));
  await tvFits(' for three');
  await phonesFit(phones, ' for three');
  await choose(first.cloth);
  await sleep(700);
  await shots('22-three-sewn');
  await playing();

  const state = await game();
  const gone = mine(state);
  const goneSeat = seat(state);
  await gone.goto('about:blank');
  check('the game waits a moment for a phone that is gone', !await until(async () => seat(await game()) !== goneSeat, 2500));
  check('and then goes on without it', await until(async () => seat(await game()) === (goneSeat + 1) % 3, 6000));
  await sleep(300);
  await tv.shot('patchwork-23-three-gone-tv.png');
  const [cat, ann] = [phones[(goneSeat + 1) % 3], phones[(goneSeat + 2) % 3]];
  check('the others no longer see it in the queue', await until(async () => (await boxes(ann, ['.pw-who'])).length === 2));
  await ann.shot('patchwork-23-three-gone-phone.png');
  await add(second.cells[0]);
  await add(second.cells[1]);
  check('its turn passes at once from then on', mine(await game()) === cat);
  await gone.goto(`${site}play#${code}`);
  check('it is in again as soon as it is back', await until(async () => !(await game()).skipped.length, 12_000));
  await spell(second.cells.slice(2, 3));
  await gone.waitForSelector('.pw-quilt', { timeout: 8000 });
  await spell(second.cells.slice(3));
  check('and gets its turn', (await game()).path.some((p) => p.by === ids[goneSeat]));
  await choose(second.cloth);
  await playing();
  const kept = await game();
  await tv.reload();
  await until(() => tv.$('.pw-quilt'), 12_000);
  await everyoneBack();
  await sleep(5000);
  check('nobody loses their turn when the TV loads its page again', JSON.stringify(await game()) === JSON.stringify(kept));
  for (const piece of plan.slice(1).flat()) await sew(piece);
  check('the eighth word ends the game', await until(async () => (await game()).phase === 'done', 8000));
  await sleep(1500);
  await shots('24-three-hung');
  check('all three have won', await until(async () => await tv.$('.ending') && (await inClub(({ club }) => club.game.result.winners.length)) === 3, 8000));
  for (const page of phones) await page.waitForSelector('.ending-buttons', { timeout: 8000 });
  await sleep(1000);
  await shots('25-three-won');
  check('with every patch sewn', (await game()).pieces.flatMap((piece) => piece.cells).length === board.letters.length);

  for (const [name, plushies, dice] of [[' for five', ['pugly', 'brock'], 0.52], [' for eight', ['jasper', 'kenny', 'jeffrey'], 0.77]]) {
    await inClub(({ club }) => { club.home(); });
    await phones[0].waitForSelector('.cards');
    await invite(...plushies);
    const { plan: next } = await fixBoard(dice);
    await open(phones, 'patchwork');
    await sleep(600);
    await tvFits(`${name} at the start`);
    await sew(next[0][0]);
    await sew(next[1][0]);
    await spell(next[0][1].cells);
    await sleep(400);
    const [last, going] = [phones[(seat(await game()) + phones.length - 1) % phones.length], mine(await game())];
    check(`the last in a queue${name} sees everybody`, (await boxes(last, ['.pw-who'])).length === phones.length);
    await phonesFit([going, other(await game()), last], name);
    await tvFits(name);
    await choose(next[0][1].cloth);
    await sleep(900);
    await shots(`26${name.replaceAll(' ', '-')}-sewn`);
    await playing();
    await spell(deadPair(await game()));
    await sleep(700);
    await shots(`27${name.replaceAll(' ', '-')}-snapped`);
    await playing();
  }
}
