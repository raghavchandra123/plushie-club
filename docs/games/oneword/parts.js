import { plushieHead } from '../../art/plushies.js';
import { ICONS } from '../../shared/icons.js';
import { h } from '../../shared/ui.js';

// Even seats are on the left of the TV, odd seats on the right.
export const sideOf = (player) => player.seat % 2;

const MOODS = { found: 'joy', missed: 'oops', held: 'think', own: 'happy' };

// A round sign on a card: whose hand is on it, who found it, whose word it is not, and at the end whose it was.
const sign = (what, player) => h('span', { class: `ow-sign ow-${what} ow-side${sideOf(player)} seat${player.seat}`, html: MOODS[what] ? plushieHead(player.plushie, MOODS[what]) : ICONS[what] ?? ICONS.skull });

export const capital = (word) => word[0].toUpperCase() + word.slice(1);

export const clueNumber = (n) => h('span', { class: 'ow-count' }, String(n));

export const pips = (n, got) => h('span', { class: `ow-pips${Math.max(n, got) > 4 ? ' many' : ''}`, 'aria-label': `${got} of ${n}` }, Array.from({ length: Math.max(n, got) }, (_, i) => h('i', { class: `${i < got ? 'got' : ''}${i < n ? '' : ' extra'}` })));

// How a card looks when it is all over: whose word it was, and what went wrong.
export function lookBack({ found, misses, miss, trap, maps }, players) {
  const on = (id) => players.find((p) => p.id === id);
  return (i) => {
    const kinds = [0, 1].map((side) => (i === miss && misses[side][i] ? ['missed', on(misses[side][i])] : [maps[side][i], players[side]])).filter(([kind]) => kind !== 'blank');
    return {
      classes: [i === trap && 'sprung', i === miss && 'missed', found[i] ? 'found' : !kinds.length && 'dead'].filter(Boolean),
      signs: i === trap ? [['sprung', players[0]], ...kinds] : kinds,
    };
  };
}

// What is at stake: a poker chip for every clue, hollow once spent, and a small card for every word, gold once found.
export function drawStakes(node, { limit, clues, found, left }) {
  const got = found.filter(Boolean).length;
  const key = `${clues.length} ${got}`;
  if (node.dataset.key === key) return;
  node.dataset.key = key;
  node.replaceChildren(
    h('span', { class: 'ow-chips' }, Array.from({ length: limit }, (_, i) => h('i', { class: i < limit - clues.length ? '' : 'spent' }))),
    h('span', { class: 'ow-tally' }, Array.from({ length: got + left }, (_, i) => h('i', { class: i < got ? 'got' : '' }))));
}

// About how wide a word is, in ems, from how wide its thin, usual and wide letters are.
const ems = (word, thin, usual, wide) => [...word].reduce((sum, letter) => sum + ('ij'.includes(letter) ? thin : 'mw'.includes(letter) ? wide : usual), 0);

// How a word fits the room it has, in ems: long ones are set narrower, and only the very longest smaller too.
// Archivo at its narrowest is 62% wide, and half as much again at its normal width.
export function fit(word, room) {
  const narrow = ems(word, 0.25, 0.5, 0.7);
  return `font-stretch:${Math.min(88, Math.max(62, 62 + 76 * (room / narrow - 1)))}%;--fit:${Math.min(1, room / narrow)}`;
}

// The same for the display face, which has only one width.
export const fitDisplay = (word, room) => `--fit:${Math.min(1, room / ems(word, 0.35, 0.58, 0.92))}`;

// The 25 word cards, on the TV and on the phones.
export function createBoard(words, tag) {
  const cards = words.map((word, i) => h(tag, { class: 'card ow-card', type: tag === 'button' && tag, 'data-i': i, style: `--wave:${(i % 5) + Math.floor(i / 5)}` }, h('b', { style: fit(word, 3.8) }, word)));
  const drawn = [];
  return {
    node: h('div', { class: 'ow-board' }, cards),
    cards,
    // look(i) gives the card's classes, its signs as [what, player], and the players whose hands are on it.
    draw(look) {
      cards.forEach((card, i) => {
        const { classes, signs, hands = [] } = look(i);
        const key = JSON.stringify([classes, signs.map(([what, player]) => [what, player.seat]), hands.map((player) => player.seat)]);
        if (drawn[i] === key) return;
        drawn[i] = key;
        card.className = ['card ow-card', ...classes].join(' ');
        card.replaceChildren(card.querySelector('b'), ...signs.map((s) => sign(...s)));
        if (hands.length) card.append(h('span', { class: 'ow-hands' }, hands.map((player) => h('i', { class: `ow-side${sideOf(player)}` }, sign('held', player)))));
      });
    },
  };
}
