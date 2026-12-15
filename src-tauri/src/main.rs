#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod assoc;
mod pdf;
mod windows;

use std::path::PathBuf;
use tauri::{Manager, PhysicalPosition, PhysicalSize, State, WebviewWindow, WindowEvent};
use windows::{FakeCursor, FileWatcher, LastFocused, OpenQueue};

/// Command line: `[file.md ...] [--pdf out.pdf]`.
#[derive(Clone, serde::Serialize)]
struct Startup {
    /// Only set with --pdf; other files arrive through the open queue.
    file: Option<String>,
    /// Export `file` to this PDF and exit.
    pdf: Option<String>,
}

#[tauri::command]
fn startup_args(state: State<Startup>) -> Startup {
    state.inner().clone()
}

fn absolute(p: &str) -> String {
    std::path::absolute(p)
        .unwrap_or_else(|_| PathBuf::from(p))
        .display()
        .to_string()
}

#[tauri::command]
fn read_file(path: String) -> Result<String, String> {
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    let text = String::from_utf8_lossy(&bytes);
    Ok(text.strip_prefix('\u{feff}').unwrap_or(&text).to_string())
}

#[tauri::command]
fn save_file(path: String, content: String) -> Result<(), String> {
    std::fs::write(&path, content).map_err(|e| e.to_string())
}

/// A folder's entries (for path completion in the editor), folders first.
#[derive(serde::Serialize)]
struct DirEntry {
    name: String,
    dir: bool,
}

