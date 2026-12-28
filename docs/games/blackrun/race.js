import { createBoard, createRail, createRuns } from './board.js';
import { createCamera, only } from './camera.js';
import { createCount } from './count.js';
import { createPiste } from './piste.js';

const MOST = { pixels: 1_100_000, puffs: 160, flakes: 60 };

// The race itself on a phone, when there is no TV to show it. The camera stays with the owner's own sled.
export function createRace(root, { me, players, play, tune, live }) {
  let sled = null;
  const runs = createRuns();
  const board = createBoard(players);
  const rail = createRail(players);
  const count = createCount({ play, tune });
  const piste = createPiste(root, {
    players, own: me.seat, swatches: rail.dots, camera: createCamera(only(me.seat)), most: MOST, play, live,
    onDraw(game, riders) {
      sled = game.state.sleds[me.seat];
      board.show(game.state, game.over);
      count.show(game.state);
      rail.show(riders);
    },
  });
  rail.dots[me.seat].classList.add('br-mine');
  root.classList.add('br-solo');
  root.append(rail.node, runs.node, count.node, board.node);

  return {
    update(state) {
      runs.update(state);
      board.update(state);
      count.update(state);
      root.classList.toggle('br-home', state.phase === 'home');
    },
    event: piste.event,
    // The host tells of a fall that my thumb still prevented, if its message was on the way for longer than that.
    isWrong: (e) => e.type === 'crash' && e.seat === me.seat && Boolean(sled) && !sled.tumble,
    close: piste.close,
  };
}
