//! The controller's side of themes, backgrounds, profiles and removal.
use super::*;
use crate::appearance::{self, Job, Profile};
use crate::{BgPrefs, ColorRow, Theme};
use slint::{ComponentHandle, Global};

const PROFILES_KEY: &str = "profiles";
const MAX_PROFILE_BYTES: u64 = 2 * 1024 * 1024;

/// What a profile holds: the look, without desktop entries or other data.
fn look_of(s: &Settings) -> Settings {
    let mut look = Settings::default();
    look.apply_appearance(s);
    look
}

/// A shared file must not reveal where the person keeps pictures.
fn for_export(profile: &Profile) -> Profile {
    let mut out = Profile { name: profile.name.clone(), settings: look_of(&profile.settings) };
    out.settings.backgrounds.retain(|_, b| b.path.starts_with("preset:"));
    out
}

fn color(c: appearance::Rgb) -> slint::Color {
    slint::Color::from_rgb_u8(c[0], c[1], c[2])
}

const WALLPAPER_KEY: &str = "previous_wallpaper";

/// Each window holds its own copy of the palette.
pub(super) fn paint<T: ComponentHandle>(window: &T, s: &Settings)
where
    for<'a> Theme<'a>: Global<'a, T>,
{
    let p = appearance::palette(s);
    let t = window.global::<Theme>();
    t.set_bg(color(p.bg));
    t.set_panel_bg(color(p.panel));
    t.set_dock_bg(color(p.dock));
    t.set_surface(color(p.surface));
    t.set_hover(color(p.hover));
    t.set_line(color(p.line));
    t.set_text(color(p.text));
    t.set_muted(color(p.muted));
    t.set_accent(color(p.accent));
    t.set_accent2(color(p.accent2));
    t.set_danger(color(if p.light { [176, 0, 32] } else { [255, 128, 135] }));
    t.set_radius(s.radius as f32);
    t.set_light(p.light);
    let still = !s.animations || s.low_effects;
    t.set_motion(if still { 0.0 } else { s.anim_speed as f32 / 100.0 });
}

impl App {
    pub(super) fn paint_all(&self) {
        let s = self.state.borrow().settings.clone();
        paint(&self.dock, &s);
        paint(&self.panel, &s);
        for b in self.boxes.borrow().iter() {
            paint(&b.window, &s);
        }
        if let Some(w) = self.settings_window.borrow().as_ref() {
            paint(w, &s);
        }
        if let Some(w) = self.studio.window.borrow().as_ref() {
            paint(w, &s);
        }
    }

    /// The finished background for an area, or `None` while it is being made
    /// (or when the area has no picture).
    pub(super) fn wallpaper(&self, area: &str, width: i32, height: i32) -> Option<Image> {
        let job = {
            let st = self.state.borrow();
            let background = appearance::background_for(&st.settings, area)?.clone();
            let p = appearance::palette(&st.settings);
            let base = match area {
                "dock" => p.dock,
                _ => p.panel,
            };
            Job { background, width: width.max(1) as u32, height: height.max(1) as u32, base }
        };
        let key = job.key();
        let mut st = self.state.borrow_mut();
        match st.wallpapers.get(&key) {
            Some(found) => found.clone(),
            None => {
                st.wallpapers.insert(key, None);
                self.painter.request(job);
                None
            }
        }
    }

    pub(super) fn wallpaper_ready(&self, job: Job, picture: Option<image::RgbaImage>) {
        let image = picture.map(|p| {
            let buffer = slint::SharedPixelBuffer::<slint::Rgba8Pixel>::clone_from_slice(p.as_raw(), p.width(), p.height());
            Image::from_rgba8(buffer)
        });
        if image.is_none() {
            self.settings_status("The background picture could not be read; the plain colour is shown.");
        }
        {
            let mut st = self.state.borrow_mut();
            // Keep only what is likely to be on screen.
            if st.wallpapers.len() > 12 {
                st.wallpapers.retain(|_, v| v.is_none());
            }
            st.wallpapers.insert(job.key(), image);
        }
        self.apply_dock_wallpaper();
        if self.panel_open.get() {
            self.fill_panel();
        }
        self.refresh_board(true);
        self.studio_picture();
    }

    pub(super) fn apply_dock_wallpaper(&self) {
        let (rect, collapsed) = {
            let st = self.state.borrow();
            (st.dock_rect, st.collapsed)
        };
        let picture = if collapsed { None } else { self.wallpaper("dock", rect.w, rect.h) };
        self.dock.set_has_wallpaper(picture.is_some());
        self.dock.set_wallpaper(picture.unwrap_or_default());
    }

