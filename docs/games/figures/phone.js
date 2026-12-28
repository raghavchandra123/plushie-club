import { nameOf, plushieHead } from '../../art/plushies.js';
import { ICONS } from '../../shared/icons.js';
import { standings } from '../../shared/standings.js';
import { createTaps } from '../../shared/taps.js';
import { createTimers, h, replay } from '../../shared/ui.js';
import { createCompany } from '../../shared/company.js';
import { COUNT_MS, LARGE, TOLD_MS } from './logic.js';
import { URGENT_MS, createTune, isUnderWay, playDeal, playTelling, soundOf, tellingOrder } from './moments.js';
import { createPlate } from './plate.js';
import { SIGNS, TILES, combine, follow } from './sums.js';
import { awayFrom, face, kindOf, sumLine } from './tiles.js';

const RESEND_MS = 700;

export function mount(root, { me, players, send, buzz, now, hasTV, play, tune }) {
  const taps = createTaps();
  const timers = createTimers();
  const setTune = createTune(tune);
  const company = hasTV ? null : createCompany(players, me);
  let state = null;
  let mine = null;
  let round = null;
  let way = [];
  let n = 0;
  let best = null;
  let isDone = false;
  let sentAt = 0;
  // The tile and the sign that are waiting for a second tile.
  let held = null;
  let sign = null;
  let told = null;
  let isTold = false;
  // What the target says while the tiles are turned over, and who has told what they made.
  let aim = '?';
  let plates = [];

  const clock = h('b', { class: 'fg-clock display' });
  const count = h('span', { class: 'fg-count' });
  const score = h('b', { class: 'fg-score display' }, '0');
  const target = h('div', { class: 'fg-target display' });
  const sand = h('i');
  const close = h('p', { class: 'fg-close' });
  const sums = h('div', { class: 'fg-sums' });
  const slots = Array.from({ length: TILES }, (_, slot) => h('button', { class: 'fg-tile', type: 'button', onclick: () => tapTile(slot) }));
  const signs = SIGNS.map((one) => h('button', { class: 'fg-sign', type: 'button', 'data-sign': one, onclick: () => tapSign(one) }, one));
  const undo = h('button', { class: 'fg-tool', type: 'button', 'aria-label': 'Undo', html: ICONS.undo, onclick: () => change(way.slice(0, -1)) });
  const clear = h('button', { class: 'fg-tool', type: 'button', 'aria-label': 'Start again', html: ICONS.again, onclick: () => change([]) });
  const done = h('button', { class: 'plate fg-done', type: 'button', onclick: toggleDone });
  const pad = h('div', { class: 'fg-pad' }, close, h('div', { class: 'fg-tiles' }, slots), h('div', { class: 'fg-signs' }, signs), sums, h('div', { class: 'fg-tools' }, undo, clear, done));
  const other = h('div', { class: 'fg-other' });
  root.append(h('div', { class: 'fg-top' }, clock, !hasTV && count, score), h('div', { class: 'fg-phone' }, h('div', { class: 'fg-head' }, target, h('div', { class: 'fg-sand' }, sand)), company?.node, pad, other));

  const secondsLeft = () => Math.max(0, state.ends === null ? state.left : state.ends - now()) / 1000;
  const isOpen = () => state.phase === 'count' && state.ends !== null && secondsLeft() > 0 && !isDone && best?.away !== 0;

  // Which number lies where: what two tiles make takes the place of the second one.
  function layOut() {
    const places = Array.from({ length: TILES }, (_, i) => i);
    way.forEach(([one, two], step) => {
      places[places.indexOf(one)] = null;
      places[places.indexOf(two)] = TILES + step;
    });
    return places;
  }
  const values = () => follow(state.tiles, way).values;

  function submit() {
    sentAt = Date.now();
    send({ do: 'work', way, n, round });
  }

  function change(next) {
    if (!isOpen() || (!next.length && !way.length)) return;
    way = next;
    n++;
    held = null;
    sign = null;
    taps.back(3);
    buzz(10);
    submit();
    draw();
  }

  function tapTile(slot) {
    const place = layOut()[slot];
    if (!isOpen() || place === null) return;
    buzz(10);
    if (held === null || !sign || held === place) {
      held = held === place ? null : place;
      if (held === null) sign = null;
      taps.swipe(slot);
      return draw();
    }
    const all = values();
    const made = combine(all[held], all[place], sign);
    if (made === null) {
      replay(slots[slot], 'fg-no');
      taps.bad();
      buzz(60);
      return;
    }
    way = [...way, [held, place, sign]];
    n++;
    held = TILES + way.length - 1;
    sign = null;
    const away = Math.abs(state.target - made);
    if (away < (best?.away ?? Infinity)) {
      best = { value: made, away };
      replay(close, 'fg-better');
    }
    if (away) taps.swipe(slot + 4);
    else {
      held = null;
      taps.good(10);
      buzz([30, 40, 30, 40, 90]);
    }
    submit();
    draw();
    replay(slots[slot], 'fg-made');
  }

  function tapSign(one) {
    if (!isOpen()) return;
    if (held === null) return replay(pad, 'fg-nudge');
    sign = sign === one ? null : one;
    taps.back(6);
    buzz(10);
    draw();
  }

  function toggleDone() {
    if (state.phase !== 'count') return;
    isDone = !isDone;
    held = null;
    sign = null;
    buzz(20);
    send({ do: 'done', done: isDone, round });
    draw();
  }

  // ---- what is on the screen ----

  function drawPad() {
    const isDealt = state.phase !== 'pick';
    const places = isDealt ? layOut() : [];
    const all = isDealt ? values() : [];
    const isHit = best?.away === 0;
    slots.forEach((slot, i) => {
      const place = places[i] ?? null;
      const value = place === null ? null : all[place];
      slot.className = `fg-tile ${value === null ? 'gone' : place < TILES ? kindOf(value) : 'made'}${place !== null && place === held ? ' held' : ''}`;
      slot.style.setProperty('--i', i);
      const print = value === null ? '' : String(value);
      if (slot.dataset.value !== print) {
        slot.dataset.value = print;
        slot.replaceChildren(...value === null ? [] : [face(value)]);
      }
    });
    signs.forEach((button) => {
      button.classList.toggle('held', button.dataset.sign === sign);
      button.classList.toggle('ready', held !== null && !sign);
    });
    close.replaceChildren(...isHit ? [h('b', {}, 'On the nose!')] : best ? ['Closest ', h('b', {}, best.value), `, ${best.away} away`] : ['Make this number']);
    close.classList.toggle('hit', isHit);
    const lines = way.map(([one, two, by], step) => {
      const [a, b] = [Math.max(all[one], all[two]), Math.min(all[one], all[two])];
      return sumLine({ a, b, sign: by, makes: all[TILES + step] });
    });
    sums.replaceChildren(...lines);
    undo.disabled = clear.disabled = !way.length || isHit || isDone;
    done.hidden = isHit;
    done.textContent = isDone ? 'Keep trying' : 'Done';
    pad.classList.toggle('resting', isDone || isHit);
  }

  const large = (count) => h('button', { class: 'fg-choice', type: 'button', 'aria-label': `${count} large`, 'data-large': count, onclick: () => { buzz(20); taps.good(3); send({ do: 'large', n: count, round }); } },
    Array.from({ length: TILES }, (_, i) => h('i', { class: i < count ? 'large' : 'small' }, i < count ? LARGE[3 - i] : '')));

  function drawPick() {
    const { chooser } = state;
    if (chooser === me.seat) return [h('h2', { class: 'display' }, 'How many large ones?'), h('div', { class: 'fg-choices' }, [0, 1, 2, 3, 4].map(large))];
    return [h('div', { class: `fg-who seat${chooser}`, html: plushieHead(players[chooser].plushie, 'think') }), h('h2', { class: 'display' }, `${nameOf(players[chooser].plushie)} is choosing`)];
  }

  // Whoever has it, and who has had enough.
  function drawCompany() {
    company.update(state.scores);
    players.forEach(({ plushie }, seat) => {
      const face = company.faces[seat];
      const how = state.phase !== 'count' ? 'happy' : state.found[seat] ? 'joy' : state.done[seat] ? 'shh' : 'think';
      if (face.dataset.how === how) return;
      face.dataset.how = how;
      face.innerHTML = plushieHead(plushie, how) + (how === 'joy' ? `<i>${ICONS.tick}</i>` : '');
    });
  }

  // What everybody made, the closest on top. Each one turns up when it is told, and the points come after the last.
  function drawPlates({ answers }) {
    const most = Math.max(...state.scores);
    plates = players.map((player, seat) => {
      const plate = createPlate(player);
      const { gained } = answers[seat];
      plate.tell(answers[seat]);
      plate.score.textContent = state.scores[seat] - (isTold ? 0 : gained);
      if (isTold && gained) plate.win(gained);
      plate.node.classList.toggle('lead', isTold && most > 0 && state.scores[seat] === most);
      plate.node.classList.toggle('mine', player.id === me.id);
      plate.node.classList.toggle('untold', !isTold);
      return plate;
    });
    return h('div', { class: `fg-plates${players.length > 4 ? ' pairs' : ''}` }, tellingOrder(answers).reverse().map((seat) => plates[seat].node));
  }

  // The TV tells first who came closest, and the phones say no more than their own number until then. Without one they tell it.
  function drawShow() {
    const { answers, example } = state.show;
    const own = answers[me.seat];
    const winner = own.gained ? me.seat : answers.findIndex(({ gained }) => gained);
    const closest = winner < 0 ? null : answers[winner];
    const waysTo = example ? { sums: example, whose: 'It could be done' } : closest && { sums: closest.sums, whose: winner === me.seat ? 'Your way' : `${nameOf(players[winner].plushie)}’s way` };
    const card = isTold && waysTo && h('div', { class: 'card fg-way' }, h('h3', { class: 'display' }, waysTo.whose), waysTo.sums.map(sumLine));
    return [
      ...hasTV ? [
        h('div', { class: 'fg-own' }, own.value !== null && h('b', { class: 'display' }, own.value), h('span', {}, awayFrom(own)), isTold && h('em', { class: own.gained ? 'got' : '' }, `+${own.gained}`)),
        card,
      ] : [h('div', { class: 'fg-told' }, drawPlates(state.show), card)],
      isTold && !state.isLast && state.phase === 'show' && h('button', { class: 'plate fg-next', type: 'button', onclick: (e) => { e.currentTarget.disabled = true; buzz(20); send({ do: 'next', round }); } }, 'Next round'),
    ];
  }

  let shown = '';
  function draw() {
    const { phase } = state;
    root.dataset.phase = phase;
    const isPlaying = phase === 'count' || phase === 'deal';
    pad.hidden = !isPlaying;
    other.hidden = isPlaying;
    target.textContent = phase === 'pick' ? '?' : phase === 'deal' ? aim : state.target;
    count.textContent = `Round ${round + 1} of ${state.rounds}`;
    if (company) drawCompany();
    if (isPlaying) drawPad();
    const print = `${phase} ${round} ${state.chooser} ${isTold}`;
    if (print === shown) return;
    shown = print;
    if (!isPlaying) other.replaceChildren(...(phase === 'pick' ? drawPick() : drawShow()).filter(Boolean));
  }

  function tellTime() {
    if (!state) return;
    const isCounting = state.phase === 'count';
    const isWaiting = isCounting && state.ends === null;
    const seconds = isCounting ? secondsLeft() : 0;
    clock.textContent = isWaiting ? 'Waiting…' : isCounting ? Math.ceil(seconds) : '';
    clock.classList.toggle('hurry', isCounting && !isWaiting && seconds * 1000 <= URGENT_MS);
    count.hidden = isWaiting;
    setTune(state, seconds * 1000);
    sand.style.transform = `scaleX(${isCounting ? (seconds * 1000) / COUNT_MS : state.phase === 'deal' ? 1 : 0})`;
    pad.classList.toggle('shut', isCounting && !isOpen());
  }
  const timer = setInterval(tellTime, 100);

  // A new round starts afresh, and a phone that was away goes on where it was.
  function begin() {
    ({ round } = state);
    ({ way, n, best, done: isDone } = mine);
    held = null;
    sign = null;
    isTold = false;
    aim = '?';
    clearTimeout(told);
    told = null;
  }

  // The target spins on every phone at the moment it does on a TV. The tiles are turned over by the pad itself.
  function deal() {
    const say = (what) => { aim = what; target.textContent = what; };
    playDeal({
      timers,
      play,
      turn() {},
      spin: say,
      land() {
        say(state.target);
        replay(target, 'fg-land');
      },
    });
  }

  function tell() {
    const reveal = (seat) => {
      plates[seat].node.classList.remove('untold');
      replay(plates[seat].node, 'fg-in');
    };
    playTelling(state.show.answers, { timers, play, answer: reveal });
  }

  return {
    update(next, own) {
      const isFirst = !state;
      const before = state?.phase;
      state = next;
      mine = own;
      if (round !== next.round && own.round === next.round) begin();
      if (round !== next.round) return;
      if (before !== state.phase && state.phase !== 'over') timers.clear();
      if (!hasTV && state.phase === 'deal' && before !== 'deal') {
        if (isFirst && isUnderWay(state, now())) aim = state.target;
        else deal();
      }
      if (state.phase === 'count' && own.n < n && Date.now() - sentAt > RESEND_MS) submit();
      if (state.show && !told) {
        if (isFirst) isTold = true;
        else if (!hasTV) tell();
        told = setTimeout(() => {
          isTold = true;
          const { answers } = state.show;
          const { gained } = answers[me.seat];
          if (gained) taps.good(gained);
          else if (!isFirst) play(answers.some((one) => one.gained) ? 'cheers' : 'no');
          buzz(gained ? [30, 40, 60] : 30);
          score.textContent = state.scores[me.seat];
          if (gained) replay(score, 'fg-up');
          draw();
        }, isFirst ? 0 : TOLD_MS);
      }
      if (!state.show || isFirst) score.textContent = state.scores[me.seat];
      if (before && before !== state.phase && (state.phase === 'count' || (state.phase === 'pick' && state.chooser === me.seat))) buzz(60);
      draw();
      tellTime();
    },
    event(e) {
      const sound = soundOf(e);
      if (sound && e.by !== me.id) play(sound);
    },
    sheet() {
      const { scores } = state;
      const most = Math.max(...scores);
      return standings(players.map((player, seat) => ({ player, about: nameOf(player.plushie), score: scores[seat], isFirst: most > 0 && scores[seat] === most })).sort((a, b) => b.score - a.score));
    },
    close() {
      taps.close();
      timers.clear();
      clearInterval(timer);
      clearTimeout(told);
    },
  };
}
