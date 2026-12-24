import { check, sleep, start, until } from './kit.mjs';

const { tv, inClub, pair, party, open, done } = await start();
const phones = await pair('dino', 'peter');
const pages = [tv, ...phones];

// Everything secret, read straight from the club: only the test may look. The maps, and the words of each kind that are left, are by side.
const peek = () => inClub(({ club }) => {
  const { words, maps, found, misses, side, giver, phase, held, clues, limit, over, result, players } = club.game;
  const left = (kind) => maps.map((map, one) => map.flatMap((k, i) => (k === kind && !found[i] && !misses[one][i] ? [i] : [])));
  return {
    words, phase, over, result, clues, limit, side, giver: players.indexOf(giver), level: club.keepsakes.oneword?.level ?? 0,
    maps, held: players.map((id) => held[id]), found: found.filter(Boolean).length, finders: found.map((id) => players.indexOf(id)),
    own: left('own'), blank: left('blank'), trap: left('trap'),
  };
});
const phase = async (name) => check(`phase is ${name}`, await until(async () => (await peek()).phase === name, 8000), (await peek()).phase);
const card = (i) => `.ow-card[data-i="${i}"]`;
const has = (page, selector) => page.$(selector).then(Boolean);
const text = (page, selector) => page.$eval(selector, (n) => n.textContent);
const role = (page, name) => page.waitForSelector(`[data-role="${name}"]`, { timeout: 8000 });
const everyoneBack = () => until(() => inClub(({ club }) => club.players.every((p) => p.online)), 15_000);
const kindsOn = (page) => page.$$eval('.ow-card', (all) => all.map((n) => ['own', 'trap', 'blank'].find((k) => n.classList.contains(k)) ?? '?'));
const lights = () => tv.$$eval('.cast', (all) => all.map((n) => ['on', 'off'].find((k) => n.classList.contains(k)) ?? '-').join());
const label = (k) => (k ? `seat${k - 1}` : 'tv');
const shoot = (name) => Promise.all(pages.map((page, k) => page.shot(`oneword-${name}-${label(k)}.png`)));
const across = (side) => phones.filter((_, seat) => seat % 2 !== side);

const STOP = '.ow-actions .chip:first-child';
const TICK = '.ow-actions .chip:last-child';
const SEND = '.ow-compose .chip';
const WIDEST = 'wwwwmmmmwwwwmm';
// Words that no card can clash with.
const CLUES = ['zzxj', 'xqzz', 'jjqx', 'qzzj', 'vvxq', 'zxxv', 'jvvz', 'qqzv', 'xxjv'];

async function type(page, word) {
  for (const letter of word) await page.tap(`[data-key="${letter}"]`);
}

async function giveClue(n) {
  const { giver, side, own, clues } = await peek();
  const page = phones[giver];
  await role(page, 'give');
  for (const i of own[side].slice(0, n)) await page.tap(card(i));
  await type(page, CLUES[clues.length]);
  await page.tap(SEND);
  await phase('guess');
  for (const one of across(side)) await role(one, 'guess');
}

async function lift(seat, i) {
  await phones[seat].tap(card(i));
  check('the word lifts on the phone at once', await has(phones[seat], `${card(i)}.held`));
  check('and then on the TV', await until(() => has(tv, `${card(i)}.held .ow-held.seat${seat}`)));
}

async function pick(seat, i) {
  await lift(seat, i);
  await phones[seat].waitForSelector(`${TICK}:not(:disabled)`, { timeout: 3000 });
  await phones[seat].tap(TICK);
}

async function find(seat, i) {
  const { found } = await peek();
  await pick(seat, i);
  check('it is found, on the TV and on the phone', await until(async () => (await peek()).found === found + 1)
    && await until(() => has(tv, `${card(i)}.found`)) && await until(() => has(phones[seat], `${card(i)}.found`)));
}

// Back to the menu, as if nothing had been played yet, and with more people if any are named.
async function gather(...plushies) {
  await inClub(({ club }) => { club.home(); club.rounds = {}; });
  const more = await party(...plushies);
  phones.push(...more);
  pages.push(...more);
  for (const page of phones) await page.waitForSelector('.cards');
}