    /// Applies a change of look everywhere.
    pub(super) fn restyle(&self) {
        // Pictures may have changed on disk or no longer be wanted.
        self.state.borrow_mut().wallpapers.clear();
        self.paint_all();
        self.refresh_dock();
        self.layout_dock();
        self.refresh_board(true);
        self.sync_settings_window();
    }

    pub(super) fn change_look(&self, change: impl FnOnce(&mut Settings)) {
        let s = {
            let mut st = self.state.borrow_mut();
            change(&mut st.settings);
            st.settings = st.settings.clone().sanitized();
            st.settings.clone()
        };
        self.report_status(self.db.save_settings(&s).map_err(|e| e.to_string()));
        self.restyle();
    }

    fn report_status(&self, result: Result<(), String>) {
        match result {
            Ok(()) => self.settings_status("✓"),
            Err(e) => self.settings_status(&e),
        }
    }

    pub(super) fn run_schedule(&self) {
        let wanted = {
            let st = self.state.borrow();
            let s = &st.settings;
            if s.schedule_mode == 0 {
                return;
            }
            let system = (s.schedule_mode == 2).then(platform::system_uses_light).flatten();
            match appearance::scheduled_theme(s, platform::local_hour(), system) {
                // Only when the schedule moves on, so a manual choice stands until then.
                Some(t) if t != s.schedule_applied => t.to_owned(),
                _ => return,
            }
        };
        self.change_look(|s| {
            s.theme = wanted.clone();
            s.schedule_applied = wanted;
            s.colors.clear();
        });
    }

    pub(super) fn cycle_layout(&self) {
        let Some(id) = self.state.borrow().active else { return };
        let next = (self.panel.get_arrangement() + 1) % 4;
        let s = {
            let mut st = self.state.borrow_mut();
            st.settings.layouts.insert(id.to_string(), next);
            st.settings.clone()
        };
        let _ = self.db.save_settings(&s);
        self.fill_panel();
        self.style(true);
    }

    // ------------------------------------------------------------ settings pages

    pub(super) fn sync_look(&self, w: &SettingsWindow) {
        let s = self.state.borrow().settings.clone();
        paint(w, &s);
        w.set_theme_names(model(appearance::THEMES.iter().map(|t| SharedString::from(t.name)).collect()));
        let swatches = appearance::THEMES.iter().flat_map(|t| [t.colors[0], t.colors[6]]);
        w.set_theme_swatches(model(swatches.map(|v| parse_color(&format!("{v:06x}"))).collect()));
        w.set_preset_names(model(appearance::PRESETS.iter().map(|p| SharedString::from(p.1)).collect()));
        w.set_has_system_theme(cfg!(windows));
        let p = appearance::palette(&s);
        let current = [p.accent, p.accent2, p.bg, p.panel, p.dock, p.text, p.muted, p.line];
        let rows = appearance::ROLES
            .iter()
            .zip(current)
            .map(|((key, name), value)| ColorRow {
                key: (*key).into(),
                name: crate::i18n::tr(&s.language, name).into(),
                value: color(value),
                hex: appearance::to_hex(value).into(),
                changed: s.colors.contains_key(*key),
            })
            .collect();
        w.set_colors(model(rows));
        self.sync_background(w, &s);
        let names = self.profiles().into_iter().map(|p| SharedString::from(p.name)).collect::<Vec<_>>();
        if w.get_selected_profile() >= names.len() as i32 {
            w.set_selected_profile(-1);
        }
        w.set_profiles(model(names));
    }

    fn sync_background(&self, w: &SettingsWindow, s: &Settings) {
        let area = appearance::AREAS[w.get_area().clamp(0, 3) as usize];
        let own = s.backgrounds.get(area);
        let b = own.cloned().unwrap_or_default();
        let source = match own {
            None => crate::i18n::tr(&s.language, "No picture for this area"),
            Some(b) => appearance::PRESETS.iter().find(|p| p.0 == b.path).map_or_else(|| clean_label(&b.path), |p| p.1.into()),
        };
        let missing = own.is_some_and(|b| !b.path.starts_with("preset:") && !Path::new(&b.path).is_file());
        let source = if missing { format!("{} {source}", crate::i18n::tr(&s.language, "Missing:")) } else { source };
        w.set_background_prefs(BgPrefs {
            source: source.into(),
            fit: b.fit,
            brightness: b.brightness,
            opacity: b.opacity,
            blur: b.blur,
            tint: b.tint.into(),
            tint_amount: b.tint_amount,
            x: b.x,
            y: b.y,
        });
    }

