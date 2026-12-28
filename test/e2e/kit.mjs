import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { GAMES } from '../../docs/games/index.js';

if (!process.env.GUARDED) throw new Error('Run this through the memory guard: node tools/guard.mjs node <test>');

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SITE = path.join(import.meta.dirname, '../../docs');
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', svg: 'image/svg+xml', webp: 'image/webp' };
const EXPECTED = /ERR_NAME_NOT_RESOLVED|ERR_CONNECTION_REFUSED|WebSocket connection to|WebSocket is closed before/;
export const SHOTS = path.join(import.meta.dirname, '../../.shots');
fs.mkdirSync(SHOTS, { recursive: true });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failed = 0;
export function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : ` (${detail})`}`);
}

export async function until(what, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await what()) return true;
    await sleep(50);
  }
  return false;
}

// Serves docs/ the way GitHub Pages does: under the project name, with /play meaning play.html.
function serve() {
  const server = http.createServer((req, res) => {
    const name = req.url.split('?')[0].replace(/^\/plushie-club\//, '') || 'index.html';
    const file = path.join(SITE, path.extname(name) ? name : `${name}.html`);
    if (!req.url.startsWith('/plushie-club/') || !fs.existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).slice(1)], 'cache-control': 'no-store' }).end(fs.readFileSync(file));
  });
  return new Promise((resolve) => { server.listen(0, () => resolve(`http://localhost:${server.address().port}/plushie-club/`)); });
}

// With onPhones there is no TV: the first phone, that of the plushie named, opens the site and runs the club.
export async function start({ width = 1280, height = 720, onPhones = null } = {}) {
  const site = process.env.SITE ?? await serve();
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio', '--no-first-run', '--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const watch = (page, who) => {
    page.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !EXPECTED.test(m.text())) errors.push(`${who}: ${m.text()} ${m.location().url ?? ''}`); });
    page.shot = (file) => page.screenshot({ path: path.join(SHOTS, file) });
  };
  const failedToStart = async () => {
    await browser.close();
    throw new Error(`The club did not start. ${errors.join(' | ')}`);
  };
  async function openTV() {
    const page = await browser.newPage();
    await page.setViewport({ width, height });
    watch(page, 'tv');
    await page.goto(site);
    await page.waitForSelector('.qr svg', { timeout: 15_000 }).catch(failedToStart);
    return page;
  }
  async function openHost() {
    const page = await emptyPhone(onPhones);
    await page.goto(site);
    await page.waitForSelector('.start', { timeout: 15_000 }).catch(failedToStart);
    await page.tap('.start');
    await page.waitForSelector('.pick', { timeout: 15_000 }).catch(failedToStart);
    await pickOn(page, onPhones);
    await page.waitForSelector('.ticket .qr svg', { timeout: 8000 }).catch(failedToStart);
    return page;
  }
  const tv = onPhones ? null : await openTV();
  const host = onPhones ? await openHost() : null;
  const club = tv ?? host;
  const code = await club.$eval('.join-how code, .ticket code', (c) => c.textContent);

  // Runs a function against the live club inside the page that runs it: inClub(({ club }, value) => ..., value)
  const inClub = (fn, ...rest) => club.evaluate(async (source, values) => {
    const { club, phones } = await import(new URL('host.js', document.baseURI));
    return new Function(`return ${source}`)()({ club, phones }, ...values) ?? null;
  }, fn.toString(), rest);

  async function emptyPhone(plushie, { width: w = 390, height: tall = 664 } = {}) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: w, height: tall, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    watch(page, plushie ?? 'phone');
    return page;
  }
  async function pickOn(page, plushie) {
    await page.tap(`.pick[data-id="${plushie}"]`);
    await page.waitForFunction(() => document.querySelector('#app').className !== 'join', { timeout: 8000 });
  }
  async function phone(plushie, size) {
    const page = await emptyPhone(plushie, size);
    await page.goto(`${site}play#${code}`);
    await page.waitForSelector('.pick, .cards, .me, .playing', { timeout: 20_000 });
    if (plushie) await pickOn(page, plushie);
    return page;
  }

  // As many phones as there are plushies named, already in, on the menu. The first is seat 0, the next seat 1, and so on.
  async function party(...plushies) {
    const phones = host ? [host] : [];
    for (const plushie of plushies.slice(phones.length)) phones.push(await phone(plushie));
    if (host) await host.tap('.invite > .plate:not([hidden])');
    for (const page of phones) await page.waitForSelector('.cards', { timeout: 8000 });
    return phones;
  }
  const pair = (a = 'henry', b = 'peter') => party(a, b);

  // Whether these pages show certain words at any moment from now on, however briefly.
  async function watchFor(pages, words) {
    await Promise.all(pages.map((page) => page.evaluate((text) => {
      window.wasSeen = false;
      const look = () => { window.wasSeen ||= document.body.innerText.includes(text); requestAnimationFrame(look); };
      look();
    }, words)));
    return async () => (await Promise.all(pages.map((page) => page.evaluate(() => window.wasSeen)))).some(Boolean);
  }

  // Opens a game from the first phone, and waits for all three pages to show it.
  async function open(phones, gameId) {
    const n = GAMES.findIndex((g) => g.id === gameId);
    await (await phones[0].$$('.game-card'))[n].tap();
    for (const page of [tv, ...phones].filter(Boolean)) await page.waitForSelector(`.game-${gameId} > *`, { timeout: 15_000 });
  }

  const done = async () => {
    check('no page errors', errors.length === 0, errors.slice(0, 5).join(' | '));
    await browser.close();
    console.log(failed ? `${failed} FAILED` : 'ALL OK');
    process.exit(failed ? 1 : 0);
  };
  return { site, code, browser, tv, host, inClub, emptyPhone, phone, party, pair, open, watchFor, done, errors };
}
