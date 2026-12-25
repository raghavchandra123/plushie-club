import test from 'node:test';
import assert from 'node:assert/strict';
import { boast } from '../docs/games/boasts.js';

test('nothing has been played yet', () => {
  for (const id of ['patchwork', 'oneword', 'figures', 'afterhours', 'nibbles', 'rowdy', 'blackrun']) assert.equal(boast(id, undefined, ['henry', 'peter']), '');
});

test('two people see how they stand at Six Figures', () => {
  const say = (wins) => boast('figures', { wins }, ['henry', 'peter']);
  assert.equal(say({ henry: 3, peter: 2 }), 'Mr. Henry 3–2');
  assert.equal(say({ peter: 1 }), 'Peter 1–0');
  assert.equal(say({ henry: 2, peter: 2 }), '2 all');
  assert.equal(say({ kenny: 4 }), '');
});

test('and on the Black Run', () => {
  assert.equal(boast('blackrun', { wins: { henry: 3, peter: 2 } }, ['henry', 'peter']), 'Mr. Henry 3–2');
  assert.equal(boast('blackrun', { wins: { henry: 1, peter: 3 } }, ['henry', 'peter', 'kenny']), 'Peter 3');
});

test('a larger company sees who has won the most', () => {
  const say = (wins) => boast('figures', { wins }, ['henry', 'peter', 'kenny']);
  assert.equal(say({ henry: 1, peter: 3 }), 'Peter 3');
  assert.equal(say({ henry: 2, peter: 2 }), '2 each');
  assert.equal(say({}), '');
});

test('scores and levels', () => {
  assert.equal(boast('patchwork', { best: 51 }, []), 'Best 51');
  assert.equal(boast('oneword', { level: 1 }, []), 'Level 2');
});

test('the longest word anybody ate at Nibbles', () => {
  assert.equal(boast('nibbles', { best: { word: 'sprinter', plushie: 'dino' } }, ['henry', 'peter']), 'Longest: sprinter');
  assert.equal(boast('nibbles', { best: null }, ['henry', 'peter']), '');
});

test('the fastest race at the hardest Sudoku that anybody finished', () => {
  const quick = { ms: 249_400, plushie: 'henry' };
  assert.equal(boast('rowdy', { best: { quick } }, []), 'Quick 4:09');
  assert.equal(boast('rowdy', { best: { quick, mean: { ms: 754_000, plushie: 'dino' } } }, []), 'Mean 12:34');
  assert.equal(boast('rowdy', { best: {} }, []), '');
});

test('every size of company has its own best at After Hours', () => {
  const book = { best: { 2: 12340, 5: 80100 }, level: 1 };
  assert.equal(boast('afterhours', book, ['henry', 'peter']), 'Best 12,340');
  assert.equal(boast('afterhours', book, ['henry', 'peter', 'kenny']), '');
});
