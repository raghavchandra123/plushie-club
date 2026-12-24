import { check, sleep, start, until } from './kit.mjs';

const { tv, phone, open, inClub, site, code, browser, done } = await start();
await sleep(500);
await tv.shot('lobby-empty.png');

const picker = await phone();
await picker.shot('phone-pick.png');
await picker.close();

const a = await phone('henry');
await a.waitForSelector('.waiting-for');
check('the plushie wakes up on the TV', await until(() => tv.$eval('.sitter.picked', (n) => n.dataset.mood === 'happy').catch(() => false)));
await sleep(700);
await a.shot('phone-wait.png');
await tv.shot('lobby-one.png');

const b = await phone();
check('a taken plushie cannot be picked', await b.$eval('.pick[data-id="henry"]', (n) => n.disabled));
await b.tap('.pick[data-id="peter"]');
check('both phones show the games', await until(async () => await a.$('.cards') && await b.$('.cards')));
await sleep(900);
await a.shot('phone-menu.png');
await tv.shot('menu.png');

const third = await phone();
check('a third can still pick, but not a plushie that is taken', await third.$$eval('.pick', (all) => all.filter((n) => n.disabled).map((n) => n.dataset.id).join()) === 'henry,peter');
await third.tap('.pick[data-id="kenny"]');
check('and goes straight to the games', await until(async () => Boolean(await third.$('.cards'))));
check('the code stays on the wall for whoever is next', Boolean(await tv.$('.frame .scan .qr svg')));
await sleep(700);
await tv.shot('menu-three.png');
await open([a, b, third], 'patchwork');
const late = await phone('dino');
check('whoever comes in during a game waits for the next', await until(() => late.$eval('.waiting-for', (n) => n.textContent.includes('next')).catch(() => false)));
await sleep(500);
await late.shot('phone-watch.png');
await tv.shot('cast-three.png');
await a.tap('.playing .corner-button');
await a.waitForSelector('.leave:not([hidden]) .chip:not(.quiet)');
await a.tap('.leave .chip:not(.quiet)');
check('and is in once it is over', await until(async () => Boolean(await late.$('.cards'))));
for (const page of [late, third]) {
  await page.tap('.small-button');
  check('leaving keeps the games open for the others', await until(async () => await page.$('.pick') && await tv.$('.game-cards') && await a.$('.cards')));
  await page.close();
}

await b.reload();
check('a phone that reloads comes straight back', await until(async () => Boolean(await b.$('.cards')), 12_000));
check('and it is still Peter', await inClub(({ club }) => club.players.length === 2 && club.players[1].plushie === 'peter' && club.players[1].online));

await tv.reload();
check('the TV reloads into the same place', await until(async () => Boolean(await tv.$('.game-cards')), 12_000));
check('and both phones find it again', await until(() => inClub(({ club }) => club.players.every((p) => p.online)), 15_000));
check('with the same code', await tv.evaluate((c) => localStorage.getItem('plushies.room') === JSON.stringify(c), code));

await b.tap('.small-button');
check('swapping goes back to picking', await until(async () => Boolean(await b.$('.pick'))));
check('and the TV shows the code again', await until(async () => Boolean(await tv.$('.join-card'))));

for (const [w, h] of [[1920, 1080], [1440, 900], [1024, 768]]) {
  await tv.setViewport({ width: w, height: h });
  await sleep(250);
  await tv.shot(`lobby-${w}.png`);
}
const typed = await (await browser.createBrowserContext()).newPage();
await typed.setViewport({ width: 390, height: 664, isMobile: true, hasTouch: true });
await typed.goto(`${site}play`);
await typed.type('#code', code.toLowerCase());
await typed.tap('.plate');
check('typing the code works too', await until(async () => Boolean(await typed.$('.pick')), 12_000));
await done();
