// Plays the Black Run on one TV page and several phones, with two thumbs on each.
// Without a TV (phones, phones-race and phones-speed) the first phone runs the club, and every phone shows the race itself.
// Usage: node tools/guard.mjs node test/e2e/blackrun.mjs [controls|sideways|race|leaver|late|sizes|phones|phones-race|phones-speed] [how many]
import { createHill, LENGTH } from '../../docs/games/blackrun/hill.js';
import { EDGE, HOME_S, RUNS } from '../../docs/games/blackrun/logic.js';
import { mulberry32 } from '../../docs/shared/rng.js';
import { Bot, PEOPLE } from '../blackrun.bots.js';
import { check, sleep, start, until } from './kit.mjs';

const part = process.argv[2] ?? 'controls';
const many = Number(process.argv[3] ?? 3);
const ALL = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];
const WHO = ['keen', 'casual', 'shaky', 'casual', 'keen', 'casual', 'shaky', 'casual'];
const INSET = 0.19;

const { tv, party, open, inClub, done } = await start(part === 'race' ? { width: 1920, height: 1080 } : part.startsWith('phones') ? { onPhones: ALL[0] } : {});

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

const hold = (page, width, height, deviceScaleFactor = 2) => page.setViewport({ width, height, deviceScaleFactor, isMobile: true, hasTouch: true });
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
// The game that a phone shows, whether it runs it or only follows it.
const peek = (page) => page.evaluate(async () => {
  const { Game } = await import(new URL('games/blackrun/logic.js', document.baseURI));
  const { tick } = Game.prototype;
  Game.prototype.tick = function seen(...rest) { window.shown = this; return tick.apply(this, rest); };
});
const shownOn = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.shown.state)));
const SIZES = [[664, 390], [390, 664], [360, 560], [430, 800], [740, 330]];
const WAY_MS = 70;
// Eight pictures at once are too much for the memory of one computer.
const blind = (pages) => Promise.all(pages.map((page) => page.evaluate(() => { CanvasRenderingContext2D.prototype.drawImage = () => {}; })));
const words = async (pages) => (await Promise.all(pages.map((page) => page.evaluate(() => document.body.innerText)))).join(' ');

// The picture fills the phone, a thumb has a half of it on either side, and nothing lies on anything else.
async function lies(page) {
  const { boxes, ...screen } = await held(page, '.br-hill', '.br-pad', '.br-tuck', '.br-lane', '.br-knob', '.br-tuck span', '.br-rail', '.corner-button', 'header .tiny-head', '.br-rank', '.br-runs');
  const [hill, pad, tuck, lane, knob, button, rail, home, head, rank, runs] = boxes;
  const isWhole = (box) => box.left <= 0.5 && box.top <= 0.5 && box.bottom >= screen.tall - 0.5;
  // Where the own sled stands, and the way right ahead of it.
  const own = { left: screen.wide * 0.22, right: screen.wide * 0.78, bottom: screen.tall * 0.6 };
  const isClear = (box) => box.right < own.left || box.left > own.right || box.top > own.bottom;
  return boxes.every((box) => isIn(box, screen)) && isWhole(hill) && hill.right >= screen.wide - 0.5 && isWhole(pad) && Math.abs(pad.right - screen.wide / 2) < 1 && Math.abs(tuck.left - pad.right) < 1
    && [lane, knob, button, rail, home, head, rank, runs].every(isClear) && head.right <= rank.left && rank.bottom <= lane.top && home.bottom <= rail.top && rail.bottom <= button.top;
}

