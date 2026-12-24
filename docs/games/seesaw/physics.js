// How the seesaw moves. Lengths are in rem and heights go up. A positive angle means the right side is down.
export const MAX_TILT = 0.305;
export const SEAT = 16;
const STEP = 1 / 240;
const GRAVITY = 62;
const HEAP_WIDE = 13.8;
const HEAP_TALL = 14.2;

// The resting angle when one side is so many times heavier than it should be. Past 2.5 times it lies on the ground.
export function tiltFor(ratio) {
  const off = Math.abs(Math.log(ratio));
  const [near, far] = [Math.log(1.25), Math.log(2.5)];
  const share = off <= near + 1e-9 ? 0.06 * (off / near) : off < far ? 0.4 + 0.45 * ((off - near) / (far - near)) : 1.5;
  return Math.sign(ratio - 1) * share * MAX_TILT;
}

// Places for a pile of things shaped like this one: the biggest size that fits, in untidy rows that get shorter as they go up.
export function heap(count, { wide, tall }) {
  for (let size = 6.4 / Math.max(wide, tall); ; size *= 0.98) {
    const box = { wide: wide * size, tall: tall * size };
    const across = Math.floor((HEAP_WIDE - box.wide) / (box.wide * 0.74)) + 1;
    const spots = [];
    let row = 0;
    for (let room = across; spots.length < count && room > 0; room = Math.round(across - ++row * 0.6)) {
      const n = Math.min(count - spots.length, room);
      for (let i = 0; i < n; i++) {
        const nudge = row ? (((spots.length * 7) % 5) - 2) * 0.05 : 0;
        spots.push({ x: (i - (n - 1) / 2 + nudge) * box.wide * 0.74, h: row * box.tall * 0.64 });
      }
    }
    if (spots.length === count && spots.at(-1).h + box.tall <= HEAP_TALL) return { box, spots };
  }
}

export class Seesaw {
  constructor() {
    Object.assign(this, { angle: 0, spin: 0, goal: 0, pinned: true, loads: [], spare: 0 });
  }

  // x is where it sits, h how far above the plank (for a pile), drop how high it falls from.
  add({ x, h = 0, drop = 0 }) {
    const load = { x, h, y: this.surface(x) + h + drop, rise: 0, lift: drop, slide: 0, slideSpeed: 0, squash: 0, squashSpeed: 0, landed: false };
    this.loads.push(load);
    return load;
  }

  surface(x) { return -Math.sin(this.angle) * x; }

  release(goal) {
    this.pinned = false;
    this.goal = goal;
  }

  step(seconds) {
    const seen = [];
    for (this.spare += seconds; this.spare >= STEP; this.spare -= STEP) this.tick(seen);
    return seen;
  }

  tick(seen) {
    const [pull, drag] = this.pinned ? [900, 34] : [13, 1.5];
    this.spin += (pull * (this.goal - this.angle) - drag * this.spin) * STEP;
    this.angle += this.spin * STEP;
    if (Math.abs(this.angle) > MAX_TILT) {
      const side = Math.sign(this.angle);
      const speed = Math.abs(this.spin);
      if (speed > 0.25) seen.push({ type: 'thump', side, speed });
      this.angle = side * MAX_TILT;
      this.spin = speed > 0.12 ? this.spin * -0.26 : 0;
    }
    for (const load of this.loads) this.move(load, seen);
  }

  move(load, seen) {
    load.slideSpeed += (55 * (Math.sin(this.angle) * 3.2 - load.slide) - 9 * load.slideSpeed) * STEP;
    load.slide += load.slideSpeed * STEP;
    load.squashSpeed += (-420 * load.squash - 17 * load.squashSpeed) * STEP;
    load.squash += load.squashSpeed * STEP;

    const seat = this.surface(load.x) + load.h;
    const seatRise = -Math.cos(this.angle) * this.spin * load.x;
    load.rise -= GRAVITY * STEP;
    load.y += load.rise * STEP;
    if (load.y <= seat) {
      const hit = seatRise - load.rise;
      load.y = seat;
      load.rise = seatRise + (hit > 7 ? hit * 0.27 : 0);
      if (hit > 4) load.squashSpeed += Math.min(hit, 40) * 0.13;
      if (!load.landed) {
        load.landed = true;
        seen.push({ type: 'landed', load, hit });
        this.spin += Math.sign(load.x) * (this.pinned ? 0.25 : 0.02);
      }
    }
    load.lift = load.y - seat;
  }
}
