//! Controller: connects the database and the operating system to the three windows.
use crate::database::Database;
use crate::model::{Category, Found, Item, ItemKind};
use crate::platform::{self, Pixels, Rect};
use crate::security::{clean_label, is_remote_path};
use crate::settings::Settings;
use crate::thumbs::{Loader, Request};
use crate::uninstall::{self, Uninstall};
use crate::{discovery, files, launch};
use crate::appearance::{self, Painter};
use crate::board;
use crate::i18n::{self, tr};
use crate::{BoxWindow, CatRow, DockEntry, DockWindow, FolderRow, PanelWindow, Prefs, SettingsWindow, Target, Tile, TileRow};
use slint::winit_030::WinitWindowAccessor;
use slint::{ComponentHandle, Image, ModelRc, SharedString, Timer, TimerMode, VecModel};
use std::cell::{Cell, RefCell};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::time::{Duration, Instant};

const RESTORE_KEY: &str = "desktop-restore";
const ICON_NAMES: [&str; 15] = [
    "folder", "star", "heart", "code", "web", "work", "ai", "apps", "documents", "images", "video", "audio", "games", "tools", "desktop",
];
const PALETTE: [u32; 9] = [0x5b8cff, 0x9d7bff, 0x4ec9a5, 0x7fc45a, 0xe0a84e, 0xe06c75, 0xd675c9, 0x8d99ae, 0x56b6c2];

fn builtin_icon(name: &str) -> Option<Image> {
    macro_rules! icons {
        ($($n:literal),*) => {
            match name {
                $($n => Image::load_from_svg_data(include_bytes!(concat!("../assets/icons/", $n, ".svg"))).ok(),)*
                _ => None,
            }
        };
    }
    icons!("folder", "star", "heart", "code", "web", "work", "ai", "apps", "documents", "images", "video", "audio", "games", "tools", "desktop")
}

fn category_icon(icon: &str) -> Image {
    builtin_icon(icon)
        .or_else(|| Image::load_from_path(Path::new(icon)).ok())
        .or_else(|| builtin_icon("folder"))
        .unwrap_or_default()
}

fn parse_color(hex: &str) -> slint::Color {
    let v = u32::from_str_radix(hex.trim_start_matches('#'), 16).unwrap_or(0x5b8cff);
    slint::Color::from_rgb_u8((v >> 16) as u8, (v >> 8) as u8, v as u8)
}

fn hex_color(c: slint::Color) -> String {
    format!("#{:02x}{:02x}{:02x}", c.red(), c.green(), c.blue())
}

/// Built-in categories are translated; names the user typed are left alone.
fn display_name(c: &Category, lang: &str) -> String {
    let default = match c.key.as_str() {
        "ai" => "AI",
        "apps" => "Apps",
        "images" => "Images",
        "video" => "Video",
        "audio" => "Audio",
        "games" => "Games",
        "tools" => "Tools",
        "desktop" => "Desktop",
        _ => return c.name.clone(),
    };
    // A name the person typed is never replaced.
    if c.name != default {
        return c.name.clone();
    }
    i18n::tr(lang, if c.key == "apps" && cfg!(windows) { "Windows" } else { default })
}

fn model<T: Clone + 'static>(v: Vec<T>) -> ModelRc<T> {
    ModelRc::from(Rc::new(VecModel::from(v)))
}

fn to_image(p: &Pixels) -> Image {
    let buffer = slint::SharedPixelBuffer::<slint::Rgba8Pixel>::clone_from_slice(&p.rgba, p.width, p.height);
    Image::from_rgba8(buffer)
}

fn board_request(f: &Found) -> Request {
    Request { target: f.target.clone(), icon: f.icon.clone(), mtime: f.mtime, size: crate::thumbs::SIZE }
}

fn request_for(i: &Item) -> Request {
    Request { target: i.target.clone(), icon: i.icon.clone(), mtime: i.mtime, size: crate::thumbs::SIZE }
}

fn now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs() as i64)
}

mod desk;
mod look;
mod studio;

#[derive(Default)]
struct State {
    /// Finished backgrounds; `None` while one is being made or could not be.
    wallpapers: HashMap<String, Option<Image>>,
    /// The look when Settings was opened.
    undo: Option<Settings>,
    /// Set when the person confirmed removing VYRON; true also deletes data.
    remove: Option<bool>,
    settings: Settings,
    active: Option<i64>,
    items: Vec<Item>,
    icons: HashMap<Request, Option<Image>>,
    pending: HashSet<Request>,
    dock_rect: Rect,
    panel_rect: Rect,
    scale: f32,
    monitor: Rect,
    work: Rect,
    collapsed: bool,
    hidden_for_fullscreen: bool,
    outside_since: Option<Instant>,
    scanned: HashSet<String>,
    scanning: HashSet<String>,
    message: String,
    selecting: bool,
    selected: HashSet<i64>,
    /// Entries being dragged onto another category.
    dragging: Vec<i64>,
    drop_target: Option<i64>,
    /// Size of one dock button and visible category ids, for drop detection.
    cell_px: f32,
    dock_ids: Vec<i64>,
    /// Waiting for the person to confirm.
    uninstall: Option<Uninstall>,
    /// Bumped by each lookup and panel change; older answers are dropped.
    uninstall_request: u64,
    /// Cursor and dock origin when a drag began.
    drag: Option<((i32, i32), (i32, i32))>,
}

struct App {
    db: Database,
    dir: PathBuf,
    dock: DockWindow,
    panel: PanelWindow,
    settings_window: RefCell<Option<SettingsWindow>>,
    studio: studio::Canvas,
    state: RefCell<State>,
    loader: Loader,
    painter: Painter,
    hover_timer: Timer,
    leave_timer: Timer,
    housekeeping: Timer,
    panel_open: Cell<bool>,
    boxes: RefCell<Vec<desk::DeskBox>>,
    /// Entries shown in the boxes; a tile's id is its index here.
    board_items: RefCell<Vec<desk::DeskEntry>>,
}

thread_local! {
    static APP: RefCell<Option<Rc<App>>> = const { RefCell::new(None) };
}

/// Runs `f` with the controller. Used by callbacks and by worker threads
/// (through `invoke_from_event_loop`).
fn with_app(f: impl FnOnce(&Rc<App>)) {
    let app = APP.with(|a| a.borrow().clone());
    if let Some(app) = app {
        f(&app);
    }
}

/// Returns `Some(delete_data)` when the person asked to remove VYRON.
pub fn run(dir: &Path) -> Result<Option<bool>, String> {
    let e = |x: slint::PlatformError| x.to_string();
    let db = Database::open(&dir.join("vyron.db"))
        .map_err(|x| format!("The settings database could not be opened: {x}"))?;
    let settings = db.settings().map_err(|x| x.to_string())?;
    let loader = Loader::start(dir.join("cache"), |request, pixels| {
        let _ = slint::invoke_from_event_loop(move || with_app(|a| a.icon_ready(request, pixels)));
    });
    let app = Rc::new(App {
        dock: DockWindow::new().map_err(e)?,
        panel: PanelWindow::new().map_err(e)?,
        settings_window: RefCell::new(None),
        studio: Default::default(),
        state: RefCell::new(State { collapsed: settings.auto_hide, settings, scale: 1.0, ..State::default() }),
        db,
        dir: dir.to_owned(),
        loader,
        painter: Painter::start(|job, picture| {
            let _ = slint::invoke_from_event_loop(move || with_app(|a| a.wallpaper_ready(job, picture)));
        }),
        hover_timer: Timer::default(),
        leave_timer: Timer::default(),
        housekeeping: Timer::default(),
        panel_open: Cell::new(false),
        boxes: RefCell::new(Vec::new()),
        board_items: RefCell::new(Vec::new()),
    });
    APP.with(|a| *a.borrow_mut() = Some(app.clone()));
    app.connect();
    app.paint_all();
    app.run_schedule();
    app.refresh_dock();
    app.dock.show().map_err(e)?;
    #[cfg(unix)]
    quit_on_signals();
    if app.state.borrow().settings.desktop_hidden {
        app.set_desktop_hidden(true);
    }
    // The window and its monitor exist only once the event loop is running.
    Timer::single_shot(Duration::from_millis(30), || {
        with_app(|a| {
            a.layout_dock();
            a.refresh_board(true);
            a.discover();
        })
    });
    app.housekeeping.start(TimerMode::Repeated, Duration::from_secs(4), || with_app(|a| a.housekeeping_tick()));
    let result = slint::run_event_loop_until_quit().map_err(e);
    // Never leave an empty desktop behind without the dock. The preference stays.
    restore_icons(&app.db);
    APP.with(|a| *a.borrow_mut() = None);
    let remove = app.state.borrow().remove;
    result.map(|()| remove)
}

