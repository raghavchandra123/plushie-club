const text = new TextEncoder();
const PING_MS = 10_000;
const SILENT_MS = 16_000;
const CONNECT_MS = 8000;
const MAX_WAIT_MS = 8000;

const field = (value) => {
  const bytes = text.encode(value);
  return [bytes.length >> 8, bytes.length & 255, ...bytes];
};

export function packet(head, body) {
  const size = [];
  let n = body.length;
  do {
    const digit = n % 128;
    n = Math.floor(n / 128);
    size.push(n ? digit | 128 : digit);
  } while (n);
  const out = new Uint8Array(1 + size.length + body.length);
  out[0] = head;
  out.set(size, 1);
  out.set(body, 1 + size.length);
  return out;
}

export function publishPacket(topic, bytes) {
  const name = field(topic);
  const body = new Uint8Array(name.length + bytes.length);
  body.set(name);
  body.set(bytes, name.length);
  return packet(0x30, body);
}

export function createReader(onPacket) {
  let held = new Uint8Array(0);
  return (chunk) => {
    const joined = new Uint8Array(held.length + chunk.length);
    joined.set(held);
    joined.set(chunk, held.length);
    let at = 0;
    for (;;) {
      let [size, scale, i, whole] = [0, 1, at + 1, false];
      while (i < joined.length) {
        const digit = joined[i++];
        size += (digit & 127) * scale;
        scale *= 128;
        if (!(digit & 128)) { whole = true; break; }
      }
      if (!whole || joined.length < i + size) break;
      onPacket(joined[at] >> 4, joined.slice(i, i + size));
      at = i + size;
    }
    held = joined.slice(at);
  };
}

// One public MQTT broker, reached over a secure WebSocket. Keeps itself connected.
export function openRelay(url, { topics, onMessage, onUp }) {
  let ws = null;
  let up = false;
  let heardAt = 0;
  let tries = 0;
  let retry = null;
  let closed = false;

  const setUp = (value) => {
    if (up === value) return;
    up = value;
    onUp(value);
  };

  function drop() {
    if (ws) {
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      ws.close();
      ws = null;
    }
    setUp(false);
    clearTimeout(retry);
    if (closed) return;
    retry = setTimeout(open, Math.min(MAX_WAIT_MS, 500 * 2 ** tries++) * (0.7 + Math.random() * 0.6));
  }

  function open() {
    clearTimeout(retry);
    heardAt = Date.now();
    ws = new WebSocket(url, 'mqtt');
    ws.binaryType = 'arraybuffer';
    ws.onclose = drop;
    ws.onerror = drop;
    ws.onopen = () => ws.send(packet(0x10, [...field('MQTT'), 4, 2, 0, 30, ...field(`plushies${crypto.randomUUID().slice(0, 13)}`)]));
    const read = createReader((kind, body) => {
      if (kind === 2) {
        if (body[1]) drop();
        else ws.send(packet(0x82, [0, 1, ...topics.flatMap((topic) => [...field(topic), 0])]));
      } else if (kind === 9) {
        tries = 0;
        setUp(true);
      } else if (kind === 3) onMessage(body.slice(2 + (body[0] << 8) + body[1]));
    });
    ws.onmessage = ({ data }) => {
      heardAt = Date.now();
      read(new Uint8Array(data));
    };
  }

  const write = (bytes) => { if (up && ws.readyState === WebSocket.OPEN) ws.send(bytes); };
  const pinger = setInterval(() => write(packet(0xc0, [])), PING_MS);
  const watcher = setInterval(() => {
    if (ws && Date.now() - heardAt > (up ? SILENT_MS : CONNECT_MS)) drop();
  }, 1000);
  open();

  return {
    get up() { return up; },
    publish: (topic, bytes) => write(publishPacket(topic, bytes)),
    wake() {
      if (up && Date.now() - heardAt < 5000) return;
      tries = 0;
      drop();
      open();
    },
    close() {
      closed = true;
      clearInterval(pinger);
      clearInterval(watcher);
      drop();
    },
  };
}
