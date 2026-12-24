//! Desktop Studio: the desktop as a canvas. Editing changes only the preview;
//! `apply` moves icons on the real desktop and `restore` puts them back.
use super::*;
use crate::appearance::{self, Background, Job, THEMES};
use crate::platform::desktop_icons::{self, Icon};
use crate::studio::{History, Layout, Spot, Store};
use crate::{StudioGroup, StudioIcon, StudioSource, StudioWindow};
use serde::{Deserialize, Serialize};
use slint::{ComponentHandle, Model};

const STORE_KEY: &str = "studio";
const BACKUP_KEY: &str = "studio_backup";
const SWATCHES: [&str; 8] = ["#38bdf8", "#5b8cff", "#8b7cff", "#d96bd0", "#ff7a7a", "#ffb454", "#57d9a3", "#aab4c8"];
const MAX_SOURCES: usize = 400;

#[derive(Default)]
pub(super) struct Canvas {
    pub window: RefCell<Option<StudioWindow>>,
    data: RefCell<Data>,
}

#[derive(Default)]
struct Data {
    store: Store,
    history: History,
    /// The layout before the gesture in progress.
    before: Option<Layout>,
    /// Icons travelling with the group being dragged.
    members: Vec<usize>,
    selected: Option<usize>,
    tab: i32,
    sources: Vec<Found>,
    /// Shown instead of the preview while comparing.
    compare: Option<Layout>,
    /// Lower-cased paths of what really is on the desktop.
    real: HashSet<String>,
    status: String,
    icons: Rc<VecModel<StudioIcon>>,
    groups: Rc<VecModel<StudioGroup>>,
}

/// What was on the real desktop before the first apply.
#[derive(Serialize, Deserialize, Default)]
struct Backup {
    icons: Vec<(String, i32, i32)>,
    wallpaper: Option<String>,
}

fn spot_found(s: &Spot) -> Found {
    Found { name: s.name.clone(), target: s.target.clone(), kind: s.kind, icon: s.icon.clone(), detail: String::new(), mtime: s.mtime }
}

fn letter(f: &Found) -> String {
    if f.kind == ItemKind::File {
        files::extension_of(&f.target).to_uppercase().chars().take(4).collect()
    } else {
        f.name.chars().next().map(|c| c.to_uppercase().to_string()).unwrap_or_default()
    }
}

/// Rows are updated in place when possible: replacing a model would destroy
/// the element the pointer is dragging.
fn update_model<T: Clone + PartialEq + 'static>(model: &VecModel<T>, rows: Vec<T>) {
    if model.row_count() != rows.len() {
        model.set_vec(rows);
        return;
    }
    for (i, row) in rows.into_iter().enumerate() {
        if model.row_data(i).as_ref() != Some(&row) {
            model.set_row_data(i, row);
        }
    }
}

impl App {
    pub(super) fn open_studio(&self) {
        self.close_panel();
        if let Some(w) = self.studio.window.borrow().as_ref() {
            let _ = w.show();
            w.window().set_minimized(false);
            return;
        }
        let w = match StudioWindow::new() {
            Ok(w) => w,
            Err(e) => {
                self.show_message(e.to_string());
                return;
            }
        };
        connect(&w);
        let mut store: Store = self
            .db
            .value(STORE_KEY)
            .ok()
            .flatten()
            .and_then(|v| serde_json::from_str(&v).ok())
            .unwrap_or_default();
        store = store.sanitized();
        let real = self.desktop_now();
        if store.current.spots.is_empty() && store.current.groups.is_empty() {
            store.current = real.clone();
        }
        {
            let mut d = self.studio.data.borrow_mut();
            d.real = real.spots.iter().map(|s| s.target.to_lowercase()).collect();
            d.store = store;
            d.history = History::default();
            (d.selected, d.compare, d.before, d.status) = (None, None, None, String::new());
            w.set_icons(ModelRc::from(d.icons.clone()));
            w.set_groups(ModelRc::from(d.groups.clone()));
        }
        w.set_swatches(model(SWATCHES.iter().map(|c| parse_color(c)).collect()));
        w.set_themes(model(THEMES.iter().map(|t| SharedString::from(t.name)).collect()));
        *self.studio.window.borrow_mut() = Some(w);
        self.load_sources(0);
        self.paint_all();
        self.studio_refresh();
        if let Some(w) = self.studio.window.borrow().as_ref() {
            let _ = w.show();
        }
    }

