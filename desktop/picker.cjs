/* The web window: the person browses, clicks a picture, and may put it on the VYRON desktop.
 * Websites are strangers: no bridge to the computer, no permissions, no downloads, https only. */
const { app, BrowserWindow, dialog, ipcMain, Menu, session } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const capture = require('./capture.cjs');

const PARTITION = 'persist:vyron-web'; // sign-ins to Pinterest and the like are remembered here only
const LIMIT = 15 * 1024 * 1024;
const TYPES = /^image\/(jpeg|png|webp|gif|avif)\s*(;|$)/i;
const SITES = [
  ['Pinterest', 'https://www.pinterest.com/'],
  ['Unsplash', 'https://unsplash.com/wallpapers'],
  ['Pexels', 'https://www.pexels.com/search/desktop%20wallpaper/'],
  ['Google Images', 'https://www.google.com/imghp'],
  ['Wallhaven (anime)', 'https://wallhaven.cc/search?categories=010&purity=100&sorting=favorites'],
  ['Alpha Coders (anime)', 'https://wall.alphacoders.com/search.php?search=anime'],
  ['Wallpapers.com (anime)', 'https://wallpapers.com/anime'],
  ['WallpaperAccess (anime)', 'https://wallpaperaccess.com/anime'],
];
/* A newer engine is required: the one for Windows 7 and 8 no longer gets security fixes. */
const modern = Number(process.versions.electron.split('.')[0]) >= 30;
/* The AppImage starts itself without the sandbox on some Linux systems. Strangers' websites are not opened then. */
const bare = () => process.platform === 'linux' && app.isPackaged && app.commandLine.hasSwitch('no-sandbox');
const refusal = () =>
  !modern ? 'Picking from the web needs Windows 10 or later, or Linux.' : bare() ? 'Web browsing is off: this system runs VYRON without its sandbox. Install the .deb package instead.' : '';

/* This computer and the home network are never a website's business. */
function privateHost(host) {
  const name = host.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (name === 'localhost' || name.endsWith('.localhost') || name.endsWith('.local') || !name.includes('.') && !name.includes(':')) return true;
  if (name.endsWith('.lan') || name.endsWith('.internal') || name.endsWith('.home.arpa')) return true;
  if (name.endsWith('.home') || name.endsWith('.localdomain')) return true;
  if (name.includes(':')) return name === '::' || name === '::1' || /^(fc|fd|fe[89a-f]|ff|2002:|::ffff:|64:ff9b:)/.test(name);
  const ip = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(name);
  if (!ip) return false;
  const [a, b] = [Number(ip[1]), Number(ip[2])];
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
}