impl App {
    fn connect(self: &Rc<Self>) {
        // Closing the dock (Alt+F4) must quit properly, or the process would live
        // on unseen with the desktop still hidden.
        self.dock.window().on_close_requested(|| {
            let _ = slint::quit_event_loop();
            slint::CloseRequestResponse::KeepWindowShown
        });
        self.panel.window().on_close_requested(|| {
            with_app(|a| a.close_panel());
            slint::CloseRequestResponse::KeepWindowShown
        });
        self.dock.on_entry_hovered(|id| with_app(|a| a.hover(id as i64)));
        self.dock.on_entry_left(|_| with_app(|a| a.hover_timer.stop()));
        self.dock.on_entry_clicked(|id| {
            with_app(|a| {
                a.hover_timer.stop();
                if a.panel_open.get() && a.state.borrow().active == Some(id as i64) {
                    a.close_panel();
                } else {
                    a.open_panel(id as i64);
                }
            })
        });
        self.dock.on_settings_clicked(|| with_app(|a| a.open_settings(0)));
        self.dock.on_studio_clicked(|| with_app(|a| a.open_studio()));
        self.dock.on_reveal(|| with_app(|a| a.set_collapsed(false)));
        self.dock.on_lock_clicked(|| {
            with_app(|a| {
                a.close_panel();
                a.update_settings(|s| s.locked = !s.locked);
            })
        });
        self.dock.on_autohide_clicked(|| {
            with_app(|a| {
                a.close_panel();
                a.update_settings(|s| s.auto_hide = !s.auto_hide);
                // Stays open while the pointer is on it, then hides.
                a.set_collapsed(false);
            })
        });
        self.dock.on_desktop_clicked(|| {
            with_app(|a| {
                let hide = !a.state.borrow().settings.desktop_hidden;
                a.close_panel();
                a.set_desktop_hidden(hide);
            })
        });
        self.dock.on_drag_start(|| with_app(|a| a.drag_start()));
        self.dock.on_drag_move(|| with_app(|a| a.drag_move()));
        self.dock.on_drag_end(|| with_app(|a| a.drag_end()));
        self.panel.on_launch(|id| with_app(|a| a.launch(id as i64)));
        self.panel.on_menu_open(|id| with_app(|a| a.open_menu(id as i64)));
        self.panel.on_menu_action(|k| with_app(|a| a.menu_action(&k)));
        self.panel.on_move_to(|c| with_app(|a| a.move_to(c as i64)));
        self.panel.on_select_mode(|| with_app(|a| a.toggle_select_mode()));
        self.panel.on_toggle_select(|id| with_app(|a| a.toggle_select(id as i64)));
        self.panel.on_move_selected(|| with_app(|a| a.choose_for_selection()));
        self.panel.on_remove_selected(|| with_app(|a| a.remove_selected()));
        self.panel.on_pin_clicked(|| with_app(|a| a.toggle_pinned()));
        self.panel.on_drag_begin(|id| with_app(|a| a.entry_drag_begin(id as i64)));
        self.panel.on_drag_update(|| with_app(|a| a.entry_drag_update()));
        self.panel.on_drag_drop(|| with_app(|a| a.entry_drag_drop()));
        self.panel.on_drag_cancel(|| with_app(|a| a.entry_drag_cancel()));
        self.panel.on_confirm(|yes| with_app(|a| a.confirm_uninstall(yes)));
        self.panel.on_layout_clicked(|| with_app(|a| a.cycle_layout()));
        self.panel.on_add_clicked(|| {
            with_app(|a| {
                let id = a.state.borrow().active;
                a.close_panel();
                a.open_settings(3);
                if let Some(id) = id {
                    a.select_category(id);
                }
            })
        });
        self.panel.on_refresh_clicked(|| with_app(|a| a.refresh_active()));
        self.panel.on_sort_clicked(|| with_app(|a| a.cycle_sort()));
    }

    // ------------------------------------------------------------ dock

    fn categories(&self) -> Vec<Category> {
        self.db.categories().unwrap_or_default()
    }

    fn refresh_dock(&self) {
        let lang = self.state.borrow().settings.language.clone();
        let entries: Vec<DockEntry> = self
            .categories()
            .iter()
            .filter(|c| c.visible)
            .map(|c| DockEntry {
                id: c.id as i32,
                name: display_name(c, &lang).into(),
                icon: category_icon(&c.icon),
                color: parse_color(&c.color),
                tintable: builtin_icon(&c.icon).is_some(),
            })
            .collect();
        self.dock.set_entries(model(entries));
        i18n::select(&lang);
    }

    /// Finds the chosen monitor's work area and places the dock at its bottom.
    fn layout_dock(&self) {
        let wanted = self.state.borrow().settings.monitor as usize;
        let saved = self.state.borrow().settings.position;
        let found = self.dock.window().with_winit_window(|w| {
            let rect = |m: &slint::winit_030::winit::monitor::MonitorHandle| {
                let (p, s) = (m.position(), m.size());
                Rect { x: p.x, y: p.y, w: s.width as i32, h: s.height as i32 }
            };
            let monitors: Vec<_> = w.available_monitors().collect();
            // A dragged dock stays on the monitor it was dropped on.
            let m = saved
                .and_then(|(x, y)| monitors.iter().find(|m| rect(m).contains(x, y)).cloned())
                .or_else(|| monitors.get(wanted).cloned())
                .or_else(|| w.primary_monitor())
                .or_else(|| monitors.first().cloned())?;
            Some((rect(&m), w.scale_factor() as f32))
        });
        let ids: Vec<i64> = self.categories().iter().filter(|c| c.visible).map(|c| c.id).collect();
        let entries = ids.len() as i32;
        let mut st = self.state.borrow_mut();
        if let Some(Some((monitor, scale))) = found {
            st.monitor = monitor;
            st.scale = scale;
        }
        if st.monitor.w == 0 {
            st.monitor = Rect { x: 0, y: 0, w: 1280, h: 720 };
        }
        st.work = platform::work_area(st.monitor);
        let s = st.settings.clone();
        let (scale, work) = (st.scale, st.work);
        // Categories, plus desktop, auto-hide, lock, settings and studio buttons, plus the move handle.
        let count = entries + 5 + i32::from(!s.locked);
        let available = (if s.vertical { work.h } else { work.w }) as f32 / scale - 16.0;
        let labels = s.dock_labels && !s.vertical;
        let wanted_cell = (s.icon_size + 16 + s.spacing).max(if labels { 58 + s.spacing } else { 0 });
        let cell = (wanted_cell as f32).min((available - 10.0) / count as f32).max(20.0);
        let length = count as f32 * cell + 10.0;
        let thickness = (s.icon_size + 26 + s.dock_padding + if labels { 14 } else { 0 }) as f32;
        let thin = if st.collapsed { 4.0 } else { thickness };
        let (width, height) = if s.vertical { (thin, length) } else { (length, thin) };

        let (w, h) = ((width * scale).round() as i32, (height * scale).round() as i32);
        let margin = (8.0 * scale) as i32;
        let gap = (s.bottom_gap as f32 * scale) as i32;
        let full = (thickness * scale).round() as i32;
        // Where the expanded dock belongs.
        let (full_w, full_h) = if s.vertical { (full, h) } else { (w, full) };
        let (mut x, mut y) = match s.position {
            Some(p) => p,
            None if s.vertical => {
                let x = if s.align == 2 { work.x + work.w - full_w - margin } else { work.x + margin };
                (x, work.y + (work.h - full_h) / 2)
            }
            None => {
                let x = match s.align {
                    0 => work.x + margin,
                    2 => work.x + work.w - full_w - margin,
                    _ => work.x + (work.w - full_w) / 2,
                };
                (x, work.y + work.h - full_h - gap)
            }
        };
        x = x.clamp(work.x, (work.x + work.w - full_w).max(work.x));
        y = y.clamp(work.y, (work.y + work.h - full_h).max(work.y));
        // The auto-hide strip sits on the side nearest to a screen edge.
        if st.collapsed {
            if s.vertical {
                if x + full_w / 2 > work.x + work.w / 2 {
                    x += full_w - w;
                }
            } else if y + full_h / 2 > work.y + work.h / 2 {
                y += full_h - h;
            }
        }
        let rect = Rect { x, y, w, h };
        st.dock_rect = rect;
        st.cell_px = cell * scale;
        st.dock_ids = ids;
        let collapsed = st.collapsed;
        drop(st);

        self.dock.set_icon_size(s.icon_size as f32);
        self.dock.set_cell(cell);
        self.dock.set_thickness(thickness);
        self.dock.set_vertical(s.vertical);
        self.dock.set_locked(s.locked);
        self.dock.set_desktop_hidden(s.desktop_hidden);
        self.dock.set_auto_hide(s.auto_hide);
        self.dock.set_win_width(width);
        self.dock.set_win_height(height);
        self.dock.set_collapsed(collapsed);
        self.dock.set_labels(labels);
        self.dock.window().set_position(slint::PhysicalPosition::new(rect.x, rect.y));
        self.apply_dock_wallpaper();
        self.style(false);
    }

