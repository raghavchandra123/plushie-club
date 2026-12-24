import { makeQuilt, nextStep, search } from '../../docs/games/patchwork/board.js';
import { COMMON, Lexicon, RARE } from '../../docs/games/patchwork/lexicon.js';
import { WORDS } from '../../docs/games/patchwork/words.js';
import { check, sleep, start, until } from './kit.mjs';

const lexicon = new Lexicon(WORDS);
const { tv, inClub, pair, open, done } = await start();
const phones = await pair();
const ids = await inClub(({ club }) => club.players.map((p) => p.id));

const game = () => inClub(({ club }) => club.game.publicState());
const cells = (state) => state.path.map((p) => p.at);
const mine = (state) => phones[ids.indexOf(state.turn)];
const other = (state) => phones[1 - ids.indexOf(state.turn)];
const tapPatch = (page, at) => page.tap(`.pw-patch[data-at="${at}"]`);
const spelled = (page) => page.$$eval('.pw-letter', (all) => all.map((n) => n.textContent).join(''));
const everywhere = (word) => until(async () => (await Promise.all([tv, ...phones].map(spelled))).every((w) => w === word));
const playing = () => until(async () => (await game()).phase === 'play', 6000);
const shots = async (name) => {
  await tv.shot(`patchwork-${name}-tv.png`);
  await phones[0].shot(`patchwork-${name}-seat0.png`);
  await phones[1].shot(`patchwork-${name}-seat1.png`);
};

// The phone of the person whose turn it is, once it has heard so itself.
async function ready(state) {
  const page = mine(state);
  if (!await until(() => page.$('.pw-mine'), 10_000)) throw new Error('the phone never heard that it is its turn');
  return page;
}

async function add(at) {
  const before = await game();
  await tapPatch(await ready(before), at);
  if (!await until(async () => (await game()).moves > before.moves)) throw new Error('a tap never reached the TV');
}

// One sensible move, chosen the way the lamp would.
async function step() {
  const state = await game();
  const next = nextStep(makeQuilt(state.size, state.letters), lexicon, cells(state), state.stitched);
  if (next !== 'finish') return add(next);
  await (await ready(state)).tap('.pw-finish-button');
  await until(async () => (await game()).phase !== 'play');
}

async function playToTheEnd() {
  for (let i = 0; i < 300; i++) {
    const { phase } = await game();
    if (phase === 'done') return true;
    if (phase === 'play') await step();
    else await sleep(100);
  }
  return false;
}

// A path that spells a word which could still become a longer one, so the tick has to be tapped.
function earlyWord({ size, letters }) {
  const quilt = makeQuilt(size, letters);
  let found = null;
  search(quilt, lexicon, COMMON, [], (path) => {
    if (!search(quilt, lexicon, RARE, path, () => true)) return false;
    found = [...path];
    return true;
  });
  return found;
}

function deadPair({ size, letters }) {
  const quilt = makeQuilt(size, letters);
  for (let a = 0; a < letters.length; a++) {
    for (const b of quilt.near[a]) if (!search(quilt, lexicon, RARE, [a, b], () => true)) return [a, b];
  }
  throw new Error('no dead pair on this board');
}

// ---- the first quilt ----

await tv.mouse.click(8, 8);
check('the sound is on, so that a wrong sound would be noticed', await until(() => tv.$eval('#sound', (b) => b.innerHTML.includes('M15.5 9'))));
await open(phones, 'patchwork');
await sleep(600);
let state = await game();
check('the first quilt is 3 by 3', state.size === 3, state.letters.join(''));
check('every patch can be tapped by the person who starts', await (await ready(state)).$$eval('.pw-patch.open', (all) => all.length) === 9);
check('and none by the other', await other(state).$$eval('.pw-patch.open', (all) => all.length) === 0);
await shots('1-start');
const fetched = (page) => page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name));
check('only the TV downloads the dictionary', (await fetched(tv)).some((f) => f.endsWith('words.js')) && !(await fetched(phones[0])).some((f) => f.endsWith('words.js')));

await tapPatch(other(state), 0);
await sleep(300);
check('tapping out of turn does nothing', (await game()).path.length === 0);

const early = earlyWord(state);
const word = early.map((at) => state.letters[at]).join('');
await tapPatch(mine(state), early[0]);
check('a tap shows at once on the phone that made it', await spelled(mine(state)) === state.letters[early[0]]);
await tapPatch(mine(state), early[1]);
check('the letter arrives on all three screens', await everywhere(state.letters[early[0]]));
check('a second quick tap does not add another letter', (await game()).path.length === 1);
for (const at of early.slice(1, -1)) await add(at);
check('there is no tick before there is a word', await phones[0].$eval('.pw-finish-button', (b) => b.disabled) && await phones[1].$eval('.pw-finish-button', (b) => b.disabled));
await add(early.at(-1));
state = await game();
check('the tick lights up once there is a word', state.finishable && await until(() => mine(state).$eval('.pw-finish-button', (b) => !b.disabled)), word);
await sleep(500);
await shots('2-tick');
await mine(state).tap('.pw-finish-button');
check('finishing early keeps the word', await until(async () => (await game()).phase === 'sewn'));
await sleep(500);
await shots('3-sewn');
check('its patches turn into cloth on every screen', await until(async () => (await Promise.all([tv, ...phones].map((p) => p.$$eval('.pw-patch.stitched', (all) => all.length)))).every((n) => n === early.length)));
await playing();
check('and the partner starts the next word', (await game()).turn !== state.turn);

