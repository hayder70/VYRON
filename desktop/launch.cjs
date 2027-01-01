/*
 * Real programs, files and folders.
 * The page never sees or sends a path: it gets an id for something the person picked
 * in a system dialog or dropped on the window, and can only ask to open that id.
 */
const { app, dialog, ipcMain, nativeImage, shell, BrowserWindow } = require('electron');
const { execFile, spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const MAX = 2000;
let items = null;
const store = () => path.join(app.getPath('userData'), 'items.json');

function load() {
  if (items) return items;
  items = new Map();
  try {
    for (const [id, target] of Object.entries(JSON.parse(fs.readFileSync(store(), 'utf8')))) {
      if (typeof target === 'string' && path.isAbsolute(target)) items.set(id, target);
    }
  } catch {
    // no list yet
  }
  return items;
}

function save() {
  const file = store();
  fs.writeFileSync(file + '.new', JSON.stringify(Object.fromEntries(load())), { mode: 0o600 });
  fs.renameSync(file + '.new', file);
}

const desktopEntry = (target) => {
  const text = fs.readFileSync(target, 'utf8').split(/^\[(?!Desktop Entry\])/m)[0];
  return (key) => (text.match(new RegExp('^' + key + '=(.*)$', 'm')) || [])[1];
};

/* Width and height read from a PNG or JPEG's header, so a tiny file claiming an enormous picture is never decoded. */
function pixels(target) {
  const data = fs.readFileSync(target);
  if (data.length > 24 && data.readUInt32BE(0) === 0x89504e47) return data.readUInt32BE(16) * data.readUInt32BE(20);
  for (let at = 2; at + 9 < data.length && data[at] === 0xff; at += 2 + data.readUInt16BE(at + 2)) {
    if (data[at + 1] >= 0xc0 && data[at + 1] <= 0xc3) return data.readUInt16BE(at + 5) * data.readUInt16BE(at + 7);
  }
  return Infinity;
}

/* A small look at the file itself, as the file manager shows it: the photo, the first page, the frame. */
async function preview(target, ext, stat) {
  if (!stat.isFile() || target.startsWith('\\\\') || !/^(png|jpe?g|gif|webp|bmp|heic|tiff?|pdf|mp4|mkv|mov|avi|wmv|docx?|xlsx?|pptx?)$/.test(ext)) return null;
  try {
    if (process.platform === 'win32') {
      const image = await nativeImage.createThumbnailFromPath(target, { width: 48, height: 48 });
      return image.isEmpty() ? null : image.toDataURL();
    }
    if (!/^(png|jpe?g)$/.test(ext) || stat.size > 8 * 1024 * 1024 || !(pixels(target) <= 40e6)) return null;
    const image = nativeImage.createFromPath(target);
    if (image.isEmpty()) return null;
    const { width, height } = image.getSize();
    return image.resize(width > height ? { width: 48 } : { height: 48 }).toDataURL();
  } catch {
    return null; // no preview for this one: its type's icon is shown
  }
}

async function describe(target) {
  if (typeof target !== 'string' || !path.isAbsolute(target)) return null;
  let stat;
  try {
    stat = fs.statSync(target);
  } catch {
    return null;
  }
  const known = [...load()].find(([, value]) => value === target);
  const id = known ? known[0] : crypto.randomUUID();
  if (!known) {
    if (items.size >= MAX) return null;
    items.set(id, target);
  }
  const ext = path.extname(target).slice(1).toLowerCase();
  let name = stat.isDirectory() ? path.basename(target) : path.basename(target, path.extname(target));
  // A program dressed up as a document ("report.pdf.exe") keeps its whole name in view.
  if (['exe', 'lnk', 'url', 'scr', 'bat', 'cmd', 'com', 'msi', 'vbs', 'js', 'ps1', 'hta'].includes(ext) && /\.(pdf|docx?|xlsx?|pptx?|txt|jpe?g|png|gif|mp[34])$/i.test(name)) name = path.basename(target);
  if (ext === 'desktop') {
    try {
      name = desktopEntry(target)('Name') || name;
    } catch {
      // keep the file name
    }
  }
  let image = (await preview(target, ext, stat)) || undefined;
  try {
    let source = target;
    if (ext === 'lnk') source = shell.readShortcutLink(target).target || target;
    // Asking for the icon of a network path would contact that server.
    if (source.startsWith('\\\\')) source = target;
    const icon = await app.getFileIcon(source, { size: process.platform === 'linux' ? 'large' : 'normal' });
    if (!image && !icon.isEmpty()) image = icon.toDataURL();
  } catch {
    // the page draws its own icon
  }
  return {
    id,
    name: (name || target).slice(0, 80),
    fileName: path.basename(target).slice(0, 200),
    ext,
    folder: path.basename(path.dirname(target)).slice(0, 80),
    isFolder: stat.isDirectory(),
    bytes: stat.isDirectory() ? 0 : stat.size,
    image,
  };
}

async function addAll(paths) {
  const list = [];
  for (const target of paths.slice(0, 200)) {
    const item = await describe(target);
    if (item) list.push(item);
  }
  save();
  return list;
}

/* As Linux desktops do: a launcher runs only if it was installed or marked executable,
 * so a downloaded "report.desktop" opens as text instead of running its command. */
function trustedEntry(target) {
  const installed = ['/usr/share/applications/', '/usr/local/share/applications/', '/var/lib/flatpak/exports/', '/var/lib/snapd/desktop/', path.join(app.getPath('home'), '.local/share/') ];
  return installed.some((dir) => fs.realpathSync(target).startsWith(dir)) || !!(fs.statSync(target).mode & 0o111);
}

const run = (file, args) =>
  new Promise((resolve) => {
    const child = spawn(file, args, { detached: true, stdio: 'ignore', cwd: app.getPath('home') });
    child.once('error', (error) => resolve(error.message));
    child.once('spawn', () => {
      child.unref();
      resolve('');
    });
  });

async function open(id) {
  const target = load().get(id);
  if (!target) return 'This item is no longer known. Add it again.';
  if (!fs.existsSync(target)) return 'Not found. It was moved or removed.';
  if (process.platform === 'linux') {
    if (target.endsWith('.desktop') && trustedEntry(target)) {
      return new Promise((resolve) => execFile('gio', ['launch', target], (error) => resolve(error ? 'Could not start it.' : '')));
    }
    const stat = fs.statSync(target);
    const head = Buffer.alloc(4);
    if (stat.isFile() && stat.mode & 0o111) {
      const fd = fs.openSync(target, 'r');
      fs.readSync(fd, head, 0, 4, 0);
      fs.closeSync(fd);
      // Only real programs and scripts run; a picture with a stray executable bit just opens.
      if (head.toString('latin1') === '\x7fELF' || head.toString('latin1', 0, 2) === '#!') return run(target, []);
    }
  }
  return shell.openPath(target);
}

const DIALOGS = {
  program: () => ({
    title: 'Add programs',
    properties: ['openFile', 'multiSelections'],
    defaultPath:
      process.platform === 'win32'
        ? path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft\\Windows\\Start Menu\\Programs')
        : '/usr/share/applications',
  }),
  file: () => ({ title: 'Add files', properties: ['openFile', 'multiSelections'] }),
  folder: () => ({ title: 'Add folders', properties: ['openDirectory', 'multiSelections'] }),
};

/* What is on the person's desktop: names and icons only. Nothing is moved, renamed or changed. */
async function scan() {
  const places = [app.getPath('desktop')];
  if (process.platform === 'win32') places.push(path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Desktop'));
  const found = [];
  for (const place of places) {
    if (path.resolve(place) === path.resolve(app.getPath('home'))) continue; // no separate desktop folder
    let names = [];
    try {
      names = fs.readdirSync(place).sort((a, b) => a.localeCompare(b));
    } catch {
      continue;
    }
    for (const name of names) {
      if (name.startsWith('.') || name.startsWith('~$') || /^(desktop\.ini|thumbs\.db|vyron\.lnk|vyron\.desktop)$/i.test(name)) continue;
      found.push(path.join(place, name));
    }
  }
  return addAll(found);
}

/* The programs installed on this computer, as the Start menu (or the applications list) shows them, and the
 * person's own folders: used once, so that the sections are not empty at first. Read only. */
const FIRST = /chrome|edge|firefox|brave|opera|word|excel|powerpoint|outlook|photoshop|illustrator|premiere|figma|blender|visual studio|code|notepad|vlc|spotify|discord|telegram|whatsapp|zoom|teams|steam|obs|writer|calc|gimp|terminal|files/i;
const NOT_A_PROGRAM = /uninstall|unins\d|إزالة|read ?me|help|documentation|website|web site|license|release notes|manual|what's new|repair|safe mode|vyron/i;

function menuEntries() {
  const roots =
    process.platform === 'win32'
      ? [process.env.ProgramData, app.getPath('appData')].filter(Boolean).map((base) => path.join(base, 'Microsoft', 'Windows', 'Start Menu', 'Programs'))
      : ['/usr/share/applications', path.join(app.getPath('home'), '.local/share/applications')];
  const found = new Map(); // by name, so the same program is listed once
  const look = (dir, depth) => {
    let list = [];
    try {
      list = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of list) {
      const target = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (depth < 3 && !/startup|accessories|administrative|accessibility|maintenance|system tools/i.test(entry.name)) look(target, depth + 1);
        continue;
      }
      let name = path.basename(entry.name, path.extname(entry.name));
      try {
        if (process.platform === 'win32') {
          if (!/\.lnk$/i.test(entry.name) || !/\.exe$/i.test(shell.readShortcutLink(target).target)) continue;
        } else {
          if (!entry.name.endsWith('.desktop')) continue;
          const value = desktopEntry(target);
          if (value('NoDisplay') === 'true' || value('Hidden') === 'true' || value('Terminal') === 'true' || value('Type') !== 'Application') continue;
          name = value('Name') || name;
        }
      } catch {
        continue;
      }
      if (!NOT_A_PROGRAM.test(name)) found.set(name.toLowerCase(), { name, target });
    }
  };
  roots.forEach((root) => look(root, 0));
  return [...found.values()].sort((a, b) => Number(FIRST.test(b.name)) - Number(FIRST.test(a.name)) || a.name.localeCompare(b.name)).slice(0, 24);
}

async function installed() {
  const folders = ['documents', 'downloads', 'pictures', 'music', 'videos']
    .map((name) => {
      try {
        return app.getPath(name);
      } catch {
        return '';
      }
    })
    .filter((dir) => dir && path.resolve(dir) !== path.resolve(app.getPath('home')) && fs.existsSync(dir));
  return { programs: await addAll(menuEntries().map((e) => e.target)), folders: await addAll(folders) };
}

/* The few desktop actions of the right-click menu. A fixed list: the page sends a word, never a
 * path or a command. The only thing ever created is an empty folder, and only when asked. */
function newFolder(name) {
  const base = app.getPath('desktop');
  for (let n = 1; n < 100; n++) {
    try {
      fs.mkdirSync(path.join(base, n === 1 ? name : `${name} (${n})`));
      return true;
    } catch (error) {
      if (error.code !== 'EEXIST') return false;
    }
  }
  return false;
}

/* Windows 7 and 8 have no ms-settings: pages; their Control Panel is started from System32. */
function settingsPage(page) {
  if (process.platform !== 'win32') return false;
  if (Number(require('os').release().split('.')[0]) >= 10) shell.openExternal(`ms-settings:${page === 'display' ? 'display' : 'personalization'}`);
  else {
    const system = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'control.exe');
    run(system, page === 'display' ? ['desk.cpl'] : ['/name', 'Microsoft.Personalization']);
  }
  return true;
}