    /// Native window attributes are applied after the window has taken its new size.
    fn style(&self, panel: bool) {
        Timer::single_shot(Duration::from_millis(15), move || {
            with_app(|a| {
                let (rect, scale, opacity, collapsed) = {
                    let st = a.state.borrow();
                    let r = if panel { st.panel_rect } else { st.dock_rect };
                    (r, st.scale, (st.settings.opacity * 255 / 100) as u8, st.collapsed)
                };
                let window = if panel { a.panel.window() } else { a.dock.window() };
                window.set_position(slint::PhysicalPosition::new(rect.x, rect.y));
                let radius = if !panel && collapsed { 0 } else { (a.state.borrow().settings.radius as f32 * scale) as i32 };
                if let Some(handle) = window.with_winit_window(native_handle).flatten() {
                    platform::style_window(handle, rect.w, rect.h, radius, opacity, false);
                }
            })
        });
    }

    fn set_collapsed(&self, collapsed: bool) {
        let changed = {
            let mut st = self.state.borrow_mut();
            let value = collapsed && st.settings.auto_hide;
            let changed = st.collapsed != value;
            st.collapsed = value;
            st.outside_since = None;
            changed
        };
        if changed {
            self.layout_dock();
        }
        if !collapsed && self.state.borrow().settings.auto_hide {
            self.watch_pointer();
        }
    }

    // ------------------------------------------------------------ moving and desktop

    fn update_settings(&self, change: impl FnOnce(&mut Settings)) {
        let s = {
            let mut st = self.state.borrow_mut();
            change(&mut st.settings);
            st.settings.clone()
        };
        if let Err(e) = self.db.save_settings(&s) {
            eprintln!("VYRON: {e}");
        }
        self.layout_dock();
        self.sync_settings_window();
    }

    fn drag_start(&self) {
        self.close_panel();
        let cursor = platform::cursor_position();
        let mut st = self.state.borrow_mut();
        if !st.settings.locked {
            st.drag = cursor.map(|c| (c, (st.dock_rect.x, st.dock_rect.y)));
        }
    }

    fn drag_move(&self) {
        let Some((cx, cy)) = platform::cursor_position() else { return };
        let (x, y) = {
            let mut st = self.state.borrow_mut();
            let Some((start, origin)) = st.drag else { return };
            st.dock_rect.x = origin.0 + cx - start.0;
            st.dock_rect.y = origin.1 + cy - start.1;
            (st.dock_rect.x, st.dock_rect.y)
        };
        self.dock.window().set_position(slint::PhysicalPosition::new(x, y));
    }

    fn drag_end(&self) {
        let moved = {
            let mut st = self.state.borrow_mut();
            let r = st.dock_rect;
            st.drag.take().filter(|(_, o)| *o != (r.x, r.y)).map(|_| (r.x, r.y))
        };
        if let Some(position) = moved {
            self.update_settings(|s| s.position = Some(position));
        }
    }

    /// Hides or restores the desktop icons. Files are never touched.
    fn set_desktop_hidden(&self, hide: bool) {
        let error = if hide {
            let stored = self.db.value(RESTORE_KEY).ok().flatten().filter(|t| !t.is_empty());
            match platform::hide_desktop_icons() {
                Ok(token) => {
                    // Keep the first token: it describes the state before VYRON.
                    // ...unless it belongs to another desktop environment.
                    let method = |t: &str| t.split(':').next().unwrap_or_default().to_owned();
                    if stored.as_deref().is_none_or(|old| method(old) != method(&token)) {
                        let _ = self.db.set_value(RESTORE_KEY, &token);
                    }
                    None
                }
                // Already hidden by an earlier run that did not exit cleanly.
                Err(e) => stored.is_none().then_some(e),
            }
        } else {
            restore_icons(&self.db)
        };
        let ok = error.is_none();
        self.update_settings(|s| s.desktop_hidden = hide && ok);
        self.refresh_board(true);
        let desktop = self.db.category_by_key("desktop").ok().flatten();
        if let Some(id) = desktop {
            self.scan_desktop();
            // Without the boxes, open the desktop category to show where things went.
            if error.is_some() || (hide && !self.state.borrow().settings.board) {
                self.open_panel(id);
            }
        }
        if let Some(e) = error {
            self.show_message(e);
        }
    }

    /// Only the top level of the desktop folders, so it is fast enough to run on open.
    fn scan_desktop(&self) {
        let Ok(Some(id)) = self.db.category_by_key("desktop") else { return };
        #[allow(unused_mut)]
        let folders = platform::desktop_folders();
        let complete = !folders.is_empty() && files::all_readable(&folders);
        #[allow(unused_mut)] // extended on Windows only
        let mut found = files::desktop_entries(&folders);
        #[cfg(windows)]
        found.extend(launch::SHELL_PLACES.iter().map(|(n, u)| Found::new(*n, *u, ItemKind::Url)));
        if let Err(e) = self.db.sync_found(id, "scan", &found, complete) {
            eprintln!("VYRON: {e}");
        }
    }

    // ------------------------------------------------------------ hover

    fn hover(&self, id: i64) {
        // While entries are dragged the dock icons are drop targets, not tabs.
        if !self.state.borrow().dragging.is_empty() {
            return;
        }
        let s = self.state.borrow().settings.clone();
        if s.click_to_open && !self.panel_open.get() {
            return;
        }
        // Switching between open categories is immediate; opening waits for the delay.
        let delay = if self.panel_open.get() { 40 } else { s.hover_delay_ms as u64 };
        self.hover_timer.start(TimerMode::SingleShot, Duration::from_millis(delay), move || {
            with_app(|a| a.open_panel(id))
        });
    }

    fn open_panel(&self, id: i64) {
        {
            let mut st = self.state.borrow_mut();
            if self.panel_open.get() && st.active == Some(id) {
                return;
            }
            st.active = Some(id);
            st.message.clear();
            st.selecting = false;
            st.selected.clear();
            st.uninstall = None;
            st.uninstall_request += 1;
            st.dragging.clear();
            st.drop_target = None;
        }
        self.panel.set_confirm_title(SharedString::new());
        self.panel.set_menu_id(-1);
        self.panel.set_hint(SharedString::new());
        self.dock.set_active(id as i32);
        let key = self.categories().into_iter().find(|c| c.id == id).map(|c| c.key).unwrap_or_default();
        if key == "desktop" {
            self.scan_desktop();
        }
        if files::FILE_CATEGORIES.contains(&key.as_str()) && !self.state.borrow().scanned.contains(&key) {
            self.scan_library(&key);
        }
        self.fill_panel();
        if !self.panel_open.replace(true) {
            if let Err(e) = self.panel.show() {
                eprintln!("VYRON: cannot show panel: {e}");
            }
        }
        self.style(true);
        self.watch_pointer();
    }

    fn close_panel(&self) {
        self.hover_timer.stop();
        if self.panel_open.replace(false) {
            let _ = self.panel.hide();
        }
        self.dock.set_active(-1);
        self.panel.set_menu_id(-1);
        self.panel.set_confirm_title(SharedString::new());
        let mut st = self.state.borrow_mut();
        st.active = None;
        st.items.clear();
        st.selecting = false;
        st.selected.clear();
        st.dragging.clear();
        st.uninstall = None;
        st.uninstall_request += 1;
    }

    /// Runs only while a panel or an auto-hide dock is open, then stops itself.
    fn watch_pointer(&self) {
        if !self.leave_timer.running() {
            self.state.borrow_mut().outside_since = None;
            self.leave_timer
                .start(TimerMode::Repeated, Duration::from_millis(80), || with_app(|a| a.check_pointer()));
        }
    }

