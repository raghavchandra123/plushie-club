import { PLUSHIES } from './art/plushies.js';
import { Club } from './club.js';
import { GAMES, logicOf } from './games/index.js';
import { hostRoom } from './net/link.js';
import { cleanCode, newCode } from './net/room.js';

const BEAT_MS = 2000;
const GONE_MS = 7000;
const STALE_MS = 12 * 60 * 60_000;
// Goes up whenever a game in progress is saved in a new shape, because an older one could not go on then.
const SHAPE = 4;

export const club = new Club({ plushies: PLUSHIES.map((p) => p.id) });
export const phones = new Map();
export let link = null;

const saved = (key) => {
  try {
    return JSON.parse(localStorage.getItem(`plushies.${key}`));
  } catch {
    return null;
  }
};
const keep = (key, value) => localStorage.setItem(`plushies.${key}`, JSON.stringify(value));

// Runs the whole club in the TV's page. Only one tab can hold it, and the newest one wins.
export function hostClub({ onReady, onMessage, onOnline, onTakenOver }) {
  let clock = null;
  let lastState = '';
  let beatAt = 0;

  function flush() {
    const now = Date.now();
    const events = club.drain();
    const state = club.publicState();
    const print = JSON.stringify(state);
    const beat = now - beatAt >= BEAT_MS;
    if (print !== lastState || events.length || beat) {
      lastState = print;
      const msgs = [{ type: 'state', state: { ...JSON.parse(print), now } }];
      if (events.length) msgs.push({ type: 'events', events });
      link.toAll(phones.keys(), ...msgs);
      msgs.forEach(onMessage);
      keep('evening', { ...club.save(), shape: SHAPE });
    }
    for (const [cid, phone] of phones) {
      if (!phone.playerId) continue;
      const you = { id: phone.playerId, gameId: club.gameId, game: club.privateState(phone.playerId) };
      const mine = JSON.stringify(you);
      if (mine === phone.sent && !beat) continue;
      phone.sent = mine;
      link.to(cid, { type: 'you', you });
    }
    if (beat) beatAt = now;
  }

  async function open(gameId) {
    if (!GAMES.some((g) => g.id === gameId)) return;
    const Logic = await logicOf(gameId);
    club.open(gameId, Logic);
    club.tick(Date.now());
    flush();
  }

  const greet = (cid, player) => link.to(cid, player ? { type: 'joined', id: player.id, token: player.token } : { type: 'not-joined' });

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
      if (error) return link.to(cid, { type: 'join-failed', error });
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

  function tick() {
    const now = Date.now();
    for (const [cid, phone] of phones) if (now - phone.seenAt > GONE_MS) drop(cid);
    club.tick(now);
    flush();
  }

  function stop() {
    clock?.terminate();
    link?.close();
    onTakenOver();
  }

  async function run() {
    const code = cleanCode(saved('room')) ?? newCode();
    keep('room', code);
    const last = saved('evening');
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
    open,
    home() { club.home(); flush(); },
    again() { if (club.game?.over) open(club.gameId); },
    // For a game that never stands still: brings it up to this very moment, and hands it over to be drawn.
    live() {
      club.tick(Date.now());
      if (club.events.length) flush();
      return club.game;
    },
  };
}
