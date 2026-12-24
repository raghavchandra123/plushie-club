import { GAP, placeOf } from '../../docs/games/seesaw/tape.js';
import { check, sleep, start, until } from './kit.mjs';

const { tv, inClub, phone, open, done } = await start();
const phones = [await phone('dino'), await phone('jeffrey', { width: 360, height: 560 })];
const [left, right] = phones;
for (const page of phones) await page.waitForSelector('.cards');

const secret = () => inClub(({ club }) => ({ at: club.game.at, phase: club.game.phase, points: club.game.points, answers: club.game.answers, over: club.game.over, stars: club.game.stars, ...club.game.question }));
const shared = () => inClub(({ club }) => JSON.stringify(club.game.publicState()));
const phaseIs = (phase, ms = 15_000) => until(async () => (await secret()).phase === phase, ms);
const count = (page, what) => page.$$eval(what, (all) => all.length);
const has = (page, what, ms) => until(async () => Boolean(await page.$(what).catch(() => null)), ms);
const settled = () => until(() => inClub(({ club }) => club.players.every((p) => p.online)), 15_000);
async function shots(name) {
  await tv.shot(`seesaw-${name}-tv.png`);
  await left.shot(`seesaw-${name}-seat0.png`);
  await right.shot(`seesaw-${name}-seat1.png`);
}
async function film(name, times) {
  const began = Date.now();
  for (const [i, ms] of times.entries()) {
    await sleep(Math.max(0, ms - (Date.now() - began)));
    await tv.shot(`seesaw-${name}-${i}.png`);
  }
}

const pick = (page, side) => page.tap(`.ss-card:nth-child(${side + 1})`);
const shownOn = (page) => page.$eval('.ss-number', (n) => Number(n.textContent));
const nudge = (page, by) => page.tap(`.ss-step:nth-child(${by < 0 ? 1 : 3})`);

async function drag(page, marks) {
  const { x, y, rem } = await page.$eval('.ss-tape', (tape) => {
    const box = tape.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height * 0.6, rem: parseFloat(getComputedStyle(document.documentElement).fontSize) };
  });
  const pull = Math.max(-280, Math.min(280, marks * GAP * rem));
  await page.touchscreen.touchStart(x + pull / 2, y);
  for (let i = 1; i <= 10; i++) {
    await page.touchscreen.touchMove(x + pull / 2 - (pull * i) / 10, y);
    await sleep(16);
  }
  await sleep(120);
  await page.touchscreen.touchEnd();
  await sleep(200);
}

// The way a person would: pull the tape until it is close, then tap plus or minus.
async function dial(page, number) {
  let pulls = 0;
  for (; Math.abs(placeOf(number) - placeOf(await shownOn(page))) >= 1; pulls++) await drag(page, placeOf(number) - placeOf(await shownOn(page)));
  let taps = 0;
  for (; await shownOn(page) !== number; taps++) await nudge(page, number - await shownOn(page));
  return `${pulls} pulls, ${taps} taps`;
}
const lock = (page) => page.tap('.ss-lock');
async function next(page, at) {
  await page.waitForSelector('.ss-next', { timeout: 15_000 });
  await page.tap('.ss-next');
  return until(async () => (await secret()).at === at || (await secret()).over);
}
const ready = async () => {
  for (const page of phones) await page.waitForSelector('.ss-which, .ss-many', { timeout: 8000 });
  await sleep(1900);
};

// ---- the first game ----

await open(phones, 'seesaw');
await ready();
let q = await secret();
check('it starts with a gimme', q.ask === 'which' && q.things[q.big].kg / q.things[1 - q.big].kg > 1000, q.things.map((t) => t.name).join(', '));
await shots('01-which');

