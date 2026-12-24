import { nextLevel } from '../../shared/level.js';
import { pick } from '../../shared/rng.js';
import { GHOSTS, aim, choices, cornerOf, inCurtains, newGhost, walk } from './ghosts.js';
import { BACK, DEN, DIRS, DOOR, SNACK, STARTS, WIDE, createMaze, distances, isOpen, wrap } from './maze.js';
import { CANDLES, NIGHTS, ROOMS, SNACKS, rulesFor } from './nights.js';

const PACE = 5.6;
const STEP = 1 / 60;
const LONGEST_TICK = 0.25;
const CORNER = 0.45;
const TOUCH = 0.7;
const SAFE = 2.5;
const CALM = 4.5;
const SNACK_STAYS = 9;
const SNACK_AT = [0.65, 0.3];
const WAITS = { ready: 2.4, again: 1.6, lost: 2, cleared: 2.4 };
// The ghosts sulk in their corners and hunt by turns, in seconds. The last hunt has no end.
const MOODS = [5, 18, 5, 18, 4];
const SCARED = 0.55;
const FLYING = 2.4;
const DRAPED = 0.6;
const CRUMB = 1;
const DRINK = 2;
const POINTS = { crumb: 10, drink: 50, ghost: 200, candle: 1000 };

const isSide = (dir) => dir === 'left' || dir === 'right';
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Game {
  constructor({ players, rng, keepsake }) {
    this.players = players;
    this.rng = rng;
    this.last = keepsake ?? { best: 0, level: 0 };
    this.events = [];
    this.over = false;
    this.result = null;
    this.keepsake = null;
    this.state = {
      level: this.last.level,
      candles: CANDLES,
      paused: false,
      away: false,
      toys: players.map(() => ({ points: 0, heard: 0 })),
    };
    this.enter(0);
  }

  enter(room) {
    const maze = createMaze(this.rng);
    const food = [...maze.rows.join('')].map((c) => (c === '.' ? CRUMB : c === 'o' ? DRINK : 0));
    const left = food.filter(Boolean).length;
    Object.assign(this.state, { room, maze, food, left, served: left });
    this.line();
  }

  // Everyone back to where they start.
  line() {
    const { state } = this;
    const { ghosts } = rulesFor(state.level, state.room);
    state.toys.forEach((toy, seat) => Object.assign(toy, { ...STARTS[seat], dir: null, want: null, down: false, safe: 0 }));
    Object.assign(state, { ghosts: GHOSTS.slice(0, ghosts).map(newGhost), phase: 'ready', timer: WAITS.ready, hold: 0, brave: 0, chain: 0, calm: 0, mood: 0, moodLeft: MOODS[0], snack: 0 });
    this.toDoor = distances(state.maze, DOOR);
  }

  act(playerId, msg) {
    const { state } = this;
    const toy = state.toys[this.players.indexOf(playerId)];
    if (!toy) return;
    if (msg.do === 'pause') {
      state.paused = !state.paused;
      if (!state.paused) this.settleIn();
    }
    // The network may deliver directions twice or out of order, so only the newest counts.
    if (msg.do === 'go' && Object.hasOwn(DIRS, msg.dir) && msg.n > toy.heard) Object.assign(toy, { want: msg.dir, heard: msg.n });
  }

  settleIn() {
    if (this.state.phase === 'play') Object.assign(this.state, { phase: 'ready', timer: WAITS.again });
  }

  tick(now, everyoneHere = true) {
    const { state } = this;
    const seconds = Math.min(LONGEST_TICK, Math.max(0, now - (this.clock ?? now)) / 1000);
    this.clock = now;
    if (state.away === everyoneHere) {
      state.away = !everyoneHere;
      if (everyoneHere) this.settleIn();
    }
    if (state.paused || state.away) return;
    for (let left = seconds; left > 1e-6 && !this.over; left -= STEP) this.step(Math.min(left, STEP));
  }

  step(dt) {
    const { state } = this;
    if (state.phase === 'play') {
      if (state.hold > 0) state.hold -= dt;
      else this.play(dt);
      return;
    }
    state.timer -= dt;
    if (state.timer > 0) return;
    if (state.phase === 'ready') state.phase = 'play';
    else if (state.phase === 'lost') state.candles ? this.line() : this.finish(false);
    else if (state.room + 1 < ROOMS) this.enter(state.room + 1);
    else this.finish(true);
  }

  play(dt) {
    const { state } = this;
    this.runClocks(dt);
    state.toys.forEach((toy, seat) => {
      if (toy.down) return;
      this.run(toy, PACE * dt);
      this.eat(toy, seat);
    });
    if (state.phase !== 'play') return;
    state.ghosts.forEach((ghost) => this.haunt(ghost, dt));
    this.meet();
  }

  runClocks(dt) {
    const { state } = this;
    for (const toy of state.toys) toy.safe = Math.max(0, toy.safe - dt);
    state.snack = Math.max(0, state.snack - dt);
    state.calm = Math.max(0, state.calm - dt);
    if (state.brave > 0) {
      state.brave = Math.max(0, state.brave - dt);
      if (!state.brave) state.ghosts.forEach((ghost) => { ghost.scared = false; });
      return;
    }
    if (state.mood === MOODS.length) return;
    state.moodLeft -= dt;
    if (state.moodLeft > 0) return;
    state.mood++;
    state.moodLeft = MOODS[state.mood] ?? 0;
    this.turnRound();
  }

  // In the middle of a tile a ghost has just picked its way, and there may be a wall behind it.
  turnRound() {
    const inMiddle = ({ x, y }) => Number.isInteger(x) && Number.isInteger(y);
    for (const ghost of this.state.ghosts) if (ghost.state === 'roam' && !inMiddle(ghost)) ghost.dir = BACK[ghost.dir];
  }

  // A turn may be asked for long before the corner, or a moment after it.
  run(toy, length) {
    const { maze } = this.state;
    const [tx, ty] = [Math.round(toy.x), Math.round(toy.y)];
    const can = (dir) => Boolean(dir) && isOpen(maze, tx + DIRS[dir][0], ty + DIRS[dir][1]);
    if (toy.want !== toy.dir && can(toy.want)) {
      const off = Math.abs(isSide(toy.want) ? toy.y - ty : toy.x - tx);
      if (off <= CORNER) toy.dir = toy.want;
    }
    if (!toy.dir) return;
    const [along, across] = isSide(toy.dir) ? ['x', 'y'] : ['y', 'x'];
    const [middle, line] = along === 'x' ? [tx, ty] : [ty, tx];
    const way = DIRS[toy.dir][0] + DIRS[toy.dir][1];
    const next = toy[along] + way * length;
    toy[along] = can(toy.dir) || (middle - next) * way > 0 ? next : middle;
    const off = toy[across] - line;
    toy[across] = Math.abs(off) <= length ? line : toy[across] - Math.sign(off) * length;
    if (toy.x < -0.5) toy.x += WIDE;
    else if (toy.x >= WIDE - 0.5) toy.x -= WIDE;
  }

  eat(toy, seat) {
    const { state } = this;
    const at = Math.round(toy.y) * WIDE + wrap(Math.round(toy.x));
    const what = state.food[at];
    if (what) {
      state.food[at] = 0;
      state.left--;
      toy.points += what === DRINK ? POINTS.drink : POINTS.crumb;
      if (what === DRINK) this.drink(seat);
      if (SNACK_AT.some((share) => state.left === Math.floor(state.served * share))) state.snack = SNACK_STAYS;
      if (!state.left) this.end('cleared');
    }
    if (state.snack && apart(toy, SNACK) < TOUCH) {
      const { points } = SNACKS[state.room];
      state.snack = 0;
      toy.points += points;
      this.events.push({ type: 'snack', seat, points, ...SNACK });
    }
  }

  drink(seat) {
    const { state } = this;
    state.brave = rulesFor(state.level, state.room).brave;
    state.chain = 0;
    this.turnRound();
    for (const ghost of state.ghosts) ghost.scared = ghost.state === 'roam' || ghost.state === 'den' || ghost.state === 'out';
    this.events.push({ type: 'drink', seat });
  }

  targetOf(ghost) {
    const { toys, ghosts, calm, mood } = this.state;
    return calm || mood % 2 === 0 ? { ...cornerOf(ghost.id) } : aim(ghost, { toys, ghosts });
  }

  haunt(ghost, dt) {
    const { maze, level, room } = this.state;
    const pace = PACE * rulesFor(level, room).speed * (ghost.scared ? SCARED : 1) * (inCurtains(maze, ghost) ? DRAPED : 1);
    if (ghost.state === 'den') {
      ghost.wait -= dt;
      if (ghost.wait <= 0) ghost.state = 'out';
    } else if (ghost.state === 'out') this.leave(ghost, pace * 0.6 * dt);
    else if (ghost.state === 'in') {
      ghost.y = Math.min(DEN.y, ghost.y + pace * dt);
      if (ghost.y === DEN.y) Object.assign(ghost, { state: 'den', wait: 0.8, dir: 'up' });
    } else if (ghost.state === 'eyes') walk(ghost, PACE * FLYING * dt, () => this.wayHome(ghost));
    else walk(ghost, pace * dt, () => this.wayOn(ghost));
  }

  leave(ghost, length) {
    if (ghost.x !== DEN.x) ghost.x = Math.abs(ghost.x - DEN.x) <= length ? DEN.x : ghost.x + Math.sign(DEN.x - ghost.x) * length;
    else ghost.y = Math.max(DOOR.y, ghost.y - length);
    if (ghost.y === DOOR.y) Object.assign(ghost, { state: 'roam', dir: this.wayOn(ghost) });
  }

  wayOn(ghost) {
    const open = choices(this.state.maze, ghost);
    if (ghost.scared) return pick(open, this.rng);
    const target = this.targetOf(ghost);
    const far = (dir) => apart({ x: ghost.x + DIRS[dir][0], y: ghost.y + DIRS[dir][1] }, target);
    return open.reduce((best, dir) => (far(dir) < far(best) ? dir : best));
  }

  wayHome(ghost) {
    const far = (dir) => this.toDoor[(ghost.y + DIRS[dir][1]) * WIDE + wrap(ghost.x + DIRS[dir][0])];
    if (ghost.x === DOOR.x && ghost.y === DOOR.y) {
      ghost.state = 'in';
      return null;
    }
    const open = Object.keys(DIRS).filter((dir) => isOpen(this.state.maze, ghost.x + DIRS[dir][0], ghost.y + DIRS[dir][1]));
    return open.reduce((best, dir) => (far(dir) < far(best) ? dir : best));
  }

  meet() {
    const { state } = this;
    const [a, b] = state.toys;
    if (a.down !== b.down && apart(a, b) < TOUCH) {
      const asleep = a.down ? a : b;
      Object.assign(asleep, { down: false, safe: SAFE, want: null });
      this.events.push({ type: 'woke', seat: state.toys.indexOf(asleep) });
    }
    for (const ghost of state.ghosts) {
      if (ghost.state !== 'roam') continue;
      const seat = state.toys.findIndex((toy) => !toy.down && apart(toy, ghost) < TOUCH);
      if (seat < 0) continue;
      const toy = state.toys[seat];
      if (ghost.scared) this.boo(ghost, toy, seat);
      else if (!toy.safe) this.fright(ghost, toy, seat);
      if (state.phase !== 'play') return;
    }
  }

  boo(ghost, toy, seat) {
    const { state } = this;
    const points = POINTS.ghost * 2 ** state.chain++;
    toy.points += points;
    Object.assign(ghost, { state: 'eyes', scared: false });
    state.hold = 0.35;
    this.events.push({ type: 'boo', seat, points, x: ghost.x, y: ghost.y });
  }

  fright(ghost, toy, seat) {
    const { state } = this;
    Object.assign(toy, { down: true, dir: null, want: null });
    state.calm = CALM;
    state.hold = 0.5;
    this.events.push({ type: 'caught', seat, by: ghost.id });
    if (!state.toys.every((one) => one.down)) return;
    state.candles--;
    this.end('lost');
  }

  end(phase) {
    Object.assign(this.state, { phase, timer: WAITS[phase] });
    this.events.push({ type: phase });
  }

  finish(won) {
    const { state, last } = this;
    if (won) state.toys.forEach((toy) => { toy.points += (state.candles * POINTS.candle) / 2; });
    const total = this.total();
    const isBest = last.best > 0 && total > last.best;
    this.over = true;
    this.result = {
      winners: won ? this.players : [],
      title: won ? 'Not a crumb left' : 'Lights out',
      note: `${total.toLocaleString('en-GB')} points${isBest ? ' · New best' : ''}`,
    };
    this.keepsake = { best: Math.max(last.best, total), level: nextLevel(state.level, won, NIGHTS.length - 1) };
  }

  total() {
    return this.state.toys.reduce((sum, toy) => sum + toy.points, 0);
  }

  // Goes to the phones over the network, so it holds only what changes now and then. The TV reads the rest directly.
  publicState() {
    const { phase, level, room, candles, paused, away, toys, brave } = this.state;
    return { phase, level, room, candles, paused, away, down: toys.map((toy) => toy.down), brave: brave > 0 };
  }

  privateState() {
    return {};
  }

  save() {
    const { players, last, state, over, result, keepsake } = this;
    return { players, last, state, over, result, keepsake };
  }

  static load({ players, last, state, over, result, keepsake }, { rng }) {
    const game = new Game({ players, rng, keepsake: last });
    Object.assign(game, { state, over, result, keepsake });
    game.toDoor = distances(state.maze, DOOR);
    return game;
  }
}
