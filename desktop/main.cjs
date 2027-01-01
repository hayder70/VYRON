/* VYRON desktop shell: one window showing the built interface from the install folder. */
const { app, BrowserWindow, ipcMain, Menu, powerMonitor, protocol, screen, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const launch = require('./launch.cjs');
const online = require('./online.cjs');
const picker = require('./picker.cjs');
const tray = require('./shell.cjs');
const capture = require('./capture.cjs');
const system = require('./system.cjs');
const care = require('./care.cjs');

const ROOT = path.join(__dirname, 'ui');
const HOME = 'app://vyron/index.html';
const EYE = 'app://vyron/eye.html';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
/* Everything comes from the program itself; a web picture is fetched once, by the shell, when the person asks. */
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'";

// Its own data folder, so it never mixes with files left by an earlier VYRON.
app.setPath('userData', path.join(app.getPath('appData'), 'VYRON Desktop'));
app.setAppUserModelId('com.urukarc7.vyron.desktop'); // the installer's shortcuts carry the same name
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
      const file = picker.pictureFile(request.url) || fileFor(request.url);
      try {
        return new Response(await fs.promises.readFile(file || ''), { headers: headers(file) });
      } catch {
        return new Response('Not found', { status: 404 });
      }
    });
  } else {
    protocol.registerBufferProtocol('app', (request, done) => {
      const file = picker.pictureFile(request.url) || fileFor(request.url);
      fs.readFile(file || '', (error, data) => (error ? done({ statusCode: 404, data: Buffer.from('') }) : done({ data, headers: headers(file) })));
    });
  }
}

const openOutside = (url) => {
  if (url.startsWith('https://')) shell.openExternal(url);
};

let main = null;
let eye = null; // the small button shown while VYRON is out of the way
let sliding = false;
let quitting = false; // only "Exit" (or Windows shutting down) really ends VYRON

/* The screen without the taskbar: VYRON is an ordinary window, it never replaces the desktop. */
function area() {
  const { workArea, bounds } = care.chosenDisplay();
  // A hidden (auto-hide) taskbar only comes up if no window covers the very bottom of the screen.
  if (process.platform === 'win32' && workArea.height >= bounds.height) return { ...workArea, height: bounds.height - 2 };
  return workArea;
}

function slide(window, from, to) {
  const { x, y, width, height } = area();
  return new Promise((resolve) => {
    let step = 0;
    const timer = setInterval(() => {
      const t = ++step / 14;
      const at = from + (to - from) * (1 - (1 - t) ** 3);
      if (!window.isDestroyed()) window.setBounds({ x, y: Math.round(y + height * at), width, height });
      if (step >= 14 || window.isDestroyed()) {
        clearInterval(timer);
        resolve();
      }
    }, 16);
  });
}

async function hideAway() {
  if (sliding || eye || !main) return;
  sliding = true;
  await slide(main, 0, 1);
  main.hide();
  const { x, y, width, height } = area();
  eye = new BrowserWindow({
    width: 56,
    height: 56,
    x: Math.round(x + width / 2 - 28),
    y: y + height - 66,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    backgroundColor: '#07080b',
    title: 'VYRON',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, spellcheck: false },
  });
  eye.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  eye.webContents.on('will-navigate', (event) => event.preventDefault());
  eye.on('close', (event) => {
    if (quitting) return;
    event.preventDefault(); // Alt+F4 on the button: VYRON stays, in the tray
    eye.destroy();
    eye = null;
    tray.showWidget();
  });
  eye.loadURL(EYE);
  sliding = false;
}

async function bringBack() {
  if (sliding || !eye || !main) return;
  sliding = true;
  eye.destroy();
  eye = null;
  main.setBounds({ ...area(), y: area().y + area().height });
  main.show();
  await slide(main, 1, 0);
  main.setBounds(area());
  main.focus();
  sliding = false;
}

/* Closing the screen keeps VYRON running: the tray icon and the desktop clock stay. */
async function closeAway() {
  if (sliding || !main) return;
  if (eye) {
    eye.destroy();
    eye = null;
  }
  main.hide();
  tray.showWidget();
}

async function showMain() {
  if (!main) return;
  tray.hideWidget();
  if (eye) return bringBack();
  if (main.isMinimized()) main.restore();
  main.setBounds(area());
  main.show();
  main.focus();
}

const command = async (name, value) => {
  if (name !== 'layout') await showMain();
  main?.webContents.send('vyron:command', name, value);
};

