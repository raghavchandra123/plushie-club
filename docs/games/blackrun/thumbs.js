// The two thumbs of a phone: one says where on the piste to go, the other holds on to tuck.
const OFTEN_MS = 90;
const AGAIN_MS = 400;
const REPEATED_MS = 1200;
const LEAST = 0.025;
const INSET = 0.19;

const clamp = (x) => Math.max(-1, Math.min(1, x));

export function createThumbs(pad, tuck, { onRide, onShow }) {
  const now = { x: 0, tuck: false };
  let told = { x: 0, tuck: false };
  let [toldAt, changedAt] = [0, 0];
  let later = null;

  function tell() {
    clearTimeout(later);
    later = null;
    told = { ...now };
    toldAt = Date.now();
    onRide(Math.round(now.x * 1000) / 1000, now.tuck);
  }
  function change(next) {
    Object.assign(now, next);
    onShow(now);
    const isTuck = now.tuck !== told.tuck;
    if (!isTuck && Math.abs(now.x - told.x) < LEAST) return;
    changedAt = Date.now();
    const soon = toldAt + OFTEN_MS - Date.now();
    if (isTuck || soon <= 0) tell();
    else later ??= setTimeout(tell, soon);
  }

  // On a phone that stays upright everything is turned, so that its left is at the top of the screen.
  const upright = matchMedia('(orientation: portrait)');
  const at = ({ clientX, clientY }) => {
    const { left, top, width, height } = pad.getBoundingClientRect();
    const along = upright.matches ? (clientY - top) / height : (clientX - left) / width;
    return clamp((along - 0.5) / (0.5 - INSET));
  };
  const steerers = new Set();
  const holders = new Set();
  const onPad = {
    pointerdown(e) { pad.setPointerCapture(e.pointerId); steerers.add(e.pointerId); change({ x: at(e) }); },
    pointermove(e) { if (steerers.has(e.pointerId)) change({ x: at(e) }); },
    pointerup(e) { steerers.delete(e.pointerId); },
    pointercancel(e) { steerers.delete(e.pointerId); },
  };
  // A finger that slides off the button still holds it, until it is lifted.
  const letGo = (e) => { if (holders.delete(e.pointerId) && !holders.size) change({ tuck: false }); };
  const onTuck = {
    pointerdown(e) { tuck.setPointerCapture(e.pointerId); holders.add(e.pointerId); change({ tuck: true }); },
    pointerup: letGo, pointercancel: letGo, lostpointercapture: letGo,
  };
  const quiet = (e) => e.preventDefault();
  const listen = (node, all) => Object.entries(all).forEach(([type, does]) => node.addEventListener(type, does));
  listen(pad, { ...onPad, contextmenu: quiet, touchstart: quiet });
  listen(tuck, { ...onTuck, contextmenu: quiet, touchstart: quiet });
  const onHide = () => {
    if (!document.hidden) return;
    holders.clear();
    steerers.clear();
    if (now.tuck) change({ tuck: false });
  };
  document.addEventListener('visibilitychange', onHide);

  // One lost message must not matter, so what is held is said again.
  const repeat = setInterval(() => {
    if (Date.now() - toldAt >= AGAIN_MS && (now.tuck || Date.now() - changedAt < REPEATED_MS)) tell();
  }, AGAIN_MS / 4);

  return {
    // Before a run everybody stands somewhere, and that is where the thumb starts from.
    set(x) { now.x = clamp(x); told = { ...now }; onShow(now); },
    close() {
      clearInterval(repeat);
      clearTimeout(later);
      document.removeEventListener('visibilitychange', onHide);
    },
  };
}