async function begin(level) {
  await inClub(({ club }, value) => { club.keepsakes.oneword = { level: value, recent: [] }; }, level);
  await open(phones, 'oneword');
  await role(phones[0], 'give');
  await sleep(1300);
  return peek();
}

// Each part starts from the menu and stands alone, so they can run side by side: node test/e2e/oneword.mjs won
const PARTS = { won, trap, last, sizes, group, five, eight };
for (const name of process.argv[2] ? [process.argv[2]] : Object.keys(PARTS)) {
  await gather();
  await PARTS[name]();
}
await done();

// A clue refused, a change of mind, a look at one's own map, and then every word found.
async function won() {
  let now = await begin(0);
  check('25 words everywhere', (await Promise.all(pages.map((p) => p.$$eval('.ow-card', (all) => all.length)))).join() === '25,25,25');
  check('each phone shows its own map', (await kindsOn(phones[0])).join() === now.maps[0].join() && (await kindsOn(phones[1])).join() === now.maps[1].join());
  check('the TV shows nothing of either', (await tv.$$eval('.ow-card', (all) => new Set(all.map((n) => n.className)).size)) === 1);
  check('nine clues to start with', (await tv.$$('.ow-chips i:not(.spent)')).length === 9);
  await shoot('1a-start');

  const [first] = now.words;
  const [one, two, three] = now.own[0];
  await phones[0].tap(SEND);
  for (const i of [one, two, three, three, now.trap[0][0]]) await phones[0].tap(card(i));
  check('tapping gold words counts them', await text(phones[0], '.ow-slate .ow-count') === '2');
  await type(phones[0], first);
  await phones[0].tap(SEND);
  check('a clashing card twitches', await has(phones[0], `${card(0)}.ow-shaken`));
  await sleep(500);
  check('and the clue is not sent', (await peek()).phase === 'clue');
  for (let i = 0; i < first.length; i++) await phones[0].tap('.ow-keys .wide');
  await type(phones[0], 'zzxjvvqqzzxjvvqq');
  check('a clue stops at 14 letters', (await text(phones[0], '.ow-slate span')).length === 14);
  await shoot('1b-giving');
  await phones[0].tap(SEND);
  await phase('guess');
  await role(phones[1], 'guess');
  await sleep(700);
  await shoot('1c-guessing');
  check('the guesser\'s board shows no map', (await kindsOn(phones[1])).every((k) => k === '?'));
  check('no tick or stop yet', await phones[1].$$eval('.ow-actions .chip', (all) => all.every((n) => n.disabled)));

  await lift(1, now.blank[0][0]);
  await lift(1, one);
  check('only the new choice is lifted', (await tv.$$('.ow-card.held')).length === 1);
  const eye = await (await phones[1].$('.ow-eye')).boundingBox();
  const touch = await phones[1].touchscreen.touchStart(eye.x + eye.width / 2, eye.y + eye.height / 2);
  check('holding the eye shows the guesser\'s own map', await until(async () => (await kindsOn(phones[1])).join() === now.maps[1].join(), 500));
  await shoot('1d-eye');
  await touch.end();
  check('letting go hides it', await until(async () => (await kindsOn(phones[1])).every((k) => k === '?'), 500));
  await phones[1].tap(TICK);
  check('the lifted word is the one picked', await until(async () => (await peek()).own[0].length === 8) && await until(() => has(phones[1], `${card(one)}.found`)));
  await sleep(700);
  await shoot('1e-one-found');
  await phones[1].tap(STOP);
  await phase('clue');
  check('stopping passes the turn', (await peek()).giver === 1);

  while (!(await peek()).over) {
    const { side, own } = await peek();
    await giveClue(Math.min(4, own[side].length));
    for (const i of own[side]) await find(1 - side, i);
    await until(async () => ['clue', 'over'].includes((await peek()).phase), 8000);
  }
  now = await peek();
  check('all fifteen are found', now.found === 15);
  check('it is won together', now.result.winners.length === 2 && now.result.title === 'Cracked it', now.result.note);
  check('and the next level is reached', now.level === 1);
  await sleep(700);
  await shoot('1f-won');
  await phones[0].waitForSelector('.ending-buttons', { timeout: 8000 });
  await sleep(700);
  await shoot('1g-plaque');
  await phones[0].tap('.ending-buttons .chip');
  await phase('clue');
  now = await peek();
  check('the next game has eight clues, and the other player starts', now.limit === 8 && now.giver === 1);
}

