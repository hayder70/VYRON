//! Linux integration: freedesktop conventions plus X11 (also used through XWayland).
use super::{Pixels, Rect};
use crate::model::ItemKind;
use std::cell::OnceCell;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use x11rb::connection::Connection;
use x11rb::protocol::shape::{ConnectionExt as _, SK, SO};
use x11rb::protocol::xproto::{AtomEnum, ClientMessageEvent, ClipOrdering, ConnectionExt as _, EventMask, PropMode, Rectangle};
use x11rb::rust_connection::RustConnection;
use x11rb::wrapper::ConnectionExt as _;

/// Removes search-path tricks before anything is launched.
pub fn harden() {
    // `xdg-open` and launched programs are found through PATH: drop relative entries.
    if let Some(path) = std::env::var_os("PATH") {
        let safe: Vec<_> = std::env::split_paths(&path).filter(|p| p.is_absolute()).collect();
        if let Ok(joined) = std::env::join_paths(safe) {
            std::env::set_var("PATH", joined);
        }
    }
}

fn spawn(program: &str, args: &[String], dir: Option<&Path>) -> Result<(), String> {
    let mut c = Command::new(program);
    c.args(args).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    if let Some(d) = dir {
        c.current_dir(d);
    }
    let mut child = c.spawn().map_err(|e| format!("Could not start {program}: {e}"))?;
    // Reap the child when it exits so no zombie processes accumulate.
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

pub fn open(target: &str, kind: ItemKind) -> Result<(), String> {
    let home = std::env::var_os("HOME").map(PathBuf::from);
    if kind == ItemKind::App {
        if target.ends_with(".desktop") {
            let text = std::fs::read_to_string(target).map_err(|e| e.to_string())?;
            let entry = crate::discovery::parse_desktop(&text).ok_or("This shortcut is broken or disabled.")?;
            let mut args = crate::launch::split_exec(&entry.exec);
            if args.is_empty() {
                return Err("This shortcut has no command.".into());
            }
            if entry.terminal {
                args.insert(0, "-e".into());
                return spawn("x-terminal-emulator", &args, home.as_deref());
            }
            let program = args.remove(0);
            return spawn(&program, &args, home.as_deref());
        }
        use std::os::unix::fs::PermissionsExt;
        let executable = std::fs::metadata(target).is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0);
        if executable {
            return spawn(target, &[], home.as_deref());
        }
    }
    spawn("xdg-open", &[target.to_owned()], home.as_deref())
}

pub fn reveal(target: &str) -> Result<(), String> {
    let parent = Path::new(target).parent().ok_or("No parent folder.")?;
    spawn("xdg-open", &[parent.to_string_lossy().into_owned()], None)
}

thread_local! {
    static X: OnceCell<Option<(RustConnection, u32)>> = const { OnceCell::new() };
}

/// One X connection per thread, opened on first use.
fn with_x<T>(f: impl FnOnce(&RustConnection, u32) -> Option<T>) -> Option<T> {
    X.with(|cell| {
        let conn = cell.get_or_init(|| {
            let (c, screen) = RustConnection::connect(None).ok()?;
            let root = c.setup().roots.get(screen)?.root;
            Some((c, root))
        });
        let (c, root) = conn.as_ref()?;
        f(c, *root)
    })
}

pub fn cursor_position() -> Option<(i32, i32)> {
    with_x(|c, root| {
        let p = c.query_pointer(root).ok()?.reply().ok()?;
        Some((p.root_x as i32, p.root_y as i32))
    })
}

/// `_NET_WORKAREA` intersected with the monitor, so panels and docks stay uncovered.
pub fn work_area(monitor: Rect) -> Rect {
    with_x(|c, root| {
        let atom = c.intern_atom(false, b"_NET_WORKAREA").ok()?.reply().ok()?.atom;
        let reply = c.get_property(false, root, atom, AtomEnum::CARDINAL, 0, 4).ok()?.reply().ok()?;
        let v: Vec<u32> = reply.value32()?.collect();
        let area = Rect { x: *v.first()? as i32, y: *v.get(1)? as i32, w: *v.get(2)? as i32, h: *v.get(3)? as i32 };
        monitor.intersect(&area)
    })
    .unwrap_or(monitor)
}