    fn check_pointer(&self) {
        let open = self.panel_open.get();
        // Stay open while entries are dragged, a question waits, or a selection exists.
        let busy = {
            let st = self.state.borrow();
            st.drag.is_some() || !st.dragging.is_empty() || st.uninstall.is_some() || !st.selected.is_empty()
        };
        if busy {
            return;
        }
        let (inside, delay, auto_hide, collapsed) = {
            let st = self.state.borrow();
            let inside = platform::cursor_position().is_none_or(|(x, y)| {
                let d = st.dock_rect;
                let p = st.panel_rect;
                let strip = platform::bridge(d, p, st.settings.vertical);
                d.contains(x, y) || (open && (p.contains(x, y) || strip.contains(x, y)))
            });
            (inside, st.settings.hide_delay_ms as u128, st.settings.auto_hide, st.collapsed)
        };
        let mut st = self.state.borrow_mut();
        if inside {
            st.outside_since = None;
            return;
        }
        let since = *st.outside_since.get_or_insert_with(Instant::now);
        if since.elapsed().as_millis() < delay {
            return;
        }
        drop(st);
        self.close_panel();
        self.leave_timer.stop();
        if auto_hide && !collapsed {
            self.set_collapsed(true);
        }
    }

    fn housekeeping_tick(&self) {
        self.run_schedule();
        let (monitor, old, was_hidden) = {
            let st = self.state.borrow();
            (st.monitor, st.work, st.hidden_for_fullscreen)
        };
        // `--restore-desktop` may have been run while we are running.
        if self.state.borrow().settings.desktop_hidden && self.db.settings().is_ok_and(|s| !s.desktop_hidden) {
            self.state.borrow_mut().settings.desktop_hidden = false;
            self.layout_dock();
        }
        #[cfg(windows)]
        if self.state.borrow().settings.desktop_hidden {
            let _ = platform::hide_desktop_icons(); // Explorer may have restarted
        }
        self.refresh_board(false);
        let full = platform::fullscreen_active();
        if full != was_hidden {
            self.state.borrow_mut().hidden_for_fullscreen = full;
            if full {
                self.close_panel();
                let _ = self.dock.hide();
            } else {
                let _ = self.dock.show();
                self.layout_dock();
            }
        } else if !full && platform::work_area(monitor) != old {
            self.layout_dock(); // taskbar moved, resolution or scaling changed
        }
    }

    // ------------------------------------------------------------ panel content

    fn fill_panel(&self) {
        // Rebuilding the tiles would cancel a drag in progress.
        if !self.state.borrow().dragging.is_empty() {
            return;
        }
        let Some(id) = self.state.borrow().active else { return };
        let Some(cat) = self.categories().into_iter().find(|c| c.id == id) else { return };
        let items = self.db.items(id, &cat.sort).unwrap_or_default();
        let lang = self.state.borrow().settings.language.clone();
        let web = tr(&lang, "WEB");

        let mut wanted = Vec::new();
        let mut tiles = Vec::with_capacity(items.len());
        {
            let st = self.state.borrow();
            let large = st.settings.layouts.get(&id.to_string()).copied() == Some(3)
                || (st.settings.adapt == 2 && !st.settings.layouts.contains_key(&id.to_string()) && ["images", "video"].contains(&cat.key.as_str()));
            for item in &items {
                let mut request = request_for(item);
                if large {
                    request.size = 128;
                }
                let icon = st.icons.get(&request).cloned();
                // Network paths are only touched when the person clicks them.
                if icon.is_none() && item.kind != ItemKind::Url && !is_remote_path(&item.target) {
                    wanted.push(request);
                }
                let icon = icon.flatten();
                let letter = if item.kind == ItemKind::File {
                    files::extension_of(&item.target).to_uppercase().chars().take(4).collect()
                } else {
                    item.name.chars().next().map(|c| c.to_uppercase().to_string()).unwrap_or_default()
                };
                let detail = if item.detail.is_empty() {
                    format!("{}  —  {}", item.name, item.target)
                } else {
                    format!("{}  —  {}  —  {}", item.name, item.detail, item.target)
                };
                tiles.push(Tile {
                    id: item.id as i32,
                    name: clean_label(&item.name).into(),
                    detail: clean_label(&detail).into(),
                    badge: if cat.key == "ai" && item.kind == ItemKind::Url { web.as_str().into() } else { SharedString::new() },
                    letter: SharedString::from(letter as String),
                    has_icon: icon.is_some(),
                    icon: icon.unwrap_or_default(),
                    favorite: item.favorite,
                    selected: st.selected.contains(&item.id),
                });
            }
        }

        let count = tiles.len();
        let (arrangement, columns, rows_shown, density, work_h, scale) = {
            let st = self.state.borrow();
            let s = &st.settings;
            let arrangement = s.layouts.get(&id.to_string()).copied().unwrap_or_else(|| {
                if s.adapt < 2 {
                    0
                } else if ["images", "video"].contains(&cat.key.as_str()) {
                    3
                } else if count > 30 {
                    2
                } else if cat.key == "tools" {
                    1
                } else {
                    0
                }
            });
            (arrangement, s.columns as usize, s.rows as usize, s.density, st.work.h, st.scale.max(0.5))
        };
        // (width, height, picture size) of one entry, then the density step.
        let (cw, ch, art) = [(92, 78, 38), (230, 38, 26), (56, 50, 32), (140, 128, 92)][arrangement as usize];
        let step = [-6, 0, 10][density as usize];
        let (cw, ch) = (cw + step, ch + step / if arrangement == 1 { 2 } else { 1 });
        let columns = match arrangement {
            1 => (columns / 2).max(2),
            2 => columns + 3,
            3 => columns.min(5).saturating_sub(1).max(2),
            _ => columns,
        };
        // Balanced and Adaptive shrink around little content.
        let columns = if self.state.borrow().settings.adapt == 0 { columns } else { columns.min(count.max(1)) };
        let rows: Vec<TileRow> = tiles.chunks(columns).map(|c| TileRow { tiles: model(c.to_vec()) }).collect();
        let fit = (((work_h as f32 / scale) as i32 - 190) / ch).max(1) as usize;
        let visible_rows = rows.len().clamp(1, rows_shown.min(fit)) as f32;
        // The header needs room for its buttons.
        let width = (columns as i32 * cw + 22).max(500) as f32;
        let height = 24.0 + 15.0 + 12.0 + 20.0 + visible_rows * ch as f32;

        self.panel.set_arrangement(arrangement);
        self.panel.set_cell_w(cw as f32);
        self.panel.set_cell_h(ch as f32);
        self.panel.set_art(art as f32);
        let names = ["Grid", "List", "Compact", "Gallery"];
        self.panel.set_layout_label(tr(&lang, names[arrangement as usize]).into());
        self.panel.set_heading(display_name(&cat, &lang).into());
        self.panel.set_tint(parse_color(&cat.color));
        self.panel.set_pinned(self.state.borrow().settings.pinned_boxes.contains(&cat.id));
        self.panel.set_count(count as i32);
        self.panel.set_rows(model(rows));
        self.panel.set_can_refresh(files::FILE_CATEGORIES.contains(&cat.key.as_str()) || ["apps", "games", "ai", "desktop"].contains(&cat.key.as_str()));
        self.panel.set_busy(self.state.borrow().scanning.contains(&cat.key));
        self.panel.set_sort_label(
            tr(&lang, match cat.sort.as_str() {
                "recent" => "Recent",
                "date" => "Date",
                "custom" => "My order",
                _ => "A–Z",
            })
            .into(),
        );
        self.panel.set_message(self.state.borrow().message.as_str().into());
        self.panel.set_win_width(width);
        let (selecting, selected) = {
            let st = self.state.borrow();
            (st.selecting, st.selected.len())
        };
        self.panel.set_selecting(selecting);
        self.panel.set_selected_count(selected as i32);
        let height = if selecting { height + 30.0 } else { height };
        // Menus and questions need more room than a single row of tiles.
        let overlay = self.panel.get_menu_id() >= 0 || self.state.borrow().uninstall.is_some();
        let height = if overlay { height.max(380.0) } else { height };
        self.panel.set_win_height(height);
        let picture_scale = self.state.borrow().scale;
        let picture = self.wallpaper("panel", (width * picture_scale).round() as i32, (height * picture_scale).round() as i32);
        self.panel.set_has_wallpaper(picture.is_some());
        self.panel.set_wallpaper(picture.unwrap_or_default());

        {
            let mut st = self.state.borrow_mut();
            st.items = items;
            let scale = st.scale;
            let (w, h) = ((width * scale).round() as i32, (height * scale).round() as i32);
            st.panel_rect = platform::place_panel(st.dock_rect, w, h, st.work, st.settings.vertical, (6.0 * scale) as i32);
            let p = st.panel_rect;
            self.panel.window().set_position(slint::PhysicalPosition::new(p.x, p.y));
        }
        // Lazy: only the category being looked at asks for its icons.
        for request in wanted.into_iter().take(400) {
            if self.state.borrow_mut().pending.insert(request.clone()) {
                self.loader.request(request);
            }
        }
    }

