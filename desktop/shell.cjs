/* What keeps VYRON around while its screen is closed: the tray icon, the small desktop clock and start-up. */
const { app, BrowserWindow, Menu, nativeImage, screen, Tray } = require('electron');
const fs = require('fs');
const path = require('path');

const WIDGET = 'app://vyron/widget.html';
const AUTOSTART = () => path.join(app.getPath('appData'), 'autostart', 'vyron.desktop');
const STORE = () => path.join(app.getPath('userData'), 'shell.json');
const SIZE = { width: 250, height: 100 };

let tray = null;
let widget = null;
let busy = false; // a game or film has the screen
let act = null; // what the menu can do, given by main.cjs
const state = { lang: 'en', zone: 'overview', accent: '#d8bc8a', timeZone: '', paused: false, x: null, y: null };

const save = () => {
  try {
    const { paused, x, y, lang, accent, timeZone } = state;
    fs.writeFileSync(STORE(), JSON.stringify({ paused, x, y, lang, accent, timeZone }));
  } catch {
    // Kept for this run only.
  }
};

const zoneExists = (name) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: name });
    return true;
  } catch {
    return false;
  }
};

/* Values from the page or the saved file are only taken when they look right. */
function take(next = {}) {
  if (next.lang === 'en' || next.lang === 'ar') state.lang = next.lang;
  if (['overview', 'creative', 'focus'].includes(next.zone)) state.zone = next.zone;
  if (typeof next.accent === 'string' && /^#[0-9a-f]{6}$/i.test(next.accent)) state.accent = next.accent;
  if (typeof next.timeZone === 'string' && next.timeZone.length < 60 && zoneExists(next.timeZone)) state.timeZone = next.timeZone;
}

/* The saved corner, if it is still on a screen; otherwise the top right of the main one. */
function place() {
  const fits = screen.getAllDisplays().some(({ workArea: a }) => state.x >= a.x && state.y >= a.y && state.x + SIZE.width <= a.x + a.width && state.y + SIZE.height <= a.y + a.height);
  if (state.x !== null && fits) return { x: state.x, y: state.y };
  const a = screen.getPrimaryDisplay().workArea;
  return { x: a.x + a.width - SIZE.width - 24, y: a.y + 24 };
}

const widgetAddress = () => `${WIDGET}#${new URLSearchParams({ lang: state.lang, accent: state.accent, tz: state.timeZone })}`;

function showWidget() {
  if (widget || state.paused || busy) return;
  widget = new BrowserWindow({
    ...SIZE,
    ...place(),
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    show: false,
    title: 'VYRON clock',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, spellcheck: false },
  });
  const made = widget;
  made.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  made.webContents.on('will-navigate', (event) => event.preventDefault());
  made.once('ready-to-show', () => made.showInactive());
  made.on('move', () => {
    [state.x, state.y] = made.getPosition();
  });
  made.on('close', save);
  made.on('closed', () => widget === made && (widget = null));
  made.loadURL(widgetAddress());
}

function hideWidget() {
  if (!widget) return;
  save();
  widget.destroy();
  widget = null;
}

/* Start with the computer. Off until the person (or the installer's checkbox) turns it on. */
const LOGIN = () => ({ path: process.execPath, args: ['--background'] });
const startsWithSystem = () => (process.platform === 'linux' ? fs.existsSync(AUTOSTART()) : app.getLoginItemSettings(LOGIN()).openAtLogin);

function setStartsWithSystem(on) {
  if (process.platform !== 'linux') app.setLoginItemSettings({ ...LOGIN(), openAtLogin: !!on });
  else if (!on) fs.rmSync(AUTOSTART(), { force: true });
  else {
    const program = (process.env.APPIMAGE || process.execPath).replace(/[\\"`$]/g, '\\$&').replace(/%/g, '%%');
    fs.mkdirSync(path.dirname(AUTOSTART()), { recursive: true });
    fs.writeFileSync(AUTOSTART(), `[Desktop Entry]\nType=Application\nName=VYRON\nExec="${program.replace(/\\/g, '\\\\')}" --background\nTerminal=false\n`);
  }
  return startsWithSystem();
}

function menu() {
  const say = (en, ar) => (state.lang === 'ar' ? ar : en);
  const layout = (zone, en, ar) => ({ label: say(en, ar), type: 'radio', checked: state.zone === zone, click: () => act.command('layout', zone) });
  return Menu.buildFromTemplate([
    { id: 'open', label: say('Open Dashboard', 'فتح الواجهة'), click: () => act.command('home') },
    { id: 'widgets', label: say('Manage Widgets', 'إدارة الأدوات'), click: () => act.command('widgets') },
    { id: 'layout', label: say('Switch Layout', 'تبديل الترتيب'), submenu: [layout('overview', 'Space', 'المساحة'), layout('creative', 'Studio', 'الاستوديو'), layout('focus', 'Focus', 'التركيز')] },
    { type: 'separator' },
    { id: 'pause', label: state.paused ? say('Resume Widgets', 'استئناف الأدوات') : say('Pause Widgets', 'إيقاف الأدوات مؤقتاً'), click: () => setPaused(!state.paused) },
    { id: 'settings', label: say('Settings', 'الإعدادات'), click: () => act.command('settings') },
    { type: 'separator' },
    { id: 'exit', label: say('Exit', 'خروج'), click: () => app.quit() },
  ]);
}

const refresh = () => tray && tray.setContextMenu(menu());

function setPaused(paused) {
  state.paused = paused;
  save();
  if (paused) hideWidget();
  else if (act.away()) showWidget();
  act.paused(paused);
  refresh();
}

/* While something else has the whole screen VYRON rests, and comes back as it was. The person's own
 * pause is left as it is. */
function setBusy(next) {
  busy = next;
  if (next) hideWidget();
  else if (act.away()) showWidget();
  act.paused(next || state.paused);
}

/* One picture per Windows scaling step, so the icon stays sharp beside the clock. */
function trayImage() {
  const whole = nativeImage.createFromPath(path.join(__dirname, 'icon.png'));
  const image = nativeImage.createEmpty();
  for (const scaleFactor of [1, 1.25, 1.5, 2]) {
    const size = Math.round(16 * scaleFactor);
    image.addRepresentation({ scaleFactor, width: size, height: size, buffer: whole.resize({ width: size, height: size, quality: 'best' }).toPNG() });
  }
  return image;
}

function start(actions) {
  act = actions;
  try {
    const kept = JSON.parse(fs.readFileSync(STORE(), 'utf8'));
    take(kept);
    state.paused = kept.paused === true;
    if (Number.isInteger(kept.x) && Number.isInteger(kept.y)) [state.x, state.y] = [kept.x, kept.y];
  } catch {
    // First run.
  }
  try {
    tray = new Tray(trayImage());
    tray.setToolTip('VYRON');
    tray.on('click', () => act.open());
    refresh();
  } catch (error) {
    console.error('no tray icon:', error.message); // some Linux desktops have no tray
  }
}

/* The page tells the shell its language, layout, colour and time zone. */
function update(next) {
  const before = widget && widgetAddress();
  take(next);
  refresh();
  save();
  if (widget && widgetAddress() !== before) widget.loadURL(widgetAddress());
  return { paused: state.paused };
}

module.exports = { setBusy, WIDGET, start, update, setPaused, showWidget, hideWidget, startsWithSystem, setStartsWithSystem, save };