    fn screen(&self) -> (Rect, f32) {
        let st = self.state.borrow();
        (st.monitor, st.scale.max(0.5))
    }

    /// The desktop as it is: its entries, where Windows shows them if it can say,
    /// otherwise sorted into groups.
    fn desktop_now(&self) -> Layout {
        let entries = files::desktop_entries(&platform::desktop_folders());
        let (screen, scale) = self.screen();
        let places: HashMap<String, (i32, i32)> = desktop_icons::read()
            .map(|d| d.items.into_iter().map(|i| (i.path.to_lowercase(), (i.x, i.y))).collect())
            .unwrap_or_default();
        let mut layout = Layout::default();
        let mut known = 0;
        for f in entries.iter().take(crate::studio::MAX_SPOTS) {
            match places.get(&f.target.to_lowercase()) {
                Some(&(x, y)) => {
                    let (x, y) = ((x - screen.x) as f32 / screen.w.max(1) as f32, (y - screen.y) as f32 / screen.h.max(1) as f32);
                    // Icons on another monitor are not part of this canvas.
                    if (0.0..1.0).contains(&x) && (0.0..1.0).contains(&y) {
                        layout.spots.push(Spot::new(f, x, y));
                        known += 1;
                    }
                }
                None => {
                    layout.add_spot(f);
                }
            }
        }
        if known == 0 {
            let lang = self.state.borrow().settings.language.clone();
            layout.arrange((screen.w as f32 / scale, screen.h as f32 / scale), |n| tr(&lang, n));
        }
        layout
    }

    fn load_sources(&self, tab: i32) {
        let category = |key: &str| -> Vec<Found> {
            self.categories()
                .iter()
                .find(|c| c.key == key)
                .and_then(|c| self.db.items(c.id, &c.sort).ok())
                .unwrap_or_default()
                .into_iter()
                .map(|i| Found { name: i.name, target: i.target, kind: i.kind, icon: i.icon, detail: i.detail, mtime: i.mtime })
                .collect()
        };
        let desktop = |folders: bool| -> Vec<Found> {
            files::desktop_entries(&platform::desktop_folders())
                .into_iter()
                .filter(|f| (f.kind == ItemKind::Folder) == folders)
                .collect()
        };
        let mut sources = match tab {
            0 => category("apps"),
            1 => desktop(false),
            2 => desktop(true),
            _ => category("ai"),
        };
        sources.truncate(MAX_SOURCES);
        let mut d = self.studio.data.borrow_mut();
        d.tab = tab;
        d.sources = sources;
    }

    /// The icon if it is ready, asking the loader for it otherwise.
    fn studio_icon(&self, f: &Found) -> Option<Image> {
        let request = board_request(f);
        if let Some(found) = self.state.borrow().icons.get(&request) {
            return found.clone();
        }
        if f.kind != ItemKind::Url && crate::security::is_local_path(&f.target) && self.state.borrow_mut().pending.insert(request.clone()) {
            self.loader.request(request);
        }
        None
    }

    pub(super) fn studio_icon_ready(&self) {
        let pending = self.state.borrow().pending.len();
        if self.studio.window.borrow().is_some() && pending.is_multiple_of(16) {
            self.studio_refresh();
        }
    }

    pub(super) fn studio_picture(&self) {
        if self.studio.window.borrow().is_some() {
            self.show_studio_picture();
        }
    }

    /// The canvas background: the chosen picture, or what Windows shows now.
    fn show_studio_picture(&self) {
        let d = self.studio.data.borrow();
        let chosen = d.compare.as_ref().unwrap_or(&d.store.current).wallpaper.clone();
        drop(d);
        let path = if chosen.is_empty() { platform::wallpaper().unwrap_or_default() } else { chosen };
        let (screen, _) = self.screen();
        let mut picture = None;
        if crate::security::is_local_path(&path) {
            let width = 960;
            let height = (width * screen.h.max(1) / screen.w.max(1)).clamp(200, 1200);
            let background = Background { path: path.clone(), tint_amount: 0, faithful: true, ..Background::default() };
            let job = Job { background, width: width as u32, height: height as u32, base: [0, 0, 0] };
            let key = job.key();
            let mut st = self.state.borrow_mut();
            match st.wallpapers.get(&key) {
                Some(found) => picture = found.clone(),
                None => {
                    st.wallpapers.insert(key, None);
                    self.painter.request(job);
                }
            }
        }
        if let Some(w) = self.studio.window.borrow().as_ref() {
            w.set_has_wallpaper(picture.is_some());
            w.set_wallpaper(picture.unwrap_or_default());
        }
    }

