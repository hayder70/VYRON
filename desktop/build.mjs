/*
 * npm run build            all installers
 * npm run build -- modern  Windows 10/11 and Linux (current Electron)
 * npm run build -- legacy  Windows 7/8/8.1 (Electron 22, the last that runs there)
 * npm run build -- all windows   (or: linux) only that system's installers
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, Platform, Arch } from 'electron-builder';

const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.dirname(here);
const transform = createRequire(path.join(project, 'package.json'))('lightningcss').transform;
const VERSION = '1.22.0';

/* NSIS normally runs a small Windows program (through Wine) just to write the uninstaller.
 * electron-builder can also read it straight out of the file, which needs no Wine. */
if (process.platform === 'linux') {
  createRequire(import.meta.url)('app-builder-lib/out/util/macosVersion').isMacOsCatalina = () => true;
}

execFileSync(process.execPath, [path.join(project, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: project, stdio: 'inherit' });

/* Chromium 108 has no oklch(), color-mix() or nested rules: rewrite the style sheet for it. */
function forOldEngine(file) {
  let css = transform({ filename: file, code: fs.readFileSync(file), targets: { chrome: 108 << 16 }, minify: true }).code.toString();
  const colors = new Map();
  for (const [, name, value] of css.matchAll(/(--color-[\w-]+):(#[0-9a-f]{3,8})\b/gi)) if (!colors.has(name)) colors.set(name, value);
  const rgb = (hex) => {
    const h = hex.length < 6 ? [...hex.slice(1, 4)].map((c) => c + c).join('') : hex.slice(1, 7);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');
  };
  css = css
    .replace(/color-mix\(in oklab,\s*var\((--color-[\w-]+)\)\s*([\d.]+)%,\s*(?:transparent|#0000)\)/g, (all, name, pct) =>
      colors.has(name) ? `rgba(${rgb(colors.get(name))},${+(pct / 100).toFixed(4)})` : all)
    .replace(/color-mix\(in srgb,\s*var\((--vyron-[\w-]+)\)\s*[\d.]+%,\s*(?:transparent|#0000)\)/g, 'var($1)')
    .replace(/\(color:\s*color-mix\(in lab,\s*red,\s*red\)\)/g, '(color:red)');
  const left = css.match(/color-mix\(in oklab,\s*var/g);
  if (left) throw new Error(`${left.length} colour mixes could not be converted`);
  fs.writeFileSync(file, css);
}

function stage(name) {
  const dir = path.join(here, 'out', 'stage-' + name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.cpSync(path.join(project, 'dist'), path.join(dir, 'ui'), { recursive: true });
  for (const f of ['main.cjs', 'launch.cjs', 'online.cjs', 'picker.cjs', 'picker-preload.cjs', 'preload.cjs', 'shell.cjs', 'capture.cjs', 'system.cjs', 'care.cjs', 'update.cjs', 'wallpaper.cjs', 'icon.png']) fs.copyFileSync(path.join(here, f), path.join(dir, f));
  for (const f of ['eye.html', 'eye.js', 'widget.html', 'widget.js', 'actions.html', 'actions.js', 'ref.html', 'ref.js']) fs.copyFileSync(path.join(here, f), path.join(dir, 'ui', f));
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
    name: 'vyron-desktop', productName: 'VYRON', version: VERSION, main: 'main.cjs',
    description: 'VYRON desktop organizer', author: { name: 'URUK ARC-7', email: 'noreply@uruk-arc7.invalid' },
    homepage: 'https://github.com/hayder70/VYRON',
  }, null, 2));
  if (name === 'legacy') {
    const assets = path.join(dir, 'ui/assets');
    for (const f of fs.readdirSync(assets)) if (f.endsWith('.css')) forOldEngine(path.join(assets, f));
  }
  return dir;
}

async function pack(name, electronVersion, targets, artifact) {
  await build({
    targets,
    publish: 'never',
    config: {
      appId: 'com.urukarc7.vyron.desktop',
      publish: null,
      productName: 'VYRON',
      copyright: 'URUK ARC-7',
      electronVersion,
      directories: { app: stage(name), output: path.join(here, 'out') },
      files: ['**/*'],
      npmRebuild: false,
      // The program cannot be turned into a script runner or a debugger target.
      electronFuses: {
        runAsNode: false,
        enableNodeOptionsEnvironmentVariable: false,
        enableNodeCliInspectArguments: false,
        onlyLoadAppFromAsar: true,
        // Electron 22 (Windows 7 and 8) does not have these two.
        ...(name === 'modern' && { enableEmbeddedAsarIntegrityValidation: true, grantFileProtocolExtraPrivileges: false }),
      },
      electronLanguages: ['en-US', 'ar'],
      win: { icon: path.join(here, 'icon.png') },
      nsis: {
        oneClick: false,
        perMachine: false,
        allowElevation: true, // only used if the person chooses "all users"
        allowToChangeInstallationDirectory: false, // uninstalling removes the whole folder, so it is always VYRON's own
        createDesktopShortcut: false, // the desktop stays clean unless the box in installer.nsh is ticked
        include: path.join(here, 'installer.nsh'),
        createStartMenuShortcut: true,
        shortcutName: 'VYRON',
        uninstallDisplayName: 'VYRON ${version}',
        installerLanguages: ['en_US', 'ar_SA'],
        artifactName: artifact,
      },
      linux: { publish: null, icon: path.join(here, 'icon.png'), category: 'Utility', executableName: 'vyron', executableArgs: [], maintainer: 'URUK ARC-7 <noreply@uruk-arc7.invalid>', synopsis: 'Desktop organizer' },
      deb: { artifactName: 'vyron_${version}_${arch}.deb' },
      appImage: { artifactName: 'VYRON-${version}-${arch}.AppImage' },
    },
  });
}

const which = process.argv[2] || 'all';
const system = process.argv[3] || 'all';
const current = createRequire(import.meta.url)('./electron-version.json').modern;
if (which !== 'legacy' && system !== 'linux') {
  await pack('modern', current, Platform.WINDOWS.createTarget('nsis', Arch.x64), 'VYRON-Setup-${version}-Windows10-11.exe');
}
if (which !== 'legacy' && system !== 'windows') {
  await pack('modern', current, Platform.LINUX.createTarget(['deb', 'AppImage'], Arch.x64), 'unused');
}
if (which !== 'modern' && system !== 'linux') {
  await pack('legacy', '22.3.27', Platform.WINDOWS.createTarget('nsis', Arch.x64, Arch.ia32), 'VYRON-Setup-${version}-Windows7-8.exe');
}