// Reloads in the middle of a turn, a miss, a few picks past the number, and then a trap.
async function trap() {
  let now = await begin(1);
  await giveClue(3);
  await find(1, now.own[0][0]);

  // Everything that reaches the guessing phone from now on is kept, so it can be searched for secrets.
  await phones[1].evaluateOnNewDocument(() => {
    window.heard = [];
    const { parse } = JSON;
    JSON.parse = (source, ...rest) => {
      const value = parse(source, ...rest);
      if (value?.m) window.heard.push(...value.m);
      return value;
    };
  });
  await lift(1, now.own[0][1]);
  await phones[1].reload();
  check('a phone that reloads finds its word still lifted', await until(() => has(phones[1], `${card(now.own[0][1])}.held`), 15_000));
  await tv.reload();
  check('so does the TV', await until(() => has(tv, `${card(now.own[0][1])}.held`), 15_000));
  check('and both phones are back', await everyoneBack());
  await sleep(700);
  await shoot('2a-reloaded');
  await phones[1].tap(TICK);
  check('the pick still counts', await until(async () => (await peek()).found === 2) && await until(() => has(phones[1], `${card(now.own[0][1])}.found`)));
  const [blank] = now.blank[0];
  await pick(1, blank);
  await phase('rest');
  await sleep(500);
  await shoot('2b-miss');
  await phase('clue');
  check('the miss is marked with the giver\'s sign on the TV', await until(() => has(tv, `${card(blank)} .ow-missed.seat0`)));
  await sleep(500);
  await shoot('2c-after-miss');

  now = await peek();
  await giveClue(2);
  for (const i of now.own[1].slice(0, 3)) await find(0, i);
  check('one may go on past the number', (await tv.$$('.ow-list .ow-pips .extra')).length === 1);
  await phones[0].tap(STOP);
  await phase('clue');
  await giveClue(1);
  await phones[1].tap(card(blank));
  await sleep(600);
  check('a word ruled out cannot be lifted again', (await peek()).held[1] === null && !(await has(phones[1], '.held')));
  await pick(1, (await peek()).trap[0][0]);
  await phase('over');
  check('the lights go out', await until(() => has(tv, '.ow-dark'), 2000));
  await sleep(900);
  await shoot('2d-trap');
  check('and come up again', await until(async () => !(await has(tv, '.ow-dark')), 4000));
  now = await peek();
  check('the game is lost, and the next one is a level easier', now.result.winners.length === 0 && now.result.title === 'A trap' && now.level === 0, now.result.note);
  const signs = (what, seat) => tv.$$eval(`.ow-${what}.seat${seat}`, (all) => all.map((n) => Number(n.closest('.ow-card').dataset.i)).join());
  for (const seat of [0, 1]) for (const what of ['own', 'trap']) {
    check(`the TV shows every ${what} of seat ${seat}`, await signs(what, seat) === now.maps[seat].flatMap((k, i) => (k === what ? [i] : [])).join());
  }
  await phones[1].waitForSelector('.ending-buttons', { timeout: 8000 });
  await sleep(700);
  await shoot('2e-plaque');

  const heard = await phones[1].evaluate(() => window.heard);
  const states = heard.filter((m) => m.type === 'state' && m.state.game);
  const yours = heard.filter((m) => m.type === 'you' && m.you.game);
  check('the phone was listened to', states.length > 5 && yours.length > 0 && heard.some((m) => m.type === 'events'));
  check('it was only told its own map', yours.every((m) => JSON.stringify(m.you.game) === JSON.stringify({ map: now.maps[1] })));
  const early = heard.filter((m) => m.type !== 'you' && !(m.type === 'state' && m.state.over));
  check('and no map was sent to all before the end', states.some((m) => m.state.over && m.state.game.maps) && !early.some((m) => m.state?.game?.maps || /"(own|blank)"/.test(JSON.stringify(m))));
}

