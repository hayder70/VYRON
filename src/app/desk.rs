//! The desktop boxes: the automatic groups and any category the person pinned
//! there. Boxes and their contents are only a view; no file is ever moved.
use super::*;

pub(super) struct DeskBox {
    pub key: String,
    pub window: BoxWindow,
    pub rect: Rect,
}

#[derive(Debug, Clone, PartialEq)]
pub(super) struct DeskEntry {
    pub found: Found,
    pub box_key: String,
    /// Set for an entry of a pinned category.
    pub item_id: Option<i64>,
}

struct Content {
    key: String,
    heading: String,
    color: slint::Color,
    entries: Vec<DeskEntry>,
}

/// A box can only show so much; the panel has the rest.
const MAX_PER_BOX: usize = 200;

/// Box key, cursor at the start, window origin at the start.
type Moving = (String, (i32, i32), (i32, i32));

thread_local! {
    /// The box being moved.
    static MOVING: RefCell<Option<Moving>> = const { RefCell::new(None) };
    /// The desktop entry being dragged.
    static CARRIED: RefCell<Option<DeskEntry>> = const { RefCell::new(None) };
}

impl App {
    fn desk_contents(&self) -> Vec<Content> {
        let (s, fullscreen) = {
            let st = self.state.borrow();
            (st.settings.clone(), st.hidden_for_fullscreen)
        };
        let mut out = Vec::new();
        if fullscreen {
            return out;
        }
        let boxes_wanted = s.desktop_hidden && s.board;
        if !boxes_wanted && s.pinned_boxes.is_empty() {
            return out;
        }
        let categories = self.categories();
        let pinned: Vec<&Category> = s.pinned_boxes.iter().filter_map(|id| categories.iter().find(|c| c.id == *id)).collect();
        // Where a dragged entry went, as long as that box still exists.
        let moved_away = |target: &str| {
            s.box_overrides.get(target).is_some_and(|key| {
                pinned.iter().any(|c| format!("c{}", c.id) == *key) && !s.hidden_boxes.contains(key)
            })
        };
        if boxes_wanted {
            #[allow(unused_mut)] // extended on Windows only
            let mut entries = files::desktop_entries(&platform::desktop_folders());
            #[cfg(windows)]
            entries.extend(launch::SHELL_PLACES.iter().map(|(n, u)| Found::new(*n, *u, ItemKind::Url)));
            entries.retain(|f| !s.hidden_entries.contains(&f.target) && !moved_away(&f.target));
            let chosen = |f: &Found| s.box_overrides.get(&f.target)?.strip_prefix('g')?.parse().ok();
            for (kind, group) in board::group(entries, chosen) {
                let key = format!("g{kind}");
                let (english, color) = board::GROUPS[kind];
                out.push(Content {
                    heading: tr(&s.language, english),
                    color: parse_color(&format!("{color:06x}")),
                    entries: group.into_iter().map(|found| DeskEntry { found, box_key: key.clone(), item_id: None }).collect(),
                    key,
                });
            }
        }
        for c in pinned {
            let key = format!("c{}", c.id);
            let entries = self
                .db
                .items(c.id, &c.sort)
                .unwrap_or_default()
                .into_iter()
                .filter(|i| !s.hidden_entries.contains(&i.target))
                .take(MAX_PER_BOX)
                .map(|i| DeskEntry {
                    item_id: Some(i.id),
                    box_key: key.clone(),
                    found: Found { name: i.name, target: i.target, kind: i.kind, icon: i.icon, detail: i.detail, mtime: i.mtime },
                })
                .collect();
            out.push(Content { heading: display_name(c, &s.language), color: parse_color(&c.color), entries, key });
        }
        out.retain(|c| !s.hidden_boxes.contains(&c.key));
        for c in &mut out {
            c.entries.truncate(MAX_PER_BOX);
        }
        out
    }

