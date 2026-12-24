import { isHit, isOnIce } from '../docs/games/blackrun/hill.js';
import { EDGE, Game } from '../docs/games/blackrun/logic.js';
import { mulberry32 } from '../docs/shared/rng.js';

// Made-up players. They see the hill ahead, make up their mind now and then, and their thumbs are slow and a little off.
export const PEOPLE = {
  keen: { sees: 2.6, every: 0.2, slow: 0.25, off: 0.25, dares: 1.5 },
  casual: { sees: 1.9, every: 0.4, slow: 0.4, off: 0.7, dares: 1.7 },
  shaky: { sees: 1.4, every: 0.6, slow: 0.55, off: 1.1, dares: 2 },
  always: { sees: 2.6, every: 0.2, slow: 0.25, off: 0.25, tuck: true },
  never: { sees: 2.6, every: 0.2, slow: 0.25, off: 0.25, tuck: false },
  reckless: { sees: 1.9, every: 0.4, slow: 0.4, off: 0.7, tuck: true },
  timid: { sees: 1.9, every: 0.4, slow: 0.4, off: 0.7, tuck: false },
};
const PACE = { true: 12.8, false: 9.4 };
const ACROSS = { true: 1.5, false: 8.5 };
const LOOK = 0.06;

export class Bot {
  constructor(game, seat, person, rng) {
    Object.assign(this, { game, seat, person, rng, clock: rng() * person.every, next: [], n: 0 });
  }

  // How long a sled can go to x and on before it hits something.
  freeFor(x, tuck) {
    const { things } = this.game.hill;
    const sled = this.game.state.sleds[this.seat];
    const close = things.filter((thing) => thing.s > sled.s - 6 && thing.s < sled.s + PACE[tuck] * this.person.sees + 6);
    let [at, s, v] = [sled.x, sled.s, sled.v];
    for (let t = 0; t < this.person.sees; t += LOOK) {
      v += (PACE[tuck] - v) * 0.95 * LOOK;
      s += v * LOOK;
      const most = (close.some((thing) => isOnIce(thing, at, s)) ? 2.2 : ACROSS[tuck]) * LOOK;
      at += Math.max(-most, Math.min(most, x - at));
      if (t > sled.air + sled.safe && close.some((thing) => isHit(thing, at, s, 0.15))) return t;
    }
    return this.person.sees;
  }

  choose() {
    const sled = this.game.state.sleds[this.seat];
    const styles = this.person.tuck === undefined ? [true, false] : [this.person.tuck];
    let best = null;
    for (const tuck of styles) {
      for (let x = -EDGE; x <= EDGE; x += 0.7) {
        const free = this.freeFor(x, tuck);
        const worth = free * 3 - Math.abs(x - sled.x) * 0.12 - Math.abs(x) * 0.02 + (tuck && free >= Math.min(this.person.dares ?? 0, this.person.sees) ? 1.2 : 0);
        if (!best || worth > best.worth) best = { x, tuck, worth };
      }
    }
    const wobble = (this.rng() + this.rng() - 1) * this.person.off;
    return { x: (best.x + wobble) / EDGE, tuck: best.tuck };
  }

  // Calls back with what the thumbs do, some time after it was decided.
  step(dt, clock, ride) {
    const { state } = this.game;
    const sled = state.sleds[this.seat];
    this.clock -= dt;
    if (state.phase === 'run' && sled.time === null && this.clock <= 0) {
      this.clock += this.person.every;
      this.next.push({ at: clock + this.person.slow, ...this.choose() });
    }
    while (this.next[0]?.at <= clock) {
      const { x, tuck } = this.next.shift();
      ride(this.seat, x, tuck);
    }
  }
}

const PLUSHIES = ['henry', 'peter', 'kenny', 'dino', 'pugly', 'brock', 'jasper', 'jeffrey'];
const FRAME = 1 / 30;

// Plays a whole match, and says how it went.
export function play(table, seed) {
  const rng = mulberry32(seed);
  const players = table.map((_, i) => `p${i}`);
  const game = new Game({ players, plushies: PLUSHIES.slice(0, table.length), rng, keepsake: null });
  const bots = table.map((name, seat) => new Bot(game, seat, PEOPLE[name], rng));
  const all = table.map(() => ({ falls: 0, brushes: 0, times: [], tucked: 0, on: 0 }));
  const [starts, won] = [[], []];
  let [clock, run, gap] = [0, -1, 0];
  game.tick(0, players);
  while (!game.over && clock < 600) {
    clock += FRAME;
    bots.forEach((bot) => bot.step(FRAME, clock, (seat, x, tuck) => game.act(players[seat], { do: 'ride', x, tuck, n: clock * 1000 })));
    game.tick(clock * 1000, players);
    const { state } = game;
    if (state.run !== run) {
      run = state.run;
      starts.push(state.sleds.map((sled) => sled.x));
    }
    const racing = state.phase === 'run' ? state.sleds.flatMap((sled, seat) => (sled.time === null ? [seat] : [])) : [];
    for (const seat of racing) {
      all[seat].on++;
      all[seat].tucked += state.sleds[seat].tuck;
    }
    const along = racing.map((seat) => state.sleds[seat].s);
    if (along.length > 1) gap = Math.max(gap, Math.max(...along) - Math.min(...along));
    for (const e of game.events.splice(0)) {
      if (e.type === 'crash') all[e.seat].falls++;
      else if (e.type === 'brush') all[e.seat].brushes++;
      else if (e.type === 'home') all[e.seat].times.push(state.sleds[e.seat].time);
      else if (e.type === 'home-all') won.push(state.sleds.map((sled) => sled.won));
    }
  }
  return { all, points: game.state.points, starts, won, minutes: clock / 60, gap, wins: game.result?.winners ?? [], players };
}
