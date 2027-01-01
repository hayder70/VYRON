/* Looking after VYRON: backup files, updates, the chosen screen and noticing full-screen programs. */
const { app, dialog, net, screen, shell } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { updater } = require('./update.cjs');

const data = (...parts) => path.join(app.getPath('userData'), ...parts);
const WINDOWS = process.platform === 'win32';

/* Settings of this file only. */
const STORE = () => data('care.json');
let kept = { display: null, fullscreen: false };
function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(STORE(), 'utf8'));
    kept = { display: Number.isFinite(raw.display) ? raw.display : null, fullscreen: raw.fullscreen === true };
  } catch {
    // First run.
  }
}
const save = () => {
  try {
    fs.writeFileSync(STORE(), JSON.stringify(kept));
  } catch {
    // Kept for this run only.
  }
};

/* Backups: a new file every time, read back before it counts, old ones removed only afterwards. */
const KINDS = { auto: 10, point: 10, manual: 30 };
const BACKUP = /^(auto|point|manual)-(\d{13})\.vyron-backup$/;
const folder = () => data('backups');

function backupList() {
  try {
    return fs.readdirSync(folder()).flatMap((name) => {
      const m = BACKUP.exec(name);
      return m ? [{ name, kind: m[1], at: Number(m[2]), bytes: fs.statSync(path.join(folder(), name)).size }] : [];
    }).sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

function backupSave(text, kind) {
  if (typeof text !== 'string' || text.length > 30_000_000 || !Object.hasOwn(KINDS, kind)) return null;
  fs.mkdirSync(folder(), { recursive: true });
  const same = backupList().filter((b) => b.kind === kind);
  // The person's own backups are never thrown away for them.
  if (kind === 'manual' && same.length >= KINDS.manual) return null;
  let at = Date.now();
  while (fs.existsSync(path.join(folder(), `${kind}-${at}.vyron-backup`))) at++;
  const file = path.join(folder(), `${kind}-${at}.vyron-backup`);
  fs.writeFileSync(file + '.new', text, { mode: 0o600 });
  if (fs.readFileSync(file + '.new', 'utf8') !== text) return null;
  fs.renameSync(file + '.new', file);
  for (const old of same.slice(KINDS[kind] - 1)) if (kind !== 'manual') fs.rmSync(path.join(folder(), old.name), { force: true });
  return path.basename(file);
}

function backupRead(name) {
  if (typeof name !== 'string' || !BACKUP.test(name)) return null;
  try {
    return fs.readFileSync(path.join(folder(), name), 'utf8');
  } catch {
    return null;
  }
}

/* Only GitHub and its file host, over https, are ever followed. */
const allowed = (url) => {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && (hostname === 'github.com' || hostname === 'api.github.com' || hostname.endsWith('.githubusercontent.com'));
  } catch {
    return false;
  }
};

function get(url, limit) {
  return new Promise((resolve, reject) => {
    if (!allowed(url)) return reject(new Error('that address is not allowed'));
    const request = net.request({ url, redirect: 'manual' });
    const timer = setTimeout(() => (request.abort(), reject(new Error('the server took too long'))), 10 * 60 * 1000);
    const done = (error, value) => {
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(value);
    };
    request.setHeader('User-Agent', 'VYRON-Desktop');
    request.on('redirect', (_status, _method, to) => {
      if (allowed(to)) request.followRedirect();
      else (request.abort(), done(new Error('redirected to an address that is not allowed')));
    });
    request.on('response', (response) => {
      if (response.statusCode !== 200) return (request.abort(), done(new Error(`the server answered ${response.statusCode}`)));
      const parts = [];
      let size = 0;
      response.on('data', (chunk) => {
        size += chunk.length;
        if (size > limit) return (request.abort(), done(new Error('the file is larger than expected')));
        parts.push(chunk);
      });
      response.on('end', () => done(null, Buffer.concat(parts)));
      response.on('error', (error) => done(error));
    });
    request.on('error', (error) => done(error));
    request.end();
  });
}

let up = null;
const updates = () =>
  (up ??= updater({
    get,
    folder: data('updates'),
    version: app.getVersion(),
    system: { platform: process.platform, release: os.release(), legacy: Number(process.versions.electron.split('.')[0]) < 30, appImage: !!process.env.APPIMAGE },
  }));

let busy = false;
async function update(action, version) {
  if (action === 'kept') return { current: app.getVersion(), kept: updates().kept().map((f) => f.version) };
  if (action === 'check' || action === 'download') {
    if (busy) return { ok: false, problem: 'Already working on it.' };
    busy = true;
    try {
      return { ok: true, ...(await updates()[action]()) };
    } catch (error) {
      return { ok: false, problem: `Could not reach the update: ${error.message}` };
    } finally {
      busy = false;
    }
  }
  if (action !== 'install') return null;
  const file = updates().file(version);
  if (!file) return { ok: false, problem: 'That installer is not here.' };
  const answer = await dialog.showMessageBox({
    type: 'question',
    buttons: ['Cancel', 'Continue'],
    defaultId: 0,
    cancelId: 0,
    message: `Install VYRON ${version}?`,
    detail: process.platform === 'linux' ? 'The file will be shown in its folder. Close VYRON and open it.' : 'VYRON will close and the installer will open. It is not code-signed, so Windows may warn you.',
  });
  if (answer.response !== 1) return { ok: false, problem: '' };
  if (process.platform === 'linux') {
    if (process.env.APPIMAGE) fs.chmodSync(file, 0o755);
    shell.showItemInFolder(file);
    return { ok: true };
  }
  const problem = await shell.openPath(file);
  if (problem) return { ok: false, problem };
  setTimeout(() => app.quit(), 500);
  return { ok: true };
}

/* Screens. A chosen one that is unplugged is used again when it comes back. */
const chosenDisplay = () => screen.getAllDisplays().find((d) => d.id === kept.display) ?? screen.getPrimaryDisplay();
function displays(choice) {
  if (choice !== undefined) {
    kept.display = screen.getAllDisplays().some((d) => d.id === choice) ? choice : null;
    save();
    onDisplay?.();
  }
  const main = screen.getPrimaryDisplay().id;
  return { chosen: kept.display, list: screen.getAllDisplays().map((d) => ({ id: d.id, width: d.size.width, height: d.size.height, scale: d.scaleFactor, primary: d.id === main })) };
}

/* Windows can say whether a game, a film or a presentation has the screen. One small helper asks it
 * every few seconds, only while the person has this turned on. It reads; it touches nothing. */
const STATE = `$ErrorActionPreference='Stop'; $q = Add-Type -PassThru -Name Q -Namespace V -MemberDefinition '[DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int state);'; while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { $s = 0; [void]$q::SHQueryUserNotificationState([ref]$s); [Console]::Out.WriteLine($s); Start-Sleep -Seconds 4 }`;
const FULL = [2, 3, 4]; // full screen, Direct3D full screen, presentation
let watcher = null;
let full = false;
let onFull = null;
let onDisplay = null;

function say(next) {
  if (next === full) return;
  full = next;
  onFull?.(full);
}

function watch() {
  const wanted = WINDOWS && kept.fullscreen;
  if (!wanted) {
    watcher?.kill();
    watcher = null;
    say(false);
    return;
  }
  if (watcher) return;
  const program = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  watcher = spawn(program, ['-NoProfile', '-NonInteractive', '-Command', STATE], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  const mine = watcher;
  watcher.stdout.on('data', (chunk) => {
    const state = Number(String(chunk).trim().split(/\s+/).pop());
    if (watcher === mine && Number.isInteger(state)) say(FULL.includes(state));
  });
  watcher.on('error', () => watcher === mine && (watcher = null));
  watcher.on('exit', () => watcher === mine && ((watcher = null), say(false)));
}

function awareness(on) {
  if (typeof on === 'boolean') {
    kept.fullscreen = on;
    save();
    watch();
  }
  return { possible: WINDOWS, on: kept.fullscreen, full };
}

function start(actions) {
  onFull = actions.full;
  onDisplay = actions.display;
  load();
  watch();
}

const stop = () => {
  watcher?.kill();
  watcher = null;
};

module.exports = { start, stop, backupSave, backupList, backupRead, update, displays, chosenDisplay, awareness };
