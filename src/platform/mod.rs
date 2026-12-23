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

/// Raw RGBA pixels produced by the system for a file's icon or thumbnail.
pub struct Pixels {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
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
    use super::Rect;
    #[test]
    fn rects() {
        let a = Rect { x: 0, y: 0, w: 10, h: 10 };
        assert!(a.contains(0, 9) && !a.contains(10, 0));
        assert_eq!(a.intersect(&Rect { x: 5, y: 5, w: 10, h: 10 }), Some(Rect { x: 5, y: 5, w: 5, h: 5 }));
        assert_eq!(a.intersect(&Rect { x: 20, y: 0, w: 1, h: 1 }), None);
    }
}