    /// Pushes the whole state of the canvas to the window.
    fn studio_refresh(&self) {
        if self.studio.window.borrow().is_none() {
            return;
        }
        let (layout, selected, comparing, sources, tab, real) = {
            let d = self.studio.data.borrow();
            let layout = d.compare.as_ref().unwrap_or(&d.store.current).clone();
            (layout, d.selected, d.compare.is_some(), d.sources.clone(), d.tab, d.real.clone())
        };
        let icons: Vec<StudioIcon> = layout
            .spots
            .iter()
            .map(|s| {
                let f = spot_found(s);
                let icon = self.studio_icon(&f);
                StudioIcon {
                    name: clean_label(&s.name).into(),
                    letter: letter(&f).into(),
                    has_icon: icon.is_some(),
                    icon: icon.unwrap_or_default(),
                    x: s.x,
                    y: s.y,
                    real: real.contains(&s.target.to_lowercase()),
                }
            })
            .collect();
        let groups: Vec<StudioGroup> = layout
            .groups
            .iter()
            .enumerate()
            .map(|(i, g)| StudioGroup {
                name: clean_label(&g.name).into(),
                color: parse_color(&g.color),
                x: g.x,
                y: g.y,
                w: g.w,
                h: g.h,
                alpha: g.opacity as f32 / 100.0,
                selected: !comparing && selected == Some(i),
            })
            .collect();
        let added: HashSet<&str> = layout.spots.iter().map(|s| s.target.as_str()).collect();
        let sources: Vec<StudioSource> = sources
            .iter()
            .map(|f| {
                let icon = self.studio_icon(f);
                StudioSource {
                    name: clean_label(&f.name).into(),
                    letter: letter(f).into(),
                    has_icon: icon.is_some(),
                    icon: icon.unwrap_or_default(),
                    added: added.contains(f.target.as_str()),
                }
            })
            .collect();
        let (screen, scale) = self.screen();
        let backup = self.db.value(BACKUP_KEY).ok().flatten().is_some_and(|v| !v.is_empty());
        let (theme, transparency) = {
            let st = self.state.borrow();
            (appearance::theme_index(&st.settings.theme) as i32, st.settings.opacity)
        };
        {
            let guard = self.studio.window.borrow();
            let Some(w) = guard.as_ref() else { return };
            let d = self.studio.data.borrow();
            update_model(&d.icons, icons);
            update_model(&d.groups, groups);
            w.set_sources(model(sources));
            w.set_source_tab(tab);
            w.set_aspect(screen.w.max(1) as f32 / screen.h.max(1) as f32);
            w.set_screen_width(screen.w.max(1) as f32 / scale);
            w.set_icon_size(layout.icon_size as f32);
            w.set_spacing(layout.spacing as f32);
            w.set_can_undo(d.history.can_undo());
            w.set_can_redo(d.history.can_redo());
            w.set_can_apply(desktop_icons::AVAILABLE);
            w.set_can_restore(backup);
            w.set_comparing(comparing);
            w.set_status(d.status.as_str().into());
            w.set_workspaces(model(d.store.saved.iter().map(|x| SharedString::from(x.name.as_str())).collect()));
            let group = d.selected.filter(|_| !comparing).and_then(|i| layout.groups.get(i));
            w.set_has_group(group.is_some());
            if let Some(g) = group {
                w.set_group_name(g.name.as_str().into());
                w.set_group_opacity(g.opacity as f32);
            }
            w.set_theme_index(theme);
            w.set_transparency(transparency as f32);
        }
        self.show_studio_picture();
    }

    fn studio_save(&self) {
        let text = serde_json::to_string(&self.studio.data.borrow().store).unwrap_or_default();
        if let Err(e) = self.db.set_value(STORE_KEY, &text) {
            self.studio_status(&e.to_string());
        }
    }

