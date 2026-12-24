import { tiltFor } from '../../docs/games/seesaw/physics.js';
import { check, sleep, start, until } from './kit.mjs';

const { tv, inClub, pair, open, done } = await start();
const phones = await pair();
const [LEFT, RIGHT] = [0, 1];

const saved = () => inClub(({ club }) => club.game.save());
const state = () => inClub(({ club }) => club.game.publicState());
const text = (page, what) => page.$eval(what, (n) => n.textContent).catch(() => '');
const count = (page, what) => page.$$eval(what, (all) => all.length);
const disabled = (page, what) => page.$eval(what, (n) => n.disabled);
const phaseIs = (phase, ms = 9000) => until(async () => (await state()).phase === phase, ms);
const everyoneBack = () => until(() => inClub(({ club }) => club.players.every((p) => p.online)), 15_000);
const card = (id) => `.ss-card[data-id="${id}"]`;
const side = (s) => `.ss-side:nth-child(${s + 1})`;
const reload = async (page) => {
  await page.reload();
  await page.waitForSelector('.game-seesaw', { timeout: 15_000 });
};
async function shots(name) {
  await tv.shot(`seesaw-${name}-tv.png`);
  await phones[0].shot(`seesaw-${name}-seat0.png`);
  await phones[1].shot(`seesaw-${name}-seat1.png`);
}

const signed = (s, kg) => (s === RIGHT ? kg : -kg);
const total = ({ sides }) => sides.flatMap((things, s) => things.map((t) => signed(s, t.kg))).reduce((a, b) => a + b, 0);
const options = (game, lean = total(game)) => game.hands[game.turn]
  .flatMap((t) => [LEFT, RIGHT].map((s) => ({ id: t.id, name: t.name, side: s, lean: lean + signed(s, t.kg) })))
  .sort((a, b) => Math.abs(a.lean) - Math.abs(b.lean));
const isSafe = (game, move) => Math.abs(move.lean) <= game.limit * (1 + 1e-9);
const safest = (game) => options(game)[0];
const worst = (game, s) => options(game).filter((move) => move.side === s && !isSafe(game, move)).at(-1);

// The way a person does it: tap a card, look, and tap left or right.
async function put(move) {
  const page = phones[(await saved()).turn];
  await until(async () => (await text(page, '.ss-say')) === 'Your move', 10_000);
  await page.tap(card(move.id));
  await page.waitForSelector(`${side(move.side)}:not(:disabled)`, { timeout: 5000 });
  await page.tap(side(move.side));
  if (!await until(async () => (await state()).phase === 'fall')) throw new Error(`${move.name} never reached the TV`);
}
async function putSafely(move) {
  await put(move);
  if (!await phaseIs('move')) throw new Error(`${move.name} was meant to be safe`);
}
async function crash(s) {
  const move = worst(await saved(), s);
  await put(move);
  return move;
}
async function next(page) {
  await page.waitForSelector('.ss-next', { timeout: 9000 });
  await page.tap('.ss-next');
  if (!await phaseIs('move')) throw new Error('the next round never started');
}

// Puts everything on without a crash, knowing all the weights.
function wayToDraw(game) {
  const search = (hands, turn, lean) => {
    if (!hands[turn].length) return [];
    for (const move of options({ hands, turn }, lean)) {
      if (!isSafe(game, move)) return null;
      const rest = search(hands.map((hand) => hand.filter((t) => t.id !== move.id)), 1 - turn, move.lean);
      if (rest) return [move, ...rest];
    }
    return null;
  };
  return search(game.hands, game.turn, 0);
}

// Each part starts from the menu and stands alone, so they can run side by side: node test/e2e/seesaw.mjs match
const PARTS = { match, reloads, draw, sizes };
for (const name of process.argv[2] ? [process.argv[2]] : Object.keys(PARTS)) {
  await inClub(({ club }) => { club.home(); });
  await phones[0].waitForSelector('.cards');
  await PARTS[name]();
}
await done();