/* The address if it is an ordinary public https one, otherwise null. */
function publicUrl(text) {
  try {
    const url = new URL(String(text));
    return url.protocol === 'https:' && !url.username && !url.password && !privateHost(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

/* What was typed: a site, or words to look for. */
function addressFor(text) {
  const typed = String(text || '').trim().slice(0, 2000);
  if (!typed) return SITES[0][1];
  if (!/\s/.test(typed) && /^([a-z]+:\/\/)?[^/]+\.[a-z]{2,}(\/|$)/i.test(typed)) {
    return publicUrl(/^https?:\/\//i.test(typed) ? typed.replace(/^http:/i, 'https:') : `https://${typed}`) || SITES[0][1];
  }
  return `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(typed)}`;
}

/* Unencrypted requests, this computer and the home network are refused, by name and by where the name leads. */
async function forbidden(web, address) {
  try {
    const url = new URL(address);
    if (url.protocol === 'http:' || url.protocol === 'ws:') return true;
    if (url.protocol !== 'https:' && url.protocol !== 'wss:') return false; // data: and blob: stay inside the page
    if (privateHost(url.hostname)) return true;
    const found = await web.resolveHost(url.hostname).catch(() => null); // unknown names fail by themselves
    return !!found?.endpoints.some((end) => privateHost(end.address));
  } catch {
    return true;
  }
}

let picker = null;
let lang = 'en';
let deliver = null;
let asking = false;
let prepared = false;

function prepare() {
  const web = session.fromPartition(PARTITION);
  if (prepared) return web;
  prepared = true;
  web.setPermissionRequestHandler((_contents, _permission, allow) => allow(false));
  web.setPermissionCheckHandler(() => false);
  web.setSpellCheckerLanguages([]);
  web.on('will-download', (event) => event.preventDefault());
  web.webRequest.onBeforeRequest((details, done) => {
    void forbidden(web, details.url).then((cancel) => done({ cancel }));
  });
  // Some sites turn away anything that does not call itself a normal browser.
  web.setUserAgent(web.getUserAgent().replace(/ (Electron|vyron-desktop|VYRON)\/\S+/gi, ''));
  return web;
}

/* Sites show small copies in their lists. These are the usual addresses of the full picture,
 * best first; the address that was clicked is always tried last. */
function fuller(address) {
  const tries = [];
  try {
    const url = new URL(address);
    const host = url.hostname;
    if (host === 'i.pinimg.com') {
      const big = address.replace(/\/(\d+x\d*)\//, '/originals/');
      tries.push(big, big.replace(/\.jpg$/i, '.png'), address.replace(/\/(\d+x\d*)\//, '/1200x/'), address.replace(/\/(\d+x\d*)\//, '/736x/'));
    } else if (host === 'th.wallhaven.cc') {
      const found = /\/(?:small|lg|orig)\/(\w\w)\/(\w+)\.\w+$/.exec(url.pathname);
      if (found) tries.push(...['jpg', 'png'].map((ext) => `https://w.wallhaven.cc/full/${found[1]}/wallhaven-${found[2]}.${ext}`));
    } else if (host === 'images.pexels.com' || host === 'images.unsplash.com') {
      tries.push(`${url.origin}${url.pathname}?auto=format&fm=jpg&q=92&w=3840`);
    } else if (host === 'cdn.pixabay.com') {
      tries.push(address.replace(/_(150|340|640|960)(\.\w+)$/, '_1280$2'));
    } else if (host.endsWith('.alphacoders.com')) {
      tries.push(address.replace(/\/thumb(big)?-(?:\d+-)?/, '/'));
    }
  } catch {
    // a data: picture or an odd address: used as it is
  }
  return [...new Set([...tries, address])].filter((one) => publicUrl(one));
}

/* The picture itself, as bytes, after the person said yes. */
async function fetchPicture(web, address) {
  for (const url of fuller(address)) {
    try {
      const response = await web.fetch(url, { credentials: 'include', signal: AbortSignal.timeout(20000) });
      const type = response.headers.get('content-type') || '';
      if (!response.ok || !publicUrl(response.url || url) || !TYPES.test(type) || Number(response.headers.get('content-length')) > LIMIT) continue;
      const parts = [];
      let size = 0;
      for await (const part of response.body) {
        size += part.length;
        if (size > LIMIT) throw new Error('too large');
        parts.push(part);
      }
      return `data:${type.split(';')[0].trim().toLowerCase()};base64,${Buffer.concat(parts).toString('base64')}`;
    } catch {
      // the next size, if there is one
    }
  }
  return null;
}

/* Where the picture is on the screen, from numbers the page's helper measured. */
function onScreen(rect) {
  const view = picker.getContentBounds();
  const zoom = picker.webContents.getZoomFactor();
  const n = (v) => (Number.isFinite(v) ? Math.max(-20000, Math.min(20000, v * zoom)) : 0);
  return { x: view.x + n(rect?.x), y: view.y + n(rect?.y), width: n(rect?.width), height: n(rect?.height) };
}

/* A chosen picture: fetched into memory, then the person says what to do with it. */
function offer(address, rect) {
  const url = /^data:image\/(jpeg|png|webp|gif|avif);base64,/i.test(address) && address.length < LIMIT * 1.4 ? address : publicUrl(address);
  if (!url || !picker) return;
  const load = url.startsWith('data:') ? Promise.resolve(url) : fetchPicture(prepare(), url);
  capture.ask({ anchor: onScreen(rect), load, source: url.startsWith('data:') ? picker.webContents.getURL() : url, lang });
}

/* A picture's link the person dropped or pasted on VYRON: fetched once, then kept like any other. */
async function fromLink(link, show) {
  if (refusal()) return refusal();
  const url = publicUrl(link);
  const data = url && (await fetchPicture(prepare(), url));
  if (!data) return 'That link is not a picture';
  await show(data, url);
  return '';
}

function open(text, language, show) {
  if (refusal()) return refusal();
  prepare();
  lang = language;
  deliver = show;
  const ar = lang === 'ar';
  const go = (url) => picker?.loadURL(url).catch(() => {});
  if (!picker) {
    picker = new BrowserWindow({
      width: 1100,
      height: 760,
      title: 'VYRON Web',
      icon: path.join(__dirname, 'icon.png'),
      webPreferences: { partition: PARTITION, preload: path.join(__dirname, 'picker-preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, spellcheck: false, additionalArguments: [`--vyron-lang=${lang}`] },
    });
    const contents = picker.webContents;
    // Pages get no side door to the home network through video-call connections.
    contents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    picker.on('closed', () => {
      picker = null;
      capture.close();
    });
    contents.setWindowOpenHandler(({ url }) => {
      const next = publicUrl(url);
      // Google refuses sign-in inside other programs; say so instead of leaving a button that does nothing.
      if (next && new URL(next).hostname === 'accounts.google.com') {
        void dialog.showMessageBox(picker, {
          type: 'info',
          message: lang === 'ar' ? 'Google لا تسمح بتسجيل الدخول من داخل البرامج' : 'Google does not allow signing in inside other programs',
          detail: lang === 'ar' ? 'ادخل إلى الموقع ببريدك وكلمة السر. إن كان حسابك مرتبطاً بـ Google فقط، فاختر «نسيت كلمة السر» في الموقع لتضع كلمة سر.' : 'Sign in to the site with your e-mail and password. If your account was made with Google, use the site\'s "Forgot password" to set one.',
        });
        return { action: 'deny' };
      }
      if (next) go(next);
      return { action: 'deny' };
    });
    const onlyWeb = (event, url) => {
      if (!publicUrl(url)) event.preventDefault();
    };
    contents.on('will-navigate', onlyWeb);
    contents.on('will-redirect', onlyWeb);
    // A page may not hold the window, or VYRON's Quit, hostage with "are you sure?".
    contents.on('will-prevent-unload', (event) => event.preventDefault());
    contents.on('context-menu', () => {
      Menu.buildFromTemplate([{ label: lang === 'ar' ? 'أرسلها إلى سطح المكتب' : 'Send to Desktop Workspace', click: () => contents.send('vyron:take', 'pointed') }]).popup({ window: picker });
    });
    // The site's name is kept in the title, so the person knows whose page this is.
    contents.on('did-navigate', (_event, url) => picker?.setTitle(`VYRON Web — ${new URL(url).hostname}`));
    picker.on('page-title-updated', (event) => event.preventDefault());
  }
  picker.setMenu(
    Menu.buildFromTemplate([
      { label: ar ? 'رجوع' : 'Back', accelerator: 'Alt+Left', click: () => picker?.webContents.goBack() },
      { label: ar ? 'تقدّم' : 'Forward', accelerator: 'Alt+Right', click: () => picker?.webContents.goForward() },
      { label: ar ? 'تحديث' : 'Reload', accelerator: 'F5', click: () => picker?.webContents.reload() },
      { label: ar ? 'المواقع' : 'Sites', submenu: SITES.map(([label, url]) => ({ label, click: () => go(url) })) },
      { label: ar ? '⬇ الصورة الكبيرة' : '⬇ Use the big picture', click: () => picker?.webContents.send('vyron:take', 'biggest') },
      { label: ar ? 'إغلاق' : 'Close', accelerator: 'Ctrl+W', click: () => picker?.close() },
    ]),
  );
  picker.setMenuBarVisibility(true);
  go(addressFor(text));
  picker.show();
  picker.focus();
  return '';
}

// No website is ever told who the person is by a certificate installed on the computer.
app.on('select-client-certificate', (event, _contents, _url, _list, done) => {
  event.preventDefault();
  done();
});

ipcMain.on('vyron:picked', (event, address, rect) => {
  if (!picker || event.sender !== picker.webContents || event.senderFrame !== picker.webContents.mainFrame || typeof address !== 'string') return;
  offer(address, rect);
});

/* The turned picture is kept in VYRON's own data folder, never among the person's files. */
const folder = () => path.join(app.getPath('userData'), 'pictures');

async function keep(data) {
  const match = typeof data === 'string' && data.length < LIMIT * 2.8 && /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+=*)$/.exec(data);
  if (!match) return null;
  const bytes = Buffer.from(match[2], 'base64');
  // The bytes must really be what they say they are.
  const starts = match[1] === 'jpeg' ? [0xff, 0xd8, 0xff] : [0x89, 0x50, 0x4e, 0x47];
  if (starts.some((byte, i) => bytes[i] !== byte)) return null;
  const name = `${crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 32)}.${match[1] === 'jpeg' ? 'jpg' : 'png'}`;
  await fs.promises.mkdir(folder(), { recursive: true });
  await fs.promises.writeFile(path.join(folder(), name), bytes);
  return `app://vyron/pictures/${name}`;
}

/* The file behind such an address; only names that keep() itself could have made. */
function pictureFile(url) {
  const match = /^app:\/\/vyron\/pictures\/([0-9a-f]{32}\.(?:jpg|png))$/.exec(url);
  return match ? path.join(folder(), match[1]) : null;
}

const close = () => picker?.destroy();

module.exports = { fromLink, open, keep, pictureFile, close, publicUrl, privateHost, addressFor };