    fn studio_status(&self, text: &str) {
        let text = tr(&self.state.borrow().settings.language, text);
        self.studio.data.borrow_mut().status = text.clone();
        if let Some(w) = self.studio.window.borrow().as_ref() {
            w.set_status(text.into());
        }
    }

    /// One finished, undoable change.
    fn edit(&self, change: impl FnOnce(&mut Layout)) {
        {
            let mut d = self.studio.data.borrow_mut();
            if d.compare.is_some() {
                return;
            }
            let d = &mut *d;
            let before = d.store.current.clone();
            change(&mut d.store.current);
            d.history.record(before, &d.store.current);
            d.status.clear();
        }
        self.studio_save();
        self.studio_refresh();
    }

    // ---- gestures: many small moves, one undo step ----

    fn gesture_begin(&self) {
        let mut d = self.studio.data.borrow_mut();
        if d.before.is_none() {
            d.before = Some(d.store.current.clone());
        }
    }

    fn gesture_end(&self) {
        {
            let mut d = self.studio.data.borrow_mut();
            let Some(before) = d.before.take() else { return };
            let d = &mut *d;
            d.history.record(before, &d.store.current);
            d.members.clear();
        }
        self.studio_save();
        // Not from inside the callback of the element that was dragged.
        Timer::single_shot(Duration::ZERO, || with_app(|a| a.studio_refresh()));
    }

    fn icon_move(&self, i: usize, dx: f32, dy: f32) {
        let mut d = self.studio.data.borrow_mut();
        if d.compare.is_some() {
            return;
        }
        d.store.current.move_spot(i, dx, dy);
        let (Some(spot), Some(mut row)) = (d.store.current.spots.get(i), d.icons.row_data(i)) else { return };
        (row.x, row.y) = (spot.x, spot.y);
        d.icons.set_row_data(i, row);
    }

    fn group_press(&self, i: usize) {
        if self.studio.data.borrow().compare.is_some() {
            return;
        }
        self.gesture_begin();
        let (name, opacity) = {
            let mut d = self.studio.data.borrow_mut();
            d.members = d.store.current.members(i);
            d.selected = Some(i);
            for n in 0..d.groups.row_count() {
                if let Some(mut row) = d.groups.row_data(n) {
                    if row.selected != (n == i) {
                        row.selected = n == i;
                        d.groups.set_row_data(n, row);
                    }
                }
            }
            let Some(g) = d.store.current.groups.get(i) else { return };
            (g.name.clone(), g.opacity as i32)
        };
        if let Some(w) = self.studio.window.borrow().as_ref() {
            w.set_has_group(true);
            w.set_group_name(name.into());
            w.set_group_opacity(opacity as f32);
        }
    }

    fn group_change(&self, i: usize, dx: f32, dy: f32, resize: bool) {
        let mut d = self.studio.data.borrow_mut();
        if d.compare.is_some() {
            return;
        }
        let d = &mut *d;
        let members = if resize { Vec::new() } else { d.members.clone() };
        if resize {
            d.store.current.resize_group(i, dx, dy);
        } else {
            d.store.current.move_group(i, &members, dx, dy);
        }
        if let (Some(g), Some(mut row)) = (d.store.current.groups.get(i), d.groups.row_data(i)) {
            (row.x, row.y, row.w, row.h) = (g.x, g.y, g.w, g.h);
            d.groups.set_row_data(i, row);
        }
        for s in members {
            if let (Some(spot), Some(mut row)) = (d.store.current.spots.get(s), d.icons.row_data(s)) {
                (row.x, row.y) = (spot.x, spot.y);
                d.icons.set_row_data(s, row);
            }
        }
    }

    fn selected_group(&self, change: impl FnOnce(&mut crate::studio::Group)) {
        let Some(i) = self.studio.data.borrow().selected else { return };
        self.gesture_begin();
        let mut d = self.studio.data.borrow_mut();
        let d = &mut *d;
        let Some(g) = d.store.current.groups.get_mut(i) else { return };
        change(g);
        if let Some(mut row) = d.groups.row_data(i) {
            row.name = clean_label(&g.name).into();
            row.color = parse_color(&g.color);
            row.alpha = g.opacity as f32 / 100.0;
            d.groups.set_row_data(i, row);
        }
    }

