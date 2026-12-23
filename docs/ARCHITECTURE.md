# Architecture

| File | Role |
|---|---|
| `src/app.rs` | Controller: dock, hover, panel, settings |
| `src/database.rs` | SQLite schema, migrations, export/import |
| `src/discovery.rs` | Installed apps, games, AI tools, system tools |
| `src/files.rs` | On-demand folder indexing |
| `src/launch.rs` | Validation and opening |
| `src/security.rs` | Rules for untrusted data |
| `src/thumbs.rs` | One worker thread for icons, with disk cache |
| `src/platform/` | Win32 and X11 specifics |
| `ui/` | Slint interface |

Decisions:
- **Software renderer**: no GPU or OpenGL needed, small memory use. Rounded corners come from a window region
  (Win32) or the X11 SHAPE extension, translucency from a layered window or the compositor.
- **Two windows** (dock and panel) so the dock never resizes while you hover.
- **Pointer polling only while a panel or auto-hide dock is open** (80 ms). A 4 s timer watches the taskbar and full-screen apps.
- **Wayland**: docks cannot position themselves there, so XWayland is used.
- Dependencies are locked in `Cargo.lock`.