check('the first quilt gets finished', await playToTheEnd());
await sleep(300);
for (const [i, ms] of [400, 500, 600, 700].entries()) {
  await sleep(ms);
  await tv.shot(`patchwork-4-finale-${i}.png`);
}
check('stars land on the TV', await until(async () => Boolean(await tv.$('.ending .stars'))));
check('both phones offer another go', await until(async () => await phones[0].$('.ending-buttons') && await phones[1].$('.ending-buttons')));
await sleep(1500);
await shots('5-end');
await tv.reload();
check('a TV that reloads after the end still shows the quilt on the bed', await until(async () => Boolean(await tv.$('.pw-table.done.still .pw-quilt')), 12_000));
await sleep(800);
await tv.shot('patchwork-6-end-reloaded.png');
await until(() => inClub(({ club }) => club.players.every((p) => p.online)), 15_000);

// ---- a 4 by 4 with everything going wrong ----

await phones[0].tap('.ending-buttons .sew-button');
for (const page of [tv, ...phones]) await page.waitForSelector('.pw-patch[data-at="15"]', { timeout: 8000 });
await sleep(400);
state = await game();
check('the second quilt is 4 by 4', state.size === 4, state.letters.join(''));

const dead = deadPair(state);
await add(dead[0]);
await add(dead[1]);
check('letters that lead nowhere tangle', (await game()).phase === 'tangled', dead.map((at) => state.letters[at]).join(''));
check('a knot shows on every screen', await until(async () => (await Promise.all([tv, ...phones].map((p) => p.$('.pw-tangled')))).every(Boolean)));
await sleep(300);
await shots('7-tangled');
await playing();
check('the word falls apart', await everywhere(''));

await step();
await step();
state = await game();
await (await ready(state)).tap('.pw-cut-button');
check('the scissors cut the thread', await until(async () => (await game()).phase === 'cut'));
await sleep(400);
await shots('8-cut');
await playing();
check('two threads are used up', await until(async () => await tv.$$eval('.pw-spool.used', (all) => all.length) === 2));

state = await game();
await (await ready(state)).tap('.pw-lamp-button');
check('the lamp lights one patch', await until(async () => await mine(state).$$eval('.pw-patch.lit', (all) => all.length) === 1));
check('only for the person who asked', !await other(state).$('.pw-patch.lit') && !await tv.$('.pw-patch.lit'));
await sleep(300);
await shots('9-lamp');
await mine(state).tap('.pw-patch.lit');
check('and following it adds the letter', await until(async () => (await game()).path.length === 1));
await step();

state = await game();
const soFar = cells(state).map((at) => state.letters[at]).join('');
await mine(state).reload();
check('a phone that reloads in the middle of a word sees it again', await until(async () => await spelled(mine(state)).catch(() => '') === soFar, 12_000), soFar);
check('and can carry on', await until(async () => await mine(state).$$eval('.pw-patch.open', (all) => all.length) > 0));
await sleep(500);
await shots('10-phone-reloaded');
await step();

const before = await game();
await tv.reload();
check('the TV reloads in the middle of a word', await until(async () => Boolean(await tv.$('.pw-quilt').catch(() => null)), 12_000));
await until(() => inClub(({ club }) => club.players.every((p) => p.online)), 15_000);
const after = await game();
check('with the same letters, cloth and turn', cells(after).join() === cells(before).join() && after.turn === before.turn && after.stitched.join() === before.stitched.join() && after.threads.length === before.threads.length);
await sleep(600);
await shots('11-tv-reloaded');

check('the second quilt gets finished', await playToTheEnd());
state = await game();
check('mishaps cost threads', state.threads.filter((t) => t.kind !== 'sewn').length === 2, `${state.threads.length} threads, limits ${state.limits}`);
check('stars land on the TV again', await until(async () => Boolean(await tv.$('.ending .stars')), 8000));
await phones[1].waitForSelector('.ending-buttons', { timeout: 8000 });
await sleep(800);

// ---- sizes ----

await phones[1].tap('.ending-buttons .sew-button.quiet');
await tv.waitForSelector('.bed-patches', { timeout: 8000 });
check('the finished quilt lies on the bed', await tv.$$eval('.bed-patches b', (all) => all.length) > 0);
await inClub(({ club }) => { club.rounds.patchwork = 3; });
await phones[0].waitForSelector('.cards');
await open(phones, 'patchwork');
await step();
await step();
await step();
for (const [width, height] of [[390, 664], [360, 560], [430, 800]]) {
  for (const page of phones) await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await sleep(400);
  for (const page of phones) {
    const box = await page.evaluate(() => {
      const all = [...document.querySelectorAll('.pw-patch, .pw-tools button, .pw-letter, .pw-slot')].map((n) => n.getBoundingClientRect());
      return { smallest: Math.min(...[...document.querySelectorAll('.pw-patch')].map((n) => n.offsetWidth)), inside: all.every((r) => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight + 90) };
    });
    check(`5 by 5 fits a ${width}x${height} phone, with patches big enough to hit`, box.inside && box.smallest >= 48, `${box.smallest}px`);
  }
  await phones[0].shot(`patchwork-12-${width}-seat0.png`);
  await phones[1].shot(`patchwork-12-${width}-seat1.png`);
}
for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768]]) {
  await tv.setViewport({ width, height });
  await sleep(300);
  await tv.shot(`patchwork-12-${width}-tv.png`);
}
await done();