    /// Icon size and spacing follow the sliders; one undo step per drag.
    fn sizes_changed(&self) {
        let Some((icon, spacing)) =
            self.studio.window.borrow().as_ref().map(|w| (w.get_icon_size().round() as u32, w.get_spacing().round() as u32))
        else {
            return;
        };
        if self.studio.data.borrow().compare.is_some() {
            return;
        }
        self.gesture_begin();
        let mut d = self.studio.data.borrow_mut();
        d.store.current.icon_size = icon.clamp(24, 96);
        d.store.current.spacing = spacing.min(48);
    }

    // ---- the real desktop ----

    fn confirm(&self, text: String) -> bool {
        let lang = self.state.borrow().settings.language.clone();
        rfd::MessageDialog::new()
            .set_title(tr(&lang, "Apply to desktop"))
            .set_description(text)
            .set_buttons(rfd::MessageButtons::YesNo)
            .show()
            == rfd::MessageDialogResult::Yes
    }

    fn apply_to_desktop(&self) {
        let now_there = match desktop_icons::read() {
            Ok(d) => d,
            Err(e) => return self.studio_status(&e),
        };
        if now_there.auto_arrange {
            return self.studio_status("Turn off \"Auto arrange icons\" on the desktop (right-click > View), then apply again.");
        }
        let layout = self.studio.data.borrow().store.current.clone();
        let (screen, _) = self.screen();
        let existing: HashSet<String> = now_there.items.iter().map(|i| i.path.to_lowercase()).collect();
        let wanted: Vec<Icon> = layout
            .spots
            .iter()
            .filter(|s| existing.contains(&s.target.to_lowercase()))
            .map(|s| Icon {
                path: s.target.clone(),
                x: screen.x + (s.x * screen.w as f32).round() as i32,
                y: screen.y + (s.y * screen.h as f32).round() as i32,
            })
            .collect();
        let wallpaper = Some(layout.wallpaper.clone()).filter(|p| crate::security::is_local_path(p) && Path::new(p).is_file());
        if wanted.is_empty() && wallpaper.is_none() {
            return self.studio_status("There is nothing on the real desktop to change.");
        }
        let lang = self.state.borrow().settings.language.clone();
        let mut question = i18n::trf(&lang, "Move {} desktop icons to the positions in the preview?", &wanted.len().to_string());
        if wallpaper.is_some() {
            question.push('\n');
            question.push_str(&tr(&lang, "The wallpaper will change too."));
        }
        question.push_str("\n\n");
        question.push_str(&tr(&lang, "No file is moved or deleted. Groups and added apps stay in the preview. You can restore the desktop afterwards."));
        if !self.confirm(question) {
            return;
        }
        // Remember the state before the first apply only, so that Restore
        // always leads back to the person's own arrangement.
        if !self.db.value(BACKUP_KEY).ok().flatten().is_some_and(|v| !v.is_empty()) {
            let backup = Backup {
                icons: now_there.items.iter().map(|i| (i.path.clone(), i.x, i.y)).collect(),
                wallpaper: wallpaper.as_ref().and_then(|_| platform::wallpaper()),
            };
            let saved = serde_json::to_string(&backup).map_err(|e| e.to_string()).and_then(|t| self.db.set_value(BACKUP_KEY, &t).map_err(|e| e.to_string()));
            if let Err(e) = saved {
                return self.studio_status(&e);
            }
        } else if wallpaper.is_some() {
            // An earlier apply may not have touched the wallpaper.
            let mut backup: Backup = self.db.value(BACKUP_KEY).ok().flatten().and_then(|v| serde_json::from_str(&v).ok()).unwrap_or_default();
            if backup.wallpaper.is_none() {
                backup.wallpaper = platform::wallpaper();
                if let Ok(text) = serde_json::to_string(&backup) {
                    let _ = self.db.set_value(BACKUP_KEY, &text);
                }
            }
        }
        let mut result = desktop_icons::write(&wanted);
        if let (Ok(_), Some(path)) = (&result, &wallpaper) {
            if let Err(e) = platform::set_wallpaper(path) {
                result = Err(e);
            }
        }
        match result {
            Ok(n) => self.studio_status(&i18n::trf(&lang, "Applied: {} icons moved.", &n.to_string())),
            Err(e) => self.studio_status(&e),
        }
        self.studio_refresh();
    }

