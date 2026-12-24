# VYRON

**V**elocity · **Y**our · **R**esource · **O**rganization · **N**exus

A lightweight desktop dock and application library for **Windows 10/11** and **Linux**, written in Rust.
Hover a category to see its apps or files; click to open.

**Free and open source (GPL-3.0).** No activation key, no API key, no account, no ads, no telemetry, no network access.

دوك خفيف ومجاني بالكامل لويندوز ولينكس: مرّر الفأرة على تصنيف لتظهر برامجه أو ملفاته، وانقر للفتح.
بلا مفتاح تفعيل، بلا حساب، بلا إعلانات، ويعمل دون إنترنت. لغة البرنامج الافتراضية الإنجليزية، مع العربية والصينية واليابانية والكورية والهندية والأوردو.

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

**Windows 10/11:** download `VYRON-Setup-1.0.0.exe` and `SHA256SUMS.txt` from Releases and run the setup file.
It installs for your user only (`%LocalAppData%\Programs\VYRON`, no administrator rights), adds Start Menu and
optional desktop shortcuts, and is removed from *Settings > Apps*. Check the download with
`Get-FileHash VYRON-Setup-1.0.0.exe`.

> **SmartScreen:** until releases are signed with a certificate from a trusted authority, Windows shows
> "Unknown publisher". No build setting can remove that warning. A new certificate also has to earn reputation.

**Linux (x86-64):** `sh install-linux.sh` next to `vyron-linux-x86_64`.
Needs X11 or XWayland, fontconfig and `xdg-utils`. File dialogs use the desktop portal or `zenity`
(confirming an import needs `zenity`); video thumbnails need `ffmpegthumbnailer` (optional).

Languages: English (default), Arabic, Chinese, Japanese, Korean, Hindi, Urdu (Settings > General).
Arabic and Urdu text is shown correctly, but the layout is not mirrored right to left.

## Appearance and desktop

Nine themes, custom colours, transparency, own or built-in backgrounds, profiles, per-category layouts.
Desktop boxes can be moved, closed and pinned (**+ Desktop** in a panel); drag items between them.
On Windows you can also change and restore the wallpaper.

## Desktop Studio

The last button on the dock opens a canvas that stands for your desktop: move icons, make and resize
coloured groups, try icon sizes, spacing and a wallpaper, undo and redo, save layouts and compare.

| In the preview only | Changes Windows, after you confirm |
|---|---|
| Groups, their names, colours and size | Positions of icons that are on the desktop |
| Icon size and spacing | The wallpaper, if you chose one |
| Apps added from the side list | |

**Restore desktop** puts the icons and wallpaper back as they were before the first apply. If Explorer's
*Auto arrange icons* is on, VYRON asks you to turn it off and changes nothing. Only the primary canvas
monitor is arranged. Removing VYRON leaves an applied arrangement in place, so press
**Restore desktop** first if you want the previous one back. VYRON does not replace Explorer, the Start menu or the taskbar. Apply is Windows only.

## Release and code signing

On Windows with Rust (MSVC) and Inno Setup 6.4+:

```powershell
.\scripts\build-installer.ps1                                  # unsigned
.\scripts\build-installer.ps1 -PfxFile cert.pfx                # password in VYRON_PFX_PASSWORD
.\scripts\build-installer.ps1 -Thumbprint <sha1>               # hardware token / certificate store
.\scripts\build-installer.ps1 -DlibPath <dll> -MetadataFile <json>   # Azure Trusted Signing
.\scripts\new-test-cert.ps1                                    # self-signed, for local testing only
```

CI signs tagged releases when the repository secrets `VYRON_PFX_BASE64` and `VYRON_PFX_PASSWORD` exist.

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