// The clues run out, both players pick at once, a reload, and then one miss.
async function last() {
  let now = await begin(3);
  check('six clues at the fourth level', now.limit === 6);
  for (let i = 0; i < 6; i++) {
    await giveClue(i % 3 + 1);
    now = await peek();
    if (i < 2) await find(1 - now.side, now.own[now.side][0]);
    await pick(1 - now.side, now.blank[now.side].at(-1));
    await phase('rest');
    await until(async () => (await peek()).phase !== 'rest');
  }
  await phase('last');
  await sleep(1500);
  check('no clues are left', (await tv.$$('.ow-chips i:not(.spent)')).length === 0);
  now = await peek();
  await lift(0, now.own[1][0]);
  await lift(1, now.own[0].find((i) => i !== now.own[1][0]));
  check('both can hold a word at once', (await tv.$$('.ow-card.held')).length === 2);
  await sleep(400);
  await shoot('3a-last');
  await Promise.all([tv.reload(), phones[1].reload()]);
  check('the last chance survives a reload', await until(async () => await has(phones[1], '[data-role="last"] .held') && (await tv.$$('.ow-card.held')).length === 2, 15_000));
  await everyoneBack();
  for (const page of phones) await page.tap(TICK);
  check('both picks count', await until(async () => (await peek()).found === now.found + 2));
  for (const i of (await peek()).own[0]) await find(1, i);
  await role(phones[1], 'rely');
  await sleep(400);
  await shoot('3b-down-to-one');
  const [miss] = (await peek()).blank[1];
  await pick(0, miss);
  await phase('over');
  await sleep(900);
  await shoot('3c-missed');
  check('both phones say whose map ruled it out', (await Promise.all(phones.map((page) => has(page, `${card(miss)}.missed .ow-missed.seat1`)))).every(Boolean));
  now = await peek();
  check('one miss loses it', now.result.winners.length === 0 && now.result.title === 'So close' && now.level === 2, now.result.note);
  await phones[1].waitForSelector('.ending-buttons', { timeout: 8000 });
  await sleep(700);
  await shoot('3d-plaque');
}

