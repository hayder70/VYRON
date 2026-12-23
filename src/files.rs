//! Virtual file libraries: selective, on-demand indexing. Nothing on disk is modified.
use crate::model::{Found, ItemKind};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

pub const FILE_CATEGORIES: [&str; 3] = ["images", "video", "audio"];
/// Upper bound per category so a badly chosen folder cannot exhaust memory.
pub const MAX_FILES: usize = 3000;
const MAX_DEPTH: usize = 6;

pub fn extensions(category: &str) -> &'static [&'static str] {
    match category {
        "images" => &["png", "jpg", "jpeg", "gif", "bmp", "webp", "svg", "tif", "tiff", "ico", "heic"],
        "video" => &["mp4", "mkv", "avi", "mov", "wmv", "webm", "flv", "m4v", "mpg", "mpeg", "3gp"],
        "audio" => &["mp3", "wav", "flac", "aac", "ogg", "m4a", "wma", "opus"],
        _ => &[],
    }
}

pub fn extension_of(path: &str) -> String {
    Path::new(path)
        .extension()
        .map(|e| e.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default()
}

/// Walks `roots` looking for files with one of `exts`. Symbolic links, hidden
/// entries and excluded folders are skipped.
pub fn scan(roots: &[PathBuf], excluded: &[PathBuf], exts: &[&str]) -> Vec<Found> {
    let mut out = Vec::new();
    let mut stack: Vec<(PathBuf, usize)> = roots.iter().map(|r| (r.clone(), 0)).collect();
    while let Some((dir, depth)) = stack.pop() {
        if excluded.iter().any(|x| dir.starts_with(x)) {
            continue;
        }
        let Ok(entries) = std::fs::read_dir(&dir) else { continue };
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.starts_with('.') || name.starts_with("~$") {
                continue;
            }
            let Ok(kind) = entry.file_type() else { continue };
            let path = entry.path();
            if kind.is_dir() {
                if depth < MAX_DEPTH && name != "node_modules" && name != "$RECYCLE.BIN" {
                    stack.push((path, depth + 1));
                }
            } else if kind.is_file() {
                let text = path.to_string_lossy().into_owned();
                let ext = extension_of(&text);
                if !exts.contains(&ext.as_str()) {
                    continue;
                }
                let mtime = entry
                    .metadata()
                    .ok()
                    .and_then(|m| m.modified().ok())
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map_or(0, |d| d.as_secs() as i64);
                let mut f = Found::new(name, text, ItemKind::File);
                f.detail = ext.to_ascii_uppercase();
                f.mtime = mtime;
                out.push(f);
                if out.len() >= MAX_FILES {
                    return out;
                }
            }
        }
    }
    out
}

/// False if a root is missing or unreadable (unplugged drive, offline share).
pub fn all_readable(roots: &[PathBuf]) -> bool {
    roots.iter().all(|r| std::fs::read_dir(r).is_ok())
}

/// Everything directly on the desktop: shortcuts, folders and files.
pub fn desktop_entries(roots: &[PathBuf]) -> Vec<Found> {
    let mut out = Vec::new();
    for root in roots {
        let Ok(entries) = std::fs::read_dir(root) else { continue };
        for entry in entries.flatten() {
            let file = entry.file_name().to_string_lossy().into_owned();
            if file.starts_with('.') || file.eq_ignore_ascii_case("desktop.ini") || is_hidden(&entry) {
                continue;
            }
            let path = entry.path();
            let text = path.to_string_lossy().into_owned();
            let ext = extension_of(&text);
            let stem = || path.file_stem().map_or_else(|| file.clone(), |s| s.to_string_lossy().into_owned());
            let found = if path.is_dir() {
                Found::new(file.clone(), text, ItemKind::Folder)
            } else if cfg!(windows) && (ext == "lnk" || ext == "url") {
                let kind = if ext == "lnk" { ItemKind::App } else { ItemKind::File };
                Found::new(stem(), text, kind)
            } else if let Some(launcher) = trusted_launcher(&path) {
                launcher
            } else {
                Found::new(file.clone(), text, ItemKind::File)
            };
            out.push(found);
            if out.len() >= MAX_FILES {
                return out;
            }
        }
    }
    out
}

#[cfg(windows)]
fn is_hidden(entry: &std::fs::DirEntry) -> bool {
    use std::os::windows::fs::MetadataExt;
    const HIDDEN_OR_SYSTEM: u32 = 0x2 | 0x4;
    entry.metadata().is_ok_and(|m| m.file_attributes() & HIDDEN_OR_SYSTEM != 0)
}

#[cfg(not(windows))]
fn is_hidden(_: &std::fs::DirEntry) -> bool {
    false
}

/// A `.desktop` file runs commands, so it counts as a program only when the
/// person has made it executable (the desktop's own "trusted" rule).
#[cfg(unix)]
fn trusted_launcher(path: &Path) -> Option<Found> {
    use std::os::unix::fs::PermissionsExt;
    if path.extension()? != "desktop" || std::fs::metadata(path).ok()?.permissions().mode() & 0o100 == 0 {
        return None;
    }
    let e = crate::discovery::parse_desktop(&std::fs::read_to_string(path).ok()?)?;
    let mut f = Found::new(e.name, path.to_string_lossy(), ItemKind::App);
    f.icon = e.icon;
    Some(f)
}

#[cfg(not(unix))]
fn trusted_launcher(_: &Path) -> Option<Found> {
    None
}

/// "Artist - Title" from audio tags, when the file carries them.
pub fn audio_detail(path: &str) -> Option<String> {
    use lofty::{file::TaggedFileExt, tag::Accessor};
    let tagged = lofty::read_from_path(path).ok()?;
    let tag = tagged.primary_tag().or_else(|| tagged.first_tag())?;
    let parts: Vec<String> = [tag.artist(), tag.title()]
        .into_iter()
        .flatten()
        .map(|s| s.trim().to_owned())
        .filter(|s| !s.is_empty())
        .collect();
    (!parts.is_empty()).then(|| parts.join(" - "))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn desktop_listing() {
        let root = std::env::temp_dir().join(format!("vyron-desk-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(root.join("Folder")).unwrap();
        for f in ["a.txt", ".secret", "desktop.ini", "x.desktop"] {
            std::fs::write(root.join(f), "[Desktop Entry]\nType=Application\nName=X\nExec=x\n").unwrap();
        }
        let mut v: Vec<(String, ItemKind)> = desktop_entries(&[root]).into_iter().map(|f| (f.name, f.kind)).collect();
        v.sort_by(|a, b| a.0.cmp(&b.0));
        // The non-executable .desktop file is listed as a file, not run as a program.
        assert_eq!(v, [("Folder".into(), ItemKind::Folder), ("a.txt".into(), ItemKind::File), ("x.desktop".into(), ItemKind::File)]);
    }

    #[test]
    fn scan_filters_types_hidden_and_excluded() {
        let root = std::env::temp_dir().join(format!("vyron-scan-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        for d in ["keep", "skip", ".hidden"] {
            std::fs::create_dir_all(root.join(d)).unwrap();
        }
        for f in ["a.PNG", "keep/b.jpg", "keep/c.exe", "skip/d.png", ".hidden/e.png"] {
            std::fs::write(root.join(f), b"x").unwrap();
        }
        let mut names: Vec<String> = scan(std::slice::from_ref(&root), &[root.join("skip")], extensions("images"))
            .into_iter()
            .map(|f| f.name)
            .collect();
        names.sort();
        assert_eq!(names, ["a.PNG", "b.jpg"]);
        assert!(root.join("skip/d.png").exists());
    }
}