    fn icon_ready(&self, request: Request, pixels: Option<Pixels>) {
        let used = {
            let mut st = self.state.borrow_mut();
            st.pending.remove(&request);
            // Bound the in-memory cache; the disk cache makes reloading cheap.
            // Never evict what is on screen, or it would be requested again for ever.
            if st.icons.len() > files::MAX_FILES + 1000 {
                let shown: HashSet<Request> = st.items.iter().map(request_for).collect();
                st.icons.retain(|k, _| shown.contains(k));
            }
            st.icons.insert(request.clone(), pixels.as_ref().map(to_image));
            st.items.iter().any(|i| request_for(i) == request)
        };
        if self.board_items.borrow().iter().any(|e| board_request(&e.found) == request) && self.state.borrow().pending.is_empty() {
            self.refresh_board(true);
        }
        self.studio_icon_ready();
        if used && self.panel_open.get() && self.state.borrow().pending.len().is_multiple_of(24) {
            self.fill_panel();
            self.style(true);
        }
    }

    // ------------------------------------------------------------ actions

    fn show_message(&self, text: String) {
        self.state.borrow_mut().message = text;
        if self.panel_open.get() {
            self.fill_panel();
            self.style(true);
        }
    }

    fn launch(&self, id: i64) {
        let Some(item) = self.state.borrow().items.iter().find(|i| i.id == id).cloned() else { return };
        if let Err(e) = launch::validate(&item.target, item.kind) {
            return self.show_message(e);
        }
        let _ = self.db.mark_used(item.id, now());
        self.close_panel();
        // Some shell handlers take seconds to start; never block the interface.
        std::thread::spawn(move || {
            if let Err(e) = launch::open(&item) {
                let _ = slint::invoke_from_event_loop(move || {
                    with_app(|a| {
                        a.open_panel(item.category_id);
                        a.show_message(e);
                    })
                });
            }
        });
    }

    fn open_menu(&self, id: i64) {
        let Some(item) = self.state.borrow().items.iter().find(|i| i.id == id).cloned() else { return };
        self.panel.set_menu_title(clean_label(&item.name).into());
        self.panel.set_menu_favorite(item.favorite);
        let lang = self.state.borrow().settings.language.clone();
        let targets = self
            .categories()
            .iter()
            .filter(|c| c.id != item.category_id)
            .map(|c| Target { id: c.id as i32, name: display_name(c, &lang).into() })
            .collect();
        self.panel.set_targets(model(targets));
        self.panel.set_choosing(false);
        let key = self.categories().into_iter().find(|c| c.id == item.category_id).map(|c| c.key).unwrap_or_default();
        let program = item.kind == ItemKind::App || item.target.starts_with("steam://rungameid/");
        self.panel.set_menu_can_uninstall(program && key != "tools");
        self.panel.set_menu_id(id as i32);
        self.fill_panel();
        self.style(true);
    }

    fn menu_action(&self, action: &str) {
        let id = self.panel.get_menu_id() as i64;
        self.panel.set_menu_id(-1);
        let Some(item) = self.state.borrow().items.iter().find(|i| i.id == id).cloned() else { return };
        let result = match action {
            "open" => return self.launch(id),
            "uninstall" => return self.ask_uninstall(item),
            "location" => launch::reveal(&item),
            "earlier" | "later" => {
                let delta = if action == "earlier" { -1 } else { 1 };
                let sort = self.categories().into_iter().find(|c| c.id == item.category_id).map(|c| c.sort).unwrap_or_default();
                self.db.shift_item(item.category_id, &sort, id, delta).map_err(|e| e.to_string())
            }
            "favorite" => self.db.toggle_favorite(id).map_err(|e| e.to_string()),
            "remove" => {
                self.state.borrow_mut().selected.retain(|&s| s != id);
                self.db.remove_item(id).map_err(|e| e.to_string())
            }
            _ => Ok(()),
        };
        self.state.borrow_mut().message = result.err().unwrap_or_default();
        self.fill_panel();
        self.style(true);
    }

    /// `menu-id` 0 means the menu is acting on the whole selection.
    fn move_to(&self, category: i64) {
        let id = self.panel.get_menu_id() as i64;
        self.panel.set_menu_id(-1);
        let ids = if id == 0 { self.selection() } else { vec![id] };
        self.move_entries(&ids, category);
    }

    fn selection(&self) -> Vec<i64> {
        let st = self.state.borrow();
        st.items.iter().map(|i| i.id).filter(|id| st.selected.contains(id)).collect()
    }

    fn move_entries(&self, ids: &[i64], category: i64) {
        let result = ids.iter().try_for_each(|&id| self.db.move_item(id, category));
        let lang = self.state.borrow().settings.language.clone();
        let name = self.categories().into_iter().find(|c| c.id == category).map(|c| display_name(&c, &lang));
        {
            let mut st = self.state.borrow_mut();
            st.selected.clear();
            st.selecting = false;
            st.message = result.err().map(|e| e.to_string()).unwrap_or_default();
        }
        if let Some(name) = name {
            let done = tr(&lang, "Moved to");
            self.panel.set_hint(format!("{done}: {name} ({})", ids.len()).into());
        }
        self.refresh_board(false);
        self.fill_panel();
        self.style(true);
    }

    fn toggle_select_mode(&self) {
        {
            let mut st = self.state.borrow_mut();
            st.selecting = !st.selecting;
            st.selected.clear();
        }
        self.fill_panel();
        self.style(true);
    }

    fn toggle_select(&self, id: i64) {
        {
            let mut st = self.state.borrow_mut();
            if !st.selected.remove(&id) {
                st.selected.insert(id);
            }
        }
        self.fill_panel();
        self.style(true);
    }

    fn choose_for_selection(&self) {
        let Some(active) = self.state.borrow().active else { return };
        if self.state.borrow().selected.is_empty() {
            return;
        }
        let lang = self.state.borrow().settings.language.clone();
        let targets = self
            .categories()
            .iter()
            .filter(|c| c.id != active)
            .map(|c| Target { id: c.id as i32, name: display_name(c, &lang).into() })
            .collect();
        self.panel.set_targets(model(targets));
        self.panel.set_choosing(true);
        self.panel.set_menu_id(0);
        self.fill_panel();
        self.style(true);
    }

    fn remove_selected(&self) {
        let ids = self.selection();
        let result = ids.iter().try_for_each(|&id| self.db.remove_item(id));
        {
            let mut st = self.state.borrow_mut();
            st.selected.clear();
            st.selecting = false;
            st.message = result.err().map(|e| e.to_string()).unwrap_or_default();
        }
        self.fill_panel();
        self.style(true);
    }

    // ------------------------------------------------------------ drag and drop

    /// Dragging a selected entry takes the whole selection with it.
    fn entry_drag_begin(&self, id: i64) {
        let ids = if self.state.borrow().selected.contains(&id) { self.selection() } else { vec![id] };
        let lang = self.state.borrow().settings.language.clone();
        let text = tr(&lang, "Drop on a category icon in the dock");
        self.panel.set_hint(format!("{text} ({})", ids.len()).into());
        self.hover_timer.stop();
        self.state.borrow_mut().dragging = ids;
    }

    /// The category whose dock button is under the pointer.
    fn category_under_pointer(&self) -> Option<i64> {
        let (x, y) = platform::cursor_position()?;
        let st = self.state.borrow();
        let d = st.dock_rect;
        if !d.contains(x, y) || st.cell_px <= 0.0 {
            return None;
        }
        let along = if st.settings.vertical { y - d.y } else { x - d.x } as f32 - 5.0 * st.scale;
        let slot = (along / st.cell_px).floor() as i64 - i64::from(!st.settings.locked);
        usize::try_from(slot).ok().and_then(|i| st.dock_ids.get(i)).copied()
    }

