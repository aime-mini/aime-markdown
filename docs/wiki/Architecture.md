# Architecture

Aime Markdown is a [Tauri 2](https://tauri.app) app: a Rust backend plus a web frontend running in the operating
system's own web view (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux).

```text
┌───────────────────────── one process ─────────────────────────┐
│  Frontend (Vite, vanilla JS)        Backend (Rust, src-tauri)  │
│  ───────────────────────────        ───────────────────────── │
│  main.js  tabs, editor, preview,    main.rs     commands, CLI, │
│           presenter, drawing                    single instance│
│  markdown.js  markdown-it+DOMPurify windows.rs  windows, tab   │
│  assist.js    writing help          assoc/      default app    │
│  platform.js  OS helpers            pdf/        PDF export     │
│        └──── invoke("command") ───────▶ #[tauri::command]      │
└────────────────────────────────────────────────────────────────┘
```

## Frontend (`src/`)

| File | Role |
| --- | --- |
| `main.js` | Application shell: tabs, CodeMirror editor, preview, outline, presenter, drawing, export |
| `markdown.js` | markdown-it with plugins, then DOMPurify sanitizing. Adds heading ids and source-line mapping |
| `assist.js`, `snippets.js` | Writing help: format bar, `/` menu, suggestions, live checks, smart paste |
| `help.js` | The `F1` syntax panel |
| `platform.js` | `OS`, `IS_WIN`, `IS_MAC`, `SEP`, `keyLabel`, `fileUrl`, `fileUrlPath` |
| `style.css` | All styling, light and dark |

### Rendering pipeline

1. markdown-it parses the text (HTML allowed) with plugins: task lists, footnotes, definition lists, sub/sup,
   mark, ins, abbreviations, emoji, GitHub alerts, KaTeX, front matter.
2. Custom rules add heading ids and `data-line` attributes (used to map the editor to the preview).
3. The result is sanitized with **DOMPurify**.
4. Mermaid blocks are rendered asynchronously after the HTML is in the page. A newer render cancels an older one.

### Presenter

`buildSlides()` splits the rendered document on `---` (or H1/H2). `paginateSlides()` measures the slides in the
visible 16:9 stage and splits oversized sections. `fitSlide()` scales the single remaining oversized block.

### Drawing

`createInkLayer(host)` creates an SVG overlay with pen, highlighter, shapes and eraser. One layer sits on the preview
pane, another on the presenter stage (one drawing set per slide). Layers exist only in memory and are never part of
the file, the PDF or the HTML export.

### Platform helpers

Frontend code never assumes Windows paths or `Ctrl`. It uses `platform.js` for separators, shortcut labels (`⌘` on
macOS) and `file://` URLs.

## Backend (`src-tauri/src/`)

| Module | Role |
| --- | --- |
| `main.rs` | `#[tauri::command]` functions (`read_file`, `save_file`, `list_dir` …) registered in `generate_handler!`, CLI parsing, single-instance setup |
| `windows.rs` | Multi-window management, the open-file queue, last-focused window, file watching, tab dragging |
| `assoc/` | Registering Aime Markdown as the `.md` handler: `windows.rs` (registry), `macos.rs`, `linux.rs` |
| `pdf/` | PDF export per OS: WebView2 `PrintToPdf` on Windows, native APIs on macOS and Linux |

Platform-specific code lives in per-OS files selected with `cfg` and re-exported from `mod.rs`, so every OS exposes
the same API to `main.rs`. Commands return `Result<T, String>` so errors serialize to the frontend.

### Single instance and multiple windows

A second launch does not start a new app. It sends its file list to the running process, which opens them as tabs in
the last-focused window. Tabs can move between windows; a hidden `tab-ghost` window renders the card that follows the
cursor while dragging. The drag is tracked by polling the cursor position instead of web view pointer events, which
are not delivered reliably while the pointer is over another window.

### File watching

The watcher observes the **directory**, not the file, because many editors save by writing a temporary file and
renaming it, which a file-level watch would miss.

### Packaging

- **Windows**: NSIS with a custom template (`installer-template.nsi`) and hooks (`installer-hooks.nsh`), per-user.
- **macOS / Linux**: `tauri.macos.conf.json` and `tauri.linux.conf.json` are merged over `tauri.conf.json`.
- `capabilities/default.json` gates plugin and core permissions only; custom commands need no entry.

## Adding a backend feature

1. Write a `#[tauri::command]` function in `src-tauri/src/`.
2. Register it in `generate_handler!` in `main.rs`.
3. Call it from JS with `invoke('name', { args })`.
4. If it differs per OS, put each variant in a per-OS file and re-export from `mod.rs`.

## Security notes

- Rendered HTML is sanitized with DOMPurify before it reaches the page.
- Registration and settings are per user; nothing needs administrator rights.
- The app reads and writes only the files you open or save.
