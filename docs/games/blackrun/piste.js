import { h } from '../../shared/ui.js';
import { createAir } from './air.js';
import { ease } from './camera.js';
import { LENGTH } from './hill.js';
import { createRider } from './riders.js';
import { drawFlat, drawThing, fetchArt, plant } from './scenery.js';
import { LIGHTS, drawIce, drawLine, freeze, lay, sheet, weave } from './snow.js';
import { project } from './view.js';

const FACES = ['happy', 'joy', 'oops', 'think'];
const MIST = 0.17;
const LONGEST_FRAME = 0.1;
const VEIL = { strong: 0.4, wide: 1.8, tall: 2.6, quick: 14 };

// The race as a picture that never stands still, with its sounds: on the TV, or on every phone if there is none.
// Swatches are nodes in the colors of the players, and most says how much the device can draw.
// If own is the seat of whoever holds the phone, one can see that sled through any other.
export function createPiste(root, { players, own, swatches, camera, most, play, live, onDraw }) {
  let art = null;
  let riders = null;
  let shown = {};
  let view = null;
  let light = LIGHTS[0];
  let before = performance.now();

  const { puff, ...air } = createAir(most);
  const canvas = h('canvas', { class: 'br-hill' });
  const ctx = canvas.getContext('2d', { alpha: false });
  root.append(canvas, h('div', { class: 'br-shade' }));

  const photo = (id, mood) => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = new URL(`../../art/plush/${id}-${mood}.webp`, import.meta.url).href;
  });
  async function fetchAll() {
    const [things, faces] = await Promise.all([fetchArt(players.map((p) => p.seat)), Promise.all(players.map(async (p) => Object.fromEntries(await Promise.all(FACES.map(async (mood) => [mood, await photo(p.plushie, mood)])))))]);
    riders = players.map((p, seat) => {
      const style = getComputedStyle(swatches[seat]);
      return createRider(p, { thread: style.getPropertyValue('--thread').trim(), deep: style.getPropertyValue('--deep').trim() }, faces[seat]);
    });
    art = things;
  }
  fetchAll();

  function fit() {
    const { offsetWidth: width, offsetHeight: height } = canvas;
    const dense = Math.min(devicePixelRatio, Math.sqrt(most.pixels / (width * height)));
    Object.assign(canvas, { width: Math.round(width * dense), height: Math.round(height * dense) });
    ctx.imageSmoothingQuality = 'medium';
    air.fall();
  }
  const sizes = new ResizeObserver(fit);
  sizes.observe(canvas);
  fit();

  function arriveAt(game) {
    const { hill } = game;
    light = LIGHTS[hill.run % LIGHTS.length];
    const shade = sheet(8, 256);
    const paint = shade.getContext('2d');
    const fade = paint.createLinearGradient(0, 0, 0, 256);
    [[0, 'e6'], [0.35, '96'], [0.7, '34'], [1, '00']].forEach(([at, strong]) => fade.addColorStop(at, light.far + strong));
    paint.fillStyle = fade;
    paint.fillRect(0, 0, 8, 256);
    shown = { hill, standing: plant(hill), ice: hill.things.filter((one) => one.kind === 'ice').map(freeze), snow: weave(light, hill.seed + hill.run), shade };
    camera.restart();
    air.settle();
    riders.forEach((rider) => rider.restart());
  }

  function hides(thing, spot, riding) {
    if (thing.isGate) return riding.some(({ me }) => me.s < LENGTH && me.s > LENGTH - 16);
    if (!thing.isInWay) return false;
    const { wide, tall } = art[thing.name];
    const [w, t] = [wide * spot.size * thing.scale * 0.42, tall * spot.size * thing.scale];
    return riding.some(({ me, spot: at }) => at && me.s < thing.s && Math.abs(at.x - spot.x) < w + at.size * 0.6 && at.y - at.size * 0.5 > spot.y - t && at.y - at.size * 2 < spot.y);
  }

  function draw(game, dt, now) {
    const { state: race } = game;
    if (shown.hill !== game.hill) arriveAt(game);
    const spare = race.phase === 'run' || race.phase === 'home' ? Math.min(0.02, game.spare) : 0;
    riders.forEach((rider, seat) => rider.move(race.sleds[seat], game.over || race.alone ? 0 : spare, dt, game.hill.things));
    view = camera.aim(game, riders, dt, canvas);

    const isInView = ({ y, size }) => y > -2 && y < view.tall + 5 * size;
    // A wide phone sees past the side of the snow.
    if (own !== undefined) {
      ctx.fillStyle = light.woods;
      ctx.fillRect(0, 0, view.wide, view.tall);
    }
    lay(ctx, view, shown.snow);
    drawLine(ctx, view, 0);
    drawLine(ctx, view, LENGTH);
    for (const ice of shown.ice) drawIce(ctx, view, ice);
    const inView = shown.standing.filter((one) => {
      one.spot = project(view, one.x, one.s);
      return isInView(one.spot);
    });
    for (const one of inView) {
      if (one.isLamp) drawFlat(ctx, view, art.glow, one.x * 0.72, one.s + 0.6, 8.5, 5.6, 0.62 * light.glow);
      if (one.wide) drawFlat(ctx, view, art.shadow, one.x + one.wide * 0.5, one.s + 0.1, one.wide * 1.75 * one.scale, 1.05 * one.scale, 0.6);
    }
    drawFlat(ctx, view, art.glow, 13.5, LENGTH + 13, 13, 6, 0.8);
    riders.forEach((rider) => { if (!rider.me.sled.away) rider.drawTrail(ctx, view); });

    riders.forEach((rider) => {
      rider.spot = project(view, rider.me.x, rider.me.s);
      rider.isSeen = !rider.me.sled.away && isInView(rider.spot);
    });
    const riding = riders.filter(({ isSeen }) => isSeen).sort((a, b) => a.me.s - b.me.s);
    riding.forEach((rider) => { rider.drawAim(ctx, view); air.spray(rider, race.alone ? 0 : dt); });
    if (own !== undefined) veil(dt);
    air.blow(race.alone ? 0 : dt);
    air.drawPuffs(ctx, view, art.puff, true);
    // Everything above the last sled lies in the mist, but nobody who rides does.
    let next = 0;
    const ride = () => {
      if (!next) ctx.drawImage(shown.shade, 0, 0, view.wide, view.tall * MIST);
      drawRider(riding[next++], game);
    };
    for (const one of inView) {
      while (next < riding.length && riding[next].me.s < one.at) ride();
      drawThing(ctx, view, art, one, one.spot, hides(one, one.spot, riding) ? 0.42 : 1);
      if (one.isLamp) halo(one, 3.42, 2.3);
    }
    while (next < riding.length) ride();
    air.drawPuffs(ctx, view, art.puff, false);
    air.drawFlakes(ctx, view, art.puff, light.flakes, race.alone ? 0 : Math.min(12, camera.speed) / 6, dt, now);
  }

  function veil(dt) {
    const mine = riders[own];
    for (const rider of riders) {
      const [across, down] = [Math.abs(rider.spot.x - mine.spot.x), rider.spot.y - mine.spot.y];
      const isInFront = down > 0 && down < VEIL.tall * mine.spot.size && across < VEIL.wide * mine.spot.size && mine.me.sled.time === null;
      rider.me.strong = ease(rider.me.strong, isInFront ? VEIL.strong : 1, dt, VEIL.quick);
    }
  }

  function drawRider(rider, game) {
    rider.drawWind(ctx, view);
    rider.draw(ctx, view, art, game.state);
  }

  function halo(one, high, large) {
    const { x, y, size } = project(view, one.x, one.s, high);
    const r = large * size;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55 * light.glow;
    ctx.drawImage(art.glow, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  const frameOf = requestAnimationFrame;
  let frame = frameOf(function loop(now) {
    const dt = Math.min(LONGEST_FRAME, Math.max(0, now - before) / 1000);
    before = now;
    const game = live();
    if (game && art) {
      draw(game, dt, now);
      onDraw(game, riders);
    }
    frame = frameOf(loop);
  });

  const splash = (seat, ahead, z, how) => { const rider = riders?.[seat]; if (rider?.isSeen) puff(rider.me.x, rider.me.s + ahead, z, how); };
  const MOMENTS = {
    go() { play('horn'); players.forEach((_, seat) => splash(seat, 0, 0.1, { count: 6, up: 0.9 })); },
    crash({ seat }) { play('tumble'); splash(seat, 0.5, 0.6, { count: 34, wild: 2, up: 1.7, large: 0.34 }); },
    brush({ seat }) { play('rustle'); splash(seat, 0.3, 1.2, { count: 12, wild: 1.4, up: 0.9 }); },
    jump({ seat }) { play('jump', seat); splash(seat, 0, 0.5, { count: 10, up: 1 }); },
    land({ seat }) { play('landing'); splash(seat, 0, 0.1, { count: 18, wild: 1.6, up: 1.1, large: 0.28 }); },
    bump() { play('clack'); },
    home({ seat, place }) { play('bell', place); if (riders) riders[seat].me.hop = 1.5; splash(seat, 0, 0.2, { count: 16, up: 1.4 }); },
    'home-all'() { play('yes'); },
  };

  return {
    event: (e) => MOMENTS[e.type]?.(e),
    close() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
    },
  };
}
