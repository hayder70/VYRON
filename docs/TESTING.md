# Testing and measurements

Measured on 2026-12-23 (performance figures are from version 0.1.0). Numbers are from a 2-core virtual machine and will differ on real hardware.

## Automated
`cargo test`: 19 unit tests (upgrade, moving and ordering, desktop listing, panel placement, database, persistence, export/import, scanning, parsing, validation, thumbnails, hostile import).

## Manual, Linux (Ubuntu 24.04, virtual X display, openbox)
Verified: dock at bottom centre; hover opens and switches panels; image thumbnails; click launches an app;
panel closes when the pointer leaves; context menu; settings window; Arabic interface.

Version 0.2.0 on Linux also verified: locked dock ignores dragging; unlocked dock drags and remembers its place;
vertical layout; moving an app between categories; hide/restore desktop (XFCE, with a stand-in `xfconf-query`;
GNOME, Cinnamon and MATE not tried). Auto-hide button, strip hover and persistence; SIGTERM restores the desktop;
`--restore-desktop` works while VYRON runs. Closing the dock window with Alt+F4 was not exercised.

Version 0.3.0 on Linux also verified: tidy boxes appear and disappear; selecting and moving entries together;
dragging an entry onto a category; the uninstall question (cancelled, nothing was removed); vertical position choices.

## Windows build
Cross-compiled (x86_64-pc-windows-gnu) and run under **Wine**, not real Windows: dock, AI and Tools panels
and settings window appeared. Wine needed substitute Segoe UI / Arial fonts, which Windows ships.
Under Wine the 0.3.0 dock appears; Wine has no desktop icon list, so hiding and the boxes could not be tried there.
**Not yet verified on real Windows 10/11**: hiding the desktop, tidy boxes, drag and drop, uninstalling, launching, icons and thumbnails, taskbar placement, DPI scaling,
multiple monitors, autostart, file dialogs.

## Performance (Linux release build, warm start)
| Measure | Result |
|---|---|
| Dock window visible | 46–48 ms |
| Resident memory, idle | 21–22 MB |
| Resident memory, after opening the Apps panel (about 16 entries) | 23 MB |
| CPU while idle | 1 clock tick in 60 s (about 0.02 %) |
| Threads | 4 |

Not measured: cold start after reboot, very large libraries, Windows performance.
