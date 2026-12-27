# VYRON — Adaptive Desktop Organizer

by URUK ARC-7. Free, no activation key, no telemetry.

**Download:** see [Releases](https://github.com/hayder70/VYRON/releases) for Windows 7–11, Debian and Linux installers.

This branch holds the desktop version of the VYRON interface. The `main` branch holds the earlier Rust version.
It does not open the programs on your computer yet; the icons and files shown are examples.

## Develop

```bash
npm ci
npm run dev      # web preview on http://localhost:3000
```

## Build the installers

```bash
npm ci && cd desktop && npm ci && npm run build
```

Licence: GPL-3.0.
