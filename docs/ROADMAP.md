# VYRON roadmap

**Update, 30 December 2026:** the choice was made: C++/Qt. The module order below is now built in `native/` (see CPP-PLAN.md); the Electron program keeps shipping unchanged.

Audit of version 1.13.0, 30 December 2026. Nothing here is built by writing this file.
Goal: a unified, lightweight desktop environment. One module at a time, each tested and released before the next.
No existing feature, setting, layout or saved file is removed or reset.

## 1. What limits VYRON today

| Finding | Evidence | Why it matters |
|---|---|---|
| No widget system | Alarm, timer and stopwatch are a fixed list in `DeskWidgets.tsx`; the clock is separate | A new widget means editing the core. No editor, SDK or marketplace can be built on this |
| The desktop is one window on the main screen | `desktop/main.cjs` uses the primary display only | No multi-monitor. Widgets do not stay on the Windows desktop behind other programs (only the small clock and floating pictures show outside VYRON) |
| Data is spread out | About 28 separate `localStorage` keys, versioned one by one | Hard to back up, migrate or restore as a whole |
| Large central files | `App.tsx` 2,352 lines, `types/vyron.ts` 1,892, `VisualStudio.tsx` 1,609 | Each change risks another feature |
| Thin automated testing | CI runs `tsc`, installer tests and `smoke.mjs`; no unit tests; other checks were one-off scripts outside the repository | Regressions can slip through |
| Weak recovery | `ImportGuard` covers a bad import; the main process does not handle a crashed or frozen screen | No safe mode |
| Weight | Installers 100–140 MB. Measured on a Linux virtual machine at idle: about 333 MB memory (PSS), 1.1% of one CPU core | The main obstacle on low-end computers. Native programs such as Rainmeter are generally much lighter (not measured here) |

## 2. Status of each area

| Area | Status | What exists | What is missing |
|---|---|---|---|
| Widget engine | Missing | Four built-in widgets | Registry, manifest, per-widget settings, loading on demand |
| Drag-and-drop editor | Partial | Move clock, cards, sections and bottom row; lock positions | One edit mode, resize, snap, add from a list, undo |
| Desktop customization | Mostly done | Looks, wallpapers, icon colours and shapes, clock styles | Per-widget styling |
| System monitoring | Missing | Screen size on the home page | CPU, memory, disk, battery, network |
| Multi-monitor | Missing | The small clock remembers a place on any screen | A layout per screen, plug and unplug handling |
| Themes and layouts | Partial | Looks gallery, three layouts (Space, Studio, Focus) | Saving your own named themes and layouts |
| Plugin SDK | Missing | — | API, sandbox, permissions, documentation |
| Marketplace | Missing | — | Format, catalogue, review, hosting |
| Import / export | Done, basic | `.vyron` files | Sharing a single widget or theme |
| Backup and restore | Partial | One copy taken before an import | Automatic dated backups and a restore screen |
| Safe mode and recovery | Partial | Import guard | Start without add-ons, restart a crashed screen |
| Update and rollback | Missing | Manual download; checksums published | In-app check, signature check, going back |
| Accessibility and languages | Partial | English and Arabic, right-to-left, labels, reduced motion | Full keyboard pass, screen-reader test, high contrast, one translation system (there are two) |
| Gaming / fullscreen mode | Partial | Performance profiles, pause from the tray | Automatic pause when a game is fullscreen |

## 3. Order of work

"Cost" is an estimate of added resource use, to be measured after each module.

| # | Module | Delivers | Needs | Cost (estimate) |
|---|---|---|---|---|
| 1 | Safety net | Tests in the repository; one versioned data store that reads the old keys and leaves them in place; automatic backups and restore; crash restart and safe mode | — | Negligible |
| 2 | Widget engine | A registry and manifest; clock, alarm, timer and stopwatch moved onto it with their data; widgets loaded only when shown | 1 | None expected when idle |
| 3 | Visual editor | Edit mode: drag, resize, snap, add, remove, undo | 2 | Only while editing |
| 4 | Gaming mode | Pause when another program is fullscreen | 1; a small Windows-specific helper | Should lower use |
| 5 | System monitor | CPU, memory, disk, battery widgets, sampled only while visible | 2 | Small, rises with sampling rate |
| 6 | Desktop layer and monitors | Widgets that stay on the desktop; a layout per screen | 2, 3 | Memory per extra window; the largest risk |
| 7 | Themes and layouts manager | Save, name, export and share your own | 1, 2 | Negligible |
| 8 | Accessibility and languages | Keyboard, screen reader, high contrast, one translation system, more languages | 2 | Negligible |
| 9 | Updates and rollback | A check the person starts, verified download, return to the previous version | Signing, see below | None when idle |
| 10 | Plugin SDK | Third-party widgets in sandboxed frames with declared permissions | 2, 8 | Depends on the plugin; needs limits |
| 11 | Marketplace | Catalogue of themes and widgets | 9, 10, a server and reviewers | Network only when opened |

## 4. Dependencies and compatibility risks

- **C++ rewrite ([CPP-PLAN.md](CPP-PLAN.md)) is still undecided.** It must be settled before module 2, or the widget engine may be built twice. Recommendation: stay on Electron for now, because a rewrite would replace working features. The price is the weight above.
- **Network rule.** VYRON contacts the internet only for weather and the web window, both started by the person. Modules 9 and 11 add connections and need the owner's approval first.
- **Unsigned installers.** A trustworthy in-app update needs a code-signing certificate or its own signing key; a certificate costs money.
- **Windows 7 and 8** run on Electron 22, without security updates. Recommendation: plugins, marketplace and updates for Windows 10 and later only.
- **Saved data.** Every migration keeps the old keys and takes a backup first, so an older version can still start.
- **Linux.** The desktop layer and fullscreen detection differ between desktops; they may be Windows-first.

## 5. Each module is finished when

It has tests in the repository, old data loads unchanged, idle memory and CPU are measured and written down,
it has been reviewed for security, and the installers pass in CI.