    /// The screen area boxes are stacked in: the work area without the dock.
    fn desk_area(&self) -> (Rect, f32) {
        let st = self.state.borrow();
        let (dock, work, scale) = (st.dock_rect, st.work, st.scale.max(0.5));
        let mut area = work;
        if st.settings.vertical {
            if dock.x + dock.w / 2 < work.x + work.w / 2 {
                area.x = dock.x + dock.w;
                area.w = work.x + work.w - area.x;
            } else {
                area.w = dock.x - work.x;
            }
        } else if dock.y + dock.h / 2 > work.y + work.h / 2 {
            area.h = dock.y - work.y;
        } else {
            area.y = dock.y + dock.h;
            area.h = work.y + work.h - area.y;
        }
        (area, scale)
    }

    /// Shows, updates or removes the boxes. With `force` false it only rebuilds
    /// when their content changed.
    pub(super) fn refresh_board(&self, force: bool) {
        // Rebuilding the tiles would cancel a drag in progress.
        if CARRIED.with(|c| c.borrow().is_some()) || MOVING.with(|m| m.borrow().is_some()) {
            return;
        }
        let contents = self.desk_contents();
        let flat: Vec<DeskEntry> = contents.iter().flat_map(|c| c.entries.iter().cloned()).collect();
        let keys: Vec<&str> = contents.iter().map(|c| c.key.as_str()).collect();
        let same_boxes = self.boxes.borrow().iter().map(|b| b.key.as_str()).eq(keys.iter().copied());
        if !force && same_boxes && *self.board_items.borrow() == flat {
            return;
        }
        let (area, scale) = self.desk_area();
        let logical = |v: i32| (v as f32 / scale) as i32;
        let px = |v: i32| (v as f32 * scale).round() as i32;
        let counts: Vec<usize> = contents.iter().map(|c| c.entries.len()).collect();
        let rects = board::layout(&counts, Rect { x: 0, y: 0, w: logical(area.w), h: logical(area.h) });
        let settings = self.state.borrow().settings.clone();

        let mut old: Vec<DeskBox> = self.boxes.borrow_mut().drain(..).collect();
        let mut boxes = Vec::with_capacity(contents.len());
        let mut wanted_icons = Vec::new();
        let mut next_id = 0;
        for (content, r) in contents.iter().zip(rects) {
            let window = match old.iter().position(|b| b.key == content.key) {
                Some(i) => old.swap_remove(i).window,
                None => match BoxWindow::new() {
                    Ok(w) => {
                        connect_box(&w, content.key.clone());
                        w
                    }
                    Err(_) => break,
                },
            };
            let tiles: Vec<Tile> = content
                .entries
                .iter()
                .map(|e| {
                    let f = &e.found;
                    let request = board_request(f);
                    let cached = self.state.borrow().icons.get(&request).cloned();
                    if cached.is_none() && f.kind != ItemKind::Url && !is_remote_path(&f.target) {
                        wanted_icons.push(request);
                    }
                    let icon = cached.flatten();
                    let letter: String = if f.kind == ItemKind::File {
                        files::extension_of(&f.target).to_uppercase().chars().take(4).collect()
                    } else {
                        f.name.chars().next().map(|c| c.to_uppercase().to_string()).unwrap_or_default()
                    };
                    let id = next_id;
                    next_id += 1;
                    Tile { id, name: clean_label(&f.name).into(), letter: letter.into(), has_icon: icon.is_some(), icon: icon.unwrap_or_default(), ..Tile::default() }
                })
                .collect();
            window.set_heading(content.heading.as_str().into());
            window.set_tint(content.color);
            window.set_count(tiles.len() as i32);
            window.set_rows(model(tiles.chunks(board::TILES_PER_ROW).map(|c| TileRow { tiles: model(c.to_vec()) }).collect()));
            window.set_win_width(r.w as f32);
            window.set_win_height(r.h as f32);
            look::paint(&window, &settings);
            let picture = self.wallpaper("boxes", px(r.w), px(r.h));
            window.set_has_wallpaper(picture.is_some());
            window.set_wallpaper(picture.unwrap_or_default());
            let mut rect = Rect { x: area.x + px(r.x), y: area.y + px(r.y), w: px(r.w), h: px(r.h) };
            if let Some(&(x, y)) = settings.box_positions.get(&content.key) {
                // Kept on screen even if the monitor changed since.
                let work = self.state.borrow().work;
                rect.x = x.clamp(work.x, (work.x + work.w - rect.w).max(work.x));
                rect.y = y.clamp(work.y, (work.y + work.h - rect.h).max(work.y));
            }
            window.window().set_position(slint::PhysicalPosition::new(rect.x, rect.y));
            let _ = window.show();
            let weak = window.as_weak();
            let radius = (settings.radius as f32 * scale) as i32;
            let alpha = (settings.opacity * 255 / 100) as u8;
            Timer::single_shot(Duration::from_millis(20), move || {
                let Some(b) = weak.upgrade() else { return };
                b.window().set_position(slint::PhysicalPosition::new(rect.x, rect.y));
                if let Some(handle) = b.window().with_winit_window(native_handle).flatten() {
                    platform::style_window(handle, rect.w, rect.h, radius, alpha, true);
                }
            });
            boxes.push(DeskBox { key: content.key.clone(), window, rect });
        }
        for b in old {
            let _ = b.window.hide();
        }
        *self.boxes.borrow_mut() = boxes;
        *self.board_items.borrow_mut() = flat;
        for request in wanted_icons.into_iter().take(400) {
            if self.state.borrow_mut().pending.insert(request.clone()) {
                self.loader.request(request);
            }
        }
    }

