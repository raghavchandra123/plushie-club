import { nameOf, plushieHead } from '../../art/plushies.js';
import { ICONS } from '../../shared/icons.js';
import { h, replay } from '../../shared/ui.js';
import { createClock } from './clock.js';
import { COUNT_MS, DEAL_MS, TOLD_MS } from './logic.js';
import { TILES } from './sums.js';
import { awayFrom, face, kindOf, sumLine } from './tiles.js';

const URGENT_MS = 10_000;
const FLIP_FROM = 300;
const FLIP_EACH = 340;
const SPIN_MS = 1300;
const SPIN_EACH = 70;
const TELL_FROM = 500;

export function mount(root, { players, cast, play, tune }) {
  const timers = new Set();
  const later = (ms, what) => {
    const timer = setTimeout(() => { timers.delete(timer); what(); }, ms);
    timers.add(timer);
  };
  const names = players.map((p) => nameOf(p.plushie));
  let state = null;
  let round = null;
  let shownPhase = null;
  let isTold = true;
  let heard = '';
  let lastSecond = null;

  const clock = createClock();
  const count = h('div', { class: 'fg-round' });
  const cue = h('p', { class: 'fg-cue' });
  const tiles = Array.from({ length: TILES }, () => h('div', { class: 'fg-tile back' }));
  const ways = [0, 1].map((side) => h('div', { class: `card fg-way fg-way${side}`, hidden: true }));
  const plates = players.map(({ seat, plushie }) => {
    const number = h('b', { class: 'display' });
    const away = h('small');
    const gain = h('em');
    const score = h('b', { class: 'fg-score display' }, '0');
    const node = h('div', { class: `fg-plate seat${seat}` }, h('div', { class: 'fg-face', html: plushieHead(plushie) }), h('div', { class: 'fg-said' }, number, away), gain, score);
    return { node, number, away, gain, score };
  });
  const wide = players.length > 3 ? Math.ceil(players.length / 2) : players.length;
  root.classList.add(`fg-of${players.length === 2 ? 'two' : wide > 3 ? 'many' : 'few'}`);
  root.style.setProperty('--wide', wide);
  root.append(
    h('div', { class: 'fg-wall' }),
    count,
    h('div', { class: 'fg-middle' }, clock.node, h('div', { class: 'fg-shelf' }, cue, h('div', { class: 'fg-row' }, tiles)), h('div', { class: 'fg-plates' }, plates.map((p) => p.node))),
    ...ways,
  );

  function setTune(...wanted) {
    if (heard === wanted.join()) return;
    heard = wanted.join();
    tune(...wanted);
  }

  function turnOver(i) {
    const value = state.tiles[i];
    tiles[i].className = `fg-tile ${kindOf(value)}`;
    tiles[i].replaceChildren(face(value));
  }
  const layBacks = () => tiles.forEach((tile) => { tile.className = 'fg-tile back'; tile.replaceChildren(); });

  // The tiles are turned over one by one, and then the clock looks for a number.
  function deal() {
    layBacks();
    clock.say('?');
    tiles.forEach((tile, i) => later(FLIP_FROM + i * FLIP_EACH, () => {
      turnOver(i);
      replay(tile, 'fg-flip');
      play('card');
    }));
    const from = FLIP_FROM + TILES * FLIP_EACH + 150;
    for (let ms = 0; ms < SPIN_MS; ms += SPIN_EACH) later(from + ms, () => { clock.say(101 + Math.floor(Math.random() * 899)); play('crumb', ms / SPIN_EACH); });
    later(from + SPIN_MS, () => {
      clock.say(state.target);
      replay(clock.number, 'fg-land');
      play('yes');
    });
  }

  function lieOpen() {
    timers.forEach(clearTimeout);
    timers.clear();
    tiles.forEach((_, i) => turnOver(i));
    clock.say(state.target);
  }

  const moods = (moodOf) => players.forEach((p, seat) => cast.mood(p.id, moodOf(seat)));

  function clearPlates() {
    plates.forEach(({ node, number, away, gain }) => {
      node.classList.remove('won');
      number.textContent = away.textContent = gain.textContent = '';
    });
    ways.forEach((card) => { card.hidden = true; });
  }

  function answer(seat) {
    const { value, away } = state.show.answers[seat];
    plates[seat].number.textContent = value ?? '';
    plates[seat].away.textContent = awayFrom({ value, away });
  }

  function drawWay(card, sums, title, seat) {
    card.hidden = false;
    card.replaceChildren(h('h2', { class: 'display' }, seat === undefined ? h('i', { class: 'fg-bulb', html: ICONS.bulb }) : h('span', { class: `fg-face seat${seat}`, html: plushieHead(players[seat].plushie, 'joy') }), title), ...sums.map(sumLine));
  }

  // From whoever was furthest away to the closest, then the points, and then how it was done.
  function tell(isNow) {
    const { answers, example } = state.show;
    const order = [...answers.keys()].sort((a, b) => (answers[b].away ?? Infinity) - (answers[a].away ?? Infinity));
    const winners = order.filter((seat) => answers[seat].gained);
    const finish = () => {
      isTold = true;
      winners.forEach((seat) => {
        plates[seat].node.classList.add('won');
        plates[seat].gain.textContent = `+${answers[seat].gained}`;
        if (!isNow) cast.hop(players[seat].id);
      });
      moods((seat) => (winners.includes(seat) ? 'joy' : winners.length ? 'oops' : 'happy'));
      drawScores();
      const [first] = winners;
      if (first !== undefined) drawWay(ways[0], answers[first].sums, names[first], first);
      const others = winners.find((seat) => JSON.stringify(answers[seat].sums) !== JSON.stringify(answers[first].sums));
      if (example) drawWay(ways[1], example, 'It could be done');
      else if (others !== undefined) drawWay(ways[1], answers[others].sums, names[others], others);
      if (!isNow) play(winners.length ? 'cheers' : 'no');
    };
    if (isNow) {
      order.forEach(answer);
      return finish();
    }
    const each = (TOLD_MS - TELL_FROM - 500) / order.length;
    order.forEach((seat, i) => later(TELL_FROM + i * each, () => {
      answer(seat);
      replay(plates[seat].number.parentNode, 'fg-land');
      play('pluck', 2 + Math.round((i * 8) / order.length));
    }));
    later(TOLD_MS, finish);
  }

  function drawScores() {
    const most = Math.max(...state.scores);
    plates.forEach(({ node, score }, seat) => {
      const text = String(state.scores[seat]);
      if (score.textContent !== text) {
        score.textContent = text;
        replay(score, 'fg-up');
      }
      node.classList.toggle('lead', most > 0 && state.scores[seat] === most);
    });
  }

  // What one moment of a round looks like. Whoever switches the TV on in the middle sees it as it is by then.
  function enter(phase, isNow) {
    if (phase === 'pick') {
      lastSecond = null;
      isTold = true;
      layBacks();
      clearPlates();
      clock.say('?');
      moods((seat) => (seat === state.chooser ? 'think' : 'happy'));
      cast.turn(players[state.chooser].id);
      cast.say(players[state.chooser].id, h('div', { class: 'fg-asks' }, h('span', { class: 'fg-tile large' }, face('?')), h('span', { class: 'fg-tile' }, face('?'))));
      return;
    }
    cast.turn(null);
    players.forEach((p) => cast.say(p.id, null));
    clearPlates();
    if (phase === 'deal' && !isNow) return deal();
    lieOpen();
    if (phase === 'show' || phase === 'over') {
      isTold = false;
      tell(isNow);
    }
  }

  function drawCount() {
    state.found.forEach((isFound, seat) => {
      const text = isFound ? 'Got it!' : state.done[seat] ? 'Done' : '';
      if (plates[seat].number.textContent !== text) plates[seat].number.textContent = text;
    });
    moods((seat) => (state.found[seat] ? 'joy' : state.done[seat] ? 'shh' : 'think'));
  }

  function tellTime() {
    if (!state) return;
    const { phase, ends, left } = state;
    const ms = Math.max(0, ends === null ? left : ends - Date.now());
    const isCounting = phase === 'count';
    const isWaiting = isCounting && ends === null;
    clock.show(isCounting ? ms : phase === 'pick' || phase === 'deal' ? COUNT_MS : 0);
    root.classList.toggle('waiting', isWaiting);
    if (isCounting && !isWaiting) setTune('figures', ms <= URGENT_MS ? 2 : 1);
    else setTune('lounge', 1);
    cue.textContent = isWaiting ? 'Waiting for company' : '';
    const second = Math.ceil(ms / 1000);
    if (!isCounting || isWaiting || second === lastSecond) return;
    lastSecond = second;
    if (ms <= URGENT_MS && second) replay(clock.number, 'fg-beat');
  }
  const timer = setInterval(tellTime, 100);

  return {
    update(next) {
      const isFirst = !state;
      state = next;
      root.dataset.phase = next.phase;
      count.textContent = `Round ${next.round + 1} of ${next.rounds}`;
      const isDealing = next.phase === 'deal' && next.ends !== null && next.ends - Date.now() < DEAL_MS - 1000;
      if (round !== next.round || shownPhase !== next.phase) {
        const isSame = next.phase === 'over' && shownPhase === 'show';
        round = next.round;
        shownPhase = next.phase;
        if (!isSame) enter(next.phase, isFirst && (next.phase !== 'deal' || isDealing));
      }
      if (next.phase === 'count') drawCount();
      if (isTold) drawScores();
      tellTime();
    },
    event(e) {
      if (e.type === 'found') {
        cast.hop(e.by);
        play('cheers');
      } else if (e.type === 'stop') play('gong');
      else if (e.type === 'start') play('chip');
    },
    close() {
      clearInterval(timer);
      timers.forEach(clearTimeout);
    },
  };
}
