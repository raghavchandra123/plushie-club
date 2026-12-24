// How made-up companies fare on the Black Run: does it pay to tuck, how often do they fall, is every start as good.
// Usage: node tools/guard.mjs node test/blackrun.balance.mjs [matches per line] [which lines, like 0,1]
import { play } from './blackrun.bots.js';

const MANY = Number(process.argv[2] ?? 40);
const TABLES = [
  ['keen', 'always', 'never'], ['casual', 'reckless', 'timid'], ['keen', 'casual'], ['keen', 'always'], ['casual', 'casual'], ['casual', 'shaky', 'casual', 'shaky'],
  Array.from({ length: 8 }, (_, i) => (i % 2 ? 'casual' : 'keen')), Array(8).fill('casual'),
];
const WHICH = process.argv[3]?.split(',').map(Number) ?? TABLES.map((_, i) => i);
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

for (const table of WHICH.map((i) => TABLES[i])) {
  const matches = Array.from({ length: MANY }, (_, i) => play(table, 500 + i));
  console.log(`\n${table.length} players, ${mean(matches.map((m) => m.minutes)).toFixed(1)} minutes, widest gap ${mean(matches.map((m) => m.gap)).toFixed(0)} (at most ${Math.max(...matches.map((m) => m.gap)).toFixed(0)})`);
  const people = [...new Set(table)];
  for (const name of people) {
    const seats = table.flatMap((one, seat) => (one === name ? [seat] : []));
    const of = (what) => mean(matches.flatMap((m) => seats.map((seat) => what(m, seat))));
    console.log(`  ${name.padEnd(9)}`, 'run', of((m, seat) => mean(m.all[seat].times)).toFixed(1), 's  falls a run', (of((m, seat) => m.all[seat].falls) / 3).toFixed(2), ' brushes', (of((m, seat) => m.all[seat].brushes) / 3).toFixed(2),
      ' tucked', `${Math.round(of((m, seat) => m.all[seat].tucked / m.all[seat].on) * 100)}%`, ' points', of((m, seat) => m.points[seat]).toFixed(1), ' wins', `${Math.round(of((m, seat) => Number(m.wins.includes(m.players[seat]))) * 100)}%`);
  }
}

const starts = {};
for (const match of Array.from({ length: MANY }, (_, i) => play(Array(8).fill('casual'), 9000 + i))) {
  match.starts.forEach((xs, run) => xs.forEach((x, seat) => { (starts[Math.round(x)] ??= []).push(match.won[run][seat]); }));
}
console.log('\npoints a run by where eight of a kind start:', Object.entries(starts).sort(([a], [b]) => a - b).map(([x, won]) => `${x}: ${mean(won).toFixed(1)}`).join('  '));