    fn launch_from_board(&self, index: usize) {
        let Some(e) = self.board_items.borrow().get(index).cloned() else { return };
        if let Some(id) = e.item_id {
            let _ = self.db.mark_used(id, now());
        }
        let f = e.found;
        std::thread::spawn(move || {
            let result = launch::validate(&f.target, f.kind).and_then(|()| platform::open(&f.target, f.kind));
            if let Err(e) = result {
                let _ = slint::invoke_from_event_loop(move || {
                    rfd::MessageDialog::new().set_title("VYRON").set_description(e).show();
                });
            }
        });
    }

    fn save_desk(&self, change: impl FnOnce(&mut Settings)) {
        self.update_settings(change);
        // Not from inside the callback of a tile that is about to be rebuilt.
        Timer::single_shot(Duration::ZERO, || with_app(|a| a.refresh_board(true)));
    }

    fn hide_entry(&self, index: usize) {
        let Some(e) = self.board_items.borrow().get(index).cloned() else { return };
        self.save_desk(|s| {
            s.hidden_entries.insert(e.found.target);
        });
    }

    fn hide_box(&self, key: String) {
        self.save_desk(|s| {
            // A category box is simply unpinned; an automatic group is hidden.
            match key.strip_prefix('c').and_then(|id| id.parse::<i64>().ok()) {
                Some(id) => s.pinned_boxes.retain(|p| *p != id),
                None => {
                    s.hidden_boxes.insert(key);
                }
            }
        });
    }

    pub(super) fn toggle_pinned(&self) {
        let Some(active) = self.state.borrow().active else { return };
        self.save_desk(|s| {
            if s.pinned_boxes.contains(&active) {
                s.pinned_boxes.retain(|p| *p != active);
            } else {
                s.pinned_boxes.push(active);
                s.hidden_boxes.remove(&format!("c{active}"));
            }
        });
        Timer::single_shot(Duration::ZERO, || {
            with_app(|a| {
                a.fill_panel();
                a.style(true);
            })
        });
    }

    pub(super) fn reset_boxes(&self) {
        self.save_desk(|s| {
            s.box_positions.clear();
            s.hidden_boxes.clear();
            s.hidden_entries.clear();
            s.box_overrides.clear();
        });
        self.settings_status("✓");
    }

    // ---- moving a box by its title ----

    fn box_move_begin(&self, key: &str) {
        let Some(rect) = self.boxes.borrow().iter().find(|b| b.key == key).map(|b| b.rect) else { return };
        if let Some(cursor) = platform::cursor_position() {
            MOVING.with(|m| *m.borrow_mut() = Some((key.to_owned(), cursor, (rect.x, rect.y))));
        }
    }

    fn box_move_update(&self) {
        let Some((key, start, origin)) = MOVING.with(|m| m.borrow().clone()) else { return };
        let Some((x, y)) = platform::cursor_position() else { return };
        let (nx, ny) = (origin.0 + x - start.0, origin.1 + y - start.1);
        let mut boxes = self.boxes.borrow_mut();
        if let Some(b) = boxes.iter_mut().find(|b| b.key == key) {
            (b.rect.x, b.rect.y) = (nx, ny);
            b.window.window().set_position(slint::PhysicalPosition::new(nx, ny));
        }
    }

