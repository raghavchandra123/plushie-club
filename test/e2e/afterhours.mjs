// Plays After Hours on one TV page and several phones, by tapping and swiping, or on phones only.
// Usage: node tools/guard.mjs node test/e2e/afterhours.mjs [controls|modes|late|night|group|sizes|hand|hand-night] [how many in a group]
import { mulberry32 } from '../../docs/shared/rng.js';
import { Bot, PEOPLE } from '../afterhours.bots.js';
import { check, sleep, start, until } from './kit.mjs';

const part = process.argv[2] ?? 'controls';
const many = part === 'night' ? 2 : Number(process.argv[3] ?? 3);
const SPOTS = { up: [0.5, 0.13], down: [0.5, 0.87], left: [0.13, 0.5], right: [0.87, 0.5] };
const ALL = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];
const BOTTOM = 16;

const HELD = { sideways: [664, 390], upright: [390, 664] };
// The way a finger goes on the glass for each way on the picture, which an upright phone shows turned a quarter.
const FINGERS = {
  sideways: { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] },
  upright: { up: [1, 0], down: [-1, 0], left: [0, -1], right: [0, 1] },
};
const isHand = part.startsWith('hand');

const { tv, party, open, inClub, done } = await start({ onPhones: isHand ? ALL[0] : null });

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

// The last room, with five crumbs left beside the first plushie.
const lastCrumbs = () => inClub(({ club }, row) => {
  const { state: now } = club.game;
  club.game.enter(4);
  now.food = now.food.map((_, at) => (at >= row * 27 + 2 && at <= row * 27 + 6 ? 1 : 0));
  now.left = 5;
  now.helping = club.game.rules.helpings - 1;
}, BOTTOM);

