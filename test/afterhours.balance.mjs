// How hard the nights of After Hours are for made-up companies.
// Usage: node tools/guard.mjs node test/afterhours.balance.mjs [nights per line] [players]
import { Game } from '../docs/games/afterhours/logic.js';
import { NIGHTS } from '../docs/games/afterhours/nights.js';
import { mulberry32 } from '../docs/shared/rng.js';
import { Bot, PEOPLE } from './afterhours.bots.js';

const MANY = Number(process.argv[2] ?? 60);
const COUNT = Number(process.argv[3] ?? 2);
const TABLES = [['keen'], ['keen', 'casual'], ['casual'], ['keen', 'shaky'], ['shaky']];
const FRAME = 1 / 30;
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

function night(level, table, seed) {
  const rng = mulberry32(seed);
  const players = Array.from({ length: COUNT }, (_, i) => `p${i}`);
  const game = new Game({ players, rng, keepsake: { best: {}, level } });
  const bots = players.map((_, seat) => new Bot(game, seat, PEOPLE[table[seat % table.length]], rng));
  let [clock, caught, down] = [0, 0, 0];
  game.tick(0, players);
  while (!game.over && clock < 3600) {
    clock += FRAME;
    bots.forEach((bot) => bot.step(FRAME));
    game.tick(clock * 1000, players);
    down += (game.state.toys.filter((toy) => toy.down).length / COUNT) * FRAME;
    caught += game.events.splice(0).filter((e) => e.type === 'caught').length;
  }
  return { won: Number(game.result?.winners.length > 0), room: game.state.room + 1, minutes: clock / 60, caught: caught / COUNT, down: down / clock, points: game.total(), candles: game.state.candles };
}

for (const table of TABLES) {
  for (let level = 0; level < NIGHTS.length; level++) {
    const all = Array.from({ length: MANY }, (_, i) => night(level, table, 1000 * level + i));
    const of = (what) => mean(all.map((n) => n[what]));
    const share = (what) => `${Math.round(of(what) * 100)}%`.padStart(4);
    console.log(`${COUNT} players, ${table.join(' + ')}`.padEnd(26), `night ${level + 1}`, 'won', share('won'), ' room', of('room').toFixed(1), ' min', of('minutes').toFixed(1),
      ' caught each', of('caught').toFixed(1), ' down', share('down'), ' candles', of('candles').toFixed(1), ' points', Math.round(of('points')));
  }
}
