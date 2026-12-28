import { nextLevel } from '../../shared/level.js';
import { mulberry32, pick } from '../../shared/rng.js';
import { CORNERS, aim, choices, inCurtains, newGhosts, walk } from './ghosts.js';
import { pack, unpack } from './glimpse.js';
import { BACK, DEN, DIRS, DOOR, DRINK, SNACK, STARTS, TALL, WIDE, createMaze, distances, isOpen, platesOf, wrap } from './maze.js';
import { CANDLES, NIGHTS, ROOMS, SNACKS, rulesFor } from './nights.js';

export const PACE = 5.6;
const STEP = 1 / 60;
const LONGEST_TICK = 0.25;
const CORNER = 0.45;
// A swipe takes a while to arrive. So late, in milliseconds, it still turns at the corner that was meant.
const LATE = 330;
// One that its phone has shown already may be later still.
const LATEST = 800;
const TOUCH = 0.7;
export const SAFE = 2.5;
const CALM = 4.5;
const SNACK_STAYS = 9;
const SNACK_AT = [0.65, 0.3];
const WAITS = { ready: 2.4, again: 1.6, lost: 2, cleared: 2.4 };
// The ghosts sulk in their corners and hunt by turns, in seconds. The last hunt has no end.
const MOODS = [5, 18, 5, 18, 4];
const SCARED = 0.55;
export const FLYING = 2.4;
const DRAPED = 0.6;
const COMPANY = 2;
const POINTS = { crumb: 10, drink: 50, ghost: 200, candle: 1000 };
const LONGEST_CHAIN = 3;
// Milliseconds that an end may move before the phones hear of it.
const DRIFT = 120;

