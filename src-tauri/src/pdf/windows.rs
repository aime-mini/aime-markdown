//! Export the current page to PDF with WebView2's PrintToPdf (A4, no
//! browser header/footer). The page's `@media print` CSS decides what is
//! printed.

use std::sync::mpsc;
use std::time::Duration;
use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2Environment6, ICoreWebView2_7};
use webview2_com::PrintToPdfCompletedHandler;
use windows_core::{Interface, HSTRING};

pub async fn export(window: tauri::WebviewWindow, path: String) -> Result<(), String> {
    let (tx, rx) = mpsc::channel::<Result<(), String>>();

    window
        .with_webview(move |webview| {
            let done = tx.clone();
            let started = (|| -> windows_core::Result<()> {
                unsafe {
                    let core: ICoreWebView2_7 = webview.controller().CoreWebView2()?.cast()?;
                    let env: ICoreWebView2Environment6 = webview.environment().cast()?;

                    let settings = env.CreatePrintSettings()?;
                    settings.SetShouldPrintBackgrounds(true)?;
                    settings.SetShouldPrintHeaderAndFooter(false)?;
                    // A4 in inches, 0.5" margins.
                    settings.SetPageWidth(8.27)?;
                    settings.SetPageHeight(11.69)?;
                    settings.SetMarginTop(0.5)?;
                    settings.SetMarginBottom(0.5)?;
                    settings.SetMarginLeft(0.5)?;
                    settings.SetMarginRight(0.5)?;

                    let handler = PrintToPdfCompletedHandler::create(Box::new(move |result, ok| {
                        let outcome = match result {
                            Err(e) => Err(e.to_string()),
                            Ok(()) if ok => Ok(()),
                            Ok(()) => Err("WebView2 could not write the PDF file.".into()),
                        };
                        let _ = done.send(outcome);
                        Ok(())
                    }));
                    core.PrintToPdf(&HSTRING::from(path.as_str()), &settings, &handler)
                }
            })();
            if let Err(e) = started {
                let _ = tx.send(Err(e.to_string()));
            }
        })
        .map_err(|e| e.to_string())?;

    tauri::async_runtime::spawn_blocking(move || {
        rx.recv_timeout(Duration::from_secs(180))
            .unwrap_or_else(|_| Err("PDF export timed out.".into()))
    })
    .await
    .map_err(|e| e.to_string())?
}
