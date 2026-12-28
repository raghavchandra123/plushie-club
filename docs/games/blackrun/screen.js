import { nameOf } from '../../art/plushies.js';
import { h } from '../../shared/ui.js';
import { createBoard, createRail, createRuns } from './board.js';
import { createCamera, everybody } from './camera.js';
import { createCount } from './count.js';
import { createPiste } from './piste.js';

const MOST = { pixels: 1920 * 1080, puffs: 420, flakes: 200 };

export function mount(root, { players, play, tune, live }) {
  const runs = createRuns();
  const board = createBoard(players, runs.node);
  const rail = createRail(players);
  const count = createCount({ play, tune });
  const sign = h('div', { class: 'br-sign', hidden: true });
  const piste = createPiste(root, {
    players, swatches: rail.dots, camera: createCamera(everybody), most: MOST, play, live,
    onDraw(game, riders) {
      board.show(game.state, game.over);
      count.show(game.state);
      rail.show(riders);
    },
  });
  root.append(board.node, rail.node, count.node, sign);

  return {
    update(state) {
      const { phase, alone, is } = state;
      const gone = players.filter((_, seat) => is[seat] === 'away');
      sign.hidden = !alone;
      if (alone) sign.textContent = `Waiting for ${gone.length > 1 ? 'the others' : nameOf(gone[0]?.plushie ?? players[0].plushie)}`;
      runs.update(state);
      board.update(state);
      count.update(state);
      root.classList.toggle('br-home', phase === 'home');
    },
    event(e) {
      piste.event(e);
      if (e.type === 'crash') board.shake(e.seat);
    },
    close: piste.close,
  };
}
