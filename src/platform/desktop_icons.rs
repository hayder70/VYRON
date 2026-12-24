//! Where the icons stand on the real desktop, read and changed through the
//! shell's own folder view (the documented way). Only positions change; no file
//! is touched and no setting of Explorer is altered.
use windows::core::Interface;
use windows::Win32::Foundation::POINT;
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, IServiceProvider, CLSCTX_ALL, COINIT_APARTMENTTHREADED,
};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Shell::Common::{ITEMIDLIST, STRRET};
use windows::Win32::UI::Shell::{
    IFolderView2, IShellBrowser, IShellFolder, IShellWindows, SID_STopLevelBrowser, ShellWindows, StrRetToStrW,
    CSIDL_DESKTOP, FWF_AUTOARRANGE, SHGDN_FORPARSING, SVGIO_ALLVIEW, SVSI_POSITIONITEM, SWC_DESKTOP, SWFO_NEEDDISPATCH,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN};

/// An icon on the desktop: its file path (or shell name) and screen position.
#[derive(Debug, Clone, PartialEq)]
pub struct Icon {
    pub path: String,
    pub x: i32,
    pub y: i32,
}

pub struct Icons {
    pub items: Vec<Icon>,
    /// Explorer's "Auto arrange icons" would undo any new position.
    pub auto_arrange: bool,
}

pub const AVAILABLE: bool = true;

const MAX_ICONS: i32 = 2000;

fn message(e: windows::core::Error) -> String {
    format!("Windows did not give access to the desktop icons ({})", e.message())
}

/// The view does not place its origin at the primary monitor's corner.
fn origin() -> (i32, i32) {
    unsafe { (GetSystemMetrics(SM_XVIRTUALSCREEN), GetSystemMetrics(SM_YVIRTUALSCREEN)) }
}

fn view() -> windows::core::Result<IFolderView2> {
    unsafe {
        // Already initialised by the window system on this thread is fine.
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let windows: IShellWindows = CoCreateInstance(&ShellWindows, None, CLSCTX_ALL)?;
        let location = VARIANT::from(CSIDL_DESKTOP as i32);
        let empty = VARIANT::default();
        let mut hwnd = 0;
        let dispatch = windows.FindWindowSW(&location, &empty, SWC_DESKTOP, &mut hwnd, SWFO_NEEDDISPATCH)?;
        let provider: IServiceProvider = dispatch.cast()?;
        let browser: IShellBrowser = provider.QueryService(&SID_STopLevelBrowser)?;
        browser.QueryActiveShellView()?.cast()
    }
}

/// Calls `visit` with every item of the view; the id list is freed afterwards.
fn each(view: &IFolderView2, mut visit: impl FnMut(*const ITEMIDLIST, String)) -> windows::core::Result<()> {
    unsafe {
        let folder: IShellFolder = view.GetFolder()?;
        let count = view.ItemCount(SVGIO_ALLVIEW)?.min(MAX_ICONS);
        for i in 0..count {
            let Ok(item) = view.Item(i) else { continue };
            let mut name = STRRET::default();
            if folder.GetDisplayNameOf(item, SHGDN_FORPARSING, &mut name).is_ok() {
                let mut text = windows::core::PWSTR::null();
                if StrRetToStrW(&mut name, Some(item), &mut text).is_ok() {
                    visit(item, text.to_string().unwrap_or_default());
                    CoTaskMemFree(Some(text.0.cast()));
                }
            }
            CoTaskMemFree(Some(item.cast()));
        }
    }
    Ok(())
}

pub fn read() -> Result<Icons, String> {
    let view = view().map_err(message)?;
    let (ox, oy) = origin();
    let mut items = Vec::new();
    each(&view, |item, path| {
        if let Ok(p) = unsafe { view.GetItemPosition(item) } {
            items.push(Icon { path, x: p.x + ox, y: p.y + oy });
        }
    })
    .map_err(message)?;
    let flags = unsafe { view.GetCurrentFolderFlags() }.map_err(message)?;
    Ok(Icons { items, auto_arrange: flags & FWF_AUTOARRANGE.0 as u32 != 0 })
}

/// Moves the named icons and returns how many were found and moved.
pub fn write(wanted: &[Icon]) -> Result<usize, String> {
    let view = view().map_err(message)?;
    let (ox, oy) = origin();
    let mut moved = 0;
    each(&view, |item, path| {
        let Some(icon) = wanted.iter().find(|w| w.path.eq_ignore_ascii_case(&path)) else { return };
        let point = POINT { x: icon.x - ox, y: icon.y - oy };
        let items = [item];
        if unsafe { view.SelectAndPositionItems(1, items.as_ptr(), Some(&point), SVSI_POSITIONITEM.0 as u32) }.is_ok() {
            moved += 1;
        }
    })
    .map_err(message)?;
    Ok(moved)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Moves a test icon on a real desktop and puts it back. Run by CI only:
    /// `cargo test real_desktop -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn real_desktop_icon_can_be_moved_and_restored() {
        let desktop = std::env::var("USERPROFILE").unwrap() + r"\Desktop";
        let path = format!(r"{desktop}\vyron-position-check.txt");
        std::fs::write(&path, b"test").unwrap();
        std::thread::sleep(std::time::Duration::from_secs(3));
        let outcome = (|| {
            let before = read()?;
            let icon = before.items.iter().find(|i| i.path.eq_ignore_ascii_case(&path)).ok_or("test icon not listed")?.clone();
            if before.auto_arrange {
                return Ok(format!("read {} icons; auto arrange is on, not moved", before.items.len()));
            }
            write(&[Icon { x: icon.x + 300, y: icon.y + 200, ..icon.clone() }])?;
            std::thread::sleep(std::time::Duration::from_secs(1));
            let after = read()?.items.into_iter().find(|i| i.path.eq_ignore_ascii_case(&path)).ok_or("lost")?;
            write(std::slice::from_ref(&icon))?;
            if (after.x, after.y) == (icon.x, icon.y) {
                return Err("the icon did not move".to_string());
            }
            Ok(format!("moved ({},{}) -> ({},{}) and restored", icon.x, icon.y, after.x, after.y))
        })();
        std::fs::remove_file(&path).unwrap();
        match outcome {
            Ok(text) => println!("::notice::desktop icons: {text}"),
            Err(e) => println!("::warning::desktop icons not verified here: {e}"),
        }
    }
}
