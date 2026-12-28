const REMEMBER = 400;
const REPEAT_MS = 500;
const SNAPSHOTS = new Set(['state', 'you', 'live']);

function parse(raw) {
  try {
    const { f, n, m } = JSON.parse(raw);
    return typeof f === 'string' && Number.isInteger(n) && Array.isArray(m) ? { f, n, m } : null;
  } catch {
    return null;
  }
}

// Every message is sent down several paths at once. This lets the first copy through and drops the rest.
// If deliver returns false the message counts as not received, so a later copy gets another go.
export function createInbox(deliver, onRepeat) {
  const senders = new Map();
  return (raw) => {
    const packet = parse(raw);
    if (!packet) return;
    const { f, n, m } = packet;
    if (!senders.has(f)) senders.set(f, { seen: new Map(), latest: {} });
    const { seen, latest } = senders.get(f);
    if (seen.has(n)) {
      if (Date.now() - seen.get(n) > REPEAT_MS) onRepeat?.(f, n);
      return;
    }
    seen.set(n, Date.now());
    if (seen.size > REMEMBER) seen.delete(seen.keys().next().value);
    for (const msg of m) {
      if (typeof msg?.type !== 'string') continue;
      if (SNAPSHOTS.has(msg.type)) {
        if (n < (latest[msg.type] ?? 0)) continue;
        latest[msg.type] = n;
      }
      if (deliver(f, msg.type, msg, n) === false) seen.delete(n);
    }
  };
}
