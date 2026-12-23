# Security

VYRON makes no network connections of its own, runs without elevation and never builds shell command lines to launch entries.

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