    fn restore_desktop(&self) {
        let Some(backup) = self
            .db
            .value(BACKUP_KEY)
            .ok()
            .flatten()
            .and_then(|v| serde_json::from_str::<Backup>(&v).ok())
        else {
            return;
        };
        // With auto arrange on, the positions would be ignored: keep the backup.
        match desktop_icons::read() {
            Ok(d) if d.auto_arrange => {
                return self.studio_status("Turn off \"Auto arrange icons\" on the desktop (right-click > View), then apply again.");
            }
            Ok(_) => {}
            Err(e) => return self.studio_status(&e),
        }
        let icons: Vec<Icon> = backup.icons.into_iter().map(|(path, x, y)| Icon { path, x, y }).collect();
        let mut result = desktop_icons::write(&icons).map(drop);
        let mut wallpaper_left = false;
        if result.is_ok() {
            if let Some(path) = backup.wallpaper {
                // Empty was a plain colour. Anything not on a local drive is
                // left to the person, and the backup kept.
                if path.is_empty() || crate::security::is_local_path(&path) {
                    result = platform::set_wallpaper(&path);
                } else {
                    wallpaper_left = true;
                }
            }
        }
        match result {
            Ok(()) if wallpaper_left => self.studio_status("The icons are back. The previous wallpaper is on a network drive; set it in Windows settings."),
            Ok(()) => {
                let _ = self.db.set_value(BACKUP_KEY, "");
                self.studio_status("The desktop is as it was before.");
            }
            Err(e) => self.studio_status(&e),
        }
        self.studio_refresh();
    }
}