    fn entry_drag_update(&self) {
        if self.state.borrow().dragging.is_empty() {
            return;
        }
        let target = self.category_under_pointer().filter(|t| Some(*t) != self.state.borrow().active);
        let changed = std::mem::replace(&mut self.state.borrow_mut().drop_target, target) != target;
        if changed {
            let shown = target.or(self.state.borrow().active);
            self.dock.set_active(shown.map_or(-1, |i| i as i32));
        }
    }

    /// The system took the pointer away: nothing moves.
    fn entry_drag_cancel(&self) {
        let active = {
            let mut st = self.state.borrow_mut();
            st.dragging.clear();
            st.drop_target = None;
            st.active
        };
        self.dock.set_active(active.map_or(-1, |i| i as i32));
        self.panel.set_hint(SharedString::new());
    }

    fn entry_drag_drop(&self) {
        self.entry_drag_update();
        let (ids, target, active) = {
            let mut st = self.state.borrow_mut();
            (std::mem::take(&mut st.dragging), st.drop_target.take(), st.active)
        };
        self.dock.set_active(active.map_or(-1, |i| i as i32));
        self.panel.set_hint(SharedString::new());
        let Some(target) = target.or_else(|| self.pinned_box_under_pointer().filter(|t| Some(*t) != active)) else { return };
        // The tile that reported the release is rebuilt: do it after it returns.
        Timer::single_shot(Duration::ZERO, move || with_app(|a| a.move_entries(&ids, target)));
    }

    // ------------------------------------------------------------ uninstall

    /// Looking up the uninstaller can take a moment, so it runs on its own thread.
    fn ask_uninstall(&self, item: Item) {
        let lang = self.state.borrow().settings.language.clone();
        self.show_message(tr(&lang, "Looking for the uninstaller…"));
        let request = {
            let mut st = self.state.borrow_mut();
            st.uninstall_request += 1;
            st.uninstall_request
        };
        std::thread::spawn(move || {
            let found = uninstall::find(&item.name, &item.target);
            let _ = slint::invoke_from_event_loop(move || with_app(|a| a.uninstaller_found(request, item.category_id, found)));
        });
    }

    fn uninstaller_found(&self, request: u64, category: i64, found: Result<Uninstall, String>) {
        // The person has moved on; do not pop a question over something else.
        if !self.panel_open.get() || self.state.borrow().active != Some(category) || self.state.borrow().uninstall_request != request {
            return;
        }
        let lang = self.state.borrow().settings.language.clone();
        match found {
            Ok(u) => {
                let title = i18n::trf(&lang, "Uninstall \"{}\"?", &clean_label(&u.name));
                self.panel.set_confirm_title(title.into());
                self.panel.set_confirm_text(u.description(&lang).into());
                let mut st = self.state.borrow_mut();
                st.uninstall = Some(u);
                st.message.clear();
            }
            Err(e) => self.state.borrow_mut().message = e,
        }
        self.fill_panel();
        self.style(true);
    }

    fn confirm_uninstall(&self, yes: bool) {
        let pending = self.state.borrow_mut().uninstall.take();
        self.panel.set_confirm_title(SharedString::new());
        if let (true, Some(u)) = (yes, pending) {
            self.close_panel();
            std::thread::spawn(move || {
                let result = u.run();
                let _ = slint::invoke_from_event_loop(move || {
                    with_app(|a| {
                        if let Err(e) = result {
                            eprintln!("VYRON: uninstall: {e}");
                            rfd::MessageDialog::new().set_title("VYRON").set_description(e).show();
                        }
                        a.discover();
                    })
                });
            });
            return;
        }
        self.fill_panel();
        self.style(true);
    }

    fn cycle_sort(&self) {
        let Some(id) = self.state.borrow().active else { return };
        let Some(mut cat) = self.categories().into_iter().find(|c| c.id == id) else { return };
        cat.sort = match cat.sort.as_str() {
            "name" => "recent",
            "recent" => "date",
            "date" => "custom",
            _ => "name",
        }
        .into();
        let _ = self.db.update_category(&cat);
        self.fill_panel();
        self.style(true);
    }

    fn refresh_active(&self) {
        let Some(id) = self.state.borrow().active else { return };
        let Some(cat) = self.categories().into_iter().find(|c| c.id == id) else { return };
        if files::FILE_CATEGORIES.contains(&cat.key.as_str()) {
            self.scan_library(&cat.key);
        } else if cat.key == "desktop" {
            self.scan_desktop();
        } else {
            self.discover();
        }
        self.fill_panel();
        self.style(true);
    }

    // ------------------------------------------------------------ indexing

    fn library_roots(&self, key: &str) -> (Vec<PathBuf>, Vec<PathBuf>) {
        let folders = self.db.folders().unwrap_or_default();
        let pick = |excluded: bool| {
            folders
                .iter()
                .filter(|(k, _, x)| k == key && *x == excluded)
                .map(|(_, p, _)| PathBuf::from(p))
                .collect::<Vec<_>>()
        };
        (pick(false), pick(true))
    }

    /// The user's standard folders are added once; removing them is respected afterwards.
    fn ensure_default_folders(&self) {
        if self.db.value("default-folders").ok().flatten().is_some() {
            return;
        }
        for key in files::FILE_CATEGORIES {
            if let Some(dir) = platform::user_folder(key) {
                let _ = self.db.add_folder(key, &dir.to_string_lossy(), false);
            }
        }
        let _ = self.db.set_value("default-folders", "1");
    }

    fn scan_library(&self, key: &str) {
        self.ensure_default_folders();
        if !self.state.borrow_mut().scanning.insert(key.to_owned()) {
            return;
        }
        let (roots, excluded) = self.library_roots(key);
        let key = key.to_owned();
        std::thread::spawn(move || {
            let complete = files::all_readable(&roots);
            let mut found = files::scan(&roots, &excluded, files::extensions(&key));
            if key == "audio" {
                for f in found.iter_mut().take(600) {
                    let tags = std::panic::catch_unwind(|| files::audio_detail(&f.target)).ok().flatten();
                    if let Some(tags) = tags {
                        f.detail = tags;
                    }
                }
            }
            let _ = slint::invoke_from_event_loop(move || with_app(|a| a.library_ready(&key, found, complete)));
        });
    }

    fn library_ready(&self, key: &str, found: Vec<Found>, complete: bool) {
        {
            let mut st = self.state.borrow_mut();
            st.scanning.remove(key);
            st.scanned.insert(key.to_owned());
        }
        if let Ok(Some(id)) = self.db.category_by_key(key) {
            if let Err(e) = self.db.sync_found(id, "scan", &found, complete) {
                eprintln!("VYRON: {e}");
            }
            if self.state.borrow().active == Some(id) {
                self.fill_panel();
                self.style(true);
            }
        }
    }

    fn discover(&self) {
        if !self.state.borrow_mut().scanning.insert("apps".into()) {
            return;
        }
        std::thread::spawn(|| {
            let found = discovery::discover();
            let tools = discovery::system_tools();
            let _ = slint::invoke_from_event_loop(move || with_app(|a| a.discovery_ready(found, tools)));
        });
    }

    fn discovery_ready(&self, d: discovery::Discovered, tools: Vec<Found>) {
        self.state.borrow_mut().scanning.remove("apps");
        for (key, list) in [("apps", &d.apps), ("games", &d.games), ("ai", &d.ai), ("tools", &tools)] {
            if let Ok(Some(id)) = self.db.category_by_key(key) {
                if let Err(e) = self.db.sync_found(id, "auto", list, true) {
                    eprintln!("VYRON: {e}");
                }
            }
        }
        // Online AI shortcuts are offered once; removing them is permanent.
        if self.db.value("web-ai").ok().flatten().is_none() {
            if let Ok(Some(id)) = self.db.category_by_key("ai") {
                for f in discovery::web_ai() {
                    let _ = self.db.add_manual(id, &f);
                }
                let _ = self.db.set_value("web-ai", "1");
            }
        }
        if self.panel_open.get() {
            self.fill_panel();
            self.style(true);
        }
        self.settings_status("✓");
    }

    // ------------------------------------------------------------ settings window

