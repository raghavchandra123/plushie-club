import { LENGTH, RAMP } from './hill.js';
import { AIR_S, SAFE_S, TUMBLE_S } from './logic.js';
import { RAMP_HIGH, RAMP_LONG, drawFlat } from './scenery.js';
import { sheet } from './snow.js';
import { project } from './view.js';

// How large a sled and its rider are drawn, next to everything else.
const LARGE = 1.42;
const SEAT_HIGH = 0.4;
// The pictures of the plushies are so high, in the units of the sled, and sit on this line of it.
const TOY = { tall: 2.31, wide: 2.1, foot: 0.9416 };
const FACE = 320;
const LEAP = 1.55;
const TRAIL = { every: 0.45, long: 34 };
// A message that came late puts a sled elsewhere at once. The picture slides there instead, in about this many seconds.
const SLIDE_S = 0.09;
const JUMPED = [0.1, 6];
const FAST = 9.3;
const ROLLS = 3;
const TURN = Math.PI * 2;
const MEDALS = [['#f3cf6b', '#7a4e10'], ['#dfe6f2', '#56617a'], ['#e0a274', '#6b3a1c'], ['#f1e8d3', '#6d6044']];

const ease = (from, to, dt, quick) => from + (to - from) * (1 - Math.exp(-dt * quick));

