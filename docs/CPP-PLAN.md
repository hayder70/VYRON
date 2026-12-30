# VYRON native (C++ / Qt 6): assessment and plan

**Status, 30 December 2026: approved, started.** 2.0.0 preview 1 (`native/`) has the desktop clock, tray menu, saved settings with backups and a Windows installer.
One change from the plan below: the desktop widgets are drawn with **Qt Widgets**, not Qt Quick, because it needs less memory; Qt Quick can still be used later for the management window if measurements allow it. First Linux figures (not Windows): 30 MB PSS, no measurable CPU over 60 idle seconds.

Status: **proposal, waiting for approval. No C++ code is part of VYRON yet.** Based on VYRON 1.8.0.

## 1. Existing architecture

| Layer | What it is |
|---|---|
| Interface | React 19, Tailwind 4, TypeScript, built by Vite (`src/`) |
| Shell | Electron (`desktop/`): 45 for Windows 10/11 and Linux, 22 for Windows 7/8 |
| Data | `localStorage` in the app profile |
| Delivery | NSIS installers, `.deb`, AppImage, built and install-tested by GitHub Actions |
| Safety | Sandbox, strict CSP, private `app://` protocol, validated preset import |

Strengths: it works, it is tested on real Windows runners, user files are never moved.
Limits: a whole browser engine runs for a desktop tool; the program is one full-screen window on the primary display, so widgets cannot float on the real desktop, be pinned above or below other windows, or be click-through.

## 2. Current functionality (must survive the move)

- Sections (built-in and own), library, sorting, drag and drop, per-section look and blur
- Real file icons and thumbnails; open files, folders, programs and sites
- Bottom circles and pinned apps, command palette (Ctrl+K), right-click menu
- Clocks, alarm, timer, stopwatch (six shapes); focus timer; Space / Studio / Focus modes
- Looks, colours, transparency, scenes, weather effects, optional live weather
- Wallpaper from a file, a picture link or the VYRON Web window, with editing before use
- `.vyron` export / import with validation and undo; help and tooltips; English and Arabic

Not there today: separate desktop widgets, multi-monitor, saved layouts, start with Windows, tray icon, system sensors (CPU, GPU, RAM, disk, network, battery), music control.

## 3. Proposed improvements

1. Widgets as real windows on the Windows desktop: move, resize, snap, group, pin above or below, click-through.
2. The native Windows right-click menu for files (`IContextMenu`).
3. Multi-monitor and DPI handling, recovery after sleep or a removed monitor.
4. Saved layouts with export and import; optional start with Windows.
5. Event-driven sensors: CPU, RAM, disk, network, battery first; GPU after that.

## 4. Recommended architecture

C++20, Qt 6 Quick (QML), CMake, MSVC, one process.

```
core/       settings, layouts, library, themes (no UI, unit tested)
platform/   Windows: desktop layer, shell icons and menus, sensors, monitors, power
widgets/    one small module per widget behind one interface
ui/         QML: design system, widget chrome, management window
tests/      unit tests and benchmarks
```

- Built-in widgets only at first. No scripts or third-party plugins until there is a safe design for them.
- One sensor service shared by all widgets; it stops when nothing visible needs the value.
- Data in JSON files with a version number, atomic writes and a backup copy. A one-time importer reads the current `.vyron` export.
- Qt is used under LGPLv3: dynamic linking, licence texts shipped.

## 5. Performance

Measured on a Linux test machine (virtual, 2 cores, software graphics, 1366x768). **These are not Windows numbers.**

| Build | Memory (PSS, all processes) | Idle CPU (one core) |
|---|---|---|
| VYRON 1.8.0 (Electron), full program | 327 MB | 2.4 % |
| Small Qt 6 Quick prototype, default renderer | 144 MB | 0.4 % |
| Same prototype, Qt software renderer | 46 MB | 0.1 % |

The prototype has only a clock and six shapes, so a full program will use more. Rainmeter has not been measured, and no claim is made against it.

Rules: no repeating animation or timer while nothing changes; load a widget only when it is shown; pause hidden widgets; measure memory, idle CPU and start time on Windows in every build and fail the build if they pass the budget. Budgets are set from the first Windows measurements.

## 6. Design direction: "precision instruments"

- One design system (spacing, type, radius, elevation, motion) used by widgets, menus, library and settings.
- Widgets look like well-made instruments: large clear numbers, one accent colour, fine scales and rings, little decoration.
- Four materials: Solid, Glass (light), Outline, Bare text. Light and dark. Accent may follow the wallpaper.
- Motion is short, happens only on a change, and can be reduced or turned off.
- Simple by default; details appear only for the selected widget.
- Management window: Overview, Widget library, Active widgets, Layouts, Themes, Settings, Performance. Extensions waits until extensions exist.
- Arabic (right to left) and English; English is the default.

## 7. Roadmap

The native program is built in a `native/` folder of the same repository. The Electron program keeps shipping and nothing is removed from it until the native one does the same jobs.

| Phase | Result | Done when |
|---|---|---|
| 0 | Skeleton, CI build on Windows, benchmark | Installer runs on the runner; numbers recorded |
| 1 | Desktop widget engine and clock widget | Move, resize, pin, click-through, restore after restart |
| 2 | Design system, themes, more widgets (date, timer, alarm, notes, launcher) | Tested on 100 % and 150 % scaling |
| 3 | Management window, layouts, export / import | Round trip test passes |
| 4 | Library, sections, shell icons and right-click menu | Parity list for files passes; no file is changed |
| 5 | System sensors and weather | Values checked against Windows; stops when hidden |
| 6 | Wallpaper and picture picking, migration, release | Parity list complete; security review done |

Every phase ends with tests, measurements and a security review. Each is a large piece of work.

## Decisions needed

1. **Windows 7 and 8:** Qt 6 starts at Windows 10 (1809). Proposal: they stay on the Electron version.
2. **Linux:** proposal: the native version is Windows x64 first (ARM64 later); Linux stays on the Electron version.
3. **Windows 10:** Qt 6.12 is announced as the last version supporting it. Proposal: use that line.
4. **Web picture picking** needs a browser engine. Proposal: use the Edge WebView2 already on Windows, only when the window is opened; this is checked in phase 6.

Source for Qt support: <https://doc.qt.io/qt-6/supported-platforms.html>
