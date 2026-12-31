/* Run against the installed program: add a real script and a shortcut to it, open both, check they ran.
 *   node smoke.mjs <VYRON executable> */
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyron-smoke-'));
const marker = path.join(dir, 'ran.txt');
const windows = process.platform === 'win32';
const script = path.join(dir, windows ? 'hello.cmd' : 'hello.sh');
fs.writeFileSync(script, windows ? `@echo off\r\necho ran>>"${marker}"\r\n` : `#!/bin/sh\necho ran >>"${marker}"\n`, { mode: 0o755 });
const files = [script];
if (windows) {
  const link = path.join(dir, 'shortcut.lnk');
  execFileSync('powershell', ['-NoProfile', '-Command', `$s=(New-Object -ComObject WScript.Shell).CreateShortcut('${link}');$s.TargetPath='${script}';$s.Save()`]);
  files.push(link);
}

// Something on the desktop must show up in a section by itself, and stay where it is.
const desk = path.join(os.homedir(), 'Desktop');
fs.mkdirSync(desk, { recursive: true });
const onDesk = path.join(desk, 'vyron-smoke-picture.png');
fs.writeFileSync(onDesk, 'x');

/* Picking a picture on the real websites. They change and can refuse a build machine, so this
 * only reports what happened; it never fails the build. SHOT lines are small screenshots. */
