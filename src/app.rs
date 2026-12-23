//! Controller: connects the database and the operating system to the three windows.
use crate::database::Database;
use crate::model::{Category, Found, Item, ItemKind};
use crate::platform::{self, Pixels, Rect};
use crate::security::{clean_label, is_remote_path};
use crate::settings::Settings;
use crate::thumbs::{Loader, Request};
use crate::{discovery, files, launch};
use crate::{CatRow, DockEntry, DockWindow, FolderRow, PanelWindow, Prefs, SettingsWindow, Tile, TileRow};
use slint::winit_030::WinitWindowAccessor;
use slint::{ComponentHandle, Image, ModelRc, SharedString, Timer, TimerMode, VecModel};
use std::cell::{Cell, RefCell};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::time::{Duration, Instant};

const COLUMNS: usize = 5;
const ICON_NAMES: [&str; 14] = [
    "folder", "star", "heart", "code", "web", "work", "ai", "apps", "documents", "images", "video", "audio", "games", "tools",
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
    icons!("folder", "star", "heart", "code", "web", "work", "ai", "apps", "documents", "images", "video", "audio", "games", "tools")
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
fn display_name(c: &Category, ar: bool) -> String {
    let translated = match (c.key.as_str(), c.name.as_str()) {
        ("ai", "AI") => "الذكاء الاصطناعي",
        ("apps", "Apps") => "البرامج",
        ("documents", "Documents") => "المستندات",
        ("images", "Images") => "الصور",
        ("video", "Video") => "الفيديو",
        ("audio", "Audio") => "الصوت",
        ("games", "Games") => "الألعاب",
        ("tools", "Tools") => "الأدوات",
        _ => return c.name.clone(),
    };
    if ar {
        translated.into()
    } else if c.key == "apps" && cfg!(windows) {
        "Windows".into()
    } else {
        c.name.clone()
    }
}

fn model<T: Clone + 'static>(v: Vec<T>) -> ModelRc<T> {
    ModelRc::from(Rc::new(VecModel::from(v)))
}

fn to_image(p: &Pixels) -> Image {
    let buffer = slint::SharedPixelBuffer::<slint::Rgba8Pixel>::clone_from_slice(&p.rgba, p.width, p.height);
    Image::from_rgba8(buffer)
}

fn request_for(i: &Item) -> Request {
    Request { target: i.target.clone(), icon: i.icon.clone(), mtime: i.mtime }
}

fn now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs() as i64)
}

#[derive(Default)]
struct State {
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
}

struct App {
    db: Database,
    dir: PathBuf,
    dock: DockWindow,
    panel: PanelWindow,
    settings_window: RefCell<Option<SettingsWindow>>,
    state: RefCell<State>,
    loader: Loader,
    hover_timer: Timer,
    leave_timer: Timer,
    housekeeping: Timer,
    panel_open: Cell<bool>,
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

pub fn run(dir: &Path) -> Result<(), String> {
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
        state: RefCell::new(State { settings, scale: 1.0, ..State::default() }),
        db,
        dir: dir.to_owned(),
        loader,
        hover_timer: Timer::default(),
        leave_timer: Timer::default(),
        housekeeping: Timer::default(),
        panel_open: Cell::new(false),
    });
    APP.with(|a| *a.borrow_mut() = Some(app.clone()));
    app.connect();
    app.refresh_dock();
    app.dock.show().map_err(e)?;
    // The window and its monitor exist only once the event loop is running.
    Timer::single_shot(Duration::from_millis(30), || {
        with_app(|a| {
            a.layout_dock();
            a.discover();
        })
    });
    app.housekeeping.start(TimerMode::Repeated, Duration::from_secs(4), || with_app(|a| a.housekeeping_tick()));
    let result = slint::run_event_loop_until_quit().map_err(e);
    APP.with(|a| *a.borrow_mut() = None);
    result
}

impl App {
    fn connect(self: &Rc<Self>) {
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
        self.dock.on_reveal(|| with_app(|a| a.set_collapsed(false)));
        self.panel.on_launch(|id| with_app(|a| a.launch(id as i64)));
        self.panel.on_menu_open(|id| with_app(|a| a.open_menu(id as i64)));
        self.panel.on_menu_action(|k| with_app(|a| a.menu_action(&k)));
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
        let ar = self.state.borrow().settings.arabic;
        let entries: Vec<DockEntry> = self
            .categories()
            .iter()
            .filter(|c| c.visible)
            .map(|c| DockEntry {
                id: c.id as i32,
                name: display_name(c, ar).into(),
                icon: category_icon(&c.icon),
                color: parse_color(&c.color),
            })
            .collect();
        self.dock.set_entries(model(entries));
        self.dock.global::<crate::L>().set_ar(ar);
        self.panel.global::<crate::L>().set_ar(ar);
    }

