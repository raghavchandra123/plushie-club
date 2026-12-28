// Six Figures by touch. The part called phones does without the TV.
// Usage: node tools/guard.mjs node test/e2e/figures.mjs <match|clock|reloads|sizes|phones> [how many]
import { DEAL_MS } from '../../docs/games/figures/logic.js';
import { HIGHEST, TILES, combine, follow } from '../../docs/games/figures/sums.js';
import { check, sleep, start, until } from './kit.mjs';

const part = process.argv[2] ?? 'match';
const count = Number(process.argv[3] ?? 2);
const ALL = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];
const { tv, party, open, inClub, done } = await start({ onPhones: part === 'phones' ? ALL[0] : null });
const phones = await party(...ALL.slice(0, count));

const save = () => inClub(({ club }) => club.game.save());
const see = () => inClub(({ club }) => club.game.publicState());
const isOver = () => inClub(({ club }) => Boolean(club.game?.over));
const text = (page, what) => page.$eval(what, (n) => n.textContent).catch(() => '');
const phaseIs = async (phase, ms = 12_000) => { if (!await until(async () => (await see()).phase === phase, ms)) throw new Error(`it never got to ${phase}, but is at ${(await see()).phase}`); };
const shots = async (name, some = phones.slice(0, 3)) => {
  await tv.shot(`figures-${name}-tv.png`);
  await Promise.all(some.map((page, i) => page.shot(`figures-${name}-seat${i}.png`)));
};

async function choose(large) {
  const { chooser } = await see();
  await phones[chooser].waitForSelector('.fg-choice', { timeout: 8000 });
  await phones[chooser].tap(`.fg-choice[data-large="${large}"]`);
  await phaseIs('deal');
}

// Taps a way the way a person does: one tile, a sign, the other tile. What was made last stays held.
async function tapWay(page, way, from = 0) {
  const { tiles } = await save();
  const places = Array.from({ length: TILES }, (_, i) => i);
  let held = null;
  for (const [step, [one, two, sign]] of way.entries()) {
    const [first, second] = held === two ? [two, one] : [one, two];
    const slotOf = (place) => `.fg-tile:nth-child(${places.indexOf(place) + 1})`;
    if (step >= from) {
      if (held !== first) await page.tap(slotOf(first));
      await page.tap(`.fg-sign[data-sign="${sign}"]`);
      await page.tap(slotOf(second));
    }
    places[places.indexOf(first)] = null;
    places[places.indexOf(second)] = TILES + step;
    held = TILES + step;
  }
  return follow(tiles, way).values;
}
const reached = (seat, value) => until(() => inClub(({ club }, who, what) => club.game.state.seats[who].best?.value === what, seat, value));
const giveUp = async (seats) => { for (const seat of seats) await phones[seat].tap('.fg-done'); };
// Any one sum that is allowed.
const someSum = ([a, b]) => [[0, 1, combine(a, b, '×') > HIGHEST ? '+' : '×']];

