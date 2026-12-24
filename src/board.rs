//! The tidy desktop: what lies on the desktop, grouped into boxes. Nothing on
//! disk is moved; the boxes are only a view.
use crate::discovery::is_ai;
use crate::files;
use crate::model::{Found, ItemKind};
use crate::platform::Rect;

pub const TILES_PER_ROW: usize = 4;
pub const BOX_WIDTH: i32 = 368;
pub const ROW_HEIGHT: i32 = 78;
const HEADER: i32 = 40;
const MAX_ROWS: usize = 4;
const GAP: i32 = 14;

/// (name, colour)
pub const GROUPS: [(&str, u32); 7] = [
    ("Programs", 0x5b8cff),
    ("AI", 0x9d7bff),
    ("Folders", 0xe0a84e),
    ("Images", 0x4ec9a5),
    ("Video", 0xe06c75),
    ("Audio", 0xd675c9),
    ("Documents and files", 0x8d99ae),
];

fn group_of(f: &Found) -> usize {
    let ext = files::extension_of(&f.target);
    let is = |category: &str| files::extensions(category).contains(&ext.as_str());
    // Programs, and the system places such as the Recycle Bin.
    let program = f.kind == ItemKind::App
        || f.target.starts_with("shell:")
        || ["exe", "url", "appimage"].contains(&ext.as_str());
    match f.kind {
        ItemKind::Folder => 2,
        _ if program => usize::from(is_ai(&f.name)),
        _ if is("images") => 3,
        _ if is("video") => 4,
        _ if is("audio") => 5,
        _ => 6,
    }
}

/// Non-empty groups in display order, each sorted by name.
/// `chosen` is the group the person dragged an entry to, if any.
pub fn group(entries: Vec<Found>, chosen: impl Fn(&Found) -> Option<usize>) -> Vec<(usize, Vec<Found>)> {
    let mut groups: Vec<Vec<Found>> = GROUPS.iter().map(|_| Vec::new()).collect();
    for f in entries {
        let g = chosen(&f).filter(|g| *g < GROUPS.len()).unwrap_or_else(|| group_of(&f));
        groups[g].push(f);
    }
    for g in &mut groups {
        g.sort_by_key(|f| f.name.to_lowercase());
    }
    groups.into_iter().enumerate().filter(|(_, g)| !g.is_empty()).collect()
}

/// Stacks boxes in columns inside `area` (logical pixels). Each box goes to the
/// shortest column; tall groups scroll inside their box.
pub fn layout(counts: &[usize], area: Rect) -> Vec<Rect> {
    if counts.is_empty() {
        return Vec::new();
    }
    let columns = (((area.w - GAP) / (BOX_WIDTH + GAP)).max(1) as usize).min(counts.len());
    let mut heights = vec![GAP; columns];
    let per_column = counts.len().div_ceil(columns) as i32;
    // Rows each box may show so that a full column still fits on screen.
    let fit = ((area.h - GAP) / per_column - GAP - HEADER) / ROW_HEIGHT;
    let max_rows = (fit.max(1) as usize).min(MAX_ROWS);
    counts
        .iter()
        .map(|&n| {
            let rows = n.div_ceil(TILES_PER_ROW).clamp(1, max_rows) as i32;
            let c = (0..columns).min_by_key(|&c| heights[c]).unwrap_or(0);
            let r = Rect { x: area.x + GAP + c as i32 * (BOX_WIDTH + GAP), y: area.y + heights[c], w: BOX_WIDTH, h: HEADER + rows * ROW_HEIGHT };
            heights[c] += r.h + GAP;
            r
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn grouping() {
        let f = |n: &str, t: &str, k| Found::new(n, t, k);
        let g = group(vec![
            f("b.png", "/d/b.png", ItemKind::File),
            f("a.JPG", "/d/a.JPG", ItemKind::File),
            f("Ollama", "/d/Ollama.lnk", ItemKind::App),
            f("Game", "/d/g.lnk", ItemKind::App),
            f("Stuff", "/d/Stuff", ItemKind::Folder),
            f("r.pdf", "/d/r.pdf", ItemKind::File),
        ], |_| None);
        assert_eq!(g.iter().map(|(i, v)| (*i, v.len())).collect::<Vec<_>>(), [(0, 1), (1, 1), (2, 1), (3, 2), (6, 1)]);
        assert_eq!(g[3].1[0].name, "a.JPG");
    }

    #[test]
    fn boxes_do_not_overlap_and_fit() {
        let area = Rect { x: 0, y: 0, w: 1280, h: 640 };
        let boxes = layout(&[30, 2, 9, 1, 5, 12, 3], area);
        for (i, a) in boxes.iter().enumerate() {
            assert!(a.x + a.w <= area.w && a.y + a.h <= area.h, "{a:?}");
            assert!(boxes[i + 1..].iter().all(|b| a.intersect(b).is_none()));
        }
    }
}
