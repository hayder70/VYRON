# VYRON project rules (by URUK ARC-7)

- **English is the program's default language.** Always. Other languages are options the user picks.
  UI strings are English keys (`@tr` / `i18n::tr`); add translations in `scripts/translations.py` and run it.
- A lightweight standalone app, never a Windows shell replacement.
- Never move, delete or modify user files; never run anything as administrator or uninstall without explicit consent.
- No network access, no telemetry, no activation key. No invented performance numbers or untested claims.
- After a feature is finished, review it for security vulnerabilities and fix them.
