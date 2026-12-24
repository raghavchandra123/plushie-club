import test from 'node:test';
import assert from 'node:assert/strict';
import { Club } from '../docs/club.js';

const plushies = ['henry', 'dino', 'pugly'];

class Tap {
  constructor({ players, plushies: toys, round, first, keepsake }) {
    Object.assign(this, { players, toys, round, first, last: keepsake, taps: 0, events: [], over: false, result: null });
  }
  act(id, msg) {
    if (msg.do !== 'tap') return;
    this.taps++;
    this.events.push({ type: 'tapped', by: id });
    if (this.taps === 3) { this.over = true; this.result = { winners: [id], title: 'Tapped', note: '3 taps' }; this.keepsake = { taps: 3 }; }
  }
  tick() {}
  publicState() { return { taps: this.taps }; }
  privateState(id) { return { secret: `for ${id}` }; }
  save() { return { players: this.players, round: this.round, first: this.first, taps: this.taps }; }
  static load(saved) { return Object.assign(new Tap(saved), { taps: saved.taps }); }
}

const make = () => new Club({ plushies, rng: () => 0.5 });
const pair = () => {
  const club = make();
  const a = club.join({ plushie: 'henry' }).player;
  const b = club.join({ plushie: 'dino' }).player;
  return { club, a, b };
};

test('two people join, and the games appear once both are there', () => {
  const club = make();
  assert.equal(club.scene, 'lobby');
  const { player } = club.join({ plushie: 'henry' });
  assert.equal(player.seat, 0);
  assert.equal(club.scene, 'lobby');
  assert.equal(club.join({ plushie: 'dino' }).player.seat, 1);
  assert.equal(club.scene, 'menu');
});

test('a plushie can only be picked once, and there is room for two', () => {
  const { club } = pair();
  assert.equal(club.join({ plushie: 'pugly' }).error, 'full');
  const other = make();
  other.join({ plushie: 'henry' });
  assert.equal(other.join({ plushie: 'henry' }).error, 'taken');
  assert.equal(other.join({ plushie: 'nobody' }).error, 'unknown');
  assert.equal(other.join({}).error, 'unknown');
});

test('a phone that drops out gets its own seat back', () => {
  const { club, a } = pair();
  club.disconnect(a.id);
  assert.equal(club.publicState().players[0].online, false);
  assert.equal(club.scene, 'menu');
  assert.equal(club.reconnect(a.token).id, a.id);
  assert.equal(club.publicState().players[0].online, true);
  assert.equal(club.reconnect('made up'), null);
});

test('a different phone can take over from one that dropped out', () => {
  const { club, a } = pair();
  const old = a.token;
  club.disconnect(a.id);
  const { player } = club.join({ plushie: 'henry' });
  assert.equal(player.id, a.id);
  assert.notEqual(player.token, old);
  assert.equal(player.online, true);
  assert.equal(club.join({ plushie: 'henry' }).error, 'full');
});

test('leaving frees the seat and goes back to the lobby', () => {
  const { club, a, b } = pair();
  club.leave(a.id);
  assert.equal(club.scene, 'lobby');
  const { player } = club.join({ plushie: 'pugly' });
  assert.equal(player.seat, 0);
  assert.equal(club.publicState().players.find((p) => p.id === b.id).seat, 1);
  assert.equal(club.scene, 'menu');
});

test('a game runs, ends, and is remembered', () => {
  const { club, a, b } = pair();
  assert.deepEqual(club.drain().map((e) => e.type), ['joined', 'joined']);
  club.open('tap', Tap);
  assert.equal(club.scene, 'game');
  assert.deepEqual(club.game.players, [a.id, b.id]);
  assert.deepEqual(club.game.toys, ['henry', 'dino']);
  assert.equal(club.publicState().result, null);
  for (const id of [a.id, b.id, a.id]) club.act(id, { do: 'tap' });
  const state = club.publicState();
  assert.equal(state.game.taps, 3);
  assert.equal(state.over, true);
  assert.deepEqual(state.result, { winners: [a.id], title: 'Tapped', note: '3 taps' });
  assert.equal(state.keepsakes.tap.taps, 3);
  const events = club.drain();
  assert.deepEqual(events.map((e) => e.type), ['tapped', 'tapped', 'tapped', 'over']);
  assert.deepEqual(events.at(-1).winners, [a.id]);
  assert.deepEqual(club.drain(), []);
  club.act(a.id, { do: 'tap' });
  assert.equal(club.publicState().game.taps, 3);
});

test('playing again is the next round, and the other person starts', () => {
  const { club, a } = pair();
  club.open('tap', Tap);
  assert.deepEqual([club.game.round, club.game.first], [0, 0]);
  for (let i = 0; i < 3; i++) club.act(a.id, { do: 'tap' });
  club.open('tap', Tap);
  assert.deepEqual([club.game.round, club.game.first], [1, 1]);
  assert.equal(club.game.last.taps, 3);
  assert.equal(club.publicState().over, false);
  club.home();
  assert.equal(club.scene, 'menu');
  club.open('tap', Tap);
  assert.equal(club.game.round, 1);
});

test('games only open when two people are in', () => {
  const club = make();
  club.join({ plushie: 'henry' });
  club.open('tap', Tap);
  assert.equal(club.scene, 'lobby');
});

test('secrets only go to the phone they belong to', () => {
  const { club, a, b } = pair();
  club.open('tap', Tap);
  assert.equal(club.privateState(a.id).secret, `for ${a.id}`);
  const shared = JSON.stringify(club.publicState());
  assert.equal(shared.includes('secret'), false);
  assert.equal(shared.includes(a.token), false);
  assert.equal(shared.includes(b.token), false);
});

test('reloading the TV carries on where it was', () => {
  const { club, a, b } = pair();
  club.open('tap', Tap);
  club.act(a.id, { do: 'tap' });
  const saved = JSON.parse(JSON.stringify(club.save()));
  const next = make();
  next.load(saved, Tap);
  assert.equal(next.scene, 'game');
  assert.equal(next.gameId, 'tap');
  assert.equal(next.publicState().game.taps, 1);
  assert.equal(next.publicState().players.every((p) => !p.online), true);
  assert.equal(next.reconnect(b.token).plushie, 'dino');
  next.act(b.id, { do: 'tap' });
  assert.equal(next.publicState().game.taps, 2);
});

test('each game that opens has its own number, so screens know to start fresh', () => {
  const { club, a } = pair();
  club.open('tap', Tap);
  const first = club.publicState().opened;
  for (let i = 0; i < 3; i++) club.act(a.id, { do: 'tap' });
  club.open('tap', Tap);
  assert.notEqual(club.publicState().opened, first);
});

test('after a long break, people pick again but keep what they made', () => {
  const { club, a } = pair();
  club.open('tap', Tap);
  for (let i = 0; i < 3; i++) club.act(a.id, { do: 'tap' });
  const next = make();
  next.remember(JSON.parse(JSON.stringify(club.save())));
  assert.equal(next.scene, 'lobby');
  assert.equal(next.players.length, 0);
  assert.equal(next.publicState().keepsakes.tap.taps, 3);
  assert.equal(next.rounds.tap, 1);
});

test('only people in the room can play', () => {
  const { club } = pair();
  club.open('tap', Tap);
  club.act('stranger', { do: 'tap' });
  club.act(club.players[0].id, null);
  assert.equal(club.publicState().game.taps, 0);
});
