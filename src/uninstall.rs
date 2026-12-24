//! Removing a program through its own uninstaller or the system's package
//! manager. Nothing here deletes files itself, and nothing runs before the
//! person has seen exactly what will be removed and agreed.

#[cfg_attr(windows, allow(dead_code))]
#[derive(Debug)]
pub struct Uninstall {
    /// What the system calls the thing that will be removed.
    pub name: String,
    plan: Plan,
}

#[derive(Debug)]
enum Plan {
    /// Windows: the program's registered uninstaller.
    #[cfg(windows)]
    Program { exe: String, args: String },
    /// A page or window where the system does the removal itself.
    #[cfg(windows)]
    Open(String),
    /// Steam removes its own games and asks again itself.
    #[cfg(windows)]
    Steam(String),
    #[cfg(unix)]
    Command { program: &'static str, args: Vec<String>, removes: Vec<String> },
}

impl Uninstall {
    pub fn description(&self, ar: bool) -> String {
        match &self.plan {
            #[cfg(windows)]
            Plan::Program { exe, args } => {
                let head = if ar { "ستعمل أداة الإزالة الخاصة بالبرنامج:" } else { "The program's own uninstaller will run:" };
                format!("{head}\n{exe} {args}")
            }
            #[cfg(windows)]
            Plan::Open(_) => if ar {
                "لم أجد أداة إزالة مسجلة بهذا الاسم. سأفتح صفحة البرامج في ويندوز لتزيله منها."
            } else {
                "No registered uninstaller has this name. Windows' installed-apps page will open instead."
            }
            .into(),
            #[cfg(windows)]
            Plan::Steam(id) => if ar {
                format!("سيُطلب من Steam إزالة اللعبة رقم {id}.")
            } else {
                format!("Steam will be asked to uninstall game {id}.")
            },
            #[cfg(unix)]
            Plan::Command { removes, .. } => {
                let head = if ar { "ستُزال الحزم التالية (قد يُطلب منك الإذن):" } else { "These packages will be removed (you may be asked for permission):" };
                format!("{head}\n{}", removes.join(", "))
            }
        }
    }

