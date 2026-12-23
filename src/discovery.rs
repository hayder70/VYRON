//! Finds installed applications, games and AI tools from the operating system's own registrations.
use crate::model::{Found, ItemKind};
use std::collections::HashSet;
use std::path::{Path, PathBuf};

#[derive(Debug, Default)]
pub struct Discovered {
    pub apps: Vec<Found>,
    pub games: Vec<Found>,
    pub ai: Vec<Found>,
}

const AI_NAMES: &[&str] = &[
    "chatgpt", "claude", "gemini", "copilot", "lm studio", "lm-studio", "ollama", "comfyui",
    "perplexity", "jan", "gpt4all", "stable diffusion", "cursor", "windsurf", "anythingllm",
    "msty", "invokeai", "fooocus",
];

/// Whole-word match, so that "Jan" does not match "January".
pub fn is_ai(name: &str) -> bool {
    let norm: String = name
        .to_lowercase()
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { ' ' })
        .collect();
    let padded = format!(" {} ", norm.split_whitespace().collect::<Vec<_>>().join(" "));
    AI_NAMES
        .iter()
        .any(|n| padded.contains(&format!(" {} ", n.replace('-', " "))))
}

/// Online shortcuts offered in the AI category. They are labelled as web links.
pub fn web_ai() -> Vec<Found> {
    [
        ("ChatGPT", "https://chatgpt.com"),
        ("Claude", "https://claude.ai"),
        ("Gemini", "https://gemini.google.com"),
        ("Microsoft Copilot", "https://copilot.microsoft.com"),
    ]
    .into_iter()
    .map(|(n, u)| Found::new(n, u, ItemKind::Url))
    .collect()
}

pub fn discover() -> Discovered {
    let mut d = Discovered::default();
    #[cfg(windows)]
    windows_apps(&mut d);
    #[cfg(unix)]
    linux_apps(&mut d);
    for dir in steam_libraries() {
        d.games.extend(steam_games(&dir));
    }
    #[cfg(windows)]
    d.games.extend(epic_games());
    d.ai = d.apps.iter().filter(|a| is_ai(&a.name)).cloned().collect();
    // AI programs live in their own category only.
    d.apps.retain(|a| !is_ai(&a.name));
    for list in [&mut d.apps, &mut d.games, &mut d.ai] {
        let mut seen = HashSet::new();
        list.retain(|f| seen.insert(f.name.to_lowercase()));
    }
    d
}

fn walk(dir: &Path, ext: &str, depth: usize, out: &mut Vec<PathBuf>) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for e in entries.flatten() {
        let p = e.path();
        if p.is_dir() {
            if depth < 5 {
                walk(&p, ext, depth + 1, out);
            }
        } else if p.extension().is_some_and(|x| x.eq_ignore_ascii_case(ext)) {
            out.push(p);
        }
    }
}

// ---------------- Windows: Start Menu shortcuts ----------------

#[cfg(windows)]
fn windows_apps(d: &mut Discovered) {
    let roots = ["ProgramData", "APPDATA"]
        .iter()
        .filter_map(std::env::var_os)
        .map(|v| PathBuf::from(v).join(r"Microsoft\Windows\Start Menu\Programs"));
    for root in roots {
        let mut links = Vec::new();
        walk(&root, "lnk", 0, &mut links);
        for link in links {
            let name = link.file_stem().unwrap_or_default().to_string_lossy().into_owned();
            if is_noise(&name) {
                continue;
            }
            let in_games = link
                .strip_prefix(&root)
                .is_ok_and(|r| r.to_string_lossy().to_lowercase().starts_with("games"));
            let f = Found::new(name, link.to_string_lossy(), ItemKind::App);
            if in_games {
                d.games.push(f);
            } else {
                d.apps.push(f);
            }
        }
    }
}

/// Uninstallers, help files and similar entries are not applications.
#[cfg(any(windows, test))]
pub fn is_noise(name: &str) -> bool {
    let n = name.to_lowercase();
    ["uninstall", "readme", "read me", "release notes", "documentation", "license", "website", "user guide"]
        .iter()
        .any(|w| n.contains(w))
}

// ---------------- Linux: freedesktop .desktop files ----------------

#[cfg(any(unix, test))]
#[derive(Debug, Default, PartialEq)]
pub struct DesktopEntry {
    pub name: String,
    pub exec: String,
    pub icon: String,
    pub categories: String,
    pub comment: String,
    pub terminal: bool,
}

