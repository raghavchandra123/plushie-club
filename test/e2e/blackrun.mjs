// Plays the Black Run on one TV page and several phones, with two thumbs on each.
// Usage: node tools/guard.mjs node test/e2e/blackrun.mjs [controls|sideways|race|leaver|late|sizes] [how many in a race]
import { createHill } from '../../docs/games/blackrun/hill.js';
import { EDGE, HOME_S, RUNS } from '../../docs/games/blackrun/logic.js';
import { mulberry32 } from '../../docs/shared/rng.js';
import { Bot, PEOPLE } from '../blackrun.bots.js';
import { check, sleep, start, until } from './kit.mjs';

const part = process.argv[2] ?? 'controls';
const many = Number(process.argv[3] ?? 3);
const ALL = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];
const WHO = ['keen', 'casual', 'shaky', 'casual', 'keen', 'casual', 'shaky', 'casual'];
const INSET = 0.19;

const { tv, party, open, inClub, done } = await start(part === 'race' ? { width: 1920, height: 1080 } : {});

const race = () => inClub(({ club }) => ({ ...JSON.parse(JSON.stringify(club.game.state)), over: club.game.over }));
const sledOf = async (seat) => (await race()).sleds[seat];
const comes = (what, ms = 3000) => until(async () => what(await race()), ms);
const phaseIs = (phase, ms = 12_000) => comes((now) => now.phase === phase, ms);
const middle = ({ x, y, width, height }) => [x + width / 2, y + height / 2];

async function thumbsOf(page) {
  const [pad, tuck] = await Promise.all(['.br-pad', '.br-tuck'].map(async (name) => (await page.$(name)).boundingBox()));
  const hands = { steer: null, tuck: null };
  // A phone that stays upright shows the game turned a quarter, with its left at the top of the screen.
  const isTurned = await page.evaluate(() => innerHeight > innerWidth);
  const along = (x) => 0.5 + x * (0.5 - INSET);
  const at = (x) => (isTurned ? [pad.x + pad.width * 0.4, pad.y + pad.height * along(x)] : [pad.x + pad.width * along(x), pad.y + pad.height * 0.6]);
  return {
    pad, tuck, hands,
    async steer(x) {
      if (hands.steer) await hands.steer.move(...at(x));
      else hands.steer = await page.touchscreen.touchStart(...at(x));
    },
    async hold(isTuck) {
      if (isTuck === Boolean(hands.tuck)) return;
      if (isTuck) hands.tuck = await page.touchscreen.touchStart(...middle(tuck));
      else { await hands.tuck.end(); hands.tuck = null; }
    },
    async off() {
      for (const name of ['steer', 'tuck']) { await hands[name]?.end(); hands[name] = null; }
    },
  };
}
const clear = () => inClub(({ club }) => { club.game.hill.things.length = 0; });

