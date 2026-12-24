const SWIPE = 9;
const TURN = 16;
const PRESS_MS = 70;

const wayOf = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');

// A swipe goes where the finger goes, and may turn as often as it likes without being lifted.
// A press that stays put means the arrow it is on. Whoever has just pressed one is obeyed at once the next time.
export function steer(area, pad, go) {
  let anchor = null;
  let given = null;
  let press = 0;
  let presses = false;

  const give = (dir) => {
    clearTimeout(press);
    if (dir !== given) go(dir);
    given = dir;
  };
  const arrowAt = ({ x, y }) => {
    const box = pad.getBoundingClientRect();
    return wayOf(x - box.left - box.width / 2, y - box.top - box.height / 2);
  };

  function down(e) {
    if (anchor) return;
    anchor = { id: e.pointerId, x: e.clientX, y: e.clientY, swiped: false };
    given = null;
    const at = arrowAt(anchor);
    if (presses) give(at);
    else press = setTimeout(() => give(at), PRESS_MS);
  }
  function move(e) {
    if (e.pointerId !== anchor?.id) return;
    const [dx, dy] = [e.clientX - anchor.x, e.clientY - anchor.y];
    if (Math.max(Math.abs(dx), Math.abs(dy)) < (anchor.swiped ? TURN : SWIPE)) return;
    Object.assign(anchor, { x: e.clientX, y: e.clientY, swiped: true });
    give(wayOf(dx, dy));
  }
  function up(e) {
    if (e.pointerId !== anchor?.id) return;
    if (!given) give(arrowAt(anchor));
    presses = !anchor.swiped;
    anchor = null;
  }

  area.addEventListener('pointerdown', down);
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  return () => {
    clearTimeout(press);
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', up);
  };
}
