//! The canvas behind Desktop Studio: a picture of the desktop that can be
//! rearranged freely. Everything here is a preview; positions are fractions of
//! the desktop (0..1) so that a layout fits any screen size.
use crate::board;
use crate::model::{Found, ItemKind};
use serde::{Deserialize, Serialize};

pub const MAX_SPOTS: usize = 600;
pub const MAX_GROUPS: usize = 40;
pub const MAX_WORKSPACES: usize = 20;
const HISTORY: usize = 80;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Spot {
    pub target: String,
    pub name: String,
    pub kind: ItemKind,
    pub icon: String,
    pub mtime: i64,
    pub x: f32,
    pub y: f32,
}

impl Default for Spot {
    fn default() -> Self {
        Spot { target: String::new(), name: String::new(), kind: ItemKind::File, icon: String::new(), mtime: 0, x: 0.0, y: 0.0 }
    }
}

impl Spot {
    pub fn new(f: &Found, x: f32, y: f32) -> Self {
        Spot { target: f.target.clone(), name: f.name.clone(), kind: f.kind, icon: f.icon.clone(), mtime: f.mtime, x, y }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Group {
    pub id: u32,
    pub name: String,
    pub color: String,
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
    /// Percent.
    pub opacity: u32,
}

impl Default for Group {
    fn default() -> Self {
        Group { id: 0, name: String::new(), color: "#38bdf8".into(), x: 0.05, y: 0.05, w: 0.25, h: 0.3, opacity: 30 }
    }
}

impl Group {
    fn holds(&self, x: f32, y: f32) -> bool {
        x >= self.x && x <= self.x + self.w && y >= self.y && y <= self.y + self.h
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Layout {
    pub icon_size: u32,
    pub spacing: u32,
    pub spots: Vec<Spot>,
    pub groups: Vec<Group>,
    /// A picture for the preview, set as the wallpaper only on Apply.
    pub wallpaper: String,
}

impl Default for Layout {
    fn default() -> Self {
        Layout { icon_size: 48, spacing: 16, spots: Vec::new(), groups: Vec::new(), wallpaper: String::new() }
    }
}

fn unit(v: f32) -> f32 {
    if v.is_finite() { v.clamp(0.0, 1.0) } else { 0.0 }
}

impl Layout {
    /// Layouts are read back from the database, so every value is checked.
    pub fn sanitized(mut self) -> Self {
        self.icon_size = self.icon_size.clamp(24, 96);
        self.spacing = self.spacing.min(48);
        self.spots.retain(|s| !s.target.is_empty() && s.target.len() <= 1024 && s.name.len() <= 512 && s.icon.len() <= 1024);
        self.spots.truncate(MAX_SPOTS);
        for s in &mut self.spots {
            (s.x, s.y) = (unit(s.x), unit(s.y));
        }
        self.groups.truncate(MAX_GROUPS);
        for (i, g) in self.groups.iter_mut().enumerate() {
            g.id = i as u32 + 1;
            g.name = g.name.chars().filter(|c| !c.is_control()).take(40).collect();
            if crate::appearance::parse_hex(&g.color).is_none() {
                g.color = Group::default().color;
            }
            g.w = unit(g.w).max(0.08);
            g.h = unit(g.h).max(0.08);
            g.x = unit(g.x).min(1.0 - g.w);
            g.y = unit(g.y).min(1.0 - g.h);
            g.opacity = g.opacity.clamp(5, 95);
        }
        if self.wallpaper.len() > 1024 || (!self.wallpaper.is_empty() && !crate::security::is_local_path(&self.wallpaper)) {
            self.wallpaper.clear();
        }
        self
    }

    pub fn move_spot(&mut self, i: usize, dx: f32, dy: f32) {
        if let Some(s) = self.spots.get_mut(i) {
            (s.x, s.y) = (unit(s.x + dx), unit(s.y + dy));
        }
    }

    /// The spots lying on group `i`; they travel with it.
    pub fn members(&self, i: usize) -> Vec<usize> {
        let Some(g) = self.groups.get(i) else { return Vec::new() };
        (0..self.spots.len()).filter(|&s| g.holds(self.spots[s].x, self.spots[s].y)).collect()
    }

    pub fn move_group(&mut self, i: usize, members: &[usize], dx: f32, dy: f32) {
        let Some(g) = self.groups.get_mut(i) else { return };
        let dx = dx.clamp(-g.x, (1.0 - g.w - g.x).max(0.0));
        let dy = dy.clamp(-g.y, (1.0 - g.h - g.y).max(0.0));
        g.x += dx;
        g.y += dy;
        for &s in members {
            self.move_spot(s, dx, dy);
        }
    }

    pub fn resize_group(&mut self, i: usize, dw: f32, dh: f32) {
        if let Some(g) = self.groups.get_mut(i) {
            // Not `clamp`: at the edge the room left can round to just under the minimum.
            g.w = (g.w + dw).min(1.0 - g.x).max(0.08);
            g.h = (g.h + dh).min(1.0 - g.y).max(0.08);
            (g.x, g.y) = (g.x.min(1.0 - g.w), g.y.min(1.0 - g.h));
        }
    }

    pub fn add_group(&mut self, name: String, color: String) -> Option<usize> {
        if self.groups.len() >= MAX_GROUPS {
            return None;
        }
        let id = self.groups.iter().map(|g| g.id).max().unwrap_or(0) + 1;
        let step = (self.groups.len() % 8) as f32 * 0.03;
        self.groups.push(Group { id, name, color, x: 0.3 + step, y: 0.2 + step, ..Group::default() });
        Some(self.groups.len() - 1)
    }

    pub fn add_spot(&mut self, f: &Found) -> bool {
        if self.spots.len() >= MAX_SPOTS || self.spots.iter().any(|s| s.target == f.target) {
            return false;
        }
        let n = self.spots.len() % 30;
        self.spots.push(Spot::new(f, 0.35 + (n % 10) as f32 * 0.03, 0.4 + (n / 10) as f32 * 0.08));
        true
    }

    /// Sorts everything into one group per kind, laid out in columns.
    /// `screen` is the desktop size in pixels; `name` translates group names.
    pub fn arrange(&mut self, screen: (f32, f32), name: impl Fn(&str) -> String) {
        let found: Vec<Found> = self
            .spots
            .iter()
            .map(|s| Found { name: s.name.clone(), target: s.target.clone(), kind: s.kind, icon: s.icon.clone(), detail: String::new(), mtime: s.mtime })
            .collect();
        let grouped = board::group(found, |_| None);
        let (sw, sh) = (screen.0.max(320.0), screen.1.max(240.0));
        let cell_w = (self.icon_size + self.spacing + 36) as f32;
        let cell_h = (self.icon_size + self.spacing + 30) as f32;
        let (margin, title) = (16.0, 34.0);
        let columns = 4.0_f32.min(((sw / 4.0 - margin * 2.0) / cell_w).floor().max(1.0));
        let width = columns * cell_w + margin;
        let (mut x, mut y) = (margin, margin);
        self.groups.clear();
        let mut spots = Vec::with_capacity(self.spots.len());
        for (kind, entries) in grouped {
            let rows = (entries.len() as f32 / columns).ceil().max(1.0);
            let height = rows * cell_h + title;
            if y > margin && y + height > sh {
                x += width + margin;
                y = margin;
            }
            let (english, color) = board::GROUPS[kind];
            self.groups.push(Group {
                id: self.groups.len() as u32 + 1,
                name: name(english),
                color: format!("#{color:06x}"),
                x: unit(x / sw),
                y: unit(y / sh),
                w: unit(width / sw),
                h: unit(height / sh),
                opacity: 30,
            });
            for (n, f) in entries.iter().enumerate() {
                let (column, row) = ((n % columns as usize) as f32, (n / columns as usize) as f32);
                let px = x + margin / 2.0 + column * cell_w;
                let py = y + title + row * cell_h;
                spots.push(Spot::new(f, unit(px / sw), unit(py / sh)));
            }
            y += height + margin;
        }
        self.spots = spots;
        *self = std::mem::take(self).sanitized();
    }
}

/// Undo and redo. One step per finished action, not per pointer movement.
#[derive(Default)]
pub struct History {
    past: Vec<Layout>,
    future: Vec<Layout>,
}

impl History {
    pub fn record(&mut self, before: Layout, after: &Layout) {
        if before == *after {
            return;
        }
        self.past.push(before);
        if self.past.len() > HISTORY {
            self.past.remove(0);
        }
        self.future.clear();
    }

    pub fn undo(&mut self, current: &mut Layout) -> bool {
        let Some(previous) = self.past.pop() else { return false };
        self.future.push(std::mem::replace(current, previous));
        true
    }

    pub fn redo(&mut self, current: &mut Layout) -> bool {
        let Some(next) = self.future.pop() else { return false };
        self.past.push(std::mem::replace(current, next));
        true
    }

    pub fn can_undo(&self) -> bool {
        !self.past.is_empty()
    }

    pub fn can_redo(&self) -> bool {
        !self.future.is_empty()
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Workspace {
    pub name: String,
    pub layout: Layout,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Store {
    pub current: Layout,
    pub saved: Vec<Workspace>,
}

impl Store {
    pub fn sanitized(mut self) -> Self {
        self.current = self.current.sanitized();
        self.saved.truncate(MAX_WORKSPACES);
        for w in &mut self.saved {
            w.name = w.name.chars().filter(|c| !c.is_control()).take(40).collect();
            w.layout = std::mem::take(&mut w.layout).sanitized();
        }
        self.saved.retain(|w| !w.name.is_empty());
        self
    }

    /// Saves the current layout under `name`, replacing one of the same name.
    pub fn save(&mut self, name: &str) -> bool {
        let name: String = name.trim().chars().filter(|c| !c.is_control()).take(40).collect();
        if name.is_empty() {
            return false;
        }
        if let Some(i) = self.saved.iter().position(|w| w.name == name) {
            self.saved[i].layout = self.current.clone();
        } else if self.saved.len() < MAX_WORKSPACES {
            self.saved.push(Workspace { name, layout: self.current.clone() });
        } else {
            return false;
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn found(name: &str, kind: ItemKind) -> Found {
        Found::new(name, format!("/desk/{name}"), kind)
    }

    #[test]
    fn groups_carry_their_icons_and_stay_on_screen() {
        let mut l = Layout::default();
        l.add_group("Work".into(), "#ffffff".into());
        l.add_spot(&found("a.txt", ItemKind::File));
        l.add_spot(&found("b.txt", ItemKind::File));
        (l.spots[0].x, l.spots[0].y) = (0.35, 0.25);
        (l.spots[1].x, l.spots[1].y) = (0.9, 0.9);
        let members = l.members(0);
        assert_eq!(members, [0]);
        l.move_group(0, &members, -5.0, 5.0);
        assert!(l.groups[0].x.abs() < 1e-6 && l.groups[0].y + l.groups[0].h <= 1.0 + 1e-6);
        assert!((l.spots[0].x - 0.05).abs() < 1e-5);
        assert_eq!(l.spots[1].x, 0.9);
        assert!(!l.add_spot(&found("a.txt", ItemKind::File)), "no duplicates");
    }

    #[test]
    fn resizing_at_the_edge_is_safe() {
        let mut l = Layout::default();
        l.add_group("g".into(), "#ffffff".into());
        l.resize_group(0, -1.0, -1.0);
        l.move_group(0, &[], 1.0, 1.0);
        l.resize_group(0, 1.0, 1.0);
        l.resize_group(0, -1.0, 0.0);
        let g = &l.groups[0];
        assert!(g.x + g.w <= 1.0 + 1e-6 && g.w >= 0.08);
    }

    #[test]
    fn undo_and_redo() {
        let (mut l, mut h) = (Layout::default(), History::default());
        let before = l.clone();
        l.add_spot(&found("a.txt", ItemKind::File));
        h.record(before, &l);
        assert!(h.undo(&mut l) && l.spots.is_empty());
        assert!(h.redo(&mut l) && l.spots.len() == 1);
        h.record(l.clone(), &l);
        assert!(!h.can_redo());
    }

    #[test]
    fn arrange_groups_by_kind() {
        let mut l = Layout::default();
        for f in [found("p.png", ItemKind::File), found("d.pdf", ItemKind::File), found("Folder", ItemKind::Folder)] {
            l.add_spot(&f);
        }
        l.arrange((1920.0, 1040.0), |n| n.to_owned());
        assert_eq!(l.spots.len(), 3);
        assert!(!l.groups.is_empty());
        for s in &l.spots {
            assert!(l.groups.iter().any(|g| g.holds(s.x, s.y)), "{}", s.name);
        }
    }

    #[test]
    fn damaged_layouts_are_repaired() {
        let json = r#"{"current":{"icon_size":9000,"spots":[{"target":"x","x":7.5,"y":-1}],"groups":[{"w":5,"x":3,"color":"red"}]}}"#;
        let l = serde_json::from_str::<Store>(json).unwrap().sanitized().current;
        assert_eq!(l.icon_size, 96);
        assert_eq!((l.spots[0].x, l.spots[0].y), (1.0, 0.0));
        assert!(l.groups[0].x + l.groups[0].w <= 1.0 && l.groups[0].color.starts_with('#'));
    }
}
