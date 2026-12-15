//! Several document windows in one process: files opened from Explorer go to
//! the last focused window as a new tab, and tabs can be dragged between
//! windows or out into a new one.

use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

#[cfg(not(windows))]
use portable::*;
#[cfg(windows)]
use win32::*;

/// Files waiting to be opened, per window label (drained by the window's JS).
#[derive(Default)]
pub struct OpenQueue(Mutex<HashMap<String, Vec<String>>>);

/// Document window labels, most recently focused first.
pub struct LastFocused(Mutex<Vec<String>>);

impl LastFocused {
    pub fn new(label: &str) -> Self {
        Self(Mutex::new(vec![label.to_string()]))
    }

    pub fn touch(&self, label: &str) {
        let mut order = self.0.lock().unwrap();
        order.retain(|l| l != label);
        order.insert(0, label.to_string());
    }

    pub fn forget(&self, label: &str) {
        self.0.lock().unwrap().retain(|l| l != label);
    }

    fn last(&self) -> Option<String> {
        self.0.lock().unwrap().first().cloned()
    }

    /// Position in focus order (0 = most recent); unknown windows go last.
    #[cfg_attr(windows, allow(dead_code))]
    fn rank(&self, label: &str) -> usize {
        self.0.lock().unwrap().iter().position(|l| l == label).unwrap_or(usize::MAX)
    }
}

static NEXT_WINDOW: AtomicUsize = AtomicUsize::new(1);

/// Label of the small window that follows the cursor while a tab is dragged.
pub const GHOST: &str = "tab-ghost";

/// Document windows, i.e. every window except the drag ghost.
fn doc_windows(app: &AppHandle) -> Vec<WebviewWindow> {
    app.webview_windows().into_values().filter(|w| w.label() != GHOST).collect()
}

/// Files from the command line, for the first window.
pub fn queue_initial(queue: &OpenQueue, files: Vec<String>) {
    if !files.is_empty() {
        queue.0.lock().unwrap().insert("main".into(), files);
    }
}

pub fn queue(app: &AppHandle, label: &str, files: Vec<String>) {
    if files.is_empty() {
        return;
    }
    app.state::<OpenQueue>().0.lock().unwrap().entry(label.to_string()).or_default().extend(files);
    let _ = app.emit_to(label, "open-files", ());
}

#[tauri::command]
pub fn take_open_requests(window: WebviewWindow, queue: State<OpenQueue>) -> Vec<String> {
    queue.0.lock().unwrap().remove(window.label()).unwrap_or_default()
}

#[tauri::command]
pub fn window_count(app: AppHandle) -> usize {
    doc_windows(&app).len()
}

pub fn focus(win: &WebviewWindow) {
    let _ = win.unminimize();
    let _ = win.show();
    // Windows only lets the foreground app take focus; briefly going
    // always-on-top brings the window up anyway.
    let _ = win.set_always_on_top(true);
    let _ = win.set_focus();
    let _ = win.set_always_on_top(false);
}

/// Second launch (double-click in Explorer): open its files as tabs in the
/// last focused window.
pub fn on_second_instance(app: &AppHandle, argv: Vec<String>, cwd: String) {
    let files: Vec<String> = argv
        .iter()
        .skip(1)
        .filter(|a| !a.starts_with("--"))
        .map(|a| {
            let p = Path::new(a);
            let full = if p.is_absolute() { p.to_path_buf() } else { Path::new(&cwd).join(p) };
            full.display().to_string()
        })
        .collect();
    open_in_last_focused(app, files);
}

/// Opens files as tabs in the last focused window (also used for files
/// opened from Finder on macOS).
pub fn open_in_last_focused(app: &AppHandle, files: Vec<String>) {
    let last = app.state::<LastFocused>().last().unwrap_or_default();
    let Some(win) = app
        .get_webview_window(&last)
        .filter(|w| w.label() != GHOST)
        .or_else(|| doc_windows(app).into_iter().next())
    else {
        return;
    };
    queue(app, win.label(), files);
    focus(&win);
}

pub fn notify_window_count(app: &AppHandle, closing: Option<&str>) {
    let n = doc_windows(app).iter().filter(|w| Some(w.label()) != closing).count();
    let _ = app.emit("windows-changed", n);
}