// These people see the TV and tap their phones a little late, like real ones.
async function playOn(phones, isDone, seconds, pressOn = padOf) {
  const presses = await Promise.all(phones.map(pressOn));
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
  await lastCrumbs();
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

const hold = (page, [width, height]) => page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

// A swipe on a phone that shows the maze itself, from a place on the glass given in shares of it.
async function swipe(page, held, dir, [left, top] = [0.5, 0.5]) {
  const [dx, dy] = FINGERS[held][dir];
  const [x, y] = [HELD[held][0] * left, HELD[held][1] * top];
  await page.touchscreen.touchStart(x, y);
  for (let i = 1; i <= 3; i++) await page.touchscreen.touchMove(x + dx * i * 10, y + dy * i * 10);
  await page.touchscreen.touchEnd();
}
const ghostsAsleep = () => inClub(({ club }) => { club.game.state.ghosts.forEach((ghost) => Object.assign(ghost, { state: 'den', wait: 1e6 })); });
const spotOf = (page, seat) => page.$eval(`.ah-toy.seat${seat}`, (toy) => {
  const { x, y, width, height } = toy.getBoundingClientRect();
  return [x + width / 2, y + height / 2];
});

if (part === 'hand') {
  const phones = await party(...ALL.slice(0, many));
  await open(phones, 'afterhours');
  await Promise.all(phones.map((page) => hold(page, HELD.sideways)));
  check('every phone shows the maze with everybody in it', (await Promise.all(phones.map((page) => page.$$('.ah-maze .ah-toy')))).every((toys) => toys.length === many));
  check('and marks one plushie, its own', (await Promise.all(phones.map((page) => page.$$eval('.ah-here', (all) => all.map((one) => one.parentNode.className.match(/seat(\d)/)[1]).join())))).join() === phones.map((_, seat) => seat).join());
  check('it shows how to swipe, and never says TV', (await Promise.all(phones.map((page) => page.evaluate(() => !document.querySelector('.ah-hint').hidden && !/TV/.test(document.body.innerText))))).every(Boolean));
  await phaseIs('play');
  await ghostsAsleep();

  for (const [held, size] of Object.entries(HELD)) {
    await Promise.all(phones.map((page) => hold(page, size)));
    await sleep(300);
    const page = phones[1];
    const fits = await page.evaluate(() => {
      const maze = document.querySelector('.ah-maze').getBoundingClientRect();
      const beside = [...document.querySelectorAll('.ah-side > *, header .corner-button')].map((one) => one.getBoundingClientRect());
      const isIn = (box) => box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight;
      const touches = (box) => box.left < maze.right && box.right > maze.left && box.top < maze.bottom && box.bottom > maze.top;
      return { ok: isIn(maze) && beside.every((box) => isIn(box) && !touches(box)), tile: Math.max(maze.width, maze.height) / 25.8 };
    });
    check(`${held}: the maze and all beside it fit`, fits.ok, `a tile is ${fits.tile.toFixed(1)} px`);

    for (const seat of [1, 0]) {
      const wrong = [];
      const waits = [];
      const from = { up: [0.5, 0.5], down: [0.04, 0.9], left: [0.96, 0.7], right: [0.3, 0.3] };
      for (const dir of Object.keys(from)) {
        const at = await inClub(({ club }, who, [dx, dy]) => {
          const { maze: { rows }, toys } = club.game.state;
          const spots = rows.flatMap((row, y) => [...row].map((_, x) => [x, y]));
          const spot = spots.find(([x, y]) => [0, 1, 2].every((n) => '.o'.includes(rows[y + dy * n]?.[x + dx * n] ?? '#')));
          Object.assign(toys[who], { x: spot[0], y: spot[1], dir: null, want: null });
          return spot;
        }, seat, FINGERS.sideways[dir]);
        await sleep(400);
        const before = await spotOf(phones[seat], seat);
        const start = Date.now();
        await swipe(phones[seat], held, dir, from[dir]);
        const [fx, fy] = FINGERS[held][dir];
        const goes = await until(async () => {
          const [x, y] = await spotOf(phones[seat], seat);
          return (x - before[0]) * fx + (y - before[1]) * fy > 4;
        }, 1500);
        waits.push(Date.now() - start);
        const went = await until(async () => {
          const { x, y } = (await state()).toys[seat];
          return { up: y < at[1] - 0.5, down: y > at[1] + 0.5, left: x < at[0] - 0.5, right: x > at[0] + 0.5 }[dir];
        }, 1500);
        if (!goes || !went) wrong.push(dir);
      }
      check(`${held}: on ${seat ? 'a guest’s phone' : 'the phone that runs the club'} the plushie follows the finger, from anywhere`, wrong.length === 0, wrong.join() || `seen within ${Math.max(...waits)} ms of the touch`);
    }
    await sleep(1500);
    const real = await Promise.all(phones.map((_, seat) => spotOf(phones[0], seat)));
    const seen = await Promise.all(phones.map((_, seat) => spotOf(phones[1], seat)));
    const off = Math.max(...real.map(([x, y], seat) => Math.hypot(x - seen[seat][0], y - seen[seat][1]))) / fits.tile;
    check(`${held}: both phones show everybody in the same places`, off < 0.6, `${off.toFixed(2)} tiles apart at most`);
  }
  check('who has swiped is not shown how any more', await phones[1].$eval('.ah-hint', (hint) => hint.hidden));

  await phones[1].tap('.ah-side-right .corner-button');
  const says = (page) => page.$eval('.ah-sign', (sign) => (sign.hidden ? '' : sign.textContent));
  check('a guest can pause, and everybody sees it', await until(async () => (await Promise.all(phones.map(says))).every((text) => text === 'Paused'), 2000));
  await sleep(300);
  const still = await Promise.all(phones.map((page) => spotOf(page, 1)));
  await swipe(phones[1], 'upright', 'up');
  await sleep(400);
  const then = await Promise.all(phones.map((page) => spotOf(page, 1)));
  const moved = Math.max(...then.map(([x, y], i) => Math.hypot(x - still[i][0], y - still[i][1])));
  check('nothing moves then', moved < 0.5, `${moved.toFixed(2)} px`);
  await phones[0].tap('.ah-side-right .corner-button');
  check('and another can go on', await phaseIs('play'));

  await inClub(({ club }) => {
    const { toys, ghosts } = club.game.state;
    toys.forEach((toy) => Object.assign(toy, { x: 1, y: 1, dir: null, want: null, safe: 0 }));
    const spot = { x: 25, y: 16 };
    Object.assign(toys[1], spot);
    Object.assign(ghosts[0], { state: 'roam', ...spot });
  });
  check('a ghost puts the guest to sleep on every phone', await until(async () => (await Promise.all(phones.map((page) => page.$eval('.ah-toy.seat1', (toy) => toy.dataset.is)))).every((is) => is === 'down'), 3000));
  await sleep(500);
  await phones[1].shot(`ah-hand-asleep-${many}.png`);
  await ghostsAsleep();
  await inClub(({ club }) => { const { toys } = club.game.state; Object.assign(toys[1], { x: toys[0].x, y: toys[0].y }); });
  const modeOf = (page) => page.$eval('.ah-hand', (root) => root.dataset.mode);
  check('and who is woken cannot be caught for a while, as its phone shows', await until(async () => (await modeOf(phones[1])) === 'safe', 3000));
  await inClub(({ club }) => { club.game.drink(0); });
  check('a drink shows on every phone', await until(async () => (await Promise.all(phones.map(modeOf))).every((mode) => mode === 'brave'), 2000));
}

if (part === 'hand-night') {
  const phones = await party(...ALL.slice(0, many));
  await open(phones, 'afterhours');
  await Promise.all(phones.map((page, i) => hold(page, i % 2 ? HELD.upright : HELD.sideways)));
  const first = await playOn(phones, (now) => now.room > 0 || now.over, 90, (page, i) => (dir) => swipe(page, i % 2 ? 'upright' : 'sideways', dir));
  check('they clear the first room by swiping', first.room === 1, `${first.toys.map((toy) => toy.points).join(' and ')} points, ${first.candles} candles`);
  await phaseIs('play');
  await lastCrumbs();
  await phaseIs('play');
  await swipe(phones[0], 'sideways', 'left');
  await phaseIs('cleared');
  await Promise.all(phones.map((page) => page.waitForSelector('.ending', { timeout: 12_000 })));
  await sleep(700);
  const { toys } = await state();
  const best = Math.max(...toys.map((toy) => toy.points)).toLocaleString('en-GB');
  const sheets = await Promise.all(phones.map((page) => page.$eval('.ending', (ending) => ending.innerText)));
  check('at the end every phone says how much everybody ate', sheets.every((text) => toys.every((toy) => text.includes(toy.points.toLocaleString('en-GB')))), best);
  for (const [i, page] of phones.slice(0, 2).entries()) await page.shot(`ah-hand-won-${many}-${i}.png`);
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
