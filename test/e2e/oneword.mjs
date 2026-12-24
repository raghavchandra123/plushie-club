import { check, sleep, start, until } from './kit.mjs';

const { tv, inClub, pair, open, done } = await start();
const phones = await pair('henry', 'peter');

const peek = () => inClub(({ club }) => {
  const { owner, found, misses, giver, guesser, phase, held, count, got, clues, over, stars, pictures } = club.game;
  const seat = (id) => club.players.findIndex((p) => p.id === id);
  const left = (id) => owner.flatMap((o, i) => (o === id && !found[i] ? [i] : []));
  return {
    phase, held, count, got, over, stars, pictures, clues: clues.length, giver: seat(giver), guesser: seat(guesser), found: found.filter(Boolean).length, misses: misses[giver],
    toFind: left(giver), guessers: left(guesser), nobodys: owner.flatMap((o, i) => (!o && !misses[giver].includes(i) ? [i] : [])),
  };
});
const phase = async (name) => check(`phase is ${name}`, await until(async () => (await peek()).phase === name, 8000), (await peek()).phase);
const patch = (i) => `.ow-patch[data-i="${i}"]`;
const shoot = (name) => Promise.all([tv.shot(`oneword-${name}-tv.png`), phones[0].shot(`oneword-${name}-henry.png`), phones[1].shot(`oneword-${name}-peter.png`)]);

async function clue(n) {
  await phase('clue');
  const phone = phones[(await peek()).giver];
  await phone.waitForSelector(`.ow-pick-number:nth-child(${n})`);
  await sleep(2000);
  await phone.tap(`.ow-pick-number:nth-child(${n})`);
  await phase('guess');
}
const lift = async (i) => {
  const { guesser } = await peek();
  await phones[guesser].waitForSelector('[data-view="guess"]');
  await phones[guesser].tap(patch(i));
  check('the picture lifts on the phone at once', await phones[guesser].$eval(patch(i), (n) => n.classList.contains('held')));
  check('and on the TV and the other phone', await until(async () => await tv.$(`${patch(i)}.held`) && await phones[1 - guesser].$(`${patch(i)}.held`)));
};
const confirm = async () => {
  const { guesser } = await peek();
  await sleep(450);
  await phones[guesser].tap('.ow-tick');
};
async function guess(i) {
  const { found } = await peek();
  await lift(i);
  await confirm();
  check('it is sewn down', await until(async () => (await peek()).found === found + 1));
}
const looks = (page) => page.$$eval('.ow-patch', (all) => new Set(all.map((n) => n.className)).size);

async function sizes(page, name, list) {
  const before = page.viewport();
  for (const [width, height] of list) {
    await page.setViewport({ ...before, width, height });
    await sleep(500);
    await page.shot(`oneword-${name}-${width}.png`);
    const cut = await page.$$eval('.ow-patch, .ow-panel > *, .ow-pick-number, .ow-tally, .ow-shelf i', (all) => all.filter((n) => {
      const box = n.getBoundingClientRect();
      return box.width > 0 && (box.left < -1 || box.top < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1);
    }).length);
    check(`nothing is cut off at ${width}x${height} (${name})`, cut === 0, cut);
  }
  await page.setViewport(before);
  await sleep(300);
}
const TVS = [[1920, 1080], [1024, 768]];
const PHONES = [[360, 560], [430, 800]];

// ---- the first game: 9 pictures ----

await open(phones, 'oneword');
await phones[0].waitForSelector('.ow-patch.mine');
await sleep(500);
await shoot('0a-start');
check('nine pictures everywhere', (await Promise.all([tv, ...phones].map((p) => p.$$eval('.ow-patch', (all) => all.length)))).join() === '9,9,9');
check('the giver sees exactly her two', (await phones[0].$$eval('.ow-patch.mine', (all) => all.map((n) => Number(n.dataset.i)))).join() === (await peek()).toFind.join());
check('the other phone and the TV show no difference between pictures', await looks(phones[1]) === 1 && await looks(tv) === 1);
await sleep(1600);
await shoot('0b-numbers');
check('two numbers to choose from', (await phones[0].$$('.ow-pick-number')).length === 2);
await phones[1].tap(patch(0));
check('tapping while listening does nothing', (await peek()).phase === 'clue');