/// A document window was closed. When it was the last one, the hidden drag
/// ghost goes too, so the app exits.
pub fn window_destroyed(app: &AppHandle, label: &str) {
    if label == GHOST {
        return;
    }
    app.state::<LastFocused>().forget(label);
    notify_window_count(app, Some(label));
    if doc_windows(app).iter().all(|w| w.label() == label) {
        if let Some(ghost) = app.get_webview_window(GHOST) {
            let _ = ghost.destroy();
        }
    }
}

// ---------- tab drag ----------
//
// Once a drag starts, a thread follows the mouse itself (position and button
// state from Windows) instead of relying on the webview's pointer events,
// which are not reliably delivered while the pointer is over another window.

/// Bumped by every drag start and end; a tracking thread stops when it changes.
static DRAG_ID: AtomicUsize = AtomicUsize::new(0);

/// Simulated cursor `(x, y, button down)` in physical pixels, set by tests.
#[derive(Default)]
pub struct FakeCursor(Mutex<Option<(f64, f64, bool)>>);

#[tauri::command]
pub fn fake_cursor(state: State<FakeCursor>, cursor: Option<(f64, f64, bool)>) {
    *state.0.lock().unwrap() = cursor;
}

/// Cursor position (physical pixels) and whether the primary button is down.
fn cursor(app: &AppHandle) -> (f64, f64, bool) {
    if let Some(c) = *app.state::<FakeCursor>().0.lock().unwrap() {
        return c;
    }
    system_cursor(app)
}

/// The pointer as the dragging page last saw it, in physical screen pixels
/// (`tab_drag_pointer`). Used where the system cannot tell (macOS, Linux).
#[cfg_attr(windows, allow(dead_code))]
static PAGE_POINTER: Mutex<(f64, f64, bool)> = Mutex::new((f64::NAN, f64::NAN, false));

#[tauri::command]
pub fn tab_drag_pointer(x: f64, y: f64, down: bool) {
    *PAGE_POINTER.lock().unwrap() = (x, y, down);
}

/// What a drop at (x, y) would do: "self" (the tab's own window: reorder),
/// "other" (move into that window), "new" (open a new window) or "none"
/// (nothing: the window's only tab cannot become a new window).
/// Over the source window's own content (below its tab strip, `strip_y`),
/// another of our windows hidden behind it still counts: the user is aiming
/// at that window, which gets raised while hovered.
fn drop_kind(app: &AppHandle, source: &str, strip_y: f64, can_new: bool, x: f64, y: f64) -> (&'static str, Option<String>) {
    match window_at(app, x, y) {
        Some(w) if w.label() == source => {
            let below = if y > strip_y { window_below(app, &w, x, y) } else { None };
            match below {
                Some(b) => ("other", Some(b.label().to_string())),
                None => ("self", None),
            }
        }
        Some(w) => ("other", Some(w.label().to_string())),
        None if can_new => ("new", None),
        None => ("none", None),
    }
}

