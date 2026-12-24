// Three to eight people play a whole game by tapping, and then another one.
// Usage: node tools/guard.mjs node test/e2e/party.mjs <patchwork|oneword|seesaw> <how many> [leaver]
// With "leaver", one of them goes home for good in the middle of the game, and somebody else comes in for the next.
import { COMMON, Lexicon } from '../../docs/games/patchwork/lexicon.js';
import { makeQuilt, search } from '../../docs/games/patchwork/board.js';
import { WORDS } from '../../docs/games/patchwork/words.js';
import { check, sleep, start, until } from './kit.mjs';

const [gameId, count, hasLeaver] = [process.argv[2], Number(process.argv[3]), process.argv[4] === 'leaver'];
const ALL = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];
const { tv, party, phone, open, inClub, done } = await start();
const phones = await party(...ALL.slice(0, count));
const gone = new Set();
const name = `party-${gameId}-${count}${hasLeaver ? '-leaver' : ''}`;

const isOver = () => inClub(({ club }) => Boolean(club.game?.over));
const seatOf = (page) => phones.indexOf(page);
const present = () => phones.filter((page) => !gone.has(page));
const isHere = (seat) => !gone.has(phones[seat]);
const must = async (what, why, ms = 12_000) => { if (!await until(what, ms)) throw new Error(why); };

async function shots(moment) {
  await tv.shot(`${name}-${moment}-tv.png`);
  await Promise.all(present().map((page) => page.shot(`${name}-${moment}-seat${seatOf(page)}.png`)));
}

// Each game is a function that makes one move on somebody's phone, and tells who made it.
const MOVES = {
  async patchwork() {
    await must(() => inClub(({ club }) => club.game.over || club.game.state.phase === 'play'), 'the sewing never ended');
    if (await isOver()) return null;
    const { state, turn } = await inClub(({ club }) => ({ state: club.game.publicState(), turn: club.game.state.turn }));
    if (!isHere(turn)) {
      await must(() => inClub(({ club }, seat) => club.game.state.turn !== seat, turn), 'the turn of the one who left never passed');
      return null;
    }
    const page = phones[turn];
    await page.waitForSelector('.pw-mine', { timeout: 10_000 });
    const plan = nextWord(state);
    const step = state.path.length;
    if (!plan) {
      if (!step) await page.tap('.pw-tile.open');
      else for (let i = 0; i < 2; i++) await page.tap('.pw-scissors');
    } else if (step < plan.length) await page.tap(`.pw-tile[data-at="${plan[step]}"]`);
    else await page.tap('.pw-swatch:not(:disabled)');
    await must(() => inClub(({ club }, moves) => club.game.over || club.game.state.moves > moves, state.moves), `the tap of seat ${turn} never reached the TV`);
    return turn;
  },

  async oneword() {
    await must(() => inClub(({ club }) => ['clue', 'guess', 'last', 'over'].includes(club.game.phase)), 'the game got stuck');
    if (await isOver()) return null;
    const now = await inClub(({ club }) => {
      const { phase, side, giver, maps, found, misses, clues, moves, players } = club.game;
      const own = maps.map((map, one) => map.flatMap((kind, i) => (kind === 'own' && !found[i] && !misses[one][i] ? [i] : [])));
      return { phase, side, giver: players.indexOf(giver), own, clues, got: clues.at(-1)?.got, left: found.filter(Boolean).length, moves };
    });
    const { phase, side, giver, own, clues, got } = now;
    if (phase === 'clue') {
      if (!isHere(giver)) {
        await must(() => inClub(({ club }, seat) => club.game.players.indexOf(club.game.giver) !== seat, giver), 'nobody stood in for the giver', 15_000);
        return null;
      }
      const page = phones[giver];
      await page.waitForSelector('[data-role="give"]', { timeout: 8000 });
      for (const i of own[side].slice(0, 3)) await page.tap(`.ow-card[data-i="${i}"]`);
      for (const letter of ['zzxj', 'xqzz', 'jjqx', 'qzzj', 'vvxq', 'zxxv', 'jvvz', 'qqzv', 'xxjv'][clues.length]) await page.tap(`[data-key="${letter}"]`);
      await page.tap('.ow-compose .chip');
      await must(() => inClub(({ club }) => club.game.phase === 'guess'), 'the clue never reached the TV');
      return giver;
    }
    const judge = phase === 'last' ? [0, 1].find((one) => own[one].length) : side;
    const guessers = phones.map((_, seat) => seat).filter((seat) => seat % 2 !== judge && isHere(seat));
    const seat = guessers[now.left % guessers.length];
    const page = phones[seat];
    await page.waitForSelector('[data-role="guess"], [data-role="last"]', { timeout: 8000 });
    if (phase === 'guess' && got === clues.at(-1).n) await page.tap('.ow-actions .chip:first-child');
    else {
      await page.tap(`.ow-card[data-i="${own[judge][0]}"]`);
      await page.waitForSelector('.ow-actions .chip:last-child:not(:disabled)', { timeout: 5000 });
      await page.tap('.ow-actions .chip:last-child');
    }
    await must(() => inClub(({ club }, before) => club.game.over || club.game.moves.join() !== before, now.moves.join()), `the tap of seat ${seat} never reached the TV`);
    return seat;
  },

  // Once most have had a turn, whoever has the fewest chips plays as badly as they can, so that a match does not take all night.
  async seesaw() {
    await must(() => inClub(({ club }) => club.game.over || (club.game.state.phase !== 'fall' && !(club.game.state.phase === 'crash' && club.game.isDecided))), 'the beam never came to rest');
    if (await isOver()) return null;
    const { at, phase, turn, hands, sides, limit, chips } = await inClub(({ club }) => club.game.save());
    const moved = () => inClub(({ club }, before) => club.game.over || club.game.state.at > before, at);
    if (phase !== 'move') {
      const [page] = present();
      await page.waitForSelector('.ss-next', { timeout: 9000 });
      await page.tap('.ss-next');
      await must(moved, 'the next round never started');
      return null;
    }
    if (!isHere(turn)) {
      await must(moved, 'the turn of the one who left never passed');
      return null;
    }
    const page = phones[turn];
    const lean = sides[1].reduce((sum, t) => sum + t.kg, 0) - sides[0].reduce((sum, t) => sum + t.kg, 0);
    const options = hands[turn].flatMap((t) => [0, 1].map((side) => ({ id: t.id, side, off: Math.abs(lean + (side ? t.kg : -t.kg)) / limit }))).sort((a, b) => a.off - b.off);
    const { id, side } = options.at(sides.flat().length > count / 2 && chips[turn] === Math.min(...chips) ? -1 : 0);
    await must(() => page.$eval('.ss-say', (n) => n.textContent === 'Your move'), `seat ${turn} never heard that it is their turn`);
    await page.tap(`.ss-card[data-id="${id}"]`);
    await page.waitForSelector(`.ss-side:nth-child(${side + 1}):not(:disabled)`, { timeout: 5000 });
    await page.tap(`.ss-side:nth-child(${side + 1})`);
    await must(moved, `the tap of seat ${turn} never reached the TV`);
    return turn;
  },
};

