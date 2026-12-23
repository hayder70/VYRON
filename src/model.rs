//! Plain data types shared between modules.
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ItemKind {
    App,
    File,
    Folder,
    Url,
}

impl ItemKind {
    pub fn as_str(self) -> &'static str {
        match self {
            ItemKind::App => "app",
            ItemKind::File => "file",
            ItemKind::Folder => "folder",
            ItemKind::Url => "url",
        }
    }
    pub fn parse(s: &str) -> Self {
        match s {
            "file" => ItemKind::File,
            "folder" => ItemKind::Folder,
            "url" => ItemKind::Url,
            _ => ItemKind::App,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Category {
    pub id: i64,
    /// Stable key for built-in categories (`ai`, `apps`, ...) or `custom`.
    pub key: String,
    pub name: String,
    /// Built-in icon name, or a path to a user supplied image.
    pub icon: String,
    /// `#rrggbb`
    pub color: String,
    pub position: i64,
    pub visible: bool,
    pub sort: String,
}

impl Category {
    pub fn is_custom(&self) -> bool {
        self.key == "custom"
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Item {
    pub id: i64,
    pub category_id: i64,
    pub name: String,
    pub target: String,
    pub kind: ItemKind,
    /// `auto` (discovered), `scan` (indexed file) or `manual`.
    pub source: String,
    /// Icon hint (a theme icon name on Linux). Empty means "derive from target".
    pub icon: String,
    pub detail: String,
    pub favorite: bool,
    pub last_used: i64,
    pub mtime: i64,
}

/// An entry found by discovery or indexing, before it is stored.
#[derive(Debug, Clone, PartialEq)]
pub struct Found {
    pub name: String,
    pub target: String,
    pub kind: ItemKind,
    pub icon: String,
    pub detail: String,
    pub mtime: i64,
}

impl Found {
    pub fn new(name: impl Into<String>, target: impl Into<String>, kind: ItemKind) -> Self {
        Found {
            name: name.into(),
            target: target.into(),
            kind,
            icon: String::new(),
            detail: String::new(),
            mtime: 0,
        }
    }
}
