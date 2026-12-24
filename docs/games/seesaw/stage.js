import { h, replay } from '../../shared/ui.js';
import { cues } from './cues.js';
import { TAG } from './layout.js';
import { Loose, Seesaw, tiltFor } from './physics.js';
import { BEAM, PIVOT, TOUCH, createScene } from './scenery.js';

const FRAME = 1 / 60;
const LONG_ENOUGH = 5;

// The balance on the TV: what stands on it, how it moves, and what is still to happen after a thing was let go.
export function createStage(root, { players, play, onSlam }) {
  const parts = createScene(root, players);
  const { plank, tags, loads } = parts;
  let saw = new Seesaw();
  let items = [];
  let script = [];
  let clock = 0;
  let quiet = false;

  const sound = (...args) => { if (!quiet) play(...args); };

  function advance(seconds) {
    clock += seconds;
    while (script.length && script[0].when <= clock) script.shift().run();
    saw.step(seconds).forEach(felt);
    const ease = 1 - Math.exp(-9 * seconds);
    for (const { load, loose, box, aim } of items) {
      if (loose) {
        loose.step(seconds);
        continue;
      }
      box.wide += (aim.wide - box.wide) * ease;
      box.tall += (aim.tall - box.tall) * ease;
      load.x += (aim.x - load.x) * ease;
      load.h += (aim.h - load.h) * ease;
    }
  }

  function felt({ type, side }) {
    if (type === 'landed') sound('thump');
    else if (!items.some((item) => item.loose)) slam(side);
  }

  // Everything on the low side comes off, and the other side is thrown up a little.
  function slam(side) {
    sound('crash');
    if (!quiet) replay(root, 'ss-jolt');
    items.filter((item) => Math.sign(item.load.x) === side).forEach((item, i) => {
      const { load, box } = item;
      const [x, y] = spotOf(load, load.h + BEAM + box.tall / 2);
      item.loose = new Loose({ x: x - PIVOT.x, up: TOUCH - y, wide: box.wide, tall: box.tall, side, i, turn: saw.angle });
      item.node.style.zIndex = -Math.round(item.loose.floor * 10);
    });
    onSlam();
  }

  function spotOf(load, up) {
    const [sin, cos] = [Math.sin(saw.angle), Math.cos(saw.angle)];
    return [PIVOT.x + load.x * cos + up * sin, PIVOT.y + load.x * sin - up * cos - load.lift];
  }

  function draw() {
    plank.style.transform = `rotate(${saw.angle}rad)`;
    for (const { node, tag, load, loose, box, aim } of items) {
      node.style.width = `${box.wide}rem`;
      node.style.height = `${box.tall}rem`;
      tag.style.width = `${aim.tag}rem`;
      tag.style.fontSize = `${aim.tag / TAG}em`;
      tag.style.transform = `translate(${load.x}rem,${-load.h}rem) translate(-50%,-50%)`;
      if (loose) node.style.transform = `translate(${PIVOT.x + loose.x}rem,${TOUCH - loose.up}rem) rotate(${loose.turn}rad) translate(-50%,-50%)`;
      else {
        const [x, y] = spotOf(load, load.h + BEAM);
        const lean = saw.angle + Math.min(load.lift, 8) * 0.012 * Math.sign(load.x);
        node.style.transform = `translate(${x}rem,${y}rem) rotate(${lean}rad) scale(${1 + load.squash * 0.5},${1 - load.squash * 0.6}) translate(-50%,-100%)`;
      }
    }
  }

  let last = performance.now();
  let frame = requestAnimationFrame(function loop(now) {
    advance(Math.min(0.05, Math.max(0, now - last) / 1000));
    last = now;
    draw();
    frame = requestAnimationFrame(loop);
  });

  function add({ src }, side, aim, drop) {
    const way = side ? 1 : -1;
    const tag = h('b', { class: 'ss-tag' });
    const node = h('div', { class: 'ss-load' }, h('img', { src, alt: '', draggable: 'false' }));
    const load = saw.add({ x: way * aim.x, h: aim.h, drop });
    items.push({ node, tag, load, side, box: { ...aim }, aim: { ...aim, x: way * aim.x } });
    loads.append(node);
    tags.append(tag);
  }

  return {
    ...parts,
    // Things that have been here for a while.
    stand(cut, side, aim) { add(cut, side, aim, 0); },
    rest(lean) { Object.assign(saw, { angle: tiltFor(lean), goal: tiltFor(lean), held: false, spin: 0 }); },

    // A thing falls on, the beam is held for a moment, and then it swings to where this lean takes it.
    place(cut, side, aim, lean) {
      const t = cues(lean);
      add(cut, side, aim, 24);
      clock = 0;
      saw.hold();
      script = [
        { when: 0.1, run: () => sound('whoosh') },
        { when: t.release, run() { sound('creak'); saw.swing(t.hover ? Math.sign(lean) : lean); } },
        { when: t.decide, run: () => saw.swing(lean) },
      ];
    },

    // Makes room: every thing on this side goes to its new place.
    move(side, spots) {
      items.filter((item) => item.side === side).forEach((item, i) => { item.aim = { ...spots[i], x: (side ? 1 : -1) * spots[i].x }; });
    },
    tagsOf: (side) => items.filter((item) => item.side === side).map((item) => item.tag),

    // Jumps to the end of what is going on, without a sound.
    finish() {
      quiet = true;
      for (let left = LONG_ENOUGH; left > 0; left -= FRAME) advance(FRAME);
      quiet = false;
    },
    get isBusy() { return script.length > 0; },

    clear() {
      for (const { node, tag } of items) {
        node.classList.add('ss-away');
        tag.remove();
        setTimeout(() => node.remove(), 350);
      }
      items = [];
      script = [];
      saw = Object.assign(new Seesaw(), { angle: saw.angle, goal: 0, held: false, drag: 4 });
    },
    close() { cancelAnimationFrame(frame); },
  };
}
