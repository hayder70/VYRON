import crypto from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSessionToken,
  getRedirectUri,
  getExpectedOrigin,
  getSessionToken,
  readLimited,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  safePublicFetch,
  saveSessionToken,
  upgradePinimgUrl,
} from './server/oauthHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PINTEREST_AUTHORIZE_URL = 'https://www.pinterest.com/oauth/';
const PINTEREST_TOKEN_URL = 'https://api.pinterest.com/v5/oauth/token';
const PINTEREST_API_BASE = 'https://api.pinterest.com/v5';
const PINTEREST_SCOPE = 'user_accounts:read,boards:read,pins:read';

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const ALLOWLIST_FILES = [
  'index.html',
  'metadata.json',
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
  'server.ts',
  '.env.example',
  '.gitignore',
];

const PROJECT_README = `# VYRON — Adaptive Desktop Organizer (Visual Prototype)

## Quick Start

1. Install dependencies:
   \`\`\`bash
   npm install
   \`\`\`

2. Run locally:
   \`\`\`bash
   npm run dev
   \`\`\`

3. Open in your browser:
   http://localhost:3000

## Build for Production

\`\`\`bash
npm run build
\`\`\`
`;

function addDirectoryToZip(zip: JSZip, dirPath: string, zipBase: string) {
  if (!fs.existsSync(dirPath)) return;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const fullPath = path.join(dirPath, entry.name);
    const relativeZipPath = `${zipBase}/${entry.name}`;
    if (entry.isDirectory()) {
      addDirectoryToZip(zip, fullPath, relativeZipPath);
    } else if (entry.isFile()) {
      zip.file(relativeZipPath, fs.readFileSync(fullPath));
    }
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, h) => String.fromCharCode(parseInt(h, 16)));
}

