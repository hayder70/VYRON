//! Operating system integration. Each platform exposes the same functions.
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

impl Rect {
    pub fn contains(&self, px: i32, py: i32) -> bool {
        px >= self.x && px < self.x + self.w && py >= self.y && py < self.y + self.h
    }
    #[cfg(any(unix, test))]
    pub fn intersect(&self, o: &Rect) -> Option<Rect> {
        let x = self.x.max(o.x);
        let y = self.y.max(o.y);
        let w = (self.x + self.w).min(o.x + o.w) - x;
        let h = (self.y + self.h).min(o.y + o.h) - y;
        (w > 0 && h > 0).then_some(Rect { x, y, w, h })
    }
}

/// Places the panel beside the dock: above or below a horizontal dock, left or
/// right of a vertical one, on whichever side has more room.
pub fn place_panel(dock: Rect, w: i32, h: i32, work: Rect, vertical: bool, gap: i32) -> Rect {
    let clamp_x = |x: i32| x.clamp(work.x, (work.x + work.w - w).max(work.x));
    let clamp_y = |y: i32| y.clamp(work.y, (work.y + work.h - h).max(work.y));
    if vertical {
        let left_room = dock.x - work.x;
        let right_room = work.x + work.w - (dock.x + dock.w);
        let x = if right_room >= left_room { dock.x + dock.w + gap } else { dock.x - gap - w };
        Rect { x: clamp_x(x), y: clamp_y(dock.y + (dock.h - h) / 2), w, h }
    } else {
        let above = dock.y - work.y;
        let below = work.y + work.h - (dock.y + dock.h);
        let y = if above >= h + gap || above >= below { dock.y - gap - h } else { dock.y + dock.h + gap };
        Rect { x: clamp_x(dock.x + (dock.w - w) / 2), y: clamp_y(y), w, h }
    }
}

/// The strip between dock and panel, so crossing it does not close the panel.
pub fn bridge(dock: Rect, panel: Rect, vertical: bool) -> Rect {
    if vertical {
        let x = (dock.x + dock.w).min(panel.x + panel.w);
        Rect { x, y: dock.y, w: (dock.x.max(panel.x) - x).max(0), h: dock.h }
    } else {
        let y = (dock.y + dock.h).min(panel.y + panel.h);
        Rect { x: dock.x, y, w: dock.w, h: (dock.y.max(panel.y) - y).max(0) }
    }
}

/// Raw RGBA pixels produced by the system for a file's icon or thumbnail.
pub struct Pixels {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

#[cfg(windows)]
pub mod desktop_icons;
/// Icon positions can only be changed on Windows.
#[cfg(unix)]
pub mod desktop_icons {
    #[derive(Debug, Clone, PartialEq)]
    pub struct Icon {
        pub path: String,
        pub x: i32,
        pub y: i32,
    }

    pub struct Icons {
        pub items: Vec<Icon>,
        pub auto_arrange: bool,
    }

    pub const AVAILABLE: bool = false;

    pub fn read() -> Result<Icons, String> {
        Err("Arranging the real desktop is available on Windows only.".into())
    }

    pub fn write(_wanted: &[Icon]) -> Result<usize, String> {
        read().map(|_| 0)
    }
}

#[cfg(windows)]
mod windows;
#[cfg(windows)]
pub use self::windows::*;

#[cfg(unix)]
mod linux;
#[cfg(unix)]
pub use self::linux::*;

#[cfg(test)]
mod tests {
    use super::{bridge, place_panel, Rect};

    #[test]
    fn panel_placement() {
        let work = Rect { x: 0, y: 0, w: 1000, h: 700 };
        let bottom = Rect { x: 400, y: 640, w: 200, h: 50 };
        let p = place_panel(bottom, 300, 200, work, false, 6);
        assert_eq!((p.x, p.y), (350, 434));
        assert_eq!(bridge(bottom, p, false), Rect { x: 400, y: 634, w: 200, h: 6 });
        let top = Rect { x: 0, y: 0, w: 200, h: 50 };
        let p = place_panel(top, 300, 200, work, false, 6);
        assert_eq!((p.x, p.y), (0, 56));
        let right = Rect { x: 950, y: 100, w: 50, h: 500 };
        let p = place_panel(right, 300, 200, work, true, 6);
        assert_eq!((p.x, p.y), (644, 250));
        assert_eq!(bridge(right, p, true), Rect { x: 944, y: 100, w: 6, h: 500 });
    }
    #[test]
    fn rects() {
        let a = Rect { x: 0, y: 0, w: 10, h: 10 };
        assert!(a.contains(0, 9) && !a.contains(10, 0));
        assert_eq!(a.intersect(&Rect { x: 5, y: 5, w: 10, h: 10 }), Some(Rect { x: 5, y: 5, w: 5, h: 5 }));
        assert_eq!(a.intersect(&Rect { x: 20, y: 0, w: 1, h: 1 }), None);
    }
}