pub fn fullscreen_active() -> bool {
    false // X11 window managers already stack full-screen windows above docks.
}

/// Rounded corners through the SHAPE extension, translucency through the compositor hint.
pub fn style_window(handle: isize, w: i32, h: i32, radius: i32, opacity: u8, below: bool) {
    let window = handle as u32;
    with_x(|c, root| {
        let r = radius.min(w / 2).min(h / 2).max(0);
        let mut rects = Vec::with_capacity(2 * r as usize + 1);
        for y in 0..r {
            let dy = (r - y) as f64 - 0.5;
            let inset = r - ((r * r) as f64 - dy * dy).max(0.0).sqrt().round() as i32;
            let width = (w - 2 * inset).max(0) as u16;
            rects.push(Rectangle { x: inset as i16, y: y as i16, width, height: 1 });
            rects.push(Rectangle { x: inset as i16, y: (h - 1 - y) as i16, width, height: 1 });
        }
        rects.push(Rectangle { x: 0, y: r as i16, width: w as u16, height: (h - 2 * r).max(0) as u16 });
        // Ask the window manager to keep the dock above others and out of the task list.
        let state = c.intern_atom(false, b"_NET_WM_STATE").ok()?.reply().ok()?.atom;
        for name in [if below { &b"_NET_WM_STATE_BELOW"[..] } else { &b"_NET_WM_STATE_ABOVE"[..] }, b"_NET_WM_STATE_SKIP_TASKBAR", b"_NET_WM_STATE_SKIP_PAGER"] {
            let value = c.intern_atom(false, name).ok()?.reply().ok()?.atom;
            let event = ClientMessageEvent::new(32, window, state, [1, value, 0, 1, 0]);
            c.send_event(false, root, EventMask::SUBSTRUCTURE_REDIRECT | EventMask::SUBSTRUCTURE_NOTIFY, event).ok()?;
        }
        c.shape_rectangles(SO::SET, SK::BOUNDING, ClipOrdering::UNSORTED, window, 0, 0, &rects).ok()?;
        let atom = c.intern_atom(false, b"_NET_WM_WINDOW_OPACITY").ok()?.reply().ok()?.atom;
        let value = (u32::MAX / 255) * opacity as u32;
        c.change_property32(PropMode::REPLACE, window, atom, AtomEnum::CARDINAL, &[value]).ok()?;
        c.flush().ok()
    });
}

fn output(program: &str, args: &[&str]) -> Option<String> {
    let out = Command::new(program).args(args).stderr(Stdio::null()).output().ok()?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).trim().to_owned())
}

const XFCE_STYLE: [&str; 4] = ["-c", "xfce4-desktop", "-p", "/desktop-icons/style"];

