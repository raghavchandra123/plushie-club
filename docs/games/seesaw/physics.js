// How the seesaw moves. Lengths are in rem and heights go up. A positive angle means that the right side is down.
export const MAX_TILT = 0.215;
export const SAFE_TILT = 0.965 * MAX_TILT;
const AT_LIMIT = 0.92 * MAX_TILT;
const BEYOND = 2.7 * MAX_TILT;
const STEP = 1 / 240;
const GRAVITY = 62;
const PULL = 13;
const FALL_PULL = 30;
const MOST_HOP = 24;
const LOOSE_DRAG = 1.5;
const MOST_OVERSHOOT = 0.42;

// The beam at rest: in proportion to the lean, and just off the ground at the limit.
export const tiltFor = (lean) => (Math.abs(lean) > 1 + 1e-6 ? Math.sign(lean) * BEYOND : lean * AT_LIMIT);

// Enough drag to go past the goal by this share of the way, and no more.
function dragFor(share) {
  const bend = Math.log(Math.max(share, 1e-4));
  return 2 * Math.sqrt(PULL) * (-bend / Math.hypot(Math.PI, bend));
}

export class Seesaw {
  constructor() {
    Object.assign(this, { angle: 0, spin: 0, goal: 0, held: true, drag: LOOSE_DRAG, loads: [], spare: 0 });
  }

  // x is where it sits, h how far above the beam, drop how high it falls from.
  add({ x, h = 0, drop = 0 }) {
    const load = { x, h, y: this.surface(x) + h + drop, rise: 0, lift: drop, squash: 0, squashSpeed: 0, landed: drop === 0 };
    this.loads.push(load);
    return load;
  }

  surface(x) { return -Math.sin(this.angle) * x; }

  hold() {
    this.held = true;
    this.goal = this.angle;
  }

  // Lets the beam swing to where this lean takes it. A safe one never comes near the ground on the way.
  swing(lean) {
    this.held = false;
    this.goal = tiltFor(lean);
    const way = this.goal - this.angle;
    const room = SAFE_TILT - Math.sign(way) * this.goal;
    this.drag = dragFor(Math.min(MOST_OVERSHOOT, (0.7 * room) / Math.max(Math.abs(way), 1e-6)));
  }

  step(seconds) {
    const seen = [];
    for (this.spare += seconds; this.spare >= STEP; this.spare -= STEP) this.tick(seen);
    return seen;
  }

  tick(seen) {
    const [pull, drag] = this.held ? [900, 34] : Math.abs(this.goal) > MAX_TILT ? [FALL_PULL, LOOSE_DRAG] : [PULL, this.drag];
    this.spin += (pull * (this.goal - this.angle) - drag * this.spin) * STEP;
    this.angle += this.spin * STEP;
    const most = Math.abs(this.goal) > MAX_TILT ? MAX_TILT : SAFE_TILT;
    if (Math.abs(this.angle) > most) {
      const side = Math.sign(this.angle);
      const speed = Math.abs(this.spin);
      if (most === MAX_TILT && speed > 0.25) seen.push({ type: 'slam', side, speed });
      this.angle = side * most;
      this.spin = most === MAX_TILT && speed > 0.12 ? this.spin * -0.26 : 0;
    }
    for (const load of this.loads) this.move(load, seen);
  }

  move(load, seen) {
    load.squashSpeed += (-420 * load.squash - 17 * load.squashSpeed) * STEP;
    load.squash += load.squashSpeed * STEP;
    const seat = this.surface(load.x) + load.h;
    const seatRise = -Math.cos(this.angle) * this.spin * load.x;
    load.rise -= GRAVITY * STEP;
    load.y += load.rise * STEP;
    if (load.y <= seat) {
      const hit = seatRise - load.rise;
      load.y = seat;
      load.rise = Math.min(MOST_HOP, seatRise + (hit > 7 ? hit * 0.2 : 0));
      if (hit > 4) load.squashSpeed += Math.min(hit, 40) * 0.1;
      if (!load.landed) {
        load.landed = true;
        seen.push({ type: 'landed', load, hit });
        this.spin += Math.sign(load.x) * 0.3;
      }
    }
    load.lift = load.y - seat;
  }
}

// Something that has come off the beam: it flies outwards, turns over, bounces, and lies down on the table behind it.
// x and up are where its middle is.
export class Loose {
  constructor({ x, up, wide, tall, side, i, turn = 0 }) {
    const odd = ((i * 7) % 5) / 4;
    Object.assign(this, { x, up, wide, tall, turn, spare: 0, floor: 0.4 + ((i * 2) % 3) * 0.7, speed: side * (7 + odd * 9), rise: 9 + ((i * 3) % 4) * 2.5, spin: 0 });
    this.lies = side * (Math.PI / 2) * (tall > wide * 1.15 || i % 2 ? 1 : 2) + (odd - 0.5) * 0.14;
    this.most = 29 - Math.max(wide, tall) / 2;
  }

  // From its middle to its lowest point, the way it is turned.
  reach() { return (Math.abs(Math.cos(this.turn)) * this.tall + Math.abs(Math.sin(this.turn)) * this.wide) / 2; }

  step(seconds) {
    for (this.spare += seconds; this.spare >= STEP; this.spare -= STEP) this.tick();
  }

  tick() {
    this.rise -= GRAVITY * STEP;
    this.up += this.rise * STEP;
    this.x += this.speed * STEP;
    if (Math.abs(this.x) > this.most) {
      this.x = Math.sign(this.x) * this.most;
      this.speed *= -0.3;
    }
    this.spin += (26 * (this.lies - this.turn) - 6.5 * this.spin) * STEP;
    this.turn += this.spin * STEP;
    const rest = this.floor + this.reach();
    if (this.up > rest) return;
    this.up = rest;
    this.rise = this.rise < -9 ? this.rise * -0.32 : 0;
    this.speed *= Math.exp(-5 * STEP);
  }
}
