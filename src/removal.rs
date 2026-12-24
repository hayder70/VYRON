//! "Remove VYRON from this computer". Only files VYRON itself created are
//! deleted, by name; a folder goes only when nothing else is left in it.
use std::path::{Path, PathBuf};

/// Where the Linux install script and older Windows installs put things.
struct Installed {
    folder: PathBuf,
    shortcut: PathBuf,
}

fn installed() -> Option<Installed> {
    #[cfg(windows)]
    {
        let local = PathBuf::from(std::env::var_os("LOCALAPPDATA")?);
        let roaming = PathBuf::from(std::env::var_os("APPDATA")?);
        Some(Installed {
            folder: local.join(r"Programs\VYRON"),
            shortcut: roaming.join(r"Microsoft\Windows\Start Menu\Programs\VYRON.lnk"),
        })
    }
    #[cfg(unix)]
    {
        let home = PathBuf::from(std::env::var_os("HOME")?);
        let share = std::env::var_os("XDG_DATA_HOME").map(PathBuf::from).unwrap_or_else(|| home.join(".local/share"));
        Some(Installed { folder: home.join(".local/bin"), shortcut: share.join("applications/vyron.desktop") })
    }
}

#[cfg(windows)]
fn setup_uninstaller(exe: &Path) -> Option<PathBuf> {
    let folder = exe.parent()?;
    // A portable copy must not run whatever happens to lie beside it.
    let registered = crate::platform::installed_folder()?;
    if std::fs::canonicalize(registered).ok()? != std::fs::canonicalize(folder).ok()? {
        return None;
    }
    let uninstaller = folder.join("unins000.exe");
    (uninstaller.is_file() && folder.join("unins000.dat").is_file()).then_some(uninstaller)
}

/// What the confirmation shows.
pub fn plan(data: &Path, delete_data: bool) -> Vec<String> {
    let mut list = Vec::new();
    if let Ok(exe) = std::env::current_exe() {
        list.push(exe.display().to_string());
    }
    if let Some(i) = installed().filter(|i| i.shortcut.is_file()) {
        list.push(i.shortcut.display().to_string());
    }
    if delete_data {
        list.push(data.display().to_string());
    }
    list
}

fn is_own_data(name: &str) -> bool {
    matches!(name, "vyron.db" | "vyron.db-wal" | "vyron.db-shm" | "vyron.db-journal" | "vyron.lock")
        || (name.starts_with("vyron.v") && name.ends_with(".bak"))
}

fn is_cache_file(name: &str) -> bool {
    name.len() == 20 && name.ends_with(".png") && name[..16].bytes().all(|b| b.is_ascii_hexdigit())
}

fn remove_matching(dir: &Path, own: impl Fn(&str) -> bool) {
    for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        let is_file = entry.file_type().is_ok_and(|t| t.is_file());
        if is_file && entry.file_name().to_str().is_some_and(&own) {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

pub fn remove_data(data: &Path) {
    let cache = data.join("cache");
    // Never follow a link out of the data folder.
    if std::fs::symlink_metadata(&cache).is_ok_and(|m| m.is_dir()) {
        remove_matching(&cache, is_cache_file);
        let _ = std::fs::remove_dir(&cache);
    }
    remove_matching(data, is_own_data);
    let _ = std::fs::remove_dir(data);
}

/// Runs after the window has closed and the data folder's lock is released.
pub fn finish(data: &Path, delete_data: bool) -> Result<(), String> {
    crate::platform::set_autostart(false)?;
    if delete_data {
        remove_data(data);
    }
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    // An installed copy has its own uninstaller, which also takes the shortcuts
    // and the entry under Settings > Apps with it.
    #[cfg(windows)]
    if let Some(uninstaller) = setup_uninstaller(&exe) {
        crate::platform::unmark_running();
        return std::process::Command::new(uninstaller)
            .args(["/SILENT", "/SUPPRESSMSGBOXES", "/NORESTART"])
            .current_dir(std::env::temp_dir())
            .spawn()
            .map(drop)
            .map_err(|e| e.to_string());
    }
    let installed = installed();
    if let Some(i) = &installed {
        let _ = std::fs::remove_file(&i.shortcut);
    }
    // The install folder is removed only if the program was running from it.
    let folder = installed.map(|i| i.folder).filter(|f| exe.parent() == Some(f.as_path()) && cfg!(windows));
    delete_program(&exe, folder.as_deref())
}

#[cfg(unix)]
fn delete_program(exe: &Path, _folder: Option<&Path>) -> Result<(), String> {
    std::fs::remove_file(exe).map_err(|e| format!("{}: {e}", exe.display()))
}

/// Windows cannot delete a running program, so a hidden helper does it a moment
/// later. Paths travel in variables and are never part of the command text.
#[cfg(windows)]
fn delete_program(exe: &Path, folder: Option<&Path>) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const NO_WINDOW: u32 = 0x0800_0000;
    const SCRIPT: &str = "for ($i = 0; $i -lt 20; $i++) { Start-Sleep -Milliseconds 500; \
        Remove-Item -LiteralPath $env:VYRON_EXE -Force -ErrorAction SilentlyContinue; \
        if (-not (Test-Path -LiteralPath $env:VYRON_EXE)) { break } }; \
        if ($env:VYRON_DIR -and -not (Get-ChildItem -LiteralPath $env:VYRON_DIR -Force)) { Remove-Item -LiteralPath $env:VYRON_DIR }";
    let root = std::env::var_os("SystemRoot").unwrap_or_else(|| r"C:\Windows".into());
    let shell = PathBuf::from(root).join(r"System32\WindowsPowerShell\v1.0\powershell.exe");
    let mut command = std::process::Command::new(shell);
    command
        .args(["-NoProfile", "-NonInteractive", "-Command", SCRIPT])
        .env("VYRON_EXE", exe)
        .env_remove("VYRON_DIR")
        .current_dir(std::env::temp_dir())
        .creation_flags(NO_WINDOW);
    if let Some(f) = folder {
        command.env("VYRON_DIR", f);
    }
    command.spawn().map(drop).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_vyrons_own_files_are_removed() {
        let dir = std::env::temp_dir().join(format!("vyron-removal-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("cache")).unwrap();
        for f in ["vyron.db", "vyron.v1.bak", "vyron.lock", "photo.png", "notes.txt", "cache/0123456789abcdef.png", "cache/family.png"] {
            std::fs::write(dir.join(f), b"x").unwrap();
        }
        remove_data(&dir);
        for gone in ["vyron.db", "vyron.v1.bak", "vyron.lock", "cache/0123456789abcdef.png"] {
            assert!(!dir.join(gone).exists(), "{gone}");
        }
        for kept in ["photo.png", "notes.txt", "cache/family.png"] {
            assert!(dir.join(kept).exists(), "{kept}");
        }
        std::fs::remove_dir_all(dir).unwrap();
    }
}