/// Turns off the desktop environment's icons and returns what is needed to
/// restore them, as `method:previous value`.
pub fn hide_desktop_icons() -> Result<String, String> {
    let desktop = std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_default().to_ascii_lowercase();
    let unsupported = || "Hiding desktop icons is not supported on this desktop environment.".to_owned();
    let failed = || "The desktop settings could not be changed.".to_owned();
    let gsettings = |schema: &str, key: &str, off: &str| -> Result<String, String> {
        let old = output("gsettings", &["get", schema, key]).ok_or_else(failed)?;
        output("gsettings", &["set", schema, key, off]).ok_or_else(failed)?;
        Ok(old)
    };
    if desktop.contains("xfce") {
        let old = output("xfconf-query", &XFCE_STYLE).unwrap_or_else(|| "2".into());
        let mut args = XFCE_STYLE.to_vec();
        args.extend(["--create", "-t", "int", "-s", "0"]);
        output("xfconf-query", &args).ok_or_else(failed)?;
        Ok(format!("xfce:{old}"))
    } else if desktop.contains("cinnamon") {
        gsettings("org.nemo.desktop", "desktop-layout", "'false::false'").map(|o| format!("cinnamon:{o}"))
    } else if desktop.contains("mate") {
        gsettings("org.mate.background", "show-desktop-icons", "false").map(|o| format!("mate:{o}"))
    } else if desktop.contains("gnome") {
        // Ubuntu and others draw icons with a "desktop icons" shell extension.
        let list = output("gnome-extensions", &["list", "--enabled"]).ok_or_else(unsupported)?;
        let ids: Vec<&str> = list.lines().filter(|l| is_icon_extension(l)).collect();
        if ids.is_empty() {
            return Err("No desktop icons are shown on this GNOME desktop.".into());
        }
        for (done, id) in ids.iter().enumerate() {
            if output("gnome-extensions", &["disable", id]).is_none() {
                // All or nothing: there is no restore record for a partial change.
                for undo in &ids[..done] {
                    let _ = output("gnome-extensions", &["enable", undo]);
                }
                return Err(failed());
            }
        }
        Ok(format!("gnome:{}", ids.join(",")))
    } else {
        Err(unsupported())
    }
}

fn is_icon_extension(id: &str) -> bool {
    id.starts_with("ding@") || id.starts_with("gtk4-ding@") || id.starts_with("desktop-icons@")
}

pub fn show_desktop_icons(token: &str) -> Result<(), String> {
    let (method, old) = token.split_once(':').ok_or("Nothing to restore.")?;
    let done = match method {
        "xfce" if old.parse::<i32>().is_ok() => {
            let mut args = XFCE_STYLE.to_vec();
            args.extend(["-s", old]);
            output("xfconf-query", &args)
        }
        "cinnamon" => output("gsettings", &["set", "org.nemo.desktop", "desktop-layout", old]),
        "mate" => output("gsettings", &["set", "org.mate.background", "show-desktop-icons", old]),
        "gnome" => old
            .split(',')
            .filter(|id| is_icon_extension(id))
            .try_for_each(|id| output("gnome-extensions", &["enable", id]).map(drop))
            .map(|()| String::new()),
        _ => None,
    };
    done.map(drop).ok_or_else(|| "The desktop icons could not be restored.".into())
}

pub fn desktop_folders() -> Vec<PathBuf> {
    let Some(home) = std::env::var_os("HOME").map(PathBuf::from) else { return Vec::new() };
    let configured = std::fs::read_to_string(config_home().join("user-dirs.dirs")).ok().and_then(|t| {
        t.lines().find_map(|l| {
            let v = l.trim().strip_prefix("XDG_DESKTOP_DIR=")?.trim_matches('"');
            Some(PathBuf::from(v.replace("$HOME", &home.to_string_lossy())))
        })
    });
    let dir = configured.unwrap_or_else(|| home.join("Desktop"));
    if dir != home && dir.is_dir() { vec![dir] } else { Vec::new() }
}

fn config_home() -> PathBuf {
    std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(std::env::var_os("HOME").unwrap_or_default()).join(".config"))
}

fn autostart_file() -> PathBuf {
    config_home().join("autostart/vyron.desktop")
}

pub fn autostart_enabled() -> bool {
    autostart_file().is_file()
}

pub fn set_autostart(on: bool) -> Result<(), String> {
    let file = autostart_file();
    if !on {
        return match std::fs::remove_file(&file) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
            _ => Ok(()),
        };
    }
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let quoted = exe.to_string_lossy().replace('\\', "\\\\").replace('"', "\\\"").replace('%', "%%");
    let text = format!("[Desktop Entry]\nType=Application\nName=VYRON\nExec=\"{quoted}\"\nTerminal=false\n");
    std::fs::create_dir_all(file.parent().expect("has parent")).map_err(|e| e.to_string())?;
    std::fs::write(file, text).map_err(|e| e.to_string())
}