const isSide = (dir) => dir === 'left' || dir === 'right';
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Game {
  constructor({ players, rng, keepsake }) {
    this.players = players;
    this.rng = rng;
    this.last = keepsake ?? { best: {}, level: 0 };
    this.events = [];
    this.over = false;
    this.result = null;
    this.keepsake = null;
    this.ends = {};
    // On a phone that follows the game of another one: the seat of its owner.
    this.mine = null;
    this.state = {
      level: this.last.level,
      candles: CANDLES,
      paused: false,
      alone: false,
      bonus: 0,
      toys: players.map(() => ({ points: 0, heard: 0, away: false })),
    };
    this.enter(0);
  }

  enter(room) {
    Object.assign(this.state, { room, maze: createMaze(this.rng, this.players.length), helping: 0 });
    this.serve();
    this.line();
  }

  serve() {
    const food = platesOf(this.state.maze);
    const left = food.filter(Boolean).length;
    Object.assign(this.state, { food, left, served: left });
  }

  get rules() {
    const { level, room } = this.state;
    return rulesFor(level, room, this.players.length);
  }

  // Everyone back to where they start.
  line() {
    const { state } = this;
    state.toys.forEach((toy, seat) => Object.assign(toy, { ...STARTS[seat], dir: null, want: null, down: false, safe: 0 }));
    Object.assign(state, { ghosts: newGhosts(this.rules.ghosts), phase: 'ready', timer: WAITS.ready, hold: 0, brave: 0, chain: 0, calm: 0, mood: 0, moodLeft: MOODS[0], snack: 0 });
    this.toDoor = distances(state.maze, DOOR);
    this.trails = state.toys.map(() => []);
  }

  act(playerId, msg) {
    const { state } = this;
    const seat = this.players.indexOf(playerId);
    const toy = state.toys[seat];
    if (!toy) return;
    if (msg.do === 'pause') {
      state.paused = !state.paused;
      if (!state.paused) this.settleIn();
    }
    // The network may deliver directions twice or out of order, so only the newest counts.
    if (msg.do !== 'go' || !Object.hasOwn(DIRS, msg.dir) || !(msg.n > toy.heard)) return;
    Object.assign(toy, { want: msg.dir, heard: msg.n });
    if (msg.n < this.clock && state.phase === 'play' && !toy.down && !toy.away) this.goBack(toy, seat, msg);
  }

  // The plushie has run on while the swipe was on its way. It goes back to where it was when the swipe was made, and
  // is as far along as it would have been by now. On the TV everybody has seen it run on, so that only a corner counts.
  goBack(toy, seat, { dir, n, shown }) {
    if (!shown && (!toy.dir || isSide(dir) === isSide(toy.dir))) return;
    const trail = this.trails[seat];
    if (!trail.length) return;
    const since = Math.max(n, this.clock - (shown ? LATEST : LATE), trail[0].n);
    const at = trail.findLastIndex((step) => step.n <= since);
    const { x, y, dir: way, want, ...first } = trail[at];
    const again = { ...toy, x, y, dir: way, want };
    this.trails[seat] = trail.slice(0, at);
    const before = Math.min(first.dt, (since - first.n) / 1000);
    if (before > 0) this.move(again, seat, before, first.n);
    again.want = dir;
    const steps = [{ n: since, dt: first.dt - before }, ...trail.slice(at + 1)];
    for (const step of steps) if (this.state.phase === 'play') this.move(again, seat, step.dt, step.n);
    if (shown || again.dir === dir) Object.assign(toy, again);
    else this.trails[seat] = trail;
  }

  settleIn() {
    if (this.state.phase === 'play') Object.assign(this.state, { phase: 'ready', timer: WAITS.again });
  }

  // Fewer than two people is no company, so then everything waits. Otherwise the game goes on without whoever is gone.
  roll(here) {
    const { state } = this;
    state.toys.forEach((toy, seat) => {
      const away = !here.includes(this.players[seat]);
      if (toy.away && !away) Object.assign(toy, { down: false, safe: SAFE });
      toy.away = away;
    });
    const alone = here.length < COMPANY;
    if (state.alone && !alone) this.settleIn();
    state.alone = alone;
  }

  tick(now, here) {
    const { state } = this;
    const seconds = Math.min(LONGEST_TICK, Math.max(0, now - (this.clock ?? now)) / 1000);
    this.clock = now;
    this.roll(here);
    if (state.paused || state.alone) return;
    for (let left = seconds; left > 1e-6 && !this.over; left -= STEP) this.step(Math.min(left, STEP), now - left * 1000);
  }

  step(dt, n) {
    const { state } = this;
    if (state.phase === 'play') {
      if (state.hold > 0) state.hold -= dt;
      else this.play(dt, n);
      return;
    }
    state.timer -= dt;
    if (state.timer > 0) return;
    if (state.phase === 'ready') state.phase = 'play';
    else if (state.phase === 'lost') state.candles ? this.line() : this.finish(false);
    else if (state.room + 1 === ROOMS) this.finish(true);
    // What the next room is like is up to the host.
    else if (this.mine === null) this.enter(state.room + 1);
  }

  play(dt, n) {
    const { state } = this;
    this.runClocks(dt);
    state.toys.forEach((toy, seat) => {
      if (toy.down || toy.away) this.trails[seat] = [];
      else this.move(toy, seat, dt, n);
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

  // Where it was and what it was up to stays known for a while, for swipes that arrive late.
  move(toy, seat, dt, n) {
    const { x, y, dir, want } = toy;
    const trail = this.trails[seat];
    trail.push({ n, dt, x, y, dir, want });
    while (trail[0].n < n - LATEST) trail.shift();
    this.run(toy, PACE * dt);
    this.eat(toy, seat);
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

  // On a phone that follows, somebody else may have turned away by now without its knowing. So of whatever changes the
  // game for everybody, only what its owner does is certain. The rest waits for word from the host.
  isCertain(seat) {
    return this.mine === null || this.mine === seat;
  }

  eat(toy, seat) {
    const { state } = this;
    const at = Math.round(toy.y) * WIDE + wrap(Math.round(toy.x));
    const what = state.food[at];
    if (what && (this.isCertain(seat) || (what !== DRINK && state.left > 1))) {
      state.food[at] = 0;
      state.left--;
      toy.points += what === DRINK ? POINTS.drink : POINTS.crumb;
      if (what === DRINK) this.drink(seat);
      if (SNACK_AT.some((share) => state.left === Math.floor(state.served * share))) state.snack = SNACK_STAYS;
      if (!state.left) this.wipe();
    }
    if (state.snack && this.isCertain(seat) && apart(toy, SNACK) < TOUCH) {
      const { points } = SNACKS[state.room];
      state.snack = 0;
      toy.points += points;
      this.events.push({ type: 'snack', seat, points, ...SNACK });
    }
  }

  // The plates are empty: another helping, or the room is done.
  wipe() {
    const { state } = this;
    state.helping++;
    if (state.helping === this.rules.helpings) return this.end('cleared');
    this.serve();
    this.events.push({ type: 'helping' });
  }

  drink(seat) {
    const { state } = this;
    state.brave = this.rules.brave;
    state.chain = 0;
    this.turnRound();
    for (const ghost of state.ghosts) ghost.scared = ghost.state === 'roam' || ghost.state === 'den' || ghost.state === 'out';
    this.events.push({ type: 'drink', seat });
  }

  targetOf(ghost) {
    const { toys, ghosts, calm, mood } = this.state;
    return calm || mood % 2 === 0 ? { ...CORNERS[ghost.kind] } : aim(ghost, { toys, ghosts });
  }

  haunt(ghost, dt) {
    const { maze } = this.state;
    const pace = PACE * this.rules.speed * (ghost.scared ? SCARED : 1) * (inCurtains(maze, ghost) ? DRAPED : 1);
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
    if (ghost.scared) return pick(open, this.luckOf(ghost));
    const target = this.targetOf(ghost);
    const far = (dir) => apart({ x: ghost.x + DIRS[dir][0], y: ghost.y + DIRS[dir][1] }, target);
    return open.reduce((best, dir) => (far(dir) < far(best) ? dir : best));
  }

  // It looks like chance, but comes out the same on every phone.
  luckOf({ id, x, y }) {
    return mulberry32(((id * WIDE + x) * TALL + y) * 64 + Math.ceil(this.state.brave));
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
    const isUp = (toy) => !toy.down && !toy.away;
    state.toys.forEach((toy, seat) => {
      if (!toy.down || toy.away || !state.toys.some((other, i) => isUp(other) && this.isCertain(i) && apart(toy, other) < TOUCH)) return;
      Object.assign(toy, { down: false, safe: SAFE, want: null });
      this.events.push({ type: 'woke', seat });
    });
    for (const ghost of state.ghosts) {
      if (ghost.state !== 'roam') continue;
      const seat = state.toys.findIndex((toy, i) => isUp(toy) && this.isCertain(i) && apart(toy, ghost) < TOUCH);
      if (seat < 0) continue;
      const toy = state.toys[seat];
      if (ghost.scared) this.boo(ghost, toy, seat);
      else if (!toy.safe) this.fright(ghost, toy, seat);
      if (state.phase !== 'play') return;
    }
  }

  boo(ghost, toy, seat) {
    const { state } = this;
    const points = POINTS.ghost * 2 ** Math.min(LONGEST_CHAIN, state.chain++);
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
    this.events.push({ type: 'caught', seat, by: ghost.kind });
    const here = state.toys.filter((one) => !one.away);
    if (here.filter((one) => one.down).length * 2 <= here.length) return;
    state.candles--;
    this.end('lost');
  }

  end(phase) {
    Object.assign(this.state, { phase, timer: WAITS[phase] });
    this.events.push({ type: phase });
  }

  finish(won) {
    const { state, last } = this;
    if (won) state.bonus = state.candles * POINTS.candle;
    const total = this.total();
    // A larger company eats more, so every size of company has a best of its own.
    const size = this.players.length;
    const before = last.best[size] ?? 0;
    const isBest = before > 0 && total > before;
    this.over = true;
    this.result = {
      winners: won ? this.players : [],
      title: won ? 'Not a crumb left' : 'Lights out',
      note: `${total.toLocaleString('en-GB')} points${isBest ? ' · New best' : ''}`,
    };
    this.keepsake = { best: { ...last.best, [size]: Math.max(before, total) }, level: nextLevel(state.level, won, NIGHTS.length - 1) };
  }

  total() {
    return this.state.toys.reduce((sum, toy) => sum + toy.points, this.state.bonus);
  }

  // How long something lasts, out of how many seconds. While the game runs that is a moment on the clock, which stays the same.
  span(name, seconds, all) {
    if (!seconds) {
      delete this.ends[name];
      return null;
    }
    const { phase, paused, alone, hold } = this.state;
    if (phase !== 'play' || paused || alone) return { left: Math.round(seconds * 1000), all };
    const ends = Math.round(this.clock + (seconds + Math.max(0, hold)) * 1000);
    if (!(Math.abs(ends - this.ends[name]) <= DRIFT)) this.ends[name] = ends;
    return { ends: this.ends[name], all };
  }

  // Goes to the phones over the network, so it holds only what changes now and then. The TV reads the rest directly.
  publicState() {
    const { phase, level, room, candles, paused, alone, toys, brave } = this.state;
    return {
      phase, level, room, candles, paused, alone,
      down: toys.map((toy) => toy.down),
      away: toys.map((toy) => toy.away),
      brave: this.span('brave', brave, this.rules.brave),
      safe: toys.map((toy, seat) => this.span(`safe${seat}`, toy.safe, SAFE)),
      eaten: this.over ? toys.map((toy) => toy.points) : null,
    };
  }

  // For phones that show the game themselves: what they need to go on from this moment on their own.
  glimpse() {
    return pack(this.state, this.clock);
  }

  take(glimpse, at) {
    const { maze, toys } = this.state;
    // The trails have to reach up to that moment.
    if (this.clock < at) this.tick(at, this.players.filter((_, seat) => !toys[seat].away));
    Object.assign(this.state, unpack(glimpse, at, this.state));
    Object.assign(this, { clock: at, over: false, trails: this.trails.map((trail) => trail.filter(({ n }) => n < at)) });
    if (maze !== this.state.maze) this.toDoor = distances(this.state.maze, DOOR);
  }

  // Whoever asks is the one that this phone belongs to.
  heard(playerId) {
    this.mine = this.players.indexOf(playerId);
    return this.state.toys[this.mine].heard;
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