if (part === 'phones') {
  const [henry, peter] = await party('henry', 'peter');
  await Promise.all([henry, peter].map(peek));
  await open([henry, peter], 'blackrun');
  check('both say what the thumbs do', await until(async () => /Slide to steer[^]*Hold to go faster/.test(await henry.evaluate(() => document.body.innerText)) && /Slide to steer/.test(await words([peter])), 3000));
  await sleep(900);
  await peter.shot('br-solo-gate.png');
  check('and count down', (await Promise.all([henry, peter].map((page) => until(() => page.$eval('.br-count', (c) => !c.hidden && c.textContent === '3'), 4000)))).every(Boolean));
  await phaseIs('run');
  await clear();
  await peter.evaluate(() => { window.shown.hill.things.length = 0; });

  const both = await Promise.all([henry, peter].map(thumbsOf));
  for (const [seat, page] of [henry, peter].entries()) {
    const thumbs = both[seat];
    const who = seat ? 'a guest' : 'the host';
    await thumbs.steer(-0.8);
    check(`${who} steers`, await comes(({ sleds }) => Math.abs(sleds[seat].x + 0.8 * EDGE) < 0.5, 3500), `${(await sledOf(seat)).x}`);
    await thumbs.hold(true);
    check('and tucks with the other thumb', await comes(({ sleds }) => sleds[seat].tuck, 800));
    for (let x = -0.8; x <= 0.61; x += 0.1) await thumbs.steer(x);
    check('while the first one moves on', await comes(({ sleds }) => sleds[seat].tuck && Math.abs(sleds[seat].want - 0.6 * EDGE) < 0.1 && sleds[seat].vx > 0.8, 1500), `${(await sledOf(seat)).want}`);
    check('which the phone shows', await page.$eval('.game', (g) => g.classList.contains('br-tucked')));
    if (seat) await page.shot('br-solo-tuck.png');
    await thumbs.off();
  }

  await sleep(200);
  const asked = await peter.evaluate(() => new Promise((resolve) => {
    // Nothing is waited for: the sled of a guest starts to move in the very next picture.
    const { shown } = window;
    const pad = document.querySelector('.br-pad').getBoundingClientRect();
    const [clientX, clientY] = [pad.x + pad.width / 2, pad.y + pad.height * 0.2];
    const [before, from] = [shown.state.sleds[1].want, performance.now()];
    const touch = new PointerEvent('pointerdown', { pointerId: 99, clientX, clientY, bubbles: true });
    document.querySelector('.br-pad').setPointerCapture = () => {};
    document.querySelector('.br-pad').dispatchEvent(touch);
    requestAnimationFrame(function look() {
      if (shown.state.sleds[1].want === before && performance.now() - from < 2000) return requestAnimationFrame(look);
      document.querySelector('.br-pad').dispatchEvent(new PointerEvent('pointerup', { pointerId: 99, bubbles: true }));
      resolve(performance.now() - from);
    });
  }));
  check('the thumb of a guest is answered at once', asked < 60, `${asked.toFixed(0)} ms`);

  await comes(({ sleds }) => Math.abs(sleds[1].x - sleds[1].want) < 0.1, 4000);
  await inClub(({ club }) => {
    const { hill, state } = club.game;
    hill.things.push({ kind: 'rock', x: state.sleds[1].x, s: state.sleds[1].s + 6 });
  });
  check('a guest sees its own sled go over', await until(() => peter.$eval('.game', (g) => g.dataset.is === 'down'), 3000) && await until(async () => (await shownOn(peter)).sleds[1].tumble > 0, 500));
  await peter.shot('br-solo-tumble.png');

  // Whoever is far ahead is not in the picture of the others.
  await inClub(({ club }) => { Object.assign(club.game.state.sleds[0], { s: club.game.state.sleds[1].s + 70, safe: 1.6 }); });
  check('one far ahead is out of sight, and first', await until(() => peter.$eval('.br-rank', (n) => n.textContent === '2nd'), 1500));

  for (const [width, height] of SIZES) {
    await Promise.all([henry, peter].map((page) => hold(page, width, height)));
    await sleep(350);
    check(`everything has its place on a phone of ${width} by ${height}`, (await Promise.all([henry, peter].map(lies))).every(Boolean));
    await peter.shot(`br-solo-${width}.png`);
    const thumbs = await thumbsOf(peter);
    const side = width > height ? -0.5 : 0.5;
    await thumbs.steer(side);
    check('and the thumb steers there', await comes(({ sleds }) => Math.abs(sleds[1].want - side * EDGE) < 0.2, 1500), `${(await sledOf(1)).want}`);
    await thumbs.off();
  }
  check('nobody is told of a TV', !(await words([henry, peter])).includes('TV'));

  await peter.close();
  check('with nobody else left it waits', await comes(({ alone }) => alone, 15_000));
  check('and says for whom', await until(async () => /Waiting for .*Peter/.test(await henry.$eval('.br-about', (a) => a.textContent)), 1000));
  await sleep(300);
  await henry.shot('br-solo-waiting.png');
}

