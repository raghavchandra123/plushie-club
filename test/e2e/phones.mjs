// The club without a TV: one phone runs it and plays too, and the others come in by its code or its link.
// Usage: node tools/guard.mjs node test/e2e/phones.mjs [start|away|asleep]
import { check, sleep, start, until } from './kit.mjs';

const part = process.argv[2] ?? 'start';
const { site, code, host, phone, emptyPhone, inClub, open, done } = await start({ onPhones: 'henry' });
const text = (page, selector) => page.$eval(selector, (n) => n.textContent).catch(() => '');
const show = (page, isHidden) => page.evaluate((value) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
  document.dispatchEvent(new Event('visibilitychange'));
}, isHidden);

const PARTS = {
  async start() {
    await sleep(600);
    await host.shot('phones-invite-1.png');
    check('nobody is asked to choose a game alone', !await host.$('.invite > .plate:not([hidden])') && (await text(host, '.aside')).includes('company'));
    await host.evaluate(() => {
      navigator.share = async (what) => { window.shared = what; };
    });
    await host.tap('.share');
    check('the link goes to whoever it is sent to', await host.evaluate(() => window.shared?.url) === `${site}play#${code}`, await host.evaluate(() => window.shared?.url));

    const friend = await phone('peter');
    check('a friend with the link is in, and sees the games', await until(async () => Boolean(await friend.$('.cards'))));
    check('the code stays until it is not needed any more', Boolean(await host.$('.ticket .qr svg')) && await until(async () => await host.$$eval('.guests span', (all) => all.length) === 2));
    await sleep(500);
    await host.shot('phones-invite-2.png');
    const third = await emptyPhone('kenny');
    await third.goto(site);
    await third.waitForSelector('.start');
    await sleep(500);
    await third.shot('phones-welcome.png');
    await third.type('#code', code.toLowerCase());
    await third.tap('.welcome form .plate');
    await third.waitForSelector('.pick[data-id="kenny"]', { timeout: 15_000 });
    await third.tap('.pick[data-id="kenny"]');
    check('typing the code works too', await until(async () => Boolean(await third.$('.cards'))));
    await host.tap('.invite > .plate:not([hidden])');
    check('then the games are there', await until(async () => Boolean(await host.$('.cards'))));
    await sleep(500);
    await host.shot('phones-menu.png');
    await friend.tap('.invite-more');
    check('everybody can invite somebody else', await until(async () => await text(friend, '.ticket code') === code));
    await friend.tap('.invite > .plate:not([hidden])');

    check('no phone speaks of a TV', !(await Promise.all([host, friend, third].map((page) => page.evaluate(() => document.body.innerText)))).join(' ').includes('TV'));
    await host.reload();
    check('the club is still there when its phone opens the page again', await until(async () => Boolean(await host.$('.invite, .cards')), 12_000) && await inClub(({ club }) => club.players.map((p) => p.plushie).join()) === 'henry,peter,kenny');
    check('with everybody in it', await until(() => inClub(({ club }) => club.players.every((p) => p.online)), 15_000));
    check('and the same code', new URL(host.url()).hash === `#${code}`);
    const other = await host.browserContext().newPage();
    await other.goto(`${site}play#${code}`);
    check('a second tab takes the club over', await until(async () => !await host.$eval('#elsewhere', (n) => n.hidden), 8000));
    await other.close();
  },

  async away() {
    const friend = await phone('peter');
    await host.tap('.invite > .plate:not([hidden])');
    await friend.waitForSelector('.cards');
    await open([host, friend], 'nibbles');
    await friend.waitForSelector('.nb-kind[data-kind=fresh]', { timeout: 15_000 });
    await friend.tap('.nb-kind[data-kind=fresh]');
    check('a game starts', await until(() => inClub(({ club }) => club.game.state.phase === 'play'), 9000));
    await sleep(1200);
    const left = () => inClub(({ club }) => club.game.state.left);
    await show(host, true);
    check('the friend sees that the host is away', await until(async () => (await text(friend, '.gone:not([hidden])')).includes('Waiting for Mr. Henry'), 3000));
    await sleep(500);
    await friend.shot('phones-away.png');
    const before = await left();
    await sleep(3500);
    check('the clock stands still', await left() === before, `${before} ${await left()}`);
    await show(host, false);
    check('and goes on when the host is back', await until(async () => await friend.$eval('.gone', (n) => n.hidden), 3000));
    await sleep(700);
    const after = await left();
    check('from where it was', after < before && after > before - 2500, `${before} ${after}`);
    await friend.reload();
    check('a friend who opens the page again is back in the game', await until(async () => Boolean(await friend.$('.game-nibbles > *')), 15_000));
  },

  // Longer than a silent phone is waited for: the owner sends the link to somebody, and the phone stops the page meanwhile.
  async asleep() {
    const friend = await phone('peter');
    await host.tap('.invite > .plate:not([hidden])');
    await open([host, friend], 'patchwork');
    await friend.waitForSelector('.game-patchwork > *', { timeout: 15_000 });
    const tools = await host.createCDPSession();
    await show(host, true);
    await sleep(300);
    await tools.send('Page.setWebLifecycleState', { state: 'frozen' });
    await sleep(11_000);
    check('the friend waits as long as it takes', (await text(friend, '.gone:not([hidden])')).includes('Waiting for Mr. Henry'));
    await tools.send('Page.setWebLifecycleState', { state: 'active' });
    await host.bringToFront();
    await show(host, false);
    check('nobody was sent home meanwhile', await inClub(({ club }) => club.players.every((p) => p.online)));
    check('and the game goes on', await until(async () => await friend.$eval('.gone', (n) => n.hidden), 8000));
    const turn = await inClub(({ club }) => club.game.state.turn);
    const page = [host, friend][turn];
    await page.$eval('.pw-tile.open', (tile) => tile.click());
    check('for both of them', await until(async () => (await Promise.all([host, friend].map((one) => one.$$('.pw-letter')))).every((letters) => letters.length === 1), 4000));
  },
};
await PARTS[part]();
await done();
