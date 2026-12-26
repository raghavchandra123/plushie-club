import { nameOf, plushieHead, warm } from '../../art/plushies.js';
import { h, replay } from '../../shared/ui.js';
import { LENGTH } from './hill.js';
import { COUNTED_S, HOME_S, RUNS } from './logic.js';
import { createRider } from './riders.js';
import { drawFlat, drawThing, fetchArt, plant } from './scenery.js';
import { LIGHTS, drawIce, drawLine, freeze, lay, sheet, weave } from './snow.js';
import { AHEAD, HEADROOM, look, project } from './view.js';

const COUNT = 3;
const MOST_PIXELS = 1920 * 1080;
const FACES = ['happy', 'joy', 'oops', 'think'];
const GATE = { ahead: 12, room: 9, over: 1.6 };
// Leaves a place for the plaque above everybody.
const FINAL = { ahead: AHEAD - 3.4, room: HEADROOM + 3.4 };
const RACE = { ahead: AHEAD, room: HEADROOM };
const MIST = 0.17;
const RUN_OUT = 22;
const MOST_PUFFS = 420;
const LONGEST_FRAME = 0.1;

const ease = (from, to, dt, quick) => from + (to - from) * (1 - Math.exp(-dt * quick));

export function mount(root, { players, play, tune, live }) {
  let state = null;
  let art = null;
  let riders = null;
  let shown = {};
  let heard = '';
  let view = null;
  let camera = null;
  let light = LIGHTS[0];
  let puffs = [];
  let before = performance.now();
  let flakes = [];

  const canvas = h('canvas', { class: 'br-hill' });
  const ctx = canvas.getContext('2d', { alpha: false });
  const count = h('div', { class: 'br-count', hidden: true });
  const rows = players.map((p) => {
    const row = h('div', { class: `br-row seat${p.seat}` },
      h('b', { class: 'br-place' }), h('span', { class: 'br-face', html: plushieHead(p.plushie) }), h('b', { class: 'br-points' }, '0'), h('i', { class: 'br-won' }));
    warm(p.plushie, ['happy', 'joy', 'oops'], '-head');
    return row;
  });
  const runs = Array.from({ length: RUNS }, (_, i) => h('i', {}, h('b', {}, String(i + 1))));
  const board = h('div', { class: `br-board br-of${players.length > 4 ? '-many' : ''}` }, h('div', { class: 'br-runs' }, runs), h('div', { class: 'br-rows', style: `--of:${players.length}` }, rows));
  const dots = players.map((p) => h('i', { class: `seat${p.seat}` }));
  const rail = h('div', { class: 'br-rail' }, dots);
  const sign = h('div', { class: 'br-sign', hidden: true });
  root.append(canvas, h('div', { class: 'br-shade' }), board, rail, count, sign);

  const photo = (id, mood) => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = new URL(`../../art/plush/${id}-${mood}.webp`, import.meta.url).href;
  });
  async function fetchAll() {
    const colors = rows.map((row) => { const look = getComputedStyle(row); return { thread: look.getPropertyValue('--thread').trim(), deep: look.getPropertyValue('--deep').trim() }; });
    const [things, faces] = await Promise.all([fetchArt(players.map((p) => p.seat)), Promise.all(players.map(async (p) => Object.fromEntries(await Promise.all(FACES.map(async (mood) => [mood, await photo(p.plushie, mood)])))))]);
    riders = players.map((p, seat) => createRider(p, colors[seat], faces[seat]));
    art = things;
  }
  fetchAll();

  function fit() {
    const { width, height } = root.getBoundingClientRect();
    const dense = Math.min(devicePixelRatio, Math.sqrt(MOST_PIXELS / (width * height)));
    Object.assign(canvas, { width: Math.round(width * dense), height: Math.round(height * dense) });
    ctx.imageSmoothingQuality = 'medium';
    flakes = Array.from({ length: 200 }, () => ({ x: Math.random(), y: Math.random(), far: 0.35 + Math.random() * 0.65, wave: Math.random() * 7 }));
  }
  const sizes = new ResizeObserver(fit);
  sizes.observe(root);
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
    camera = null;
    puffs = [];
    riders.forEach((rider) => rider.restart());
  }

  // ---- snow in the air ----

  function puff(x, s, z, { count: many = 1, wild = 1, up = 1, large = 0.22, along = 0, isUnder = false } = {}) {
    for (let i = 0; i < many && puffs.length < MOST_PUFFS; i++) {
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

  function drawPuffs(isUnder) {
    for (const one of puffs) {
      if (one.isUnder !== isUnder) continue;
      const spot = project(view, one.x, one.s, one.z);
      const k = one.left / one.long;
      const r = one.large * spot.size * (1.9 - k * 0.8);
      ctx.globalAlpha = Math.min(1, k * 1.7);
      ctx.drawImage(art.puff, spot.x - r, spot.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawFlakes(speed, dt, now) {
    const { wide, tall } = view;
    for (const flake of flakes.slice(0, light.flakes)) {
      flake.y += (0.055 - speed * 0.03) * flake.far * dt * 2;
      flake.x += Math.sin(now / 900 + flake.wave) * 0.02 * dt;
      if (flake.y > 1.02) flake.y -= 1.04;
      if (flake.y < -0.02) flake.y += 1.04;
      const r = tall * 0.0052 * flake.far;
      ctx.globalAlpha = 0.75 * flake.far;
      ctx.drawImage(art.puff, flake.x * wide - r, flake.y * tall - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  // ---- the picture ----

  function aim(game, dt) {
    const { phase, sleds } = game.state;
    const here = riders.filter((_, seat) => !sleds[seat].away).map(({ me }) => me.s);
    const under = riders.filter((_, seat) => !sleds[seat].away && sleds[seat].time === null).map(({ me }) => me.s);
    const [first, last] = [Math.min(Math.max(...here, 0), LENGTH - 6), Math.min(...(under.length ? under : [LENGTH]), LENGTH - 6)];
    // A close look at everybody first, and then at the hill below them.
    const isClose = phase === 'gate' && game.state.timer > GATE.over;
    const { room, ahead } = isClose ? GATE : game.state.isFinal ? FINAL : RACE;
    if (!camera) camera = { first, gap: 0, room, ahead };
    // The picture never goes back up the hill, and changes its size gently.
    const next = Math.max(camera.first, first);
    camera.speed = (next - camera.first) / Math.max(dt, 1e-3);
    camera.first = next;
    const gap = Math.max(0, camera.first - last);
    camera.gap = ease(camera.gap, gap, dt, gap > camera.gap ? 3.2 : 0.9);
    camera.room = ease(camera.room, room, dt, 3);
    camera.ahead = ease(camera.ahead, ahead, dt, 3);
    view = look(camera.first, camera.first - camera.gap, canvas.width, canvas.height, camera.room, camera.ahead);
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
    const spare = race.phase === 'run' || race.phase === 'home' ? Math.min(0.02, game.spare ?? 0) : 0;
    riders.forEach((rider, seat) => rider.move(race.sleds[seat], game.over || race.alone ? 0 : spare, dt, game.hill.things));
    aim(game, dt);

    const top = -2;
    lay(ctx, view, shown.snow);
    drawLine(ctx, view, 0);
    drawLine(ctx, view, LENGTH);
    for (const ice of shown.ice) drawIce(ctx, view, ice);
    const inView = shown.standing.filter((one) => {
      one.spot = project(view, one.x, one.s);
      return one.spot.y > top && one.spot.y < view.tall + 5 * one.spot.size;
    });
    for (const one of inView) {
      if (one.isLamp) drawFlat(ctx, view, art.glow, one.x * 0.72, one.s + 0.6, 8.5, 5.6, 0.62 * light.glow);
      if (one.wide) drawFlat(ctx, view, art.shadow, one.x + one.wide * 0.5, one.s + 0.1, one.wide * 1.75 * one.scale, 1.05 * one.scale, 0.6);
    }
    drawFlat(ctx, view, art.glow, 13.5, LENGTH + 13, 13, 6, 0.8);
    riders.forEach((rider) => { if (!rider.me.sled.away) rider.drawTrail(ctx, view); });

    const riding = riders.filter(({ me }) => !me.sled.away).sort((a, b) => a.me.s - b.me.s);
    riding.forEach((rider) => { rider.drawAim(ctx, view); rider.spot = project(view, rider.me.x, rider.me.s); spray(rider, race.alone ? 0 : dt); });
    blow(race.alone ? 0 : dt);
    drawPuffs(true);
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
    drawPuffs(false);
    drawFlakes(race.alone ? 0 : Math.min(12, camera.speed) / 6, dt, now);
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

  // ---- what stands beside it ----

  function drawBoard({ phase, timer, points, sleds, order }, isOver) {
    const isCounting = phase === 'home' && !isOver && HOME_S - timer < COUNTED_S;
    const sum = (seat) => points[seat] - (isCounting ? sleds[seat].won : 0);
    const isRunning = phase === 'run' || isCounting;
    const list = isRunning ? order : order.map((seat) => seat).sort((a, b) => points[b] - points[a]);
    const print = `${list} ${points} ${isCounting} ${phase}`;
    if (print === shown.board) return;
    shown.board = print;
    list.forEach((seat, at) => {
      const row = rows[seat];
      const place = isRunning ? at : list.findIndex((one) => points[one] === points[seat]);
      row.style.setProperty('--at', at);
      row.children[0].textContent = place + 1;
      row.children[2].textContent = sum(seat);
      row.children[3].textContent = isCounting && sleds[seat].won ? `+${sleds[seat].won}` : '';
      row.classList.toggle('br-first', place === 0 && (phase !== 'gate' || points[seat] > 0));
    });
  }

  // The drums roll while the last seconds are counted, and on "go" the race has a tune of its own.
  function setTune() {
    const { phase, run, alone } = state;
    const wanted = phase === 'run' && !alone ? ['blackrun', run] : ['slope', shown.count ? 1 : 0];
    if (heard === wanted.join()) return;
    heard = wanted.join();
    tune(...wanted);
  }

  function drawCount({ phase, timer, alone }) {
    const left = phase === 'gate' && !alone ? Math.ceil(timer) : 0;
    const text = left > 0 && left <= COUNT ? String(left) : '';
    if (text === shown.count) return;
    shown.count = text;
    count.hidden = !text;
    count.textContent = text;
    if (state) setTune();
    if (!text) return;
    replay(count, 'br-beat');
    play('beep', left);
  }

  const frameOf = requestAnimationFrame;
  let frame = frameOf(function loop(now) {
    const dt = Math.min(LONGEST_FRAME, Math.max(0, now - before) / 1000);
    before = now;
    const game = live();
    if (game && art) {
      draw(game, dt, now);
      drawBoard(game.state, game.over);
      drawCount(game.state);
      riders.forEach(({ me }, seat) => {
        dots[seat].hidden = me.sled.away;
        dots[seat].style.top = `${Math.min(1, me.s / LENGTH) * 100}%`;
      });
    }
    frame = frameOf(loop);
  });

  const spotOf = (seat) => riders?.[seat].me;
  const MOMENTS = {
    go() { play('horn'); riders?.forEach(({ me }) => puff(me.x, me.s, 0.1, { count: 6, up: 0.9 })); },
    crash({ seat }) {
      play('tumble');
      const me = spotOf(seat);
      if (me) puff(me.x, me.s + 0.5, 0.6, { count: 34, wild: 2, up: 1.7, large: 0.34 });
      replay(rows[seat].children[1], 'br-shook');
    },
    brush({ seat }) { play('rustle'); const me = spotOf(seat); if (me) puff(me.x, me.s + 0.3, 1.2, { count: 12, wild: 1.4, up: 0.9 }); },
    jump({ seat }) { play('jump', seat); const me = spotOf(seat); if (me) puff(me.x, me.s, 0.5, { count: 10, up: 1 }); },
    land({ seat }) { play('landing'); const me = spotOf(seat); if (me) puff(me.x, me.s, 0.1, { count: 18, wild: 1.6, up: 1.1, large: 0.28 }); },
    bump() { play('clack'); },
    home({ seat, place }) { play('bell', place); const me = spotOf(seat); if (me) { me.hop = 1.5; puff(me.x, me.s, 0.2, { count: 16, up: 1.4 }); } },
    'home-all'() { play('yes'); },
  };

  return {
    update(next) {
      state = next;
      const { run, phase, alone, is } = state;
      runs.forEach((node, i) => node.classList.toggle('on', i <= run));
      const gone = players.filter((_, seat) => is[seat] === 'away');
      sign.hidden = !alone;
      if (alone) sign.textContent = `Waiting for ${gone.length > 1 ? 'the others' : nameOf(gone[0]?.plushie ?? players[0].plushie)}`;
      rows.forEach((row, seat) => row.classList.toggle('br-away', is[seat] === 'away'));
      setTune();
      root.classList.toggle('br-home', phase === 'home');
    },
    event: (e) => MOMENTS[e.type]?.(e),
    close() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
    },
  };
}
