// Plays After Hours on one TV page and several phones, by tapping and swiping.
// Usage: node tools/guard.mjs node test/e2e/afterhours.mjs [controls|modes|late|night|group|sizes] [how many in a group]
import { mulberry32 } from '../../docs/shared/rng.js';
import { Bot, PEOPLE } from '../afterhours.bots.js';
import { check, sleep, start, until } from './kit.mjs';

const part = process.argv[2] ?? 'controls';
const many = part === 'night' ? 2 : Number(process.argv[3] ?? 3);
const SPOTS = { up: [0.5, 0.13], down: [0.5, 0.87], left: [0.13, 0.5], right: [0.87, 0.5] };
const ALL = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];
const BOTTOM = 16;

const { tv, party, open, inClub, done } = await start();

const state = () => inClub(({ club }) => {
  const { state: now, over } = club.game;
  return JSON.parse(JSON.stringify({ ...now, over }));
});
async function padOf(page) {
  const box = await (await page.$('.ah-pad')).boundingBox();
  return (dir) => page.touchscreen.tap(box.x + box.width * SPOTS[dir][0], box.y + box.height * SPOTS[dir][1]);
}
const cue = (page) => page.$eval('.ah-cue', (c) => c.textContent);
const comes = (what, ms = 3000) => until(async () => what(await state()), ms);
const phaseIs = (phase, ms = 6000) => comes((now) => now.phase === phase, ms);

if (part === 'controls') {
  const [henry, peter] = await party('henry', 'peter');
  await open([henry, peter], 'afterhours');
  await tv.shot('ah-ready.png');
  check('the hour is shown', /Midnight/.test(await tv.$eval('.ah-sign', (s) => s.textContent)));
  await phaseIs('play');
  const press = await padOf(henry);
  const before = await state();
  const pressed = Date.now();
  await press('left');
  check('a press on an arrow sends it that way', await comes((now) => now.toys[0].x < before.toys[0].x - 0.3), `${Date.now() - pressed} ms`);
  const box = await (await peter.$('.ah-pad')).boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await peter.touchscreen.touchStart(x, y);
  for (let i = 1; i <= 5; i++) await peter.touchscreen.touchMove(x + i * 12, y);
  await peter.touchscreen.touchEnd();
  check('a swipe does the same', await comes((now) => now.toys[1].x > before.toys[1].x + 0.3));
  check('crumbs are eaten and counted', await comes((now) => now.toys[0].points > 0));
  const { left } = await state();
  check('and leave the floor', await until(async () => (await tv.$$('.ah-crumb, .ah-drink')).length <= left, 2000));

  await henry.tap('.ah-pause');
  check('either can pause', await until(async () => (await cue(peter)) === 'Paused', 2000));
  const still = await state();
  await sleep(400);
  check('and nothing moves', JSON.stringify((await state()).toys) === JSON.stringify(still.toys));
  await tv.shot('ah-paused.png');
  await peter.tap('.ah-pause');
  await phaseIs('play');

  await inClub(({ club }) => {
    const { toys, ghosts } = club.game.state;
    Object.assign(ghosts[0], { state: 'roam', x: Math.round(toys[0].x), y: Math.round(toys[0].y) });
  });
  check('a ghost puts one to sleep', await comes((now) => now.toys[0].down));
  check('the phone says who can help', await until(async () => /Peter can wake you/.test(await cue(henry)), 2000), await cue(henry));
  check('and asks the other to', /Go and wake Mr. Henry/.test(await cue(peter)), await cue(peter));
  await sleep(700);
  await tv.shot('ah-asleep.png');
  await henry.shot('ah-phone-asleep.png');
  await inClub(({ club }) => {
    const { toys, ghosts } = club.game.state;
    ghosts.forEach((ghost) => { Object.assign(ghost, { state: 'den', wait: 60 }); });
    Object.assign(toys[1], { x: toys[0].x, y: toys[0].y });
  });
  check('a touch wakes it', await comes((now) => !now.toys[0].down));

  await inClub(({ club }) => {
    club.game.state.ghosts.forEach((ghost) => Object.assign(ghost, { state: 'roam', x: 13, y: 7, dir: 'right' }));
    club.game.drink(1);
  });
  await sleep(500);
  await tv.shot('ah-scared.png');
  check('a drink scares the ghosts', (await tv.$$('.ah-ghost[data-is="scared"]')).length > 0);

  await tv.reload();
  await tv.waitForSelector('.ah-toy', { timeout: 15_000 });
  check('the TV reloads into the same night', await comes((now) => now.toys[0].points > 0, 5000));
  await henry.reload();
  check('and so does a phone', Boolean(await henry.waitForSelector('.ah-pad', { timeout: 20_000 })));
}

