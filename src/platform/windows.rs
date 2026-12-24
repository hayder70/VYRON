//! Windows 10/11 integration through the Win32 API.
use super::{Pixels, Rect};
use crate::model::ItemKind;
use std::ffi::c_void;
use std::os::windows::ffi::OsStrExt;
use std::ptr::{null, null_mut};
use windows_sys::core::{GUID, HRESULT, PCWSTR};
use windows_sys::Win32::Foundation::{POINT, RECT, SIZE};
use windows_sys::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND};
use windows_sys::Win32::Graphics::Gdi::*;
use windows_sys::Win32::System::Com::{CoInitializeEx, COINIT_APARTMENTTHREADED};
use windows_sys::Win32::System::Registry::*;
use windows_sys::Win32::UI::Shell::*;
use windows_sys::Win32::UI::WindowsAndMessaging::*;

fn wide(s: impl AsRef<std::ffi::OsStr>) -> Vec<u16> {
    s.as_ref().encode_wide().chain(Some(0)).collect()
}

fn com_init() {
    unsafe {
        CoInitializeEx(null(), COINIT_APARTMENTTHREADED as u32);
    }
}

/// ShellExecute opens executables, shortcuts, documents and protocol links
/// without going through a command interpreter and without elevation.
pub fn open(target: &str, kind: ItemKind) -> Result<(), String> {
    com_init();
    let verb = wide("open");
    let file = wide(target);
    // Programs start in their own folder. Documents do not: a DLL planted next to
    // a downloaded file must not be picked up by the viewer that opens it.
    let dir = std::path::Path::new(target)
        .parent()
        .filter(|p| kind == ItemKind::App && p.is_dir())
        .map(wide);
    let code = unsafe {
        ShellExecuteW(
            null_mut(),
            verb.as_ptr(),
            file.as_ptr(),
            null(),
            dir.as_ref().map_or(null(), |d| d.as_ptr()),
            SW_SHOWNORMAL,
        )
    } as isize;
    if code > 32 {
        Ok(())
    } else {
        Err(match code {
            2 | 3 => "The program or file was not found.".into(),
            5 => "Windows denied access.".into(),
            31 => "No program is associated with this file type.".into(),
            _ => format!("Windows could not open it (code {code})."),
        })
    }
}

/// Shows the file selected in Explorer.
pub fn reveal(target: &str) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    // Explorer has its own argument parser; a quote cannot occur in a Windows path.
    // Full path: a planted explorer.exe next to VYRON must never run.
    std::process::Command::new(system_root().join("explorer.exe"))
        .raw_arg(format!("/select,\"{}\"", target.replace('"', "")))
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

fn system_root() -> std::path::PathBuf {
    std::env::var_os("SystemRoot").map_or_else(|| r"C:\Windows".into(), Into::into)
}

/// Libraries loaded at run time come from System32 only, and the working
/// directory is moved away from wherever the executable was started.
pub fn harden() {
    use windows_sys::Win32::System::LibraryLoader::{SetDefaultDllDirectories, SetDllDirectoryW, LOAD_LIBRARY_SEARCH_DEFAULT_DIRS};
    unsafe {
        SetDllDirectoryW(wide("").as_ptr());
        SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_DEFAULT_DIRS);
    }
    let _ = std::env::set_current_dir(system_root().join("System32"));
}

pub fn cursor_position() -> Option<(i32, i32)> {
    let mut p = POINT { x: 0, y: 0 };
    (unsafe { GetCursorPos(&mut p) } != 0).then_some((p.x, p.y))
}

/// The part of the monitor not covered by the taskbar.
pub fn work_area(monitor: Rect) -> Rect {
    unsafe {
        let centre = POINT { x: monitor.x + monitor.w / 2, y: monitor.y + monitor.h / 2 };
        let handle = MonitorFromPoint(centre, MONITOR_DEFAULTTONEAREST);
        let mut info: MONITORINFO = std::mem::zeroed();
        info.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
        if GetMonitorInfoW(handle, &mut info) != 0 {
            let r: RECT = info.rcWork;
            return Rect { x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top };
        }
    }
    monitor
}