async function desk(action, lang) {
  if (action === 'new-folder') return newFolder(lang === 'ar' ? 'مجلد جديد' : 'New folder');
  if (action === 'open-desktop') return !(await shell.openPath(app.getPath('desktop')));
  if (action === 'display' || action === 'personalize') return settingsPage(action);
  return false;
}

function register(home) {
  const handle = (channel, action) =>
    ipcMain.handle(channel, (event, value, extra) => {
      // Only our own page, never a frame or another address.
      if (!event.senderFrame || event.senderFrame.url !== home) return null;
      return action(value, BrowserWindow.fromWebContents(event.sender), extra);
    });
  handle('vyron:pick', async (kind, window) => {
    if (!Object.prototype.hasOwnProperty.call(DIALOGS, kind)) return [];
    const result = await dialog.showOpenDialog(window, DIALOGS[kind]());
    return result.canceled ? [] : addAll(result.filePaths);
  });
  handle('vyron:add', (paths) => (Array.isArray(paths) ? addAll(paths) : []));
  handle('vyron:scan', () => scan());
  handle('vyron:installed', () => installed());
  // Shows where it is, in the system's file manager. Nothing is touched.
  handle('vyron:reveal', (id) => {
    const target = typeof id === 'string' && load().get(id);
    if (target && fs.existsSync(target)) shell.showItemInFolder(target);
  });
  handle('vyron:desk', (action, _window, lang) => desk(action, lang));
  handle('vyron:open', (id) => (typeof id === 'string' ? open(id) : ''));
}

module.exports = { register };
