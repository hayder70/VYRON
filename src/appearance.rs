//! Themes, colour overrides, backgrounds and profiles. Everything is computed
//! once when something changes: no effect runs while the app is idle.
use crate::security::is_local_path;
use crate::settings::Settings;
use image::{imageops, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::mpsc::{channel, Sender};

pub type Rgb = [u8; 3];

pub struct Theme {
    pub id: &'static str,
    pub name: &'static str,
    pub light: bool,
    /// bg, surface, hover, line, text, muted, accent, accent2
    pub colors: [u32; 8],
}

pub const THEMES: [Theme; 9] = [
    Theme { id: "obsidian", name: "Obsidian", light: false, colors: [0x101114, 0x1a1c21, 0x272a31, 0x30333b, 0xeceef2, 0x8f949e, 0xc3cad6, 0x7f8899] },
    Theme { id: "midnight", name: "Midnight", light: false, colors: [0x0c1224, 0x141c33, 0x1f2a48, 0x263354, 0xe6ecfb, 0x8794b8, 0x6d9bff, 0x8c7dff] },
    Theme { id: "titanium", name: "Titanium", light: false, colors: [0x2a2c2f, 0x35383c, 0x44474d, 0x50545a, 0xf1f1ee, 0xb0b2b0, 0xd2c8b4, 0x9fb0bd] },
    Theme { id: "arctic", name: "Arctic", light: true, colors: [0xeef4f8, 0xffffff, 0xdce9f2, 0xc9dae6, 0x14222e, 0x5a6d7c, 0x1376b8, 0x2aa3a8] },
    Theme { id: "emerald", name: "Emerald", light: false, colors: [0x0b1713, 0x12231d, 0x1b332a, 0x234035, 0xe7f3ed, 0x86a497, 0x4fc28f, 0xc7ae6a] },
    Theme { id: "aurora", name: "Aurora", light: false, colors: [0x11132a, 0x1b1e3d, 0x292d56, 0x343962, 0xeef0ff, 0x979dc8, 0x62d0c8, 0xb58cf0] },
    Theme { id: "minimal", name: "Minimal", light: false, colors: [0x17181a, 0x17181a, 0x242528, 0x202124, 0xdedfe2, 0x85868b, 0xdedfe2, 0x85868b] },
    Theme { id: "pure-dark", name: "Pure Dark", light: false, colors: [0x000000, 0x0d0d0f, 0x1b1b1f, 0x1f1f23, 0xf4f4f5, 0x8a8a90, 0x5b8cff, 0x8a8a90] },
    Theme { id: "pure-light", name: "Pure Light", light: true, colors: [0xffffff, 0xf4f4f6, 0xe7e8ec, 0xd7d9df, 0x111216, 0x585c66, 0x2457d6, 0x6b46c1] },
];

pub fn theme_index(id: &str) -> usize {
    THEMES.iter().position(|t| t.id == id).unwrap_or(0)
}

/// Colour roles the person may override, with their labels.
pub const ROLES: [(&str, &str); 8] = [
    ("accent", "Primary accent"),
    ("accent2", "Secondary accent"),
    ("bg", "Background"),
    ("panel", "Panel background"),
    ("dock", "Dock background"),
    ("text", "Text"),
    ("muted", "Secondary text"),
    ("border", "Border"),
];

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Palette {
    pub bg: Rgb,
    pub panel: Rgb,
    pub dock: Rgb,
    pub surface: Rgb,
    pub hover: Rgb,
    pub line: Rgb,
    pub text: Rgb,
    pub muted: Rgb,
    pub accent: Rgb,
    pub accent2: Rgb,
    pub light: bool,
}

fn rgb(v: u32) -> Rgb {
    [(v >> 16) as u8, (v >> 8) as u8, v as u8]
}

/// `#rrggbb` (the `#` is optional).
pub fn parse_hex(s: &str) -> Option<Rgb> {
    let s = s.trim().trim_start_matches('#');
    (s.len() == 6 && s.bytes().all(|b| b.is_ascii_hexdigit())).then(|| u32::from_str_radix(s, 16).ok()).flatten().map(rgb)
}

pub fn to_hex(c: Rgb) -> String {
    format!("#{:02x}{:02x}{:02x}", c[0], c[1], c[2])
}

fn mix(a: Rgb, b: Rgb, t: f32) -> Rgb {
    std::array::from_fn(|i| (a[i] as f32 + (b[i] as f32 - a[i] as f32) * t).round() as u8)
}

pub fn palette(s: &Settings) -> Palette {
    let t = &THEMES[theme_index(&s.theme)];
    let [bg, surface, hover, line, text, muted, accent, accent2] = t.colors.map(rgb);
    let own = |key: &str| s.colors.get(key).and_then(|v| parse_hex(v));
    let bg_own = own("bg");
    let mut p = Palette {
        bg: bg_own.unwrap_or(bg),
        panel: own("panel").or(bg_own).unwrap_or(bg),
        dock: own("dock").or(bg_own).unwrap_or(bg),
        surface,
        hover,
        line: own("border").unwrap_or(line),
        text: own("text").unwrap_or(text),
        muted: own("muted").unwrap_or(muted),
        accent: own("accent").unwrap_or(accent),
        accent2: own("accent2").unwrap_or(accent2),
        light: t.light,
    };
    // Cards and hover states follow a custom background.
    if let Some(c) = bg_own {
        p.light = c.iter().map(|&v| v as u32).sum::<u32>() > 382;
        p.surface = mix(c, p.text, 0.07);
        p.hover = mix(c, p.text, 0.14);
    }
    if s.high_contrast {
        let strong = if p.light { [0, 0, 0] } else { [255, 255, 255] };
        p.text = strong;
        p.muted = mix(p.muted, strong, 0.6);
        p.line = mix(p.line, strong, 0.55);
    }
    p
}

// ---------------------------------------------------------------- backgrounds

/// Areas that can carry their own picture; `all` is the fallback.
pub const AREAS: [&str; 4] = ["all", "dock", "panel", "boxes"];
pub const PRESETS: [(&str, &str); 6] = [
    ("preset:architecture", "Architecture"),
    ("preset:metal", "Brushed metal"),
    ("preset:atmosphere", "Atmosphere"),
    ("preset:geometry", "Geometry"),
    ("preset:landscape", "Calm landscape"),
    ("preset:space", "Deep space"),
];
const MAX_SOURCE_BYTES: u64 = 60 * 1024 * 1024;
const MAX_SOURCE_SIDE: u32 = 2400;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Background {
    /// A picture file, which is only ever read, or `preset:<name>`.
    pub path: String,
    pub fit: i32,
    pub brightness: i32,
    pub opacity: i32,
    pub blur: i32,
    pub tint: String,
    pub tint_amount: i32,
    pub x: i32,
    pub y: i32,
    /// Show the picture as it is (the desktop preview), with no readability fade.
    #[serde(skip)]
    pub faithful: bool,
}

impl Default for Background {
    fn default() -> Self {
        Background { path: String::new(), fit: 0, brightness: 100, opacity: 100, blur: 0, tint: "#000000".into(), tint_amount: 25, x: 50, y: 50, faithful: false }
    }
}

impl Background {
    /// `None` when the entry could make the app touch a network location.
    pub fn sanitized(mut self) -> Option<Self> {
        let preset = PRESETS.iter().any(|(id, _)| *id == self.path);
        if !preset && !is_local_path(&self.path) {
            return None;
        }
        self.fit = self.fit.clamp(0, 4);
        self.brightness = self.brightness.clamp(20, 180);
        self.opacity = self.opacity.clamp(0, 100);
        self.blur = self.blur.clamp(0, 30);
        self.tint_amount = self.tint_amount.clamp(0, 90);
        self.x = self.x.clamp(0, 100);
        self.y = self.y.clamp(0, 100);
        if parse_hex(&self.tint).is_none() {
            self.tint = "#000000".into();
        }
        Some(self)
    }
}

/// The picture an area shows, if any.
pub fn background_for<'a>(s: &'a Settings, area: &str) -> Option<&'a Background> {
    if s.low_effects {
        return None;
    }
    s.backgrounds.get(area).or_else(|| s.backgrounds.get("all"))
}

