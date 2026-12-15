//! Per-user (HKCU) file association for .md files. No admin rights needed.
//!
//! - `register` adds a ProgID, an "Open with" entry and an Explorer context
//!   menu item ("Open with Aime Markdown").
//! - `make_default` points .md at our ProgID and clears the per-user
//!   UserChoice override so Windows falls back to it. If Windows still picks
//!   another app, the UI falls back to the system "Open with" dialog.
//! - `unregister` removes everything (used by the uninstaller).

use super::Status;
use std::io;
use std::path::PathBuf;
use winreg::enums::*;
use winreg::RegKey;

const PROG_ID: &str = "AimeMarkdown.md";
const EXTENSIONS: [&str; 2] = [".md", ".markdown"];
const MENU_KEY: &str = "AimeMarkdown";
const MENU_TEXT: &str = "Open with Aime Markdown";
/// Keys written by the app under its old name (Markdown Viewer), removed on register.
const LEGACY_PROG_ID: &str = "MarkdownViewer.md";
const LEGACY_MENU_KEY: &str = "MarkdownViewer";
const LEGACY_EXE: &str = "Markdown Viewer.exe";
const FILE_EXTS: &str = r"Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts";

fn exe_path() -> io::Result<PathBuf> {
    std::env::current_exe()
}

fn exe_file_name() -> io::Result<String> {
    Ok(exe_path()?
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "Aime Markdown.exe".into()))
}

fn open_command() -> io::Result<String> {
    Ok(format!("\"{}\" \"%1\"", exe_path()?.display()))
}

fn icon_value() -> io::Result<String> {
    Ok(format!("\"{}\",0", exe_path()?.display()))
}

fn classes() -> io::Result<RegKey> {
    RegKey::predef(HKEY_CURRENT_USER).open_subkey_with_flags(r"Software\Classes", KEY_ALL_ACCESS)
}

/// Removes what the app registered under its old name (Markdown Viewer).
fn remove_legacy(classes: &RegKey) {
    let _ = classes.delete_subkey_all(LEGACY_PROG_ID);
    let _ = classes.delete_subkey_all(format!(r"Applications\{LEGACY_EXE}"));
    for ext in EXTENSIONS {
        let _ = classes.delete_subkey_all(format!(r"SystemFileAssociations\{ext}\shell\{LEGACY_MENU_KEY}"));
        if let Ok(ext_key) = classes.open_subkey_with_flags(ext, KEY_ALL_ACCESS) {
            let current: String = ext_key.get_value("").unwrap_or_default();
            if current == LEGACY_PROG_ID {
                let _ = ext_key.set_value("", &PROG_ID);
            }
            if let Ok(owp) = ext_key.open_subkey_with_flags("OpenWithProgids", KEY_ALL_ACCESS) {
                let _ = owp.delete_value(LEGACY_PROG_ID);
            }
        }
    }
}

pub fn register() -> io::Result<()> {
    let classes = classes()?;
    remove_legacy(&classes);
    let command = open_command()?;
    let icon = icon_value()?;

    let (prog, _) = classes.create_subkey(PROG_ID)?;
    prog.set_value("", &"Markdown Document")?;
    let (icon_key, _) = prog.create_subkey("DefaultIcon")?;
    icon_key.set_value("", &icon)?;
    let (cmd, _) = prog.create_subkey(r"shell\open\command")?;
    cmd.set_value("", &command)?;

    let (app, _) = classes.create_subkey(format!(r"Applications\{}", exe_file_name()?))?;
    app.set_value("FriendlyAppName", &"Aime Markdown")?;
    let (app_cmd, _) = app.create_subkey(r"shell\open\command")?;
    app_cmd.set_value("", &command)?;
    let (types, _) = app.create_subkey("SupportedTypes")?;

    for ext in EXTENSIONS {
        types.set_value(ext, &"")?;
        let (ext_key, _) = classes.create_subkey(ext)?;
        // Only claim the extension default when nobody else has.
        let current: String = ext_key.get_value("").unwrap_or_default();
        if current.is_empty() {
            ext_key.set_value("", &PROG_ID)?;
        }
        let (owp, _) = ext_key.create_subkey("OpenWithProgids")?;
        owp.set_value(PROG_ID, &"")?;

        // Right-click menu entry, independent of which app is the default.
        let (menu, _) = classes.create_subkey(format!(r"SystemFileAssociations\{ext}\shell\{MENU_KEY}"))?;
        menu.set_value("", &MENU_TEXT)?;
        menu.set_value("Icon", &icon)?;
        let (menu_cmd, _) = menu.create_subkey("command")?;
        menu_cmd.set_value("", &command)?;
    }

    notify_shell();
    Ok(())
}