if (part === 'modes') {
  const [henry, peter] = await party('henry', 'peter');
  await open([henry, peter], 'afterhours');
  await phaseIs('play');
  const isShown = (page, name) => page.$eval(name, (n) => getComputedStyle(n).display !== 'none' && getComputedStyle(n).opacity !== '0');
  const drained = (page, name) => page.$eval(name, (n) => parseFloat(getComputedStyle(n).strokeDashoffset));
  const TOY = (seat) => `.ah-toy.seat${seat}`;
  check('at first nobody blazes or has a bubble', !(await isShown(tv, `${TOY(0)} > em`)) && !(await isShown(tv, `${TOY(0)} > u`)));

  await inClub(({ club }) => {
    const { state: now } = club.game;
    now.ghosts.forEach((ghost) => Object.assign(ghost, { state: 'den', wait: 60 }));
    now.toys[0].safe = 2.5;
  });
  await until(() => henry.$eval('.game', (g) => g.classList.contains('ah-untouchable')), 1500);
  await sleep(300);
  check('who cannot be caught has a bubble on the TV, and nobody else', await isShown(tv, `${TOY(0)} > u`) && !(await isShown(tv, `${TOY(1)} > u`)));
  check('and is told on the phone', (await cue(henry)) === 'Ghosts can’t catch you' && await cue(peter) === '', await cue(henry));
  const some = [await drained(tv, `${TOY(0)} .ah-ring-left`), await drained(henry, '.ah-ring-left')];
  await sleep(700);
  const more = [await drained(tv, `${TOY(0)} .ah-ring-left`), await drained(henry, '.ah-ring-left')];
  check('both rings run out together', more.every((left, i) => left > some[i] + 15) && Math.abs(more[0] - more[1]) < 8, `${some} then ${more}`);
  check('and then it is over', await until(async () => !(await isShown(tv, `${TOY(0)} > u`)) && (await cue(henry)) === '', 3000));

  await inClub(({ club }) => { club.game.drink(1); });
  await sleep(500);
  check('a drink makes everybody blaze', await isShown(tv, `${TOY(0)} > em`) && await isShown(tv, `${TOY(1)} > em`));
  check('and both phones say so', (await Promise.all([henry, peter].map(cue))).every((text) => text === 'Eat the blue ghosts!'));
  await inClub(({ club }) => { club.game.state.brave = 1.2; });
  check('until it wears off', await until(async () => !(await isShown(tv, `${TOY(0)} > em`)) && (await cue(peter)) === '', 3000));
}

if (part === 'late') {
  const [henry, peter] = await party('henry', 'peter');
  await open([henry, peter], 'afterhours');
  await phaseIs('play');
  await inClub(({ club }) => { club.game.state.ghosts.forEach((ghost) => Object.assign(ghost, { state: 'den', wait: 1e6 })); });
  const HELD_MS = 180;
  await henry.evaluate((ms) => {
    RTCDataChannel.prototype.send = () => {};
    const post = WebSocket.prototype.send;
    WebSocket.prototype.send = function held(data) { setTimeout(() => { if (this.readyState === 1) post.call(this, data); }, ms); };
  }, HELD_MS);
  const press = await padOf(henry);
  let turned = 0;
  const ROUNDS = 8;
  for (let round = 0; round < ROUNDS; round++) {
    // Runs down the left side, and swipes right while it is still a little before an opening.
    const row = await inClub(({ club }) => {
      const { toys, maze } = club.game.state;
      const [y] = [4, 7, 10, 13].filter((at) => maze.rows[at][2] !== '#' && maze.rows[at + 1][1] !== '#' && maze.rows[at + 2][1] !== '#');
      Object.assign(toys[0], { x: 1, y: y - 2, dir: 'down', want: 'down' });
      return y;
    });
    await until(() => inClub(({ club }, y) => club.game.state.toys[0].y > y - 0.7, row), 1000);
    await press('right');
    await sleep(500);
    if (await inClub(({ club }, y) => club.game.state.toys[0].y === y && club.game.state.toys[0].x > 1.5, row)) turned++;
    await sleep(150);
  }
  check('swipes that arrive after the corner still take it', turned >= ROUNDS - 1, `${turned} of ${ROUNDS}, each held back ${HELD_MS} ms`);
}