    /// Finds the chosen monitor's work area and places the dock at its bottom.
    fn layout_dock(&self) {
        let wanted = self.state.borrow().settings.monitor as usize;
        let found = self.dock.window().with_winit_window(|w| {
            let monitors: Vec<_> = w.available_monitors().collect();
            let m = monitors
                .get(wanted)
                .cloned()
                .or_else(|| w.primary_monitor())
                .or_else(|| monitors.first().cloned())?;
            let (p, s) = (m.position(), m.size());
            Some((Rect { x: p.x, y: p.y, w: s.width as i32, h: s.height as i32 }, w.scale_factor() as f32))
        });
        let count = self.categories().iter().filter(|c| c.visible).count() as i32 + 1;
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
        let scale = st.scale;
        let cell = (s.icon_size + 16 + s.spacing) as f32;
        let max_width = st.work.w as f32 / scale - 16.0;
        let width = (count as f32 * cell + 10.0).min(max_width);
        let height = if st.collapsed { 4.0 } else { (s.icon_size + 30) as f32 };
        let cell = ((width - 10.0) / count as f32).max(20.0);

        let (w, h) = ((width * scale).round() as i32, (height * scale).round() as i32);
        let margin = (8.0 * scale) as i32;
        let x = match s.align {
            0 => st.work.x + margin,
            2 => st.work.x + st.work.w - w - margin,
            _ => st.work.x + (st.work.w - w) / 2,
        };
        let gap = if st.collapsed { 0 } else { (s.bottom_gap as f32 * scale) as i32 };
        let rect = Rect { x, y: st.work.y + st.work.h - h - gap, w, h };
        st.dock_rect = rect;
        let collapsed = st.collapsed;
        drop(st);

        self.dock.set_icon_size(s.icon_size as f32);
        self.dock.set_cell(cell);
        self.dock.set_win_width(width);
        self.dock.set_win_height(height);
        self.dock.set_collapsed(collapsed);
        self.dock.set_animate_on(s.animations);
        self.dock.window().set_position(slint::PhysicalPosition::new(rect.x, rect.y));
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
                let radius = if !panel && collapsed { 0 } else { (if panel { 14.0 } else { 16.0 } * scale) as i32 };
                if let Some(handle) = window.with_winit_window(native_handle).flatten() {
                    platform::style_window(handle, rect.w, rect.h, radius, opacity);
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

    // ------------------------------------------------------------ hover

    fn hover(&self, id: i64) {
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
        }
        self.panel.set_menu_id(-1);
        self.panel.set_hint(SharedString::new());
        self.dock.set_active(id as i32);
        let key = self.categories().into_iter().find(|c| c.id == id).map(|c| c.key).unwrap_or_default();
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
        let mut st = self.state.borrow_mut();
        st.active = None;
        st.items.clear();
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
        let (inside, delay, auto_hide, collapsed) = {
            let st = self.state.borrow();
            let inside = platform::cursor_position().is_none_or(|(x, y)| {
                let d = st.dock_rect;
                let p = st.panel_rect;
                // The strip between panel and dock counts as inside.
                let bridge = Rect { x: d.x, y: p.y + p.h, w: d.w, h: (d.y - p.y - p.h).max(0) };
                d.contains(x, y) || (open && (p.contains(x, y) || bridge.contains(x, y)))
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
        let (monitor, old, was_hidden) = {
            let st = self.state.borrow();
            (st.monitor, st.work, st.hidden_for_fullscreen)
        };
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
        let Some(id) = self.state.borrow().active else { return };
        let Some(cat) = self.categories().into_iter().find(|c| c.id == id) else { return };
        let items = self.db.items(id, &cat.sort).unwrap_or_default();
        let ar = self.state.borrow().settings.arabic;
        let web = if ar { "ويب" } else { "WEB" };

        let mut wanted = Vec::new();
        let mut tiles = Vec::with_capacity(items.len());
        {
            let st = self.state.borrow();
            for item in &items {
                let request = request_for(item);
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
                    badge: if cat.key == "ai" && item.kind == ItemKind::Url { web.into() } else { SharedString::new() },
                    letter: SharedString::from(letter as String),
                    has_icon: icon.is_some(),
                    icon: icon.unwrap_or_default(),
                    favorite: item.favorite,
                });
            }
        }

        let count = tiles.len();
        let rows: Vec<TileRow> = tiles.chunks(COLUMNS).map(|c| TileRow { tiles: model(c.to_vec()) }).collect();
        let visible_rows = rows.len().clamp(1, 4) as f32;
        let width = (COLUMNS * 92 + 22) as f32;
        let height = 24.0 + 15.0 + 12.0 + 20.0 + visible_rows * 78.0;

        self.panel.set_heading(display_name(&cat, ar).into());
        self.panel.set_tint(parse_color(&cat.color));
        self.panel.set_count(count as i32);
        self.panel.set_rows(model(rows));
        self.panel.set_can_refresh(files::FILE_CATEGORIES.contains(&cat.key.as_str()) || ["apps", "games", "ai"].contains(&cat.key.as_str()));
        self.panel.set_busy(self.state.borrow().scanning.contains(&cat.key));
        self.panel.set_sort_label(
            match (cat.sort.as_str(), ar) {
                ("recent", false) => "Recent",
                ("recent", true) => "الأحدث استخداماً",
                ("date", false) => "Date",
                ("date", true) => "التاريخ",
                (_, false) => "A–Z",
                (_, true) => "الاسم",
            }
            .into(),
        );
        self.panel.set_message(self.state.borrow().message.as_str().into());
        self.panel.set_win_width(width);
        self.panel.set_win_height(height);

        {
            let mut st = self.state.borrow_mut();
            st.items = items;
            let scale = st.scale;
            let (w, h) = ((width * scale).round() as i32, (height * scale).round() as i32);
            let d = st.dock_rect;
            let x = (d.x + (d.w - w) / 2).clamp(st.work.x, (st.work.x + st.work.w - w).max(st.work.x));
            let y = (d.y - h - (6.0 * scale) as i32).max(st.work.y);
            st.panel_rect = Rect { x, y, w, h };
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
        self.panel.set_menu_id(id as i32);
    }

    fn menu_action(&self, action: &str) {
        let id = self.panel.get_menu_id() as i64;
        self.panel.set_menu_id(-1);
        let Some(item) = self.state.borrow().items.iter().find(|i| i.id == id).cloned() else { return };
        let result = match action {
            "open" => return self.launch(id),
            "location" => launch::reveal(&item),
            "favorite" => self.db.toggle_favorite(id).map_err(|e| e.to_string()),
            "remove" => self.db.remove_item(id).map_err(|e| e.to_string()),
            _ => Ok(()),
        };
        self.state.borrow_mut().message = result.err().unwrap_or_default();
        self.fill_panel();
        self.style(true);
    }

    fn cycle_sort(&self) {
        let Some(id) = self.state.borrow().active else { return };
        let Some(mut cat) = self.categories().into_iter().find(|c| c.id == id) else { return };
        cat.sort = match cat.sort.as_str() {
            "name" => "recent",
            "recent" => "date",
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
            let mut found = files::scan(&roots, &excluded, files::extensions(&key));
            if key == "audio" {
                for f in found.iter_mut().take(600) {
                    let tags = std::panic::catch_unwind(|| files::audio_detail(&f.target)).ok().flatten();
                    if let Some(tags) = tags {
                        f.detail = tags;
                    }
                }
            }
            let _ = slint::invoke_from_event_loop(move || with_app(|a| a.library_ready(&key, found)));
        });
    }

    fn library_ready(&self, key: &str, found: Vec<Found>) {
        {
            let mut st = self.state.borrow_mut();
            st.scanning.remove(key);
            st.scanned.insert(key.to_owned());
        }
        if let Ok(Some(id)) = self.db.category_by_key(key) {
            if let Err(e) = self.db.sync_found(id, "scan", &found) {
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
                if let Err(e) = self.db.sync_found(id, "auto", list) {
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
            w.set_icon_names(model(ICON_NAMES.iter().map(|n| SharedString::from(*n)).collect()));
            w.set_icon_images(model(ICON_NAMES.iter().map(|n| category_icon(n)).collect()));
            w.set_palette(model(
                PALETTE.iter().map(|&v| parse_color(&format!("{v:06x}"))).collect(),
            ));
            w.set_data_path(self.dir.to_string_lossy().as_ref().into());
            w.set_version(env!("CARGO_PKG_VERSION").into());
            *self.settings_window.borrow_mut() = Some(w);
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
        w.global::<crate::L>().set_ar(s.arabic);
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
            arabic: s.arabic,
            autostart: platform::autostart_enabled(),
        });
        let cats = self
            .categories()
            .iter()
            .map(|c| CatRow {
                id: c.id as i32,
                name: display_name(c, s.arabic).into(),
                color: parse_color(&c.color),
                icon: category_icon(&c.icon),
                icon_key: c.icon.as_str().into(),
                visible: c.visible,
                custom: c.is_custom(),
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

    fn settings_status(&self, text: &str) {
        if let Some(w) = self.settings_window.borrow().as_ref() {
            w.set_status(text.into());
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
        let s = Settings {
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
            arabic: p.arabic,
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
            return self.settings_status("Enter a name of 1 to 60 characters / أدخل اسماً");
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
        let agreed = rfd::MessageDialog::new()
            .set_title("VYRON")
            .set_description("Import only files you exported yourself: entries in the file can open programs on this computer. Continue?\n\nاستورد فقط الملفات التي صدّرتها بنفسك. هل تريد المتابعة؟")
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
            if let Ok(s) = self.db.settings() {
                let mut st = self.state.borrow_mut();
                st.collapsed = s.auto_hide;
                st.settings = s;
            }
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