    fn box_move_end(&self) {
        let Some((key, _, origin)) = MOVING.with(|m| m.borrow_mut().take()) else { return };
        let moved = self.boxes.borrow().iter().find(|b| b.key == key).map(|b| (b.rect.x, b.rect.y));
        if let Some(p) = moved.filter(|p| *p != origin) {
            self.save_desk(|s| {
                s.box_positions.insert(key, p);
            });
        }
    }

    // ---- dragging entries ----

    fn box_under_pointer(&self) -> Option<String> {
        let (x, y) = platform::cursor_position()?;
        self.boxes.borrow().iter().rev().find(|b| b.rect.contains(x, y)).map(|b| b.key.clone())
    }

    /// The category of the pinned box under the pointer.
    pub(super) fn pinned_box_under_pointer(&self) -> Option<i64> {
        self.box_under_pointer()?.strip_prefix('c')?.parse().ok()
    }

    fn desk_drag_begin(&self, index: usize) {
        let entry = self.board_items.borrow().get(index).cloned();
        CARRIED.with(|c| *c.borrow_mut() = entry);
    }

    fn desk_drag_cancel(&self) {
        CARRIED.with(|c| c.borrow_mut().take());
        self.dock.set_active(self.state.borrow().active.map_or(-1, |i| i as i32));
    }

    fn desk_drag_update(&self) {
        if CARRIED.with(|c| c.borrow().is_some()) {
            let shown = self.category_under_pointer().or(self.state.borrow().active);
            self.dock.set_active(shown.map_or(-1, |i| i as i32));
        }
    }

    fn desk_drag_drop(&self) {
        let Some(entry) = CARRIED.with(|c| c.borrow_mut().take()) else { return };
        self.dock.set_active(self.state.borrow().active.map_or(-1, |i| i as i32));
        let target = match self.category_under_pointer() {
            Some(id) => format!("c{id}"),
            None => match self.box_under_pointer() {
                Some(key) => key,
                None => return,
            },
        };
        if target == entry.box_key {
            return;
        }
        // The tile that reported the release is rebuilt: do it after it returns.
        Timer::single_shot(Duration::ZERO, move || with_app(|a| a.drop_entry(entry, target)));
    }

    fn drop_entry(&self, entry: DeskEntry, target: String) {
        let category = target.strip_prefix('c').and_then(|id| id.parse::<i64>().ok());
        let result = match (entry.item_id, category) {
            (Some(item), Some(to)) => self.db.move_item(item, to),
            (None, Some(to)) => self.db.add_manual(to, &entry.found),
            _ => Ok(()),
        };
        if let Err(e) = result {
            self.show_message(e.to_string());
            return;
        }
        // A desktop entry leaves its automatic group for the box it was put in.
        if entry.item_id.is_none() {
            self.update_settings(|s| {
                s.box_overrides.insert(entry.found.target.clone(), target);
            });
        }
        self.refresh_board(true);
        if self.panel_open.get() {
            self.fill_panel();
            self.style(true);
        }
    }
}

fn connect_box(w: &BoxWindow, key: String) {
    w.on_launch(|id| with_app(|a| a.launch_from_board(id as usize)));
    w.on_hide_item(|id| with_app(|a| a.hide_entry(id as usize)));
    let k = key.clone();
    w.on_hide_box(move || with_app(|a| a.hide_box(k.clone())));
    w.on_move_begin(move || with_app(|a| a.box_move_begin(&key)));
    w.on_move_update(|| with_app(|a| a.box_move_update()));
    w.on_move_end(|| with_app(|a| a.box_move_end()));
    w.on_drag_begin(|id| with_app(|a| a.desk_drag_begin(id as usize)));
    w.on_drag_update(|| with_app(|a| a.desk_drag_update()));
    w.on_drag_drop(|| with_app(|a| a.desk_drag_drop()));
    w.on_drag_cancel(|| with_app(|a| a.desk_drag_cancel()));
    w.window().on_close_requested(|| slint::CloseRequestResponse::KeepWindowShown);
}