/// Small deterministic noise, so presets need no files and no random source.
fn noise(x: u32, y: u32) -> f32 {
    let mut n = x.wrapping_mul(374_761_393) ^ y.wrapping_mul(668_265_263);
    n = (n ^ (n >> 13)).wrapping_mul(1_274_126_177);
    ((n ^ (n >> 16)) & 0xffff) as f32 / 65535.0
}

/// Built-in backgrounds, drawn at the size they are shown.
pub fn preset(id: &str, w: u32, h: u32) -> RgbaImage {
    RgbaImage::from_fn(w, h, |px, py| {
        let (u, v) = (px as f32 / w as f32, py as f32 / h as f32);
        let grain = noise(px, py) - 0.5;
        let glow = |cx: f32, cy: f32, r: f32| (1.0 - (((u - cx) * w as f32 / h as f32).powi(2) + (v - cy).powi(2)).sqrt() / r).max(0.0).powi(2);
        let c: [f32; 3] = match id {
            "preset:architecture" => {
                let column = (px as f32 + py as f32 * 0.35) / 46.0;
                let face = noise(column.floor() as u32, 7);
                let edge = if column.fract() < 0.03 { 26.0 } else { 0.0 };
                let l = 14.0 + face * 22.0 + edge + (1.0 - v) * 10.0;
                [l, l + 1.0, l + 5.0]
            }
            "preset:metal" => {
                let brushed = noise(px / 40, py) - 0.5;
                let l = 62.0 + brushed * 16.0 + grain * 6.0 + glow(0.3, 0.2, 1.4) * 40.0;
                [l, l, l + 4.0]
            }
            "preset:atmosphere" => {
                let a = glow(0.15, 0.9, 1.3);
                let b = glow(0.85, 0.1, 1.2);
                [12.0 + 30.0 * a + 70.0 * b, 14.0 + 70.0 * a + 26.0 * b, 30.0 + 90.0 * a + 100.0 * b]
            }
            "preset:geometry" => {
                let ring = |cx: f32, cy: f32, r: f32| {
                    let d = (((u - cx) * w as f32 / h as f32).powi(2) + (v - cy).powi(2)).sqrt();
                    (1.0 - (d - r).abs() * h as f32 / 1.6).max(0.0)
                };
                let l = (ring(0.8, 0.7, 0.6) + ring(0.8, 0.7, 0.85) + ring(0.15, 0.1, 0.4)) * 46.0;
                [22.0 + l * 0.8, 24.0 + l * 0.9, 29.0 + l]
            }
            "preset:landscape" => {
                let ridge = |base: f32, k: f32| base + (u * k).sin() * 0.06 + (u * k * 2.7).sin() * 0.02;
                if v > ridge(0.82, 5.0) {
                    [18.0, 34.0, 38.0]
                } else if v > ridge(0.64, 3.4) {
                    [34.0, 58.0, 68.0]
                } else if v > ridge(0.5, 7.1) {
                    [60.0, 86.0, 102.0]
                } else {
                    let s = glow(0.72, 0.3, 0.6);
                    [70.0 + v * 110.0 + s * 90.0, 100.0 + v * 90.0 + s * 60.0, 132.0 + v * 60.0]
                }
            }
            _ => {
                let star = noise(px * 3 + 1, py * 3 + 2);
                let s = if star > 0.9965 { (star - 0.9965) * 60_000.0 } else { 0.0 };
                let n = glow(0.7, 0.4, 0.9);
                [7.0 + 28.0 * n + s, 8.0 + 16.0 * n + s, 18.0 + 56.0 * n + s]
            }
        };
        let g = grain * 3.0;
        Rgba([(c[0] + g).clamp(0.0, 255.0) as u8, (c[1] + g).clamp(0.0, 255.0) as u8, (c[2] + g).clamp(0.0, 255.0) as u8, 255])
    })
}

