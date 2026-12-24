import test from 'node:test';
import assert from 'node:assert/strict';
import { packet, publishPacket, createReader } from '../docs/net/relay.js';
import { cleanCode, newCode, openRoom } from '../docs/net/room.js';
import { createInbox } from '../docs/net/inbox.js';
import { createTime } from '../docs/net/time.js';

const join = (...parts) => Uint8Array.from(parts.flatMap((p) => [...p]));

test('packets survive being split and stuck together', () => {
  const long = new Uint8Array(20_000).map((_, i) => i % 251);
  const stream = join(publishPacket('a/b', Uint8Array.of(1, 2, 3)), publishPacket('a/c', long), packet(0xd0, []));
  for (const size of [1, 7, 1000, stream.length]) {
    const got = [];
    const read = createReader((kind, body) => got.push([kind, body]));
    for (let i = 0; i < stream.length; i += size) read(stream.slice(i, i + size));
    assert.deepEqual(got.map(([kind]) => kind), [3, 3, 13]);
    assert.deepEqual([...got[0][1].slice(5)], [1, 2, 3]);
    assert.deepEqual([...got[1][1].slice(5)], [...long]);
  }
});

test('room codes are easy to read and forgiving to type', () => {
  for (let i = 0; i < 200; i++) assert.match(newCode(), /^[A-HJKMNP-Z2-9]{6}$/);
  assert.equal(cleanCode(' k7q-f2m '), 'K7QF2M');
  assert.equal(cleanCode('#K7QF2M'), 'K7QF2M');
  assert.equal(cleanCode('K7QF2'), null);
  assert.equal(cleanCode('K7QF20'), null);
  assert.equal(cleanCode(''), null);
});

test('only people with the code can read a room', async () => {
  const [host, phone, stranger] = await Promise.all(['K7QF2M', 'K7QF2M', 'K7QF2N'].map(openRoom));
  assert.equal(host.id, phone.id);
  assert.notEqual(host.id, stranger.id);
  assert.equal(host.id.includes('K7QF2M'), false);
  const sealed = await host.seal('hello');
  assert.equal(await phone.open(sealed), 'hello');
  assert.equal(await stranger.open(sealed), null);
  assert.equal(await phone.open(Uint8Array.of(1, 2, 3)), null);
});

test('a message arriving on several paths counts once', () => {
  const got = [];
  const receive = createInbox((from, type, msg) => got.push(`${from}:${msg.v}`));
  const say = (f, n, v) => JSON.stringify({ f, n, m: [{ type: 'place', v }] });
  for (const raw of [say('a', 1, 'x'), say('a', 1, 'x'), say('b', 1, 'y'), say('a', 3, 'z'), say('a', 2, 'w'), say('a', 3, 'z')]) receive(raw);
  assert.deepEqual(got, ['a:x', 'b:y', 'a:z', 'a:w']);
});

test('an old snapshot never replaces a newer one', () => {
  const got = [];
  const receive = createInbox((from, type, msg) => got.push(msg.v));
  const say = (n, type, v) => JSON.stringify({ f: 'host', n, m: [{ type, v }] });
  receive(say(2, 'state', 'new'));
  receive(say(1, 'state', 'old'));
  receive(say(3, 'you', 'mine'));
  receive(say(4, 'state', 'newest'));
  assert.deepEqual(got, ['new', 'mine', 'newest']);
});

test('a message that could not be used yet is taken when it comes round again', () => {
  const got = [];
  let ready = false;
  const receive = createInbox((from, type, msg, n) => { if (!ready) return false; got.push([type, n]); });
  const raw = JSON.stringify({ f: 'a', n: 5, m: [{ type: 'place' }] });
  receive(raw);
  ready = true;
  receive(raw);
  receive(raw);
  assert.deepEqual(got, [['place', 5]]);
});

test('a late repeat is reported, so the sender can be told to stop', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const repeats = [];
  const receive = createInbox(() => {}, (from, n) => repeats.push([from, n]));
  const raw = JSON.stringify({ f: 'a', n: 5, m: [{ type: 'place' }] });
  receive(raw);
  receive(raw);
  assert.deepEqual(repeats, []);
  t.mock.timers.tick(700);
  receive(raw);
  assert.deepEqual(repeats, [['a', 5]]);
});

test('junk is ignored', () => {
  const got = [];
  const receive = createInbox((...args) => got.push(args));
  for (const raw of ['', 'null', '[]', '{}', '{"f":1,"n":1,"m":[]}', '{"f":"a","n":"1","m":[{"type":"x"}]}', '{"f":"a","n":1,"m":[null,{"type":4}]}', '{"f":"a","n":2,"m":7}']) receive(raw);
  assert.deepEqual(got, []);
});

test('a phone tells the time by the quickest of the last few messages', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const time = createTime();
  assert.equal(time.now(), 1000);
  // The TV is five seconds ahead, and its messages are on their way for 200, 20 and 150 milliseconds.
  for (const way of [200, 20, 150]) time.hear(6000 - way);
  assert.equal(time.now(), 5980);
  for (let i = 0; i < 10; i++) time.hear(6000 - 90);
  assert.equal(time.now(), 5910, 'an old one does not count for ever');
});