/// Follows the mouse until the button is released, then reports the drop to
/// the source window ("tab-drag-drop"). Meanwhile it moves the ghost, outlines
/// the window under the cursor ("tab-hover") and tells the source window
/// whether the cursor is still over it ("tab-drag-over").
fn track_drag(app: AppHandle, id: usize, source: String, strip: f64, can_new: bool) {
    let mut hover: Option<String> = None;
    let mut last_kind = "";
    let mut last_pos = (f64::NAN, f64::NAN);
    let mut tick = 0u32;
    // Screen y of the bottom of the source window's tab strip.
    let strip_y = app
        .get_webview_window(&source)
        .and_then(|w| w.inner_position().ok())
        .map_or(f64::MAX, |p| p.y as f64 + strip);
    loop {
        if DRAG_ID.load(Ordering::SeqCst) != id {
            break;
        }
        let (x, y, down) = cursor(&app);
        let (kind, target) = drop_kind(&app, &source, strip_y, can_new, x, y);
        if hover != target {
            if let Some(old) = &hover {
                let _ = app.emit_to(old.as_str(), "tab-hover", false);
            }
            if let Some(new) = &target {
                let _ = app.emit_to(new.as_str(), "tab-hover", true);
                // Bring it to the front (without focus) so the user sees where the tab goes.
                if let Some(w) = app.get_webview_window(new) {
                    raise(&w);
                }
            }
            hover = target.clone();
        }
        if kind != last_kind {
            let _ = app.emit_to(source.as_str(), "tab-drag-over", kind);
        }
        if !down {
            let _ = app.emit_to(source.as_str(), "tab-drag-drop", serde_json::json!({ "over": kind, "at": [x, y], "target": target }));
            break;
        }
        if let Some(ghost) = app.get_webview_window(GHOST) {
            if kind == "self" {
                hide_ghost(&ghost);
            } else {
                // Repeated now and then: the page may still be loading on the first drag.
                if kind != last_kind || tick % 16 == 0 {
                    let hint = match kind {
                        "other" => "Move to this window",
                        "new" => "Open in new window",
                        _ => "Drop on another window to merge",
                    };
                    let _ = ghost.eval(format!("set({})", serde_json::json!({ "hint": hint, "kind": kind })));
                }
                if (x, y) != last_pos || kind != last_kind {
                    // Below-right of the pointer, so it never covers the drop point.
                    let scale = ghost.scale_factor().unwrap_or(1.0);
                    place_ghost(&ghost, (x + 10.0 * scale) as i32, (y + 14.0 * scale) as i32);
                }
            }
        }
        last_kind = kind;
        last_pos = (x, y);
        tick += 1;
        std::thread::sleep(std::time::Duration::from_millis(15));
    }
    if let Some(old) = hover {
        let _ = app.emit_to(old.as_str(), "tab-hover", false);
    }
    if let Some(ghost) = app.get_webview_window(GHOST) {
        hide_ghost(&ghost);
    }
}

/// A tab drag started in this window: starts following the mouse and
/// prepares the ghost (a small card with the file name), created on first use.
#[tauri::command]
/// `strip`: bottom of the tab strip, in physical pixels from the top of the
/// window's content.
pub async fn tab_drag_start(
    app: AppHandle,
    window: WebviewWindow,
    name: String,
    dark: bool,
    can_new: bool,
    strip: f64,
) -> Result<(), String> {
    let id = DRAG_ID.fetch_add(1, Ordering::SeqCst) + 1;
    *PAGE_POINTER.lock().unwrap() = (f64::NAN, f64::NAN, true);
    let (tracker, source) = (app.clone(), window.label().to_string());
    std::thread::spawn(move || track_drag(tracker, id, source, strip, can_new));

    let init = serde_json::json!({ "name": name, "dark": dark, "hint": "", "kind": "" }).to_string();
    if let Some(ghost) = app.get_webview_window(GHOST) {
        return ghost.eval(format!("set({init})")).map_err(|e| e.to_string());
    }
    let builder = WebviewWindowBuilder::new(&app, GHOST, WebviewUrl::App("ghost.html".into()));
    // Never take focus from the window being dragged from.
    #[cfg(not(windows))]
    let builder = builder.focusable(false);
    let ghost = builder
        .initialization_script(format!("window.__ghost = {init};"))
        .title("Aime Markdown")
        .inner_size(300.0, 76.0)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .visible(false)
        .disable_drag_drop_handler()
        .build()
        .map_err(|e| e.to_string())?;
    let _ = ghost.set_ignore_cursor_events(true);
    prepare_ghost(&ghost);
    Ok(())
}

/// Cancels the drag in progress.
#[tauri::command]
pub fn tab_drag_end() {
    DRAG_ID.fetch_add(1, Ordering::SeqCst);
}