// Safe moves, a crash on each side, and a match that is won 3 to 1.
async function match() {
  await inClub(({ club }) => { club.keepsakes.seesaw = null; club.rounds.seesaw = 0; });
  await open(phones, 'seesaw');
  await sleep(700);
  await tv.shot('seesaw-0-announced-tv.png');
  await sleep(1500);
  let game = await saved();
  const [henry, peter] = phones;
  check('both players hold five cards', await count(henry, '.ss-card') === 5 && await count(peter, '.ss-card') === 5);
  check('the TV shows them face down', await count(tv, '.ss-back') === 10);
  const everything = await tv.evaluate(() => document.querySelector('.game-seesaw').outerHTML);
  check('and never by name', game.hands.flat().every((t) => !everything.includes(`>${t.name}<`) && !everything.includes(`${t.picture}.svg`)));
  const theirs = await henry.evaluate(() => document.querySelector('.game-seesaw').outerHTML);
  check('nor are they on the other phone', game.hands[1].every((t) => !theirs.includes(`data-id="${t.id}"`)));
  check('everyone sees whose turn it is', await text(henry, '.ss-say') === 'Your move' && await text(peter, '.ss-say') === 'Mr. Henry is thinking' && await text(tv, '.ss-cue') === 'Mr. Henry to move');
  const bubble = (seat) => tv.$eval(`.cast.seat${seat} .cast-bubble`, (n) => (n.hidden ? '' : n.textContent));
  check('whoever starts says what it is about', await bubble(0) === 'Don’t tip it.' && await bubble(1) === '');
  await shots('1-start');

  await peter.tap('.ss-card');
  check('while waiting a card can be picked, but not put down', await count(peter, '.ss-card.picked') === 1 && await disabled(peter, side(LEFT)));
  await peter.tap('.ss-card.picked');
  const first = safest(game);
  check('left and right sleep until a card is picked', await disabled(henry, side(LEFT)) && await disabled(henry, side(RIGHT)));
  await henry.tap(card(first.id));
  check('a tap picks a card at once', await count(henry, `${card(first.id)}.picked`) === 1 && !await disabled(henry, side(LEFT)));
  check('and nothing else happens yet', (await state()).phase === 'move');
  await sleep(250);
  await shots('2-picked');
  await henry.tap(side(first.side));
  check('the card leaves the hand at once', await count(henry, '.ss-card') === 4);
  await until(async () => (await state()).phase === 'fall');
  await sleep(500);
  check('nobody is told the weight while it falls', (await text(tv, '.ss-tag')) === '' && await text(henry, '.ss-entry.last b') === '?' && await text(peter, '.ss-entry.last b') === '?');
  await shots('3-falling');
  check('it lands safely, and it is the other one’s turn', await phaseIs('move') && await until(async () => await text(peter, '.ss-say') === 'Your move'));
  const weight = (await state()).sides[first.side][0].weight.replace(' ', '');
  check('then all three screens show its weight', await until(async () => await text(tv, '.ss-tag') === weight && await text(henry, '.ss-entry') === weight && await text(peter, '.ss-entry') === weight), weight);

  check('and so does the other one', await until(async () => await bubble(1) === 'Don’t tip it.') && await bubble(0) === '');

  for (let i = 0; i < 3; i++) await putSafely(safest(await saved()));
  await sleep(600);
  check('after that they keep quiet', await bubble(0) === '' && await bubble(1) === '');
  await shots('4-later');
  check('four cards are gone', await count(tv, '.ss-back:not(.ss-played)') === 6 && await count(tv, '.ss-load') === 4);

  const lost = await crash(LEFT);
  for (const ms of [1300, 500, 300, 500]) {
    await sleep(ms);
    await tv.shot(`seesaw-5-crashing-${ms}-tv.png`);
  }
  check('too much on the left loses the round', await phaseIs('crash') && JSON.stringify((await state()).wins) === '[0,1]', lost.name);
  game = await state();
  const told = `${game.crash.name}${game.crash.weight.replace(' ', '')}${game.crash.over} over`;
  check('all screens tell what it weighed, and by how much it was over', await until(async () => (await Promise.all([text(tv, '.ss-verdict'), text(henry, '.ss-told'), text(peter, '.ss-told')])).every((t) => t === told)), told);
  check('and who won', await text(tv, '.ss-cue') === 'Peter takes the round' && await text(peter, '.ss-say') === 'You take the round');
  check('a chip is added', await count(tv, '.ss-seat1 .ss-won.in') === 1 && await count(henry, '.ss-chips.seat1 .in') === 1);
  await sleep(700);
  await shots('5-crashed');

  await next(henry);
  await sleep(2300);
  game = await saved();
  check('the next round is on another scale, and the other one starts', game.turn === 1 && await text(tv, '.ss-cue') === 'Peter to move' && await count(tv, '.ss-load:not(.ss-away)') === 0);
  await shots('6-second-round');
  await putSafely(safest(await saved()));
  await crash(RIGHT);
  check('too much on the right loses as well', await phaseIs('crash') && JSON.stringify((await state()).wins) === '[0,2]');
  await sleep(700);
  await shots('7-crashed-right');
  await next(peter);

  await putSafely(safest(await saved()));
  await crash(LEFT);
  check('it can still be turned around', await phaseIs('crash') && JSON.stringify((await state()).wins) === '[1,2]');
  await next(henry);
  await putSafely(safest(await saved()));
  await crash(RIGHT);
  check('the third round won ends the match', await phaseIs('crash') && JSON.stringify((await state()).wins) === '[1,3]');
  await until(async () => await text(henry, '.ss-told') !== '');
  check('and nobody has to go on', await count(henry, '.ss-next') === 0 && await count(peter, '.ss-next') === 0);
  check('the TV says who won', await until(async () => (await text(tv, '.ending')).includes('Peter wins'), 12_000) && (await text(tv, '.ending')).includes('3–1'));
  check('and so do the phones', await until(async () => (await text(henry, '.ending')).includes('Peter wins') && (await text(peter, '.ending')).includes('Peter wins'), 8000));
  await sleep(900);
  await shots('8-won');
  await peter.tap('.ending-buttons .chip.quiet');
  await tv.waitForSelector('.game-card', { timeout: 8000 });
  check('the club’s book keeps the score', (await tv.$$eval('.game-card small', (all) => all.map((n) => n.textContent)))[2] === 'Peter 1–0');
}

