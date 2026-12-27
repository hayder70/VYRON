/* VYRON desktop shell: one window showing the built interface from the install folder. */
const { app, BrowserWindow, Menu, protocol, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const launch = require('./launch.cjs');

const ROOT = path.join(__dirname, 'ui');
const HOME = 'app://vyron/index.html';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
/* Scripts only from the program itself; pictures may also come from an https address the user pastes. */
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'";

// Its own data folder, so it never mixes with files left by an earlier VYRON.
app.setPath('userData', path.join(app.getPath('appData'), 'VYRON Desktop'));
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

/* A request may only reach a file inside the interface folder. */
function fileFor(url) {
  try {
    const { host, pathname } = new URL(url);
    if (host !== 'vyron') return null;
    const file = path.join(ROOT, path.normalize(decodeURIComponent(pathname)));
    return file.startsWith(ROOT + path.sep) ? file : null;
  } catch {
    return null; // a badly encoded address
  }
}

function serve() {
  const headers = (file) => ({ 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff' });
  if (protocol.handle) {
    protocol.handle('app', async (request) => {
      const file = fileFor(request.url);
      try {
        return new Response(await fs.promises.readFile(file || ''), { headers: headers(file) });
      } catch {
        return new Response('Not found', { status: 404 });
      }
    });
  } else {
    protocol.registerBufferProtocol('app', (request, done) => {
      const file = fileFor(request.url);
      fs.readFile(file || '', (error, data) => (error ? done({ statusCode: 404, data: Buffer.from('') }) : done({ data, headers: headers(file) })));
    });
  }
}

const openOutside = (url) => {
  if (url.startsWith('https://')) shell.openExternal(url);
};

function createWindow() {
  const window = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 900,
    minHeight: 560,
    show: false,
    backgroundColor: '#07080b',
    title: 'VYRON',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, spellcheck: false },
  });
  window.once('ready-to-show', () => {
    window.maximize();
    window.show();
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (url !== HOME) {
      event.preventDefault();
      openOutside(url);
    }
  });
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      event.preventDefault();
      window.setFullScreen(!window.isFullScreen());
    }
  });
  window.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows();
    if (window) {
      if (window.isMinimized()) window.restore();
      window.focus();
    }
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.setPermissionRequestHandler((_contents, permission, allow) => allow(permission === 'clipboard-sanitized-write'));
    session.defaultSession.setPermissionCheckHandler((_contents, permission) => permission === 'clipboard-sanitized-write');
    session.defaultSession.setSpellCheckerEnabled(false);
    // Without this, Chromium fetches a spelling dictionary from the internet on first start.
    session.defaultSession.setSpellCheckerLanguages([]);
    serve();
    launch.register(HOME);
    createWindow();
  });
  app.on('web-contents-created', (_event, contents) => contents.on('will-attach-webview', (event) => event.preventDefault()));
  app.on('window-all-closed', () => app.quit());
}
