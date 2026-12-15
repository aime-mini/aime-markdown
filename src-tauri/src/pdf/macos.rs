//! macOS: prints the WKWebView straight to a PDF file (A4, no print panel).
//! The page's `@media print` CSS decides what is printed.

use objc2_app_kit::{NSPrintInfo, NSPrintJobSavingURL, NSPrintSaveJob};
use objc2_foundation::{NSSize, NSString, NSURL};
use objc2_web_kit::WKWebView;
use std::path::Path;
use std::time::{Duration, Instant};

pub async fn export(window: tauri::WebviewWindow, path: String) -> Result<(), String> {
    let _ = std::fs::remove_file(&path);
    let target = path.clone();
    window
        .with_webview(move |webview| unsafe {
            let webview: &WKWebView = &*webview.inner().cast();
            let info = NSPrintInfo::new();
            // A4 in points, 0.5" margins.
            info.setPaperSize(NSSize::new(595.28, 841.89));
            info.setTopMargin(36.0);
            info.setBottomMargin(36.0);
            info.setLeftMargin(36.0);
            info.setRightMargin(36.0);
            info.setJobDisposition(NSPrintSaveJob);
            let url = NSURL::fileURLWithPath(&NSString::from_str(&target));
            info.dictionary().insert(NSPrintJobSavingURL, &url);

            let op = webview.printOperationWithPrintInfo(&info);
            op.setShowsPrintPanel(false);
            op.setShowsProgressPanel(false);
            // Without a frame, WebKit prints blank pages.
            if let Some(view) = op.view() {
                view.setFrame(webview.bounds());
            }
            match webview.window() {
                Some(win) => op.runOperationModalForWindow_delegate_didRunSelector_contextInfo(
                    &win,
                    None,
                    None,
                    std::ptr::null_mut(),
                ),
                None => {
                    op.runOperation();
                }
            }
        })
        .map_err(|e| e.to_string())?;

    // The operation runs on its own; it is done once the file stops growing.
    tauri::async_runtime::spawn_blocking(move || wait_for_file(Path::new(&path)))
        .await
        .map_err(|e| e.to_string())?
}

fn wait_for_file(path: &Path) -> Result<(), String> {
    let start = Instant::now();
    let (mut last, mut stable) = (0u64, 0);
    while start.elapsed() < Duration::from_secs(180) {
        std::thread::sleep(Duration::from_millis(200));
        let size = std::fs::metadata(path).map(|m| m.len()).unwrap_or(0);
        if size > 0 && size == last {
            stable += 1;
            if stable >= 3 {
                return Ok(());
            }
        } else {
            stable = 0;
        }
        last = size;
    }
    Err("PDF export timed out.".into())
}
