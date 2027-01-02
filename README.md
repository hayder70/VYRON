# VYRON — Adaptive Desktop Organizer

**by URUK ARC-7** · Free · No activation key · No telemetry

![VYRON tour](docs/vyron-tour.gif)

Video: [vyron-tour.mp4](docs/vyron-tour.mp4)

> **If you installed an older version into a folder of your own choice:** move your own files out of it before updating or uninstalling.

> **VYRON 1.28.0:** the Arabic labels that still showed in English are now translated.
>
> **VYRON 1.27.0:** **Thai** and **Hindi** added, completing 18 languages (the added translations are not yet reviewed by native speakers).
>
> **VYRON 1.26.0:** **Japanese** and **Korean** added (not yet reviewed by native speakers).
>
> **VYRON 1.25.0:** **Vietnamese** and **Simplified Chinese** added (not yet reviewed by native speakers).
>
> **VYRON 1.24.0:** **Polish** and **Indonesian** added (not yet reviewed by native speakers).
>
> **VYRON 1.23.0:** **Turkish** and **Dutch** added (not yet reviewed by native speakers).
>
> **VYRON 1.22.0:** **Brazilian Portuguese** and **Russian** added (not yet reviewed by native speakers).
>
> **VYRON 1.21.0:** **German** and **Italian** added (not yet reviewed by native speakers).
>
> **VYRON 1.20.0:** sections start with the programs installed on your computer and your folders, and **Spanish** and **French** join English and Arabic (not yet reviewed by native speakers; [coverage](docs/I18N-COVERAGE.md)).
>
> **VYRON 1.19.0:** **System & Backup** (right-click the desktop): one-press experiences with Undo, automatic and manual backups, Safe Mode, workspace files, screen choice, an update check you start yourself, language files and accessibility settings, plus an [SDK](sdk/README.md). What was tested and what was not is in the [report](docs/PHASE5-REPORT.md).
>
> **VYRON 1.18.0:** VYRON Marketplace (right-click the desktop): 19 official widgets, themes, dock and icon designs, layouts and complete desktops that work offline, plus install from signed `.vyronpkg` files with updates, going back and safe removal. No account, no server, no invented ratings; see [the marketplace design](docs/MARKETPLACE.md).
>
> **VYRON  1.17.0:** VYRON Studio (right-click the desktop): build widgets by dragging parts, write them in developer mode with live errors, create and export themes, manage components, and share `.vyronpkg` packages. Widgets are data only and ask for permissions; see [the widget API](docs/STUDIO-API.md).

## Download