/// True while a full-screen game, video or presentation is in front.
pub fn fullscreen_active() -> bool {
    let mut state = 0;
    let hr = unsafe { SHQueryUserNotificationState(&mut state) };
    hr >= 0 && (state == QUNS_BUSY || state == QUNS_RUNNING_D3D_FULL_SCREEN || state == QUNS_PRESENTATION_MODE)
}

/// Keeps a dock window out of the taskbar, rounds its corners and applies translucency.
pub fn style_window(handle: isize, _w: i32, _h: i32, _radius: i32, opacity: u8, below: bool) {
    let hwnd = handle as *mut c_void;
    unsafe {
        // A plain popup has no caption to draw. The windowing library keeps
        // WS_CAPTION on borderless windows, and Windows paints it as a white bar
        // with a close button over the dock.
        let style = GetWindowLongPtrW(hwnd, GWL_STYLE) as u32;
        let frame = WS_CAPTION | WS_THICKFRAME | WS_SYSMENU | WS_MINIMIZEBOX | WS_MAXIMIZEBOX;
        let wanted_style = (style & !frame) | WS_POPUP;
        if wanted_style != style {
            SetWindowLongPtrW(hwnd, GWL_STYLE, wanted_style as i32 as isize);
        }
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        let edges = WS_EX_APPWINDOW | WS_EX_WINDOWEDGE | WS_EX_CLIENTEDGE | WS_EX_DLGMODALFRAME;
        let wanted = (ex | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_LAYERED) & !edges;
        if wanted != ex {
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, wanted as isize);
        }
        SetLayeredWindowAttributes(hwnd, 0, opacity, LWA_ALPHA);
        // Rounded corners from the desktop compositor (Windows 11; Windows 10 stays
        // square). A window region is avoided: it turns the old caption painting on.
        let corners = DWMWCP_ROUND;
        DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE as u32,
            (&corners as *const i32).cast(),
            std::mem::size_of_val(&corners) as u32,
        );
        let order = if below { HWND_BOTTOM } else { HWND_TOPMOST };
        SetWindowPos(hwnd, order, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED);
    }
}

/// The list view that draws the desktop icons.
fn desktop_icon_window() -> Option<*mut c_void> {
    unsafe {
        let class = wide("SHELLDLL_DefView");
        let list = wide("SysListView32");
        let progman = FindWindowW(wide("Progman").as_ptr(), null());
        let mut view = FindWindowExW(progman, null_mut(), class.as_ptr(), null());
        // With a slideshow wallpaper the view lives in a WorkerW window instead.
        let worker = wide("WorkerW");
        let mut after = null_mut();
        while view.is_null() {
            after = FindWindowExW(null_mut(), after, worker.as_ptr(), null());
            if after.is_null() {
                return None;
            }
            view = FindWindowExW(after, null_mut(), class.as_ptr(), null());
        }
        let icons = FindWindowExW(view, null_mut(), list.as_ptr(), null());
        (!icons.is_null()).then_some(icons)
    }
}

/// True when the user turned desktop icons off in Windows itself.
fn icons_off_in_windows() -> bool {
    let mut value = 0u32;
    let mut size = 4u32;
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            wide(r"Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced").as_ptr(),
            wide("HideIcons").as_ptr(),
            RRF_RT_REG_DWORD,
            null_mut(),
            (&mut value as *mut u32).cast(),
            &mut size,
        )
    };
    status == 0 && value == 1
}

/// Hides the icons only; the files stay where they are. Windows shows them
/// again by itself after Explorer restarts or the user signs out.
pub fn hide_desktop_icons() -> Result<String, String> {
    let icons = desktop_icon_window().ok_or("The Windows desktop was not found.")?;
    unsafe {
        ShowWindow(icons, SW_HIDE);
    }
    Ok("windows".into())
}

pub fn show_desktop_icons(_token: &str) -> Result<(), String> {
    let icons = desktop_icon_window().ok_or("The Windows desktop was not found.")?;
    if !icons_off_in_windows() {
        unsafe {
            ShowWindow(icons, SW_SHOW);
        }
    }
    Ok(())
}

pub fn desktop_folders() -> Vec<std::path::PathBuf> {
    [FOLDERID_Desktop, FOLDERID_PublicDesktop].iter().filter_map(known_folder).collect()
}