    fn open_settings(&self, page: i32) {
        self.close_panel();
        if self.settings_window.borrow().is_none() {
            let w = match SettingsWindow::new() {
                Ok(w) => w,
                Err(e) => return eprintln!("VYRON: {e}"),
            };
            connect_settings(&w);
            Self::connect_look(&w);
            w.set_icon_names(model(ICON_NAMES.iter().map(|n| SharedString::from(*n)).collect()));
            w.set_icon_images(model(ICON_NAMES.iter().map(|n| category_icon(n)).collect()));
            w.set_palette(model(
                PALETTE.iter().map(|&v| parse_color(&format!("{v:06x}"))).collect(),
            ));
            w.set_data_path(self.dir.to_string_lossy().as_ref().into());
            w.set_version(env!("CARGO_PKG_VERSION").into());
            *self.settings_window.borrow_mut() = Some(w);
        }
        let was_open = self.settings_window.borrow().as_ref().is_some_and(|w| w.window().is_visible());
        if !was_open {
            let now = self.state.borrow().settings.clone();
            self.state.borrow_mut().undo = Some(now);
        }
        self.ensure_default_folders();
        self.sync_settings_window();
        if let Some(w) = self.settings_window.borrow().as_ref() {
            w.set_page(page);
            let _ = w.show();
            w.window().set_minimized(false);
        }
    }

    fn sync_settings_window(&self) {
        let borrow = self.settings_window.borrow();
        let Some(w) = borrow.as_ref() else { return };
        let s = self.state.borrow().settings.clone();
        i18n::select(&s.language);
        w.set_language_names(model(i18n::LANGUAGES.iter().map(|l| SharedString::from(l.1)).collect()));
        w.set_prefs(Prefs {
            auto_hide: s.auto_hide,
            click_to_open: s.click_to_open,
            animations: s.animations,
            hover_delay: s.hover_delay_ms,
            hide_delay: s.hide_delay_ms,
            icon_size: s.icon_size,
            spacing: s.spacing,
            align: s.align,
            bottom_gap: s.bottom_gap,
            monitor: s.monitor,
            opacity: s.opacity,
            language: i18n::LANGUAGES.iter().position(|l| l.0 == s.language).unwrap_or(0) as i32,
            autostart: platform::autostart_enabled(),
            vertical: s.vertical,
            locked: s.locked,
            desktop_hidden: s.desktop_hidden,
            board: s.board,
            theme: appearance::theme_index(&s.theme) as i32,
            radius: s.radius,
            density: s.density,
            dock_labels: s.dock_labels,
            dock_padding: s.dock_padding,
            anim_speed: s.anim_speed,
            low_effects: s.low_effects,
            high_contrast: s.high_contrast,
            adapt: s.adapt,
            columns: s.columns,
            rows: s.rows,
            schedule_mode: s.schedule_mode,
            day_theme: appearance::theme_index(&s.day_theme) as i32,
            night_theme: appearance::theme_index(&s.night_theme) as i32,
            day_hour: s.day_hour,
            night_hour: s.night_hour,
        });
        self.sync_look(w);
        let cats = self
            .categories()
            .iter()
            .map(|c| CatRow {
                id: c.id as i32,
                name: display_name(c, &s.language).into(),
                color: parse_color(&c.color),
                icon: category_icon(&c.icon),
                icon_key: c.icon.as_str().into(),
                visible: c.visible,
            })
            .collect();
        w.set_categories(model(cats));
        let folders = self
            .db
            .folders()
            .unwrap_or_default()
            .into_iter()
            .map(|(key, path, excluded)| FolderRow { key: key.into(), path: path.into(), excluded })
            .collect();
        w.set_folders(model(folders));
    }

    /// Fixed messages are translated here; others are shown as they are.
    fn settings_status(&self, text: &str) {
        let text = tr(&self.state.borrow().settings.language, text);
        if let Some(w) = self.settings_window.borrow().as_ref() {
            w.set_status(text.as_str().into());
        }
    }

    fn report<E: std::fmt::Display>(&self, result: Result<(), E>) {
        match result {
            Ok(()) => self.settings_status("✓"),
            Err(e) => self.settings_status(&e.to_string()),
        }
        self.refresh_dock();
        self.layout_dock();
        self.sync_settings_window();
    }

    fn apply_prefs(&self) {
        let Some(p) = self.settings_window.borrow().as_ref().map(|w| w.get_prefs()) else { return };
        let old = self.state.borrow().settings.clone();
        let s = Settings {
            vertical: p.vertical,
            locked: p.locked,
            // Turning the dock around invalidates a dragged position.
            // Choosing a position in the settings overrides a dragged one.
            position: old.position.filter(|_| old.vertical == p.vertical && old.align == p.align && old.bottom_gap == p.bottom_gap),
            desktop_hidden: old.desktop_hidden,
            board: p.board,
            auto_hide: p.auto_hide,
            click_to_open: p.click_to_open,
            animations: p.animations,
            hover_delay_ms: p.hover_delay,
            hide_delay_ms: p.hide_delay,
            icon_size: p.icon_size,
            spacing: p.spacing,
            align: p.align,
            bottom_gap: p.bottom_gap,
            monitor: p.monitor,
            opacity: p.opacity,
            language: i18n::LANGUAGES.get(p.language as usize).map_or_else(|| old.language.clone(), |l| l.0.into()),
            radius: p.radius,
            density: p.density,
            dock_labels: p.dock_labels,
            dock_padding: p.dock_padding,
            anim_speed: p.anim_speed,
            low_effects: p.low_effects,
            high_contrast: p.high_contrast,
            adapt: p.adapt,
            columns: p.columns,
            rows: p.rows,
            schedule_mode: p.schedule_mode,
            day_theme: appearance::THEMES.get(p.day_theme as usize).map_or_else(|| old.day_theme.clone(), |t| t.id.into()),
            night_theme: appearance::THEMES.get(p.night_theme as usize).map_or_else(|| old.night_theme.clone(), |t| t.id.into()),
            day_hour: p.day_hour,
            night_hour: p.night_hour,
            // A changed schedule applies at once.
            schedule_applied: if (old.schedule_mode, old.day_hour, old.night_hour) == (p.schedule_mode, p.day_hour, p.night_hour) { old.schedule_applied.clone() } else { String::new() },
            ..old.clone()
        }
        .sanitized();
        let mut result = self.db.save_settings(&s).map_err(|e| e.to_string());
        if p.autostart != platform::autostart_enabled() {
            result = result.and(platform::set_autostart(p.autostart));
        }
        {
            let mut st = self.state.borrow_mut();
            st.collapsed = s.auto_hide;
            st.settings = s;
        }
        self.report(result);
        self.run_schedule();
        self.restyle();
        if p.desktop_hidden != old.desktop_hidden {
            self.set_desktop_hidden(p.desktop_hidden);
        }
    }

    fn selected_category(&self) -> Option<Category> {
        let id = self.settings_window.borrow().as_ref().map(|w| w.get_selected_category())? as i64;
        self.categories().into_iter().find(|c| c.id == id)
    }

    fn select_category(&self, id: i64) {
        let Some(cat) = self.categories().into_iter().find(|c| c.id == id) else { return };
        if let Some(w) = self.settings_window.borrow().as_ref() {
            w.set_selected_category(id as i32);
            w.set_edit_name(cat.name.as_str().into());
            w.set_edit_icon(cat.icon.as_str().into());
            w.set_edit_color(parse_color(&cat.color));
        }
    }

    fn new_category(&self) {
        if let Some(w) = self.settings_window.borrow().as_ref() {
            w.set_selected_category(-1);
            w.set_edit_name(SharedString::new());
            w.set_edit_icon("folder".into());
        }
    }

    fn save_category(&self) {
        let Some((name, icon, color)) = self.settings_window.borrow().as_ref().map(|w| {
            (w.get_edit_name().trim().to_owned(), w.get_edit_icon().to_string(), hex_color(w.get_edit_color()))
        }) else {
            return;
        };
        if name.is_empty() || name.chars().count() > 60 {
            return self.settings_status("Enter a name of 1 to 60 characters.");
        }
        let result = match self.selected_category() {
            Some(mut c) => {
                c.name = name;
                c.icon = icon;
                c.color = color;
                self.db.update_category(&c)
            }
            None => self.db.add_category(&name, &icon, &color).map(|id| {
                if let Some(w) = self.settings_window.borrow().as_ref() {
                    w.set_selected_category(id as i32);
                }
            }),
        };
        self.report(result);
    }

    fn pick_icon(&self) {
        if let Some(path) = rfd::FileDialog::new().add_filter("Image", &["png", "jpg", "jpeg", "ico", "svg", "bmp"]).pick_file() {
            if let Some(w) = self.settings_window.borrow().as_ref() {
                w.set_edit_icon(path.to_string_lossy().as_ref().into());
                w.set_status(path.to_string_lossy().as_ref().into());
            }
        }
    }