    fn selected_area(&self) -> Option<&'static str> {
        let i = self.settings_window.borrow().as_ref().map(|w| w.get_area())?;
        appearance::AREAS.get(i as usize).copied()
    }

    fn set_background_source(&self, path: String) {
        let Some(area) = self.selected_area() else { return };
        self.change_look(|s| {
            let b = s.backgrounds.entry(area.into()).or_default();
            b.path = path;
        });
    }

    fn choose_background(&self) {
        let picked = rfd::FileDialog::new().add_filter("Image", &["jpg", "jpeg", "png", "webp", "bmp"]).pick_file();
        let Some(path) = picked else { return };
        let path = path.to_string_lossy().into_owned();
        if is_remote_path(&path) {
            return self.settings_status("Choose a picture stored on this computer.");
        }
        self.set_background_source(path);
    }

    fn apply_background(&self) {
        let Some(p) = self.settings_window.borrow().as_ref().map(|w| w.get_background_prefs()) else { return };
        let Some(area) = self.selected_area() else { return };
        self.change_look(|s| {
            // Without a picture there is nothing to adjust.
            if let Some(b) = s.backgrounds.get_mut(area) {
                b.fit = p.fit;
                b.brightness = p.brightness;
                b.opacity = p.opacity;
                b.blur = p.blur;
                b.tint = p.tint.to_string();
                b.tint_amount = p.tint_amount;
                b.x = p.x;
                b.y = p.y;
            }
        });
    }

    // ------------------------------------------------------------ profiles

    fn profiles(&self) -> Vec<Profile> {
        self.db.value(PROFILES_KEY).ok().flatten().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
    }

    fn save_profiles(&self, list: &[Profile]) {
        let result = serde_json::to_string(list)
            .map_err(|e| e.to_string())
            .and_then(|t| self.db.set_value(PROFILES_KEY, &t).map_err(|e| e.to_string()));
        self.report_status(result);
        self.sync_settings_window();
    }

    fn profile_name(list: &[Profile], wanted: &str) -> String {
        let base = clean_label(wanted.trim());
        let base = if base.is_empty() { "Profile".to_owned() } else { base };
        let mut name = base.clone();
        let mut n = 2;
        while list.iter().any(|p| p.name == name) {
            name = format!("{base} {n}");
            n += 1;
        }
        name
    }

    fn new_profile(&self, name: &str) {
        let mut list = self.profiles();
        let name = Self::profile_name(&list, name);
        list.push(Profile { name, settings: look_of(&self.state.borrow().settings) });
        if let Some(w) = self.settings_window.borrow().as_ref() {
            w.set_selected_profile(list.len() as i32 - 1);
        }
        self.save_profiles(&list);
    }

    fn profile_action(&self, action: &str, index: usize, name: &str) {
        let mut list = self.profiles();
        if index >= list.len() {
            return;
        }
        match action {
            "apply" => {
                let from = list[index].settings.clone().sanitized();
                // A chosen profile is a manual choice: it ends automatic switching.
                return self.change_look(|s| {
                    s.apply_appearance(&from);
                    s.schedule_mode = 0;
                });
            }
            "update" => list[index].settings = look_of(&self.state.borrow().settings),
            "rename" => {
                let others: Vec<Profile> = list.iter().enumerate().filter(|(i, _)| *i != index).map(|(_, p)| p.clone()).collect();
                list[index].name = Self::profile_name(&others, name);
            }
            "duplicate" => {
                let mut copy = list[index].clone();
                copy.name = Self::profile_name(&list, &copy.name);
                list.insert(index + 1, copy);
            }
            "delete" => {
                list.remove(index);
                if let Some(w) = self.settings_window.borrow().as_ref() {
                    w.set_selected_profile(-1);
                }
            }
            "export" => {
                let Some(path) = rfd::FileDialog::new().add_filter("JSON", &["json"]).set_file_name("vyron-profile.json").save_file() else { return };
                let result = serde_json::to_string_pretty(&for_export(&list[index])).map_err(|e| e.to_string()).and_then(|t| std::fs::write(path, t).map_err(|e| e.to_string()));
                return self.report_status(result);
            }
            _ => return,
        }
        self.save_profiles(&list);
    }

    fn import_profile(&self) {
        let Some(path) = rfd::FileDialog::new().add_filter("JSON", &["json"]).pick_file() else { return };
        match read_profile(&path) {
            Ok(mut p) => {
                let mut list = self.profiles();
                p.name = Self::profile_name(&list, &p.name);
                list.push(p);
                self.save_profiles(&list);
            }
            Err(e) => self.settings_status(&e),
        }
    }

    // ------------------------------------------------------------ restore and remove

    fn restore_appearance(&self) {
        self.change_look(|s| {
            s.apply_appearance(&Settings::default());
            s.schedule_mode = 0;
        });
    }

    fn undo_appearance(&self) {
        let Some(before) = self.state.borrow().undo.clone() else { return };
        self.change_look(|s| {
            s.apply_appearance(&before);
            s.schedule_mode = before.schedule_mode;
        });
    }

    fn removal_preview(&self, delete_data: bool) {
        if let Some(w) = self.settings_window.borrow().as_ref() {
            w.set_removal_list(crate::removal::plan(&self.dir, delete_data).join("\n").into());
            w.set_removal_asked(true);
        }
    }

    fn remove_vyron(&self, delete_data: bool) {
        // Never leave someone with a hidden desktop and no program to restore it.
        if let Some(e) = restore_icons(&self.db) {
            return self.settings_status(&format!("Not removed: the desktop icons could not be restored ({e})."));
        }
        self.state.borrow_mut().remove = Some(delete_data);
        let _ = slint::quit_event_loop();
    }

    /// Sets the system wallpaper to a picture the person picks. The first
    /// wallpaper is remembered so that it can be restored.
    fn wallpaper_choose(&self) {
        let Some(path) = rfd::FileDialog::new().add_filter("Images", &["jpg", "jpeg", "png", "bmp", "webp"]).pick_file() else { return };
        let Some(path) = path.to_str().filter(|p| crate::security::is_local_path(p) && path.is_file()).map(str::to_owned) else {
            self.settings_status("Choose a picture stored on this computer.");
            return;
        };
        let previous = platform::wallpaper();
        let result = platform::set_wallpaper(&path);
        if result.is_ok() && self.db.value(WALLPAPER_KEY).ok().flatten().is_none() {
            if let Some(previous) = previous {
                let _ = self.db.set_value(WALLPAPER_KEY, &previous);
            }
        }
        self.report(result);
    }

    fn wallpaper_restore(&self) {
        // An empty value is the plain desktop colour.
        let Some(previous) = self.db.value(WALLPAPER_KEY).ok().flatten() else { return };
        let result = if !previous.is_empty() && !crate::security::is_local_path(&previous) { Err("The previous wallpaper is on a network drive.".into()) } else { platform::set_wallpaper(&previous) };
        self.report(result);
    }

    pub(super) fn connect_look(w: &SettingsWindow) {
        w.on_theme_picked(|i| {
            with_app(|a| {
                let Some(t) = appearance::THEMES.get(i as usize) else { return };
                a.change_look(|s| {
                    s.theme = t.id.into();
                    s.colors.clear();
                    s.schedule_mode = 0;
                });
            })
        });
        w.on_color_set(|key, hex| {
            with_app(|a| match appearance::parse_hex(&hex) {
                Some(c) => a.change_look(|s| {
                    s.colors.insert(key.to_string(), appearance::to_hex(c));
                }),
                None => a.settings_status("Use a colour code like #1a2b3c."),
            })
        });
        w.on_colors_reset(|| with_app(|a| a.change_look(|s| s.colors.clear())));
        w.on_area_picked(|_| with_app(|a| a.sync_settings_window()));
        w.on_bg_apply(|| with_app(|a| a.apply_background()));
        w.on_bg_choose(|| with_app(|a| a.choose_background()));
        w.on_bg_preset(|i| {
            with_app(|a| {
                if let Some(p) = appearance::PRESETS.get(i as usize) {
                    a.set_background_source(p.0.into());
                }
            })
        });
        w.on_bg_clear(|| {
            with_app(|a| {
                if let Some(area) = a.selected_area() {
                    a.change_look(|s| {
                        s.backgrounds.remove(area);
                    });
                }
            })
        });
        w.on_profile_new(|name| with_app(|a| a.new_profile(&name)));
        w.on_profile_action(|action, i, name| with_app(|a| a.profile_action(&action, i.max(0) as usize, &name)));
        w.on_profile_import(|| with_app(|a| a.import_profile()));
        w.on_restore_appearance(|| with_app(|a| a.restore_appearance()));
        w.on_undo_appearance(|| with_app(|a| a.undo_appearance()));
        w.set_can_set_wallpaper(platform::CAN_SET_WALLPAPER);
        w.on_reset_boxes(|| with_app(|a| a.reset_boxes()));
        w.on_wallpaper_choose(|| with_app(|a| a.wallpaper_choose()));
        w.on_wallpaper_restore(|| with_app(|a| a.wallpaper_restore()));
        w.on_removal_preview(|data| with_app(|a| a.removal_preview(data)));
        w.on_remove_vyron(|data| with_app(|a| a.remove_vyron(data)));
    }
}

fn read_profile(path: &Path) -> Result<Profile, String> {
    let meta = std::fs::metadata(path).map_err(|e| e.to_string())?;
    if !meta.is_file() || meta.len() > MAX_PROFILE_BYTES {
        return Err("This is not a VYRON profile.".into());
    }
    let text = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
    let mut p: Profile = serde_json::from_str(&text).map_err(|e| format!("Not a valid profile: {e}"))?;
    p.settings = p.settings.sanitized();
    Ok(p)
}
