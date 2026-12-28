import { plushieHead, warm } from '../../art/plushies.js';
import { h, replay } from '../../shared/ui.js';
import { LENGTH } from './hill.js';
import { COUNTED_S, HOME_S, RUNS } from './logic.js';

// Which of the three runs it is.
export function createRuns() {
  const runs = Array.from({ length: RUNS }, (_, i) => h('i', {}, h('b', {}, String(i + 1))));
  return {
    node: h('div', { class: 'br-runs' }, runs),
    update({ run }) { runs.forEach((node, i) => node.classList.toggle('on', i <= run)); },
  };
}

// Who is where, and with how many points.
export function createBoard(players, title = null) {
  let print = '';
  const rows = players.map((p) => {
    warm(p.plushie, ['happy', 'joy', 'oops'], '-head');
    return h('div', { class: `br-row seat${p.seat}` },
      h('b', { class: 'br-place' }), h('span', { class: 'br-face', html: plushieHead(p.plushie) }), h('b', { class: 'br-points' }, '0'), h('i', { class: 'br-won' }));
  });
  return {
    node: h('div', { class: `br-board br-of${players.length > 4 ? '-many' : ''}` }, title, h('div', { class: 'br-rows', style: `--of:${players.length}` }, rows)),
    update({ is }) {
      rows.forEach((row, seat) => row.classList.toggle('br-away', is[seat] === 'away'));
    },
    show({ phase, timer, points, sleds, order }, isOver) {
      const isCounting = phase === 'home' && !isOver && HOME_S - timer < COUNTED_S;
      const sum = (seat) => points[seat] - (isCounting ? sleds[seat].won : 0);
      const isRunning = phase === 'run' || isCounting;
      const list = isRunning ? order : order.map((seat) => seat).sort((a, b) => points[b] - points[a]);
      const next = `${list} ${points} ${isCounting} ${phase}`;
      if (next === print) return;
      print = next;
      list.forEach((seat, at) => {
        const row = rows[seat];
        const place = isRunning ? at : list.findIndex((one) => points[one] === points[seat]);
        row.style.setProperty('--at', at);
        row.children[0].textContent = place + 1;
        row.children[2].textContent = sum(seat);
        row.children[3].textContent = isCounting && sleds[seat].won ? `+${sleds[seat].won}` : '';
        row.classList.toggle('br-first', place === 0 && (phase !== 'gate' || points[seat] > 0));
      });
    },
    shake: (seat) => replay(rows[seat].children[1], 'br-shook'),
  };
}

// How far it is still down to the lodge.
export function createRail(players) {
  const dots = players.map((p) => h('i', { class: `seat${p.seat}` }));
  return {
    node: h('div', { class: 'br-rail' }, dots),
    dots,
    show(riders) {
      riders.forEach(({ me }, seat) => {
        dots[seat].hidden = me.sled.away;
        dots[seat].style.top = `${Math.min(1, me.s / LENGTH) * 100}%`;
      });
    },
  };
}
