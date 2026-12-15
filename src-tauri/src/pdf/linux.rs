//! Linux: prints the WebKitGTK view straight to a PDF file through GTK's
//! "Print to File" backend (A4, no dialog). The page's `@media print` CSS
//! decides what is printed.

use gtk::{PageSetup, PaperSize, PrintSettings, Unit};
use std::sync::mpsc;
use std::time::Duration;
use webkit2gtk::{PrintOperation, PrintOperationExt};

pub async fn export(window: tauri::WebviewWindow, path: String) -> Result<(), String> {
    let (tx, rx) = mpsc::channel::<Result<(), String>>();
    let uri = gtk::glib::filename_to_uri(&path, None).map_err(|e| e.to_string())?;

    window
        .with_webview(move |webview| {
            let op = PrintOperation::new(&webview.inner());

            let settings = PrintSettings::new();
            settings.set_printer("Print to File");
            settings.set("output-file-format", Some("pdf"));
            settings.set("output-uri", Some(uri.as_str()));
            op.set_print_settings(&settings);

            let setup = PageSetup::new();
            setup.set_paper_size(&PaperSize::new(Some("iso_a4")));
            // 0.5" margins.
            setup.set_top_margin(12.7, Unit::Mm);
            setup.set_bottom_margin(12.7, Unit::Mm);
            setup.set_left_margin(12.7, Unit::Mm);
            setup.set_right_margin(12.7, Unit::Mm);
            op.set_page_setup(&setup);

            // "failed" comes before "finished"; the first message wins.
            let failed = tx.clone();
            op.connect_failed(move |_, err| {
                let _ = failed.send(Err(err.to_string()));
            });
            op.connect_finished(move |_| {
                let _ = tx.send(Ok(()));
            });
            op.print();
        })
        .map_err(|e| e.to_string())?;

    tauri::async_runtime::spawn_blocking(move || {
        rx.recv_timeout(Duration::from_secs(180))
            .unwrap_or_else(|_| Err("PDF export timed out.".into()))
    })
    .await
    .map_err(|e| e.to_string())?
}