// Any screen can be reloaded at any moment.
async function reloads() {
  await open(phones, 'seesaw');
  await sleep(500);
  for (let i = 0; i < 3; i++) await putSafely(safest(await saved()));
  const before = JSON.stringify(await saved());
  await reload(tv);
  await everyoneBack();
  check('the TV reloads in the middle of a round', await until(async () => await count(tv, '.ss-load') === 3 && await count(tv, '.ss-tag:not(:empty)') === 3, 12_000));
  check('and nothing has changed', JSON.stringify(await saved()) === before && await count(tv, '.ss-back') === 7);
  await sleep(500);
  await tv.shot('seesaw-9-reloaded-tv.png');
  await reload(phones[1]);
  check('a phone does too', await until(async () => await text(phones[1], '.ss-say') === 'Your move' && await count(phones[1], '.ss-card') === 4 && await count(phones[1], '.ss-entry') === 3, 12_000));

  await put(safest(await saved()));
  await sleep(900);
  await reload(tv);
  check('the TV reloads while a thing is falling', await phaseIs('move', 15_000) && await until(async () => await count(tv, '.ss-load') === 4 && await count(tv, '.ss-tag:not(:empty)') === 4, 12_000));
  await everyoneBack();

  await crash(RIGHT);
  await sleep(1700);
  await reload(tv);
  check('and while everything is coming down', await phaseIs('crash', 15_000) && await until(async () => (await text(tv, '.ss-verdict')).endsWith('over'), 12_000));
  await everyoneBack();
  const wins = JSON.stringify((await state()).wins);
  check('the round is only counted once', wins === '[0,1]', wins);
  await sleep(1500);
  const wreck = () => tv.$$eval('.ss-load', (all) => all.map((n) => (n.style.transform.match(/-?[\d.]+(?=rem)/g) ?? [NaN, NaN]).map(Number)));
  const isLike = (a, b) => a.length === b.length && a.every((spot, i) => Math.hypot(spot[0] - b[i][0], spot[1] - b[i][1]) < 1.5);
  const lying = await wreck();
  await tv.shot('seesaw-10-wreck-a-tv.png');
  await reload(tv);
  check('after a crash the same wreck is there again', await until(async () => isLike(await wreck(), lying), 12_000));
  await sleep(500);
  await tv.shot('seesaw-10-wreck-b-tv.png');
  await everyoneBack();
  await reload(phones[0]);
  check('and a phone that reloads can go on', await until(async () => Boolean(await phones[0].$('.ss-next')), 12_000));
  await next(phones[0]);

  await inClub(async ({ club }) => {
    const { Game } = await import(new URL('games/seesaw/logic.js', document.baseURI));
    club.game = Game.load({ ...club.game.save(), wins: [0, 2] }, { rng: Math.random });
  });
  await putSafely(safest(await saved()));
  await crash(LEFT);
  await until(async () => (await text(tv, '.ending')).includes('Peter wins'), 15_000);
  await reload(tv);
  check('a TV that reloads after the match still shows how it ended', await until(async () => (await text(tv, '.ending')).includes('Peter wins') && (await text(tv, '.ss-verdict')).endsWith('over'), 15_000));
  await everyoneBack();
  await phones[0].waitForSelector('.ending-buttons', { timeout: 8000 });
  await phones[0].tap('.ending-buttons .chip');
  check('and another match starts with the other player', await phaseIs('move') && (await state()).turn === 1 && JSON.stringify((await state()).wins) === '[0,0]');
}