async function match() {
  await open(phones, 'figures');
  const { rounds } = await see();
  const winner = count - 1;
  await sleep(600);
  await shots('1-pick');
  const others = phones.filter((_, seat) => seat !== 0);
  check('only one chooses, and the others see who', (await Promise.all(others.map((page) => page.$('.fg-choice')))).every((n) => !n) && (await text(others[0], '.fg-other')).includes('Mr. Henry is choosing'));
  for (let round = 0; round < rounds; round++) {
    await phaseIs('pick');
    const { chooser } = await see();
    check(`round ${round + 1}: seat ${chooser} chooses`, chooser === round % count);
    await choose(round % 5);
    if (!round) {
      await sleep(1200);
      check('nobody sees the number while the tiles are turned', await text(phones[0], '.fg-target') === '?');
      await shots('2-deal');
    }
    await phaseIs('count');
    const { tiles, target, way } = await save();
    check('all screens show the same six and the same number', await until(async () => (await Promise.all([tv, ...phones].map((page) => page.$$eval('.game-figures .fg-tile', (all) => all.map((n) => n.textContent).join())))).every((t) => t === tiles.join())
      && (await Promise.all(phones.map((page) => text(page, '.fg-target')))).every((t) => t === String(target)) && await text(tv, '.fg-number') === String(target), 1500), `${tiles.join(' ')} → ${target}`);
    if (!round) {
      const [page] = phones;
      const sum = someSum(tiles);
      const [,,,,,, made] = await tapWay(page, sum);
      check('two tiles become one', (await page.$$('.fg-tile.gone')).length === 1 && await text(page, '.fg-tile.made') === String(made), made);
      check('the phone says how close that is', (await text(page, '.fg-close')).includes(`${made}`) && await reached(0, made));
      await sleep(300);
      await shots('3-count');
      await page.tap('[aria-label="Undo"]');
      check('undo brings them back', (await page.$$('.fg-tile.gone')).length === 0 && (await text(page, '.fg-close')).includes(`${made}`));
      check('and the TV hears of it', await until(async () => (await save()).seats[0].way.length === 0));
      check('without a tile a sign does nothing', await page.tap('.fg-sign').then(() => page.$('.fg-sign.held')) === null);
    }
    await tapWay(phones[winner], way);
    check('the last seat makes it', await reached(winner, target) && await until(async () => (await text(phones[winner], '.fg-close')).includes('On the nose')));
    if (!round) {
      check('and the TV shows that they have it, but not how', await until(async () => (await text(tv, `.fg-plate.seat${winner}`)).includes('Got it!')) && !(await tv.$('.fg-way:not([hidden])')));
      await sleep(400);
      await shots('4-got-it', [phones[winner], phones[0]]);
    }
    await giveUp(phones.map((_, seat) => seat).filter((seat) => seat !== winner));
    await phaseIs('show');
    await until(async () => (await text(tv, `.fg-plate.seat${winner} .fg-score`)) === String((round + 1) * 10), 8000);
    if (!round || round === rounds - 1) {
      await sleep(700);
      await shots(`5-show-${round + 1}`);
      check('the way is on the TV and on the phones', (await text(tv, '.fg-way0')).includes(String(target)) && await until(async () => (await text(phones[0], '.fg-way')).includes(String(target))));
    }
    if (round < rounds - 1) {
      const next = phones[round % count];
      await next.waitForSelector('.fg-next', { timeout: 8000 });
      await next.tap('.fg-next');
    } else check('after the last round there is nothing to tap', (await Promise.all(phones.map((page) => page.$('.fg-next')))).every((n) => !n));
  }
  check('the match ends by itself', await until(isOver, 15_000));
  check('and everybody sees who won', await until(async () => (await Promise.all([tv, ...phones].map((page) => text(page, '.ending')))).every((t) => t.includes(' wins') && t.includes(`${rounds * 10} points`)), 12_000), await text(tv, '.ending'));
  await sleep(700);
  await shots('6-over');
}

// The clock runs out with somebody close and somebody with nothing.
async function clock() {
  await open(phones, 'figures');
  check('nobody chooses, and it goes on', await until(async () => (await see()).phase === 'deal', 16_000));
  await phaseIs('count');
  await inClub(({ club }) => { Object.assign(club.game.state, { tiles: [100, 25, 3, 6, 8, 2], target: 325, way: [[0, 2, '×'], [6, 1, '+']] }); });
  await sleep(400);
  await tapWay(phones[0], [[0, 2, '×'], [6, 3, '+'], [7, 4, '+']]);
  await tapWay(phones[0], [[0, 2, '×'], [6, 3, '+'], [7, 4, '+'], [8, 5, '+']], 3);
  check('316 is nine away', await reached(0, 316) && (await text(phones[0], '.fg-close')).includes('9 away'));
  await until(async () => { const { ends } = await see(); return ends - Date.now() < 8000; }, 45_000);
  await shots('7-hurry');
  await phaseIs('show', 15_000);
  await sleep(3800);
  const { scores, show } = await see();
  check('the closest scores five', scores[0] === 5 && scores.slice(1).every((s) => s === 0) && show.answers[1].value === null);
  check('and the TV shows how it could be done', (await text(tv, '.fg-way1')).includes('It could be done') && (await text(tv, '.fg-way1')).includes('325') && (await text(phones[1], '.fg-way')).includes('325'));
  await shots('8-nearly');
}

