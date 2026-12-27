# Security

Report a vulnerability through the repository's **Security** tab if private reporting is available, otherwise open an issue without sensitive details.

The desktop program loads only its own files (scripts from anywhere else are blocked), runs the page in a sandbox without Node access, and sends no telemetry. The page itself cannot make network connections. The program goes online only for live weather (off by default), to two fixed Open-Meteo addresses; websites open in your own browser, and only http and https addresses are passed to it.
Pictures may be loaded from an https address that you paste yourself.
The installers are not code-signed. The Windows 7/8 build uses Electron 22, which is no longer updated.
