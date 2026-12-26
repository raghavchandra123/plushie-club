import { MOODS, nameOf, plushieHead, warm } from '../../art/plushies.js';
import { h, picture, replay, wait } from '../../shared/ui.js';
import { BLAZE, CANDELABRA, ghost } from './figures.js';
import { VIEW, drawRoom } from './furniture.js';
import { SAFE } from './logic.js';
import { SNACK, WIDE, wrap } from './maze.js';
import { ROOMS, SNACKS, rulesFor } from './nights.js';
import { createRing } from './ring.js';

const HOURS = ['Midnight', 'One o’clock', 'Two o’clock', 'Three o’clock', 'Four o’clock'];
const DRINK = 2;
const ENDING = 2.2;
const SAY_MS = 1500;
const FEW = 4;
// A swipe that came late puts its plushie elsewhere at once. The picture slides there instead, in about this many milliseconds.
const SLIDE_MS = 60;
const JUMP = [0.3, 3];

const put = (node, x, y) => { node.style.transform = `translate(${(x - VIEW.x).toFixed(3)}em, ${(y - VIEW.y).toFixed(3)}em) translate(-50%, -50%)`; };
const set = (node, name, value) => { if (node.dataset[name] !== String(value)) node.dataset[name] = value; };

export function mount(root, { players, cast, play, tune, live }) {
  let shown = {};
  let heard = null;
  let state = null;
  let crumbs = new Map();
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
  const slides = players.map(() => ({ x: 0, y: 0, at: null }));
  const toys = players.map((p, seat) => {
    warm(p.plushie, MOODS, '-head');
    return h('div', { class: `ah-toy seat${p.seat}` }, h('em', { html: BLAZE }), h('i'), h('span'), h('u'), rings[seat].node, h('b', {}, 'z', h('small', {}, 'z')));
  });
  const maze = h('div', { class: 'ah-maze' }, ground, food, snack, toys, ghosts, curtains, extras, sign);

  const hands = [h('i', { class: 'ah-hour' }), h('i', { class: 'ah-minute' })];
  const score = h('b', { class: 'brass-text' }, '0');
  const night = h('small');
  const candles = h('div', { class: 'ah-candles', html: CANDELABRA });
  root.append(
    h('div', { class: 'ah-night' }),
    maze,
    h('div', { class: 'ah-left' }, h('div', { class: 'ah-clock' }, hands), h('div', { class: 'ah-score' }, score, night)),
    h('div', { class: 'ah-right' }, candles),
    h('div', { class: 'ah-dawn' }),
  );
  put(snack, SNACK.x, SNACK.y);
  put(sign, SNACK.x, SNACK.y);
  const tallies = players.map((p) => {
    const tally = h('span', { class: 'ah-tally' }, '0');
    cast.el(p.id).querySelector('.cast-stool').append(tally);
    return tally;
  });

  function lay(game) {
    ground.innerHTML = drawRoom(game.maze);
    curtains.replaceChildren(...game.maze.curtains.flatMap((y) => [0, WIDE - 1].map((x) => {
      const drape = h('i', { class: x ? 'right' : '' });
      put(drape, x ? x - 0.42 : 0.42, y);
      return drape;
    })));
    snack.replaceChildren(picture(SNACKS[game.room].picture));
  }

  function serve(game) {
    crumbs = new Map();
    game.food.forEach((what, at) => {
      if (!what) return;
      const node = what === DRINK ? h('div', { class: 'ah-drink' }, picture('cocktail-glass')) : h('i', { class: 'ah-crumb' });
      put(node, at % WIDE, Math.floor(at / WIDE));
      crumbs.set(at, node);
    });
    food.replaceChildren(...crumbs.values());
  }

  function clearPlates(game) {
    let eaten = 0;
    for (const [at, node] of crumbs) {
      if (game.food[at]) continue;
      node.remove();
      crumbs.delete(at);
      eaten++;
    }
    if (eaten) play('crumb', game.left);
  }

  const moodOf = (toy, game) => (toy.down || toy.away ? 'sleepy' : game.phase === 'lost' ? 'oops' : game.brave || game.phase === 'cleared' ? 'joy' : 'happy');

  function drawToy(node, toy, seat, game) {
    const mood = moodOf(toy, game);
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
    const slide = slideOf(toy, seat);
    put(node, toy.x + slide.x, toy.y + slide.y);
  }

  function slideOf({ x, y }, seat) {
    const slide = slides[seat];
    const now = performance.now();
    if (slide.at) {
      const fade = Math.exp((slide.when - now) / SLIDE_MS);
      const [dx, dy] = [slide.at.x - x, slide.at.y - y];
      const far = Math.hypot(dx, dy);
      const isJump = far > JUMP[0] && far < JUMP[1];
      slide.x = (slide.x + (isJump ? dx : 0)) * fade;
      slide.y = (slide.y + (isJump ? dy : 0)) * fade;
    }
    Object.assign(slide, { at: { x, y }, when: now });
    return slide;
  }

  function drawGhost(node, one, game) {
    set(node, 'is', one.state === 'eyes' || one.state === 'in' ? 'eyes' : one.scared ? (game.brave < ENDING ? 'ending' : 'scared') : 'calm');
    set(node, 'dir', one.dir);
    set(node, 'home', one.state === 'den');
    put(node, one.x, one.y);
  }

  function drawClock({ level, room, helping, left, served }) {
    const share = Math.min(1, (helping + 1 - left / served) / rulesFor(level, room, players.length).helpings);
    hands[0].style.transform = `rotate(${(room + share) * 30}deg)`;
    hands[1].style.transform = `rotate(${share * 360}deg)`;
  }

  function draw(game) {
    const { state: now } = game;
    if (shown.maze !== now.maze) lay(now);
    courage = rulesFor(now.level, now.room, players.length).brave;
    const isBrave = now.brave > 0;
    const beat = isBrave && now.phase === 'play' && now.brave < ENDING ? Math.ceil(now.brave * 2) : 0;
    if (beat && beat !== shown.beat) play('chip');
    if (shown.isBrave !== isBrave) maze.classList.toggle('ah-brave', isBrave);
    if (shown.food !== now.food) serve(now);
    if (shown.left !== now.left || shown.maze !== now.maze) {
      clearPlates(now);
      drawClock(now);
    }
    if (shown.ghosts !== now.ghosts.length) ghosts.replaceChildren(...now.ghosts.map(({ kind }) => h('div', { class: 'ah-ghost', html: ghost(kind) })));
    const total = game.total();
    if (shown.total !== total) {
      score.textContent = total.toLocaleString('en-GB');
      tallies.forEach((tally, seat) => { tally.textContent = now.toys[seat].points.toLocaleString('en-GB'); });
    }
    shown = { maze: now.maze, food: now.food, left: now.left, ghosts: now.ghosts.length, total, isBrave, beat };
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

  function talk({ level, room, phase, down }) {
    const isFirst = level === 0 && room === 0 && phase === 'ready';
    players.forEach((p, seat) => {
      const hint = isFirst && seat < 2 ? ['Eat it all.', 'Mind the ghosts.'][seat] : down[seat] && players.length <= FEW && phase === 'play' ? 'Wake me!' : null;
      cast.say(p.id, hint);
      cast.mood(p.id, down[seat] ? 'sleepy' : phase === 'lost' ? 'oops' : state.brave || phase === 'cleared' ? 'joy' : 'happy');
    });
  }

  function gain({ points, x, y, seat }) {
    const node = h('div', { class: `ah-gain seat${seat}` }, h('b', {}, points.toLocaleString('en-GB')));
    put(node, x, y);
    extras.append(node);
    node.firstChild.addEventListener('animationend', () => node.remove());
  }

  let frame = requestAnimationFrame(function loop() {
    const game = live();
    if (game) draw(game);
    frame = requestAnimationFrame(loop);
  });

  const MOMENTS = {
    caught({ seat }) { play('no'); play('thump'); replay(maze, 'ah-jolt'); cast.shake(players[seat].id); },
    woke({ seat }) { play('wake', seat); cast.hop(players[seat].id); },
    drink({ seat }) { play('cheers'); cast.hop(players[seat].id); replay(maze, 'ah-glow'); explain(); },
    boo(e) { play('gulp'); gain(e); },
    snack(e) { play('yes'); gain(e); },
    helping() { play('chip'); announce('More, please'); },
    cleared() { play('yes'); replay(maze, 'ah-glow'); },
    lost() { play('whoosh'); },
  };

  return {
    update(next) {
      state = next;
      const { level, room, candles: burning, phase, paused, alone } = state;
      night.textContent = `Night ${level + 1}`;
      candles.querySelectorAll('.ah-candle').forEach((candle, i) => candle.classList.toggle('out', i >= burning));
      maze.classList.toggle('ah-still', paused || alone);
      root.classList.toggle('ah-morning', phase === 'cleared' && room === ROOMS - 1);
      root.classList.toggle('ah-out', !burning);
      showSign();
      talk(state);
      const heat = state.brave ? 1 : 0;
      if (heat !== heard) tune('afterhours', heat);
      heard = heat;
    },
    event: (e) => MOMENTS[e.type]?.(e),
    close: () => cancelAnimationFrame(frame),
  };
}
