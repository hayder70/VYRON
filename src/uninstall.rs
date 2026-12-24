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
                let mut line = crate::security::clean_label(&format!("{exe} {args}"));
                if line.chars().count() < exe.chars().count() + args.chars().count() + 1 {
                    line.push('…');
                }
                format!("{head}\n{line}")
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
                let head = if ar { "ستُزال الحزم التالية (سيُطلب منك الإذن):" } else { "These packages will be removed (you will be asked for permission):" };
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
    let mut args = args.trim().to_owned();
    // `/I{GUID}` opens the repair dialog; `/X{GUID}` removes.
    if exe.to_ascii_lowercase().ends_with("msiexec.exe") && args.len() > 2 && args.get(..2).is_some_and(|a| a.eq_ignore_ascii_case("/i")) {
        args.replace_range(..2, "/X");
    }
    (!exe.is_empty()).then(|| (exe.to_owned(), args))
}

/// Programs whose arguments are themselves code.
#[cfg(any(windows, test))]
pub fn is_interpreter(exe: &str) -> bool {
    let file = exe.rsplit(['\\', '/']).next().unwrap_or(exe).to_ascii_lowercase();
    matches!(file.trim_end_matches(".exe"), "cmd" | "powershell" | "pwsh" | "wscript" | "cscript" | "mshta" | "rundll32" | "regsvr32" | "conhost")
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
            if let Some(exe) = crate::platform::resolve_program(&exe).filter(|e| !is_interpreter(e)) {
                return new(display, Plan::Program { exe, args });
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
        return command(name, "flatpak", vec!["uninstall", scope, "-y", "--noninteractive", stem], vec![stem.into()]);
    }
    if target.starts_with("/var/lib/snapd/") {
        let snap = stem.split('_').next().unwrap_or_default();
        if valid(snap) {
            return command(name, "pkexec", vec!["snap", "remove", snap], vec![snap.into()]);
        }
    }
    // Debian and Ubuntu: ask which package owns the launcher, then simulate.
    let run = |program: &str, args: &[&str]| {
        let out = std::process::Command::new(program).args(args).env("LC_ALL", "C").output().ok()?;
        out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
    };
    let owner = run("dpkg", &["-S", target]).ok_or_else(refused)?;
    let package = owner.split(':').next().unwrap_or_default().trim().to_owned();
    if !valid(&package) || package.contains(", ") {
        return Err(refused());
    }
    let simulation = run("apt-get", &["-s", "remove", &package]).ok_or_else(refused)?;
    let removes = simulated_removals(&simulation);
    if removes.is_empty() || removes.len() > 8 || simulation.lines().any(|l| l.starts_with("Inst ")) || removes.iter().any(|p| is_system_package(p)) {
        return Err("Removing this would take system components with it, so VYRON will not do it.".into());
    }
    command(name, "pkexec", vec!["apt-get", "remove", "-y", &package], removes)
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
        assert_eq!(split_uninstall_string("MsiExec.exe /I{ABC}"), Some(("MsiExec.exe".into(), "/X{ABC}".into())));
        assert_eq!(split_uninstall_string("nonsense"), None);
    }

    #[test]
    fn interpreters_and_odd_strings() {
        assert!(is_interpreter(r"C:\Windows\System32\cmd.exe") && is_interpreter("RunDll32.EXE"));
        assert!(!is_interpreter(r"C:\Apps\uninstall.exe"));
        assert_eq!(split_uninstall_string(r"C:\x.exe-tools\un.exe /S"), Some((r"C:\x.exe-tools\un.exe".into(), "/S".into())));
        assert!(split_uninstall_string("msiexec.exe aé").is_some());
    }

    #[test]
    fn apt_simulation() {
        let out = "Reading...\nRemv gimp [2.10]\nRemv gimp-data [2.10]\n";
        assert_eq!(simulated_removals(out), ["gimp", "gimp-data"]);
        assert!(is_system_package("ubuntu-desktop") && !is_system_package("gimp"));
    }
}