async function reloads() {
  await open(phones, 'figures');
  const reload = async (page) => { await page.reload(); await page.waitForSelector('.game-figures > *', { timeout: 15_000 }); };
  const everyoneBack = () => until(() => inClub(({ club }) => club.players.every((p) => p.online)), 15_000);
  await choose(2);
  await phaseIs('count');
  const { tiles, target, way } = await save();
  const made = (await tapWay(phones[0], someSum(tiles)))[TILES];
  await reached(0, made);
  await reload(phones[0]);
  check('a phone goes on where it was', await until(async () => await text(phones[0], '.fg-tile.made') === String(made) && (await text(phones[0], '.fg-close')).includes(String(made))));
  check('and once both are there the clock goes on', await until(() => phones[0].$('.fg-pad:not(.shut)').then(Boolean)));
  await phones[0].tap('[aria-label="Undo"]');
  check('and its taps still count', await until(async () => (await save()).seats[0].way.length === 0));
  await reload(tv);
  await everyoneBack();
  check('the TV goes on where it was', await until(async () => await text(tv, '.fg-number') === String(target) && (await tv.$$eval('.fg-tile', (all) => all.map((n) => n.textContent).join())) === tiles.join()) && (await see()).phase === 'count');
  await phones[1].waitForSelector('.fg-pad:not(.shut)', { timeout: 15_000 });
  await tapWay(phones[1], way);
  check('the match goes on', await reached(1, target));
  await phones[0].tap('.fg-done');
  await phaseIs('show');
  await sleep(1000);
  await reload(tv);
  await everyoneBack();
  check('the answers are there after a reload', await until(async () => (await text(tv, '.fg-way0')).includes(String(target)) && await text(tv, '.fg-plate.seat1 .fg-score') === '10'));
  await reload(phones[0]);
  await phones[0].waitForSelector('.fg-next', { timeout: 8000 });
  await phones[0].tap('.fg-next');
  await phaseIs('pick');
  await phones[1].close();
  check('the clock waits for company', await until(async () => (await see()).ends === null, 15_000));
}

