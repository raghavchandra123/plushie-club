import { plushieHead } from '../../art/plushies.js';
import { ICONS } from '../../shared/icons.js';
import { h } from '../../shared/ui.js';

const MOODS = { found: 'joy', missed: 'oops', held: 'think', own: 'happy' };

// A round sign on a card: whose hand is on it, who found it, whose word it is not, and at the end whose it was.
const sign = (what, player) => h('span', { class: `ow-sign ow-${what} seat${player.seat}`, html: MOODS[what] ? plushieHead(player.plushie, MOODS[what]) : ICONS[what] ?? ICONS.skull });

export const capital = (word) => word[0].toUpperCase() + word.slice(1);

export const clueNumber = (n) => h('span', { class: 'ow-count' }, String(n));

export const pips = (n, got) => h('span', { class: 'ow-pips', 'aria-label': `${got} of ${n}` }, Array.from({ length: Math.max(n, got) }, (_, i) => h('i', { class: `${i < got ? 'got' : ''}${i < n ? '' : ' extra'}` })));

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

// How a word fits its card: long ones are set narrower, and only the very longest smaller too. A word's width in ems is
// near enough the sum of these at the font's narrowest, and half as much again at its normal width.
const ROOM = 3.8;
function fit(word) {
  const narrow = [...word].reduce((sum, letter) => sum + (letter === 'i' ? 0.25 : 'mw'.includes(letter) ? 0.7 : 0.5), 0);
  return `font-stretch:${Math.min(88, Math.max(62, 62 + 76 * (ROOM / narrow - 1)))}%;--fit:${Math.min(1, ROOM / narrow)}`;
}

// The 25 word cards, on the TV and on the phones.
export function createBoard(words, tag) {
  const cards = words.map((word, i) => h(tag, { class: 'card ow-card', type: tag === 'button' && tag, 'data-i': i, style: `--wave:${(i % 5) + Math.floor(i / 5)}` }, h('b', { style: fit(word) }, word)));
  const drawn = [];
  return {
    node: h('div', { class: 'ow-board' }, cards),
    cards,
    // look(i) gives the card's classes, and its signs as [what, player].
    draw(look) {
      cards.forEach((card, i) => {
        const { classes, signs } = look(i);
        const key = JSON.stringify([classes, signs.map(([what, player]) => [what, player.seat])]);
        if (drawn[i] === key) return;
        drawn[i] = key;
        card.className = ['card ow-card', ...classes].join(' ');
        card.replaceChildren(card.querySelector('b'), ...signs.map((s) => sign(...s)));
      });
    },
  };
}
