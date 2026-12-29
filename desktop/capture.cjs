/* What happens to a chosen picture. It is only held in memory until the person picks:
 * a floating picture (nothing kept), the wallpaper (kept in Pictures\VYRON), the editor, or nothing. */
const { app, BrowserWindow, dialog, ipcMain, screen, shell } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const wallpaper = require('./wallpaper.cjs');

const MENU = 'app://vyron/actions.html';
const REF = 'app://vyron/ref.html';
const MENU_SIZE = { width: 360, height: 540 };
const MOST_REFS = 8; // each one holds its picture in memory
const DATA = /^data:image\/(jpeg|png|webp|gif|avif);base64,([A-Za-z0-9+/]+=*)$/;
const LIMIT = 40 * 1024 * 1024;

let act = null; // given by main.cjs and picker.cjs
let menu = null;
let waiting = null; // { load, source }
const refs = new Map(); // window -> { data, source }

const sound = (data) => (typeof data === 'string' && data.length < LIMIT ? DATA.exec(data) : null);
const webAddress = (text) => {
  try {
    const url = new URL(text);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
};

const page = (options) => {
  const window = new BrowserWindow({
    ...options,
    frame: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    show: false,
    backgroundColor: '#101218',
    title: 'VYRON',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, spellcheck: false },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  return window;
};

/* Beside the picture, never over it when there is room, and always inside the screen. */
function beside(anchor) {
  const { workArea: a } = screen.getDisplayNearestPoint({ x: Math.round(anchor.x), y: Math.round(anchor.y) });
  const { width, height } = MENU_SIZE;
  let x = anchor.x + anchor.width + 12;
  if (x + width > a.x + a.width) x = anchor.x - width - 12;
  if (x < a.x) x = a.x + a.width - width - 12;
  const y = Math.max(a.y + 8, Math.min(anchor.y, a.y + a.height - height - 8));
  return { x: Math.round(x), y: Math.round(y) };
}

const closeMenu = () => {
  if (menu && !menu.isDestroyed()) menu.destroy();
  menu = null;
  waiting = null;
};

function ask({ anchor, load, source, lang }) {
  closeMenu();
  waiting = { load, source: webAddress(source) };
  const made = page({ ...MENU_SIZE, ...beside(anchor), resizable: false, alwaysOnTop: true });
  menu = made;
  made.once('ready-to-show', () => made.show());
  made.on('blur', () => !made.busy && menu === made && closeMenu()); // a click anywhere else
  made.on('closed', () => menu === made && (menu = null));
  made.loadURL(`${MENU}#lang=${lang === 'ar' ? 'ar' : 'en'}`);
}

/* A floating picture on the desktop. Gone when VYRON exits: nothing is written. */
function float(data, source, size = {}) {
  if (!sound(data) || refs.size >= MOST_REFS) return false;
  const ratio = size.w > 0 && size.h > 0 ? Math.min(4, Math.max(0.25, size.w / size.h)) : 4 / 3;
  const width = Math.round(ratio >= 1 ? 380 : 380 * ratio);
  const window = page({ width, height: Math.round(width / ratio), minWidth: 140, minHeight: 100, resizable: true, alwaysOnTop: false });
  refs.set(window, { data, source: webAddress(source) });
  window.once('ready-to-show', () => window.showInactive());
  window.on('closed', () => refs.delete(window));
  window.loadURL(REF);
  return true;
}

/* The picture as it came, in the person's Pictures folder. An existing file is never written over. */
async function store(data) {
  const match = sound(data);
  if (!match) return null;
  const bytes = Buffer.from(match[2], 'base64');
  const folder = path.join(app.getPath('pictures'), 'VYRON');
  const file = path.join(folder, `vyron-${crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 12)}.${match[1] === 'jpeg' ? 'jpg' : match[1]}`);
  await fs.promises.mkdir(folder, { recursive: true });
  await fs.promises.writeFile(file, bytes, { flag: 'wx' }).catch((error) => {
    if (error.code !== 'EEXIST') throw error;
  });
  return file;
}

/* Download, set as the Windows wallpaper, and show the same picture behind VYRON.
 * `shown` is a JPEG or PNG copy, for formats Windows cannot use as a background. */
async function useAsWallpaper(data, style, shown) {
  try {
    const original = await store(data);
    const usable = /^data:image\/(jpeg|png);/.test(data) ? data : shown;
    if (!original || !sound(usable)) return { ok: false };
    const file = usable === data ? original : await store(usable);
    const windows = wallpaper.supported ? await wallpaper.set(file, style) : false;
    const inside = await act.keep(usable);
    if (inside) act.background(inside);
    return { ok: wallpaper.supported ? windows : !!inside, windows, saved: original };
  } catch {
    return { ok: false };
  }
}

async function saveAs(data, parent) {
  const match = sound(data);
  if (!match) return false;
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  // The system dialog asks before writing over anything.
  const { filePath } = await dialog.showSaveDialog(parent, { defaultPath: path.join(app.getPath('pictures'), `picture.${ext}`), filters: [{ name: 'Picture', extensions: [ext] }] });
  if (!filePath) return false;
  await fs.promises.writeFile(filePath, Buffer.from(match[2], 'base64'));
  return true;
}

function init(actions) {
  act = actions;
  const mine = (event, pages) => pages.includes((event.senderFrame?.url ?? '').split('#')[0]) && BrowserWindow.fromWebContents(event.sender);

  ipcMain.handle('vyron:capture', async (event, choice, options = {}) => {
    const window = mine(event, [MENU]);
    if (!window || window !== menu || !waiting) return null;
    const { load, source } = waiting;
    if (choice === 'get') {
      const data = await load.catch(() => null);
      return { data: sound(data) ? data : null, site: source ? new URL(source).hostname : '', windows: wallpaper.supported };
    }
    if (choice === 'close') return closeMenu();
    if (choice === 'undo') return wallpaper.undo();
    const data = await load.catch(() => null);
    if (!sound(data)) return { ok: false };
    if (choice === 'workspace') {
      const ok = float(data, source, options);
      if (ok) closeMenu();
      return { ok };
    }
    if (choice === 'edit') {
      closeMenu();
      await act.edit(data, source);
      return { ok: true };
    }
    if (choice === 'wallpaper') {
      window.busy = true;
      const done = await useAsWallpaper(data, options.style, options.shown);
      if (!window.isDestroyed()) window.busy = false;
      return done;
    }
    return null;
  });

  ipcMain.handle('vyron:ref', async (event, op) => {
    const window = mine(event, [REF]);
    const ref = window && refs.get(window);
    if (!ref) return null;
    if (op === 'get') return { data: ref.data, source: !!ref.source, windows: process.platform === 'win32' };
    if (op === 'close') return window.destroy();
    if (op === 'pin') {
      window.setAlwaysOnTop(!window.isAlwaysOnTop());
      return window.isAlwaysOnTop();
    }
    if (op === 'edit') return void act.edit(ref.data, ref.source);
    if (op === 'source' && ref.source) return void shell.openExternal(ref.source);
    if (typeof op === 'number' && op >= 0.15 && op <= 1) return window.setOpacity(op);
    return null;
  });
}

/* From the editor, in the main window. */
async function use(action, data, style, source, parent) {
  if (action === 'undo') return { ok: await wallpaper.undo() };
  if (action === 'workspace') return { ok: float(data, source, style) };
  if (action === 'save') return { ok: await saveAs(data, parent).catch(() => false) };
  if (action === 'wallpaper') return useAsWallpaper(data, style, data);
  return { ok: false };
}

const setPaused = (paused) => refs.forEach((_ref, window) => (paused ? window.hide() : window.showInactive()));

module.exports = { init, ask, use, setPaused, close: closeMenu, windowsWallpaper: wallpaper.supported };
