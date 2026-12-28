const SWIPE = 9;
const TURN = 16;
const PRESS_MS = 70;

const wayOf = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');

// The way a finger has gone since the last time, once that is far enough to mean something.
function follow(anchor, x, y) {
  const [dx, dy] = [x - anchor.x, y - anchor.y];
  if (Math.max(Math.abs(dx), Math.abs(dy)) < (anchor.swiped ? TURN : SWIPE)) return null;
  Object.assign(anchor, { x, y, swiped: true });
  return wayOf(dx, dy);
}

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
    const dir = follow(anchor, e.clientX, e.clientY);
    if (dir) give(dir);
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

// Without a pad only swipes count, anywhere and with any finger, so that a thumb that rests on the glass is not in the
// way of the other one. On a phone that stays upright everything is turned a quarter, so that its top is on the right.
export function swipes(area, go, isTurned) {
  const fingers = new Map();
  const at = ({ clientX, clientY }) => (isTurned() ? { x: clientY, y: -clientX } : { x: clientX, y: clientY });

  const down = (e) => fingers.set(e.pointerId, { ...at(e), swiped: false, given: null });
  function move(e) {
    const finger = fingers.get(e.pointerId);
    if (!finger) return;
    const { x, y } = at(e);
    const dir = follow(finger, x, y);
    if (!dir || dir === finger.given) return;
    finger.given = dir;
    go(dir);
  }
  const up = (e) => fingers.delete(e.pointerId);

  area.addEventListener('pointerdown', down);
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  return () => {
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', up);
  };
}
