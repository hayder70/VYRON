//! English is the language of the source. The other languages live in
//! `lang/*/LC_MESSAGES/vyron.po`, shared by the interface and this code.
use std::collections::HashMap;
use std::sync::OnceLock;

/// (code, the language's own name)
pub const LANGUAGES: [(&str, &str); 7] = [
    ("en", "English"),
    ("ar", "العربية"),
    ("zh", "简体中文"),
    ("ja", "日本語"),
    ("ko", "한국어"),
    ("hi", "हिन्दी"),
    ("ur", "اردو"),
];

const FILES: [(&str, &str); 6] = [
    ("ar", include_str!("../lang/ar/LC_MESSAGES/vyron.po")),
    ("zh", include_str!("../lang/zh/LC_MESSAGES/vyron.po")),
    ("ja", include_str!("../lang/ja/LC_MESSAGES/vyron.po")),
    ("ko", include_str!("../lang/ko/LC_MESSAGES/vyron.po")),
    ("hi", include_str!("../lang/hi/LC_MESSAGES/vyron.po")),
    ("ur", include_str!("../lang/ur/LC_MESSAGES/vyron.po")),
];

pub fn is_known(code: &str) -> bool {
    LANGUAGES.iter().any(|l| l.0 == code)
}

/// The files are generated with one JSON-style string per line.
fn parse(po: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();
    let mut id = None;
    for line in po.lines() {
        if let Some(v) = line.strip_prefix("msgid ") {
            id = serde_json::from_str::<String>(v).ok().filter(|s| !s.is_empty());
        } else if let (Some(v), Some(k)) = (line.strip_prefix("msgstr "), id.take()) {
            if let Ok(t) = serde_json::from_str(v) {
                map.insert(k, t);
            }
        }
    }
    map
}

/// The translation of `english`, or `english` itself when there is none.
pub fn tr(lang: &str, english: &str) -> String {
    static TABLES: OnceLock<HashMap<&str, HashMap<String, String>>> = OnceLock::new();
    let tables = TABLES.get_or_init(|| FILES.iter().map(|(code, po)| (*code, parse(po))).collect());
    tables.get(lang).and_then(|t| t.get(english)).cloned().unwrap_or_else(|| english.to_owned())
}

/// Like `tr`, with one `{}` filled in.
pub fn trf(lang: &str, english: &str, value: &str) -> String {
    tr(lang, english).replacen("{}", value, 1)
}

/// Switches the interface. Needs a window to exist already.
pub fn select(lang: &str) {
    let _ = slint::select_bundled_translation(if lang == "en" { "" } else { lang });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_language_has_every_message() {
        let tables: Vec<_> = FILES.iter().map(|(c, po)| (*c, parse(po))).collect();
        assert!(tables[0].1.len() > 200);
        for (code, t) in &tables {
            assert_eq!(t.len(), tables[0].1.len(), "{code}");
            assert!(t.iter().all(|(k, v)| !v.is_empty() && k.matches("{}").count() == v.matches("{}").count()), "{code}");
        }
        assert_eq!(tr("en", "Cancel"), "Cancel");
        assert_eq!(tr("ja", "Cancel"), "キャンセル");
    }
}