/// A tab was dropped outside its window, at `at` (physical screen pixels;
/// the cursor when omitted). Over another window it joins that window
/// ("merged"); elsewhere it opens in a new window ("new") when `allow_new`
/// is set.
#[tauri::command]
pub async fn move_tab(
    app: AppHandle,
    window: WebviewWindow,
    path: String,
    allow_new: bool,
    at: Option<(f64, f64)>,
    target: Option<String>,
) -> Result<String, String> {
    let (x, y) = match at {
        Some(p) => p,
        None => {
            let c = app.cursor_position().map_err(|e| e.to_string())?;
            (c.x, c.y)
        }
    };
    // The window found while dragging wins; otherwise whatever is at the point.
    let target = match target.and_then(|l| app.get_webview_window(&l)).filter(|w| w.label() != GHOST) {
        Some(w) => Some(w),
        None => window_at(&app, x, y),
    };
    if target.as_ref().is_some_and(|w| w.label() == window.label()) {
        return Ok("none".into());
    }
    if let Some(target) = target {
        queue(&app, target.label(), vec![path]);
        focus(&target);
        return Ok("merged".into());
    }
    if !allow_new {
        return Ok("none".into());
    }
    let label = format!("doc-{}", NEXT_WINDOW.fetch_add(1, Ordering::Relaxed));
    app.state::<OpenQueue>().0.lock().unwrap().insert(label.clone(), vec![path]);
    let size = window.inner_size().map_err(|e| e.to_string())?;
    let scale = window.scale_factor().unwrap_or(1.0);
    let win = WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("index.html".into()))
        .title("Aime Markdown")
        .inner_size(size.width as f64 / scale, size.height as f64 / scale)
        .min_inner_size(640.0, 400.0)
        .zoom_hotkeys_enabled(false)
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
    // Put the new window's title bar under the cursor, like a browser tab.
    let _ = win.set_position(PhysicalPosition::new((x - 160.0 * scale) as i32, (y - 16.0 * scale) as i32));
    focus(&win);
    notify_window_count(&app, None);
    Ok("new".into())
}

// ---------- file watching (shared by all windows) ----------

#[derive(Default)]
struct Watches {
    watcher: Option<RecommendedWatcher>,
    /// Watched directory -> number of watched files in it.
    dirs: HashMap<PathBuf, usize>,
}

/// Normalized path -> (path as the windows know it, number of tabs showing it).
type Files = Arc<Mutex<HashMap<String, (String, usize)>>>;

#[derive(Default)]
pub struct FileWatcher {
    inner: Mutex<Watches>,
    files: Files,
}

/// Key for comparing paths. Windows paths are case-insensitive; elsewhere
/// symlinks are resolved, as the watcher reports real paths (macOS /tmp is
/// /private/tmp).
#[cfg(windows)]
fn norm(p: &Path) -> String {
    p.to_string_lossy().replace('/', "\\").to_lowercase()
}

#[cfg(not(windows))]
fn norm(p: &Path) -> String {
    std::fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf()).to_string_lossy().into_owned()
}

/// Watches the file's parent directory (editors often save by
/// write-temp-then-rename, which breaks a watch on the file itself).
/// Emits "file-changed" with the path to every window.
#[tauri::command]
pub fn watch_file(app: AppHandle, state: State<FileWatcher>, path: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    let dir = target.parent().ok_or("invalid path")?.to_path_buf();
    let key = norm(&target);
    let mut guard = state.inner.lock().unwrap();
    let w = &mut *guard;
    {
        let mut files = state.files.lock().unwrap();
        let entry = files.entry(key).or_insert_with(|| (path.clone(), 0));
        entry.1 += 1;
        if entry.1 > 1 {
            return Ok(());
        }
    }
    if w.watcher.is_none() {
        let files = state.files.clone();
        let watcher = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
            let Ok(event) = res else { return };
            if matches!(event.kind, EventKind::Access(_)) {
                return;
            }
            let files = files.lock().unwrap();
            for p in &event.paths {
                if let Some((orig, _)) = files.get(&norm(p)) {
                    let _ = app.emit("file-changed", orig);
                }
            }
        })
        .map_err(|e| e.to_string())?;
        w.watcher = Some(watcher);
    }
    let count = w.dirs.entry(dir.clone()).or_insert(0);
    *count += 1;
    if *count == 1 {
        if let Err(e) = w.watcher.as_mut().unwrap().watch(&dir, RecursiveMode::NonRecursive) {
            w.dirs.remove(&dir);
            state.files.lock().unwrap().remove(&norm(&target));
            return Err(e.to_string());
        }
    }
    Ok(())
}

