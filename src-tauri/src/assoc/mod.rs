//! Opening .md files with the app: the default app and "Open with" entries,
//! done per platform.

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

#[cfg(target_os = "linux")]
pub use linux::*;
#[cfg(target_os = "macos")]
pub use macos::*;
#[cfg(windows)]
pub use windows::*;

#[derive(serde::Serialize)]
pub struct Status {
    pub registered: bool,
    /// Registered, and pointing at this executable (false if it was moved).
    pub current: bool,
    /// The system currently opens .md files with this app.
    pub is_default: bool,
    pub exe: String,
}
