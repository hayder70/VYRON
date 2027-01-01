/* Updates, only when the person presses the button. Talks to one place: this project's GitHub releases.
 * A file is kept only when its SHA-256 matches the list published with the release. That catches a damaged
 * or swapped download; the installers are not code-signed, so it is not proof of who built them. */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const REPO = 'hayder70/VYRON';
const LIST = `https://api.github.com/repos/${REPO}/releases?per_page=20`;
const FILES = `https://github.com/${REPO}/releases/download/`;
const NAME = /^(VYRON-Setup-\d+\.\d+\.\d+-Windows(7|8|10|11)\.exe|VYRON-\d+\.\d+\.\d+-x86_64\.AppImage|vyron_\d+\.\d+\.\d+_amd64\.deb)$/;
const MAX_FILE = 400 * 1024 * 1024;

const compare = (a, b) => {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};

/* The one file for this computer. */
function fileName(version, { platform, release, legacy, appImage }) {
  if (platform === 'win32') {
    const [major, minor, build] = release.split('.').map(Number);
    const windows = legacy ? (major === 6 && minor === 1 ? 7 : 8) : build >= 22000 ? 11 : 10;
    return `VYRON-Setup-${version}-Windows${windows}.exe`;
  }
  return appImage ? `VYRON-${version}-x86_64.AppImage` : `vyron_${version}_amd64.deb`;
}

function releases(json, system) {
  if (!Array.isArray(json)) return [];
  return json.flatMap((r) => {
    const version = /^desktop-v(\d+\.\d+\.\d+)$/.exec(r?.tag_name ?? '')?.[1];
    if (!version || r.draft || r.prerelease || !Array.isArray(r.assets)) return [];
    const address = (name) => {
      const url = r.assets.find((a) => a?.name === name)?.browser_download_url;
      return typeof url === 'string' && url === `${FILES}desktop-v${version}/${name}` ? url : null;
    };
    const name = fileName(version, system);
    const file = address(name);
    const sums = address('SHA256SUMS.txt');
    return file && sums ? [{ version, name, file, sums }] : [];
  }).sort((a, b) => compare(b.version, a.version));
}

const expected = (sums, name) => {
  for (const line of sums.split('\n')) {
    const found = /^([0-9a-f]{64}) [ *](.+?)\s*$/.exec(line);
    if (found && found[2] === name) return found[1];
  }
  return null;
};

/** `get(url, limit)` answers with the bytes. */
function updater({ get, folder, system, version }) {
  const look = async () => releases(JSON.parse((await get(LIST, 5_000_000)).toString('utf8')), system);

  async function fetch(release) {
    const target = path.join(folder, release.name);
    const sums = (await get(release.sums, 100_000)).toString('utf8');
    const hash = expected(sums, release.name);
    if (!hash || !NAME.test(release.name)) throw new Error('the release has no checksum for this file');
    const data = await get(release.file, MAX_FILE);
    if (crypto.createHash('sha256').update(data).digest('hex') !== hash) throw new Error('the download does not match its checksum');
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(target + '.part', data);
    fs.renameSync(target + '.part', target);
    return target;
  }

  /* Installers already checked and kept, newest first. */
  const kept = () => {
    try {
      return fs.readdirSync(folder).filter((f) => NAME.test(f)).map((name) => ({ name, version: /\d+\.\d+\.\d+/.exec(name)[0] })).sort((a, b) => compare(b.version, a.version));
    } catch {
      return [];
    }
  };

  return {
    kept,
    async check() {
      const newest = (await look())[0];
      return { current: version, latest: newest?.version ?? null, newer: !!newest && compare(newest.version, version) > 0 };
    },
    /* Fetches the newest, and the one in use as the way back. Nothing is run. */
    async download() {
      const all = await look();
      const newest = all[0];
      if (!newest || compare(newest.version, version) <= 0) return { ok: false, problem: 'There is nothing newer.' };
      const mine = all.find((r) => r.version === version);
      let back = false;
      if (mine) {
        try {
          await fetch(mine);
          back = true;
        } catch {
          // The update can still go ahead; the person is told there is no way back.
        }
      }
      await fetch(newest);
      // Only the newest and the way back stay.
      for (const f of kept()) if (f.version !== newest.version && f.version !== version) fs.rmSync(path.join(folder, f.name), { force: true });
      return { ok: true, version: newest.version, back };
    },
    /* The path of a kept installer, after it is known to be one of ours. */
    file: (wanted) => {
      const found = kept().find((f) => f.version === wanted);
      return found ? path.join(folder, found.name) : null;
    },
  };
}

module.exports = { updater, releases, fileName, compare };
