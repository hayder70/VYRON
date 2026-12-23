//! SQLite persistence: categories, items, indexed folders and settings.
use crate::model::{Category, Found, Item, ItemKind};
use crate::settings::Settings;
use rusqlite::{params, Connection, OptionalExtension, Result};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

const SCHEMA_VERSION: i64 = 1;

/// (key, English name, icon, colour)
const DEFAULT_CATEGORIES: &[(&str, &str, &str, &str)] = &[
    ("ai", "AI", "ai", "#9d7bff"),
    ("apps", "Apps", "apps", "#5b8cff"),
    ("documents", "Documents", "documents", "#e0a84e"),
    ("images", "Images", "images", "#4ec9a5"),
    ("video", "Video", "video", "#e06c75"),
    ("audio", "Audio", "audio", "#d675c9"),
    ("games", "Games", "games", "#7fc45a"),
    ("tools", "Tools", "tools", "#8d99ae"),
];

/// Portable form of the user's configuration.
#[derive(Debug, Serialize, Deserialize)]
pub struct Export {
    pub app: String,
    pub version: i64,
    pub settings: Settings,
    pub categories: Vec<Category>,
    pub items: Vec<Item>,
    pub folders: Vec<(String, String, bool)>,
}

pub struct Database {
    conn: Connection,
    pub path: PathBuf,
}

impl Database {
    pub fn open(path: &Path) -> Result<Self> {
        let existed = path.exists();
        let conn = Connection::open(path)?;
        conn.busy_timeout(std::time::Duration::from_secs(3))?;
        conn.execute_batch("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;")?;
        let version: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
        let db = Database { conn, path: path.to_owned() };
        // An update must never destroy settings: copy the file before changing its layout.
        if existed && version > 0 && version < SCHEMA_VERSION {
            db.backup_to(&path.with_extension(format!("v{version}.bak")))?;
        }
        db.migrate(version)?;
        Ok(db)
    }