/// Composes an opaque picture of exactly `w`×`h` over the area's colour.
pub fn render(src: &RgbaImage, w: u32, h: u32, base: Rgb, bg: &Background) -> RgbaImage {
    let (sw, sh) = (src.width().max(1), src.height().max(1));
    let mut layer = RgbaImage::new(w, h);
    let place = |lw: u32, lh: u32| {
        (((w as i64 - lw as i64) * bg.x as i64) / 100, ((h as i64 - lh as i64) * bg.y as i64) / 100)
    };
    let resized = |lw: u32, lh: u32| imageops::resize(src, lw.max(1), lh.max(1), imageops::FilterType::Triangle);
    match bg.fit {
        // Fill and Fit keep the proportions.
        0 | 1 => {
            let (a, b) = (w as f32 / sw as f32, h as f32 / sh as f32);
            let k = if bg.fit == 0 { a.max(b) } else { a.min(b) };
            // Crop first so that a panorama is never scaled to an enormous size.
            if bg.fit == 0 {
                let (cw, ch) = (((w as f32 / k) as u32).clamp(1, sw), ((h as f32 / k) as u32).clamp(1, sh));
                let (cx, cy) = ((sw - cw) * bg.x as u32 / 100, (sh - ch) * bg.y as u32 / 100);
                let part = imageops::crop_imm(src, cx, cy, cw, ch).to_image();
                layer = imageops::resize(&part, w, h, imageops::FilterType::Triangle);
            } else {
                let r = resized((sw as f32 * k).round() as u32, (sh as f32 * k).round() as u32);
                let (x, y) = place(r.width(), r.height());
                imageops::overlay(&mut layer, &r, x, y);
            }
        }
        2 => layer = resized(w, h),
        3 => {
            let (x, y) = place(sw, sh);
            imageops::overlay(&mut layer, src, x, y);
        }
        _ => imageops::tile(&mut layer, src),
    }
    let tint = parse_hex(&bg.tint).unwrap_or([0, 0, 0]);
    let (brightness, opacity, amount) = (bg.brightness as f32 / 100.0, bg.opacity as f32 / 100.0, bg.tint_amount as f32 / 100.0);
    for p in layer.pixels_mut() {
        let a = p[3] as f32 / 255.0 * opacity;
        for i in 0..3 {
            let lit = (p[i] as f32 * brightness).min(255.0);
            let tinted = lit + (tint[i] as f32 - lit) * amount;
            p[i] = (base[i] as f32 + (tinted - base[i] as f32) * a).round() as u8;
        }
        p[3] = 255;
    }
    if bg.blur > 0 {
        layer = imageops::fast_blur(&layer, bg.blur as f32);
    }
    if !bg.faithful {
        keep_readable(&mut layer, base);
    }
    layer
}

