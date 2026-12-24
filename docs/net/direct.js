const SETUP = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
const GATHER_MS = 1500;
const GIVE_UP_MS = 12_000;
const RETRY_MS = [2000, 5000, 10_000, 15_000];

const gathered = (pc) => new Promise((resolve) => {
  if (pc.iceGatheringState === 'complete') return resolve();
  pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') resolve(); });
  setTimeout(resolve, GATHER_MS);
});

const sendOn = (channel, raw) => {
  if (channel?.readyState !== 'open') return;
  try {
    channel.send(raw);
  } catch { /* it closed between the check and the send; the relays carry the same message */ }
};

// Main screen side: answers each phone that calls.
export function createAnswerer({ signal, onRaw }) {
  const peers = new Map();
  const hangUp = (cid) => {
    peers.get(cid)?.pc.close();
    peers.delete(cid);
  };
  return {
    async offer(cid, { call, sdp }) {
      hangUp(cid);
      const pc = new RTCPeerConnection(SETUP);
      const peer = { pc, channel: null };
      peers.set(cid, peer);
      pc.ondatachannel = ({ channel }) => {
        peer.channel = channel;
        channel.onmessage = ({ data }) => onRaw(data);
      };
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && peers.get(cid) === peer) hangUp(cid); };
      await pc.setRemoteDescription({ type: 'offer', sdp });
      await pc.setLocalDescription();
      await gathered(pc);
      if (peers.get(cid) === peer) signal(cid, { type: 'answer', call, sdp: pc.localDescription.sdp });
    },
    send: (cid, raw) => sendOn(peers.get(cid)?.channel, raw),
    hangUp,
    isOpen: (cid) => peers.get(cid)?.channel?.readyState === 'open',
    close: () => [...peers.keys()].forEach(hangUp),
  };
}

// Phone side: calls the main screen, and keeps trying quietly if the network will not allow it yet.
export function createCaller({ signal, onRaw }) {
  let pc = null;
  let channel = null;
  let call = 0;
  let tries = 0;
  let timer = null;

  const hangUp = () => {
    clearTimeout(timer);
    pc?.close();
    pc = null;
    channel = null;
  };
  const failed = (mine) => {
    if (mine !== call) return;
    hangUp();
    timer = setTimeout(dial, RETRY_MS[Math.min(tries++, RETRY_MS.length - 1)]);
  };

  async function dial() {
    hangUp();
    const mine = ++call;
    const link = new RTCPeerConnection(SETUP);
    pc = link;
    // Unordered, so that one lost message does not hold up all that come after it. The inbox sorts them out.
    channel = link.createDataChannel('plushies', { ordered: false });
    channel.onmessage = ({ data }) => onRaw(data);
    channel.onopen = () => { tries = 0; clearTimeout(timer); };
    channel.onclose = () => failed(mine);
    link.onconnectionstatechange = () => { if (link.connectionState === 'failed') failed(mine); };
    timer = setTimeout(() => failed(mine), GIVE_UP_MS);
    await link.setLocalDescription();
    await gathered(link);
    if (mine === call) signal({ type: 'offer', call: mine, sdp: link.localDescription.sdp });
  }

  return {
    dial() { tries = 0; dial(); },
    async answer({ call: which, sdp }) {
      if (which === call && pc?.signalingState === 'have-local-offer') await pc.setRemoteDescription({ type: 'answer', sdp });
    },
    send: (raw) => sendOn(channel, raw),
    get isOpen() { return channel?.readyState === 'open'; },
  };
}
