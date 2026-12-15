//! Export the current page to a PDF file, with each platform's webview.

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

#[cfg(target_os = "linux")]
pub use linux::export;
#[cfg(target_os = "macos")]
pub use macos::export;
#[cfg(windows)]
pub use windows::export;
