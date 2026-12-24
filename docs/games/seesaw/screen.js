import { plushie } from '../../art/plushies.js';
import { ICONS } from '../../shared/icons.js';
import { h, replay, wait } from '../../shared/ui.js';
import { MOST_PIECES, cues } from './cues.js';
import { SEAT, heap, tiltFor } from './physics.js';
import { looseButton } from './scenery.js';
import { SIGNS } from './signs.js';
import { across, createStage } from './stage.js';
import { sticker } from './sticker.js';

const BIG = { wide: 13.4, tall: 12.4 };
const SMALL = { wide: 7.4, tall: 7.4 };
const way = (side) => (side ? 1 : -1);
const cutOut = ({ src }) => h('span', {}, h('img', { src, alt: '', draggable: 'false' }));

function fit({ wide, tall }, room) {
  const scale = Math.min(room.wide / wide, room.tall / tall);
  return { wide: wide * scale, tall: tall * scale };
}

export function mount(root, { players, cast, play }) {
  const stage = createStage(root, play);
  const { sign, jar, front, sound, at } = stage;
  let state = null;
  let shown = null;
  let cuts = null;
  let telling = false;
  let bubbles = [null, null];
  let placed = [];

  function say(seat, key, content) {
    if (bubbles[seat]?.key === key) return;
    bubbles[seat] = { key, content };
    cast.say(players[seat].id, content);
  }

  async function ask() {
    const { at: number, of, things, pile, points } = state;
    shown = number;
    cuts = null;
    const loaded = await Promise.all(things.map((t) => sticker(t.picture)));
    if (shown !== number) return;
    cuts = loaded;
    telling = false;
    stage.clear();
    jar.fill(points);
    sign.replaceChildren(
      h('b', {}, pile === undefined ? 'Which is heavier?' : `How many ${things[pile].many}?`),
      h('span', { class: 'ss-steps' }, Array.from({ length: of }, (_, i) => h('i', { class: i < number ? 'done' : i === number ? 'now' : '' }))),
    );
    replay(sign, 'ss-swing');
    things.forEach((thing, side) => {
      stage.label(side, thing.name);
      const box = fit(loaded[side], side === pile ? SMALL : BIG);
      at(0.3 + side * 0.3, () => { placed[side] = stage.drop(cutOut(loaded[side]), { x: way(side) * SEAT }, box, () => sound('thump')); });
    });
    react();
  }

  function react() {
    if (state.truth && !telling) return tell();
    if (state.truth) return;
    players.forEach(({ id }, seat) => {
      const locked = state.locked[seat];
      cast.mood(id, locked ? 'happy' : 'think');
      say(seat, locked ? 'locked' : 'thinking', locked ? h('span', { class: 'ss-tick', html: ICONS.tick }) : null);
    });
  }

  // ---- the answer ----

  function tell() {
    const { truth, phase, points, pile } = state;
    const art = cuts;
    const t = cues(state.ask, truth.average);
    telling = true;
    stage.restart();
    at(t.show, () => {
      sound('pop');
      players.forEach(({ id }, seat) => {
        const answer = truth.answers[seat];
        cast.mood(id, 'happy');
        say(seat, 'answer', h('span', { class: 'ss-answer' }, pile === undefined ? cutOut(art[answer]) : h('b', {}, answer)));
      });
    });
    at(t.pin, () => stage.release(truth.big));
    at(t.weights, () => {
      sound('pluck', 5);
      truth.weights.forEach((weight, side) => front.append(h('div', { class: 'ss-tag felt', style: across(way(side) * SEAT) }, weight)));
    });
    if (pile === undefined) at(t.verdict, () => judge(truth));
    else rain(t, truth, pile, art[pile]);
    at(t.verdict + 0.4, () => collect(truth, points, pile));
    if (phase === 'told') stage.skip(t.told + 3);
  }

  function judge({ right }) {
    players.forEach(({ id }, seat) => {
      cast.mood(id, right[seat] ? 'joy' : 'oops');
      if (right[seat]) cast.hop(id);
      else cast.shake(id);
      bubbles[seat].content.append(h('i', { class: right[seat] ? 'ss-right' : 'ss-wrong', html: right[seat] ? ICONS.tick : ICONS.cross }));
    });
    sound(right.includes(true) ? 'yes' : 'no');
  }

  function rain(t, { answers, average, count, gained, big }, pile, art) {
    const { box, spots } = heap(Math.min(average, MOST_PIECES), art);
    const side = way(pile);
    const number = h('b', {}, average);
    const ours = h('div', { class: 'ss-ours ss-hidden' }, number);
    front.append(ours);
    let landed = 0;

    function another() {
      landed++;
      const now = landed === spots.length ? average : Math.max(1, Math.round((average * landed) / spots.length));
      number.textContent = now;
      stage.tip(side * tiltFor(now / count));
      if (landed > 1) sound('pluck', Math.floor((landed / spots.length) * 12));
    }

    at(t.fly, () => {
      if (stage.isQuiet()) return;
      sound('whoosh');
      answers.forEach((n, seat) => stage.fly(h('div', { class: `ss-chip seat${seat}` }, n), bubbles[seat].content, ours, { ms: (t.merge - t.fly) * 1000 }));
    });
    at(t.merge, () => {
      ours.classList.remove('ss-hidden');
      sound('stitch', 7);
    });
    at(t.rain, () => {
      if (average > 1) Object.assign(placed[pile].aim, box, { x: side * SEAT + spots[0].x });
      another();
    });
    spots.slice(1).forEach((spot, i) => at(t.rain + (i + 1) * t.gap, () => {
      const piece = cutOut(art);
      piece.style.setProperty('--turn', `${((i * 53) % 37) - 18}deg`);
      stage.drop(piece, { x: side * SEAT + spot.x, h: spot.h }, box, another);
    }));
    at(t.verdict, () => {
      front.append(h('div', { class: 'ss-sum' }, h('i', { html: big ? SIGNS.times : SIGNS.about }), h('b', {}, count), h('i', { html: big ? SIGNS.about : SIGNS.times })));
      players.forEach(({ id }) => {
        cast.mood(id, ['oops', 'happy', 'joy', 'joy'][gained]);
        if (gained > 1) cast.hop(id);
        if (!gained) cast.shake(id);
      });
      sound(gained ? 'yes' : 'no');
      if (gained === 3) stage.cheer();
    });
  }

  // The points hop into the jar as buttons.
  async function collect({ right, gained }, points, pile) {
    if (stage.isQuiet()) return jar.fill(points + gained);
    const from = pile === undefined ? right.flatMap((ok, seat) => (ok ? [bubbles[seat].content] : [])) : Array(gained).fill(front.querySelector('.ss-sum'));
    for (const [i, el] of from.entries()) {
      stage.fly(h('div', { class: 'ss-loose', html: looseButton(points + i) }), el, jar.node, { ms: 750, arc: 5, end: 0.7 }).then(() => {
        jar.fill(points + i + 1);
        sound('stitch', 4 + i * 2);
      });
      await wait(230);
    }
  }

  function finale() {
    shown = 'over';
    stage.clear();
    root.classList.add('ss-finale');
    players.forEach((p, seat) => {
      say(seat, 'over', null);
      const rider = h('div', { class: 'ss-rider', html: plushie(p.plushie, 'joy') });
      at(0.5 + seat * 0.3, () => stage.drop(rider, { x: way(seat) * 14.5 }, { wide: 13, tall: 14.3 }, () => sound('thump')));
    });
    jar.fill(state.points);
    at(1.2, () => stage.drop(jar.node, { x: 0 }, { wide: 9.3, tall: 11 }, () => sound('stitch', 9)));
    at(2, () => stage.rock());
  }

  return {
    update(next) {
      state = next;
      if (state.phase === 'over') {
        if (shown !== 'over') finale();
      } else if (state.at !== shown) ask();
      else if (cuts) react();
    },
    event(e) {
      if (e.type !== 'locked') return;
      cast.hop(e.by);
      sound('pluck', 3);
    },
    close: stage.close,
  };
}
