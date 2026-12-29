# Security

Report a vulnerability through the repository's **Security** tab if private reporting is available, otherwise open an issue without sensitive details.

The desktop program loads only its own files (scripts from anywhere else are blocked), runs the page in a sandbox without Node access, and sends no telemetry. The page itself cannot make network connections. The program goes online only when you ask it to: live weather (off by default), to two fixed Open-Meteo addresses, and the VYRON Web window for picking a picture. Other websites open in your own browser, and only http and https addresses are passed to it.

The VYRON Web window (Windows 10 or later and Linux) treats every website as a stranger: a separate sandboxed session with no access to your computer, no permissions (camera, microphone, location, notifications), no downloads, https only, and requests to this computer or to home-network addresses are blocked by address. A picture is fetched only after you click "Set as wallpaper", choose it from VYRON's menu, or click it and answer Yes. It is limited to 15 MB, and is saved in VYRON's own data folder. Sign-ins you make there are remembered in that session only.
In the installed program, a picture link you paste or drop on VYRON is fetched once, under the same rules, and shown to you before it is used.

An imported `.vyron` file is treated as untrusted: addresses, code-like values and paths are dropped, and the previous arrangement is kept so the import can be undone.
The installers are not code-signed. The Windows 7/8 build uses Electron 22, which is no longer updated.
