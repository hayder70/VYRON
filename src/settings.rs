//! User preferences. Stored as key/value rows so new versions never lose old values.
use serde::{Deserialize, Serialize};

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
    pub arabic: bool,
    pub vertical: bool,
    /// A locked dock cannot be dragged.
    pub locked: bool,
    /// Where the user dragged the dock (physical pixels); `None` = automatic.
    pub position: Option<(i32, i32)>,
    pub desktop_hidden: bool,
    /// Show the grouped desktop boxes while the icons are hidden.
    pub board: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            auto_hide: false,
            click_to_open: false,
            animations: true,
            hover_delay_ms: 90,
            hide_delay_ms: 350,
            icon_size: 28,
            spacing: 6,
            align: 1,
            bottom_gap: 8,
            monitor: 0,
            opacity: 96,
            arabic: system_is_arabic(),
            vertical: false,
            locked: true,
            position: None,
            desktop_hidden: false,
            board: true,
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
        self.opacity = self.opacity.clamp(60, 100);
        self
    }
}

fn system_is_arabic() -> bool {
    #[cfg(windows)]
    {
        crate::platform::ui_language_is_arabic()
    }
    #[cfg(not(windows))]
    {
        ["LC_ALL", "LC_MESSAGES", "LANG"]
            .iter()
            .filter_map(|k| std::env::var(k).ok())
            .find(|v| !v.is_empty())
            .is_some_and(|v| v.starts_with("ar"))
    }
}
