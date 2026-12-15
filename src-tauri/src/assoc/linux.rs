//! Linux (freedesktop): a .desktop entry declares the app for Markdown
//! files and `xdg-mime` sets the default app. The .deb/.rpm packages install
//! the entry system-wide; `register` writes a per-user one pointing at this
//! executable (for the AppImage or a copied binary).

use super::Status;
use std::io;
use std::path::{Path, PathBuf};
use std::process::Command;

const DESKTOP_ID: &str = "aime-markdown.desktop";
const MIME_TYPES: [&str; 2] = ["text/markdown", "text/x-markdown"];

/// The file to launch: an AppImage runs from a temporary mount, so its own
/// path comes from $APPIMAGE.
fn exe_path() -> io::Result<PathBuf> {
    match std::env::var_os("APPIMAGE") {
        Some(p) => Ok(PathBuf::from(p)),
        None => std::env::current_exe(),
    }
}

fn data_home() -> io::Result<PathBuf> {
    if let Some(dir) = std::env::var_os("XDG_DATA_HOME").filter(|d| !d.is_empty()) {
        return Ok(PathBuf::from(dir));
    }
    let home = std::env::var_os("HOME").ok_or_else(|| io::Error::other("HOME is not set"))?;
    Ok(PathBuf::from(home).join(".local/share"))
}

fn user_entry() -> io::Result<PathBuf> {
    Ok(data_home()?.join("applications").join(DESKTOP_ID))
}

/// The entry the desktop uses: the per-user one wins over the package's.
fn effective_entry() -> Option<PathBuf> {
    user_entry().ok().filter(|p| p.exists()).or_else(|| {
        let dirs = std::env::var("XDG_DATA_DIRS").unwrap_or_else(|_| "/usr/local/share:/usr/share".into());
        dirs.split(':')
            .map(|d| Path::new(d).join("applications").join(DESKTOP_ID))
            .find(|p| p.exists())
    })
}

/// Quotes an Exec argument (Desktop Entry spec).
fn quote(arg: &str) -> String {
    let mut out = String::from("\"");
    for c in arg.chars() {
        match c {
            '"' | '`' | '$' | '\\' => {
                out.push('\\');
                out.push(c);
            }
            '%' => out.push_str("%%"),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

fn exec_line() -> io::Result<String> {
    Ok(format!("Exec={} %F", quote(&exe_path()?.display().to_string())))
}

fn refresh(dir: &Path) {
    let _ = Command::new("update-desktop-database").arg(dir).status();
}

pub fn register() -> io::Result<()> {
    let entry = user_entry()?;
    let dir = entry.parent().unwrap().to_path_buf();
    std::fs::create_dir_all(&dir)?;
    let text = format!(
        "[Desktop Entry]\nType=Application\nName=Aime Markdown\nComment=Markdown viewer and editor\n\
         {}\nIcon=aime-markdown\nTerminal=false\nCategories=Office;TextEditor;Utility;\nMimeType={};\n",
        exec_line()?,
        MIME_TYPES.join(";"),
    );
    std::fs::write(&entry, text)?;
    refresh(&dir);
    Ok(())
}

pub fn unregister() -> io::Result<()> {
    let entry = user_entry()?;
    if entry.exists() {
        std::fs::remove_file(&entry)?;
        refresh(entry.parent().unwrap());
    }
    Ok(())
}

fn default_handler() -> Option<String> {
    let out = Command::new("xdg-mime").args(["query", "default", MIME_TYPES[0]]).output().ok()?;
    Some(String::from_utf8_lossy(&out.stdout).trim().to_string()).filter(|s| !s.is_empty())
}

pub fn status() -> Status {
    let exe = exe_path().map(|p| p.display().to_string()).unwrap_or_default();
    let entry = effective_entry();
    let current = match (&entry, exec_line()) {
        (Some(path), Ok(line)) => std::fs::read_to_string(path).is_ok_and(|t| t.lines().any(|l| l == line)),
        _ => false,
    };
    let is_default = default_handler().is_some_and(|h| h == DESKTOP_ID);
    Status { registered: entry.is_some(), current, is_default, exe }
}

pub fn status_is_default() -> bool {
    status().is_default
}

pub fn make_default() -> io::Result<()> {
    if !status().current {
        register()?;
    }
    let ok = Command::new("xdg-mime")
        .arg("default")
        .arg(DESKTOP_ID)
        .args(MIME_TYPES)
        .status()
        .map_err(|e| io::Error::other(format!("xdg-mime: {e}")))?
        .success();
    if !ok {
        return Err(io::Error::other("xdg-mime could not set the default app."));
    }
    Ok(())
}

/// Nothing more to try: the settings dialog explains the file manager route.
pub fn choose_default() -> io::Result<()> {
    Ok(())
}
