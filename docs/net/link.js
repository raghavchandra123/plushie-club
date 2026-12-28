import { createInbox } from './inbox.js';
import { createAnswerer, createCaller } from './direct.js';
import { openRelay } from './relay.js';
import { openRoom } from './room.js';
import { createTime } from './time.js';

export const RELAYS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://iot.coreflux.cloud:443/mqtt',
];
const HERE_MS = 2000;
const LOST_MS = 6000;
const RESEND_MS = 700;
const EXPIRE_MS = 10_000;
const ONE_SHOT = new Set(['here', 'bye']);
// What is played is sent twice, because one lost message would make a swipe wait for the slower paths.
const AGAIN_MS = 25;

const shortId = () => crypto.randomUUID().slice(0, 8);

async function openPaths(code, { topicsFor, onRaw, onUp }) {
  const room = await openRoom(code);
  const base = `plushies/${room.id}`;
  const relays = RELAYS.map((url) => openRelay(url, {
    topics: topicsFor(base),
    onUp,
    onMessage: async (bytes) => {
      const raw = await room.open(bytes);
      if (raw !== null) onRaw(raw);
    },
  }));
  const wake = () => { if (!document.hidden) relays.forEach((r) => r.wake()); };
  document.addEventListener('visibilitychange', wake);
  addEventListener('online', wake);
  addEventListener('pageshow', wake);
  return {
    base,
    relays,
    async publish(topic, raw) {
      const bytes = await room.seal(raw);
      for (const relay of relays) relay.publish(topic, bytes);
    },
    close() {
      document.removeEventListener('visibilitychange', wake);
      removeEventListener('online', wake);
      removeEventListener('pageshow', wake);
      relays.forEach((r) => r.close());
    },
  };
}

export async function hostRoom(code, { onMessage, onOnline }) {
  const me = `${Date.now()}.${shortId()}`;
  let n = 0;
  const pack = (msgs) => JSON.stringify({ f: me, n: ++n, m: msgs });
  const confirm = (cid, id) => to(cid, { type: 'got', id });
  const onRaw = createInbox((cid, type, msg, id) => {
    if (type === 'offer') return void answerer.offer(cid, msg);
    if (onMessage(cid, msg) === false) return false;
    if (!ONE_SHOT.has(type)) confirm(cid, id);
  }, confirm);
  const paths = await openPaths(code, {
    topicsFor: (base) => [`${base}/host`],
    onRaw,
    onUp: () => {},
  });
  const to = (cid, ...msgs) => {
    const raw = pack(msgs);
    answerer.send(cid, raw);
    paths.publish(`${paths.base}/${cid}`, raw);
  };
  const answerer = createAnswerer({ signal: to, onRaw });
  let upAt = Date.now();
  const watch = setInterval(() => {
    if (paths.relays.some((r) => r.up)) upAt = Date.now();
    onOnline(Date.now() - upAt < LOST_MS);
  }, 1000);
  return {
    to,
    toAll(cids, ...msgs) {
      const raw = pack(msgs);
      for (const cid of cids) answerer.send(cid, raw);
      paths.publish(`${paths.base}/all`, raw);
    },
    // Only down the direct line, if there is one.
    whisper(cid, msg) {
      if (!answerer.isOpen(cid)) return false;
      answerer.send(cid, pack([msg]));
      return true;
    },
    forget: answerer.hangUp,
    status: () => ({ relays: paths.relays.map((r) => r.up), direct: answerer.isOpen }),
    close() {
      clearInterval(watch);
      answerer.close();
      paths.close();
    },
  };
}

export function joinRoom(code, { hello, onMessage, onStatus }) {
  const me = shortId();
  const startedAt = Date.now();
  let n = 0;
  let paths = null;
  let host = null;
  let heardAt = 0;
  const time = createTime();
  let status = null;

  const unconfirmed = new Map();

  const transmit = (raw) => {
    caller.send(raw);
    paths?.publish(`${paths.base}/host`, raw);
  };
  const send = (msg) => {
    const raw = JSON.stringify({ f: me, n: ++n, m: [msg] });
    transmit(raw);
    return raw;
  };
  const here = () => send({ type: 'here', ...hello() });
  const isOlder = (a, b) => parseInt(a, 10) < parseInt(b, 10);

  const onRaw = createInbox((from, type, msg) => {
    if (host && from !== host && isOlder(from, host)) return;
    heardAt = Date.now();
    if (from !== host) {
      host = from;
      here();
      caller.dial();
    }
    if (type === 'answer') return void caller.answer(msg);
    if (type === 'got') return void unconfirmed.delete(msg.id);
    if (type === 'state') time.hear(msg.state.now);
    onMessage(msg);
  });
  const caller = createCaller({ signal: send, onRaw });

  openPaths(code, {
    topicsFor: (base) => [`${base}/all`, `${base}/${me}`],
    onRaw,
    onUp: (up) => { if (up) here(); },
  }).then((opened) => {
    paths = opened;
    if (paths.relays.some((r) => r.up)) here();
  });

  setInterval(here, HERE_MS);
  setInterval(() => {
    for (const [id, { raw, at }] of unconfirmed) {
      if (Date.now() - at > EXPIRE_MS) unconfirmed.delete(id);
      else transmit(raw);
    }
  }, RESEND_MS);
  setInterval(() => {
    const up = Date.now() - (heardAt || startedAt) < LOST_MS;
    if (up !== status) onStatus(status = up);
  }, 500);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    here();
    if (host && !caller.isOpen) caller.dial();
  });
  addEventListener('pagehide', () => send({ type: 'bye' }));

  return {
    send(type, data = {}) {
      const raw = send({ type, ...data });
      setTimeout(() => caller.send(raw), AGAIN_MS);
      unconfirmed.set(n, { raw, at: Date.now() });
    },
    now: time.now,
  };
}
