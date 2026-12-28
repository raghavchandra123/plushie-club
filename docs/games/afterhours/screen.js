import { h } from '../../shared/ui.js';
import { createFloor } from './floor.js';

const FEW = 4;

export function mount(root, { players, cast, play, tune, live }) {
  let shown = null;

  const score = h('b', { class: 'brass-text' }, '0');
  const night = h('small');
  const tallies = players.map((p) => {
    const tally = h('span', { class: 'ah-tally' }, '0');
    cast.el(p.id).querySelector('.cast-stool').append(tally);
    return tally;
  });
  const floor = createFloor(root, { players, play, tune, live, onDraw: count });
  root.append(
    floor.night,
    floor.maze,
    h('div', { class: 'ah-left' }, floor.clock, h('div', { class: 'ah-score' }, score, night)),
    h('div', { class: 'ah-right' }, floor.candles),
    floor.dawn,
  );

  function count(game) {
    const total = game.total();
    if (total === shown) return;
    shown = total;
    score.textContent = total.toLocaleString('en-GB');
    tallies.forEach((tally, seat) => { tally.textContent = game.state.toys[seat].points.toLocaleString('en-GB'); });
  }

  function talk({ level, room, phase, down, brave }) {
    const isFirst = level === 0 && room === 0 && phase === 'ready';
    players.forEach((p, seat) => {
      const hint = isFirst && seat < 2 ? ['Eat it all.', 'Mind the ghosts.'][seat] : down[seat] && players.length <= FEW && phase === 'play' ? 'Wake me!' : null;
      cast.say(p.id, hint);
      cast.mood(p.id, down[seat] ? 'sleepy' : phase === 'lost' ? 'oops' : brave || phase === 'cleared' ? 'joy' : 'happy');
    });
  }

  return {
    update(state) {
      night.textContent = `Night ${state.level + 1}`;
      floor.update(state);
      talk(state);
    },
    event(e) {
      floor.event(e);
      if (e.type === 'caught') cast.shake(players[e.seat].id);
      else if (e.type === 'woke' || e.type === 'drink') cast.hop(players[e.seat].id);
    },
    close: floor.close,
  };
}
