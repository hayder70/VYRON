//! Opens entries without ever building a shell command line.
use crate::model::{Item, ItemKind};
use std::path::Path;

/// Checks that an entry can be opened. Returns a message a person can understand.
pub fn validate(target: &str, kind: ItemKind) -> Result<(), String> {
    if target.is_empty() || target.contains('\0') {
        return Err("The entry has no valid path.".into());
    }
    match kind {
        ItemKind::Url => is_safe_url(target)
            .then_some(())
            .ok_or_else(|| "This web address type is not allowed.".into()),
        _ if !Path::new(target).is_absolute() => Err("The entry has no full path.".into()),
        _ if !Path::new(target).exists() => Err(format!("Not found: {target}")),
        _ => Ok(()),
    }
}

/// Only web pages and the few launcher protocols VYRON itself creates.
pub fn is_safe_url(u: &str) -> bool {
    ["https://", "http://", "steam://rungameid/", "com.epicgames.launcher://", "ms-settings:"]
        .iter()
        .any(|p| u.starts_with(p))
        && !u.chars().any(|c| c.is_control() || c == '"' || c.is_whitespace())
        || SHELL_PLACES.iter().any(|(_, p)| *p == u)
}

/// Windows desktop icons that are not files.
pub const SHELL_PLACES: [(&str, &str); 2] =
    [("This PC", "shell:MyComputerFolder"), ("Recycle Bin", "shell:RecycleBinFolder")];

/// Splits a desktop-entry `Exec` value into arguments, dropping `%f`-style field codes.
#[cfg(any(unix, test))]
pub fn split_exec(exec: &str) -> Vec<String> {
    let mut args = Vec::new();
    let mut cur = String::new();
    let (mut quoted, mut started) = (false, false);
    let mut chars = exec.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '"' => {
                quoted = !quoted;
                started = true;
            }
            '\\' if quoted => {
                if let Some(n) = chars.next() {
                    cur.push(n);
                }
            }
            '%' => if let Some('%') = chars.next() {
                cur.push('%');
                started = true;
            },
            c if c.is_whitespace() && !quoted => {
                if started {
                    args.push(std::mem::take(&mut cur));
                    started = false;
                }
            }
            c => {
                cur.push(c);
                started = true;
            }
        }
    }
    if started {
        args.push(cur);
    }
    args
}

pub fn open(item: &Item) -> Result<(), String> {
    validate(&item.target, item.kind)?;
    crate::platform::open(&item.target, item.kind)
}

pub fn reveal(item: &Item) -> Result<(), String> {
    if item.kind == ItemKind::Url {
        return Err("Web links have no file location.".into());
    }
    validate(&item.target, item.kind)?;
    crate::platform::reveal(&item.target)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exec_splitting() {
        assert_eq!(split_exec("app --new %U"), ["app", "--new"]);
        assert_eq!(split_exec(r#""/opt/My App/run" -x "a b" 100%%"#), ["/opt/My App/run", "-x", "a b", "100%"]);
        assert_eq!(split_exec("sh -c \"echo $HOME; x\""), ["sh", "-c", "echo $HOME; x"]);
    }

    #[test]
    fn urls_and_paths_are_validated() {
        assert!(is_safe_url("https://claude.ai"));
        assert!(is_safe_url("shell:RecycleBinFolder"));
        assert!(!is_safe_url("shell:startup"));
        assert!(!is_safe_url("file:///etc/passwd"));
        assert!(!is_safe_url("javascript:alert(1)"));
        assert!(!is_safe_url("https://a b"));
        assert!(validate("/definitely/not/here", ItemKind::File).is_err());
    }
}