fn known_folder(id: &GUID) -> Option<std::path::PathBuf> {
    unsafe {
        let mut ptr: *mut u16 = null_mut();
        if SHGetKnownFolderPath(id, 0, null_mut(), &mut ptr) < 0 || ptr.is_null() {
            return None;
        }
        let len = (0..).take_while(|&i| *ptr.add(i) != 0).count();
        let s = String::from_utf16_lossy(std::slice::from_raw_parts(ptr, len));
        windows_sys::Win32::System::Com::CoTaskMemFree(ptr.cast());
        Some(s.into())
    }
}

/// (DisplayName, UninstallString) of every program registered with Windows.
pub fn installed_programs() -> Vec<(String, String)> {
    const PATH: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall";
    const PATH32: &str = r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall";
    let mut out = Vec::new();
    for (root, path) in [(HKEY_LOCAL_MACHINE, PATH), (HKEY_LOCAL_MACHINE, PATH32), (HKEY_CURRENT_USER, PATH)] {
        unsafe {
            let mut key: HKEY = null_mut();
            if RegOpenKeyExW(root, wide(path).as_ptr(), 0, KEY_READ, &mut key) != 0 {
                continue;
            }
            for index in 0..5000 {
                let mut name = [0u16; 256];
                let mut len = name.len() as u32;
                if RegEnumKeyExW(key, index, name.as_mut_ptr(), &mut len, null(), null_mut(), null_mut(), null_mut()) != 0 {
                    break;
                }
                let read = |value: &str| registry_string(key, name.as_ptr(), value);
                if let (Some(display), Some(command)) = (read("DisplayName"), read("UninstallString")) {
                    out.push((display, command));
                }
            }
            RegCloseKey(key);
        }
    }
    out
}

unsafe fn registry_string(key: HKEY, sub: *const u16, value: &str) -> Option<String> {
    let mut buffer = [0u16; 2048];
    let mut size = std::mem::size_of_val(&buffer) as u32;
    // REG_EXPAND_SZ values are expanded and accepted as REG_SZ.
    let flags = RRF_RT_REG_SZ;
    let status = RegGetValueW(key, sub, wide(value).as_ptr(), flags, null_mut(), buffer.as_mut_ptr().cast(), &mut size);
    if status != 0 {
        return None;
    }
    let len = buffer.iter().position(|&c| c == 0).unwrap_or(buffer.len());
    (len > 0).then(|| String::from_utf16_lossy(&buffer[..len]))
}

/// Only a full path to an existing program, returned in its long final form so
/// that short names and trailing dots cannot disguise it. A bare `MsiExec.exe`
/// means the one in System32, never one found by searching.
pub fn resolve_program(exe: &str) -> Option<String> {
    let msiexec = || system_root().join(r"System32\msiexec.exe").to_string_lossy().into_owned();
    if exe.eq_ignore_ascii_case("msiexec.exe") || exe.eq_ignore_ascii_case("msiexec") {
        return Some(msiexec());
    }
    if !crate::security::is_local_path(exe) {
        return None;
    }
    let full = std::fs::canonicalize(exe).ok().filter(|p| p.is_file())?;
    let full = full.to_str()?;
    let full = full.strip_prefix(r"\\?\").unwrap_or(full);
    if !crate::security::is_local_path(full) {
        return None;
    }
    // Any other copy of msiexec is replaced by the system's.
    let is_msiexec = full.to_ascii_lowercase().ends_with(r"\msiexec.exe");
    Some(if is_msiexec { msiexec() } else { full.to_owned() })
}

/// ShellExecute lets Windows ask for administrator consent when the
/// uninstaller needs it.
pub fn run_uninstaller(exe: &str, args: &str) -> Result<(), String> {
    com_init();
    let file = wide(exe);
    let params = wide(args);
    let code = unsafe {
        ShellExecuteW(null_mut(), wide("open").as_ptr(), file.as_ptr(), params.as_ptr(), null(), SW_SHOWNORMAL)
    } as isize;
    (code > 32).then_some(()).ok_or_else(|| format!("The uninstaller could not be started (code {code})."))
}

const RUN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";

pub fn autostart_enabled() -> bool {
    let mut size = 0u32;
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            wide(RUN_KEY).as_ptr(),
            wide("VYRON").as_ptr(),
            RRF_RT_REG_SZ,
            null_mut(),
            null_mut(),
            &mut size,
        )
    };
    status == 0
}

