import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { MOODS, PLUSHIES, plushie, plushieHead } from '../docs/art/plushies.js';

const source = (html) => new URL(html.match(/src="([^"]+)"/)[1]);

test('every plushie has a picture of itself and of its head in every mood', () => {
  assert.equal(PLUSHIES.length, 8);
  for (const { id } of PLUSHIES) {
    for (const mood of MOODS) {
      assert.ok(existsSync(source(plushie(id, mood))), `${id} ${mood}`);
      assert.ok(existsSync(source(plushieHead(id, mood))), `${id} ${mood} head`);
    }
  }
});

test('a plushie is happy unless told otherwise', () => {
  assert.equal(plushie('henry'), plushie('henry', 'happy'));
  assert.equal(plushieHead('henry'), plushieHead('henry', 'happy'));
});