| System | File |
|---|---|
| Windows 11 | [VYRON-Setup-1.16.1-Windows11.exe](https://github.com/hayder70/VYRON/releases/download/desktop-v1.16.1/VYRON-Setup-1.16.1-Windows11.exe) |
| Windows 10 (64-bit) | [VYRON-Setup-1.16.1-Windows10.exe](https://github.com/hayder70/VYRON/releases/download/desktop-v1.16.1/VYRON-Setup-1.16.1-Windows10.exe) |
| Windows 8 / 8.1 (32 and 64-bit) | [VYRON-Setup-1.16.1-Windows8.exe](https://github.com/hayder70/VYRON/releases/download/desktop-v1.16.1/VYRON-Setup-1.16.1-Windows8.exe) |
| Windows 7 (32 and 64-bit) | [VYRON-Setup-1.16.1-Windows7.exe](https://github.com/hayder70/VYRON/releases/download/desktop-v1.16.1/VYRON-Setup-1.16.1-Windows7.exe) |
| Debian / Ubuntu (64-bit) | [vyron_1.16.1_amd64.deb](https://github.com/hayder70/VYRON/releases/download/desktop-v1.16.1/vyron_1.16.1_amd64.deb) |
| Other Linux (64-bit) | [VYRON-1.16.1-x86_64.AppImage](https://github.com/hayder70/VYRON/releases/download/desktop-v1.16.1/VYRON-1.16.1-x86_64.AppImage) |

Checksums: [SHA256SUMS.txt](https://github.com/hayder70/VYRON/releases/download/desktop-v1.16.1/SHA256SUMS.txt)

## Install

**Windows:** run the setup file and follow the steps. You can choose the folder. It adds a Start menu shortcut; a desktop shortcut and starting with Windows are optional boxes (both off).
The installer is not code-signed, so SmartScreen may warn you: choose **More info**, then **Run anyway**.
To remove it: **Settings → Apps** (Windows 7: **Control Panel → Programs**) → VYRON → Uninstall.

**Debian / Ubuntu:**

```bash
sudo apt install ./vyron_1.16.1_amd64.deb
sudo apt remove vyron-desktop      # to remove
```

**AppImage:** `chmod +x VYRON-1.16.1-x86_64.AppImage`, then run it.

## How to use it

| To do this | Do this |
|---|---|
| Library, looks, clocks, weather, settings | **Right-click** the screen |
| Bring back the top bar and the **More** button used below | Right-click → **Show all buttons** |
| Weather around the clock | **Weather**: pick a sky, or search your city for live weather; set rain/snow strength and lightning |
| Websites | The **Web** section; its **+** adds a site. It opens in your browser |
| Show the real desktop | **Eye** button; press the small eye at the bottom to return |
| Show or hide your desktop files in VYRON | **My files** (nothing is moved) |
| Keep every section open, or back to circles | **More → Show all**, or the pin inside one section |
| Move or resize an open section | Drag its title, or its bottom-right corner |
| Put the sections back | **More → Arrange** |
| Close the screen | Right-click → **Close (keep in tray)**, or Alt + F4. A small clock stays on the desktop |
| Open it again | Click the icon beside the Windows clock, or the arrow on the small clock. Windows may keep new icons under the **^** arrow |
| Exit completely | Right-click the tray icon → **Exit** |
| Start with the computer | **Settings**, rocket button |
| Open a group | Click it |
| Move groups, the dock or the logo | Drag them |
| Rename a group | Open it, then double-click its name |
| Add a group | **More → Add** |
| Delete groups | **More → Edit**, then the trash icon |
| Lock everything in place | **More → Lock layout** |
| Search programs, files, folders and actions | **Ctrl + K**; arrows to move, Enter to run, Esc to close |
| Alarm, timer, stopwatch | **More → Clocks**; set the time with the arrows or by typing |
| Add programs, files or folders | **+** in a group, **Library → Add programs**, or drag them onto the Library. Your files are not moved or changed |
| Open something you added | Click it |
| Sort library items | **Auto-sort**, or drag an item onto a dock circle |
| Swap dock circles | Drag one onto another |
| Change a circle's colour | Right-click it |
| A picture from Pinterest or any website | **More → Images & Web → Browse**, right-click the picture → **Send to Desktop Workspace** (or click it): float it, set it as wallpaper, or edit it first (Windows 10/11 and Linux) |
| Themes and wallpapers | **Customize → Themes** |
| Icon shape, finish and dock position | **Customize → Icons** |
| Logo (Auto, full, emblem, hidden), clock position, seconds | **More → Settings → Layout** |
| Save power on a modest computer | **More → Settings → Layout → Performance → Low power** |
| Hide the background, keep the tools | **More → Desktop view** |
| Full screen | **F11** |

### Language and typing

English is the default. To switch to Arabic, open **Customize** and press **Arabic**; press the same button to return.
Names you type yourself (groups, sections) are kept exactly as written.

## Screenshots

### Desktop

![Desktop](docs/screenshots/desktop.jpg)

### An open group

![An open group](docs/screenshots/group.jpg)

### Library

![Library](docs/screenshots/library.jpg)

### Clocks

![Clocks](docs/screenshots/clocks.jpg)

### Themes

![Themes](docs/screenshots/themes.jpg)

### Layout settings

![Layout settings](docs/screenshots/layout.jpg)

### Search

![Search](docs/screenshots/search.jpg)

### Desktop view

![Desktop view](docs/screenshots/desktop-view.jpg)

## Limits of the installed program

- It does not find installed programs by itself: you choose what to add. Microsoft Store apps have not been tested.
- **Images & Web**: uploading your own picture works; Pinterest and extracting pictures from web pages need a server and do not work.
- **Download Project ZIP** needs a server and does not work.
- On very light backgrounds the clock and top buttons are hard to read.
- The Windows 7/8 build uses Electron 22, which no longer receives security updates. It has not been tested on a real Windows 7 or 8 computer.

## Build from source

```bash
npm ci
npm run dev                      # web preview
cd desktop && npm ci && npm run build   # installers, written to desktop/out
```

The earlier Rust version is in the [rust-version](https://github.com/hayder70/VYRON/tree/rust-version) branch.

## Internet

VYRON works offline. It goes online only when you ask it to.

**VYRON Web** (**Images & Web → Browse**) opens a window on the websites you choose. Those sites see you as any browser would. A chosen picture is fetched into memory to show the choices; a file is kept only if you pick **wallpaper** (saved in Pictures\VYRON) or **Save**. A floating picture is not saved and is gone when VYRON exits. The wallpaper choice changes the Windows desktop background (with **Undo**) as well as VYRON’s. This works inside VYRON Web, not in Chrome or Edge. Pictures belong to their owners, so use them for yourself.

**Check for updates** (System → Updates), only when you press it: GitHub sees your internet address; nothing about you or your settings is sent. A download is kept only if it matches the release's SHA-256 list. The installers are not code-signed.

**Live weather**, off by default: the city name you search and that city's position are sent to [Open-Meteo](https://open-meteo.com/) (free for non-commercial use; weather data CC BY 4.0).

## License

**[License](LICENSE)** — the short rules (GPL-3.0).