#[tauri::command]
fn list_dir(path: String) -> Vec<DirEntry> {
    let mut entries: Vec<DirEntry> = std::fs::read_dir(&path)
        .map(|rd| {
            rd.flatten()
                .map(|e| DirEntry {
                    name: e.file_name().to_string_lossy().into_owned(),
                    dir: e.file_type().is_ok_and(|t| t.is_dir()),
                })
                .filter(|e| !e.name.starts_with('.'))
                .collect()
        })
        .unwrap_or_default();
    entries.sort_by(|a, b| b.dir.cmp(&a.dir).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    entries.truncate(500);
    entries
}

/// Which of these paths exist (for broken-link checks in the editor).
#[tauri::command]
fn paths_exist(paths: Vec<String>) -> Vec<bool> {
    paths.iter().map(|p| std::path::Path::new(p).exists()).collect()
}

#[tauri::command]
fn assoc_status() -> assoc::Status {
    assoc::status()
}

#[tauri::command]
fn assoc_register() -> Result<(), String> {
    assoc::register().map_err(|e| e.to_string())
}

#[tauri::command]
fn assoc_unregister() -> Result<(), String> {
    assoc::unregister().map_err(|e| e.to_string())
}

#[tauri::command]
async fn export_pdf(window: tauri::WebviewWindow, path: String) -> Result<(), String> {
    pdf::export(window, path).await
}

/// Tries to become the default .md app directly; returns whether it worked.
#[tauri::command]
fn assoc_make_default() -> Result<bool, String> {
    assoc::make_default().map_err(|e| e.to_string())?;
    Ok(assoc::status_is_default())
}

/// Lets the system ask the user to confirm the default app (see assoc).
#[tauri::command]
fn assoc_choose_default() -> Result<(), String> {
    assoc::choose_default().map_err(|e| e.to_string())
}

/// Shrinks and centers the window when its default size is bigger than the
/// screen area above the taskbar (e.g. 1080p at 150% scaling).
fn fit_to_work_area(win: &WebviewWindow) {
    let Ok(Some(monitor)) = win.current_monitor() else { return };
    let area = monitor.work_area();
    let (Ok(outer), Ok(inner)) = (win.outer_size(), win.inner_size()) else { return };
    if outer.width <= area.size.width && outer.height <= area.size.height {
        return;
    }
    let (frame_w, frame_h) = (outer.width - inner.width, outer.height - inner.height);
    let w = outer.width.min(area.size.width * 96 / 100);
    let h = outer.height.min(area.size.height * 96 / 100);
    let _ = win.set_size(PhysicalSize::new(w - frame_w, h - frame_h));
    let _ = win.set_position(PhysicalPosition::new(
        area.position.x + (area.size.width - w) as i32 / 2,
        area.position.y + (area.size.height - h) as i32 / 2,
    ));
}

/// Commands run by the Windows installer:
///   --register [--default] [--silent]   --unregister [--silent]   --choose-default
/// Returns whether `args` held one.
#[cfg(windows)]
fn installer_command(args: &[String]) -> bool {
    let flag = |f: &str| args.iter().any(|a| a == f);
    let silent = flag("--silent");
    if flag("--register") {
        let result = if flag("--default") { assoc::make_default() } else { assoc::register() };
        if !silent {
            match result {
                Ok(()) => assoc::message_box(
                    "Aime Markdown is registered for .md files, and \"Open with Aime Markdown\" was added to the right-click menu.",
                    false,
                ),
                Err(e) => assoc::message_box(&format!("Registration failed: {e}"), true),
            }
        }
        return true;
    }
    // Installer: Windows only lets the user confirm the default app, so open a
    // welcome .md file once; Windows shows "Pick an app" if it needs to ask.
    if flag("--choose-default") {
        let _ = assoc::open_welcome_with_shell();
        return true;
    }
    if flag("--unregister") {
        let result = assoc::unregister();
        if !silent {
            match result {
                Ok(()) => assoc::message_box("Aime Markdown has been unregistered.", false),
                Err(e) => assoc::message_box(&format!("Unregistration failed: {e}"), true),
            }
        }
        return true;
    }
    false
}

/// macOS app menu. Only items the system must handle (copy and paste need
/// a menu there); the page handles its own shortcuts (Cmd+W closes a tab).
#[cfg(target_os = "macos")]
fn mac_menu(app: &tauri::AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{Menu, PredefinedMenuItem as Item, Submenu};
    let app_menu = Submenu::with_items(
        app,
        "Aime Markdown",
        true,
        &[
            &Item::about(app, None, None)?,
            &Item::separator(app)?,
            &Item::services(app, None)?,
            &Item::separator(app)?,
            &Item::hide(app, None)?,
            &Item::hide_others(app, None)?,
            &Item::show_all(app, None)?,
            &Item::separator(app)?,
            &Item::quit(app, None)?,
        ],
    )?;
    let edit = Submenu::with_items(
        app,
        "Edit",
        true,
        &[&Item::cut(app, None)?, &Item::copy(app, None)?, &Item::paste(app, None)?, &Item::select_all(app, None)?],
    )?;
    let window = Submenu::with_items(
        app,
        "Window",
        true,
        &[&Item::minimize(app, None)?, &Item::maximize(app, None)?, &Item::separator(app)?, &Item::fullscreen(app, None)?],
    )?;
    Menu::with_items(app, &[&app_menu, &edit, &window])
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();

    #[cfg(windows)]
    if installer_command(&args) {
        return;
    }

    let mut startup = Startup { file: None, pdf: None };
    let mut files = Vec::new();
    let mut it = args.iter();
    while let Some(a) = it.next() {
        if a == "--pdf" {
            startup.pdf = it.next().map(|p| absolute(p));
        } else if !a.starts_with("--") {
            files.push(absolute(a));
        }
    }
    let export_only = startup.pdf.is_some();
    if export_only {
        startup.file = files.first().cloned();
        files.clear();
    }

    let mut builder = tauri::Builder::default();
    // One app process: opening another .md adds a tab to the running app.
    // A --pdf export runs on its own.
    if !export_only {
        builder = builder.plugin(tauri_plugin_single_instance::init(windows::on_second_instance));
    }
    #[cfg(target_os = "macos")]
    {
        builder = builder.menu(mac_menu);
    }
    let queue = OpenQueue::default();
    windows::queue_initial(&queue, files);
    let app = builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            if let Some(win) = app.get_webview_window("main") {
                fit_to_work_area(&win);
                let _ = win.show();
            }
            Ok(())
        })
        .on_window_event(|win, event| match event {
            WindowEvent::Focused(true) if win.label() != windows::GHOST => {
                win.state::<LastFocused>().touch(win.label());
            }
            WindowEvent::Destroyed => windows::window_destroyed(win.app_handle(), win.label()),
            _ => {}
        })
        .manage(startup)
        .manage(queue)
        .manage(LastFocused::new("main"))
        .manage(FileWatcher::default())
        .manage(FakeCursor::default())
        .invoke_handler(tauri::generate_handler![
            startup_args,
            read_file,
            save_file,
            list_dir,
            paths_exist,
            windows::watch_file,
            windows::unwatch_file,
            windows::take_open_requests,
            windows::window_count,
            windows::move_tab,
            windows::tab_drag_start,
            windows::tab_drag_pointer,
            windows::fake_cursor,
            windows::tab_drag_end,
            assoc_status,
            assoc_register,
            assoc_unregister,
            assoc_make_default,
            export_pdf,
            assoc_choose_default
        ])
        .build(tauri::generate_context!())
        .expect("error while running tauri application");
    app.run(|_app, _event| {
        // macOS hands files opened from Finder to the running app.
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Opened { urls } = _event {
            let files = urls
                .iter()
                .filter_map(|u| u.to_file_path().ok())
                .map(|p| p.display().to_string())
                .collect();
            windows::open_in_last_focused(_app, files);
        }
    });
}