    fn add_item(&self, kind: &str, value: &str) {
        let Some(cat) = self.selected_category() else { return };
        let kind = ItemKind::parse(kind);
        let picked: Vec<String> = match kind {
            ItemKind::Url => vec![value.trim().to_owned()],
            ItemKind::Folder => rfd::FileDialog::new().pick_folders().unwrap_or_default().iter().map(|p| p.to_string_lossy().into_owned()).collect(),
            _ => rfd::FileDialog::new().pick_files().unwrap_or_default().iter().map(|p| p.to_string_lossy().into_owned()).collect(),
        };
        let mut result = Ok(());
        for target in picked {
            if let Err(e) = launch::validate(&target, kind) {
                result = Err(e);
                continue;
            }
            let name = if kind == ItemKind::Url {
                target.split("://").nth(1).unwrap_or(&target).split('/').next().unwrap_or(&target).to_owned()
            } else {
                let p = Path::new(&target);
                let n = if kind == ItemKind::App { p.file_stem() } else { p.file_name() };
                n.map_or_else(|| target.clone(), |n| n.to_string_lossy().into_owned())
            };
            result = result.and(self.db.add_manual(cat.id, &Found::new(name, target, kind)).map_err(|e| e.to_string()));
        }
        self.report(result);
    }

    fn add_folder(&self, key: &str, excluded: bool) {
        if let Some(dir) = rfd::FileDialog::new().pick_folder() {
            let result = self.db.add_folder(key, &dir.to_string_lossy(), excluded);
            self.state.borrow_mut().scanned.remove(key);
            self.report(result);
        }
    }

    fn rescan(&self) {
        self.discover();
        self.state.borrow_mut().scanned.clear();
        for key in files::FILE_CATEGORIES {
            self.scan_library(key);
        }
        self.settings_status("…");
    }

    fn export_settings(&self) {
        let Some(path) = rfd::FileDialog::new().add_filter("JSON", &["json"]).set_file_name("vyron-settings.json").save_file() else { return };
        let result = self
            .db
            .export()
            .map_err(|e| e.to_string())
            .and_then(|e| serde_json::to_string_pretty(&e).map_err(|e| e.to_string()))
            .and_then(|json| std::fs::write(&path, json).map_err(|e| e.to_string()));
        self.report(result);
    }

    fn import_settings(&self) {
        let Some(path) = rfd::FileDialog::new().add_filter("JSON", &["json"]).pick_file() else { return };
        // An import file can point at any program, so the person must agree first.
        let lang = self.state.borrow().settings.language.clone();
        let agreed = rfd::MessageDialog::new()
            .set_title("VYRON")
            .set_description(tr(&lang, "Import only files you exported yourself: entries in the file can open programs on this computer. Continue?"))
            .set_level(rfd::MessageLevel::Warning)
            .set_buttons(rfd::MessageButtons::YesNo)
            .show()
            == rfd::MessageDialogResult::Yes;
        if !agreed {
            return;
        }
        let result = read_export(&path).and_then(|export| {
            // Keep a copy of the current state in case the import is not what was wanted.
            self.db.backup_to(&self.dir.join("before-import.bak")).map_err(|e| e.to_string())?;
            self.db.import(&export)
        });
        if result.is_ok() {
            if let Ok(mut s) = self.db.settings() {
                // An imported file must not hide or reveal the desktop by itself.
                s.desktop_hidden = self.state.borrow().settings.desktop_hidden;
                let _ = self.db.save_settings(&s);
                let mut st = self.state.borrow_mut();
                st.collapsed = s.auto_hide;
                st.settings = s;
            }
            self.restyle();
        }
        self.report(result);
    }

    fn backup(&self) {
        let Some(path) = rfd::FileDialog::new().set_file_name("vyron-backup.db").save_file() else { return };
        let result = self.db.backup_to(&path);
        self.report(result);
    }
}

fn read_export(path: &Path) -> Result<crate::database::Export, String> {
    let size = std::fs::metadata(path).map_err(|e| e.to_string())?.len();
    if size > crate::security::MAX_IMPORT_BYTES {
        return Err("The file is too large to be a VYRON export.".into());
    }
    let text = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
    let export = serde_json::from_str(&text).map_err(|e| format!("Not a valid export file: {e}"))?;
    crate::security::sanitize_export(export)
}

/// Logout and shutdown send signals; leave through the normal path so the
/// desktop icons are restored.
#[cfg(unix)]
fn quit_on_signals() {
    use signal_hook::consts::{SIGHUP, SIGINT, SIGTERM};
    if let Ok(mut signals) = signal_hook::iterator::Signals::new([SIGTERM, SIGINT, SIGHUP]) {
        std::thread::spawn(move || {
            if signals.forever().next().is_some() {
                let _ = slint::invoke_from_event_loop(|| {
                    let _ = slint::quit_event_loop();
                });
            }
        });
    }
}

fn restore_icons(db: &Database) -> Option<String> {
    let token = db.value(RESTORE_KEY).ok().flatten().filter(|t| !t.is_empty())?;
    match platform::show_desktop_icons(&token) {
        Ok(()) => {
            let _ = db.set_value(RESTORE_KEY, "");
            None
        }
        Err(e) => Some(e),
    }
}

/// `--restore-desktop`: brings the icons back and turns the preference off.
pub fn restore_desktop(dir: &Path) -> Result<(), String> {
    // Never create data just to restore: the person may have deleted it.
    if !dir.join("vyron.db").is_file() {
        return Ok(());
    }
    let db = Database::open(&dir.join("vyron.db")).map_err(|e| e.to_string())?;
    let mut s = db.settings().map_err(|e| e.to_string())?;
    s.desktop_hidden = false;
    db.save_settings(&s).map_err(|e| e.to_string())?;
    restore_icons(&db).map_or(Ok(()), Err)
}

fn connect_settings(w: &SettingsWindow) {
    w.on_apply(|| with_app(|a| a.apply_prefs()));
    w.on_category_save(|| with_app(|a| a.save_category()));
    w.on_category_new(|| with_app(|a| a.new_category()));
    w.on_category_select(|id| with_app(|a| a.select_category(id as i64)));
    w.on_category_delete(|id| {
        with_app(|a| {
            let result = a.db.delete_category(id as i64).map(|_| ());
            a.new_category();
            a.report(result);
        })
    });
    w.on_category_move(|id, delta| {
        with_app(|a| {
            let result = a.db.move_category(id as i64, delta as i64);
            a.report(result);
        })
    });
    w.on_category_toggle(|id| {
        with_app(|a| {
            if let Some(mut c) = a.categories().into_iter().find(|c| c.id == id as i64) {
                c.visible = !c.visible;
                let result = a.db.update_category(&c);
                a.report(result);
            }
        })
    });
    w.on_browse_icon(|| with_app(|a| a.pick_icon()));
    w.on_add_item(|k, v| with_app(|a| a.add_item(&k, &v)));
    w.on_add_folder(|k, x| with_app(|a| a.add_folder(&k, x)));
    w.on_remove_folder(|k, p| {
        with_app(|a| {
            let result = a.db.remove_folder(&k, &p);
            a.state.borrow_mut().scanned.remove(k.as_str());
            a.report(result);
        })
    });
    w.on_reset_position(|| {
        with_app(|a| {
            a.update_settings(|s| s.position = None);
            a.settings_status("✓");
        })
    });
    w.on_restore_categories(|| {
        with_app(|a| {
            let result = a.db.restore_default_categories();
            a.report(result);
            a.discover();
        })
    });
    w.on_rescan(|| with_app(|a| a.rescan()));
    w.on_restore_removed(|| {
        with_app(|a| {
            let result = a.db.restore_removed().map(|_| ());
            a.report(result);
        })
    });
    w.on_export_settings(|| with_app(|a| a.export_settings()));
    w.on_import_settings(|| with_app(|a| a.import_settings()));
    w.on_backup(|| with_app(|a| a.backup()));
    w.on_quit_app(|| {
        let _ = slint::quit_event_loop();
    });
}

fn native_handle(w: &slint::winit_030::winit::window::Window) -> Option<isize> {
    use slint::winit_030::winit::raw_window_handle::{HasWindowHandle, RawWindowHandle};
    match w.window_handle().ok()?.as_raw() {
        RawWindowHandle::Win32(h) => Some(h.hwnd.get()),
        RawWindowHandle::Xlib(h) => Some(h.window as isize),
        RawWindowHandle::Xcb(h) => Some(h.window.get() as isize),
        _ => None,
    }
}
