import { plushieHead } from '../../art/plushies.js';
import { h, replay } from '../../shared/ui.js';

// Everybody in a row on a phone without a TV, a number under each head and the best on the left. Whoever overtakes glides past.
export function createCompany(players, me) {
  const all = players.map(({ id, seat, plushie }) => {
    const face = h('span', { html: plushieHead(plushie) });
    const number = h('b', {}, '0');
    return { face, number, node: h('div', { class: `co-one seat${seat}${id === me.id ? ' mine' : ''}` }, face, number) };
  });

  return {
    node: h('div', { class: 'co-row', style: `--of:${players.length}` }, all.map((one) => one.node)),
    faces: all.map((one) => one.face),
    // The numbers put them in order, and whoever has most points is the first, once anybody has any.
    update(numbers, points = numbers) {
      const most = Math.max(...points);
      const order = [...numbers.keys()].sort((a, b) => numbers[b] - numbers[a]);
      all.forEach(({ node, number }, seat) => {
        node.style.setProperty('--at', order.indexOf(seat));
        node.classList.toggle('first', most > 0 && points[seat] === most);
        if (number.textContent === String(numbers[seat])) return;
        number.textContent = numbers[seat];
        replay(number, 'co-up');
      });
    },
  };
}
