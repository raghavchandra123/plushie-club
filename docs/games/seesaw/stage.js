import { h, replay } from '../../shared/ui.js';
import { MAX_TILT, SEAT, Seesaw } from './physics.js';
import { createScene } from './scenery.js';

const PIVOT = { x: 40, y: 30.6 };
const PLANK_TOP = 1.12;
const HARD = 1.5 * MAX_TILT;
const FRAME = 1 / 60;
export const across = (x) => `left:${PIVOT.x + x}rem`;

// The seesaw on the TV: what is on it, how it moves, and a list of things to do at certain times.
export function createStage(root, play) {
  const parts = createScene(root);
  const { scene, plank, pin, loads, front } = parts;
  let saw = new Seesaw();
  let items = [];
  let script = [];
  let clock = 0;
  let quiet = false;
  let rocking = false;

  const sound = (...args) => { if (!quiet) play(...args); };

  function advance(seconds) {
    clock += seconds;
    while (script.length && script[0].when <= clock) script.shift().run();
    if (rocking) saw.goal = 0.55 * MAX_TILT * Math.sin(clock * 2.3);
    saw.step(seconds).forEach(felt);
    const ease = 1 - Math.exp(-9 * seconds);
    for (const { load, box, aim } of items) {
      box.wide += (aim.wide - box.wide) * ease;
      box.tall += (aim.tall - box.tall) * ease;
      load.x += (aim.x - load.x) * ease;
    }
  }

  function felt({ type, side, speed, load }) {
    if (type === 'landed') {
      items.find((item) => item.load === load).onLand?.();
    } else if (speed > 0.6 && !quiet) {
      play('thump');
      dust(side);
      replay(scene, 'ss-jolt');
    }
  }

  function dust(side) {
    const puffs = Array.from({ length: 9 }, (_, i) => h('i', { style: `--to:${(i - 4) * 1.5}rem;--up:${-1 - ((i * 7) % 5) * 0.55}rem;--size:${1.3 + ((i * 5) % 4) * 0.45}rem` }));
    const cloud = h('div', { class: 'ss-dust', style: across(side * 21) }, puffs);
    front.append(cloud);
    setTimeout(() => cloud.remove(), 1000);
  }

  function draw() {
    const [sin, cos] = [Math.sin(saw.angle), Math.cos(saw.angle)];
    plank.style.transform = `translate(-50%,-50%) rotate(${saw.angle}rad)`;
    for (const { node, load, box } of items) {
      const along = load.x + load.slide;
      const up = load.h + PLANK_TOP;
      const x = PIVOT.x + along * cos + up * sin;
      const y = PIVOT.y + along * sin - up * cos - load.lift;
      const lean = saw.angle + Math.min(load.lift, 8) * 0.022 * Math.sign(load.x);
      node.style.width = `${box.wide}rem`;
      node.style.height = `${box.tall}rem`;
      node.style.transform = `translate(${x}rem,${y}rem) rotate(${lean}rad) scale(${1 + load.squash * 0.75},${1 - load.squash}) translate(-50%,-100%)`;
    }
  }

  let last = performance.now();
  let frame = requestAnimationFrame(function loop(now) {
    advance(Math.min(0.05, Math.max(0, now - last) / 1000));
    last = now;
    draw();
    frame = requestAnimationFrame(loop);
  });

  // Runs ahead without a sound, so a screen that starts halfway ends up looking the same.
  function skip(seconds) {
    quiet = true;
    for (let left = seconds; left > 0; left -= FRAME) advance(FRAME);
    quiet = false;
  }

  return {
    ...parts,
    sound,
    skip,
    isQuiet: () => quiet,
    at(when, run) {
      script.push({ when, run });
      script.sort((a, b) => a.when - b.when);
    },
    restart() {
      if (script.length || items.some((item) => !item.load.landed)) skip(2.5);
      clock = 0;
    },
    // Sits under its thing, or a little further in when the name is long, so it never sticks out past the end.
    label(side, name) {
      const label = h('b', { class: `ss-label${name.length > 12 ? ' ss-long' : ''}` }, name);
      plank.append(label);
      const half = label.offsetWidth / parseFloat(getComputedStyle(document.documentElement).fontSize) / 2;
      label.style.left = `calc(50% + ${(side ? 1 : -1) * Math.min(SEAT, 22.8 - half)}rem)`;
    },
    drop(node, { x, h: up, from = 27 }, box, onLand) {
      const item = { node, load: saw.add({ x, h: up, drop: from }), box: { ...box }, aim: { ...box, x }, onLand };
      node.classList.add('ss-load');
      loads.append(node);
      items.push(item);
      return item;
    },
    release(side) {
      saw.release(side ? HARD : -HARD);
      pin.classList.add('ss-out');
      sound('pop');
      sound('creak');
    },
    tip(angle) { saw.goal = angle; },
    cheer() { items.forEach(({ load }, i) => { load.rise = 13 + ((i * 7) % 5) * 2; }); },
    rock() {
      saw.pinned = false;
      rocking = true;
      clock = 0;
    },
    clear() {
      items.forEach(({ node }) => {
        node.classList.add('ss-away');
        setTimeout(() => node.remove(), 350);
      });
      front.replaceChildren();
      plank.querySelectorAll('.ss-label').forEach((label) => label.remove());
      pin.classList.remove('ss-out');
      items = [];
      script = [];
      clock = 0;
      rocking = false;
      saw = Object.assign(new Seesaw(), { angle: saw.angle });
    },
    // Moves a node from one element to another in an arc, on top of everything.
    async fly(node, from, to, { ms, arc = 0, end = 1 }) {
      const base = scene.getBoundingClientRect();
      const [a, b] = [from, to].map((el) => {
        const r = el.getBoundingClientRect();
        return [r.left + r.width / 2 - base.left, r.top + r.height / 2 - base.top];
      });
      const spot = ([x, y], scale) => ({ transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(${scale})` });
      const top = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - arc * (base.width / 80)];
      node.classList.add('ss-flying');
      front.append(node);
      await node.animate([{ ...spot(a, 1), easing: 'ease-out' }, { ...spot(top, 1.15), easing: 'ease-in' }, spot(b, end)], { duration: ms, fill: 'both' }).finished;
      node.remove();
    },
    close() { cancelAnimationFrame(frame); },
  };
}