#[tauri::command]
pub fn unwatch_file(state: State<FileWatcher>, path: String) {
    let target = PathBuf::from(&path);
    let Some(dir) = target.parent().map(Path::to_path_buf) else { return };
    let mut guard = state.inner.lock().unwrap();
    let w = &mut *guard;
    {
        let mut files = state.files.lock().unwrap();
        let key = norm(&target);
        let Some(entry) = files.get_mut(&key) else { return };
        entry.1 -= 1;
        if entry.1 > 0 {
            return;
        }
        files.remove(&key);
    }
    if let Some(count) = w.dirs.get_mut(&dir) {
        *count -= 1;
        if *count == 0 {
            w.dirs.remove(&dir);
            if let Some(watcher) = w.watcher.as_mut() {
                let _ = watcher.unwatch(&dir);
            }
        }
    }
}

// ---------- platform: Windows ----------
//
// Win32 knows the stacking order of windows and the mouse button state, so
// the drag can tell which window is really under the cursor.

#[cfg(windows)]
mod win32 {
    use super::{doc_windows, AppHandle, WebviewWindow};
    use windows_sys::Win32::Foundation::{HWND, POINT, RECT};
    use windows_sys::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON, VK_RBUTTON};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetAncestor, GetCursorPos, GetSystemMetrics, GetWindow, GetWindowLongPtrW, GetWindowRect, IsIconic,
        IsWindowVisible, SetWindowLongPtrW, SetWindowPos, ShowWindow, WindowFromPoint, GA_ROOT, GWL_EXSTYLE,
        GW_HWNDNEXT, HWND_TOP, HWND_TOPMOST, SM_SWAPBUTTON, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
        SWP_SHOWWINDOW, SW_HIDE, WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
    };

    fn hwnd(win: &WebviewWindow) -> Option<HWND> {
        win.hwnd().ok().map(|h| h.0 as HWND)
    }

    /// The document window that is visible at a screen point (physical pixels),
    /// respecting stacking order: a window partly covering another wins, and a
    /// window of another app on top hides ours.
    pub fn window_at(app: &AppHandle, x: f64, y: f64) -> Option<WebviewWindow> {
        let root = unsafe { GetAncestor(WindowFromPoint(POINT { x: x as i32, y: y as i32 }), GA_ROOT) };
        if root.is_null() {
            return None;
        }
        doc_windows(app).into_iter().find(|w| hwnd(w) == Some(root))
    }

    /// Whether a top-level window is drawn at a point (skipping hidden,
    /// minimized, cloaked and click-through windows).
    fn shows_at(h: HWND, pt: POINT) -> bool {
        unsafe {
            if IsWindowVisible(h) == 0 || IsIconic(h) != 0 {
                return false;
            }
            let ex = GetWindowLongPtrW(h, GWL_EXSTYLE) as u32;
            if ex & WS_EX_TRANSPARENT != 0 && ex & WS_EX_LAYERED != 0 {
                return false;
            }
            let mut cloaked = 0u32;
            DwmGetWindowAttribute(h, DWMWA_CLOAKED as _, &mut cloaked as *mut u32 as *mut _, 4);
            if cloaked != 0 {
                return false;
            }
            let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 };
            let size = std::mem::size_of::<RECT>() as u32;
            if DwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS as _, &mut r as *mut RECT as *mut _, size) != 0 {
                GetWindowRect(h, &mut r);
            }
            pt.x >= r.left && pt.x < r.right && pt.y >= r.top && pt.y < r.bottom
        }
    }

    /// The first window drawn at a point below `above` in stacking order, if it
    /// is one of our document windows.
    fn below(app: &AppHandle, above: HWND, x: f64, y: f64) -> Option<WebviewWindow> {
        let pt = POINT { x: x as i32, y: y as i32 };
        let mut h = unsafe { GetWindow(above, GW_HWNDNEXT) };
        while !h.is_null() {
            if shows_at(h, pt) {
                return doc_windows(app).into_iter().find(|w| hwnd(w) == Some(h));
            }
            h = unsafe { GetWindow(h, GW_HWNDNEXT) };
        }
        None
    }

    /// The first of our document windows drawn at a point below `win` in
    /// stacking order.
    pub fn window_below(app: &AppHandle, win: &WebviewWindow, x: f64, y: f64) -> Option<WebviewWindow> {
        hwnd(win).and_then(|h| below(app, h, x, y))
    }

    pub fn system_cursor(_app: &AppHandle) -> (f64, f64, bool) {
        let mut p = POINT { x: 0, y: 0 };
        let swapped = unsafe { GetSystemMetrics(SM_SWAPBUTTON) } != 0;
        let button = if swapped { VK_RBUTTON } else { VK_LBUTTON };
        let down = unsafe {
            GetCursorPos(&mut p);
            GetAsyncKeyState(button as i32) as u16 & 0x8000 != 0
        };
        (p.x as f64, p.y as f64, down)
    }

    /// Brings a window to the front without focusing it.
    pub fn raise(win: &WebviewWindow) {
        if let Some(h) = hwnd(win) {
            unsafe { SetWindowPos(h, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE) };
        }
    }

    pub fn place_ghost(ghost: &WebviewWindow, x: i32, y: i32) {
        if let Some(h) = hwnd(ghost) {
            unsafe { SetWindowPos(h, HWND_TOPMOST, x, y, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW) };
        }
    }

    pub fn hide_ghost(ghost: &WebviewWindow) {
        if let Some(h) = hwnd(ghost) {
            unsafe { ShowWindow(h, SW_HIDE) };
        }
    }

    /// Never take focus from the window being dragged from, and stay out of Alt+Tab.
    pub fn prepare_ghost(ghost: &WebviewWindow) {
        if let Some(h) = hwnd(ghost) {
            unsafe {
                let ex = GetWindowLongPtrW(h, GWL_EXSTYLE);
                SetWindowLongPtrW(h, GWL_EXSTYLE, ex | (WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT) as isize);
            }
        }
    }
}

