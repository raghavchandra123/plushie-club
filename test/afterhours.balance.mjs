// How hard the nights of After Hours are for made-up pairs of players.
// Usage: node tools/guard.mjs node test/afterhours.balance.mjs [nights per line]
import { Game } from '../docs/games/afterhours/logic.js';
import { NIGHTS } from '../docs/games/afterhours/nights.js';
import { mulberry32 } from '../docs/shared/rng.js';
import { Bot, PEOPLE } from './afterhours.bots.js';

const MANY = Number(process.argv[2] ?? 60);
const PAIRS = [['keen', 'keen'], ['keen', 'casual'], ['casual', 'casual'], ['keen', 'shaky'], ['shaky', 'shaky']];
const FRAME = 1 / 30;
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

function night(level, pair, seed) {
  const rng = mulberry32(seed);
  const game = new Game({ players: ['a', 'b'], rng, keepsake: { best: 0, level } });
  const bots = pair.map((name, seat) => new Bot(game, seat, PEOPLE[name], rng));
  const down = [0, 0];
  let [clock, caught] = [0, 0];
  game.tick(0);
  while (!game.over && clock < 3600) {
    clock += FRAME;
    bots.forEach((bot) => bot.step(FRAME));
    game.tick(clock * 1000);
    game.state.toys.forEach((toy, seat) => { if (toy.down) down[seat] += FRAME; });
    caught += game.events.splice(0).filter((e) => e.type === 'caught').length;
  }
  return { won: game.result?.winners.length > 0, room: game.state.room + 1, minutes: clock / 60, caught, down: down.map((d) => d / clock), points: game.total(), candles: game.state.candles };
}

for (const pair of PAIRS) {
  for (let level = 0; level < NIGHTS.length; level++) {
    const all = Array.from({ length: MANY }, (_, i) => night(level, pair, 1000 * level + i));
    const share = (n) => `${Math.round(n * 100)}%`.padStart(4);
    console.log(pair.join(' + ').padEnd(16), `night ${level + 1}`, 'won', share(mean(all.map((n) => Number(n.won)))), ' room', mean(all.map((n) => n.room)).toFixed(1),
      ' min', mean(all.map((n) => n.minutes)).toFixed(1), ' caught', mean(all.map((n) => n.caught)).toFixed(1), ' down', [0, 1].map((s) => share(mean(all.map((n) => n.down[s])))).join(),
      ' candles', mean(all.map((n) => n.candles)).toFixed(1), ' points', Math.round(mean(all.map((n) => n.points))));
  }
}
