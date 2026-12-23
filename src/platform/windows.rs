//! Windows 10/11 integration through the Win32 API.
use super::{Pixels, Rect};
use crate::model::ItemKind;
use std::ffi::c_void;
use std::os::windows::ffi::OsStrExt;
use std::ptr::{null, null_mut};
use windows_sys::core::{GUID, HRESULT, PCWSTR};
use windows_sys::Win32::Foundation::{POINT, RECT, SIZE};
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

pub fn ui_language_is_arabic() -> bool {
    #[link(name = "kernel32")]
    extern "system" {
        fn GetUserDefaultUILanguage() -> u16;
    }
    (unsafe { GetUserDefaultUILanguage() } & 0x3ff) == 0x01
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
pub fn style_window(handle: isize, w: i32, h: i32, radius: i32, opacity: u8) {
    let hwnd = handle as *mut c_void;
    unsafe {
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        let wanted = (ex | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_LAYERED) & !WS_EX_APPWINDOW;
        if wanted != ex {
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, wanted as isize);
        }
        SetLayeredWindowAttributes(hwnd, 0, opacity, LWA_ALPHA);
        let region = CreateRoundRectRgn(0, 0, w + 1, h + 1, radius * 2, radius * 2);
        // The system owns the region after this call.
        SetWindowRgn(hwnd, region, 1);
        SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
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
