/* Figures about this computer for the widgets. Read only when the page asks, nothing is sent anywhere.
 * Every program run here has a fixed path and fixed arguments: nothing from the page reaches a command line. */
const { app } = require('electron');
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const WINDOWS = process.platform === 'win32';
const system32 = (...parts) => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', ...parts);
const POWERSHELL = system32('WindowsPowerShell', 'v1.0', 'powershell.exe');
const NEVER = null; // "this computer does not report it"

let lastCpu = null;
function cpu() {
  const now = os.cpus().reduce((a, { times: t }) => ({ busy: a.busy + t.user + t.nice + t.sys + t.irq, all: a.all + t.user + t.nice + t.sys + t.irq + t.idle }), { busy: 0, all: 0 });
  const before = lastCpu;
  lastCpu = now;
  const all = before ? now.all - before.all : 0;
  return all > 0 ? { percent: Math.round((100 * (now.busy - before.busy)) / all) } : { percent: 0 };
}

const ram = () => ({ total: os.totalmem(), used: os.totalmem() - os.freemem() });

async function storage() {
  if (!fs.promises.statfs) return NEVER; // the build for old Windows cannot ask
  const places = WINDOWS ? ['C', 'D', 'E', 'F', 'G', 'H'].map((letter) => `${letter}:\\`) : ['/', os.homedir()];
  const found = await Promise.all(places.map((place) => fs.promises.statfs(place).then(
    (s) => ({ name: place, total: s.blocks * s.bsize, used: (s.blocks - s.bfree) * s.bsize }),
    () => null,
  )));
  const list = found.filter((d, i) => d && d.total > 0 && found.findIndex((o) => o && o.total === d.total && o.used === d.used) === i);
  return list.length ? list : NEVER;
}

/* Bytes received and sent since the computer started. */
function counters() {
  if (WINDOWS)
    return new Promise((resolve) => execFile(system32('netstat.exe'), ['-e'], { windowsHide: true, timeout: 4000 }, (error, out) => {
      const row = !error && /^\D+?\s+(\d+)\s+(\d+)\s*$/m.exec(out);
      resolve(row ? { down: Number(row[1]), up: Number(row[2]) } : null);
    }));
  try {
    let down = 0;
    let up = 0;
    for (const line of fs.readFileSync('/proc/net/dev', 'utf8').split('\n').slice(2)) {
      const [name, rest] = line.split(':');
      if (!rest || name.trim() === 'lo') continue;
      const n = rest.trim().split(/\s+/).map(Number);
      down += n[0];
      up += n[8];
    }
    return Promise.resolve({ down, up });
  } catch {
    return Promise.resolve(null);
  }
}

let lastNet = null;
async function net() {
  const now = await counters();
  if (!now) return NEVER;
  const at = Date.now();
  const before = lastNet;
  lastNet = { ...now, at };
  const seconds = before ? (at - before.at) / 1000 : 0;
  // A counter that went backwards wrapped round: that one reading says nothing.
  const rate = (a, b) => (seconds > 0 && seconds < 30 && b >= a ? Math.round((b - a) / seconds) : 0);
  return { down: rate(before?.down, now.down), up: rate(before?.up, now.up), totalDown: now.down, totalUp: now.up };
}

/* Windows has no light way to ask for GPU load, so one helper runs while a GPU widget is on screen. */
let helper = null;
let helperValue = null;
let helperFailed = false;
let helperIdle = null;
function stopGpu() {
  clearTimeout(helperIdle);
  helper?.kill();
  helper = null;
  helperValue = null;
}
function gpu() {
  if (!WINDOWS) {
    for (let card = 0; card < 4; card++) {
      try {
        return { percent: Number(fs.readFileSync(`/sys/class/drm/card${card}/device/gpu_busy_percent`, 'utf8')) };
      } catch {
        // the next card
      }
    }
    return NEVER;
  }
  if (helperFailed) return NEVER;
  if (!helper) {
    const script = `$ErrorActionPreference='Stop'; while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { $s = (Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Where-Object Name -like '*engtype_3D' | Measure-Object UtilizationPercentage -Sum).Sum; [Console]::Out.WriteLine([int]$s); Start-Sleep -Seconds 3 }`;
    helper = spawn(POWERSHELL, ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const mine = helper;
    helper.stdout.on('data', (data) => {
      const last = Number(String(data).trim().split(/\s+/).pop());
      if (Number.isFinite(last)) helperValue = Math.min(100, last);
    });
    helper.on('error', () => (helperFailed = true));
    helper.on('exit', (code) => {
      if (helper !== mine) return;
      helper = null;
      if (code) helperFailed = true;
    });
  }
  clearTimeout(helperIdle);
  helperIdle = setTimeout(stopGpu, 8000);
  return helperValue === null ? { waiting: true } : { percent: helperValue };
}

function info() {
  const own = app.getAppMetrics();
  return {
    system: `${os.type() === 'Windows_NT' ? 'Windows' : os.type()} ${os.release()}`,
    processor: os.cpus()[0]?.model?.trim() || '',
    cores: os.cpus().length,
    memory: os.totalmem(),
    uptime: os.uptime(),
    ownMemory: own.reduce((sum, p) => sum + (p.memory?.workingSetSize ?? 0) * 1024, 0),
    ownCpu: Math.round(own.reduce((sum, p) => sum + (p.cpu?.percentCPUUsage ?? 0), 0) * 10) / 10,
  };
}

const READERS = { cpu, ram, storage, net, gpu, info };

async function read(wanted) {
  const names = Array.isArray(wanted) ? [...new Set(wanted)].filter((n) => Object.hasOwn(READERS, n)) : [];
  const values = await Promise.all(names.map((n) => Promise.resolve().then(READERS[n]).catch(() => NEVER)));
  return Object.fromEntries(names.map((n, i) => [n, values[i]]));
}

/* The keyboard's own media keys, so whatever is playing obeys. */
const KEYS = { prev: [0xb1, 'previous'], play: [0xb3, 'play-pause'], next: [0xb0, 'next'] };
function media(action) {
  if (!Object.hasOwn(KEYS, action)) return false;
  const [code, word] = KEYS[action];
  const [file, args] = WINDOWS
    ? [POWERSHELL, ['-NoProfile', '-NonInteractive', '-Command', `$k = Add-Type -PassThru -Name K -Namespace V -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, System.UIntPtr e);'; $k::keybd_event(${code},0,1,[UIntPtr]::Zero); $k::keybd_event(${code},0,3,[UIntPtr]::Zero)`]]
    : ['playerctl', [word]];
  return new Promise((resolve) => execFile(file, args, { windowsHide: true, timeout: 8000 }, (error) => resolve(!error)));
}

module.exports = { read, media, stop: stopGpu };