fn luma(c: &[u8]) -> f32 {
    0.299 * c[0] as f32 + 0.587 * c[1] as f32 + 0.114 * c[2] as f32
}

/// Text is coloured for the theme's background, so a picture that is far from it
/// (a dark photo under a light theme, or the reverse) is faded towards it.
fn keep_readable(layer: &mut RgbaImage, base: Rgb) {
    let count = (layer.width() * layer.height()).max(1) as f32;
    let mean = layer.pixels().map(|p| luma(&p.0)).sum::<f32>() / count;
    let base_luma = luma(&base);
    let limit: f32 = if base_luma > 128.0 { 160.0 } else { 100.0 };
    let too_far = if base_luma > 128.0 { mean < limit.min(base_luma) } else { mean > limit.max(base_luma) };
    if !too_far {
        return;
    }
    let t = ((limit - mean) / (base_luma - mean)).clamp(0.0, 1.0);
    for p in layer.pixels_mut() {
        for i in 0..3 {
            p[i] = (p[i] as f32 + (base[i] as f32 - p[i] as f32) * t).round() as u8;
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Job {
    pub background: Background,
    pub width: u32,
    pub height: u32,
    pub base: Rgb,
}

impl Job {
    pub fn key(&self) -> String {
        format!("{:?}", self)
    }
}

pub struct Painter {
    tx: Sender<Job>,
}

fn load(path: &str) -> Option<RgbaImage> {
    let meta = std::fs::metadata(path).ok()?;
    if !meta.is_file() || meta.len() > MAX_SOURCE_BYTES {
        return None;
    }
    let mut reader = image::ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let mut limits = image::Limits::default();
    limits.max_alloc = Some(256 * 1024 * 1024);
    limits.max_image_width = Some(16_000);
    limits.max_image_height = Some(16_000);
    reader.limits(limits);
    let img = reader.decode().ok()?;
    let img = if img.width().max(img.height()) > MAX_SOURCE_SIDE { img.thumbnail(MAX_SOURCE_SIDE, MAX_SOURCE_SIDE) } else { img };
    Some(img.into_rgba8())
}

impl Painter {
    /// One worker thread, asleep until a background is needed. It keeps the last
    /// few decoded pictures so that resizing a panel does not decode again.
    pub fn start(deliver: impl Fn(Job, Option<RgbaImage>) + Send + 'static) -> Self {
        let (tx, rx) = channel::<Job>();
        std::thread::spawn(move || {
            let mut sources: HashMap<(PathBuf, Option<std::time::SystemTime>), RgbaImage> = HashMap::new();
            for job in rx {
                let out = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                    let (w, h) = (job.width.clamp(1, 4096), job.height.clamp(1, 4096));
                    if job.background.path.starts_with("preset:") {
                        return Some(render(&preset(&job.background.path, w, h), w, h, job.base, &job.background));
                    }
                    let path = PathBuf::from(&job.background.path);
                    let key = (path, std::fs::metadata(&job.background.path).and_then(|m| m.modified()).ok());
                    if !sources.contains_key(&key) {
                        if sources.len() >= 3 {
                            sources.clear();
                        }
                        sources.insert(key.clone(), load(&job.background.path)?);
                    }
                    Some(render(sources.get(&key)?, w, h, job.base, &job.background))
                }))
                .ok()
                .flatten();
                deliver(job, out);
            }
        });
        Painter { tx }
    }

    pub fn request(&self, job: Job) {
        let _ = self.tx.send(job);
    }
}

