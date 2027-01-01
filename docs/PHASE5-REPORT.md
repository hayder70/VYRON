# VYRON 1.19.0: final technical report

Everything below was checked on Linux in a cloud machine. **Nothing was tried on a real Windows computer.**

## Completed

| Area | What is there |
|---|---|
| Workspaces | Several workspaces, each with its own sections, widgets and dock; export and import as a checked file |
| Desktop awareness | Refits after resolution, scaling and monitor changes; a chosen screen is used again when it returns; optional full-screen detection on Windows that hides the floating desktop clock |
| Experiences | Minimal, Professional, Gaming, Creative, Productivity and Custom, with Undo |
| Backup and recovery | Daily and manual backups, restore points, damaged settings set aside, Safe Mode |
| Updates | Manual check, SHA-256 verification, the current installer kept as the way back |
| Developers | [SDK](../sdk/README.md): templates, validator, versioning and compatibility rules |
| Languages and access | English, Arabic (RTL), imported language files, high contrast, less movement, size 100 to 150% (installed program) |

Also fixed: Escape could fail to close several windows, including Studio and the Marketplace.

## Remaining limitations

- Installers are not code-signed. The checksum catches a damaged or swapped file, not a compromised release account.
- Updating is not atomic. There is no automatic validation after installing and no automatic rollback; going back means running the kept installer.
- Full-screen detection is Windows only, off by default, and has not been tried with a real game. Animations inside the VYRON window are not paused by it.
- VYRON uses one screen at a time. Only one virtual screen was available for testing.
- Language files may leave some messages in English. No screen reader was run.
- The update check could not be run from inside the built program here; its download and checksum code was run separately against the real releases.

## Performance (measured)

Linux build, 2-core Xeon virtual machine, virtual display 1366x768, no widgets, after 30 s:

| Run | Memory (PSS) | Idle CPU (share of one core) |
|---|---|---|
| Both cores | 355 MB | 0.8% |
| Pinned to one core | 349 MB | 0.6% |

In the browser build, 205 rounds of opening the System window and switching experiences: page elements and event listeners stayed the same, and the script heap went 7.8 → 8.9 (105 rounds) → 9.1 MB.

Low-end hardware, modern desktop hardware, Windows and multi-day running were **not** benchmarked.

## Security

- The new commands of the program accept calls only from VYRON's own page. Backup names and kinds are checked; update addresses are limited to this project on GitHub and GitHub's file host.
- Backups and workspace files carry a SHA-256 against damage (not proof of origin). Restore only files you made yourself. The publisher's private key and sign-in tokens are never put in a backup.
- Imported workspaces are cleaned: no web addresses as pictures, no scripts. Items can only name programs this computer already registered.
- Settings and backups are not encrypted.
- Add-ons cannot contain code; widgets ask for permissions.
- `npm audit`: nothing found in what ships with the interface. The installer build tool (electron-builder) has moderate advisories; it runs only when building.
- Network: the update check is new and runs only when pressed.

## Compatibility

Windows 7, 8, 10, 11 installers and Linux (deb, AppImage) are built by the workflow. Only the Linux build was run. Windows 7 and 8 use Electron 22, which no longer receives security updates.

## Tests

Browser tests of sections, widgets, Studio, Marketplace and the System window (backup, tampered files, Safe Mode, damaged settings, languages); six screen sizes from 768 to 3840 wide; keyboard; checks of the update code; the built Linux program (backup files, pruning, refused input, zoom) and its smoke test.

## Future improvements

Code signing; an installer with automatic rollback; pausing animations during full screen; one layout per monitor; testing on real Windows machines and with screen readers.