/// Returns `None` for entries that a launcher must not show.
#[cfg(any(unix, test))]
pub fn parse_desktop(text: &str) -> Option<DesktopEntry> {
    let mut e = DesktopEntry::default();
    let mut in_main = false;
    let mut is_app = false;
    for line in text.lines() {
        let line = line.trim();
        if line.starts_with('[') {
            in_main = line == "[Desktop Entry]";
            continue;
        }
        if !in_main {
            continue;
        }
        let Some((k, v)) = line.split_once('=') else { continue };
        let v = v.trim().to_owned();
        match k.trim() {
            "Name" => e.name = v,
            "Exec" => e.exec = v,
            "Icon" => e.icon = v,
            "Categories" => e.categories = v,
            "Comment" => e.comment = v,
            "Terminal" => e.terminal = v == "true",
            "Type" => is_app = v == "Application",
            "NoDisplay" | "Hidden" if v == "true" => return None,
            _ => {}
        }
    }
    (is_app && !e.name.is_empty() && !e.exec.is_empty()).then_some(e)
}

#[cfg(unix)]
pub fn data_dirs() -> Vec<PathBuf> {
    let home = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
    let mut dirs = vec![std::env::var_os("XDG_DATA_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| home.join(".local/share"))];
    let system = std::env::var("XDG_DATA_DIRS").unwrap_or_else(|_| "/usr/local/share:/usr/share".into());
    dirs.extend(system.split(':').filter(|s| !s.is_empty()).map(PathBuf::from));
    dirs.push(home.join(".local/share/flatpak/exports/share"));
    dirs.push("/var/lib/flatpak/exports/share".into());
    dirs.push("/var/lib/snapd/desktop".into());
    dirs.dedup();
    dirs
}

#[cfg(unix)]
fn linux_apps(d: &mut Discovered) {
    let mut seen = HashSet::new();
    for dir in data_dirs() {
        let mut files = Vec::new();
        walk(&dir.join("applications"), "desktop", 0, &mut files);
        for file in files {
            // Earlier directories override later ones, as the desktop entry spec requires.
            if !seen.insert(file.file_name().map(|n| n.to_owned())) {
                continue;
            }
            let Some(e) = std::fs::read_to_string(&file).ok().and_then(|t| parse_desktop(&t)) else {
                continue;
            };
            let mut f = Found::new(e.name, file.to_string_lossy(), ItemKind::App);
            f.icon = e.icon;
            f.detail = e.comment;
            if e.categories.split(';').any(|c| c == "Game") {
                d.games.push(f);
            } else {
                d.apps.push(f);
            }
        }
    }
}

// ---------------- Game launchers ----------------

/// Reads `"key"  "value"` from Valve's text format.
pub fn vdf_values(text: &str, key: &str) -> Vec<String> {
    text.lines()
        .filter_map(|l| {
            let mut q = l.split('"');
            let (_, k, _, v) = (q.next()?, q.next()?, q.next()?, q.next()?);
            k.eq_ignore_ascii_case(key).then(|| v.replace("\\\\", "\\"))
        })
        .collect()
}

fn steam_libraries() -> Vec<PathBuf> {
    let mut roots: Vec<PathBuf> = Vec::new();
    #[cfg(windows)]
    for var in ["ProgramFiles(x86)", "ProgramFiles"] {
        if let Some(v) = std::env::var_os(var) {
            roots.push(PathBuf::from(v).join("Steam"));
        }
    }
    #[cfg(unix)]
    if let Some(home) = std::env::var_os("HOME").map(PathBuf::from) {
        roots.push(home.join(".local/share/Steam"));
        roots.push(home.join(".var/app/com.valvesoftware.Steam/.local/share/Steam"));
    }
    let mut libs = Vec::new();
    for root in roots {
        if let Ok(t) = std::fs::read_to_string(root.join("steamapps/libraryfolders.vdf")) {
            libs.extend(vdf_values(&t, "path").into_iter().map(PathBuf::from));
        }
        libs.push(root);
    }
    libs.sort();
    libs.dedup();
    libs
}

fn steam_games(library: &Path) -> Vec<Found> {
    let mut out = Vec::new();
    let Ok(entries) = std::fs::read_dir(library.join("steamapps")) else { return out };
    for e in entries.flatten() {
        let file = e.file_name().to_string_lossy().into_owned();
        if !(file.starts_with("appmanifest_") && file.ends_with(".acf")) {
            continue;
        }
        let Ok(text) = std::fs::read_to_string(e.path()) else { continue };
        let id = vdf_values(&text, "appid").into_iter().next().unwrap_or_default();
        let name = vdf_values(&text, "name").into_iter().next().unwrap_or_default();
        let tool = ["Steamworks", "Proton", "Steam Linux Runtime"].iter().any(|t| name.contains(t));
        if !name.is_empty() && !tool && !id.is_empty() && id.bytes().all(|b| b.is_ascii_digit()) {
            let mut f = Found::new(name, format!("steam://rungameid/{id}"), ItemKind::Url);
            f.detail = "Steam".into();
            out.push(f);
        }
    }
    out
}

#[cfg(windows)]
fn epic_games() -> Vec<Found> {
    let Some(base) = std::env::var_os("ProgramData") else { return Vec::new() };
    let mut files = Vec::new();
    walk(&PathBuf::from(base).join(r"Epic\EpicGamesLauncher\Data\Manifests"), "item", 4, &mut files);
    files
        .into_iter()
        .filter_map(|p| {
            let v: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(p).ok()?).ok()?;
            let name = v["DisplayName"].as_str()?;
            let app = v["AppName"].as_str()?;
            if !app.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-') {
                return None;
            }
            let url = format!("com.epicgames.launcher://apps/{app}?action=launch&silent=true");
            let mut f = Found::new(name, url, ItemKind::Url);
            f.detail = "Epic".into();
            Some(f)
        })
        .collect()
}

