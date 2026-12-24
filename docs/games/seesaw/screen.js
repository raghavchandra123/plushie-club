import { nameOf, plushieHead } from '../../art/plushies.js';
import { h, replay } from '../../shared/ui.js';
import { chipsFor } from './cues.js';
import { arrange } from './layout.js';
import { createStage } from './stage.js';
import { sticker } from './sticker.js';
import { iron, weightOf } from './tag.js';

const leanOf = (sides) => sides[1].reduce((sum, t) => sum + t.share, 0) - sides[0].reduce((sum, t) => sum + t.share, 0);

export function mount(root, { players, cast, play }) {
  const names = players.map((p) => nameOf(p.plushie));
  const stage = createStage(root, { players, play, onSlam: slammed });
  const cuts = new Map();
  let state = null;
  let shown = { round: null, count: [0, 0], left: null };
  let loser = null;

  const cue = h('p', { class: 'ss-cue' });
  const seats = players.map(({ seat, plushie }) => {
    const backs = h('div', { class: 'ss-backs' });
    const chips = Array.from({ length: chipsFor(players.length) }, () => h('i', { class: 'ss-chip' }));
    return { backs, chips, node: h('div', { class: `ss-seat seat${seat}` }, players.length > 2 && h('div', { class: 'ss-face', html: plushieHead(plushie) }), h('div', { class: 'ss-holds' }, backs, h('div', { class: 'ss-score' }, chips))) };
  });
  const size = players.length > 4 ? 'crowd' : players.length > 2 ? 'few' : 'pair';
  root.classList.add(`ss-${size}`);
  // On either side of the plate, as the plushies sit: even seats left, odd seats right.
  const benches = [0, 1].map((side) => h('div', { class: `ss-bench ss-bench${side}` }, seats.filter((_, seat) => seat % 2 === side).map((seat) => seat.node)));
  const verdict = h('div', { class: 'card ss-verdict', hidden: true });
  stage.front.append(...benches, cue, verdict);

  function slammed() {
    loser = state.turn;
    cast.shake(players[loser].id);
    faces();
  }

  function faces() {
    const { phase, turn } = state;
    const calm = (seat) => (phase === 'fall' ? 'shh' : phase === 'move' && seat === turn ? 'think' : 'happy');
    players.forEach((p, seat) => cast.mood(p.id, loser === null ? calm(seat) : seat === loser ? 'oops' : 'joy'));
  }

  const pictures = () => state.sides.flat().map((t) => t.picture);
  const load = async (name) => { cuts.set(name, await sticker(name)); };

  // A thing is only drawn once its picture has been cut out, and then always as things are by then.
  function update(next) {
    state = next;
    const missing = pictures().filter((name) => !cuts.has(name));
    if (!missing.length) draw();
    else Promise.all(missing.map(load)).then(() => { if (pictures().every((name) => cuts.has(name))) draw(); });
  }

  function draw() {
    if (shown.round !== state.round) lay();
    place();
    if (state.phase !== 'fall' && stage.isBusy) stage.finish();
    tell();
  }

  function lay() {
    const isNew = !state.sides.flat().length;
    shown = { ...shown, round: state.round, count: [0, 0] };
    loser = null;
    stage.clear();
    stage.limit.replaceChildren(...weightOf(state.limit));
    if (isNew) replay(stage.plate, 'ss-announce');
    seats.forEach(({ backs }) => backs.replaceChildren());
  }

  // Puts on what is not there yet. Only the last thing can still be in the air.
  function place() {
    const spots = arrange(state.sides.map((side) => side.map((t) => ({ share: t.share, ...cuts.get(t.picture) }))));
    const settled = !['fall', 'crash', 'over'].includes(state.phase);
    const late = shown.count[0] + shown.count[1] === 0;
    const fresh = state.sides.flatMap((side, s) => side.slice(shown.count[s]).map((t, i) => ({ t, s, aim: spots[s][shown.count[s] + i] })));
    shown.count = state.sides.map((side) => side.length);
    stage.shelves.forEach((shelf, s) => shelf.classList.toggle('up', spots[s].some((spot) => spot.h > 0)));
    [0, 1].forEach((s) => stage.move(s, spots[s]));
    if (!fresh.length) return;
    const last = settled ? null : fresh.find(({ t }) => t.isLast);
    for (const item of fresh) if (item !== last) stage.stand(cuts.get(item.t.picture), item.s, item.aim);
    if (late || !last) stage.rest(leanOf(state.sides) - (last ? (last.s ? 1 : -1) * last.t.share : 0));
    if (last) stage.place(cuts.get(last.t.picture), last.s, last.aim, state.lean);
    if (last && state.phase !== 'fall') stage.finish();
  }

  function tell() {
    const { phase, turn, sides, backs, chips: left, crash } = state;
    root.dataset.phase = phase;
    const isOn = phase === 'move';
    sides.forEach((side, s) => stage.tagsOf(s).forEach((tag, i) => {
      const { weight, isLast } = side[i];
      tag.classList.toggle('ss-newest', isLast);
      if (weight && !tag.firstChild) tag.append(...weightOf(weight));
    }));
    seats.forEach(({ node, backs: row, chips }, seat) => {
      node.classList.toggle('on', isOn && turn === seat);
      drawBacks(row, backs[seat]);
      chips.forEach((chip, i) => {
        chip.classList.toggle('in', i < left[seat]);
        if (shown.left && i >= left[seat] && i < shown.left[seat]) replay(chip, 'ss-lost');
      });
    });
    shown.left = left;
    cue.className = `ss-cue seat${isOn || crash ? turn : 'x'}`;
    cue.textContent = cueFor(state);
    drawVerdict(crash);
    cast.turn(isOn ? players[turn].id : null);
    const isNew = isOn && state.round === 0 && sides.flat().length < players.length;
    players.forEach((p, seat) => cast.say(p.id, isNew && seat === turn ? 'Don’t tip it.' : null));
    faces();
  }

  function cueFor({ phase, turn, sides }) {
    if (phase === 'move') return `${names[turn]} to move`;
    if (phase === 'fall') return sides.flat().find((t) => t.isLast).name;
    if (phase === 'draw') return 'It held. Nobody loses a chip.';
    return `${names[turn]} loses a chip`;
  }

  // Cards leave from the row they came from: those with a weight on the back are things over the limit.
  function drawBacks(row, heavy) {
    const cards = [...row.children].filter((card) => !card.classList.contains('ss-played'));
    if (!cards.length && heavy.length) row.replaceChildren(...heavy.map((isHeavy) => h('i', { class: `ss-back${isHeavy ? ' heavy' : ''}` }, isHeavy && iron())));
    for (let extra = cards.length - heavy.length; extra > 0; extra--) {
      const isHeavy = cards.filter((card) => card.classList.contains('heavy')).length > heavy.filter(Boolean).length;
      const gone = cards.splice(cards.findLastIndex((card) => card.classList.contains('heavy') === isHeavy), 1)[0];
      gone.classList.add('ss-played');
      setTimeout(() => gone.remove(), 500);
    }
    [...row.children].filter((card) => !card.classList.contains('ss-played')).forEach((card, i) => card.style.setProperty('--i', i));
    row.style.setProperty('--n', heavy.length);
  }

  function drawVerdict(crash) {
    verdict.hidden = !crash;
    if (!crash || verdict.dataset.round === String(state.round)) return;
    verdict.dataset.round = state.round;
    verdict.classList.toggle('right', crash.side === 1);
    verdict.replaceChildren(
      h('img', { src: cuts.get(crash.picture).src, alt: '' }),
      h('span', {}, crash.name),
      h('b', {}, ...weightOf(crash.weight)),
      h('em', {}, `${crash.over} over`),
    );
  }

  return {
    update,
    event(e) {
      if (e.type === 'deal') play('card');
      else if (e.type === 'safe') play('pluck', 4);
      else if (e.type === 'draw') play('yes');
      else if (e.type === 'crash') play('chip');
    },
    close: () => stage.close(),
  };
}
