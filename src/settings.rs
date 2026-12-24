//! User preferences. Stored as key/value rows so new versions never lose old values.
use crate::appearance::{Background, THEMES};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    pub auto_hide: bool,
    pub click_to_open: bool,
    pub animations: bool,
    pub hover_delay_ms: i32,
    pub hide_delay_ms: i32,
    pub icon_size: i32,
    /// Extra space between dock icons; controls dock width.
    pub spacing: i32,
    /// 0 = left, 1 = centre, 2 = right
    pub align: i32,
    pub bottom_gap: i32,
    pub monitor: i32,
    pub opacity: i32,
    /// English unless the person chooses another language.
    pub language: String,
    pub vertical: bool,
    /// A locked dock cannot be dragged.
    pub locked: bool,
    /// Where the user dragged the dock (physical pixels); `None` = automatic.
    pub position: Option<(i32, i32)>,
    pub desktop_hidden: bool,
    /// Show the grouped desktop boxes while the icons are hidden.
    pub board: bool,

    // ---- desktop boxes ----
    /// Box key (`g0`… for automatic groups, `c<id>` for categories) → where it was dragged.
    pub box_positions: BTreeMap<String, (i32, i32)>,
    pub hidden_boxes: BTreeSet<String>,
    /// Targets the person chose not to see on the desktop. Files are untouched.
    pub hidden_entries: BTreeSet<String>,
    /// Categories shown as boxes on the desktop.
    pub pinned_boxes: Vec<i64>,
    /// Desktop entry → the box it was dragged to.
    pub box_overrides: BTreeMap<String, String>,

    // ---- appearance ----
    pub theme: String,
    /// Colour role → `#rrggbb`, over the theme's own.
    pub colors: BTreeMap<String, String>,
    pub radius: i32,
    /// 0 = compact, 1 = comfortable, 2 = spacious
    pub density: i32,
    pub dock_labels: bool,
    /// Extra dock height.
    pub dock_padding: i32,
    /// Percent; 0 stops all motion.
    pub anim_speed: i32,
    /// No animations and no background pictures.
    pub low_effects: bool,
    pub high_contrast: bool,
    /// Area → picture.
    pub backgrounds: BTreeMap<String, Background>,
    /// Category id → panel layout chosen by hand.
    pub layouts: BTreeMap<String, i32>,
    /// 0 = manual, 1 = balanced, 2 = adaptive
    pub adapt: i32,
    pub columns: i32,
    pub rows: i32,
    /// 0 = off, 1 = by time of day, 2 = follow the system's light/dark
    pub schedule_mode: i32,
    pub day_theme: String,
    pub night_theme: String,
    pub day_hour: i32,
    pub night_hour: i32,
    /// The theme the schedule last applied, so a manual choice stands until the next change.
    pub schedule_applied: String,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            auto_hide: false,
            click_to_open: false,
            animations: true,
            hover_delay_ms: 90,
            hide_delay_ms: 350,
            icon_size: 26,
            spacing: 6,
            align: 1,
            bottom_gap: 8,
            monitor: 0,
            opacity: 96,
            language: "en".into(),
            vertical: false,
            locked: true,
            position: None,
            desktop_hidden: false,
            board: true,
            box_positions: BTreeMap::new(),
            hidden_boxes: BTreeSet::new(),
            hidden_entries: BTreeSet::new(),
            pinned_boxes: Vec::new(),
            box_overrides: BTreeMap::new(),
            theme: "obsidian".into(),
            colors: BTreeMap::new(),
            radius: 14,
            density: 1,
            dock_labels: false,
            dock_padding: 0,
            anim_speed: 100,
            low_effects: false,
            high_contrast: false,
            backgrounds: BTreeMap::new(),
            layouts: BTreeMap::new(),
            adapt: 1,
            columns: 5,
            rows: 4,
            schedule_mode: 0,
            day_theme: "arctic".into(),
            night_theme: "obsidian".into(),
            day_hour: 7,
            night_hour: 19,
            schedule_applied: String::new(),
        }
    }
}