if (part === 'controls') {
  const [henry, peter] = await party('henry', 'peter');
  await open([henry, peter], 'blackrun');
  check('the phone says how to steer', await until(async () => (await henry.$eval('.br-about', (a) => a.textContent)) === 'Slide to steer', 3000));
  check('the TV counts down', await until(() => tv.$eval('.br-count', (c) => !c.hidden && c.textContent === '3'), 4000));
  const thumbs = await thumbsOf(henry);
  const other = await thumbsOf(peter);
  await phaseIs('run');
  await clear();
  await thumbs.steer(-0.9);
  check('the sled goes where the thumb is', await comes(({ sleds }) => Math.abs(sleds[0].x + 0.9 * EDGE) < 0.5, 3500), `${(await sledOf(0)).x}`);
  for (let x = -0.9; x <= 0.5; x += 0.1) await thumbs.steer(x);
  check('and follows it', await comes(({ sleds }) => Math.abs(sleds[0].x - 0.5 * EDGE) < 0.6, 3500), `${(await sledOf(0)).x}`);

  await thumbs.hold(true);
  check('holding tucks', await comes(({ sleds }) => sleds[0].tuck, 800));
  check('and the phone shows it', await henry.$eval('.game', (g) => g.classList.contains('br-tucked')));
  await sleep(1500);
  const now = await race();
  check('which is faster', now.sleds[0].v > now.sleds[1].v + 2, `${now.sleds[0].v.toFixed(1)} and ${now.sleds[1].v.toFixed(1)}`);
  const wide = middle(thumbs.pad);
  await thumbs.hands.tuck.move(thumbs.tuck.x + 5, thumbs.tuck.y - 60);
  await thumbs.hands.tuck.move(...wide);
  await sleep(1600);
  check('a finger that slid off still holds', (await sledOf(0)).tuck);
  await thumbs.hold(false);
  check('until it is lifted', await comes(({ sleds }) => !sleds[0].tuck, 800));

  await thumbs.hold(true);
  await comes(({ sleds }) => sleds[0].tuck, 800);
  await henry.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  check('a phone that is locked lets go', await comes(({ sleds }) => !sleds[0].tuck, 800));
  await henry.evaluate(() => { delete document.hidden; });
  await thumbs.off();

  await inClub(({ club }) => {
    const { hill, state } = club.game;
    hill.things.push({ kind: 'rock', x: state.sleds[1].x, s: state.sleds[1].s + 5 });
    state.sleds[1].want = state.sleds[1].x;
  });
  await other.hold(true);
  check('a rock throws one over', await comes(({ sleds }) => sleds[1].tumble > 0, 2500));
  check('and the phone shows that', await until(() => peter.$eval('.game', (g) => g.dataset.is === 'down'), 800));
  await tv.shot('br-tumble.png');
  await peter.shot('br-phone-down.png');
  check('it is up again in no time, and safe for a moment', await comes(({ sleds }) => !sleds[1].tumble && sleds[1].safe > 0, 2000));
  await until(() => peter.$eval('.game', (g) => g.dataset.is === 'safe'), 800);
  await peter.shot('br-phone-safe.png');
  await other.off();

  const before = await race();
  await tv.reload();
  await tv.waitForSelector('.br-hill', { timeout: 15_000 });
  check('the TV reloads into the same race', await comes((then) => then.seed === before.seed && then.sleds[0].s >= before.sleds[0].s - 3, 6000));
  await henry.reload();
  await henry.waitForSelector('.br-pad', { timeout: 20_000 });
  check('and so does a phone', await comes(({ sleds, alone }) => !alone && !sleds[0].away, 8000));
  await phaseIs('run', 8000);
  const again = await thumbsOf(henry);
  await again.steer(-0.6);
  check('which steers again at once', await comes(({ sleds }) => Math.abs(sleds[0].x + 0.6 * EDGE) < 0.6, 4000), `${(await sledOf(0)).x}`);
  await again.off();

  await peter.close();
  check('with nobody else left it waits', await comes(({ alone }) => alone, 15_000));
  await sleep(400);
  await tv.shot('br-waiting.png');
  check('and says for whom', /Peter/.test(await tv.$eval('.br-sign', (s) => s.textContent)));
}

const hold = (page, width, height) => page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
// Where things are for whoever holds the phone sideways, whichever way its screen is drawn.
const held = (page, ...names) => page.evaluate((all) => {
  const isTurned = innerHeight > innerWidth;
  const boxes = all.map((name) => {
    const { left, right, top, bottom } = document.querySelector(name).getBoundingClientRect();
    return isTurned ? { left: top, right: bottom, top: innerWidth - right, bottom: innerWidth - left } : { left, right, top, bottom };
  });
  return { boxes, wide: Math.max(innerWidth, innerHeight), tall: Math.min(innerWidth, innerHeight) };
}, names);
const isIn = (box, { wide, tall }) => box.left > -0.5 && box.top > -0.5 && box.right < wide + 0.5 && box.bottom < tall + 0.5;

async function fits(page) {
  const { boxes, ...screen } = await held(page, '.br-pad', '.br-tuck', '.br-knob', 'header', '.br-top', '.corner-button', 'header .tiny-head');
  const [pad, tuck, knob, header, top, home, head] = boxes;
  return boxes.every((box) => isIn(box, screen)) && pad.right <= tuck.left && knob.right <= pad.right && pad.top >= header.bottom - 1
    && top.bottom <= pad.top + 1 && head.right <= top.left && top.right <= home.left && pad.right - pad.left > 0.4 * screen.wide;
}

