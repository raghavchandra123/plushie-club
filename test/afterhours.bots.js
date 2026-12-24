import { DIRS, WIDE, distances, isOpen, wrap } from '../docs/games/afterhours/maze.js';

// Made-up players, to see how hard the nights are. think: seconds between decisions. sight: how many tiles away
// they notice a ghost. slip: how often they do something silly.
export const PEOPLE = {
  keen: { think: 0.22, sight: 9, slip: 0.04 },
  casual: { think: 0.4, sight: 6, slip: 0.1 },
  shaky: { think: 0.6, sight: 4, slip: 0.2 },
};

const tileOf = ({ x, y }) => ({ x: wrap(Math.round(x)), y: Math.round(y) });
const at = ({ x, y }) => y * WIDE + x;

export class Bot {
  constructor(game, seat, person, rng) {
    Object.assign(this, { game, seat, person, rng, next: 0, n: 0 });
  }

  step(seconds) {
    this.next -= seconds;
    if (this.next > 0) return;
    this.next = this.person.think * (0.7 + this.rng() * 0.6);
    const dir = this.choose();
    if (dir) this.game.act(this.game.players[this.seat], { do: 'go', dir, n: this.n = Math.max(this.n + 1, Math.round(this.game.clock ?? 0)) });
  }

  choose() {
    const { state } = this.game;
    const me = state.toys[this.seat];
    if (me.down || state.phase !== 'play') return null;
    const here = tileOf(me);
    const ways = Object.keys(DIRS).filter((d) => isOpen(state.maze, here.x + DIRS[d][0], here.y + DIRS[d][1]));
    if (this.rng() < this.person.slip) return ways[Math.floor(this.rng() * ways.length)];
    const threats = state.ghosts.filter((g) => g.state === 'roam' && !g.scared).map((g) => distances(state.maze, tileOf(g))).filter((far) => far[at(here)] <= this.person.sight);
    const goals = this.goals(state);
    const safe = (i, steps) => threats.every((far) => far[i] > steps + 1);
    const way = this.search(state.maze, here, goals, safe);
    if (way) return way;
    const danger = (d) => Math.min(99, ...threats.map((far) => far[at({ x: wrap(here.x + DIRS[d][0]), y: here.y + DIRS[d][1] })]));
    return threats.length ? ways.reduce((best, d) => (danger(d) > danger(best) ? d : best)) : ways[0];
  }

  goals(state) {
    const asleep = state.toys.filter((toy) => toy.down);
    if (asleep.length) return new Set(asleep.map((toy) => at(tileOf(toy))));
    const prey = state.brave > 1.5 ? state.ghosts.filter((g) => g.scared && g.state === 'roam').map((g) => at(tileOf(g))) : [];
    const food = state.food.flatMap((what, i) => (what ? [i] : []));
    return new Set([...prey, ...food]);
  }

  search(maze, from, goals, safe) {
    const seen = new Set([at(from)]);
    let edge = [{ ...from, first: null }];
    for (let steps = 1; edge.length; steps++) {
      const next = [];
      for (const { x, y, first } of edge) {
        for (const [dir, [dx, dy]] of Object.entries(DIRS)) {
          const tile = { x: wrap(x + dx), y: y + dy };
          if (!isOpen(maze, tile.x, tile.y) || seen.has(at(tile)) || !safe(at(tile), steps)) continue;
          seen.add(at(tile));
          if (goals.has(at(tile))) return first ?? dir;
          next.push({ ...tile, first: first ?? dir });
        }
      }
      edge = next;
    }
    return null;
  }
}