// ---------------- System tools ----------------

pub fn system_tools() -> Vec<Found> {
    let tool = |name: &str, target: String, icon: &str| {
        let mut f = Found::new(name, target, ItemKind::App);
        f.icon = icon.into();
        f
    };
    #[cfg(windows)]
    {
        let sys = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into());
        let mut v: Vec<Found> = [
            ("Task Manager", "Taskmgr.exe"),
            ("Device Manager", "devmgmt.msc"),
            ("Control Panel", "control.exe"),
            ("Disk Management", "diskmgmt.msc"),
            ("System Information", "msinfo32.exe"),
            ("Resource Monitor", "resmon.exe"),
            ("Services", "services.msc"),
            ("Disk Cleanup", "cleanmgr.exe"),
            ("Calculator", "calc.exe"),
            ("Command Prompt", "cmd.exe"),
        ]
        .into_iter()
        .map(|(n, file)| tool(n, format!(r"{sys}\System32\{file}"), ""))
        .collect();
        v.push(Found::new("Windows Settings", "ms-settings:", ItemKind::Url));
        v
    }
    #[cfg(unix)]
    {
        const TOOLS: &[(&str, &[&str], &str)] = &[
            ("System Monitor", &["gnome-system-monitor", "plasma-systemmonitor", "ksysguard", "xfce4-taskmanager", "mate-system-monitor"], "utilities-system-monitor"),
            ("Settings", &["gnome-control-center", "systemsettings", "systemsettings5", "xfce4-settings-manager", "cinnamon-settings"], "preferences-system"),
            ("Disks", &["gnome-disks", "partitionmanager", "gparted"], "drive-harddisk"),
            ("System Information", &["hardinfo", "kinfocenter", "hardinfo2"], "computer"),
            ("Terminal", &["gnome-terminal", "konsole", "xfce4-terminal", "mate-terminal", "xterm"], "utilities-terminal"),
            ("Files", &["nautilus", "dolphin", "thunar", "nemo", "pcmanfm"], "system-file-manager"),
            ("Calculator", &["gnome-calculator", "kcalc", "galculator", "mate-calc"], "accessories-calculator"),
        ];
        let path = std::env::var_os("PATH").unwrap_or_default();
        TOOLS
            .iter()
            .filter_map(|(name, bins, icon)| {
                bins.iter()
                    .flat_map(|b| std::env::split_paths(&path).map(move |d| d.join(b)))
                    .find(|p| p.is_file())
                    .map(|p| tool(name, p.to_string_lossy().into_owned(), icon))
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn desktop_entries() {
        let e = parse_desktop("[Desktop Entry]\nType=Application\nName=Editor\nName[ar]=x\nExec=ed %F\nIcon=ed\n[Desktop Action n]\nName=Other\n").unwrap();
        assert_eq!((e.name.as_str(), e.exec.as_str()), ("Editor", "ed %F"));
        assert!(parse_desktop("[Desktop Entry]\nType=Application\nName=A\nExec=a\nNoDisplay=true\n").is_none());
        assert!(parse_desktop("[Desktop Entry]\nType=Link\nName=A\nExec=a\n").is_none());
    }

    #[test]
    fn ai_names_match_whole_words() {
        for n in ["ChatGPT", "LM Studio", "Ollama", "ComfyUI", "Claude (Beta)", "Jan"] {
            assert!(is_ai(n), "{n}");
        }
        for n in ["January Planner", "Notepad", "Geminiano"] {
            assert!(!is_ai(n), "{n}");
        }
    }

    #[test]
    fn steam_manifest() {
        let t = "\"AppState\"\n{\n\t\"appid\"\t\t\"620\"\n\t\"name\"\t\t\"Portal 2\"\n}\n";
        assert_eq!(vdf_values(t, "appid"), ["620"]);
        assert_eq!(vdf_values(t, "name"), ["Portal 2"]);
    }

    #[test]
    fn noise_is_filtered() {
        assert!(is_noise("Uninstall Foo"));
        assert!(!is_noise("Foo"));
    }
}
