//! Lazy icon and thumbnail loading on one worker thread, with a disk cache.
use crate::platform::{self, Pixels};
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{channel, Sender};

pub const SIZE: u32 = 64;
const MAX_SOURCE_BYTES: u64 = 40 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Request {
    pub target: String,
    /// Theme icon name (Linux) when the entry provides one.
    pub icon: String,
    /// Used to invalidate the cache when the file changes.
    pub mtime: i64,
    /// Longest side in pixels.
    pub size: u32,
}

pub struct Loader {
    tx: Sender<Request>,
}

fn cache_name(r: &Request) -> String {
    let mut h = DefaultHasher::new();
    r.hash(&mut h);
    format!("{:016x}.png", h.finish())
}

fn decode(path: &Path, size: u32) -> Option<Pixels> {
    if std::fs::metadata(path).ok()?.len() > MAX_SOURCE_BYTES {
        return None;
    }
    let mut reader = image::ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let mut limits = image::Limits::default();
    limits.max_alloc = Some(128 * 1024 * 1024);
    limits.max_image_width = Some(12_000);
    limits.max_image_height = Some(12_000);
    reader.limits(limits);
    let img = reader.decode().ok()?;
    // `thumbnail` keeps the aspect ratio; never enlarge small icons.
    let img = if img.width() > size || img.height() > size { img.thumbnail(size, size) } else { img };
    let img = img.into_rgba8();
    Some(Pixels { width: img.width(), height: img.height(), rgba: img.into_raw() })
}

pub fn produce(r: &Request, cache: &Path) -> Option<Pixels> {
    let cached = cache.join(cache_name(r));
    if let Some(p) = decode(&cached, r.size) {
        return Some(p);
    }
    let ext = crate::files::extension_of(&r.target);
    let is_image = crate::files::extensions("images").contains(&ext.as_str());
    let mut made = None;
    #[cfg(unix)]
    if let Some(p) = platform::theme_icon(&r.icon) {
        made = decode(&p, r.size);
    }
    if made.is_none() && is_image {
        made = decode(Path::new(&r.target), r.size);
    }
    if made.is_none() && !r.target.contains("://") && !r.target.ends_with(':') {
        made = platform::shell_image(&r.target, r.size as i32);
    }
    let p = made?;
    let _ = image::save_buffer(&cached, &p.rgba, p.width, p.height, image::ExtendedColorType::Rgba8);
    Some(p)
}

impl Loader {
    pub fn start(cache: PathBuf, deliver: impl Fn(Request, Option<Pixels>) + Send + 'static) -> Self {
        let (tx, rx) = channel::<Request>();
        let _ = std::fs::create_dir_all(&cache);
        // Sleeps on the channel when there is nothing to do: no idle CPU.
        std::thread::spawn(move || {
            for request in rx {
                let pixels = std::panic::catch_unwind(|| produce(&request, &cache)).ok().flatten();
                deliver(request, pixels);
            }
        });
        Loader { tx }
    }

    pub fn request(&self, r: Request) {
        let _ = self.tx.send(r);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn thumbnails_are_small_and_cached() {
        let dir = std::env::temp_dir().join(format!("vyron-thumb-{}", std::process::id()));
        let cache = dir.join("cache");
        std::fs::create_dir_all(&cache).unwrap();
        let src = dir.join("big.png");
        image::RgbaImage::from_pixel(400, 200, image::Rgba([1, 2, 3, 255])).save(&src).unwrap();
        let r = Request { target: src.to_string_lossy().into(), icon: String::new(), mtime: 1, size: SIZE };
        let p = produce(&r, &cache).unwrap();
        assert_eq!((p.width, p.height), (64, 32));
        assert!(cache.join(cache_name(&r)).is_file());
    }
}
