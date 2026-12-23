//! Virtual file libraries: selective, on-demand indexing. Nothing on disk is modified.
use crate::model::{Found, ItemKind};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

pub const FILE_CATEGORIES: [&str; 4] = ["documents", "images", "video", "audio"];
/// Upper bound per category so a badly chosen folder cannot exhaust memory.
pub const MAX_FILES: usize = 3000;
const MAX_DEPTH: usize = 6;

pub fn extensions(category: &str) -> &'static [&'static str] {
    match category {
        "documents" => &["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "md", "odt", "ods", "odp", "rtf", "csv", "epub"],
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
    fn scan_filters_types_hidden_and_excluded() {
        let root = std::env::temp_dir().join(format!("vyron-scan-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        for d in ["keep", "skip", ".hidden"] {
            std::fs::create_dir_all(root.join(d)).unwrap();
        }
        for f in ["a.PDF", "keep/b.txt", "keep/c.exe", "skip/d.pdf", ".hidden/e.pdf"] {
            std::fs::write(root.join(f), b"x").unwrap();
        }
        let mut names: Vec<String> = scan(std::slice::from_ref(&root), &[root.join("skip")], extensions("documents"))
            .into_iter()
            .map(|f| f.name)
            .collect();
        names.sort();
        assert_eq!(names, ["a.PDF", "b.txt"]);
        assert!(root.join("skip/d.pdf").exists());
    }
}