// ---------- platform: macOS, Linux ----------
//
// No stacking order here: where windows overlap, the most recently focused
// one wins. The button state comes from the dragging page.

#[cfg(not(windows))]
mod portable {
    use super::{doc_windows, AppHandle, LastFocused, Manager, PhysicalPosition, WebviewWindow, PAGE_POINTER};

    fn shows_at(w: &WebviewWindow, x: f64, y: f64) -> bool {
        if !w.is_visible().unwrap_or(false) || w.is_minimized().unwrap_or(false) {
            return false;
        }
        let (Ok(p), Ok(s)) = (w.outer_position(), w.outer_size()) else { return false };
        let (left, top) = (p.x as f64, p.y as f64);
        x >= left && x < left + s.width as f64 && y >= top && y < top + s.height as f64
    }

    /// The document window at a screen point (physical pixels).
    pub fn window_at(app: &AppHandle, x: f64, y: f64) -> Option<WebviewWindow> {
        let focus = app.state::<LastFocused>();
        let mut wins = doc_windows(app);
        wins.sort_by_key(|w| focus.rank(w.label()));
        wins.into_iter().find(|w| shows_at(w, x, y))
    }

    pub fn window_below(_app: &AppHandle, _win: &WebviewWindow, _x: f64, _y: f64) -> Option<WebviewWindow> {
        None
    }

    pub fn system_cursor(app: &AppHandle) -> (f64, f64, bool) {
        let (px, py, down) = *PAGE_POINTER.lock().unwrap();
        // Wayland does not tell apps where the cursor is.
        match app.cursor_position() {
            Ok(p) if (p.x, p.y) != (0.0, 0.0) || px.is_nan() => (p.x, p.y, down),
            _ => (px, py, down),
        }
    }

    pub fn raise(_win: &WebviewWindow) {}

    pub fn place_ghost(ghost: &WebviewWindow, x: i32, y: i32) {
        let _ = ghost.set_position(PhysicalPosition::new(x, y));
        if !ghost.is_visible().unwrap_or(true) {
            let _ = ghost.show();
        }
    }

    pub fn hide_ghost(ghost: &WebviewWindow) {
        if ghost.is_visible().unwrap_or(true) {
            let _ = ghost.hide();
        }
    }

    pub fn prepare_ghost(_ghost: &WebviewWindow) {}
}