// All ten things end up on the beam.
async function draw() {
  let plan = null;
  while (!plan) {
    await inClub(({ club }) => { club.home(); });
    await phones[0].waitForSelector('.cards');
    await open(phones, 'seesaw');
    plan = wayToDraw(await saved());
  }
  // The second picture takes longer to arrive than the thing takes to land.
  const { picture } = (await saved()).hands.flat().find((t) => t.id === plan[1].id);
  await putSafely(plan[0]);
  await tv.setRequestInterception(true);
  tv.on('request', (r) => setTimeout(() => r.continue(), r.url().endsWith(`/${picture}.svg`) ? 4500 : 0));
  await putSafely(plan[1]);
  const angle = () => tv.$eval('.ss-plank', (n) => Number(n.style.transform.match(/-?[\d.]+(?:e-\d+)?(?=rad)/)[0]));
  const { lean } = await state();
  check('a slow picture still ends up on a beam that leans as it should', await until(async () => await count(tv, '.ss-load') === 2, 9000) && await until(async () => Math.abs(await angle() - tiltFor(lean)) < 0.005, 3000), `${await angle()} for ${tiltFor(lean)}`);
  for (const move of plan.slice(2, -1)) await putSafely(move);
  await sleep(500);
  await shots('11-nearly-a-draw');
  await put(plan.at(-1));
  check('with everything on and nothing on the ground it is a draw', await phaseIs('draw') && JSON.stringify((await state()).wins) === '[0,0]');
  check('and all screens say so', await until(async () => (await text(tv, '.ss-cue')).includes('Nobody scores') && (await text(phones[0], '.ss-told')) === 'A draw' && (await text(phones[1], '.ss-told')) === 'A draw'));
  await sleep(700);
  await shots('12-draw');
  await next(phones[1]);
  check('the next round starts with the other player', (await state()).turn === 1 && (await state()).round === 1);
}