// The word that has been started, or any other: a long one if there is one.
const lexicon = gameId === 'patchwork' ? new Lexicon(WORDS) : null;
let plan = null;
function nextWord({ size, letters, pieces, path }) {
  if (path.length && plan) return plan;
  const sewn = pieces.flatMap((piece) => piece.cells);
  plan = null;
  for (const least of [6, 5, 4]) {
    if (!path.length && !plan) search(makeQuilt(size, letters), lexicon, COMMON, [], (found) => found.length >= least && Boolean(plan = [...found]), sewn);
  }
  return plan;
}

async function endsForAll() {
  const { title, winners } = await inClub(({ club }) => club.game.result);
  const words = (page) => page.$eval('.ending', (n) => n.textContent).catch(() => '');
  check('the TV and every phone say how it ended', await until(async () => (await Promise.all([tv, ...present()].map(words))).every((t) => t.includes(title)), 15_000), `${title}, ${winners.length} won`);
}

async function play(stopWhen = () => false) {
  const active = new Set();
  let moves = 0;
  while (!await isOver() && !stopWhen(moves)) {
    const who = await MOVES[gameId]();
    if (who !== null) { active.add(who); moves++; }
  }
  return { active, moves };
}

await open(phones, gameId);
check(`all ${count} are in the game`, await inClub(({ club }) => club.lineup.length) === count);
await sleep(1500);
await shots('start');

if (hasLeaver) {
  await play((moves) => moves >= 3);
  const last = phones.at(-1);
  gone.add(last);
  await last.close();
  check('the TV notices that somebody left', await until(() => inClub(({ club }) => !club.players.at(-1).online), 12_000));
  const plushie = ALL[count] ?? ALL[count - 1];
  phones.late = await phone(plushie);
  const isBack = count === ALL.length;
  check(isBack ? 'their plushie can be picked again, and is back in the game' : 'whoever comes in late waits for the next game', await until(() => phones.late.$(isBack ? `.game-${gameId} > *` : '.waiting-for').then(Boolean), 12_000));
  if (isBack) {
    gone.clear();
    phones[count - 1] = phones.late;
  }
  await shots('left');
}

const { active, moves } = await play();
check('the game was played to its end', await isOver(), `${moves} taps by seats ${[...active].sort().join(' ')}`);
await endsForAll();
await sleep(900);
await shots('over');

const starter = () => inClub(({ club: { game, lineup } }) => (game.state ? game.state.turn : lineup.indexOf(game.giver)));
await present()[0].waitForSelector('.ending-buttons', { timeout: 8000 });
await present()[0].tap('.ending-buttons .chip');
const isNew = await until(() => inClub(({ club }) => club.game && !club.game.over), 8000);
if (hasLeaver && count < ALL.length) {
  phones.splice(-1, 1, phones.late);
  gone.clear();
}
for (const page of phones) await page.waitForSelector(`.game-${gameId} > *`, { timeout: 12_000 });
const plushies = await inClub(({ club }) => club.lineup.map((id) => club.player(id).plushie));
check('they play again, with everybody who is there', isNew && plushies.length === count && (!hasLeaver || plushies.at(-1) === (ALL[count] ?? ALL[count - 1])), plushies.join());
check('and somebody else starts', await starter() === 1, await starter());
plan = null;
const again = await play((n) => n >= Math.min(count, 5));
check('and it goes on', again.moves >= Math.min(count, 5), `seats ${[...again.active].join(' ')}`);

await phones.at(-1).tap('.playing .corner-button');
await phones.at(-1).waitForSelector('.leave:not([hidden]) .chip:not(.quiet)');
await phones.at(-1).tap('.leave .chip:not(.quiet)');
check('and back to the menu, all of them', await until(async () => (await Promise.all(phones.map((page) => page.$('.cards')))).every(Boolean) && Boolean(await tv.$('.game-cards')), 10_000));
await sleep(500);
await tv.shot(`${name}-menu-tv.png`);
await done();
