import { MOODS, nameOf, plushieHead, warm } from '../../art/plushies.js';
import { h, picture, replay, wait } from '../../shared/ui.js';
import { BLAZE, CANDELABRA, ghost } from './figures.js';
import { VIEW, drawRoom } from './furniture.js';
import { FLYING, PACE, SAFE } from './logic.js';
import { DRINK, SNACK, WIDE, platesOf } from './maze.js';
import { ROOMS, SNACKS, rulesFor } from './nights.js';
import { createRing } from './ring.js';

const HOURS = ['Midnight', 'One o’clock', 'Two o’clock', 'Three o’clock', 'Four o’clock'];
const ENDING = 2.2;
const SAY_MS = 1500;
// A swipe that came late puts its plushie elsewhere at once. The picture slides there instead, in about this many milliseconds.
const SLIDE_MS = 60;
const JUMP = [0.3, 3];
// A phone hears of what the others do later than a TV, and has much smaller things to put right as well: all that is farther
// than something can have gone since the last picture, and a hair more.
const HAND_JUMP = { times: 1.5, more: 0.03, most: 6 };

export const moodOf = (isAsleep, { phase, brave }) => (isAsleep ? 'sleepy' : phase === 'lost' ? 'oops' : brave || phase === 'cleared' ? 'joy' : 'happy');
const put = (node, x, y) => { node.style.transform = `translate(${(x - VIEW.x).toFixed(3)}em, ${(y - VIEW.y).toFixed(3)}em) translate(-50%, -50%)`; };
const set = (node, name, value) => { if (node.dataset[name] !== String(value)) node.dataset[name] = value; };