/// Per-user startup entry; no administrator rights needed.
pub fn set_autostart(on: bool) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let value = wide(format!("\"{}\"", exe.display()));
    let status = unsafe {
        let mut key: HKEY = null_mut();
        let opened = RegCreateKeyExW(
            HKEY_CURRENT_USER,
            wide(RUN_KEY).as_ptr(),
            0,
            null(),
            0,
            KEY_SET_VALUE,
            null(),
            &mut key,
            null_mut(),
        );
        if opened != 0 {
            return Err(format!("Registry error {opened}"));
        }
        let status = if on {
            RegSetValueExW(key, wide("VYRON").as_ptr(), 0, REG_SZ, value.as_ptr().cast(), (value.len() * 2) as u32)
        } else {
            match RegDeleteValueW(key, wide("VYRON").as_ptr()) {
                2 => 0, // already absent
                s => s,
            }
        };
        RegCloseKey(key);
        status
    };
    (status == 0).then_some(()).ok_or_else(|| format!("Registry error {status}"))
}

pub fn data_dir() -> std::path::PathBuf {
    std::env::var_os("APPDATA")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join("VYRON")
}

pub fn user_folder(category: &str) -> Option<std::path::PathBuf> {
    let id: GUID = match category {
        "images" => FOLDERID_Pictures,
        "video" => FOLDERID_Videos,
        "audio" => FOLDERID_Music,
        _ => return None,
    };
    known_folder(&id)
}

// ---- icons and thumbnails through IShellItemImageFactory ----

const IID_IMAGE_FACTORY: GUID = GUID::from_u128(0xbcc18b79_ba16_442f_80c4_8a59c30c463b);

#[repr(C)]
struct FactoryVtbl {
    query_interface: unsafe extern "system" fn(*mut c_void, *const GUID, *mut *mut c_void) -> HRESULT,
    add_ref: unsafe extern "system" fn(*mut c_void) -> u32,
    release: unsafe extern "system" fn(*mut c_void) -> u32,
    get_image: unsafe extern "system" fn(*mut c_void, SIZE, i32, *mut HBITMAP) -> HRESULT,
}

/// The shell's own icon (or thumbnail for pictures and videos) for a path.
pub fn shell_image(path: &str, size: i32) -> Option<Pixels> {
    com_init();
    let wpath: Vec<u16> = wide(path);
    unsafe {
        let mut factory: *mut c_void = null_mut();
        let hr = SHCreateItemFromParsingName(wpath.as_ptr() as PCWSTR, null_mut(), &IID_IMAGE_FACTORY, &mut factory);
        if hr < 0 || factory.is_null() {
            return None;
        }
        let vtbl = *(factory as *mut *const FactoryVtbl);
        let mut bitmap: HBITMAP = null_mut();
        let hr = ((*vtbl).get_image)(factory, SIZE { cx: size, cy: size }, 0, &mut bitmap);
        ((*vtbl).release)(factory);
        if hr < 0 || bitmap.is_null() {
            return None;
        }
        let pixels = bitmap_pixels(bitmap);
        DeleteObject(bitmap);
        pixels
    }
}

