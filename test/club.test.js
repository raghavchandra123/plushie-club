import test from 'node:test';
import assert from 'node:assert/strict';
import { Club } from '../docs/club.js';

const plushies = ['henry', 'dino', 'pugly', 'brock'];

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
  tick(now, here) { this.here = here; }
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

test('a plushie can only be picked once, and there is room for as many people as plushies', () => {
  const { club } = pair();
  assert.equal(club.join({ plushie: 'pugly' }).player.seat, 2);
  assert.equal(club.scene, 'menu');
  assert.equal(club.join({ plushie: 'henry' }).error, 'taken');
  assert.equal(club.join({ plushie: 'brock' }).player.seat, 3);
  assert.equal(club.join({ plushie: 'brock' }).error, 'taken');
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
  assert.equal(club.join({ plushie: 'henry' }).error, 'taken');
});

test('leaving frees the seat and goes back to the lobby', () => {
  const { club, a, b } = pair();
  club.leave(a.id);
  assert.equal(club.scene, 'lobby');
  assert.equal(club.join({ plushie: 'pugly' }).player.seat, 1);
  assert.equal(club.publicState().players.find((p) => p.id === b.id).seat, 0);
  assert.equal(club.scene, 'menu');
});

test('with two or more left, the menu stays when someone leaves', () => {
  const { club, a } = pair();
  club.join({ plushie: 'pugly' });
  club.leave(a.id);
  assert.equal(club.scene, 'menu');
  assert.deepEqual(club.players.map((p) => [p.plushie, p.seat]), [['dino', 0], ['pugly', 1]]);
});

test('everyone who is there plays, and nobody who is not', () => {
  const { club, a, b } = pair();
  const c = club.join({ plushie: 'pugly' }).player;
  club.open('tap', Tap);
  assert.deepEqual(club.game.players, [a.id, b.id, c.id]);
  assert.deepEqual(club.publicState().lineup, [a.id, b.id, c.id]);
  club.home();
  club.disconnect(a.id);
  club.open('tap', Tap);
  assert.deepEqual(club.game.players, [b.id, c.id]);
  assert.deepEqual(club.game.toys, ['dino', 'pugly']);
  club.home();
  club.disconnect(b.id);
  club.open('tap', Tap);
  assert.deepEqual(club.game.players, [a.id, b.id, c.id], 'one person is not a game, so the others are waited for');
});

test('whoever comes in during a game watches, and plays the next one', () => {
  const { club, a, b } = pair();
  club.open('tap', Tap);
  const c = club.join({ plushie: 'pugly' }).player;
  assert.equal(club.scene, 'game');
  assert.equal(club.privateState(c.id), null);
  club.act(c.id, { do: 'tap' });
  assert.equal(club.game.taps, 0);
  assert.deepEqual(club.publicState().lineup, [a.id, b.id]);
  for (let i = 0; i < 3; i++) club.act(a.id, { do: 'tap' });
  club.open('tap', Tap);
  assert.deepEqual(club.publicState().lineup, [a.id, b.id, c.id]);
});

test('someone who only watches can leave without ending the game', () => {
  const { club, a, b } = pair();
  club.open('tap', Tap);
  const c = club.join({ plushie: 'pugly' }).player;
  assert.equal(club.isPlaying(c.id), false);
  club.leave(c.id);
  assert.equal(club.scene, 'game');
  assert.equal(club.isPlaying(a.id) && club.isPlaying(b.id), true);
});

test('the turn to start goes round everyone', () => {
  const { club, a } = pair();
  club.join({ plushie: 'pugly' });
  const firsts = [];
  for (let round = 0; round < 4; round++) {
    club.open('tap', Tap);
    firsts.push(club.game.first);
    for (let i = 0; i < 3; i++) club.act(a.id, { do: 'tap' });
  }
  assert.deepEqual(firsts, [0, 1, 2, 0]);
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
  assert.deepEqual(next.publicState().lineup, [a.id, b.id]);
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

test('a game is told who is still there', () => {
  const { club, a, b } = pair();
  club.open('tap', Tap);
  club.join({ plushie: 'pugly' });
  club.tick(1);
  assert.deepEqual(club.game.here, [a.id, b.id]);
  club.disconnect(a.id);
  club.tick(2);
  assert.deepEqual(club.game.here, [b.id]);
});

test('only people in the room can play', () => {
  const { club } = pair();
  club.open('tap', Tap);
  club.act('stranger', { do: 'tap' });
  club.act(club.players[0].id, null);
  assert.equal(club.publicState().game.taps, 0);
});

test('while the club rests its game is told that nobody is here, at the last moment it knew', () => {
  const { club, a, b } = pair();
  club.rest();
  club.open('tap', Tap);
  const seen = [];
  club.game.tick = (now, here) => seen.push([now, here.length]);
  club.tick(5000);
  club.rest();
  club.tick(65_000);
  assert.deepEqual(seen, [[5000, 2], [5000, 0], [65_000, 2]]);
  for (const one of [a, b, a]) club.act(one.id, { do: 'tap' });
  club.rest();
  assert.equal(seen.length, 3);
});