await clue(1);
await sleep(600);
await shoot('0c-guess');
check('no tick before choosing', await phones[1].$eval('.ow-tick', (n) => n.disabled));
check('no stop yet', await phones[1].$eval('.ow-stop', (n) => n.hidden));
await lift((await peek()).toFind[0]);
await sleep(500);
await shoot('0d-lifted');
await confirm();
await phase('rest');
for (const n of [1, 2, 3]) { await tv.shot(`oneword-0e-sewing-${n}.png`); await sleep(60); }
await shoot('0f-right');
await phase('clue');
check('the roles swap', (await peek()).giver === 1);
await sleep(1900);
await shoot('0g-swapped');

await clue(2);
await guess((await peek()).toFind[0]);
await sleep(700);
await shoot('0h-one-of-two');
check('now stopping is offered', await phones[0].$eval('.ow-stop', (n) => !n.hidden));
await guess((await peek()).toFind[0]);
await phase('clue');
check('her last one is still to find', (await peek()).giver === 0);
await clue(1);
await guess((await peek()).toFind[0]);
await phase('over');
for (const n of [1, 2, 3]) { await tv.shot(`oneword-0i-quilting-${n}.png`); await sleep(80); }
await sleep(1100);
await shoot('0i-finale');
check('three clues earn three stars', (await peek()).stars === 3);
await phones[0].waitForSelector('.ending', { timeout: 8000 });
await sleep(2200);
await shoot('0j-stars');

// ---- a game with 16 pictures ----

await inClub(({ club }) => { club.rounds.oneword = 2; });
await phones[0].tap('.ending-buttons .sew-button');
await phase('clue');
await phones[0].waitForSelector('.ow-patch.mine');
await sleep(2000);
check('sixteen pictures', (await peek()).pictures.length === 16);
await shoot('2a-start');
await sizes(phones[0], '2a-phone', PHONES);

await clue(3);
let now = await peek();
await lift(now.nobodys[0]);
await sleep(400);
await lift(now.toFind[0]);
check('only the new choice is lifted', (await tv.$$('.ow-patch.held')).length === 1);
await sleep(400);
await shoot('2b-changed-mind');
await sizes(tv, '2b-tv', TVS);
await sizes(phones[1], '2b-phone', PHONES);
await confirm();
check('the changed choice is the one sewn', await until(async () => (await peek()).got === 1));

// Everything that reaches the guessing phone from now on is kept, so it can be searched for secrets.
await phones[1].evaluateOnNewDocument(() => {
  window.heard = [];
  const { parse } = JSON;
  JSON.parse = (text, ...rest) => {
    const value = parse(text, ...rest);
    if (value?.m) window.heard.push(...value.m);
    return value;
  };
});
await lift(now.toFind[1]);
await phones[1].reload();
check('the guessing phone comes back with the picture still lifted', await until(async () => Boolean(await phones[1].$(`${patch(now.toFind[1])}.held`)), 15_000));
check('with the tick and the stop', await phones[1].$eval('.ow-tick', (n) => !n.disabled) && await phones[1].$eval('.ow-stop', (n) => !n.hidden));
await tv.reload();
check('so does the TV', await until(async () => Boolean(await tv.$(`${patch(now.toFind[1])}.held`)), 15_000));
check('and both phones are back', await until(() => inClub(({ club }) => club.players.every((p) => p.online)), 15_000));
await sleep(600);
await shoot('2c-reloaded');
await confirm();
check('and the guess still counts', await until(async () => (await peek()).got === 2, 8000));
await phones[1].tap('.ow-stop');
await phase('clue');
check('stopping passes the turn', (await peek()).giver === 1);