// ---------------------------------------------------------------- profiles

/// A saved look. Only the appearance part of `settings` is ever applied.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Profile {
    pub name: String,
    pub settings: Settings,
}

/// Which theme the schedule asks for at `hour`.
pub fn scheduled_theme(s: &Settings, hour: u32, system_light: Option<bool>) -> Option<&str> {
    let day = match s.schedule_mode {
        1 => {
            let (from, to) = (s.day_hour as u32, s.night_hour as u32);
            if from <= to {
                hour >= from && hour < to
            } else {
                hour >= from || hour < to
            }
        }
        2 => system_light?,
        _ => return None,
    };
    Some(if day { &s.day_theme } else { &s.night_theme })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn overrides_and_hex() {
        assert_eq!(parse_hex("#0A0b0C"), Some([10, 11, 12]));
        assert_eq!(parse_hex("#é0000"), None);
        let mut s = Settings::default();
        s.colors.insert("bg".into(), "#ffffff".into());
        let p = palette(&s);
        assert!(p.light && p.dock == [255, 255, 255] && p.panel == [255, 255, 255]);
    }

    #[test]
    fn pictures_stay_readable_under_both_kinds_of_theme() {
        let bg = Background { path: "preset:metal".into(), tint_amount: 0, ..Background::default() };
        let dark = render(&RgbaImage::from_pixel(8, 8, image::Rgba([5, 5, 5, 255])), 8, 8, [240, 244, 248], &bg);
        assert!(luma(&dark.get_pixel(0, 0).0) >= 158.0);
        let bright = render(&RgbaImage::from_pixel(8, 8, image::Rgba([250, 250, 250, 255])), 8, 8, [16, 18, 22], &bg);
        assert!(luma(&bright.get_pixel(0, 0).0) <= 102.0);
    }

    #[test]
    fn every_fit_fills_the_area() {
        let src = preset("preset:metal", 40, 20);
        for fit in 0..5 {
            let bg = Background { path: "preset:metal".into(), fit, blur: 2, ..Background::default() };
            let out = render(&src, 90, 70, [1, 2, 3], &bg);
            assert_eq!(out.dimensions(), (90, 70), "fit {fit}");
            assert!(out.pixels().all(|p| p[3] == 255));
        }
        for (id, _) in PRESETS {
            assert_eq!(preset(id, 30, 30).dimensions(), (30, 30));
        }
    }

    #[test]
    fn remote_backgrounds_are_dropped() {
        let bg = |path: &str| Background { path: path.into(), ..Background::default() }.sanitized();
        assert!(bg(r"\\evil\share\a.png").is_none());
        assert!(bg("//evil/a.png").is_none());
        assert!(bg("preset:space").is_some());
        assert!(bg("preset:../../x").is_none());
    }

    #[test]
    fn schedule_wraps_midnight() {
        let s = Settings { schedule_mode: 1, day_hour: 20, night_hour: 6, day_theme: "d".into(), night_theme: "n".into(), ..Settings::default() };
        assert_eq!(scheduled_theme(&s, 23, None), Some("d"));
        assert_eq!(scheduled_theme(&s, 12, None), Some("n"));
    }
}
