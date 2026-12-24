import { h } from '../../shared/ui.js';

// The marks on the tape: every number up to 50, then in 2s, 5s, 10s and 20s, so every fifth mark is a round number.
const RUNS = [[50, 1], [100, 2], [200, 5], [500, 10], [1000, 20]];
export const MARKS = [1];
for (const [end, step] of RUNS) while (MARKS.at(-1) < end) MARKS.push(MARKS.at(-1) + step);
const LAST = MARKS.length - 1;
// Rem between two marks, and how many marks' worth of bare tape there is at each end.
export const GAP = 0.78;
const EDGE = 4;

// Where a number is along the tape, counted in marks. Numbers between two marks are part of the way.
export function placeOf(n) {
  const after = MARKS.findIndex((m) => m >= n);
  if (MARKS[after] === n) return after;
  return after - (MARKS[after] - n) / (MARKS[after] - MARKS[after - 1]);
}

const UNIT = 10;
const tapeSvg = () => {
  const wide = (LAST + 2 * EDGE) * UNIT;
  const ticks = MARKS.map((_, i) => `M${(i + EDGE) * UNIT} 0v${i % 5 === 4 || i === 0 ? 26 : 14}`).join('');
  const labels = MARKS.map((n, i) => (i % 5 === 4 || i === 0 ? `<text x="${(i + EDGE) * UNIT}" y="47">${n}</text>` : '')).join('');
  const tips = [0, wide - 11].map((x) => `<rect x="${x}" width="11" height="60"/>`).join('');
  return `<svg viewBox="0 0 ${wide} 60" style="width:${(wide / UNIT) * GAP}rem;height:${6 * GAP}rem">${tips}<path d="${ticks}"/>${labels}</svg>`;
};

// A tape measure to pull left and right under a pin. onTurn(n) is called whenever the number changes.
export function createTape({ start, onTurn }) {
  const strip = h('div', { class: 'ss-strip', html: tapeSvg() });
  const spools = [0, 1].map(() => h('i', { class: 'ss-spool' }));
  const node = h('div', { class: 'ss-tape' }, strip, h('i', { class: 'ss-needle' }), spools);
  let value = start;
  let place = placeOf(start);
  let hand = null;
  let frame = 0;

  function draw() {
    strip.style.transform = `translateX(${-(place + EDGE) * GAP}rem)`;
    spools.forEach((s) => s.style.setProperty('--turn', `${place * GAP}rem`));
  }

  function moveTo(next) {
    place = Math.max(0, Math.min(LAST, next));
    draw();
    const n = MARKS[Math.round(place)];
    if (n !== value) onTurn(value = n);
  }

  function glide(speed) {
    let last = performance.now();
    let going = Math.abs(speed) > 9 ? speed : 0;
    frame = requestAnimationFrame(function roll(now) {
      const seconds = Math.min(0.05, Math.max(0, now - last) / 1000);
      last = now;
      going *= Math.exp(-3.4 * seconds);
      if (Math.abs(going) > 4 && place > 0 && place < LAST) moveTo(place + going * seconds);
      else {
        going = 0;
        const rest = placeOf(value);
        place += (rest - place) * (1 - Math.exp(-18 * seconds));
        if (Math.abs(rest - place) < 0.01) {
          place = rest;
          draw();
          return;
        }
        draw();
      }
      frame = requestAnimationFrame(roll);
    });
  }

  node.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(frame);
    node.setPointerCapture(e.pointerId);
    hand = { id: e.pointerId, x: e.clientX, place, moved: false, trail: [[e.timeStamp, place]] };
  });
  node.addEventListener('pointermove', (e) => {
    if (hand?.id !== e.pointerId) return;
    const pulled = (hand.x - e.clientX) / (GAP * parseFloat(getComputedStyle(document.documentElement).fontSize));
    if (!hand.moved && Math.abs(pulled) < 0.35) return;
    hand.moved = true;
    moveTo(hand.place + pulled);
    hand.trail.push([e.timeStamp, place]);
  });
  const letGo = (e) => {
    if (hand?.id !== e.pointerId) return;
    const recent = hand.trail.filter(([time]) => e.timeStamp - time < 90);
    const [first, final] = [recent[0], recent.at(-1)];
    const speed = recent.length > 1 && final[0] > first[0] ? ((final[1] - first[1]) / (final[0] - first[0])) * 1000 : 0;
    hand = null;
    glide(speed);
  };
  node.addEventListener('pointerup', letGo);
  node.addEventListener('pointercancel', letGo);
  draw();

  return {
    node,
    get value() { return value; },
    // Stops the tape where it is.
    hold() {
      cancelAnimationFrame(frame);
      hand = null;
      place = placeOf(value);
      draw();
    },
    set(n) {
      cancelAnimationFrame(frame);
      value = n;
      glide(0);
    },
    close() { cancelAnimationFrame(frame); },
  };
}