const before = await shared();
await pick(left, 1 - q.big);
await has(left, '.ss-card.down');
check('a pick shows on the phone that made it', await left.$eval(`.ss-card:nth-child(${2 - q.big})`, (c) => c.classList.contains('up')));
await sleep(3000);
const waiting = await shared();
check('all that anyone else can tell is that one person is in', waiting === before.replace('"locked":[false,false]', '"locked":[true,false]'));
check('the TV ticks one plushie and waits for the other', await count(tv, '.ss-tick') === 1);
check('and nothing is given away on the other phone', await count(right, '.ss-card.up, .ss-card.down') === 0);
await shots('02-one-waits');
await pick(left, q.big);
await until(async () => (await secret()).answers[0] === q.big);
check('a pick can be changed while the other one thinks', (await secret()).answers[0] === q.big && await shared() === waiting);
await pick(right, 1 - q.big);
await film('03-tip', [350, 1100, 1700, 1850, 2000, 2150, 2400, 2900, 3700]);
check('the answer comes out', await phaseIs('told'));
await has(right, '.ss-next');
await sleep(500);
check('one was right and one was not', await count(tv, '.ss-right') === 1 && await count(tv, '.ss-wrong') === 1);
check('and that is one button in the jar', await count(tv, '.ss-jar .ss-drop') === 1);
await shots('04-told');
await sleep(2500);
check('nothing moves on by itself', (await secret()).at === 0);
check('either person can move on', await next(right, 1));

await ready();
q = await secret();
await pick(right, q.big);
await pick(left, q.big);
await phaseIs('told');
check('both right is two more', await until(async () => await count(tv, '.ss-jar .ss-drop') === 3));
await next(left, 2);