/// Makes Aime Markdown the default for .md/.markdown for the current user.
pub fn make_default() -> io::Result<()> {
    register()?;
    let classes = classes()?;
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let app_prog_id = format!(r"Applications\{}", exe_file_name()?);
    for ext in EXTENSIONS {
        let (ext_key, _) = classes.create_subkey(ext)?;
        ext_key.set_value("", &PROG_ID)?;
        // A user-chosen default (set via "Open with" → Always) overrides the
        // class default; remove it so ours takes effect, unless it is already us.
        if let Ok(exts) = hkcu.open_subkey_with_flags(format!(r"{FILE_EXTS}\{ext}"), KEY_ALL_ACCESS) {
            for key in ["UserChoice", "UserChoiceLatest"] {
                let chosen: String = exts
                    .open_subkey(key)
                    .and_then(|k| k.get_value("ProgId"))
                    .unwrap_or_default();
                let ours = chosen.eq_ignore_ascii_case(PROG_ID) || chosen.eq_ignore_ascii_case(&app_prog_id);
                if !chosen.is_empty() && !ours {
                    let _ = exts.delete_subkey_all(key);
                }
            }
        }
    }
    notify_shell();
    Ok(())
}

pub fn unregister() -> io::Result<()> {
    let classes = classes()?;
    let _ = classes.delete_subkey_all(PROG_ID);
    let _ = classes.delete_subkey_all(format!(r"Applications\{}", exe_file_name()?));
    for ext in EXTENSIONS {
        let _ = classes.delete_subkey_all(format!(r"SystemFileAssociations\{ext}\shell\{MENU_KEY}"));
        if let Ok(ext_key) = classes.open_subkey_with_flags(ext, KEY_ALL_ACCESS) {
            let current: String = ext_key.get_value("").unwrap_or_default();
            if current == PROG_ID {
                let _ = ext_key.delete_value("");
            }
            if let Ok(owp) = ext_key.open_subkey_with_flags("OpenWithProgids", KEY_ALL_ACCESS) {
                let _ = owp.delete_value(PROG_ID);
            }
        }
    }
    notify_shell();
    Ok(())
}

pub fn status() -> Status {
    let exe = exe_path().map(|p| p.display().to_string()).unwrap_or_default();
    let registered_cmd: Option<String> = classes()
        .and_then(|c| c.open_subkey(format!(r"{}\shell\open\command", PROG_ID)))
        .and_then(|k| k.get_value(""))
        .ok();
    let current = match (&registered_cmd, open_command()) {
        (Some(reg), Ok(cmd)) => reg.eq_ignore_ascii_case(&cmd),
        _ => false,
    };
    let is_default = default_handler(".md")
        .map(|h| h.eq_ignore_ascii_case(&exe))
        .unwrap_or(false);
    Status { registered: registered_cmd.is_some(), current, is_default, exe }
}

pub fn status_is_default() -> bool {
    status().is_default
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

/// Path of the executable Windows uses to open files with this extension.
fn default_handler(ext: &str) -> Option<String> {
    use windows_sys::Win32::UI::Shell::{AssocQueryStringW, ASSOCF_NONE, ASSOCSTR_EXECUTABLE};
    let ext_w = wide(ext);
    let verb = wide("open");
    let mut buf = [0u16; 1024];
    let mut len = buf.len() as u32;
    let hr = unsafe {
        AssocQueryStringW(ASSOCF_NONE, ASSOCSTR_EXECUTABLE, ext_w.as_ptr(), verb.as_ptr(), buf.as_mut_ptr(), &mut len)
    };
    if hr != 0 {
        return None;
    }
    let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    Some(String::from_utf16_lossy(&buf[..end]))
}

fn notify_shell() {
    use windows_sys::Win32::UI::Shell::{SHChangeNotify, SHCNE_ASSOCCHANGED, SHCNF_IDLIST};
    unsafe { SHChangeNotify(SHCNE_ASSOCCHANGED as i32, SHCNF_IDLIST, std::ptr::null(), std::ptr::null()) };
}

/// Opens a small welcome .md file the way a double-click does. With no
/// user-chosen default, Windows shows its "Pick an app" prompt, where the user
/// picks Aime Markdown and clicks "Always". (SHOpenWithDialog shows nothing
/// on Windows 11 and the "openas" verb is not registered for .md.)
pub fn open_welcome_with_shell() -> io::Result<()> {
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let file = std::env::temp_dir().join("Welcome to Aime Markdown.md");
    std::fs::write(
        &file,
        "# Welcome to Aime Markdown\n\nYou're all set. Double-click any `.md` file to open it here.\n\n\
         - **Edit** (Ctrl+E) to edit side by side\n- **Present** (F5) to show it as slides\n\
         - **Export PDF** (Ctrl+P)\n",
    )?;
    let (verb, path) = (wide("open"), wide(&file.display().to_string()));
    let result = unsafe {
        ShellExecuteW(std::ptr::null_mut(), verb.as_ptr(), path.as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL)
    };
    // ShellExecute returns a value > 32 on success.
    if result as isize <= 32 {
        return Err(io::Error::other(format!("ShellExecute failed ({})", result as isize)));
    }
    Ok(())
}

/// When setting the default directly did not work: let Windows ask.
pub fn choose_default() -> io::Result<()> {
    open_welcome_with_shell()
}

pub fn message_box(text: &str, error: bool) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_ICONINFORMATION, MB_OK};
    let (t, c) = (wide(text), wide("Aime Markdown"));
    let icon = if error { MB_ICONERROR } else { MB_ICONINFORMATION };
    unsafe { MessageBoxW(std::ptr::null_mut(), t.as_ptr(), c.as_ptr(), MB_OK | icon) };
}
