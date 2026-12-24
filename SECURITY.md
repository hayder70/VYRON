# Security

VYRON makes no network connections of its own, runs without elevation and never builds shell command lines to launch entries.

## Review of version 0.3.0
Fixed:
- The uninstall confirmation shows the whole command. A registered command is run directly only if it is an
  `.exe` that is not a known shell or script host, and short enough to show in full; `msiexec` may only remove a
  product code. Otherwise Windows' installed-apps page opens. The list of interpreters cannot be complete, so
  read the command before agreeing
- A cancelled drag no longer moves entries; Linux package tools are called by their full path
- The Steam confirmation says that Steam will uninstall the game
- A slow uninstaller lookup can no longer replace a newer question
- `steam://uninstall/` is not accepted as a library entry, so no tile can start an uninstall
- Linux: a removal that would also install packages, or a launcher path containing wildcards, is refused
- A non-left-button drag could leave the panel stuck; a stale question could stay after switching category
- Uninstall strings with `.exe` inside a folder name or non-ASCII arguments are parsed correctly
- The CI title-bar check could never fail

Limitation: on Windows the registered program is matched by name only. Read the confirmation before agreeing.

## Review of version 0.2.0
Fixed:
- Closing the dock window could leave the desktop hidden with the process still running
- Logout or shutdown on Linux skipped restoring the desktop icons
- `--restore-desktop` did nothing while VYRON was running
- A stale restore record or a partial GNOME change could leave icons hidden
- An unplugged drive during a scan erased favourites and ordering
- Moved entries could vanish after their new category was deleted
- A replaced desktop launcher could keep its "program" status
- Upgrading removed hand-added Documents entries (they now stay in a custom category)

If VYRON is force-killed on Linux while the desktop is hidden, run `vyron --restore-desktop`.

## Review of version 0.1.0
Fixed:
- SQLite vulnerability RUSTSEC-2026-0459 (upgraded `rusqlite`)
- Imported files could reference network paths and leak Windows credentials without a click
- Imported extreme values could leave the dock permanently empty
- Helper programs and run-time DLLs are resolved from system locations; documents no longer open with their folder as working directory
- Right-to-left override characters could disguise file names
- A malformed image or audio file could close the application
- Large libraries could reload icons endlessly

Known limitations:
- `VYRON.exe` is not code-signed.
- DLLs imported at load time can be planted next to a GNU-toolchain build. The CI (MSVC) build sets
  `/DEPENDENTLOADFLAG:0x800`. Either way, keep the exe in its own folder.
- `cargo audit` lists unmaintained (not vulnerable) crates pulled in by the UI, dialog and audio-tag libraries.
- Only import configuration files you exported yourself: entries can point at programs.

Report problems through GitHub issues, or privately with GitHub's "Report a vulnerability".
