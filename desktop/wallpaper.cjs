/* The Windows desktop background, set only when the person picked "wallpaper".
 * Runs Windows' own PowerShell as the person (never as administrator); values go in as variables, not as code. */
const { execFile } = require('child_process');
const path = require('path');

const STYLES = { fill: ['10', '0'], fit: ['6', '0'], stretch: ['2', '0'], center: ['0', '0'], tile: ['0', '1'], span: ['22', '0'] };
const SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public static class Desk { [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern bool SystemParametersInfo(int a, int b, string c, int d); }'
$key = 'HKCU:\\Control Panel\\Desktop'
$was = Get-ItemProperty $key
Set-ItemProperty $key WallpaperStyle $env:VYRON_STYLE
Set-ItemProperty $key TileWallpaper $env:VYRON_TILE
if (-not [Desk]::SystemParametersInfo(20, 0, $env:VYRON_FILE, 3)) { exit 2 }
ConvertTo-Json -Compress @{ file = [string]$was.Wallpaper; style = [string]$was.WallpaperStyle; tile = [string]$was.TileWallpaper }
`;

const supported = process.platform === 'win32';
let before = null; // what was there before VYRON first changed it, for "Undo"

function apply(file, style, tile) {
  const program = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  return new Promise((resolve) => {
    execFile(
      program,
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')],
      { windowsHide: true, timeout: 30000, env: { ...process.env, VYRON_FILE: file, VYRON_STYLE: style, VYRON_TILE: tile } },
      (error, out) => {
        if (error) return resolve(null);
        try {
          resolve(JSON.parse(String(out).trim().split('\n').pop()));
        } catch {
          resolve(null);
        }
      },
    );
  });
}

async function set(file, style) {
  if (!supported) return false;
  const was = await apply(file, ...(STYLES[style] || STYLES.fill));
  if (was && !before) before = was;
  return !!was;
}

async function undo() {
  if (!before) return false;
  const done = await apply(before.file, before.style, before.tile);
  if (done) before = null;
  return !!done;
}

module.exports = { supported, set, undo };