if (part === 'phones-race') {
  const phones = await party(...ALL.slice(0, many));
  await Promise.all(phones.map(peek));
  // Like in a house with walls: every message is on its way for a while.
  await Promise.all(phones.map((page) => page.evaluate((ms) => {
    const { send } = RTCDataChannel.prototype;
    RTCDataChannel.prototype.send = function late(data) { setTimeout(() => { if (this.readyState === 'open') send.call(this, data); }, ms); };
  }, WAY_MS)));
  for (const [seat, page] of phones.entries()) await hold(page, ...(seat % 2 ? [664, 390] : [390, 664]), seat < 2 ? 2 : 1);
  if (many > 3) await blind(phones.slice(2));
  const tidy = await Promise.all(phones.map((page) => page.createCDPSession()));
  await open(phones, 'blackrun');
  await sleep(600);
  await phones[1].shot(`br-solo-${many}-gate.png`);
  const apart = [];
  for (let run = 0; run < RUNS; run++) {
    const riding = rideOn(phones, (now) => now.phase === 'home' && now.run === run, 60);
    await comes((now) => now.phase === 'run' && now.run === run && now.ran > 4, 20_000);
    for (let i = 0; i < 12; i++) {
      const [ours, theirs] = await Promise.all([shownOn(phones[0]), shownOn(phones[1])]);
      const late = theirs.ran - ours.ran;
      apart.push(Math.abs(theirs.sleds[1].s - ours.sleds[1].s - late * ours.sleds[1].v));
    }
    await phones[0].shot(`br-solo-${many}-${run}-host.png`);
    await phones[1].shot(`br-solo-${many}-${run}-guest.png`);
    await inClub(({ club }, from) => { club.game.state.sleds.forEach((sled) => { sled.s = Math.max(sled.s, sled.s + from); }); }, LENGTH - 120);
    await comes((now) => now.sleds.some((sled) => sled.time !== null), 30_000);
    await sleep(1200);
    await phones[run % 2].shot(`br-solo-${many}-${run}-finish.png`);
    const { points } = await riding;
    check(`run ${run + 1}: the points add up`, points.reduce((sum, one) => sum + one) === (run + 1) * (many * (many + 1)) / 2, points.join());
    await sleep(1800);
    await phones[1].shot(`br-solo-${many}-${run}-home.png`);
    check('and every phone shows them', await until(async () => (await Promise.all(phones.map((page) => page.$$eval('.br-points', (all) => all.map((one) => one.textContent).join())))).every((shown) => shown === points.join()), 2500));
    // So many pages in one browser come close to what the guard allows.
    await Promise.all(tidy.map((one) => one.send('HeapProfiler.collectGarbage')));
    if (run + 1 < RUNS) await comes((now) => now.run === run + 1, HOME_S * 1000 + 3000);
  }
  apart.sort((a, b) => a - b);
  check('a guest sees its sled where it is', apart[Math.floor(apart.length * 0.9)] < 1, `half within ${apart[Math.floor(apart.length / 2)].toFixed(2)}, the most ${apart.at(-1).toFixed(2)} units`);
  await comes(({ over }) => over, 12_000);
  await sleep(900);
  await phones[1].shot(`br-solo-${many}-lineup.png`);
  await Promise.all(phones.map((page) => page.waitForSelector('.ending .standings', { timeout: 8000 })));
  await sleep(500);
  const { points } = await race();
  const best = points.toSorted((a, b) => b - a).join();
  check('the end has everybody with their points', (await Promise.all(phones.map((page) => page.$$eval('.standing b', (all) => all.map((one) => one.textContent).join())))).every((shown) => shown === best), best);
  check('nobody is told of a TV', !(await words(phones)).includes('TV'));
  for (const [i, page] of phones.slice(0, 2).entries()) {
    const { boxes, ...screen } = await held(page, '.ending .me', '.ending h1', '.ending p', '.ending-sheet', '.ending .chip', '.ending .chip.quiet');
    check('and it all fits', boxes.every((box) => isIn(box, screen)));
    await page.shot(`br-solo-${many}-end-${i}.png`);
  }
}

if (part === 'phones-speed') {
  const phones = await party(...ALL.slice(0, many));
  for (const page of phones.slice(2)) await hold(page, 390, 664, 1);
  await blind(phones.slice(2));
  await open(phones, 'blackrun');
  await phaseIs('run');
  const glimpse = await inClub(({ club }) => JSON.stringify(club.game.glimpse()).length);
  check('a glimpse is small', glimpse < 1300, `${glimpse} characters`);
  for (const [seat, dense] of [[1, 2], [1, 3], [0, 2], [0, 3]]) {
    const page = phones[seat];
    await hold(page, 664, 390, dense);
    await page.emulateCPUThrottling(4);
    await sleep(500);
    const { times, busy, pixels } = await page.evaluate(() => new Promise((resolve) => {
      const pictures = [];
      const work = [];
      let last = performance.now();
      const end = last + 4000;
      requestAnimationFrame(function count(now) {
        pictures.push(now - last);
        last = now;
        const channel = new MessageChannel();
        channel.port1.onmessage = () => work.push(performance.now() - now);
        channel.port2.postMessage(0);
        if (now < end) requestAnimationFrame(count);
        else { const { width, height } = document.querySelector('.br-hill'); resolve({ times: pictures.slice(1), busy: work, pixels: width * height }); }
      });
    }));
    await page.emulateCPUThrottling(1);
    const share = (all, k) => all.toSorted((a, b) => a - b)[Math.floor((all.length - 1) * k)];
    const rate = 1000 * times.length / times.reduce((sum, one) => sum + one);
    check(`${seat ? 'a guest' : 'the host'} with a phone four times slower, ${dense} pixels to a point`, rate > 50, `${rate.toFixed(0)} a second, 95 of 100 within ${share(times, 0.95).toFixed(0)} ms, ${share(busy, 0.5).toFixed(1)} ms of work each and at most ${share(busy, 0.98).toFixed(1)} in 98 of 100, ${(pixels / 1e6).toFixed(2)} million pixels`);
  }
}
await done();