/* A picture chosen in the web window: VYRON comes back and shows it, ready to be turned. */
async function deliver(data, source = '') {
  await showMain();
  if (!main) return;
  main.webContents.send('vyron:picture', data, source);
}

function register() {
  const handle = (channel, pages, action) =>
    ipcMain.handle(channel, (event, ...values) => {
      if (event.senderFrame && pages.includes(event.senderFrame.url)) return action(...values);
      return null;
    });
  handle('vyron:web', [HOME], online.openWeb);
  handle('vyron:browse', [HOME], (text, lang) => picker.open(text, lang === 'ar' ? 'ar' : 'en', deliver));
  handle('vyron:link', [HOME], (link) => picker.fromLink(link, deliver));
  handle('vyron:keep', [HOME], picker.keep);
  handle('vyron:use', [HOME], (action, data, style, source) => capture.use(action, data, style, source, main));
  handle('vyron:cities', [HOME], online.cities);
  handle('vyron:sky', [HOME], online.sky);
  handle('vyron:system', [HOME], system.read);
  handle('vyron:media', [HOME], system.media);
  handle('vyron:backup-save', [HOME], care.backupSave);
  handle('vyron:backup-list', [HOME], care.backupList);
  handle('vyron:backup-read', [HOME], care.backupRead);
  handle('vyron:update', [HOME], care.update);
  handle('vyron:displays', [HOME], care.displays);
  handle('vyron:awareness', [HOME], care.awareness);
  handle('vyron:hide', [HOME], () => void hideAway());
  ipcMain.handle('vyron:show', (event) => {
    const from = event.senderFrame?.url ?? '';
    if (from === EYE) return void bringBack();
    if (from.split('#')[0] === tray.WIDGET) return void showMain();
  });
  handle('vyron:close', [HOME], () => void closeAway());
  handle('vyron:wake', [HOME], () => void showMain()); // an alarm or timer is ringing
  handle('vyron:state', [HOME], tray.update);
  handle('vyron:startup', [HOME], (on) => (typeof on === 'boolean' ? tray.setStartsWithSystem(on) : tray.startsWithSystem()));
  handle('vyron:resume', [HOME], () => void tray.setPaused(false));
  handle('vyron:quit', [HOME], () => void app.quit());
}

function createWindow() {
  const window = new BrowserWindow({
    ...area(),
    frame: false, // no title bar: the eye button in the program takes its place
    resizable: false, // it is the desktop: no resize arrows at its edges, nothing to drag it by
    movable: false,
    maximizable: false,
    thickFrame: false,
    show: false,
    backgroundColor: '#07080b',
    title: 'VYRON',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, spellcheck: false },
  });
  main = window;
  window.once('ready-to-show', () => {
    window.setBounds(area());
    // Started with the computer: wait in the tray, with only the clock on the desktop.
    if (process.argv.includes('--background')) tray.showWidget();
    else window.show();
  });
  window.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    void closeAway();
  });
  window.on('session-end', () => (quitting = true)); // never hold up a Windows shutdown
  window.on('closed', () => {
    main = null;
    app.quit();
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
      window.setResizable(true); // Windows will not change a fixed window to full screen and back
      window.setFullScreen(!window.isFullScreen());
      if (!window.isFullScreen()) {
        window.setResizable(false);
        window.setBounds(area());
      }
    }
  });
  window.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    if (!argv.includes('--background')) void showMain();
  });
  app.on('before-quit', () => {
    quitting = true;
    system.stop();
    care.stop();
    tray.save();
    session.defaultSession.flushStorageData();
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
    register();
    tray.start({ open: () => void showMain(), command, away: () => !!main && !main.isVisible() && !eye, paused: (paused) => {
      capture.setPaused(paused);
      main?.webContents.send('vyron:command', 'paused', paused);
    } });
    capture.init({ keep: picker.keep, edit: deliver, background: (url) => main?.webContents.send('vyron:command', 'background', url) });
    createWindow();
    main.on('closed', () => picker.close()); // closing VYRON closes its web window too
    const fit = () => main && !eye && !sliding && main.setBounds(area());
    care.start({ display: fit, full: tray.setBusy });
    main.setBounds(area());
    screen.on('display-added', fit);
    screen.on('display-metrics-changed', fit);
    screen.on('display-removed', fit);
    powerMonitor.on('resume', fit); // monitors can change while the computer sleeps
  });
  app.on('web-contents-created', (_event, contents) => contents.on('will-attach-webview', (event) => event.preventDefault()));
  app.on('window-all-closed', () => app.quit());
}