// The fullest beams there can be, on every size of screen.
async function sizes() {
  await open(phones, 'seesaw');
  // Lays a table in the middle of a round, with so many things on the left and on the right.
  const lay = (table, left, right, seed) => inClub(async ({ club }, id, l, r, dice) => {
    const load = (path) => import(new URL(path, document.baseURI));
    const [{ Game }, { TABLES, deal }, { mulberry32, shuffle }] = await Promise.all(['games/seesaw/logic.js', 'games/seesaw/deal.js', 'shared/rng.js'].map(load));
    const rng = mulberry32(dice);
    for (;;) {
      const { limit, hands } = deal(TABLES.find((t) => t.id === id), { rng });
      for (let tries = 0; tries < 200; tries++) {
        const things = shuffle(hands.flat(), rng);
        const sides = [things.slice(0, l), things.slice(l, l + r)];
        const [a, b] = sides.map((side) => side.reduce((sum, t) => sum + t.kg, 0));
        if (Math.abs(a - b) > limit) continue;
        const rest = things.slice(l + r);
        const old = club.game.save();
        club.game = Game.load({ ...old, limit, sides, round: old.round + 1, at: old.at + 1, turn: 0, placed: 0, wins: [2, 1], phase: rest.length ? 'move' : 'draw', hands: [rest.filter((_, i) => i % 2 === 0), rest.filter((_, i) => i % 2)] }, { rng: Math.random });
        return;
      }
    }
  }, table, left, right, seed);
  const boxes = (page, what) => page.evaluate((names) => names.flatMap((name) => [...document.querySelectorAll(name)].map((n) => {
    const { left, right, top, bottom } = n.getBoundingClientRect();
    return { name: `${name} ${n.textContent.slice(0, 14)}`, left, right, top, bottom };
  })).filter((r) => r.right > r.left), what);
  const outside = (list, width, height) => list.filter((r) => r.left < 0 || r.right > width || r.top < 0 || r.bottom > height + 1).map((r) => r.name);
  const apart = (a, b) => a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
  const clashes = (list) => list.flatMap((a, i) => list.slice(i + 1).filter((b) => !apart(a, b)).map((b) => `${a.name} on ${b.name}`));
  const spills = (page, what) => page.$$eval(what, (all) => all.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent));

  const FULL = [['road', 6, 3], ['basket', 3, 6], ['anatomy', 5, 5], ['zoo', 1, 2]];
  for (const [width, height] of [[1920, 1080], [1024, 768], [1280, 720]]) {
    await tv.setViewport({ width, height });
    for (const [i, [table, left, right]] of FULL.entries()) {
      await lay(table, left, right, 10 + i);
      await sleep(2300);
      const tags = await boxes(tv, ['.ss-tag']);
      const still = await boxes(tv, ['.ss-seat', '.ss-plate', '.ss-cue', '.cast']);
      const things = await tv.$$eval('.ss-load', (all) => all.map((n) => ({ x: new DOMMatrix(getComputedStyle(n).transform).e, wide: n.offsetWidth, y: new DOMMatrix(getComputedStyle(n).transform).f, tall: n.offsetHeight })));
      const wrong = [...outside([...tags, ...still, ...await boxes(tv, ['.ss-load'])], width, height), ...clashes(still), ...await spills(tv, '.ss-tag'), ...tags.flatMap((tag) => still.filter((s) => !apart(tag, s)).map((s) => `${tag.name} on ${s.name}`))];
      check(`${left} and ${right} things fit a ${width}x${height} TV`, tags.length === left + right && things.length === left + right && !wrong.length, wrong.join(', '));
      await tv.shot(`seesaw-13-${width}-${table}-tv.png`);
    }
  }
  for (const [width, height] of [[390, 664], [360, 560], [430, 800]]) {
    for (const page of phones) await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    for (const [i, [table, left, right]] of [['road', 0, 0], ['basket', 6, 2], ['zoo', 4, 4], ['pocket', 5, 5]].entries()) {
      await lay(table, left, right, 20 + i);
      await sleep(500);
      for (const [seat, page] of phones.entries()) {
        const list = await boxes(page, ['.ss-say', '.ss-chips', '.ss-limit', '.ss-mini', '.ss-entry', '.ss-side', '.ss-card', '.ss-told', '.ss-next']);
        const wrong = [...outside(list, width, height), ...clashes(list), ...await spills(page, '.ss-say, .ss-entry, .ss-card, .ss-side')];
        check(`${left} and ${right} things fit a ${width}x${height} phone`, !wrong.length, wrong.join(', '));
        await page.shot(`seesaw-14-${width}-${table}-seat${seat}.png`);
      }
    }
  }
}