function stripTags(input: string): string {
  return decodeHtmlEntities(input.replace(/<!\[CDATA\[((?:(?!<!\[CDATA\[)[\s\S])*?)\]\]>/g, '$1').replace(/<[^<>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeHttpUrl(candidate: string, baseUrl?: string): string | null {
  try {
    const clean = decodeHtmlEntities(candidate.trim());
    if (!clean || clean.startsWith('data:')) return null;
    const u = baseUrl ? new URL(clean, baseUrl) : new URL(clean);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

interface ExtractedPin {
  id: string;
  url: string;
  fallbackUrl?: string;
  title: string;
  sourceUrl?: string;
}

function parsePinterestRss(xml: string): ExtractedPin[] {
  const items: ExtractedPin[] = [];
  const seen = new Set<string>();
  // Cut at each closing tag, so a feed full of unclosed tags cannot keep the server busy.
  const itemMatches = xml.split(/<\/item>/i).slice(0, -1).map((part) => part.slice(part.toLowerCase().lastIndexOf('<item')).slice(0, 20000));

  for (let i = 0; i < itemMatches.length; i++) {
    const block = itemMatches[i];
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
    const descMatch = block.match(/<description>([\s\S]*?)<\/description>/i);
    const mediaMatch = block.match(/<media:content[^>]*url=["']([^"']+)["']/i);
    const encMatch = block.match(/<enclosure[^>]*url=["']([^"']+)["']/i);

    let imgRaw = mediaMatch?.[1] || encMatch?.[1] || '';
    if (!imgRaw && descMatch) {
      const descUnescaped = decodeHtmlEntities(
        descMatch[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'),
      );
      const srcMatch = descUnescaped.match(/<img[^>]+src=["']([^"']+)["']/i);
      imgRaw = srcMatch?.[1] || '';
    }

    const validImg = sanitizeHttpUrl(imgRaw);
    if (!validImg) continue;
    const hiRes = upgradePinimgUrl(validImg);
    if (seen.has(hiRes)) continue;
    seen.add(hiRes);

    const rawTitle = titleMatch ? stripTags(titleMatch[1]) : '';
    const sourceUrl = linkMatch ? sanitizeHttpUrl(stripTags(linkMatch[1])) ?? undefined : undefined;

    items.push({
      id: `pin-rss-${i}-${crypto.createHash('sha1').update(hiRes).digest('hex').slice(0, 8)}`,
      url: hiRes,
      fallbackUrl: validImg !== hiRes ? validImg : undefined,
      title: rawTitle.slice(0, 80) || `Pinterest Pin ${items.length + 1}`,
      sourceUrl,
    });
  }
  return items;
}

function extractImagesFromHtml(html: string, baseUrl: string): ExtractedPin[] {
  const results: ExtractedPin[] = [];
  const seen = new Set<string>();

  const pushUrl = (raw: string, title = 'Web Wallpaper') => {
    const valid = sanitizeHttpUrl(raw, baseUrl);
    if (!valid) return;
    const lower = valid.toLowerCase();
    if (
      lower.endsWith('.svg') ||
      lower.endsWith('.ico') ||
      lower.endsWith('.gif') ||
      lower.includes('favicon') ||
      lower.includes('sprite') ||
      lower.includes('pixel') ||
      lower.includes('1x1') ||
      lower.includes('avatar') && lower.includes('75x75')
    ) {
      return;
    }
    const upgraded = upgradePinimgUrl(valid);
    if (seen.has(upgraded)) return;
    seen.add(upgraded);
    results.push({
      id: `web-${crypto.createHash('sha1').update(upgraded).digest('hex').slice(0, 10)}`,
      url: upgraded,
      fallbackUrl: upgraded !== valid ? valid : undefined,
      title: title.slice(0, 80) || 'Web Image',
      sourceUrl: baseUrl,
    });
  };

  const pageTitleMatch = html.match(/<title[^<>]{0,2000}>([^<]{0,2000})<\/title>/i);
  const pageTitle = pageTitleMatch ? stripTags(pageTitleMatch[1]) : 'Web Image';

  // Priority 1: og:image, twitter:image, link[rel=image_src]
  const metaRegex = /<meta[^<>]{0,4000}(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["'][^<>]{0,4000}content=["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = metaRegex.exec(html)) !== null) {
    pushUrl(m[1], pageTitle);
  }
  const metaRevRegex = /<meta[^<>]{0,4000}content=["']([^"']+)["'][^<>]{0,4000}(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["']/gi;
  while ((m = metaRevRegex.exec(html)) !== null) {
    pushUrl(m[1], pageTitle);
  }
  const linkImgRegex = /<link[^<>]{0,4000}rel=["']image_src["'][^<>]{0,4000}href=["']([^"']+)["']/gi;
  while ((m = linkImgRegex.exec(html)) !== null) {
    pushUrl(m[1], pageTitle);
  }

  // Priority 2: Direct i.pinimg.com URLs embedded inside HTML/JSON (great for Pinterest Pin links!)
  const pinRegex = /https:\/\/i\.pinimg\.com\/(?:originals|\d+x)\/[a-zA-Z0-9/_.-]+\.(?:jpg|jpeg|png|webp)/gi;
  while ((m = pinRegex.exec(html)) !== null && results.length < 36) {
    pushUrl(m[0], pageTitle);
  }

  // Priority 3: <img> tags with src / data-src / srcset
  const imgTagRegex = /<img[^<>]{0,4000}(?:src|data-src)=["']([^"']+)["'][^<>]{0,4000}>/gi;
  while ((m = imgTagRegex.exec(html)) !== null && results.length < 40) {
    const altMatch = m[0].match(/alt=["']([^"']*)["']/i);
    const label = altMatch?.[1] ? stripTags(altMatch[1]) : pageTitle;
    pushUrl(m[1], label);
  }

  return results.slice(0, 32);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));
  // Only our own pages may use this server: a web site cannot drive it through
  // the person's browser, not even by pointing its own name at this computer.
  const allowedHosts = new Set([new URL(getExpectedOrigin()).host]);
  const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
  app.use((req, res, next) => {
    const host = req.headers.host || '';
    const site = req.headers['sec-fetch-site'];
    const foreign = req.path.startsWith('/api/') && (site === 'cross-site' || site === 'same-site');
    if (foreign || !(localHost.test(host) || allowedHosts.has(host))) {
      res.status(403).end('Forbidden');
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });
  app.use(cookieParser());
  const isProd = process.env['NODE_ENV'] === 'production';

  // ===== 1. PINTEREST OAUTH 2.0 (Optional full account login via Settings > Secrets) =====
  app.get('/api/auth/url', (_req, res) => {
    const clientId = process.env['PINTEREST_CLIENT_ID'];
    if (!clientId) {
      res.status(400).json({
        needsConfig: true,
        error:
          'PINTEREST_CLIENT_ID is not configured yet in Settings > Secrets. Use your public @username below to load pins right away!',
      });
      return;
    }

    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('/auth/callback'),
      response_type: 'code',
      scope: PINTEREST_SCOPE,
      state,
    });
    res.json({ url: `${PINTEREST_AUTHORIZE_URL}?${params.toString()}` });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

    if (error || !code || !consumeOAuthState(state, stateNonce)) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, error || 'Invalid OAuth state'));
      return;
    }

    try {
      const clientId = process.env['PINTEREST_CLIENT_ID'] || '';
      const clientSecret = process.env['PINTEREST_CLIENT_SECRET'] || '';
      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64');

      const tokenResp = await fetch(PINTEREST_TOKEN_URL, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: getRedirectUri('/auth/callback'),
        }),
      });

      const tokenData = (await tokenResp.json()) as { access_token?: string; error?: string; message?: string };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.message || tokenData.error || 'Token exchange failed');
      }

      const sessionId = crypto.randomBytes(32).toString('hex');
      saveSessionToken(sessionId, tokenData.access_token);
      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('Pinterest OAuth callback error:', err);
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'Token exchange failed'));
    }
  });

  app.get('/api/auth/status', (req, res) => {
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    res.json({
      connected: Boolean(getSessionToken(sid)),
      configured: Boolean(process.env['PINTEREST_CLIENT_ID']),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteSessionToken(sid);
    res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
    res.json({ ok: true });
  });

  app.get('/api/pinterest/me/pins', async (req, res) => {
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const token = getSessionToken(sid);
    if (!token) {
      res.status(401).json({ error: 'Not connected to Pinterest OAuth' });
      return;
    }

    try {
      const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
      const [userResp, pinsResp] = await Promise.all([
        fetch(`${PINTEREST_API_BASE}/user_account`, { headers }),
        fetch(`${PINTEREST_API_BASE}/pins?page_size=40`, { headers }),
      ]);
      const user = userResp.ok ? ((await userResp.json()) as { username?: string }) : null;
      if (!pinsResp.ok) {
        res.status(400).json({ error: 'Could not read Pinterest pins' });
        return;
      }
      const data = (await pinsResp.json()) as {
        items?: Array<{
          id: string;
          title?: string;
          description?: string;
          link?: string;
          media?: { images?: Record<string, { url?: string }> };
        }>;
      };
      const pins: ExtractedPin[] = [];
      for (const item of data.items || []) {
        const imgs = item.media?.images || {};
        const rawUrl =
          imgs['1200x']?.url ||
          imgs['600x']?.url ||
          imgs['400x300']?.url ||
          Object.values(imgs).find((i) => i?.url)?.url;
        if (!rawUrl) continue;
        pins.push({
          id: `pin-api-${item.id}`,
          url: upgradePinimgUrl(rawUrl),
          title: (item.title || item.description || 'Pinterest Pin').slice(0, 80),
          sourceUrl: item.link || `https://www.pinterest.com/pin/${item.id}/`,
        });
      }
      res.json({ username: user?.username || '', pins });
    } catch (err) {
      console.error('Pinterest API fetch error:', err);
      res.status(500).json({ error: 'Failed to load Pinterest pins' });
    }
  });

  // ===== 2. PUBLIC PINTEREST USERNAME / BOARD FEED (Works IMMEDIATELY with no API keys!) =====
  app.get('/api/pinterest/feed', async (req, res) => {
    const rawUser = typeof req.query['username'] === 'string' ? req.query['username'].trim() : '';
    const cleanUser = rawUser.replace(/^@+/, '').replace(/^https?:\/\/(?:www\.)?pinterest\.[^/]+\//i, '').split('/')[0].trim();
    const rawBoard = typeof req.query['board'] === 'string' ? req.query['board'].trim() : '';
    const cleanBoard = rawBoard.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_.-]/gi, '');

    if (!cleanUser || !/^[A-Za-z0-9_.-]{1,64}$/.test(cleanUser)) {
      res.status(400).json({ error: 'Please enter a valid Pinterest username (e.g. @username).' });
      return;
    }

    const feedUrl = cleanBoard
      ? `https://www.pinterest.com/${encodeURIComponent(cleanUser)}/${encodeURIComponent(cleanBoard)}.rss`
      : `https://www.pinterest.com/${encodeURIComponent(cleanUser)}/feed.rss`;

    try {
      const { response } = await safePublicFetch(feedUrl, {
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'application/rss+xml, application/xml, text/xml, */*',
        },
      });
      if (!response.ok) {
        res.status(404).json({
          error: `Could not find public Pinterest feed for @${cleanUser}${cleanBoard ? `/${cleanBoard}` : ''}. Make sure the profile or board is public.`,
        });
        return;
      }
      const xml = await response.text();
      const pins = parsePinterestRss(xml);
      if (!pins.length) {
        res.status(404).json({
          error: `No public images found for @${cleanUser}. Try another public board or paste a Pin link in "Any Website".`,
        });
        return;
      }
      res.json({ username: cleanUser, board: cleanBoard || undefined, pins });
    } catch (err) {
      console.error('Pinterest RSS error:', err);
      res.status(400).json({
        error: 'Unable to fetch Pinterest right now. Try pasting the image or pin URL directly in "Any Website".',
      });
    }
  });

  // ===== 3. ANY WEBSITE IMAGE EXTRACTOR (Pinterest Pin URLs, Unsplash, blogs, direct image URLs) =====
  app.get('/api/wallpaper/extract', async (req, res) => {
    const rawUrl = typeof req.query['url'] === 'string' ? req.query['url'].trim() : '';
    const normalized = rawUrl && !/^https?:\/\//i.test(rawUrl) ? `https://${rawUrl}` : rawUrl;
    const valid = sanitizeHttpUrl(normalized);
    if (!valid) {
      res.status(400).json({ error: 'Please enter a valid website or image URL.' });
      return;
    }

    try {
      const { response, finalUrl } = await safePublicFetch(valid, {
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'text/html,application/xhtml+xml,image/*;q=0.9,*/*;q=0.8',
        },
      });
      if (!response.ok) {
        res.status(400).json({ error: `Website responded with status ${response.status}.` });
        return;
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.startsWith('image/')) {
        const up = upgradePinimgUrl(finalUrl);
        res.json({
          siteUrl: finalUrl,
          images: [
            {
              id: `direct-${crypto.createHash('sha1').update(up).digest('hex').slice(0, 10)}`,
              url: up,
              fallbackUrl: up !== finalUrl ? finalUrl : undefined,
              title: path.basename(new URL(finalUrl).pathname).slice(0, 48) || 'Direct Image',
              sourceUrl: finalUrl,
            },
          ],
        });
        return;
      }

      // Limit HTML read to 2.5 MB to prevent memory exhaustion
      const reader = response.body?.getReader();
      let html = '';
      if (reader) {
        const decoder = new TextDecoder('utf-8', { fatal: false });
        let totalBytes = 0;
        while (totalBytes < 2_500_000) {
          const { done, value } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength;
          html += decoder.decode(value, { stream: true });
        }
        reader.cancel().catch(() => {});
      } else {
        html = (await response.text()).slice(0, 2_500_000);
      }

      const images = extractImagesFromHtml(html, finalUrl);
      if (!images.length) {
        res.status(404).json({
          error: 'No wallpaper-ready images were found on that page. Try pasting the direct image link instead.',
        });
        return;
      }
      res.json({ siteUrl: finalUrl, images });
    } catch (err) {
      console.error('Image extraction error:', err);
      res.status(400).json({ error: 'That page could not be read.' });
    }
  });

  // ===== 4. SAFE IMAGE PROXY FALLBACK (for hotlink-protected public images) =====
  app.get('/api/image-proxy', async (req, res) => {
    const rawUrl = typeof req.query['url'] === 'string' ? req.query['url'].trim() : '';
    const valid = sanitizeHttpUrl(rawUrl);
    if (!valid) {
      res.status(400).end('Invalid URL');
      return;
    }

    try {
      const { response } = await safePublicFetch(valid, {
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.5',
        },
      });
      if (!response.ok) {
        res.status(404).end('Image unavailable');
        return;
      }
      const ct = (response.headers.get('content-type') || '').toLowerCase();
      if (!ct.startsWith('image/')) {
        res.status(400).end('Not an image');
        return;
      }
      // Bitmaps only: an SVG from a stranger could run script on our origin.
      if (!/^image\/(jpeg|png|webp|gif|avif)\s*(;|$)/.test(ct)) {
        res.status(415).end('Unsupported image type');
        return;
      }
      const image = await readLimited(response, 12_000_000);
      if (!image) {
        res.status(413).end('Image too large');
        return;
      }
      res.setHeader('Content-Type', ct);
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.end(image);
    } catch {
      res.status(400).end('Blocked or unavailable image');
    }
  });

  app.get('/api/download-project', async (_req, res) => {
    try {
      const zip = new JSZip();

      for (const file of ALLOWLIST_FILES) {
        const fullPath = path.join(__dirname, file);
        if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
          zip.file(file, fs.readFileSync(fullPath));
        }
      }

      addDirectoryToZip(zip, path.join(__dirname, 'src'), 'src');
      addDirectoryToZip(zip, path.join(__dirname, 'server'), 'server');
      zip.file('README.md', PROJECT_README);

      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="VYRON-project.zip"',
      );
      res.setHeader('Content-Length', String(buffer.length));
      res.end(buffer);
    } catch (err) {
      console.error('Failed to build project zip:', err);
      res.status(500).json({ error: 'Failed to generate project archive' });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  // This computer only, unless a host is asked for on purpose (cloud hosting).
  const host = process.env['HOST'] || '127.0.0.1';
  app.listen(port, host, () => {
    console.log(`VYRON server listening on http://${host}:${port}`);
  });
}

startServer().catch((err) => {
  console.error(err);
  process.exit(1);
});