pub fn data_dir() -> PathBuf {
    std::env::var_os("XDG_DATA_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(std::env::var_os("HOME").unwrap_or_default()).join(".local/share"))
        .join("vyron")
}

/// Localised folder names come from `user-dirs.dirs`.
pub fn user_folder(category: &str) -> Option<PathBuf> {
    let (key, fallback) = match category {
        "images" => ("XDG_PICTURES_DIR", "Pictures"),
        "video" => ("XDG_VIDEOS_DIR", "Videos"),
        "audio" => ("XDG_MUSIC_DIR", "Music"),
        _ => return None,
    };
    let home = PathBuf::from(std::env::var_os("HOME")?);
    let configured = std::fs::read_to_string(config_home().join("user-dirs.dirs")).ok().and_then(|t| {
        t.lines().find_map(|l| {
            let v = l.trim().strip_prefix(key)?.strip_prefix('=')?.trim_matches('"');
            Some(PathBuf::from(v.replace("$HOME", &home.to_string_lossy())))
        })
    });
    let dir = configured.unwrap_or_else(|| home.join(fallback));
    // A folder set to $HOME means "disabled"; never index the whole home directory.
    (dir != home && dir.is_dir()).then_some(dir)
}

/// Finds a themed icon file for a desktop entry's `Icon=` value.
pub fn theme_icon(name: &str) -> Option<PathBuf> {
    if name.is_empty() {
        return None;
    }
    if name.starts_with('/') {
        return Path::new(name).is_file().then(|| name.into());
    }
    let dirs = crate::discovery::data_dirs();
    for theme in ["hicolor", "Adwaita", "breeze", "Papirus", "Yaru"] {
        for size in ["64x64", "48x48", "96x96", "128x128", "256x256", "scalable", "32x32"] {
            for d in &dirs {
                for ext in ["png", "svg"] {
                    let p = d.join(format!("icons/{theme}/{size}/apps/{name}.{ext}"));
                    if p.is_file() {
                        return Some(p);
                    }
                }
            }
        }
    }
    ["png", "svg"]
        .iter()
        .map(|e| PathBuf::from(format!("/usr/share/pixmaps/{name}.{e}")))
        .find(|p| p.is_file())
}

/// Video thumbnails use `ffmpegthumbnailer` when the distribution provides it.
pub fn shell_image(path: &str, size: i32) -> Option<Pixels> {
    if !crate::files::extensions("video").contains(&crate::files::extension_of(path).as_str()) {
        return None;
    }
    let out = Command::new("ffmpegthumbnailer")
        .args(["-i", path, "-o", "-", "-c", "png", "-s", &size.to_string()])
        .stderr(Stdio::null())
        .output()
        .ok()?;
    let img = image::load_from_memory(&out.stdout).ok()?.into_rgba8();
    Some(Pixels { width: img.width(), height: img.height(), rgba: img.into_raw() })
}

pub fn local_hour() -> u32 {
    let now = unsafe { libc::time(std::ptr::null_mut()) };
    let mut t: libc::tm = unsafe { std::mem::zeroed() };
    unsafe { libc::localtime_r(&now, &mut t) };
    t.tm_hour as u32
}

/// Desktops report this in incompatible ways, so it is not offered on Linux.
pub fn system_uses_light() -> Option<bool> {
    None
}

/// Each Linux desktop sets its wallpaper differently; VYRON leaves it alone.
pub const CAN_SET_WALLPAPER: bool = false;

pub fn wallpaper() -> Option<String> {
    None
}

pub fn set_wallpaper(_path: &str) -> Result<(), String> {
    Err("Changing the wallpaper is available on Windows only.".into())
}

pub fn mark_running() {}