impl Settings {
    /// Keep values inside ranges the UI can draw, whatever was imported.
    pub fn sanitized(mut self) -> Self {
        self.hover_delay_ms = self.hover_delay_ms.clamp(0, 1500);
        self.hide_delay_ms = self.hide_delay_ms.clamp(100, 3000);
        self.icon_size = self.icon_size.clamp(20, 56);
        self.spacing = self.spacing.clamp(0, 32);
        self.align = self.align.clamp(0, 2);
        self.bottom_gap = self.bottom_gap.clamp(0, 200);
        self.monitor = self.monitor.clamp(0, 15);
        self.opacity = self.opacity.clamp(40, 100);
        if !crate::i18n::is_known(&self.language) {
            self.language = "en".into();
        }
        self.radius = self.radius.clamp(0, 22);
        self.density = self.density.clamp(0, 2);
        self.dock_padding = self.dock_padding.clamp(0, 24);
        self.anim_speed = self.anim_speed.clamp(0, 200);
        self.adapt = self.adapt.clamp(0, 2);
        self.columns = self.columns.clamp(3, 8);
        self.rows = self.rows.clamp(2, 8);
        self.schedule_mode = self.schedule_mode.clamp(0, 2);
        self.day_hour = self.day_hour.clamp(0, 23);
        self.night_hour = self.night_hour.clamp(0, 23);
        for theme in [&mut self.theme, &mut self.day_theme, &mut self.night_theme] {
            if !THEMES.iter().any(|t| t.id == theme.as_str()) {
                *theme = "obsidian".into();
            }
        }
        self.colors.retain(|k, v| crate::appearance::ROLES.iter().any(|r| r.0 == k) && crate::appearance::parse_hex(v).is_some());
        self.backgrounds = std::mem::take(&mut self.backgrounds)
            .into_iter()
            .filter(|(area, _)| crate::appearance::AREAS.contains(&area.as_str()))
            .filter_map(|(area, b)| Some((area, b.sanitized()?)))
            .collect();
        let short = |k: &String| k.len() <= 24;
        self.box_positions.retain(|k, v| short(k) && v.0.abs() <= 100_000 && v.1.abs() <= 100_000);
        while self.box_positions.len() > 200 {
            self.box_positions.pop_first();
        }
        self.hidden_boxes.retain(short);
        while self.hidden_boxes.len() > 200 {
            self.hidden_boxes.pop_first();
        }
        self.hidden_entries.retain(|k| k.len() <= 1024);
        while self.hidden_entries.len() > 2000 {
            self.hidden_entries.pop_first();
        }
        self.pinned_boxes.truncate(24);
        let mut seen = BTreeSet::new();
        self.pinned_boxes.retain(|id| seen.insert(*id));
        self.box_overrides.retain(|k, v| k.len() <= 1024 && short(v));
        while self.box_overrides.len() > 2000 {
            self.box_overrides.pop_first();
        }
        self.layouts.retain(|_, v| (0..4).contains(v));
        while self.layouts.len() > 500 {
            self.layouts.pop_first();
        }
        self
    }

    /// Takes only the look from another set of preferences (a profile).
    pub fn apply_appearance(&mut self, from: &Settings) {
        let f = from.clone();
        (self.theme, self.colors, self.radius, self.density) = (f.theme, f.colors, f.radius, f.density);
        (self.dock_labels, self.dock_padding, self.anim_speed, self.animations) = (f.dock_labels, f.dock_padding, f.anim_speed, f.animations);
        (self.low_effects, self.high_contrast, self.backgrounds, self.layouts) = (f.low_effects, f.high_contrast, f.backgrounds, f.layouts);
        (self.icon_size, self.spacing, self.bottom_gap, self.opacity) = (f.icon_size, f.spacing, f.bottom_gap, f.opacity);
        (self.adapt, self.columns, self.rows) = (f.adapt, f.columns, f.rows);
    }
}