if (part === 'sideways') {
  const [henry, peter] = await party('dino', 'peter');
  await open([henry, peter], 'blackrun');
  check('a phone that stays upright shows it turned', await fits(henry));
  await henry.shot('br-phone-turned-gate.png');
  await phaseIs('run');
  await clear();
  let thumbs = await thumbsOf(henry);
  await thumbs.steer(-0.8);
  check('a thumb on the left goes left', await comes(({ sleds }) => Math.abs(sleds[0].x + 0.8 * EDGE) < 0.5, 3500), `${(await sledOf(0)).x}`);
  await thumbs.steer(0.8);
  check('and one on the right goes right', await comes(({ sleds }) => Math.abs(sleds[0].x - 0.8 * EDGE) < 0.5, 3500), `${(await sledOf(0)).x}`);
  await thumbs.off();

  await hold(henry, 750, 340);
  await sleep(300);
  check('a phone that turns shows it the right way up', await fits(henry));
  thumbs = await thumbsOf(henry);
  await thumbs.steer(-0.8);
  check('where left is left', await comes(({ sleds }) => Math.abs(sleds[0].x + 0.8 * EDGE) < 0.5, 3500), `${(await sledOf(0)).x}`);
  await thumbs.steer(0.8);
  check('and right is right', await comes(({ sleds }) => Math.abs(sleds[0].x - 0.8 * EDGE) < 0.5, 3500), `${(await sledOf(0)).x}`);
  await thumbs.hold(true);
  check('with the other thumb on the tuck', await comes(({ sleds }) => sleds[0].tuck, 800));
  await sleep(200);
  await henry.shot('br-phone-landscape.png');
  await thumbs.off();

  await henry.tap('.corner-button');
  const inside = async (...names) => { const { boxes, ...screen } = await held(henry, ...names); return boxes.every((box) => isIn(box, screen)); };
  check('the way out fits', await inside('.leave .chip', '.leave .chip.quiet'));
  await henry.tap('.leave .chip.quiet');
  await inClub(({ club }) => {
    const { game } = club;
    game.line(2);
    Object.assign(game.state, { phase: 'run', points: [4, 2] });
    game.state.sleds.forEach((sled, seat) => { sled.s = 455 - seat * 4; });
  });
  await Promise.all([henry, peter].map((page) => page.waitForSelector('.ending', { timeout: 25_000 })));
  await sleep(500);
  const ends = ['.ending .me', '.ending h1', '.ending p', '.ending .chip', '.ending .chip.quiet'];
  check('the end fits the right way up', await inside(...ends));
  await henry.shot('br-phone-end-landscape.png');
  await hold(henry, 360, 560);
  await sleep(300);
  check('and turned', await inside(...ends));
  await henry.shot('br-phone-end-turned.png');
  await hold(henry, 750, 340);
  await henry.tap('.ending .chip.quiet');
  await henry.waitForSelector('.cards', { timeout: 8000 });
  await sleep(300);
  check('the menu fits a phone still held sideways', await henry.evaluate(() => [...document.querySelectorAll('.game-card, .small-button')].every((one) => { const box = one.getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth && (!one.matches('.game-card') || box.width > 120); })));
  await henry.shot('br-menu-landscape.png');
  check('and is not turned on one that is upright', await peter.evaluate(() => getComputedStyle(document.querySelector('#app')).transform) === 'none');
  await peter.shot('br-menu-upright.png');
}

// These people see the TV and move their thumbs a little late, like real ones.
async function rideOn(phones, isDone, seconds) {
  const thumbs = await Promise.all(phones.map(thumbsOf));
  const shadow = { state: await race(), hill: null };
  const bots = phones.map((_, seat) => new Bot(shadow, seat, PEOPLE[WHO[seat]], mulberry32(seat + 5)));
  const end = Date.now() + seconds * 1000;
  let last = Date.now();
  while (Date.now() < end && !isDone(shadow.state)) {
    const { seed, run } = shadow.state;
    if (shadow.hill?.seed !== seed || shadow.hill.run !== run) shadow.hill = createHill(seed, run);
    const moves = [];
    bots.forEach((bot) => bot.step((Date.now() - last) / 1000, Date.now() / 1000, (seat, x, tuck) => { moves[seat] = { x: Math.max(-1, Math.min(1, x)), tuck }; }));
    last = Date.now();
    await Promise.all(moves.map(async (move, seat) => { await thumbs[seat].steer(move.x); await thumbs[seat].hold(move.tuck); }));
    shadow.state = await race();
  }
  await Promise.all(thumbs.map((one) => one.off()));
  return shadow.state;
}

