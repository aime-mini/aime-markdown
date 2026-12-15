//! macOS: the bundle's Info.plist declares .md files (tauri.macos.conf.json),
//! so the app shows up in Finder's "Open With" once it is in Applications.
//! Becoming the default app goes through Launch Services.

use super::Status;
use objc2::rc::Retained;
use objc2_foundation::{NSBundle, NSString};
use std::ffi::c_void;
use std::io;

/// The system's type for .md / .markdown files.
const CONTENT_TYPE: &str = "net.daringfireball.markdown";
const ROLES_ALL: u32 = 0xFFFF_FFFF;

#[link(name = "CoreServices", kind = "framework")]
extern "C" {
    fn LSCopyDefaultRoleHandlerForContentType(content_type: *const c_void, role: u32) -> *const c_void;
    fn LSSetDefaultRoleHandlerForContentType(content_type: *const c_void, role: u32, handler: *const c_void) -> i32;
    fn LSRegisterURL(url: *const c_void, update: u8) -> i32;
}

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    fn CFRelease(cf: *const c_void);
}

/// NSString and NSURL are toll-free bridged with CFString and CFURL.
fn cf<T: objc2::Message>(obj: &Retained<T>) -> *const c_void {
    Retained::as_ptr(obj).cast()
}

fn bundle_id() -> Option<String> {
    NSBundle::mainBundle().bundleIdentifier().map(|s| s.to_string())
}

/// Running from an .app bundle (not a bare binary, e.g. during development).
fn in_bundle() -> bool {
    NSBundle::mainBundle().bundlePath().to_string().ends_with(".app")
}

fn default_handler() -> Option<String> {
    let ty = NSString::from_str(CONTENT_TYPE);
    unsafe {
        let handler = LSCopyDefaultRoleHandlerForContentType(cf(&ty), ROLES_ALL);
        if handler.is_null() {
            return None;
        }
        let id = (*handler.cast::<NSString>()).to_string();
        CFRelease(handler);
        Some(id)
    }
}

pub fn status() -> Status {
    let registered = in_bundle();
    let is_default = match (default_handler(), bundle_id()) {
        (Some(handler), Some(id)) => handler.eq_ignore_ascii_case(&id),
        _ => false,
    };
    let exe = NSBundle::mainBundle().bundlePath().to_string();
    Status { registered, current: registered, is_default, exe }
}

pub fn status_is_default() -> bool {
    status().is_default
}

/// Tells Launch Services about this bundle (it usually knows already).
pub fn register() -> io::Result<()> {
    if !in_bundle() {
        return Err(io::Error::other("Start Aime Markdown from its .app bundle first."));
    }
    let url = NSBundle::mainBundle().bundleURL();
    let status = unsafe { LSRegisterURL(cf(&url), 1) };
    if status != 0 {
        return Err(io::Error::other(format!("Launch Services error {status}")));
    }
    Ok(())
}

/// Nothing to remove: the declaration goes away with the app.
pub fn unregister() -> io::Result<()> {
    Ok(())
}

pub fn make_default() -> io::Result<()> {
    register()?;
    let id = bundle_id().ok_or_else(|| io::Error::other("The app has no bundle identifier."))?;
    let (ty, id) = (NSString::from_str(CONTENT_TYPE), NSString::from_str(&id));
    let status = unsafe { LSSetDefaultRoleHandlerForContentType(cf(&ty), ROLES_ALL, cf(&id)) };
    if status != 0 {
        return Err(io::Error::other(format!("Launch Services error {status}")));
    }
    Ok(())
}

/// Nothing more to try: the settings dialog explains Finder's
/// "Get Info > Open with > Change All".
pub fn choose_default() -> io::Result<()> {
    Ok(())
}
