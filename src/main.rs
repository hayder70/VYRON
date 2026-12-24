//! VYRON - Velocity, Your Resource Organization Nexus.
#![cfg_attr(windows, windows_subsystem = "windows")]

mod app;
mod appearance;
mod removal;
mod board;
mod database;
mod discovery;
mod files;
mod i18n;
mod launch;
mod model;
mod platform;
mod security;
mod settings;
mod studio;
mod thumbs;
mod uninstall;

slint::include_modules!();

/// Held for the life of the process so only one dock runs per data directory.
fn single_instance(dir: &std::path::Path) -> Option<std::fs::File> {
    let file = std::fs::OpenOptions::new()
        .create(true)
        .truncate(false)
        .write(true)
        .open(dir.join("vyron.lock"))
        .ok()?;
    file.try_lock().ok()?;
    Some(file)
}

fn fail(message: &str) -> ! {
    eprintln!("VYRON: {message}");
    #[cfg(windows)]
    rfd::MessageDialog::new()
        .set_title("VYRON")
        .set_description(message)
        .set_level(rfd::MessageLevel::Error)
        .show();
    std::process::exit(1);
}

fn main() {
    if std::env::args().any(|a| a == "--version") {
        println!("VYRON {}", env!("CARGO_PKG_VERSION"));
        return;
    }
    // A dock must place its own windows, which plain Wayland does not allow.
    // Use XWayland when it is available.
    #[cfg(unix)]
    if std::env::var_os("DISPLAY").is_some() {
        std::env::remove_var("WAYLAND_DISPLAY");
    }

    platform::harden();

    let dir = std::env::var_os("VYRON_DATA_DIR")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(platform::data_dir);
    // Recovery switch in case VYRON was killed while the desktop was hidden.
    if std::env::args().any(|a| a == "--restore-desktop") {
        if let Err(e) = app::restore_desktop(&dir) {
            fail(&e);
        }
        return;
    }
    if let Err(e) = create_private_dir(&dir) {
        fail(&format!("Cannot create the data folder {}: {e}", dir.display()));
    }
    // Used by the uninstaller when the person also wants their settings gone.
    let remove_data = std::env::args().any(|a| a == "--remove-data");
    let Some(lock) = single_instance(&dir) else {
        return; // already running
    };
    if remove_data {
        // Keep the data, which records how to undo it, if the icons stay hidden.
        if let Err(e) = app::restore_desktop(&dir) {
            fail(&e);
        }
        drop(lock);
        removal::remove_data(&dir);
        return;
    }
    platform::mark_running();
    match app::run(&dir) {
        Ok(None) => {}
        Ok(Some(delete_data)) => {
            drop(lock);
            if let Err(e) = removal::finish(&dir, delete_data) {
                fail(&format!("VYRON could not be removed completely: {e}"));
            }
        }
        Err(e) => fail(&e),
    }
}

/// The library reveals which files a person has, so keep it readable by them only.
fn create_private_dir(dir: &std::path::Path) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700))?;
    }
    Ok(())
}
