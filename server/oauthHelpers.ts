import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { Readable } from 'node:stream';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

interface SessionEntry {
  accessToken: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __vyronOAuthPendingStates?: Map<string, PendingStateEntry>;
  __vyronOAuthSessions?: Map<string, SessionEntry>;
};

const pendingStates = (globalStore.__vyronOAuthPendingStates ??= new Map());
const sessions = (globalStore.__vyronOAuthSessions ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  return Boolean(originHeader && originHeader === getExpectedOrigin());
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

export function saveSessionToken(sessionId: string, accessToken: string): void {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  sessions.set(sessionId, { accessToken, expiresAt: now + SESSION_TTL_MS });
}

export function getSessionToken(sessionId: string | undefined): string | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry.accessToken;
}

export function deleteSessionToken(sessionId: string | undefined): void {
  if (sessionId) sessions.delete(sessionId);
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Pinterest connected successfully. This window will close automatically.'
    : 'Connection failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>VYRON — Pinterest Auth</title></head>
  <body style="font-family:system-ui,sans-serif;background:#080c14;color:#f5f7fa;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

// ===== SSRF PROTECTION FOR PUBLIC URL EXTRACTION & IMAGE PROXY =====

// Everything that is not ordinary public unicast, IPv4 and IPv6.
const restricted = new net.BlockList();
for (const [addr, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
] as [string, number][]) {
  restricted.addSubnet(addr, prefix, 'ipv4');
}
// Loopback, mapped and translated IPv4, unique local, link local, multicast.
for (const [addr, prefix] of [
  ['::', 96], ['::ffff:0:0', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64],
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10],
  ['fec0::', 10], ['ff00::', 8],
] as [string, number][]) {
  restricted.addSubnet(addr, prefix, 'ipv6');
}

function isPrivateIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (!family) return true;
  return restricted.check(ip, family === 4 ? 'ipv4' : 'ipv6');
}

export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http and https URLs are allowed');
  }
  if (parsed.username || parsed.password || parsed.port) {
    throw new Error('URLs with a password or a custom port are not allowed');
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || host === 'localhost' || /\.(localhost|local|internal)$/.test(host)) {
    throw new Error('Private or internal addresses are blocked');
  }
  if (net.isIP(host) && isPrivateIp(host)) {
    throw new Error('Private IP addresses are blocked');
  }
  return parsed;
}

// The address is checked at the moment of connecting, so a name cannot answer
// with a public address for a check and a private one for the request.
const publicLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { all: true }).then(
    (records) => {
      if (!records.length || records.some((r) => isPrivateIp(r.address))) {
        callback(new Error('Destination resolves to a restricted address'), '', 4);
      } else if (options.all) {
        (callback as unknown as (e: null, a: typeof records) => void)(null, records);
      } else {
        callback(null, records[0].address, records[0].family);
      }
    },
    (error) => callback(error, '', 4),
  );
};

function requestOnce(url: URL, headers: Record<string, string>, signal: AbortSignal) {
  return new Promise<http.IncomingMessage>((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    client
      .get(url, { headers: { ...headers, 'Accept-Encoding': 'identity' }, lookup: publicLookup, signal }, resolve)
      .on('error', reject);
  });
}

export async function safePublicFetch(
  rawUrl: string,
  init: { headers?: Record<string, string> } = {},
  maxRedirects = 5,
  timeoutMs = 9000,
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = rawUrl;
  // One deadline for the whole exchange, body included.
  const signal = AbortSignal.timeout(timeoutMs);
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    const incoming = await requestOnce(safeUrl, init.headers || {}, signal);
    const status = incoming.statusCode || 502;
    if (status >= 300 && status < 400 && incoming.headers.location) {
      incoming.destroy();
      currentUrl = new URL(incoming.headers.location, safeUrl).toString();
      continue;
    }
    const headers = new Headers();
    for (const name of ['content-type', 'content-length']) {
      const value = incoming.headers[name];
      if (typeof value === 'string') headers.set(name, value);
    }
    const empty = status === 204 || status === 205 || status === 304;
    if (empty) incoming.destroy();
    const body = empty ? null : (Readable.toWeb(incoming) as ReadableStream<Uint8Array>);
    return {
      response: new Response(body, { status: status >= 200 && status <= 599 ? status : 502, headers }),
      finalUrl: safeUrl.toString(),
    };
  }
  throw new Error('Too many redirects');
}

/** Reads at most `limit` bytes; `null` if there is more. */
export async function readLimited(response: Response, limit: number): Promise<Buffer | null> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = response.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks);
    total += value.byteLength;
    if (total > limit) {
      reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
}

export function upgradePinimgUrl(url: string): string {
  if (!url.includes('i.pinimg.com/')) return url;
  return url.replace(/\/(236x|474x|564x|600x315|170x)\//, '/736x/');
}