// Three play a whole game: two on one side and one on the other. Then a turn with five, and one with eight.
async function group() {
  await gather('kenny');
  let now = await begin(0);
  check('a side shares its map', (await kindsOn(phones[2])).join() === now.maps[0].join() && (await kindsOn(phones[0])).join() === now.maps[0].join() && (await kindsOn(phones[1])).join() === now.maps[1].join());
  await role(phones[1], 'wait');
  await role(phones[2], 'help');
  check('the others are told who is thinking', (await Promise.all([phones[1], phones[2]].map((page) => text(page, '.ow-top p')))).every((words) => words === 'Mr. Green Dinosaur is thinking'));
  check('the TV lights the giver and dims the side across', await lights() === 'on,off,-');
  await shoot('5a-three');
  await giveClue(2);
  await role(phones[2], 'watch');
  check('the TV lights those who guess', await lights() === 'off,on,off');
  await phones[2].tap(card(now.own[0][0]));
  for (const i of now.own[0].slice(0, 2)) await find(1, i);
  check('the giver\'s mate cannot pick', (await peek()).finders.every((seat) => seat < 2 && seat !== 0));
  await phones[1].tap(STOP);
  await phase('clue');

  await giveClue(2);
  now = await peek();
  const [one, two, three] = now.own[1];
  await lift(0, one);
  check('a word just lifted cannot be picked yet', await phones[0].$eval(TICK, (n) => n.disabled));
  await lift(2, two);
  check('mates see each other\'s hands', await until(async () => await has(phones[0], `${card(two)} .ow-held.seat2`) && await has(phones[2], `${card(one)} .ow-held.seat0`)));
  await shoot('5b-two-guess');
  for (const seat of [0, 2]) await phones[seat].waitForSelector(`${TICK}:not(:disabled)`);
  await inClub(({ club }) => { club.game.act = (id, msg) => { (club.late ??= []).push([id, msg]); }; });
  await Promise.all([phones[0].tap(TICK), phones[2].tap(TICK)]);
  check('two pick at the same moment', await until(() => inClub(({ club }) => club.late?.length === 2)));
  await inClub(({ club }) => { delete club.game.act; for (const args of club.late) club.act(...args); });
  await sleep(600);
  now = await peek();
  const [late] = [0, 2].filter((seat) => now.held[seat] !== null);
  check('only the first of them counts', now.found === 3 && late !== undefined, late);
  check('and the other word is still in hand, to be picked again', await has(phones[late], `${card(now.held[late])}.held`));
  await phones[late].waitForSelector(`${TICK}:not(:disabled)`);
  await phones[late].tap(TICK);
  check('which works', await until(async () => (await peek()).found === 4));
  await find(0, three);
  await pick(2, now.blank[1].at(-1));
  await phase('rest');
  await phase('clue');
  check('the next clue on that side is somebody else\'s', (await peek()).giver === 2);

  await role(phones[2], 'give');
  await tv.reload();
  check('everybody is back after the TV reloads', await everyoneBack());
  await sleep(5000);
  check('and the giver is still the giver', (await peek()).giver === 2);
  const address = phones[2].url();
  await phones[2].goto('about:blank');
  check('when the giver is gone the mate takes over', await until(async () => (await peek()).giver === 0, 20_000));
  await role(phones[0], 'give');
  await phones[2].goto(address);
  await role(phones[2], 'help');

  while (!(await peek()).over) {
    const { side, own } = await peek();
    await giveClue(Math.min(4, own[side].length));
    for (const [k, i] of own[side].entries()) await find(side ? 2 * (k % 2) : 1, i);
    await until(async () => ['clue', 'over'].includes((await peek()).phase), 8000);
  }
  now = await peek();
  check('it is won by all three', now.found === 15 && now.result.winners.length === 3 && now.result.title === 'Cracked it', now.result.note);
  for (const page of phones) await page.waitForSelector('.ending-buttons', { timeout: 8000 });
  await sleep(700);
  await shoot('5c-three-won');

  for (const [name, plushies] of [['5d-five', ['henry', 'jeffrey']], ['5e-eight', ['pugly', 'brock', 'jasper']]]) {
    await gather(...plushies);
    now = await begin(0);
    await shoot(`${name}-clue`);
    await giveClue(3);
    const guessers = [...phones.keys()].filter((seat) => seat % 2);
    for (const [k, seat] of guessers.entries()) await lift(seat, now.own[0][Math.floor(k / 2)]);
    await sleep(400);
    await shoot(`${name}-guess`);
    await find(guessers.at(-1), now.own[0].at(-1));
    await pick(guessers[0], now.blank[0][0]);
    await phase('rest');
    await phase('clue');
    await giveClue(1);
    now = await peek();
    await find(phones.length - 1 - (phones.length - 1) % 2, now.own[1][0]);
    await phones[2].tap(STOP);
    await phase('clue');
    check(`the clue has gone round to the third of ${phones.length}`, (await peek()).giver === 2);
    await shoot(`${name}-later`);
  }
}

async function five() {
  await gather('kenny', 'henry', 'jeffrey');
  await squeeze('6-five');
}

async function eight() {
  await gather('kenny', 'henry', 'jeffrey', 'pugly', 'brock', 'jasper');
  await squeeze('7-eight');
}