await ready();
q = await secret();
check('the third question asks how many', q.ask === 'many' && q.count <= 20, `${q.things.map((t) => t.name).join(', ')}, ${q.count}`);
check('both start from the same number', await shownOn(left) === 10 && await shownOn(right) === 10);
await shots('05-many');
check('the tape and buttons land on exactly 48', await dial(left, 48).then(async (how) => { console.log(`     ${how}`); return await shownOn(left) === 48; }));
await sleep(300);
await left.shot('seesaw-06-forty-eight.png');
const plus = await left.$eval('.ss-step:nth-child(3)', (b) => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await left.touchscreen.touchStart(...plus);
await sleep(1500);
await left.touchscreen.touchEnd();
const held = await shownOn(left);
await sleep(400);
check('holding the plus keeps counting, and stops when let go', held > 54 && await shownOn(left) === held, held);
await dial(left, q.count);
await lock(left);
await until(async () => (await secret()).answers[0] === q.count);
check('a number stays secret too', !(await shared()).includes('"truth":{') && (await shared()).includes('"locked":[true,false]'));
await sleep(500);
await shots('07-one-locked');
await left.reload();
check('a phone that reloads still shows its number, locked', await has(left, '.ss-many.locked', 15_000) && await shownOn(left) === q.count);
await settled();
await sleep(500);
await left.shot('seesaw-08-phone-reloaded.png');
await nudge(left, 1);
check('touching the buttons takes the answer back', await until(async () => (await secret()).answers[0] === null));
await nudge(left, -1);
await lock(left);
await until(async () => (await secret()).answers[0] === q.count);
await dial(right, q.count);
await lock(right);
await film('09-perfect', [500, 1500, 1800, 2300, 3100, 3700, 4500, 5500, 6500, 7500, 8500]);
await phaseIs('told');
await has(left, '.ss-next');
await sleep(600);
check('a perfect answer fills three buttons', await until(async () => await count(tv, '.ss-jar .ss-drop') === 6));
await shots('10-perfect-told');

const angle = () => tv.$eval('.ss-plank', (p) => p.style.transform);
const pile = await count(tv, '.ss-load');
const balance = await angle();
await tv.reload();
check('a TV that reloads after the answer shows the same thing', await has(tv, '.ss-sum', 15_000) && await until(async () => await count(tv, '.ss-load') === pile));
await settled();
await sleep(800);
const tilt = (transform) => Number(transform.match(/rotate\((.*)rad/)[1]);
check('at the same tilt, with the same jar', Math.abs(tilt(await angle()) - tilt(balance)) < 0.01 && await count(tv, '.ss-jar .ss-drop') === 6);
await shots('11-tv-reloaded');
await next(left, 3);

await ready();
q = await secret();
await pick(left, q.big);
await until(async () => (await secret()).answers[0] === q.big);
await tv.reload();
check('a TV that reloads while one waits still knows who is in', await has(tv, '.ss-tick', 15_000) && (await secret()).answers[0] === q.big);
await settled();
await pick(right, q.big);
await phaseIs('told');
await next(right, 4);

await ready();
q = await secret();
await dial(left, 1000);
await dial(right, 1000);
await sleep(300);
await left.shot('seesaw-12-thousand.png');
await right.shot('seesaw-12-thousand-360.png');
await lock(left);
await lock(right);
await film('13-wild', [1500, 2300, 3700, 4700, 5700, 6700, 7700]);
await phaseIs('told');
await has(left, '.ss-next');
await sleep(600);
check('a wildly wrong answer is worth nothing', (await secret()).points === 8 && await count(tv, '.ss-jar .ss-drop') === 8);
await shots('14-wild-told');
await next(right, 5);

await ready();
q = await secret();
await pick(left, 1 - q.big);
await pick(right, 1 - q.big);
await phaseIs('told');
await sleep(700);
await shots('15-both-wrong');
await next(left, 6);

await ready();
q = await secret();
await dial(left, 1);
await dial(right, 2);
await lock(left);
await lock(right);
await phaseIs('told');
await has(left, '.ss-next');
await sleep(600);
await shots('16-too-few');
await next(left, 7);
await film('17-finale', [600, 1000, 1500, 2200, 3200, 4500]);
q = await secret();
check('the first game ends', q.over && q.points >= 8, `${q.points} points, ${q.stars} stars`);
check('with stars', await until(async () => Boolean(await tv.$('.ending .stars')), 8000));
await left.waitForSelector('.ending-buttons', { timeout: 8000 });
await sleep(1200);
await shots('18-end');
await tv.reload();
check('a TV that reloads after the end shows both plushies on the seesaw', await until(async () => await count(tv, '.ss-rider').catch(() => 0) === 2, 15_000));
await settled();
await sleep(3500);
await tv.shot('seesaw-19-end-reloaded.png');

// ---- a later game, all right, on other sizes of screen ----

await inClub(({ club }) => { club.rounds.seesaw = 2; });
await tv.setViewport({ width: 1920, height: 1080 });
await left.setViewport({ width: 430, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await left.tap('.ending-buttons .sew-button');
await until(async () => !(await secret()).over, 8000);
for (let at = 0; at < 7; at++) {
  await ready();
  q = await secret();
  if (at === 4) await tv.setViewport({ width: 1024, height: 768 });
  if (at > 3) await left.setViewport({ width: 390, height: 664, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await sleep(400);
  await shots(`2${at}-ask`);
  for (const page of phones) {
    if (q.ask === 'which') await pick(page, q.big);
    else {
      await dial(page, q.count);
      await lock(page);
    }
  }
  if (q.ask === 'many') await film(`2${at}-rain`, [2000, 5200, 6800]);
  await phaseIs('told');
  await has(left, '.ss-next');
  await has(right, '.ss-next');
  await sleep(900);
  await shots(`2${at}-told`);
  console.log(`     ${q.things.map((t) => `${t.name} ${t.kg} kg`).join(', ')}${q.count ? `, ${q.count}` : ''}`);
  await next(phones[at % 2], at + 1);
}
q = await secret();
check('everything right fills the jar', q.points === 17 && q.stars === 3, `${q.points} points, ${q.stars} stars`);
await sleep(2400);
await tv.shot('seesaw-28-full-jar-1024.png');
await tv.setViewport({ width: 1280, height: 720 });
await sleep(2500);
await tv.shot('seesaw-28-full-jar-1280.png');
await done();