fn connect(w: &StudioWindow) {
    w.on_icon_press(|| with_app(|a| a.gesture_begin()));
    w.on_icon_move(|i, x, y| with_app(|a| a.icon_move(i as usize, x, y)));
    w.on_gesture_end(|| with_app(|a| a.gesture_end()));
    w.on_group_press(|i| with_app(|a| a.group_press(i as usize)));
    w.on_group_move(|i, x, y| with_app(|a| a.group_change(i as usize, x, y, false)));
    w.on_group_resize(|i, x, y| with_app(|a| a.group_change(i as usize, x, y, true)));
    w.on_icon_remove(|i| {
        Timer::single_shot(Duration::ZERO, move || {
            with_app(|a| {
                a.edit(|l| {
                    if (i as usize) < l.spots.len() {
                        l.spots.remove(i as usize);
                    }
                })
            })
        })
    });
    w.on_canvas_press(|| {
        with_app(|a| {
            a.studio.data.borrow_mut().selected = None;
            a.studio_refresh();
        })
    });
    w.on_source_tab_clicked(|tab| {
        with_app(|a| {
            a.load_sources(tab);
            a.studio_refresh();
        })
    });
    w.on_source_clicked(|i| {
        with_app(|a| {
            let found = a.studio.data.borrow().sources.get(i as usize).cloned();
            let Some(found) = found else { return };
            a.edit(|l| {
                // A second click takes it off the preview again.
                match l.spots.iter().position(|s| s.target == found.target) {
                    Some(at) => {
                        l.spots.remove(at);
                    }
                    None => {
                        l.add_spot(&found);
                    }
                }
            });
        })
    });
    w.on_undo(|| {
        with_app(|a| {
            {
                let d = &mut *a.studio.data.borrow_mut();
                d.history.undo(&mut d.store.current);
            }
            a.studio_save();
            a.studio_refresh();
        })
    });
    w.on_redo(|| {
        with_app(|a| {
            {
                let d = &mut *a.studio.data.borrow_mut();
                d.history.redo(&mut d.store.current);
            }
            a.studio_save();
            a.studio_refresh();
        })
    });
    w.on_arrange(|| {
        with_app(|a| {
            let (screen, scale) = a.screen();
            let lang = a.state.borrow().settings.language.clone();
            a.studio.data.borrow_mut().selected = None;
            a.edit(|l| l.arrange((screen.w as f32 / scale, screen.h as f32 / scale), |n| tr(&lang, n)));
        })
    });
    w.on_from_desktop(|| {
        with_app(|a| {
            let mut now = a.desktop_now();
            a.studio.data.borrow_mut().real = now.spots.iter().map(|s| s.target.to_lowercase()).collect();
            a.edit(|l| {
                (now.icon_size, now.spacing) = (l.icon_size, l.spacing);
                *l = now;
            });
        })
    });
    w.on_add_group(|| {
        with_app(|a| {
            let lang = a.state.borrow().settings.language.clone();
            let mut added = None;
            a.edit(|l| {
                let color = SWATCHES[l.groups.len() % SWATCHES.len()];
                added = l.add_group(tr(&lang, "New group"), color.into());
            });
            a.studio.data.borrow_mut().selected = added;
            a.studio_refresh();
        })
    });
    w.on_compare(|| {
        with_app(|a| {
            let comparing = a.studio.data.borrow().compare.is_some();
            let now = (!comparing).then(|| a.desktop_now());
            a.studio.data.borrow_mut().compare = now;
            a.studio_refresh();
        })
    });
    w.on_rename_group(|name| with_app(|a| a.selected_group(|g| g.name = name.chars().take(40).collect())));
    w.on_group_alpha(|v| with_app(|a| a.selected_group(|g| g.opacity = v.clamp(5, 95) as u32)));
    w.on_group_color(|i| {
        with_app(|a| {
            if let Some(color) = SWATCHES.get(i as usize) {
                a.selected_group(|g| g.color = (*color).into());
                a.gesture_end();
            }
        })
    });
    w.on_delete_group(|| {
        with_app(|a| {
            let Some(i) = a.studio.data.borrow_mut().selected.take() else { return };
            a.edit(|l| {
                if i < l.groups.len() {
                    l.groups.remove(i);
                }
            });
        })
    });
    w.on_sizes_changed(|| with_app(|a| a.sizes_changed()));
    w.on_save_workspace(|name| {
        with_app(|a| {
            if a.studio.data.borrow_mut().store.save(&name) {
                a.studio_save();
                a.studio_refresh();
            }
        })
    });
    w.on_load_workspace(|i| {
        with_app(|a| {
            let layout = a.studio.data.borrow().store.saved.get(i as usize).map(|w| w.layout.clone());
            if let Some(layout) = layout {
                a.studio.data.borrow_mut().selected = None;
                a.edit(|l| *l = layout);
            }
        })
    });
    w.on_delete_workspace(|| {
        with_app(|a| {
            let at = a.studio.window.borrow().as_ref().map_or(-1, |w| w.get_workspace_index());
            let removed = {
                let mut d = a.studio.data.borrow_mut();
                let ok = at >= 0 && (at as usize) < d.store.saved.len();
                if ok {
                    d.store.saved.remove(at as usize);
                }
                ok
            };
            if removed {
                a.studio_save();
                a.studio_refresh();
            }
        })
    });
    w.on_choose_wallpaper(|| {
        with_app(|a| {
            let Some(path) = rfd::FileDialog::new().add_filter("Images", &["jpg", "jpeg", "png", "bmp", "webp"]).pick_file() else { return };
            match path.to_str().filter(|p| crate::security::is_local_path(p)) {
                Some(p) => {
                    let p = p.to_owned();
                    a.edit(|l| l.wallpaper = p);
                }
                None => a.studio_status("Choose a picture stored on this computer."),
            }
        })
    });
    w.on_clear_wallpaper(|| with_app(|a| a.edit(|l| l.wallpaper.clear())));
    w.on_theme_picked(|i| {
        with_app(|a| {
            if let Some(t) = THEMES.get(i as usize) {
                a.change_look(|s| s.theme = t.id.into());
                a.studio_refresh();
            }
        })
    });
    w.on_transparency_picked(|v| {
        with_app(|a| {
            a.change_look(|s| s.opacity = v.clamp(40, 100));
            a.style(true);
            a.studio_refresh();
        })
    });
    w.on_apply(|| with_app(|a| a.apply_to_desktop()));
    w.on_restore(|| with_app(|a| a.restore_desktop()));
    w.window().on_close_requested(|| {
        Timer::single_shot(Duration::ZERO, || {
            with_app(|a| {
                a.gesture_end();
                a.studio.window.borrow_mut().take();
            })
        });
        slint::CloseRequestResponse::HideWindow
    });
}