// The room with everybody in it, for the TV or, with isPhone, for a phone that shows the game itself. onDraw hears of every picture.
export function createFloor(root, { players, play, tune, live, onDraw, isPhone = false }) {
  let shown = {};
  let heard = null;
  let state = null;
  let plates = [];
  let message = null;
  let courage = 1;
  let explained = null;

  const ground = h('div', { class: 'ah-ground' });
  const food = h('div', { class: 'ah-food' });
  const snack = h('div', { class: 'ah-snack', hidden: true });
  const ghosts = h('div', { class: 'ah-ghosts' });
  const curtains = h('div', { class: 'ah-curtains' });
  const extras = h('div', { class: 'ah-extras' });
  const words = h('b');
  const sign = h('div', { class: 'ah-sign', hidden: true }, words);
  const rings = players.map(createRing);
  const slides = new Map();
  const toys = players.map((p, seat) => {
    warm(p.plushie, MOODS, '-head');
    return h('div', { class: `ah-toy seat${p.seat}` }, h('em', { html: BLAZE }), h('i'), h('span'), h('u'), rings[seat].node, h('b', {}, 'z', h('small', {}, 'z')));
  });
  const maze = h('div', { class: 'ah-maze' }, ground, food, snack, toys, ghosts, curtains, extras, sign);
  const hands = [h('i', { class: 'ah-hour' }), h('i', { class: 'ah-minute' })];
  const candles = h('div', { class: 'ah-candles', html: CANDELABRA });
  put(snack, SNACK.x, SNACK.y);
  put(sign, SNACK.x, SNACK.y);

  function lay(game) {
    ground.innerHTML = drawRoom(game.maze);
    curtains.replaceChildren(...game.maze.curtains.flatMap((y) => [0, WIDE - 1].map((x) => {
      const drape = h('i', { class: x ? 'right' : '' });
      put(drape, x ? x - 0.42 : 0.42, y);
      return drape;
    })));
    snack.replaceChildren(picture(SNACKS[game.room].picture));
    food.replaceChildren();
    plates = platesOf(game.maze).flatMap((what, at) => {
      if (!what) return [];
      const node = what === DRINK ? h('div', { class: 'ah-drink' }, picture('cocktail-glass')) : h('i', { class: 'ah-crumb' });
      put(node, at % WIDE, Math.floor(at / WIDE));
      return [{ at, node, isFull: false }];
    });
  }

  function serve(game) {
    let eaten = 0;
    for (const plate of plates) {
      const isFull = game.food[plate.at] > 0;
      if (isFull === plate.isFull) continue;
      plate.isFull = isFull;
      if (isFull) food.append(plate.node);
      else {
        plate.node.remove();
        eaten++;
      }
    }
    if (eaten) play('crumb', game.left);
  }

  function drawToy(node, toy, seat, game) {
    const mood = moodOf(toy.down || toy.away, game);
    if (node.dataset.mood !== mood) {
      node.dataset.mood = mood;
      node.querySelector('span').innerHTML = plushieHead(players[seat].plushie, mood);
    }
    set(node, 'dir', toy.dir ?? '');
    const isUp = !toy.away && !toy.down;
    set(node, 'is', toy.away ? 'away' : toy.down ? 'down' : toy.safe ? 'safe' : 'up');
    set(node, 'brave', isUp && game.brave > 0);
    if (isUp && (game.brave || toy.safe)) rings[seat].set(game.brave ? game.brave / courage : toy.safe / SAFE);
    set(node, 'runs', game.phase === 'play' && toy.dir && !Number.isInteger(toy.dir === 'left' || toy.dir === 'right' ? toy.x : toy.y));
    slideTo(node, toy, PACE);
  }

  function slideTo(node, { x, y }, pace) {
    const now = performance.now();
    const last = slides.get(node);
    const slide = { x: 0, y: 0, at: { x, y }, when: now };
    if (last) {
      const [dx, dy] = [last.at.x - x, last.at.y - y];
      const far = Math.hypot(dx, dy);
      const [least, most] = isPhone ? [(pace * HAND_JUMP.times * (now - last.when)) / 1000 + HAND_JUMP.more, HAND_JUMP.most] : JUMP;
      const isJump = far > least && far < most;
      const fade = Math.exp((last.when - now) / SLIDE_MS);
      slide.x = (last.x + (isJump ? dx : 0)) * fade;
      slide.y = (last.y + (isJump ? dy : 0)) * fade;
    }
    slides.set(node, slide);
    put(node, x + slide.x, y + slide.y);
  }

  function drawGhost(node, one, game) {
    set(node, 'is', one.state === 'eyes' || one.state === 'in' ? 'eyes' : one.scared ? (game.brave < ENDING ? 'ending' : 'scared') : 'calm');
    set(node, 'dir', one.dir);
    set(node, 'home', one.state === 'den');
    if (isPhone) slideTo(node, one, one.state === 'eyes' ? PACE * FLYING : PACE);
    else put(node, one.x, one.y);
  }

  function drawClock({ level, room, helping, left, served }) {
    const share = Math.min(1, (helping + 1 - left / served) / rulesFor(level, room, players.length).helpings);
    hands[0].style.transform = `rotate(${(room + share) * 30}deg)`;
    hands[1].style.transform = `rotate(${share * 360}deg)`;
  }

  function draw(now) {
    if (shown.maze !== now.maze) lay(now);
    courage = rulesFor(now.level, now.room, players.length).brave;
    const isBrave = now.brave > 0;
    const beat = isBrave && now.phase === 'play' && now.brave < ENDING ? Math.ceil(now.brave * 2) : 0;
    if (beat && beat !== shown.beat) play('chip');
    if (shown.isBrave !== isBrave) maze.classList.toggle('ah-brave', isBrave);
    serve(now);
    if (shown.left !== now.left || shown.maze !== now.maze) drawClock(now);
    if (shown.ghosts !== now.ghosts.length) ghosts.replaceChildren(...now.ghosts.map(({ kind }) => h('div', { class: 'ah-ghost', html: ghost(kind) })));
    shown = { maze: now.maze, left: now.left, ghosts: now.ghosts.length, isBrave, beat };
    now.toys.forEach((toy, seat) => drawToy(toys[seat], toy, seat, now));
    now.ghosts.forEach((one, i) => drawGhost(ghosts.children[i], one, now));
    snack.hidden = !now.snack;
  }

  function signFor({ phase, room, paused, alone, away }) {
    if (alone) return `Waiting for ${players.filter((p) => away[p.seat]).length > 1 ? 'the others' : nameOf(players[away.indexOf(true)].plushie)}`;
    if (paused) return 'Paused';
    return phase === 'ready' ? HOURS[room] : message;
  }

  function showSign() {
    const text = signFor(state);
    sign.hidden = !text;
    words.textContent = text ?? '';
  }

  async function announce(text) {
    message = text;
    showSign();
    await wait(SAY_MS);
    if (message === text) message = null;
    showSign();
  }

  // Once in every room, because the sign covers some of it.
  function explain() {
    if (explained !== state.room) announce('Eat the blue ghosts!');
    explained = state.room;
  }

  function gain({ points, x, y, seat }) {
    const node = h('div', { class: `ah-gain seat${seat}` }, h('b', {}, points.toLocaleString('en-GB')));
    put(node, x, y);
    extras.append(node);
    node.firstChild.addEventListener('animationend', () => node.remove());
  }

  let frame = requestAnimationFrame(function loop() {
    const game = live();
    if (game) {
      draw(game.state);
      onDraw(game);
    }
    frame = requestAnimationFrame(loop);
  });

  const MOMENTS = {
    caught() { play('no'); play('thump'); replay(maze, 'ah-jolt'); },
    woke({ seat }) { play('wake', seat); },
    drink() { play('cheers'); replay(maze, 'ah-glow'); explain(); },
    boo(e) { play('gulp'); gain(e); },
    snack(e) { play('yes'); gain(e); },
    helping() { play('chip'); announce('More, please'); },
    cleared() { play('yes'); replay(maze, 'ah-glow'); },
    lost() { play('whoosh'); },
  };

  return {
    maze,
    toys,
    candles,
    clock: h('div', { class: 'ah-clock' }, hands),
    night: h('div', { class: 'ah-night' }),
    dawn: h('div', { class: 'ah-dawn' }),
    update(next) {
      state = next;
      const { room, candles: burning, phase, paused, alone } = state;
      candles.querySelectorAll('.ah-candle').forEach((candle, i) => candle.classList.toggle('out', i >= burning));
      maze.classList.toggle('ah-still', paused || alone);
      root.classList.toggle('ah-morning', phase === 'cleared' && room === ROOMS - 1);
      root.classList.toggle('ah-out', !burning);
      showSign();
      const heat = state.brave ? 1 : 0;
      if (heat !== heard) tune('afterhours', heat);
      heard = heat;
    },
    event: (e) => MOMENTS[e.type]?.(e),
    close: () => cancelAnimationFrame(frame),
  };
}
