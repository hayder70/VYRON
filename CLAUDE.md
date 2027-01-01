# VYRON project rules (by URUK ARC-7)

- **English is the program's default language.** Always. Other languages are options the user picks.
  UI strings are written in English; add Arabic translations in `src/utils/arabic.ts`, and run `npm run audit:i18n`; add each new English label to every file in `src/i18n/locales/`.
- A lightweight standalone app, never a Windows shell replacement.
- Never move, delete or modify user files; never run anything as administrator or uninstall without explicit consent.
- No telemetry, no activation key. No network access, with three exceptions the person starts: "Check for updates" (System → Updates, never by itself) asks GitHub for this project's releases and downloads only when asked, "Live weather" (off by default) asks Open-Meteo about the city the person chose, and the "VYRON Web" window (opened from Images & Web) shows the websites the person browses and fetches only the picture they choose (including a picture link they paste or drop on VYRON). No invented performance numbers or untested claims.
- After a feature is finished, review it for security vulnerabilities and fix them.
- When a change is finished and checked, push it to GitHub (`main`) without waiting to be asked; the workflow builds and releases it.
- Without being asked, start **every** commit subject with the version number (`1.5.0 - ...`), so each run in Actions shows it. A new release takes the next number.
