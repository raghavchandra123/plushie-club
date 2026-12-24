const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LENGTH = 6;
const NONCE = 12;

export const newCode = () => Array.from(
  { length: LENGTH },
  () => LETTERS[crypto.getRandomValues(new Uint32Array(1))[0] % LETTERS.length],
).join('');

export function cleanCode(typed) {
  const code = String(typed ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === LENGTH && [...code].every((c) => LETTERS.includes(c)) ? code : null;
}

// The relays are public, so the code is stretched into a private address and an encryption key.
export async function openRoom(code) {
  const secret = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('plushie-club'), iterations: 100_000 }, secret, 384,
  ));
  const key = await crypto.subtle.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return {
    id: [...bits.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join(''),
    async seal(message) {
      const iv = crypto.getRandomValues(new Uint8Array(NONCE));
      const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(message)));
      const out = new Uint8Array(NONCE + body.length);
      out.set(iv);
      out.set(body, NONCE);
      return out;
    },
    async open(sealed) {
      try {
        return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.slice(0, NONCE) }, key, sealed.slice(NONCE)));
      } catch {
        return null;
      }
    },
  };
}