if (part === 'race') {
  const phones = await party(...ALL.slice(0, many));
  await open(phones, 'blackrun');
  await tv.evaluate(() => {
    window.pictures = [];
    let last = performance.now();
    requestAnimationFrame(function count(now) { window.pictures.push(now - last); last = now; requestAnimationFrame(count); });
  });
  await sleep(600);
  await tv.shot(`br-gate-${many}.png`);
  for (let run = 0; run < RUNS; run++) {
    const riding = rideOn(phones, (now) => now.phase === 'home' && now.run === run, 90);
    await comes((now) => now.phase === 'run' && now.run === run && now.ran > 16, 40_000);
    await tv.shot(`br-race-${many}-${run}.png`);
    await phones[0].shot(`br-phone-${many}-${run}.png`);
    const { sleds, ran, points } = await riding;
    check(`run ${run + 1}: everybody is down`, sleds.every((sled) => sled.time !== null || sled.place !== null) && ran < 70, `${ran.toFixed(0)} s, first in ${Math.min(...sleds.map((sled) => sled.time ?? 99)).toFixed(1)} s`);
    check('and the points add up', points.reduce((sum, one) => sum + one) === (run + 1) * (many * (many + 1)) / 2, points.join());
    await sleep(2200);
    await tv.shot(`br-home-${many}-${run}.png`);
    if (many === 3 && run === 0) {
      await phones[2].reload();
      await phones[2].waitForSelector('.br-pad', { timeout: 20_000 });
    }
    if (run + 1 < RUNS) await comes((now) => now.run === run + 1, HOME_S * 1000 + 3000);
  }
  await tv.waitForSelector('.plaque', { timeout: 15_000 });
  await sleep(900);
  await tv.shot(`br-won-${many}.png`);
  const { points } = await race();
  const winners = await inClub(({ club }) => club.game.result.winners.map((id) => club.players.find((p) => p.id === id).plushie));
  check('whoever has the most points wins', winners.join() === ALL.slice(0, many).filter((_, seat) => points[seat] === Math.max(...points)).join(), `${winners}: ${points}`);
  await phones[0].waitForSelector('.ending', { timeout: 8000 });
  await sleep(500);
  await phones[0].shot(`br-phone-won-${many}.png`);
  const pictures = await tv.evaluate(() => window.pictures.slice(120).sort((a, b) => a - b));
  const share = (k) => pictures[Math.floor((pictures.length - 1) * k)];
  check('the picture moves smoothly', share(0.98) < 34, `${(1000 / share(0.5)).toFixed(0)} a second, 98 of 100 within ${share(0.98).toFixed(0)} ms, the slowest ${share(1).toFixed(0)} ms`);
  await phones[0].tap('.ending .chip.quiet');
  await tv.waitForSelector('.game-cards', { timeout: 8000 });
  check('the book remembers who won', (await tv.$$eval('.game-card', (all) => all.at(-1).textContent)) !== 'Black Run', await tv.$$eval('.game-card', (all) => all.at(-1).textContent));
}

if (part === 'leaver') {
  const [henry, peter, kenny] = await party('henry', 'peter', 'kenny');
  await open([henry, peter, kenny], 'blackrun');
  await phaseIs('run');
  await clear();
  await comes(({ ran }) => ran > 3, 6000);
  await kenny.close();
  check('a phone that is gone leaves the race', await comes(({ sleds }) => sleds[2].away, 15_000));
  const before = await race();
  await sleep(1500);
  const after = await race();
  check('and the others ride on', !after.alone && after.phase === 'run' && [0, 1].every((seat) => after.sleds[seat].s > before.sleds[seat].s + 8), `${(after.sleds[0].s - before.sleds[0].s).toFixed(1)} further`);
  check('it is off the rail too', await tv.$$eval('.br-rail i', (dots) => dots.map((dot) => getComputedStyle(dot).display === 'none').join()) === 'false,false,true');
  await tv.shot('br-leaver.png');
  await inClub(({ club }) => { club.game.state.sleds.slice(0, 2).forEach((sled, seat) => { sled.s = 452 - seat * 4; }); });
  check('the run ends without it', await phaseIs('home', 8000));
  const { points } = await race();
  check('which gets nothing for it', points[2] === 0 && points[0] > points[1], points.join());
  check('and the next run begins', await comes((now) => now.run === 1 && now.phase === 'run', 16_000));
}