// Every state on every size of screen, with the longest name, the widest clues and as many of them as there can be,
// and all the hands of a side on one card.
async function squeeze(name) {
  const now = await begin(0);
  for (const i of now.own[0]) await phones[0].tap(card(i));
  await type(phones[0], WIDEST);
  await fits(`${name}-giving`);

  await inClub(({ club: { game } }, word) => {
    const [left, right] = [0, 1].map((side) => game.players.filter((id) => game.sideOf(id) === side));
    game.clues.push(...Array.from({ length: 7 }, (_, i) => ({ by: i < 6 ? left[i % left.length] : right[0], word, n: 9 - i, got: 4 })));
  }, WIDEST);
  await phones[0].tap(SEND);
  await phase('guess');
  await role(phones[1], 'guess');
  for (let seat = 1; seat < phones.length; seat += 2) await lift(seat, now.own[0][0]);
  await fits(`${name}-guessing`);

  await inClub(({ club }) => { club.game.tick = () => {}; });
  await pick(1, now.blank[0][0]);
  await phase('rest');
  await fits(`${name}-miss`);

  await inClub(({ club: { game } }) => {
    delete game.tick;
    game.limit = game.clues.length;
    game.nextTurn();
  });
  await role(phones[1], 'last');
  const [forRight] = now.own[1];
  const forLeft = now.own[0].find((i) => i !== forRight);
  for (const seat of phones.keys()) await lift(seat, seat % 2 ? forLeft : forRight);
  await fits(`${name}-last`);

  await pick(1, now.trap[0][0]);
  await phase('over');
  await phones[1].waitForSelector('.ending-buttons', { timeout: 8000 });
  await fits(`${name}-over`);
}

async function sizes() {
  await squeeze('4');

  for (const [page, tag] of [[tv, 'div'], [phones[0], 'button']]) {
    const spilt = await page.evaluate(async (name) => {
      const [{ WORDS }, { createBoard }] = await Promise.all(['words', 'parts'].map((part) => import(new URL(`games/oneword/${part}.js`, document.baseURI))));
      const { node, cards } = createBoard(WORDS, name);
      document.querySelector('.ow-board').replaceWith(node);
      return cards.filter((n) => n.querySelector('b').getBoundingClientRect().width > n.getBoundingClientRect().width * 0.95).map((n) => n.textContent).join();
    }, tag);
    check(`every word in the list fits its card (${tag})`, spilt === '', spilt);
  }
}

async function fits(name) {
  const SIZES = [[[1920, 1080], [360, 560]], [[1024, 768], [430, 800]], [[1280, 720], [390, 664]]];
  for (const [big, small] of SIZES) {
    for (const [k, page] of pages.entries()) {
      const [width, height] = k ? small : big;
      await page.setViewport({ ...page.viewport(), width, height });
    }
    await sleep(400);
    for (const [k, page] of pages.entries()) {
      const [width, height] = k ? small : big;
      await page.shot(`oneword-${name}-${label(k)}-${width}.png`);
      const wrong = await page.evaluate(outOfPlace);
      check(`everything fits at ${width}x${height} (${name}, ${label(k)})`, wrong === '', wrong);
    }
  }
}

// Runs in a page: what is cut off, too wide for its place, or on top of something else.
function outOfPlace() {
  const all = (selector) => [...document.querySelectorAll(selector)].filter((n) => n.getBoundingClientRect().width);
  const box = (n) => n.getBoundingClientRect();
  const inside = (n, { left, top, right, bottom }) => box(n).left >= left && box(n).top >= top && box(n).right <= right && box(n).bottom <= bottom;
  const cards = all('.ow-card');
  const still = cards.filter((n) => !n.matches('.held, .linked, .sprung'));
  const top = Math.max(...all('.ow-top > *').map((n) => box(n).bottom));
  const foot = all('.ow-foot')[0];
  return [
    ...[...cards, ...all('.ow-top > *, .ow-clue > *, .ow-foot button, .ow-slate, .ow-stakes i, .ow-list')].filter((n) => !inside(n, { left: 0, top: 0, right: innerWidth, bottom: innerHeight })),
    ...all('.ow-slate > *, .ow-list b, .ow-list .ow-pips').filter((n) => !inside(n, box(n.closest('.ow-slate, .ow-list')))),
    ...cards.filter((n) => box(n.querySelector('b')).width > box(n).width * 0.95),
    ...still.filter((n) => box(n).top < top || (foot && box(n).bottom > box(foot).top)),
    ...all('.ow-top p').filter((n) => box(n).height > 2 * parseFloat(getComputedStyle(n).fontSize)),
  ].map((n) => n.className || n.textContent).slice(0, 5).join(' | ');
}
