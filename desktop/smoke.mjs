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
  if ((await js(`window.vyronDesktop.add([{path:'x'}]).then(a=>a.length)`)) !== 0) throw new Error('a made-up path was accepted');
  await js(`document.body.insertAdjacentHTML('beforeend','<input type=file id=probe multiple>')`);
  const root = (await send('DOM.getDocument')).result.root.nodeId;
  const nodeId = (await send('DOM.querySelector', { nodeId: root, selector: '#probe' })).result.nodeId;
  await send('DOM.setFileInputFiles', { nodeId, files });
  const added = JSON.parse(await js(`window.vyronDesktop.add([...document.getElementById('probe').files]).then(JSON.stringify)`));
  if (added.length !== files.length) throw new Error(`added ${added.length} of ${files.length}`);
  for (const item of added) {
    const before = fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8').length : 0;
    const problem = await js(`window.vyronDesktop.open('${item.id}')`);
    for (let i = 0; i < 20 && !(fs.existsSync(marker) && fs.readFileSync(marker, 'utf8').length > before); i++) await sleep(500);
    if (problem || !(fs.existsSync(marker) && fs.readFileSync(marker, 'utf8').length > before)) throw new Error(`${item.fileName} did not run ${problem}`);
    console.log(`added and opened ${item.fileName}`);
  }
  ws.close();
} catch (error) {
  failed = error.message;
}
app.kill();
if (failed) console.error(failed);
process.exit(failed ? 1 : 0);