async function tryRealSites(js, pages) {
  for (const address of ['https://www.pinterest.com/search/pins/?q=mountain%20wallpaper', 'https://unsplash.com/wallpapers', 'https://www.pexels.com/search/desktop%20wallpaper/']) {
    const site = new URL(address).hostname;
    const refused = await js(`window.vyronDesktop.browse(${JSON.stringify(address)}, 'en')`);
    if (refused) return console.log(`${site}: ${refused}`);
    await sleep(12000);
    const target = (await pages()).find((x) => x.type === 'page' && x.url.startsWith('https://'));
    if (!target) {
      console.log(`${site}: the page did not load`);
      continue;
    }
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let id = 0;
    const waits = new Map();
    ws.onmessage = (m) => waits.get(JSON.parse(m.data).id)?.(JSON.parse(m.data));
    const send = (method, params = {}) => new Promise((r) => { waits.set(++id, r); ws.send(JSON.stringify({ id, method, params })); setTimeout(r, 8000, {}); });
    const value = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
    const spot = await value(`(() => { const i = [...document.images].map((i) => i.getBoundingClientRect()).find((r) => r.width >= 150 && r.height >= 120 && r.top >= 0 && r.top + 80 < innerHeight); return i && { x: i.left + i.width / 2, y: i.top + Math.min(i.height / 2, 70) }; })()`);
    let button;
    if (spot) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...spot });
      await sleep(1500);
      button = await value(`(() => { const r = document.querySelector('[data-vyron-button]')?.getBoundingClientRect(); return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    }
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 35 });
    if (shot.result) console.log(`SHOT ${site} ${shot.result.data}`);
    if (button) {
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...button, button: 'left', clickCount: 1 });
    }
    // The button opens the menu of choices; "Edit image first" leads to the editor.
    let menu;
    for (let i = 0; button && i < 30 && !menu; i++) {
      await sleep(500);
      menu = (await pages()).find((x) => x.url.startsWith('app://vyron/actions.html'));
    }
    let editor = false;
    if (menu) {
      const choices = new WebSocket(menu.webSocketDebuggerUrl);
      await new Promise((r) => (choices.onopen = r));
      for (let i = 0; i < 30 && !editor; i++) {
        choices.send(JSON.stringify({ id: i + 1, method: 'Runtime.evaluate', params: { expression: `document.querySelector('[data-choice="edit"]:not(:disabled)')?.click()` } }));
        await sleep(1000);
        editor = await js(`!!document.querySelector('[data-vyron-preview]')`);
      }
    }
    console.log(`${site}: picture ${spot ? 'found' : 'none'}, button ${button ? 'shown' : 'missing'}, menu ${menu ? 'shown' : 'missing'}, editor ${editor ? 'OPENED' : 'did not open'}`);
    if (editor) await js(`[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() === 'Cancel')?.click()`);
    ws.close();
  }
}

const app = spawn(process.argv[2], ['--remote-debugging-port=9333', ...process.argv.slice(3)], { stdio: 'ignore' });
let failed = '';
try {
  let page;
  for (let i = 0; i < 40 && !page; i++) {
    await sleep(1000);
    page = await fetch('http://127.0.0.1:9333/json/list').then((r) => r.json()).then((l) => l.find((x) => x.type === 'page' && x.url.startsWith('app://'))).catch(() => undefined);
  }
  if (!page) throw new Error('the window did not open');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waits = new Map();
  ws.onmessage = (m) => waits.get(JSON.parse(m.data).id)?.(JSON.parse(m.data));
  const send = (method, params = {}) => new Promise((r) => { waits.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.result.value;
  await sleep(2000);
  // The first start shows the home page; its close button leads to the desktop.
  if (!(await js(`!!document.querySelector('[data-vyron-home]')`))) throw new Error('the home page did not open on first start');
  await js(`document.querySelector('[data-home-close]').click()`);
  await sleep(800);
  if (!(await js(`!document.querySelector('[data-vyron-home]') && !!document.querySelector('[data-vyron-signature]') && !!document.querySelector('[data-vyron-web]')`))) throw new Error('the desktop clock or the Web button is missing');
  console.log('home page: shown once and closed; clock and Web button on the desktop');
  if ((await js(`window.vyronDesktop.add([{path:'x'}]).then(a=>a.length)`)) !== 0) throw new Error('a made-up path was accepted');
  await js(`document.body.insertAdjacentHTML('beforeend','<input type=file id=probe multiple>')`);
  const root = (await send('DOM.getDocument')).result.root.nodeId;
  const nodeId = (await send('DOM.querySelector', { nodeId: root, selector: '#probe' })).result.nodeId;
  await send('DOM.setFileInputFiles', { nodeId, files });
  const added = JSON.parse(await js(`window.vyronDesktop.add([...document.getElementById('probe').files]).then(JSON.stringify)`));
  if (added.length !== files.length) throw new Error(`added ${added.length} of ${files.length} (the page held ${await js(`document.getElementById('probe').files.length`)})`);
  for (const item of added) {
    const before = fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8').length : 0;
    const problem = await js(`window.vyronDesktop.open('${item.id}')`);
    for (let i = 0; i < 20 && !(fs.existsSync(marker) && fs.readFileSync(marker, 'utf8').length > before); i++) await sleep(500);
    if (problem || !(fs.existsSync(marker) && fs.readFileSync(marker, 'utf8').length > before)) throw new Error(`${item.fileName} did not run ${problem}`);
    console.log(`added and opened ${item.fileName}`);
  }
  const listed = async () => (await js(`localStorage.getItem('vyron_2050_groups_v6')`)).includes('vyron-smoke-picture.png');
  for (let i = 0; i < 20 && !(await listed()); i++) await sleep(500);
  if (!(await listed()) || !fs.existsSync(onDesk)) throw new Error('the desktop file was not listed in place');
  console.log('listed the desktop picture');

  if ((await js(`window.vyronDesktop.openWeb('file:///etc/passwd')`)) === '') throw new Error('a file address was opened as a website');
  // Live weather against the real service; a service that is down must not fail the build.
  const weather = await js(`window.vyronDesktop.cities('Dubai').then(async (c) => JSON.stringify([c[0], await window.vyronDesktop.sky(c[0].lat, c[0].lon)])).catch((e) => 'failed: ' + e.message)`);
  console.log(`live weather: ${weather}`);

  // What the monitoring widgets read, on this very computer. The first answer only starts the rates.
  const figures = () => js(`window.vyronDesktop.system(['cpu','ram','storage','net','gpu','info','nonsense']).then(JSON.stringify)`);
  await figures();
  await sleep(windows ? 9000 : 2500);
  const read = JSON.parse(await figures());
  console.log('figures:', JSON.stringify(read));
  // The graphics helper only lives while it is being asked, so ask as a widget would.
  let graphics = read.gpu;
  for (let i = 0; windows && i < 10 && graphics?.waiting; i++) {
    await sleep(3000);
    graphics = JSON.parse(await js(`window.vyronDesktop.system(['gpu']).then(JSON.stringify)`)).gpu;
  }
  console.log('graphics:', JSON.stringify(graphics));
  if (!(read.cpu?.percent >= 0) || !(read.ram?.total > 0) || !read.net || !(read.info?.ownMemory > 0) || 'nonsense' in read) throw new Error('the computer figures are wrong');
  if ((await js(`window.vyronDesktop.media('format c:')`)) !== false) throw new Error('an unknown media action was accepted');
  console.log(`media key sent: ${await js(`window.vyronDesktop.media('play')`)}`);

  const pages = () => fetch('http://127.0.0.1:9333/json/list').then((r) => r.json());
  console.log('icons:', await js(`JSON.stringify(JSON.parse(localStorage.getItem('vyron_2050_groups_v6')).flatMap((g) => [...(g.files ?? []), ...(g.apps ?? [])]).filter((i) => i.target).slice(0, 8).map((i) => [i.name, !!i.image]))`));
  console.log('window:', await js(`JSON.stringify({ y: screenY, h: outerHeight, screen: screen.height, avail: screen.availHeight })`));
  await tryRealSites(js, pages).catch((e) => console.log('real sites: could not check:', e.message));

  // A floating picture, and the real Windows wallpaper set and then put back.
  const picture = `(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#357'; g.fillRect(0, 0, 320, 200); return c.toDataURL('image/png'); })()`;
  if (!(await js(`window.vyronDesktop.use('workspace', ${picture}, { w: 320, h: 200 }).then((r) => r.ok)`))) throw new Error('no floating picture');
  let floating;
  for (let i = 0; i < 20 && !floating; i++) {
    await sleep(500);
    floating = (await pages()).find((x) => x.url === 'app://vyron/ref.html');
  }
  if (!floating) throw new Error('the floating picture window did not appear');
  const frame = new WebSocket(floating.webSocketDebuggerUrl);
  await new Promise((r) => (frame.onopen = r));
  await sleep(1500);
  frame.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: "document.querySelector('[data-op=close]').click()" } }));
  for (let i = 0; i < 20 && (await pages()).some((x) => x.url === 'app://vyron/ref.html'); i++) await sleep(500);
  if ((await pages()).some((x) => x.url === 'app://vyron/ref.html')) throw new Error('the floating picture did not close');
  console.log('floating picture: shown and closed');
  if (windows) {
    const current = () => execFileSync('powershell', ['-NoProfile', '-Command', "(Get-ItemProperty 'HKCU:\\Control Panel\\Desktop').Wallpaper"]).toString().trim();
    const before = current();
    const done = JSON.parse(await js(`window.vyronDesktop.use('wallpaper', ${picture}, 'fit').then(JSON.stringify)`));
    const after = current();
    console.log(`wallpaper: ${JSON.stringify({ ok: done.ok, before, after })}`);
    if (!done.ok || !after.includes('VYRON')) throw new Error('the Windows wallpaper was not set');
    if (!(await js(`window.vyronDesktop.use('undo').then((r) => r.ok)`)) || current() !== before) throw new Error('the earlier wallpaper did not come back');
    console.log('wallpaper: set, then the earlier one restored');
    fs.rmSync(after, { force: true });
  }

  // The right-click menu, and its "New folder" making a real folder on the desktop.
  await js(`document.querySelector('[role=dialog] [aria-label=Close]')?.click()`);
  await js(`document.getElementById('root').firstElementChild.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 420 }))`);
  await sleep(600);
  console.log('menu:', await js(`JSON.stringify([...document.querySelectorAll('.vyron-context[role=menu] button')].map((b) => b.textContent))`));
  const fresh = path.join(path.dirname(onDesk), 'New folder');
  const existed = fs.existsSync(fresh);
  await js(`[...document.querySelectorAll('.vyron-context[role=menu] button')].find((b) => b.textContent === 'New folder')?.click()`);
  for (let i = 0; i < 20 && !fs.existsSync(fresh); i++) await sleep(500);
  if (!fs.existsSync(fresh)) throw new Error('New folder made no folder');
  if (!existed) fs.rmdirSync(fresh);
  console.log('new folder made on the desktop');

  // Closing the screen keeps VYRON running with a clock on the desktop, and the clock opens it again.
  await js(`window.vyronDesktop.close()`);
  const clockPage = async () => (await pages()).find((x) => x.url.startsWith('app://vyron/widget.html'));
  let clock;
  for (let i = 0; i < 20 && !clock; i++) {
    await sleep(500);
    clock = await clockPage();
  }
  if (!clock) throw new Error('closing left no clock on the desktop');
  await sleep(1500);
  if ((await js(`document.visibilityState`)) !== 'hidden') throw new Error('the screen did not close');
  const face = new WebSocket(clock.webSocketDebuggerUrl);
  await new Promise((r) => (face.onopen = r));
  face.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: "document.querySelector('button').click()" } }));
  for (let i = 0; i < 20 && (await clockPage()); i++) await sleep(500);
  await sleep(1000);
  if ((await clockPage()) || (await js(`document.visibilityState`)) !== 'visible') throw new Error('the clock did not open VYRON again');
  console.log('closed to the tray with a desktop clock, and reopened');
  if ((await js(`window.vyronDesktop.startup(true)`)) !== true) throw new Error('start-up was not registered');
  if ((await js(`window.vyronDesktop.startup(false)`)) !== false) throw new Error('start-up was not removed');
  console.log('start with the computer: registered and removed');

  await js(`window.vyronDesktop.hide()`);
  let eye;
  for (let i = 0; i < 20 && !eye; i++) {
    await sleep(500);
    eye = (await pages()).find((x) => x.url === 'app://vyron/eye.html');
  }
  if (!eye) throw new Error('the eye button did not appear');
  await sleep(1000);
  const small = new WebSocket(eye.webSocketDebuggerUrl);
  await new Promise((r) => (small.onopen = r));
  small.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: "document.querySelector('button').click()" } }));
  for (let i = 0; i < 20 && (await pages()).some((x) => x.url === 'app://vyron/eye.html'); i++) await sleep(500);
  await sleep(1000);
  if ((await pages()).some((x) => x.url === 'app://vyron/eye.html') || (await js(`document.visibilityState`)) !== 'visible') throw new Error('VYRON did not come back');
  console.log('moved down and came back');
  ws.close();
} catch (error) {
  failed = error.message;
}
app.kill();
fs.rmSync(onDesk, { force: true });
if (failed) console.error(failed);
process.exit(failed ? 1 : 0);