// These people see the TV and tap their phones a little late, like real ones.
async function playOn(phones, isDone, seconds) {
  const presses = await Promise.all(phones.map(padOf));
  const taps = [];
  const shadow = { state: await state(), players: phones.map((_, i) => i), act: (seat, { dir }) => taps.push(presses[seat](dir)) };
  const bots = phones.map((_, seat) => new Bot(shadow, seat, PEOPLE.keen, mulberry32(seat + 5)));
  const end = Date.now() + seconds * 1000;
  let last = Date.now();
  while (Date.now() < end && !isDone(shadow.state)) {
    bots.forEach((bot) => bot.step((Date.now() - last) / 1000));
    last = Date.now();
    await Promise.all(taps.splice(0));
    shadow.state = await state();
  }
  return shadow.state;
}

if (part === 'night' || part === 'group') {
  const phones = await party(...ALL.slice(0, many));
  await open(phones, 'afterhours');
  const first = await playOn(phones, (now) => now.room > 0 || now.over, 90);
  check('they clear the first room by tapping', first.room === 1, `${first.toys.map((toy) => toy.points).join(' and ')} points, ${first.candles} candles`);
  if (part === 'group') {
    await phones.at(-1).close();
    check('when one phone is gone, the others go on', await comes((now) => now.toys.at(-1).away && !now.alone, 12_000));
    await tv.shot('ah-one-away.png');
  }
  await inClub(({ club }, row) => {
    const { state: now } = club.game;
    club.game.enter(4);
    now.food = now.food.map((_, at) => (at >= row * 27 + 2 && at <= row * 27 + 6 ? 1 : 0));
    now.left = 5;
    now.helping = club.game.rules.helpings - 1;
  }, BOTTOM);
  await phaseIs('play');
  await (await padOf(phones[0]))('left');
  await phaseIs('cleared');
  await tv.shot('ah-dawn.png');
  await tv.waitForSelector('.plaque', { timeout: 12_000 });
  await sleep(700);
  await tv.shot(`ah-won-${part}-${many}.png`);
  check('the last crumb wins the night', /Not a crumb left/.test(await tv.$eval('.plaque', (p) => p.textContent)));
  await phones[0].waitForSelector('.ending', { timeout: 8000 });
  await sleep(500);
  await phones[0].shot('ah-phone-won.png');
  await phones[0].tap('.ending .chip');
  check('and they can play again, a night further on', await comes((now) => !now.over && now.level === 1, 5000));

  await phaseIs('play');
  await inClub(({ club }) => {
    const { state: now } = club.game;
    now.candles = 1;
    now.toys.forEach((toy, seat) => { toy.down = seat > 0; });
    Object.assign(now.ghosts[0], { state: 'roam', x: Math.round(now.toys[0].x), y: Math.round(now.toys[0].y) });
  });
  await tv.waitForSelector('.plaque', { timeout: 12_000 });
  await sleep(700);
  await tv.shot(`ah-lost-${part}-${many}.png`);
  check('without candles it is lights out', /Lights out/.test(await tv.$eval('.plaque', (p) => p.textContent)));
}

if (part === 'sizes') {
  const phones = await party(...ALL);
  await open(phones, 'afterhours');
  await phaseIs('play');
  for (const [i, page] of phones.entries()) await (await padOf(page))(i % 2 ? 'right' : 'left');
  await sleep(1200);
  for (const [width, height] of [[1024, 768], [1280, 720], [1920, 1080]]) {
    await tv.setViewport({ width, height });
    await sleep(400);
    await tv.shot(`ah-eight-${width}.png`);
  }
  const page = phones[1];
  for (const [width, height] of [[360, 560], [390, 664], [430, 800]]) {
    await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await sleep(300);
    await page.shot(`ah-phone-${width}.png`);
    check(`the pad fits a phone of ${width} by ${height}`, await page.evaluate(() => {
      const [pad, pause] = ['.ah-pad', '.ah-pause'].map((name) => document.querySelector(name).getBoundingClientRect());
      return pad.left >= 0 && pad.right <= innerWidth && pad.bottom <= pause.top && pause.bottom <= innerHeight;
    }));
  }
}
await done();