await clue(4);
now = await peek();
await lift(now.nobodys[0]);
await confirm();
await sleep(250);
await shoot('2d-wrong-moving');
await phase('rest');
await sleep(700);
await shoot('2e-wrong');
await phase('clue');
await sleep(1900);
await shoot('2f-after-wrong');

await clue(1);
now = await peek();
const [hers] = now.guessers;
await lift(hers);
await confirm();
await phase('rest');
await sleep(900);
await shoot('2g-wrong-but-hers');
const classes = await phones[0].$eval(patch(hers), (n) => n.className);
check('the giver is not told whose it is', !/mine|seat|sewn/.test(classes), classes);
await phase('clue');
await phones[1].waitForSelector(`${patch(hers)}.mine`);
check('it is still one of the guesser\'s own', true);

await clue(1);
now = await peek();
check('the marked picture can still be found for the other player', now.toFind.includes(hers));
const missed = now.misses[0];
await phones[now.guesser].tap(`${patch(missed)}.missed`);
await sleep(700);
check('a picture missed before cannot be lifted again', (await peek()).held === null && !(await phones[now.guesser].$('.held')));
await shoot('2h-marked');
await guess(hers);
await clue(1);
now = await peek();
await guess(now.toFind[0]);
await phase('clue');
while (!(await peek()).over) {
  await clue((await peek()).toFind.length);
  for (const i of (await peek()).toFind) await guess(i);
  await until(async () => ['clue', 'over'].includes((await peek()).phase), 8000);
}
now = await peek();
check('eight pictures found', now.found === 8);
check('up to five clues leave three stars, up to seven two, and more only one', now.stars === (now.clues <= 5 ? 3 : now.clues <= 7 ? 2 : 1), `${now.clues} clues, ${now.stars} stars`);
await sleep(1300);
await shoot('2i-finale');
await sizes(tv, '2i-tv', TVS);

const heard = await phones[1].evaluate(() => window.heard);
const yours = heard.filter((m) => m.type === 'you' && m.you.game);
const theirs = await inClub(({ club }) => club.game.owner.flatMap((o, i) => (o === club.players[0].id ? [i] : [])));
check('the phone was listened to', yours.length > 0 && heard.some((m) => m.type === 'state'));
check('it was only ever told its own secrets', yours.every((m) => Object.keys(m.you.game).join() === 'mine' && !m.you.game.mine.some((i) => theirs.includes(i))));
const early = heard.filter((m) => m.type === 'state' && m.state.game && !m.state.over);
check('and the public state never named an owner before it was found', early.every((m) => !('owner' in m.state.game) && m.state.game.found.filter(Boolean).length <= 8));

// ---- the other boards ----

await phones[0].waitForSelector('.ending', { timeout: 8000 });
await sleep(1500);
await inClub(({ club }) => { club.rounds.oneword = 1; });
await phones[0].tap('.ending-buttons .sew-button');
check('twelve pictures', await until(async () => (await peek()).pictures.length === 12));
await sleep(2500);
now = await peek();
await shoot('1a-start');
await sizes(phones[now.giver], '1a-giver', PHONES);
await sizes(tv, '1a-tv', TVS);

await phones[0].tap('.corner-button');
await sleep(400);
await phones[0].tap('.leave .sew-button');
await phones[0].waitForSelector('.cards');
await inClub(({ club }) => { club.rounds.oneword = 5; });
await open(phones, 'oneword');
check('twenty pictures', await until(async () => (await peek()).pictures.length === 20));
await sleep(2500);
now = await peek();
await shoot('5a-start');
await sizes(phones[now.giver], '5a-giver', PHONES);
await clue(5);
await guess((await peek()).toFind[0]);
await lift((await peek()).toFind[0]);
await sleep(500);
await shoot('5b-lifted');
await sizes(phones[now.guesser], '5b-guesser', PHONES);
await sizes(tv, '5b-tv', TVS);
await done();