if (part === 'late') {
  const [henry, peter] = await party('henry', 'peter');
  await open([henry, peter], 'blackrun');
  const thumbs = await thumbsOf(henry);
  await phaseIs('run');
  await clear();
  const HELD_MS = 180;
  await henry.evaluate((ms) => {
    RTCDataChannel.prototype.send = () => {};
    const post = WebSocket.prototype.send;
    WebSocket.prototype.send = function held(data) { setTimeout(() => { if (this.readyState === 1) post.call(this, data); }, ms); };
  }, HELD_MS);
  let passed = 0;
  let within = 0;
  const ROUNDS = 8;
  for (let round = 0; round < ROUNDS; round++) {
    // A pine in the way, and the thumb moves when there is only just time to get past it.
    const side = round % 2 ? 1 : -1;
    await thumbs.steer(0);
    await comes(({ sleds }) => Math.abs(sleds[0].x) < 0.1, 3000);
    await inClub(({ club }) => {
      const { hill, state } = club.game;
      Object.assign(state.sleds[0], { s: 60, x: 0, vx: 0, v: 8, tumble: 0, safe: 0 });
      Object.assign(state.sleds[1], { s: 60, x: 8, want: 8 });
      hill.things.length = 0;
      hill.things.push({ kind: 'pine', x: 0, s: 65.2 });
    });
    const moved = Date.now();
    await thumbs.steer(side * 0.6);
    await comes(({ sleds }) => sleds[0].want * side > 1, 1500);
    within = Math.max(within, Date.now() - moved);
    await comes(({ sleds }) => sleds[0].s > 67 || sleds[0].tumble > 0, 3000);
    if (!(await sledOf(0)).tumble) passed++;
  }
  check('thumbs that arrive late still get past the tree', passed >= ROUNDS - 1, `${passed} of ${ROUNDS}, each held back ${HELD_MS} ms, at most ${within} ms on the way`);

  await clear();
  await thumbs.hold(true);
  await comes(({ sleds }) => sleds[0].tuck, 1500);
  let loose = 0;
  for (let i = 0; i < 30; i++) { if (!(await sledOf(0)).tuck) loose++; await sleep(100); }
  check('and holding on does not flicker', loose === 0, `${loose} of 30`);
}

if (part === 'sizes') {
  const phones = await party(...ALL);
  await open(phones, 'blackrun');
  await phaseIs('run');
  const thumbs = await Promise.all(phones.map(thumbsOf));
  await Promise.all(thumbs.map((one, i) => one.steer(-0.95 + i * 0.27)));
  await clear();
  await sleep(2600);
  for (const [width, height] of [[1024, 768], [1280, 720], [1920, 1080]]) {
    await tv.setViewport({ width, height });
    await sleep(400);
    await tv.shot(`br-eight-${width}.png`);
    check(`the board fits a TV of ${width} by ${height}`, await tv.evaluate(() => {
      const [board, rail] = ['.br-board', '.br-rail'].map((name) => document.querySelector(name).getBoundingClientRect());
      return board.left >= 0 && board.bottom < innerHeight && rail.right < innerWidth && rail.bottom < innerHeight;
    }));
  }
  const page = phones[1];
  await thumbs[1].off();
  for (const [width, height] of [[360, 560], [390, 664], [430, 800], [568, 256], [667, 331], [750, 340], [915, 412]]) {
    await hold(page, width, height);
    await sleep(300);
    const { steer, off } = await thumbsOf(page);
    await steer(1);
    await sleep(150);
    await page.shot(`br-phone-${width}.png`);
    check(`both thumbs fit a phone of ${width} by ${height}`, await fits(page));
    await off();
  }
}
await done();
