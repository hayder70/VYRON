/**
 * Publisher signatures (ECDSA P-256, built into the browser engine). A signature shows that
 * two packages come from the same key, and that nothing was changed since it was signed.
 * It does not show who the person holding the key is.
 */
export interface Signature {
  x: string;
  y: string;
  sig: string;
}

const KEY = 'vyron.publisher.v1';
const ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const HASH = { name: 'ECDSA', hash: 'SHA-256' } as const;
const B64 = /^[A-Za-z0-9_-]{20,120}$/;

const encode = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function fingerprint(x: string, y: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${x}.${y}`));
  return [...new Uint8Array(hash)].slice(0, 10).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The signer's fingerprint when the signature fits the text; otherwise null. */
export async function verify(text: string, signature: unknown): Promise<string | null> {
  const s = signature as Signature | null;
  if (!s || typeof s !== 'object' || ![s.x, s.y, s.sig].every((v) => typeof v === 'string' && B64.test(v))) return null;
  try {
    const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: s.x, y: s.y }, ALGORITHM, false, ['verify']);
    return (await crypto.subtle.verify(HASH, key, decode(s.sig), new TextEncoder().encode(text))) ? fingerprint(s.x, s.y) : null;
  } catch {
    return null;
  }
}

/** This creator's key, made the first time something is published. It stays on this computer. */
async function ownKey(): Promise<JsonWebKey> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as JsonWebKey | null;
    if (saved?.d && saved.x && saved.y) return saved;
  } catch {
    // A new one is made.
  }
  const pair = await crypto.subtle.generateKey(ALGORITHM, true, ['sign', 'verify']);
  const made = await crypto.subtle.exportKey('jwk', pair.privateKey);
  localStorage.setItem(KEY, JSON.stringify(made));
  return made;
}

export async function signer(): Promise<(text: string) => Promise<Signature>> {
  const jwk = await ownKey();
  const key = await crypto.subtle.importKey('jwk', jwk, ALGORITHM, false, ['sign']);
  return async (text) => ({ x: jwk.x!, y: jwk.y!, sig: encode(await crypto.subtle.sign(HASH, key, new TextEncoder().encode(text))) });
}
