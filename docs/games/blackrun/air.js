import { project } from './view.js';

// The snow in the air: what the sleds throw up, and what falls. Most says how much of it the device can draw.
export function createAir(most) {
  let puffs = [];
  let flakes = [];

  function puff(x, s, z, { count: many = 1, wild = 1, up = 1, large = 0.22, along = 0, isUnder = false } = {}) {
    for (let i = 0; i < many && puffs.length < most.puffs; i++) {
      const long = 0.35 + Math.random() * 0.45;
      puffs.push({ x: x + (Math.random() - 0.5) * 0.4, s: s + (Math.random() - 0.5) * 0.4, z, vx: (Math.random() - 0.5) * 3.4 * wild, vs: along + (Math.random() - 0.5) * 2 * wild, vz: (0.6 + Math.random() * 2.2) * up, large: large * (0.6 + Math.random() * 0.9), long, left: long, isUnder });
    }
  }

  function spray({ me }, dt) {
    const { sled } = me;
    if (sled.away || me.z > 0.05 || sled.v < 1.5) return;
    const carve = Math.min(1.6, Math.abs(sled.vx) / 4.5);
    if (Math.random() < dt * (sled.v * 1.8 + carve * 45)) {
      const side = carve > 0.4 ? -Math.sign(sled.vx) : Math.random() < 0.5 ? -1 : 1;
      puff(me.x + side * 0.8, me.s - 0.2, 0.05, { up: 0.6 + carve, large: 0.16 + carve * 0.12, wild: 0.6 + carve * 0.5, along: sled.v * 0.35, isUnder: true });
    }
    if (sled.tumble && Math.random() < dt * 60) puff(me.x, me.s, 0.3, { up: 1.2, large: 0.3 });
  }

  function blow(dt) {
    puffs = puffs.filter((one) => (one.left -= dt) > 0);
    for (const one of puffs) {
      one.x += one.vx * dt;
      one.s += one.vs * dt;
      one.z = Math.max(0, one.z + one.vz * dt);
      one.vz -= 5.5 * dt;
    }
  }

  function drawPuffs(ctx, view, image, isUnder) {
    for (const one of puffs) {
      if (one.isUnder !== isUnder) continue;
      const spot = project(view, one.x, one.s, one.z);
      const k = one.left / one.long;
      const r = one.large * spot.size * (1.9 - k * 0.8);
      ctx.globalAlpha = Math.min(1, k * 1.7);
      ctx.drawImage(image, spot.x - r, spot.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawFlakes(ctx, { wide, tall }, image, count, speed, dt, now) {
    for (const flake of flakes.slice(0, count)) {
      flake.y += (0.055 - speed * 0.03) * flake.far * dt * 2;
      flake.x += Math.sin(now / 900 + flake.wave) * 0.02 * dt;
      if (flake.y > 1.02) flake.y -= 1.04;
      if (flake.y < -0.02) flake.y += 1.04;
      const r = tall * 0.0052 * flake.far;
      ctx.globalAlpha = 0.75 * flake.far;
      ctx.drawImage(image, flake.x * wide - r, flake.y * tall - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  return {
    puff, spray, blow, drawPuffs, drawFlakes,
    settle() { puffs = []; },
    fall() { flakes = Array.from({ length: most.flakes }, () => ({ x: Math.random(), y: Math.random(), far: 0.35 + Math.random() * 0.65, wave: Math.random() * 7 })); },
  };
}