// The longest things there can be, on screens of every shape.
async function sizes() {
  await open(phones, 'figures');
  await choose(4);
  await phaseIs('count');
  const TVS = [[1920, 1080], [1024, 768], [1280, 720]];
  const PHONES = [[390, 664], [360, 560], [430, 800]];
  const boxes = (page, what) => page.evaluate((names) => names.flatMap((name) => [...document.querySelectorAll(name)].map((n) => {
    const { left, right, top, bottom } = n.getBoundingClientRect();
    return { name: `${name} ${n.textContent.slice(0, 12)}`, left, right, top, bottom, spills: n.scrollWidth > n.clientWidth + 1 };
  })).filter((r) => r.right > r.left), what);
  const apart = (a, b) => a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
  // The plushies may stand in front of each other, and the hand of the clock and its light reach over the edge.
  const mayOverlap = (a, b) => a.name.startsWith('.cast') && b.name.startsWith('.cast');
  const maySpill = ({ name }) => /^\.(cast|fg-dial|fg-head)/.test(name);
  async function look(page, what, [width, height], name) {
    const all = await boxes(page, what);
    const wrong = [
      ...all.filter((r) => r.left < 0 || r.top < 0 || r.right > width || r.bottom > height).map((r) => `${r.name} is outside`),
      ...all.filter((r) => r.spills && !maySpill(r)).map((r) => `${r.name} spills`),
      ...all.flatMap((a, i) => all.slice(i + 1).filter((b) => !apart(a, b) && !mayOverlap(a, b)).map((b) => `${a.name} on ${b.name}`)),
    ];
    check(`${name} at ${width}×${height}`, wrong.length === 0 && what.every((one) => one.includes(':not') || all.some((r) => r.name.startsWith(one))), wrong.slice(0, 4).join('; ') || what.filter((one) => !all.some((r) => r.name.startsWith(one))).join());
  }
  async function everywhere(moment, onTv, onPhone) {
    for (const [width, height] of TVS) {
      await tv.setViewport({ width, height });
      await sleep(350);
      await look(tv, onTv, [width, height], `TV, ${moment}`);
      await tv.shot(`figures-${count}-${moment}-${width}-tv.png`);
    }
    for (const [width, height] of PHONES) {
      await phones[0].setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await sleep(350);
      await look(phones[0], onPhone, [width, height], `phone, ${moment}`);
      await phones[0].shot(`figures-${count}-${moment}-${width}-phone.png`);
    }
  }
  const [TV_ALWAYS, PAD] = [['.fg-dial', '.fg-row', '.fg-plate', '.cast'], ['.fg-head', '.fg-close', '.fg-tile', '.fg-sign', '.fg-sums', '.fg-tools']];
  await until(async () => (await see()).ends !== null);
  await inClub(({ club }) => {
    const { state } = club.game;
    Object.assign(state, { tiles: [100, 75, 50, 25, 10, 9], target: 987, way: [[1, 5, '×'], [0, 2, '×'], [7, 6, '−'], [8, 3, '÷'], [9, 4, '+']], scores: state.scores.map((_, seat) => 80 - seat * 10) });
    club.game.ends += 60_000;
  });
  await sleep(300);
  await tapWay(phones[0], [[0, 1, '×'], [2, 3, '×'], [6, 7, '×'], [8, 4, '×'], [9, 5, '×']]);
  await everywhere('count', TV_ALWAYS, PAD);
  const long = [[0, 4, '×'], [2, 3, '−'], [6, 7, '+'], [8, 5, '−'], [9, 1, '−']];
  await inClub(({ club }, way) => {
    const { state } = club.game;
    state.target = 941;
    state.seats.forEach((seat) => { seat.best = { value: 941, away: 0, way, place: 10 }; });
    state.seats[1].best = { value: 1234, away: 293, way: way.slice(0, 1), place: 6 };
    club.game.settle();
  }, long);
  await sleep(3800);
  await everywhere('show', [...TV_ALWAYS, '.fg-way0', '.fg-way1:not([hidden])'], ['.fg-head', '.fg-own', '.fg-way', '.fg-next']);
  await phones[1].tap('.fg-next');
  await phaseIs('pick');
  await until(async () => (await see()).ends !== null);
  await inClub(({ club }) => { club.game.ends += 90_000; });
  await sleep(400);
  const page = phones[1];
  for (const [width, height] of PHONES) {
    await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await sleep(300);
    await look(page, ['.fg-head', '.fg-other h2', '.fg-choice'], [width, height], 'phone, choosing');
    await page.shot(`figures-${count}-pick-${width}-phone.png`);
  }
  await tv.shot(`figures-${count}-pick-tv.png`);
}