    pub fn run(self) -> Result<(), String> {
        match self.plan {
            #[cfg(windows)]
            Plan::Program { exe, args } => crate::platform::run_uninstaller(&exe, &args),
            #[cfg(windows)]
            Plan::Open(url) => crate::platform::open(&url, crate::model::ItemKind::Url),
            #[cfg(windows)]
            Plan::Steam(id) => crate::platform::open(&format!("steam://uninstall/{id}"), crate::model::ItemKind::Url),
            #[cfg(unix)]
            Plan::Command { program, args, .. } => {
                let status = std::process::Command::new(program)
                    .args(&args)
                    .stdin(std::process::Stdio::null())
                    .status()
                    .map_err(|e| format!("{program}: {e}"))?;
                status.success().then_some(()).ok_or_else(|| "The program was not removed.".into())
            }
        }
    }
}

/// True when a registry `DisplayName` is the shortcut's name, optionally followed
/// by a version or architecture ("7-Zip 24.08 (x64)" for "7-Zip").
#[cfg(any(windows, test))]
pub fn same_program(shortcut: &str, display: &str) -> bool {
    let (s, d) = (shortcut.trim().to_lowercase(), display.trim().to_lowercase());
    if s.is_empty() {
        return false;
    }
    let Some(rest) = d.strip_prefix(&s) else { return false };
    if rest.is_empty() {
        return true;
    }
    let Some(rest) = rest.strip_prefix(' ') else { return false };
    rest.split_whitespace().all(|w| {
        let w = w.trim_matches(|c| c == '(' || c == ')' || c == '-');
        w.is_empty()
            || matches!(w, "x64" | "x86" | "64-bit" | "32-bit" | "version" | "en-us")
            || w.trim_start_matches('v').starts_with(|c: char| c.is_ascii_digit())
    })
}

/// Splits a registry `UninstallString` into the program and its arguments.
#[cfg(any(windows, test))]
pub fn split_uninstall_string(s: &str) -> Option<(String, String)> {
    let s = s.trim();
    let (exe, args) = if let Some(rest) = s.strip_prefix('"') {
        rest.split_once('"')?
    } else {
        // Unquoted paths may contain spaces: the program ends at the first ".exe".
        let lower = s.to_ascii_lowercase();
        let end = lower
            .match_indices(".exe")
            .map(|(i, _)| i + 4)
            .find(|&e| lower[e..].chars().next().is_none_or(char::is_whitespace))?;
        s.split_at(end)
    };
    (!exe.is_empty()).then(|| (exe.to_owned(), args.trim().to_owned()))
}

#[cfg(any(windows, test))]
fn file_name(path: &str) -> String {
    path.rsplit(['\\', '/']).next().unwrap_or(path).to_ascii_lowercase()
}

/// Longest command the confirmation can show in full.
#[cfg(any(windows, test))]
const MAX_SHOWN: usize = 260;

/// Decides whether a registered command may be run directly, given the resolved
/// long path of its program. Returns the arguments to pass. Anything doubtful
/// is left to Windows' own installed-apps page.
#[cfg(any(windows, test))]
pub fn vet(exe: &str, args: &str) -> Option<String> {
    let file = file_name(exe);
    // Only real programs: scripts and shortcuts are handed to an interpreter.
    let stem = file.strip_suffix(".exe")?;
    // Programs whose arguments are themselves code, or name what to run.
    const INTERPRETERS: &[&str] = &[
        "cmd", "powershell", "powershell_ise", "pwsh", "wscript", "cscript", "mshta", "rundll32", "regsvr32", "conhost",
        "explorer", "forfiles", "pcalua", "wsl", "bash", "sh", "msbuild", "installutil", "regasm", "regsvcs", "wmic",
        "schtasks", "reg", "sc", "net", "python", "pythonw", "node", "java", "javaw", "ruby", "perl", "wt",
    ];
    if INTERPRETERS.contains(&stem) {
        return None;
    }
    let args = if stem == "msiexec" { msiexec_args(args)? } else { args.to_owned() };
    let hidden = |c: char| c.is_control() || crate::security::is_bidi(c);
    let length = exe.chars().count() + 1 + args.chars().count();
    (length <= MAX_SHOWN && !exe.chars().any(hidden) && !args.chars().any(hidden)).then_some(args)
}

/// Accepts only the removal of one product code, rebuilt from scratch.
/// (`/I{GUID}` opens the repair dialog, so it becomes `/X{GUID}`.)
#[cfg(any(windows, test))]
fn msiexec_args(args: &str) -> Option<String> {
    let mut words = args.split_whitespace();
    let first = words.next()?;
    let guid = match first.get(..2)? {
        "/X" | "/x" | "/I" | "/i" => &first[2..],
        _ => return None,
    };
    let inner = guid.strip_prefix('{')?.strip_suffix('}')?;
    let parts: Vec<&str> = inner.split('-').collect();
    let is_guid = parts.iter().map(|p| p.len()).eq([8, 4, 4, 4, 12]) && parts.iter().all(|p| p.bytes().all(|b| b.is_ascii_hexdigit()));
    if !is_guid {
        return None;
    }
    let mut out = format!("/X{guid}");
    for word in words {
        if !["/quiet", "/passive", "/norestart", "/qn", "/qb"].contains(&word.to_ascii_lowercase().as_str()) {
            return None;
        }
        out.push(' ');
        out.push_str(word);
    }
    Some(out)
}

#[cfg(windows)]
pub fn find(name: &str, target: &str) -> Result<Uninstall, String> {
    let new = |name: &str, plan| Ok(Uninstall { name: name.to_owned(), plan });
    if let Some(id) = target.strip_prefix("steam://rungameid/") {
        if !id.is_empty() && id.bytes().all(|b| b.is_ascii_digit()) {
            return new(name, Plan::Steam(id.to_owned()));
        }
    }
    let mut matches: Vec<(String, String)> = crate::platform::installed_programs()
        .into_iter()
        .filter(|(display, _)| same_program(name, display))
        .collect();
    matches.sort();
    matches.dedup();
    // Several candidates: never guess which one the person means.
    if let [(display, command)] = matches.as_slice() {
        if let Some((exe, args)) = split_uninstall_string(command) {
            if let Some(exe) = crate::platform::resolve_program(&exe) {
                if let Some(args) = vet(&exe, &args) {
                    return new(display, Plan::Program { exe, args });
                }
            }
        }
    }
    new(name, Plan::Open("ms-settings:appsfeatures".into()))
}

#[cfg(unix)]
pub fn find(name: &str, target: &str) -> Result<Uninstall, String> {
    use std::path::Path;
    let refused = || "This program was not installed by a supported package manager.".to_owned();
    let valid = |s: &str| {
        !s.is_empty() && !s.starts_with('-') && s.bytes().all(|b| b.is_ascii_alphanumeric() || b"+-._".contains(&b))
    };
    let command = |label: &str, program, args: Vec<&str>, removes: Vec<String>| {
        Ok(Uninstall {
            name: label.to_owned(),
            plan: Plan::Command { program, args: args.into_iter().map(str::to_owned).collect(), removes },
        })
    };
    // `dpkg -S` reads its argument as a pattern.
    if !target.ends_with(".desktop") || !Path::new(target).is_absolute() || target.contains(['*', '?', '[', '\\']) || !Path::new(target).is_file() {
        return Err(refused());
    }
    let stem = Path::new(target).file_stem().and_then(|s| s.to_str()).ok_or_else(refused)?;
    if target.contains("/flatpak/exports/") && valid(stem) {
        let scope = if target.starts_with("/var/") { "--system" } else { "--user" };
        return command(name, "/usr/bin/flatpak", vec!["uninstall", scope, "-y", "--noninteractive", stem], vec![stem.into()]);
    }
    if target.starts_with("/var/lib/snapd/") {
        let snap = stem.split('_').next().unwrap_or_default();
        if valid(snap) {
            return command(name, "/usr/bin/pkexec", vec!["/usr/bin/snap", "remove", snap], vec![snap.into()]);
        }
    }
    // Debian and Ubuntu: ask which package owns the launcher, then simulate.
    let run = |program: &str, args: &[&str]| {
        let out = std::process::Command::new(program).args(args).env("LC_ALL", "C").output().ok()?;
        out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
    };
    let owner = run("/usr/bin/dpkg", &["-S", target]).ok_or_else(refused)?;
    let package = owner.split(':').next().unwrap_or_default().trim().to_owned();
    if !valid(&package) || package.contains(", ") {
        return Err(refused());
    }
    let simulation = run("/usr/bin/apt-get", &["-s", "remove", &package]).ok_or_else(refused)?;
    let removes = simulated_removals(&simulation);
    if removes.is_empty() || removes.len() > 8 || simulation.lines().any(|l| l.starts_with("Inst ")) || removes.iter().any(|p| is_system_package(p)) {
        return Err("Removing this would take system components with it, so VYRON will not do it.".into());
    }
    command(name, "/usr/bin/pkexec", vec!["/usr/bin/apt-get", "remove", "-y", &package], removes)
}

#[cfg(any(unix, test))]
pub fn simulated_removals(output: &str) -> Vec<String> {
    output
        .lines()
        .filter_map(|l| l.strip_prefix("Remv ")?.split_whitespace().next())
        .map(str::to_owned)
        .collect()
}

#[cfg(any(unix, test))]
pub fn is_system_package(p: &str) -> bool {
    let p = p.split(':').next().unwrap_or(p);
    p.ends_with("-desktop")
        || p.ends_with("-session")
        || p.starts_with("linux-")
        || p.starts_with("systemd")
        || matches!(p, "apt" | "dpkg" | "gdm3" | "lightdm" | "sddm" | "ubuntu-minimal" | "ubuntu-standard" | "sudo" | "bash" | "gnome-shell" | "plasma-workspace" | "xorg" | "network-manager")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn program_names_match_strictly() {
        assert!(same_program("7-Zip", "7-Zip 24.08 (x64)"));
        assert!(same_program("VLC media player", "VLC media player"));
        assert!(!same_program("Steam", "Steam Tools"));
        assert!(!same_program("Visual", "Visual Studio Code"));
        assert!(!same_program("", "Anything"));
    }

    #[test]
    fn uninstall_strings() {
        assert_eq!(
            split_uninstall_string(r#""C:\Program Files\A\un.exe" /S"#),
            Some((r"C:\Program Files\A\un.exe".into(), "/S".into()))
        );
        assert_eq!(
            split_uninstall_string(r"C:\Program Files\A b\un.exe /x"),
            Some((r"C:\Program Files\A b\un.exe".into(), "/x".into()))
        );
        assert_eq!(split_uninstall_string("MsiExec.exe /I{ABC}"), Some(("MsiExec.exe".into(), "/I{ABC}".into())));
        assert_eq!(split_uninstall_string("nonsense"), None);
    }

    #[test]
    fn only_plain_programs_run_directly() {
        assert_eq!(vet(r"C:\Apps\uninstall.exe", "/S"), Some("/S".into()));
        for bad in [r"C:\Windows\System32\cmd.exe", r"C:\x\RunDll32.EXE", r"C:\x\a.bat", r"C:\x\a.vbs", r"C:\Windows\explorer.exe", r"C:\x\cmd.exe."] {
            assert_eq!(vet(bad, "x"), None, "{bad}");
        }
        assert_eq!(vet(r"C:\a.exe", &" ".repeat(300)), None);
        assert_eq!(vet(r"C:\a.exe", "a\u{202E}b"), None);
    }

    #[test]
    fn msiexec_only_removes() {
        let exe = r"C:\Windows\System32\msiexec.exe";
        let id = "{01234567-89ab-cdef-0123-456789ABCDEF}";
        assert_eq!(vet(exe, &format!("/I{id} /quiet")), Some(format!("/X{id} /quiet")));
        for bad in [format!("/a {id}"), format!("/X{id} TRANSFORMS=\\\\h\\t.mst"), "/i http://x/y.msi".into(), format!("/X{id} /i")] {
            assert_eq!(vet(exe, &bad), None, "{bad}");
        }
        assert_eq!(split_uninstall_string(r"C:\x.exe-tools\un.exe /S"), Some((r"C:\x.exe-tools\un.exe".into(), "/S".into())));
        assert_eq!(vet(exe, "aé"), None);
    }

    #[test]
    fn apt_simulation() {
        let out = "Reading...\nRemv gimp [2.10]\nRemv gimp-data [2.10]\n";
        assert_eq!(simulated_removals(out), ["gimp", "gimp-data"]);
        assert!(is_system_package("ubuntu-desktop") && !is_system_package("gimp"));
    }
}
