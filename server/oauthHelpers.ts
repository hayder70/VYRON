import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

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

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  const norm = ip.toLowerCase();
  if (
    norm === '::1' ||
    norm === '::' ||
    norm.startsWith('fc') ||
    norm.startsWith('fd') ||
    norm.startsWith('fe80') ||
    norm.startsWith('::ffff:127.') ||
    norm.startsWith('::ffff:10.') ||
    norm.startsWith('::ffff:169.254.') ||
    norm.startsWith('::ffff:192.168.')
  ) {
    return true;
  }
  if (norm.startsWith('::ffff:172.')) {
    const b = Number(norm.split('.')[1]);
    if (b >= 16 && b <= 31) return true;
  }
  return false;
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
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Private or internal addresses are blocked');
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error('Private IP addresses are blocked');
    }
    return parsed;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error('Destination resolves to a restricted address');
  }
  return parsed;
}

export async function safePublicFetch(
  rawUrl: string,
  init: RequestInit = {},
  maxRedirects = 5,
  timeoutMs = 9000,
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(safeUrl.toString(), {
        ...init,
        redirect: 'manual',
        signal: controller.signal,
      });
      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get('location')
      ) {
        const nextLoc = new URL(
          response.headers.get('location')!,
          safeUrl.toString(),
        ).toString();
        currentUrl = nextLoc;
        continue;
      }
      return { response, finalUrl: safeUrl.toString() };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Too many redirects');
}

export function upgradePinimgUrl(url: string): string {
  if (!url.includes('i.pinimg.com/')) return url;
  return url.replace(/\/(236x|474x|564x|600x315|170x)\//, '/736x/');
}