export function createRider(player, colors, faces) {
  const toy = {};
  for (const [mood, image] of Object.entries(faces)) {
    toy[mood] = sheet(FACE, FACE * 1.1);
    const ctx = toy[mood].getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, FACE, FACE * 1.1);
  }
  const me = { lean: 0, tuck: 0, off: { x: 0, s: 0 }, raw: null, trail: [], spin: 0, wave: player.seat * 1.7, x: 0, s: 0, z: 0, hop: 0, strong: 1, place: null };

  // Moves from one picture to the next. The rules go in steps, so the last bit of the way is added here.
  function move(sled, spare, dt, things) {
    const [x, s] = [sled.x + sled.vx * spare, sled.s + sled.v * spare];
    if (me.raw) {
      const by = { x: x - me.raw.x - me.raw.vx * dt, s: s - me.raw.s - me.raw.v * dt };
      const far = Math.hypot(by.x, by.s);
      if (far > JUMPED[1]) me.trail = [];
      for (const way of ['x', 's']) {
        if (far > JUMPED[0] && far < JUMPED[1]) me.off[way] -= by[way];
        me.off[way] *= Math.exp(-dt / SLIDE_S);
      }
    }
    me.raw = { x, s, vx: sled.vx, v: sled.v };
    Object.assign(me, { x: x + me.off.x, s: s + me.off.s, sled });
    me.lean = ease(me.lean, sled.tumble ? 0 : Math.max(-0.42, Math.min(0.42, sled.vx * 0.062)), dt, 12);
    me.tuck = ease(me.tuck, sled.tuck && !sled.tumble && !sled.air ? 1 : 0, dt, 13);
    me.wave += dt * (3 + sled.v * 0.9);
    me.hop = Math.max(0, me.hop - dt);
    const up = AIR_S - sled.air;
    const isOnRamp = !sled.air && things.find((one) => one.kind === 'ramp' && Math.abs(one.x - x) < RAMP + 0.2 && s < one.s && s > one.s - RAMP_LONG);
    if (sled.air) me.z = RAMP_HIGH * (1 - up / AIR_S) + LEAP * 4 * (up / AIR_S) * (1 - up / AIR_S);
    else me.z = isOnRamp ? RAMP_HIGH * (1 - (isOnRamp.s - s) / RAMP_LONG) : 0;
    const isRolling = sled.tumble && sled.v > ROLLS;
    me.spin = sled.tumble ? me.spin + dt * (isRolling ? sled.v * 0.75 : 0) : 0;
    const last = me.trail.at(-1);
    if (sled.time === null && (!last || s - last.s > TRAIL.every)) {
      me.trail.push({ x: me.x, s: me.s, isUp: me.z > 0.1 || sled.tumble > 0 });
      if (me.trail.length > TRAIL.long / TRAIL.every) me.trail.shift();
    }
  }

  function drawTrail(ctx, view) {
    for (const [by, color, strong] of [[-0.66, colors.deep, 0.5], [0.66, colors.deep, 0.5], [-0.57, '#ffffff', 0.55], [0.75, '#ffffff', 0.55]]) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = strong;
      ctx.lineWidth = Math.max(1.5, view.tall / 420);
      ctx.beginPath();
      let isDown = false;
      for (const one of me.sled.time === null ? [...me.trail, { x: me.x, s: me.s, isUp: me.z > 0.1 }] : me.trail) {
        if (one.s > view.eye) break;
        const spot = project(view, one.x + by * LARGE, one.s);
        if (isDown && !one.isUp) ctx.lineTo(spot.x, spot.y);
        else ctx.moveTo(spot.x, spot.y);
        isDown = !one.isUp;
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Where the thumb is, for whoever is still on the way there.
  function drawAim(ctx, view) {
    const { want, tumble, time, air } = me.sled;
    const far = Math.abs(want - me.x);
    if (tumble || time !== null || air || far < 0.7) return;
    const [tip, a, b] = [[0, 3.7], [-0.5, 2.7], [0.5, 2.7]].map(([x, s]) => project(view, want + x, me.s + s));
    ctx.globalAlpha = Math.min(0.9, (far - 0.7) * 0.9);
    ctx.fillStyle = colors.thread;
    ctx.strokeStyle = colors.deep;
    ctx.lineWidth = tip.size * 0.07;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawScarf(ctx, size) {
    const { v } = me.sled;
    const long = (0.7 + Math.min(1, v / 11) * 1.1) * size;
    const lift = Math.min(1, v / 7);
    for (const [side, late] of [[1, 0], [1, 1.1]]) {
      const at = (k) => {
        const swing = Math.sin(me.wave * 2.1 - k * 4.2 + late) * 0.17 * size * k;
        const [dx, dy] = [side * (0.42 + k * (0.3 + lift * 0.45)), -(0.86 + lift * k * 0.95 - (1 - lift) * k * 0.62)];
        return [dx * size * 0.98 + swing * 0.6 + side * k * (long - size) * 0.35, dy * size + swing - late * size * 0.08];
      };
      const edges = [[], []];
      for (let i = 0; i <= 10; i++) {
        const [x, y] = at(i / 10);
        const [nx, ny] = at(i / 10 + 0.02);
        const turn = Math.atan2(ny - y, nx - x);
        const half = size * (0.1 + 0.05 * (i / 10));
        edges[0].push([x + Math.sin(turn) * half, y - Math.cos(turn) * half]);
        edges[1].unshift([x - Math.sin(turn) * half, y + Math.cos(turn) * half]);
      }
      ctx.beginPath();
      edges.flat().forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.closePath();
      ctx.fillStyle = late ? colors.thread : colors.deep;
      ctx.fill();
    }
  }

  const put = (ctx, { image, x, y, wide, tall }, size) => ctx.drawImage(image, -x * wide * size, -y * tall * size, wide * size, tall * size);
  function drawToy(ctx, mood, size) {
    ctx.drawImage(toy[mood], -TOY.wide * size / 2, -TOY.foot * TOY.tall * size, TOY.wide * size, TOY.tall * size);
  }

  function moodNow(game) {
    const { sled } = me;
    if (sled.tumble) return 'oops';
    if (game.phase === 'home' || sled.time !== null) return !sled.rank || me.hop ? 'joy' : 'happy';
    return sled.air ? 'joy' : sled.tuck ? 'think' : 'happy';
  }

  function drawBubble(ctx, size, left) {
    const [y, r] = [-1.12 * size, 1.42 * size];
    const isGoing = left < 0.5 && Math.floor(left * 12) % 2;
    const glass = ctx.createRadialGradient(-r * 0.35, y - r * 0.4, r * 0.1, 0, y, r);
    [[0, 'rgba(255,255,255,.55)'], [0.3, 'rgba(190,238,255,.18)'], [0.8, 'rgba(150,220,255,.22)'], [1, 'rgba(235,252,255,.9)']].forEach(([at, color]) => glass.addColorStop(at, color));
    ctx.globalAlpha = isGoing ? 0.3 : 0.95;
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.arc(0, y, r, 0, TURN);
    ctx.fill();
    ctx.strokeStyle = '#f2fdff';
    ctx.lineWidth = size * 0.05;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawMedal(ctx, size) {
    const [face, ink] = MEDALS[Math.min(me.sled.rank, 3)];
    const [y, r] = [-2.75 * size - Math.sin(me.wave * 0.7) * size * 0.05, 0.42 * size];
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(0, y, r * 1.14, 0, TURN);
    ctx.fill();
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.arc(0, y, r, 0, TURN);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.font = `${r * 1.35}px Yeseva, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(me.sled.rank + 1, 0, y + r * 0.06);
  }

  function draw(ctx, view, art, game) {
    const { sled } = me;
    const spot = project(view, me.x, me.s);
    const size = spot.size * LARGE;
    const mood = moodNow(game);
    const down = sled.tumble ? 1 - sled.tumble / TUMBLE_S : 0;
    drawFlat(ctx, view, art.shadow, me.x + 0.2 + me.z * 0.5, me.s + 0.1, 1.5 + me.z * 0.2, 1.7, 0.62 / (1 + me.z * 0.7));
    ctx.save();
    ctx.globalAlpha = sled.away ? 0.35 : me.strong;
    ctx.translate(spot.x, spot.y - me.z * spot.size);
    if (sled.tumble && sled.v > ROLLS) {
      const { image, wide, tall } = art.snowball;
      ctx.translate(0, -1.1 * size);
      ctx.rotate(me.spin * (me.x > 0 ? -1 : 1));
      ctx.drawImage(image, -wide * size * 0.56, -tall * size * 0.56, wide * size * 1.12, tall * size * 1.12);
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.86, 0, TURN);
      ctx.clip();
      ctx.translate(0, 1.05 * size);
      drawToy(ctx, mood, size * 0.86);
      ctx.restore();
    } else if (sled.tumble) {
      const side = me.x > 0 ? -1 : 1;
      const up = Math.abs(Math.sin(down * Math.PI * 2)) * (1 - down) * 1.5;
      ctx.save();
      ctx.translate(-side * Math.sin(down * Math.PI) * 1.1 * size, -Math.sin(down * Math.PI) * 0.9 * size);
      ctx.rotate(-side * down * TURN);
      put(ctx, art[`sled-${player.seat}`], size);
      put(ctx, art[`sled-${player.seat}-bow`], size);
      ctx.restore();
      ctx.translate(side * Math.sin(down * Math.PI) * 0.5 * size, -(up + 1) * size);
      ctx.rotate(side * (1 - (1 - down) ** 2) * TURN * 2);
      ctx.translate(0, size);
      drawToy(ctx, mood, size);
    } else {
      const isCheering = game.isFinal && sled.rank === 0;
      const hop = me.hop || isCheering ? Math.abs(Math.sin(isCheering ? me.wave * 2 : me.hop * 9)) * 0.4 * size : 0;
      ctx.rotate(me.lean * 0.55 + (sled.air ? Math.sin(me.wave) * 0.07 : 0));
      drawScarf(ctx, size);
      put(ctx, art[`sled-${player.seat}`], size);
      ctx.save();
      ctx.translate(me.lean * size * 0.25, -(SEAT_HIGH - me.tuck * 0.05) * size - hop);
      ctx.rotate(me.lean * 0.35);
      ctx.scale(1 + me.tuck * 0.09, 1 - me.tuck * 0.24);
      drawToy(ctx, mood, size);
      ctx.restore();
      put(ctx, art[`sled-${player.seat}-bow`], size);
      if (sled.safe > 0.05) drawBubble(ctx, size, Math.min(sled.safe, SAFE_S));
      if (sled.rank !== null && !sled.away) drawMedal(ctx, size);
    }
    ctx.restore();
    return spot;
  }

  // What is left in the air behind a fast sled.
  function drawWind(ctx, view) {
    const { sled } = me;
    const strong = sled.tumble || me.z ? 0 : Math.max(0, Math.min(1, (sled.v - FAST) / 2)) + (sled.draft ? 0.5 : 0);
    if (!strong || sled.s > LENGTH) return;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      const x = me.x + side * (1.15 + (i >> 1) * 0.24);
      const from = ((me.wave * (1.3 + i * 0.07) + i * 1.9) % 4) - 0.6;
      const [a, b] = [project(view, x, me.s - from, 0.7 + (i >> 1) * 0.45), project(view, x, me.s - from - 1.8, 0.7 + (i >> 1) * 0.45)];
      ctx.globalAlpha = Math.min(0.8, strong * 0.6) * (1 - Math.abs(from - 1.4) / 2.6);
      ctx.strokeStyle = sled.draft ? colors.thread : '#ffffff';
      ctx.lineWidth = a.size * 0.05;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  return { me, player, move, draw, drawTrail, drawAim, drawWind, restart: () => Object.assign(me, { raw: null, trail: [], off: { x: 0, s: 0 }, hop: 0 }) };
}