// Without a TV every phone shows how the others are doing, and tells the round by itself.
async function phonesOnly() {
  const SIZES = [[360, 560], [430, 800], [390, 664]];
  const [ann, bob] = phones;
  const winner = count - 1;
  const all = (look, ...rest) => Promise.all(phones.map((page) => look(page, ...rest)));
  const row = (page) => page.$$eval('.co-one', (heads) => heads.map((n) => [Number(n.style.getPropertyValue('--at')), Number(n.querySelector('b').textContent)]).sort(([a], [b]) => a - b).map(([, number]) => number).join());
  const inOrder = async () => [...(await see()).scores].sort((a, b) => b - a).join();
  async function everySize(name, what) {
    for (const [width, height] of SIZES) {
      await ann.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await sleep(400);
      const wrong = await ann.evaluate((names) => {
        const boxes = names.map((one) => [one, document.querySelector(one).getBoundingClientRect()]);
        const heads = [...document.querySelectorAll('.co-one > *')].map((n) => ['a head', n.getBoundingClientRect()]).filter(([, r]) => r.width);
        return [
          ...[...boxes, ...heads].filter(([, r]) => r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight).map(([one]) => `${one} is outside`),
          ...boxes.slice(1).filter(([, r], i) => r.top < boxes[i][1].bottom - 1).map(([one]) => `${one} is too high`),
        ];
      }, what);
      check(`${name} fits ${width} by ${height}`, !wrong.length, wrong.join());
      await ann.shot(`figures-phones-${count}-${name}-${width}.png`);
    }
  }

  await open(phones, 'figures');
  const { rounds } = await see();
  check('every phone has everybody in a row, and says which round it is', (await all(row)).every((t) => t === Array(count).fill(0).join()) && (await all(text, '.fg-count')).every((t) => t === `Round 1 of ${rounds}`));
  await everySize('pick', ['.fg-head', '.co-row', '.fg-other h2', '.fg-choices']);
  await choose(1);
  const seen = new Set();
  await until(async () => {
    seen.add(await text(bob, '.fg-target'));
    return (await see()).phase === 'count';
  }, DEAL_MS + 2000);
  const { target, way, tiles } = await save();
  check('the number spins before it is there', seen.has('?') && seen.size > 4 && seen.has(String(target)), [...seen].join(' '));
  await tapWay(phones[winner], way);
  await reached(winner, target);
  await ann.tap('.fg-done');
  check('everybody sees who has it, and who has had enough', await until(async () => (await all((page, seats) => page.evaluate(([has, out]) => Boolean(document.querySelector(`.co-one.seat${has} i`)) && document.querySelectorAll('.co-one i').length === 1 && document.querySelector(`.co-one.seat${out} span`).dataset.how === 'shh', seats), [winner, 0])).every(Boolean)));
  await ann.tap('.fg-done');
  const made = (await tapWay(ann, someSum(tiles)))[TILES];
  await reached(0, made);
  await inClub(({ club }) => { club.game.ends += 60_000; });
  await everySize('count', ['.fg-head', '.co-row', '.fg-close', '.fg-tiles', '.fg-signs', '.fg-sums', '.fg-tools']);
  await giveUp(phones.map((_, seat) => seat).filter((seat) => seat !== winner));
  await phaseIs('show');
  check('nothing is told at once', (await text(bob, '.fg-told')) === '' || (await bob.$$('.fg-plate:not(.untold)')).length < count);
  check('then what everybody made, the closest on top, with the points and the way', await until(async () => (await all((page) => page.$$eval('.fg-plate:not(.untold)', (plates) => plates.map((n) => [n.classList.contains('won'), n.querySelector('em').textContent, n.querySelector('.fg-score').textContent].join(' ')).join()))).every((t) => t === ['true +10 10', ...Array(count - 1).fill('false  0')].join())
    && (await all(text, '.fg-way')).every((t) => t.includes(String(target))), 8000));
  await everySize('show', ['.fg-head', '.fg-told', '.fg-next']);
  await bob.tap('.fg-next');

  for (let round = 1; round < rounds; round++) {
    await phaseIs('pick');
    await until(async () => (await all(row)).every((t, _, [first]) => t === first));
    check(`round ${round + 1}: the scores are in order`, (await all(row)).join(' ') === Array(count).fill(await inOrder()).join(' '), await row(ann));
    await choose(2);
    await until(() => inClub(({ club }) => { const { ends } = club.game; if (ends) club.game.ends = Date.now(); return Boolean(ends); }));
    await phaseIs('count');
    const now = await save();
    await tapWay(phones[round % count], now.way);
    await reached(round % count, now.target);
    await giveUp(phones.map((_, seat) => seat).filter((seat) => seat !== round % count));
    await phaseIs('show');
    if (round === rounds - 1) break;
    await ann.waitForSelector('.fg-next', { timeout: 8000 });
    await ann.tap('.fg-next');
  }
  await until(isOver, 15_000);
  const { title } = await inClub(({ club }) => club.game.result);
  check('the end comes to every phone', await until(async () => (await all(text, '.ending')).every((t) => t.includes(title)), 12_000), title);
  const final = await inOrder();
  check('with everybody’s points, the best first', (await all((page) => page.$$eval('.standing > b', (scores) => scores.map((n) => n.textContent).join()))).every((t) => t === final), final);
  await everySize('over', ['.ending h1', '.ending-sheet', '.ending-buttons']);
  check('no phone speaks of a TV', !(await all((page) => page.evaluate(() => document.body.innerText))).join(' ').includes('TV'));
  await bob.tap('.ending-buttons .chip');
  check('they can play again', await phaseIs('pick').then(() => true));
}

await { match, clock, reloads, sizes, phones: phonesOnly }[part]();
await done();