unsafe fn bitmap_pixels(bitmap: HBITMAP) -> Option<Pixels> {
    let mut bm: BITMAP = std::mem::zeroed();
    if GetObjectW(bitmap, std::mem::size_of::<BITMAP>() as i32, (&mut bm as *mut BITMAP).cast()) == 0 {
        return None;
    }
    let (w, h) = (bm.bmWidth, bm.bmHeight.abs());
    if w <= 0 || h <= 0 || w > 1024 || h > 1024 {
        return None;
    }
    let mut info: BITMAPINFO = std::mem::zeroed();
    info.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
    info.bmiHeader.biWidth = w;
    info.bmiHeader.biHeight = -h; // top-down
    info.bmiHeader.biPlanes = 1;
    info.bmiHeader.biBitCount = 32;
    info.bmiHeader.biCompression = BI_RGB;
    let mut data = vec![0u8; (w * h * 4) as usize];
    let dc = GetDC(null_mut());
    let lines = GetDIBits(dc, bitmap, 0, h as u32, data.as_mut_ptr().cast(), &mut info, DIB_RGB_COLORS);
    ReleaseDC(null_mut(), dc);
    if lines == 0 {
        return None;
    }
    // A completely blank bitmap is not an icon; show the letter tile instead.
    if data.iter().all(|&b| b == 0) || data.chunks_exact(4).all(|p| p[..3] == [0, 0, 0] && (p[3] == 0 || p[3] == 255)) {
        return None;
    }
    let has_alpha = data.chunks_exact(4).any(|p| p[3] != 0);
    for p in data.chunks_exact_mut(4) {
        p.swap(0, 2);
        if !has_alpha {
            p[3] = 255;
        } else if p[3] > 0 && p[3] < 255 {
            // The shell returns premultiplied colour.
            for c in 0..3 {
                p[c] = ((p[c] as u32 * 255) / p[3] as u32).min(255) as u8;
            }
        }
    }
    Some(Pixels { width: w as u32, height: h as u32, rgba: data })
}

pub fn local_hour() -> u32 {
    let mut t = unsafe { std::mem::zeroed() };
    unsafe { windows_sys::Win32::System::SystemInformation::GetLocalTime(&mut t) };
    t.wHour as u32
}

/// Windows' own app theme.
pub fn system_uses_light() -> Option<bool> {
    let mut value = 0u32;
    let mut size = 4u32;
    let key = wide(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize");
    let status = unsafe {
        RegGetValueW(HKEY_CURRENT_USER, key.as_ptr(), wide("AppsUseLightTheme").as_ptr(), windows_sys::Win32::System::Registry::RRF_RT_REG_DWORD, null_mut(), (&mut value as *mut u32).cast(), &mut size)
    };
    (status == 0).then_some(value != 0)
}

pub const CAN_SET_WALLPAPER: bool = true;

/// The picture Windows shows now; empty for a plain colour.
pub fn wallpaper() -> Option<String> {
    let mut buffer = [0u16; 1024];
    let ok = unsafe { SystemParametersInfoW(SPI_GETDESKWALLPAPER, buffer.len() as u32, buffer.as_mut_ptr().cast(), 0) };
    let end = buffer.iter().position(|&c| c == 0).unwrap_or(0);
    (ok != 0).then(|| String::from_utf16_lossy(&buffer[..end]))
}

/// The same setting the Personalisation page changes; the file is only read.
pub fn set_wallpaper(path: &str) -> Result<(), String> {
    let mut wide = wide(path);
    let ok = unsafe {
        SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, wide.as_mut_ptr().cast(), SPIF_UPDATEINIFILE | SPIF_SENDCHANGE)
    };
    (ok != 0).then_some(()).ok_or_else(|| "Windows could not set this wallpaper.".into())
}

/// Lets the installer see that VYRON is running. The name matches `AppMutex`
/// in `packaging/vyron.iss`.
pub fn mark_running() {
    let name = wide("VYRON.URUK-ARC-7");
    let handle = unsafe { windows_sys::Win32::System::Threading::CreateMutexW(null(), 0, name.as_ptr()) };
    RUNNING.store(handle, std::sync::atomic::Ordering::SeqCst);
}

/// Before the uninstaller is started, or it would report VYRON as still running.
pub fn unmark_running() {
    let handle = RUNNING.swap(null_mut(), std::sync::atomic::Ordering::SeqCst);
    if !handle.is_null() {
        unsafe { windows_sys::Win32::Foundation::CloseHandle(handle) };
    }
}

static RUNNING: std::sync::atomic::AtomicPtr<c_void> = std::sync::atomic::AtomicPtr::new(null_mut());

/// Where the installer says VYRON is installed for this user. The key is the
/// `AppId` in `packaging/vyron.iss`.
pub fn installed_folder() -> Option<String> {
    let key = wide(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\{7B0F4C1E-6E0B-4C53-9E55-2B0D3B7A9A17}_is1");
    unsafe { registry_string(HKEY_CURRENT_USER, key.as_ptr(), "Inno Setup: App Path") }
}
