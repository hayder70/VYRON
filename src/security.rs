//! Rules for data that did not come from the person in front of the screen.
use crate::database::Export;
use crate::launch;
use crate::model::ItemKind;
use std::path::Path;

pub const MAX_IMPORT_BYTES: u64 = 10 * 1024 * 1024;
const MAX_ITEMS: usize = 20_000;
const MAX_CATEGORIES: usize = 100;
const MAX_FOLDERS: usize = 500;

/// Network (UNC) and device paths. Merely looking at `\\host\share` makes
/// Windows authenticate to that host, which can leak password hashes.
pub fn is_remote_path(p: &str) -> bool {
    let mut c = p.chars();
    matches!((c.next(), c.next()), (Some('\\' | '/'), Some('\\' | '/')))
}

/// Allow-list for paths that arrive from outside: a file on a local drive.
/// On Windows this rejects `\\host`, `\\?\`, `\\.\` and the NT form `\??\UNC\...`.
pub fn is_local_path(p: &str) -> bool {
    if p.is_empty() || p.contains('\0') || is_remote_path(p) {
        return false;
    }
    let path = Path::new(p);
    #[cfg(windows)]
    {
        use std::path::{Component, Prefix};
        path.is_absolute()
            && matches!(path.components().next(), Some(Component::Prefix(x)) if matches!(x.kind(), Prefix::Disk(_)))
    }
    #[cfg(not(windows))]
    {
        path.is_absolute()
    }
}

/// A built-in icon name, or an image on a local drive.
pub fn is_safe_icon(icon: &str) -> bool {
    let builtin = !icon.is_empty() && icon.bytes().all(|b| b.is_ascii_lowercase());
    builtin || is_local_path(icon)
}

/// Characters that reorder the text around them.
pub fn is_bidi(c: char) -> bool {
    matches!(c, '\u{202A}'..='\u{202E}' | '\u{2066}'..='\u{2069}' | '\u{200E}' | '\u{200F}' | '\u{061C}')
}

/// Removes control and bidirectional-override characters, which can make
/// `evil[U+202E]fdp.exe` read as a PDF.
pub fn clean_label(s: &str) -> String {
    s.chars()
        .filter(|&c| !c.is_control() && !is_bidi(c))
        .take(120)
        .collect()
}

/// Drops everything in an imported file that could act without a click or that
/// could never be a legitimate entry.
pub fn sanitize_export(mut e: Export) -> Result<Export, String> {
    if e.items.len() > MAX_ITEMS || e.categories.len() > MAX_CATEGORIES || e.folders.len() > MAX_FOLDERS {
        return Err("The file contains too many entries.".into());
    }
    e.items.retain(|i| match i.kind {
        ItemKind::Url => launch::is_safe_url(&i.target),
        _ => is_local_path(&i.target),
    });
    for i in &mut e.items {
        i.name = clean_label(&i.name);
        i.detail = clean_label(&i.detail);
        // Never treated as discovered: a rescan must not silently adopt or drop them.
        i.source = "manual".into();
        // Entry icons are theme names (Linux) or nothing.
        if i.icon.contains(['/', '\\']) && !is_local_path(&i.icon) {
            i.icon.clear();
        }
    }
    for c in &mut e.categories {
        c.name = clean_label(&c.name);
        if !is_safe_icon(&c.icon) {
            c.icon = "folder".into();
        }
        // An extreme position would overflow when the next category is added.
        c.position = c.position.clamp(0, 10_000);
    }
    e.folders.retain(|(key, path, _)| crate::files::FILE_CATEGORIES.contains(&key.as_str()) && is_local_path(path));
    Ok(e)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Category, Item};
    use crate::settings::Settings;

    #[test]
    fn labels_and_remote_paths() {
        assert_eq!(clean_label("a\u{202E}fdp.exe\n"), "afdp.exe");
        assert!(is_remote_path(r"\\evil\share\x.exe"));
        assert!(is_remote_path("//evil/share"));
        assert!(!is_remote_path("/usr/bin/x"));
    }

    #[test]
    fn hostile_import_is_neutralised() {
        let item = |target: &str, kind| Item {
            id: 1, category_id: 1, name: "n".into(), target: target.into(), kind, source: "auto".into(),
            icon: r"\\h\i.png".into(), detail: String::new(), favorite: false, last_used: 0, mtime: 0, position: 0,
        };
        let ok = if cfg!(windows) { r"C:\ok.exe" } else { "/ok" };
        let e = Export {
            app: "VYRON".into(), version: 1, settings: Settings::default(),
            categories: vec![Category { id: 1, key: "custom".into(), name: "c".into(), icon: "//h/x.png".into(), color: "#fff".into(), position: i64::MAX, visible: true, sort: "name".into() }],
            items: vec![
                item(ok, ItemKind::App),
                item(r"\\evil\share\a.exe", ItemKind::App),
                item("relative.exe", ItemKind::App),
                item("-rf", ItemKind::File),
                item("file:///etc/passwd", ItemKind::Url),
            ],
            folders: vec![("images".into(), r"\\evil\pics".into(), false), ("bogus".into(), ok.into(), false)],
        };
        let e = sanitize_export(e).unwrap();
        assert_eq!(e.items.len(), 1);
        assert_eq!((e.items[0].source.as_str(), e.items[0].icon.as_str()), ("manual", ""));
        assert_eq!(e.categories[0].icon, "folder");
        assert_eq!(e.categories[0].position, 10_000);
        assert!(!is_safe_icon(r"\??\UNC\host\share\a.png") || cfg!(not(windows)));
        assert!(is_safe_icon("work"));
        assert!(e.folders.is_empty());
    }
}
