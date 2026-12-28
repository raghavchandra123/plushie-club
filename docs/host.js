import { PLUSHIES } from './art/plushies.js';
import { Club } from './club.js';
import { GAMES, logicOf } from './games/index.js';
import { hostRoom } from './net/link.js';
import { cleanCode, newCode } from './net/room.js';
import { keep, recall } from './shared/store.js';

const BEAT_MS = 2000;
const GONE_MS = 7000;
// After a silence of its own that is so long, this page has been asleep.
const SLEPT_MS = 2500;
// A phone without a direct line gets the picture of a game that moves by a slower way, and so only every so many beats.
const SELDOM = 4;
// The phone that runs the club is one of its phones too.
const SELF = 'self';
const STALE_MS = 12 * 60 * 60_000;
// Goes up whenever a game in progress is saved in a new shape, because an older one could not go on then.
const SHAPE = 6;

export const club = new Club({ plushies: PLUSHIES.map((p) => p.id) });
export const phones = new Map();
export let link = null;

// Runs the whole club in this page, which is the TV's, or that of a phone whose owner plays too and then says hello.
// Only one tab can hold it, and the newest one wins.
export function hostClub({ onReady, onMessage, onOnline = () => {}, onTakenOver, hello = null }) {
  const hasTV = !hello;
  let clock = null;
  let lastState = '';
  let beatAt = 0;
  let tickedAt = Date.now();
  let isAsleep = false;
  let beats = 0;

  const to = (cid, msg) => (cid === SELF ? onMessage(structuredClone(msg)) : link.to(cid, msg));

  function flush() {
    const now = Date.now();
    const events = club.drain();
    const state = { ...club.publicState(), hasTV, host: phones.get(SELF)?.playerId ?? null, isAsleep };
    const print = JSON.stringify(state);
    const beat = now - beatAt >= BEAT_MS;
    if (print !== lastState || events.length || beat) {
      lastState = print;
      const msgs = [{ type: 'state', state: { ...JSON.parse(print), now } }];
      if (events.length) msgs.push({ type: 'events', events });
      link.toAll([...phones.keys()].filter((cid) => cid !== SELF), ...msgs);
      msgs.forEach(onMessage);
      keep('evening', { ...club.save(), shape: SHAPE });
    }
    for (const [cid, phone] of phones) {
      if (!phone.playerId) continue;
      const you = { id: phone.playerId, gameId: club.gameId, game: club.privateState(phone.playerId) };
      const mine = JSON.stringify(you);
      if (mine === phone.sent && !beat) continue;
      phone.sent = mine;
      to(cid, { type: 'you', you: JSON.parse(mine) });
    }
    if (beat) beatAt = now;
  }

  // What a game that never stands still looks like now, for phones that have to draw it themselves.
  function show() {
    const { game, opened } = club;
    if (hasTV || !game?.glimpse || game.over) return;
    beats++;
    const msg = { type: 'live', opened, at: game.clock, glimpse: game.glimpse() };
    for (const cid of phones.keys()) if (cid !== SELF && !link.whisper(cid, msg) && beats % SELDOM === 0) link.to(cid, msg);
  }

  async function open(gameId) {
    if (!GAMES.some((g) => g.id === gameId)) return;
    const Logic = await logicOf(gameId);
    club.open(gameId, Logic);
    club.tick(Date.now());
    flush();
  }

  const greet = (cid, player) => to(cid, player ? { type: 'joined', id: player.id, token: player.token } : { type: 'not-joined' });

  function drop(cid) {
    const { playerId } = phones.get(cid) ?? {};
    phones.delete(cid);
    link.forget(cid);
    if (playerId && ![...phones.values()].some((p) => p.playerId === playerId)) club.disconnect(playerId);
  }

  function here(cid, msg) {
    const isNew = !phones.has(cid);
    if (isNew) phones.set(cid, { playerId: msg.token ? club.reconnect(msg.token)?.id ?? null : null, sent: '' });
    const phone = phones.get(cid);
    phone.seenAt = Date.now();
    const player = club.player(phone.playerId);
    if (isNew || (player?.id ?? null) !== (msg.id ?? null)) greet(cid, player);
    if (isNew) beatAt = 0;
  }

  function onPhone(cid, msg) {
    if (msg.type === 'bye') return drop(cid);
    if (msg.type === 'here') return here(cid, msg);
    const phone = phones.get(cid);
    if (!phone) return false;
    phone.seenAt = Date.now();
    const player = club.player(phone.playerId);
    if (msg.type === 'join' && !player) {
      const { player: joined, error } = club.join(msg);
      if (error) return to(cid, { type: 'join-failed', error });
      phone.playerId = joined.id;
      return greet(cid, joined);
    }
    if (!player) return;
    if (msg.type === 'game') club.act(player.id, msg.act);
    else if (msg.type === 'open' && club.scene !== 'game') open(msg.game);
    else if (msg.type === 'again' && club.game?.over) open(club.gameId);
    else if (msg.type === 'home') club.home();
    else if (msg.type === 'leave' && !club.isPlaying(player.id)) {
      club.leave(player.id);
      phone.playerId = null;
      greet(cid, null);
    }
  }

  // Brings the club up to this very moment. Whatever happened while the page was asleep has not happened.
  function goOn() {
    const now = Date.now();
    if (now - tickedAt > SLEPT_MS) {
      club.rest();
      for (const phone of phones.values()) phone.seenAt = now;
    }
    tickedAt = now;
    if (phones.has(SELF)) phones.get(SELF).seenAt = now;
    for (const [cid, phone] of phones) if (now - phone.seenAt > GONE_MS) drop(cid);
    club.tick(now);
  }

  function tick() {
    if (!isAsleep) goOn();
    flush();
    show();
  }

  // Somebody who runs the club on their phone and looks at something else keeps everybody waiting.
  function sleep() {
    isAsleep = document.hidden;
    if (isAsleep) club.rest();
    else tickedAt = 0;
    flush();
  }

  function stop() {
    clock?.terminate();
    document.removeEventListener('visibilitychange', sleep);
    link?.close();
    onTakenOver();
  }

  async function run() {
    const code = cleanCode(recall('room')) ?? newCode();
    keep('room', code);
    keep('host', hasTV ? 'tv' : 'phone');
    const last = recall('evening');
    if (last?.shape === SHAPE && Date.now() - last.savedAt < STALE_MS) club.load(last, last.gameId && await logicOf(last.gameId));
    else if (last) club.remember(last);
    link = await hostRoom(code, {
      onOnline,
      onMessage(cid, msg) {
        const used = onPhone(cid, msg);
        flush();
        return used;
      },
    });
    onReady(code);
    if (hello) {
      here(SELF, hello());
      document.addEventListener('visibilitychange', sleep);
    }
    flush();
    clock = new Worker(new URL('./clock.js', import.meta.url));
    clock.onmessage = tick;
    return new Promise(() => {});
  }

  navigator.locks.request('plushie-club-tv', { steal: true }, run).catch((error) => {
    if (error.name !== 'AbortError') throw error;
    stop();
  });

  return {
    // What the owner of this phone does. It arrives a moment later, just as it would from any other phone.
    send(type, data = {}) {
      queueMicrotask(() => {
        onPhone(SELF, { type, ...structuredClone(data) });
        flush();
      });
    },
    now: Date.now,
    open,
    home() { club.home(); flush(); },
    again() { if (club.game?.over) open(club.gameId); },
    // For a game that never stands still: brings it up to this very moment, and hands it over to be drawn.
    live() {
      if (!isAsleep) goOn();
      if (club.events.length) flush();
      return club.game;
    },
  };
}
