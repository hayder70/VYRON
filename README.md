# VYRON

**V**elocity · **Y**our · **R**esource · **O**rganization · **N**exus

A lightweight desktop dock and application library for **Windows 10/11** and **Linux**, written in Rust.
Hover a category to see its apps or files; click to open.

**Free and open source (GPL-3.0).** No activation key, no API key, no account, no ads, no telemetry, no network access.

دوك خفيف ومجاني بالكامل لويندوز ولينكس: مرّر الفأرة على تصنيف لتظهر برامجه أو ملفاته، وانقر للفتح.
بلا مفتاح تفعيل، بلا حساب، بلا إعلانات، ويعمل دون إنترنت. الواجهة بالعربية والإنجليزية.

## Features

- Categories: AI, Windows/Apps, Images, Video, Audio, Games, Tools, Desktop, plus your own; rename, hide, delete or restore any
- Right-click an entry to move it to another category or change its order
- Always visible, or auto-hide: a thin line stays and the dock appears when the pointer touches it
- Horizontal or vertical dock; unlock the padlock to drag it anywhere, lock it to keep it there
- One button hides the desktop icons (they stay reachable in **Desktop**) and brings them back.
- While the icons are hidden, **tidy desktop boxes** show what is on the desktop in groups (programs, AI, folders,
  images, video, audio, files). No file is moved
- Select several entries to move or remove them together, or drag them onto a category in the dock
- Right-click a program to uninstall it with its own uninstaller or the package manager, always after a confirmation
  Windows; on Linux GNOME (desktop-icons extension), XFCE, Cinnamon and MATE. No file is moved or deleted.
  If VYRON was killed while hidden: `vyron --restore-desktop`
- Discovers Start Menu shortcuts (Windows) or `.desktop` files (Linux), Steam and Epic (Windows) games, and AI apps
- Online AI shortcuts are labelled **WEB**
- Virtual file libraries: choose folders to include or exclude; files are never moved, renamed or deleted
- Thumbnails loaded lazily and cached; favourites; sorting by name, recent use or date
- Auto-hide, click-to-open, hover delay, size, position, monitor, opacity, start with the system
- Export, import and database backup

## Install

Windows: put `VYRON.exe` and `install-windows.ps1` in one folder and run the script, or run the exe from a folder of its own.
The exe is not code-signed, so SmartScreen may warn ("More info" → "Run anyway").

Linux (x86-64): `sh install-linux.sh` next to `vyron-linux-x86_64`.
Needs X11 or XWayland, fontconfig, and `xdg-utils`. File dialogs use the desktop portal or `zenity`
(confirming an import needs `zenity`); video thumbnails need `ffmpegthumbnailer` (optional).

The settings button is the gear at the right end of the dock. Right-click an entry for favourite, location and removal.

## Data

`%APPDATA%\VYRON` (Windows) or `~/.local/share/vyron` (Linux). `VYRON_DATA_DIR` overrides it.

## Build and test

```sh
cargo test
cargo build --release      # target/release/vyron(.exe)
```

Linux also needs `libfontconfig1-dev` (or your distribution's equivalent). On Windows use the MSVC toolchain.
`.github/workflows/build.yml` builds both platforms; pushing a tag such as `v0.1.0` publishes a release.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/TESTING.md](docs/TESTING.md) and [SECURITY.md](SECURITY.md).