    fn migrate(&self, version: i64) -> Result<()> {
        if version >= SCHEMA_VERSION {
            return Ok(());
        }
        let tx = self.conn.unchecked_transaction()?;
        tx.execute_batch(
            "CREATE TABLE categories(
               id INTEGER PRIMARY KEY, key TEXT NOT NULL, name TEXT NOT NULL, icon TEXT NOT NULL,
               color TEXT NOT NULL, position INTEGER NOT NULL, visible INTEGER NOT NULL DEFAULT 1,
               sort TEXT NOT NULL DEFAULT 'name');
             CREATE TABLE items(
               id INTEGER PRIMARY KEY,
               category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
               name TEXT NOT NULL, target TEXT NOT NULL, kind TEXT NOT NULL, source TEXT NOT NULL,
               icon TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '',
               favorite INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0,
               last_used INTEGER NOT NULL DEFAULT 0, mtime INTEGER NOT NULL DEFAULT 0,
               UNIQUE(category_id, target));
             CREATE TABLE folders(
               category_key TEXT NOT NULL, path TEXT NOT NULL, excluded INTEGER NOT NULL DEFAULT 0,
               UNIQUE(category_key, path));
             CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);",
        )?;
        for (i, (key, name, icon, color)) in DEFAULT_CATEGORIES.iter().enumerate() {
            tx.execute(
                "INSERT INTO categories(key,name,icon,color,position,sort) VALUES(?1,?2,?3,?4,?5,?6)",
                params![key, name, icon, color, i as i64, "name"],
            )?;
        }
        tx.execute_batch(&format!("PRAGMA user_version={SCHEMA_VERSION}"))?;
        tx.commit()
    }

    // ---- settings ----

    pub fn settings(&self) -> Result<Settings> {
        let raw: Option<String> = self
            .conn
            .query_row("SELECT value FROM settings WHERE key='prefs'", [], |r| r.get(0))
            .optional()?;
        Ok(raw
            .and_then(|s| serde_json::from_str::<Settings>(&s).ok())
            .unwrap_or_default()
            .sanitized())
    }

    pub fn save_settings(&self, s: &Settings) -> Result<()> {
        let json = serde_json::to_string(s).expect("settings are serialisable");
        self.set_value("prefs", &json)
    }

    pub fn value(&self, key: &str) -> Result<Option<String>> {
        self.conn
            .query_row("SELECT value FROM settings WHERE key=?1", [key], |r| r.get(0))
            .optional()
    }

    pub fn set_value(&self, key: &str, value: &str) -> Result<()> {
        self.conn.execute(
            "INSERT INTO settings(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2",
            params![key, value],
        )?;
        Ok(())
    }

    // ---- categories ----

    pub fn categories(&self) -> Result<Vec<Category>> {
        let mut st = self
            .conn
            .prepare("SELECT id,key,name,icon,color,position,visible,sort FROM categories ORDER BY position,id")?;
        let rows = st.query_map([], |r| {
            Ok(Category {
                id: r.get(0)?,
                key: r.get(1)?,
                name: r.get(2)?,
                icon: r.get(3)?,
                color: r.get(4)?,
                position: r.get(5)?,
                visible: r.get(6)?,
                sort: r.get(7)?,
            })
        })?;
        rows.collect()
    }

    pub fn category_by_key(&self, key: &str) -> Result<Option<i64>> {
        self.conn
            .query_row("SELECT id FROM categories WHERE key=?1", [key], |r| r.get(0))
            .optional()
    }

    pub fn add_category(&self, name: &str, icon: &str, color: &str) -> Result<i64> {
        self.conn.execute(
            "INSERT INTO categories(key,name,icon,color,position)
             VALUES('custom',?1,?2,?3,(SELECT COALESCE(MAX(position),-1)+1 FROM categories))",
            params![name, icon, color],
        )?;
        Ok(self.conn.last_insert_rowid())
    }

    pub fn update_category(&self, c: &Category) -> Result<()> {
        self.conn.execute(
            "UPDATE categories SET name=?2,icon=?3,color=?4,visible=?5,sort=?6 WHERE id=?1",
            params![c.id, c.name, c.icon, c.color, c.visible, c.sort],
        )?;
        Ok(())
    }

    /// Removes a custom category and its entries. Files on disk are never touched.
    pub fn delete_category(&self, id: i64) -> Result<bool> {
        Ok(self.conn.execute("DELETE FROM categories WHERE id=?1 AND key='custom'", [id])? > 0)
    }

    pub fn move_category(&self, id: i64, delta: i64) -> Result<()> {
        let mut ids: Vec<i64> = self.categories()?.iter().map(|c| c.id).collect();
        let Some(from) = ids.iter().position(|&x| x == id) else { return Ok(()) };
        let to = (from as i64 + delta).clamp(0, ids.len() as i64 - 1) as usize;
        let moved = ids.remove(from);
        ids.insert(to, moved);
        let tx = self.conn.unchecked_transaction()?;
        for (pos, cid) in ids.iter().enumerate() {
            tx.execute("UPDATE categories SET position=?2 WHERE id=?1", params![cid, pos as i64])?;
        }
        tx.commit()
    }

    // ---- items ----

    pub fn items(&self, category_id: i64, sort: &str) -> Result<Vec<Item>> {
        let order = match sort {
            "recent" => "last_used DESC, name COLLATE NOCASE",
            "date" => "mtime DESC, name COLLATE NOCASE",
            _ => "name COLLATE NOCASE",
        };
        let mut st = self.conn.prepare(&format!(
            "SELECT id,category_id,name,target,kind,source,icon,detail,favorite,last_used,mtime
             FROM items WHERE category_id=?1 AND hidden=0 ORDER BY favorite DESC, {order}"
        ))?;
        let rows = st.query_map([category_id], |r| {
            Ok(Item {
                id: r.get(0)?,
                category_id: r.get(1)?,
                name: r.get(2)?,
                target: r.get(3)?,
                kind: ItemKind::parse(&r.get::<_, String>(4)?),
                source: r.get(5)?,
                icon: r.get(6)?,
                detail: r.get(7)?,
                favorite: r.get(8)?,
                last_used: r.get(9)?,
                mtime: r.get(10)?,
            })
        })?;
        rows.collect()
    }

    /// Adds an entry chosen by the user. Re-adding a removed entry brings it back.
    pub fn add_manual(&self, category_id: i64, f: &Found) -> Result<()> {
        self.conn.execute(
            "INSERT INTO items(category_id,name,target,kind,source,icon,detail,mtime)
             VALUES(?1,?2,?3,?4,'manual',?5,?6,?7)
             ON CONFLICT(category_id,target) DO UPDATE SET hidden=0, name=?2, source='manual'",
            params![category_id, f.name, f.target, f.kind.as_str(), f.icon, f.detail, f.mtime],
        )?;
        Ok(())
    }

    /// Replaces the discovered entries of a category, keeping favourites, usage and removals.
    pub fn sync_found(&self, category_id: i64, source: &str, found: &[Found]) -> Result<()> {
        let tx = self.conn.unchecked_transaction()?;
        tx.execute_batch("CREATE TEMP TABLE IF NOT EXISTS seen(target TEXT PRIMARY KEY); DELETE FROM seen;")?;
        {
            let mut mark = tx.prepare("INSERT OR IGNORE INTO seen VALUES(?1)")?;
            let mut upsert = tx.prepare(
                "INSERT INTO items(category_id,name,target,kind,source,icon,detail,mtime)
                 VALUES(?1,?2,?3,?4,?5,?6,?7,?8)
                 ON CONFLICT(category_id,target) DO UPDATE SET
                   name=?2, icon=?6, detail=?7, mtime=?8 WHERE items.source=?5",
            )?;
            for f in found {
                mark.execute([&f.target])?;
                upsert.execute(params![
                    category_id, f.name, f.target, f.kind.as_str(), source, f.icon, f.detail, f.mtime
                ])?;
            }
        }
        tx.execute(
            "DELETE FROM items WHERE category_id=?1 AND source=?2 AND hidden=0
             AND target NOT IN (SELECT target FROM seen)",
            params![category_id, source],
        )?;
        tx.commit()
    }

    /// Removes an entry from the library only.
    pub fn remove_item(&self, id: i64) -> Result<()> {
        self.conn.execute("DELETE FROM items WHERE id=?1 AND source='manual'", [id])?;
        self.conn.execute("UPDATE items SET hidden=1 WHERE id=?1", [id])?;
        Ok(())
    }

    pub fn restore_removed(&self) -> Result<usize> {
        self.conn.execute("UPDATE items SET hidden=0 WHERE hidden=1", [])
    }

    pub fn toggle_favorite(&self, id: i64) -> Result<()> {
        self.conn.execute("UPDATE items SET favorite=1-favorite WHERE id=?1", [id])?;
        Ok(())
    }

    pub fn mark_used(&self, id: i64, now: i64) -> Result<()> {
        self.conn.execute("UPDATE items SET last_used=?2 WHERE id=?1", params![id, now])?;
        Ok(())
    }

    // ---- indexed folders ----

    /// (category key, path, excluded)
    pub fn folders(&self) -> Result<Vec<(String, String, bool)>> {
        let mut st = self
            .conn
            .prepare("SELECT category_key,path,excluded FROM folders ORDER BY category_key,excluded,path")?;
        let rows = st.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?;
        rows.collect()
    }

    pub fn add_folder(&self, key: &str, path: &str, excluded: bool) -> Result<()> {
        self.conn.execute(
            "INSERT OR REPLACE INTO folders(category_key,path,excluded) VALUES(?1,?2,?3)",
            params![key, path, excluded],
        )?;
        Ok(())
    }

    pub fn remove_folder(&self, key: &str, path: &str) -> Result<()> {
        self.conn
            .execute("DELETE FROM folders WHERE category_key=?1 AND path=?2", params![key, path])?;
        Ok(())
    }

    // ---- backup / export ----

    /// Writes a consistent copy of the database. An existing file is replaced.
    pub fn backup_to(&self, dest: &Path) -> Result<()> {
        if dest == self.path {
            return Err(rusqlite::Error::InvalidPath(dest.to_owned()));
        }
        let _ = std::fs::remove_file(dest);
        self.conn
            .execute("VACUUM INTO ?1", [dest.to_string_lossy().as_ref()])?;
        Ok(())
    }

    pub fn export(&self) -> Result<Export> {
        let categories = self.categories()?;
        let mut items = Vec::new();
        for c in &categories {
            items.extend(
                self.items(c.id, "name")?
                    .into_iter()
                    .filter(|i| i.source == "manual" || i.favorite),
            );
        }
        Ok(Export {
            app: "VYRON".into(),
            version: SCHEMA_VERSION,
            settings: self.settings()?,
            categories,
            items,
            folders: self.folders()?,
        })
    }

    /// Merges an exported configuration into the current one in a single transaction.
    pub fn import(&self, e: &Export) -> std::result::Result<(), String> {
        if e.app != "VYRON" || e.version > SCHEMA_VERSION {
            return Err("This file is not a VYRON export from a supported version.".into());
        }
        let err = |x: rusqlite::Error| x.to_string();
        let tx = self.conn.unchecked_transaction().map_err(err)?;
        self.save_settings(&e.settings.clone().sanitized()).map_err(err)?;
        for c in &e.categories {
            let existing: Option<i64> = if c.key == "custom" {
                tx.query_row("SELECT id FROM categories WHERE key='custom' AND name=?1", [&c.name], |r| r.get(0))
                    .optional()
                    .map_err(err)?
            } else {
                self.category_by_key(&c.key).map_err(err)?
            };
            let id = match existing {
                Some(id) => id,
                None if c.key == "custom" => self.add_category(&c.name, &c.icon, &c.color).map_err(err)?,
                None => continue,
            };
            let mut updated = c.clone();
            updated.id = id;
            self.update_category(&updated).map_err(err)?;
            tx.execute("UPDATE categories SET position=?2 WHERE id=?1", params![id, c.position])
                .map_err(err)?;
            for i in e.items.iter().filter(|i| i.category_id == c.id) {
                tx.execute(
                    "INSERT INTO items(category_id,name,target,kind,source,icon,detail,favorite,mtime)
                     VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9)
                     ON CONFLICT(category_id,target) DO UPDATE SET favorite=?8, hidden=0",
                    params![id, i.name, i.target, i.kind.as_str(), i.source, i.icon, i.detail, i.favorite, i.mtime],
                )
                .map_err(err)?;
            }
        }
        for (k, p, x) in &e.folders {
            self.add_folder(k, p, *x).map_err(err)?;
        }
        tx.commit().map_err(err)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("vyron-db-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d.join("vyron.db")
    }

    fn found(n: &str) -> Found {
        Found::new(n, format!("/x/{n}"), ItemKind::App)
    }

    #[test]
    fn defaults_and_settings_persist_across_reopen() {
        let p = temp("persist");
        {
            let db = Database::open(&p).unwrap();
            assert_eq!(db.categories().unwrap().len(), 8);
            let mut s = db.settings().unwrap();
            s.auto_hide = true;
            s.icon_size = 40;
            db.save_settings(&s).unwrap();
        }
        let s = Database::open(&p).unwrap().settings().unwrap();
        assert!(s.auto_hide);
        assert_eq!(s.icon_size, 40);
    }

    #[test]
    fn rescan_keeps_favourites_and_removals() {
        let db = Database::open(&temp("sync")).unwrap();
        let c = db.category_by_key("apps").unwrap().unwrap();
        db.sync_found(c, "auto", &[found("a"), found("b"), found("c")]).unwrap();
        let v = db.items(c, "name").unwrap();
        db.toggle_favorite(v[1].id).unwrap();
        db.remove_item(v[0].id).unwrap();
        db.sync_found(c, "auto", &[found("a"), found("b")]).unwrap();
        let v = db.items(c, "name").unwrap();
        assert_eq!(v.iter().map(|i| i.name.as_str()).collect::<Vec<_>>(), ["b"]);
        assert!(v[0].favorite);
    }

    #[test]
    fn custom_categories_reorder_and_delete() {
        let db = Database::open(&temp("cat")).unwrap();
        let id = db.add_category("Work", "work", "#ffffff").unwrap();
        db.move_category(id, -100).unwrap();
        assert_eq!(db.categories().unwrap()[0].id, id);
        db.add_manual(id, &found("a")).unwrap();
        assert!(db.delete_category(id).unwrap());
        let builtin = db.category_by_key("ai").unwrap().unwrap();
        assert!(!db.delete_category(builtin).unwrap(), "built-ins cannot be deleted");
    }

    #[test]
    fn export_import_and_backup() {
        let a = Database::open(&temp("exp")).unwrap();
        let id = a.add_category("Work", "work", "#ffffff").unwrap();
        a.add_manual(id, &found("a")).unwrap();
        a.add_folder("images", "/pics", false).unwrap();
        let json = serde_json::to_string(&a.export().unwrap()).unwrap();
        let b = Database::open(&temp("imp")).unwrap();
        b.import(&serde_json::from_str(&json).unwrap()).unwrap();
        let w = b.categories().unwrap().into_iter().find(|c| c.name == "Work").unwrap();
        assert_eq!(b.items(w.id, "name").unwrap().len(), 1);
        assert_eq!(b.folders().unwrap().len(), 1);
        let bak = a.path.with_extension("bak");
        a.backup_to(&bak).unwrap();
        assert_eq!(Database::open(&bak).unwrap().categories().unwrap().len(), 9);
        assert!(a.backup_to(&a.path.clone()).is_err());
    }
}
