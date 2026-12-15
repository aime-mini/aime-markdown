# Aime Markdown

A Markdown viewer/editor for Windows, macOS and Linux. On Windows it ships as a per-user installer
or a single portable `.exe`; on macOS as a `.dmg`; on Linux as an AppImage, `.deb` or `.rpm`.

## Features

- Opens in **Read mode**, built for reading: centered content, outline sidebar, reading progress bar.
- **Edit** (Ctrl+E): split editor | live preview. Drag the divider to resize (double-click resets to 50/50).
- **Writing help** in Edit mode, so nobody has to remember Markdown or Mermaid syntax:
  - **Format bar**: heading, bold, italic, strikethrough, code, lists, checklist, quote, alert box,
    link, image (file picker), table, code block, formula, and a **Diagram** menu with ready-made
    Mermaid diagrams (flowchart, sequence, class, state, ER, Gantt, pie, mind map, timeline, journey,
    git graph, quadrant).
  - **Type `/`** at the start of a line (or after a space) for a searchable menu of everything above,
    with a preview of each item. Templates have fields: Tab jumps to the next one.
  - **Suggestions while typing** (or Ctrl+Space): inside a Mermaid block the diagram types, keywords,
    arrows and the names already used; `> [!` alert types; `](#` the document's headings; `](` / `![](`
    files and folders next to the document; ```` ``` ```` code languages. ```` ``` ```` + Enter closes the block.
  - **Live checks**: mistakes are underlined with a short explanation and, where possible, a one-click
    fix: Mermaid errors on the right line (e.g. text with brackets that needs quotes, missing `end`,
    unknown diagram type), formula (KaTeX) errors, broken tables, `#Heading` without a space, unclosed
    code blocks, links to missing files or headings, footnotes without text, unknown alert types…
    The format bar shows the number of problems; click it to jump to the next one.
  - **Smart paste**: cells copied from Excel / Google Sheets become a table; pasting a URL over
    selected text makes a link. **Drop an image** on the editor to insert it with a relative path.
  - **Syntax help** (F1): every element with its source and a rendered example, searchable, with
    an Insert button.
- Open files via dialog, drag & drop, the right-click menu, or by double-clicking a `.md` file.
- **Tabs**: every file opens in its own tab. Double-clicking another `.md` adds a tab to the running
  app (the last window you used) instead of starting a new app. Ctrl+Tab / Ctrl+Shift+Tab switch,
  Ctrl+W or middle-click closes. Drag tabs to reorder them; **drag a tab out of the window** to
  open it in a new window, or **drop it on another window** to merge it there (dragging a window's
  last tab onto another window merges the two windows). While dragging, a card with the file name
  follows the cursor and the window that will receive the tab is outlined.
- Auto-reloads when the file changes on disk (asks first if you have unsaved edits).
- Full Markdown: GFM tables, task lists, footnotes, GitHub alerts (`> [!NOTE]`), math (KaTeX),
  `==highlight==`, `++insert++`, sub/superscript, emoji, abbreviations, definition lists,
  `<details>`, YAML front matter, Mermaid diagrams, syntax highlighting with copy buttons.
- **Present** (F5): full-screen slides, split on `---` (or on H1/H2 headings when there is none).
  Arrows / Space / click to navigate, Esc to exit. Long sections continue on extra slides
  ("… (cont.)"), splitting long lists and tables, so text stays full size.
- **Draw on screen** (Ctrl+D), handy while screen sharing, in Read, Edit and Present mode:
  pen (freehand), highlighter, circle, rectangle, arrow, eraser, 6 colors, Undo (Ctrl+Z),
  Clear (Delete while drawing, or Ctrl+Shift+D anytime) wipes the page and every slide, Esc to stop. Drawings scroll with the document, and each slide keeps its own.
  Drag the drawing toolbar by its grip (double-click the grip to reset) or minimize it to just the
  current tool and color; both are remembered.
  **Drawings are never saved**: not written to the `.md` file, not included in PDF, gone on Clear,
  when another file is opened, when the presentation ends or when the app closes.
- **Zoom**: toolbar − / % / +, Ctrl + / Ctrl − / Ctrl 0, or Ctrl + mouse wheel.
- **Export PDF** (Ctrl+P): A4, light theme, no toolbar. From the command line:
  `"Aime Markdown.exe" notes.md --pdf notes.pdf`.
- **Export HTML** (Ctrl+Shift+P): one self-contained `.html` file (light theme, images, diagrams and
  math fonts embedded) that opens in any browser and can be sent as is.
- Relative image paths work; links to other `.md` files open in the app.
- Keeps the file's line endings (CRLF/LF) when saving.
- Light/dark theme; zoom with Ctrl + mouse wheel.

| Shortcut | Action              |
| -------- | ------------------- |
| Ctrl+O   | Open file(s)        |
| Ctrl+W   | Close tab           |
| Ctrl+Tab / Ctrl+Shift+Tab | Next / previous tab |
| Ctrl+S   | Save                |
| Ctrl+E   | Toggle edit mode    |
| Ctrl+B   | Toggle outline (in the editor: bold) |
| Ctrl+I / Ctrl+K | Italic / link (in the editor) |
| Ctrl+Space | Suggestions (in the editor) |
| F1       | Syntax help         |
| Ctrl+F   | Find (in editor)    |
| F5       | Present             |
| Ctrl+P   | Export PDF          |
| Ctrl+Shift+P | Export HTML     |
| Ctrl+D   | Draw on screen (Esc to stop) |
| Ctrl+Shift+D | Clear all drawings |
| Ctrl + / Ctrl − / Ctrl 0 | Zoom in / out / reset |

On macOS, use ⌘ instead of Ctrl (the app shows ⌘ in its tooltips). Ctrl+Space stays Ctrl+Space.

## Option A: installer (`Aime Markdown Setup.exe`)

Per-user install into `%LOCALAPPDATA%\Aime Markdown`. No admin rights needed. On install it:

- registers Aime Markdown for `.md` / `.markdown` and clears the previous default,
- adds **Open with Aime Markdown** to the right-click menu (on Windows 11: under *Show more options*),
- adds a Start menu shortcut,
- opens a welcome `.md` file. Windows 10/11 only let the **user** confirm a default app, so Windows
  shows *Pick an app* once: choose **Aime Markdown** → **Always**.

Uninstalling (Settings → Apps) removes all of the above. Windows then falls back to the next
registered app for `.md` (or asks once).

**Renamed:** this app used to be called *Markdown Viewer*. The installer removes an installed
Markdown Viewer first, so you don't end up with both; settings are kept. Windows asks once again
which app should open `.md` files.

**Updating:** run a newer `Aime Markdown Setup.exe`. If an older version is installed, it asks
"Update X → Y?" and installs over it in the same folder, keeping settings and the default-app choice.
If nothing is installed, it does a fresh install. An older installer refuses to downgrade a newer
installed version (silent installs exit with code 2).

Silent install / uninstall: `"Aime Markdown Setup.exe" /S` and
`"%LOCALAPPDATA%\Aime Markdown\uninstall.exe" /S`.

## Option B: portable (`Aime Markdown.exe`)

1. Put `Aime Markdown.exe` somewhere permanent, e.g. `C:\Users\<you>\Tools\`.
2. Open the app → **Settings** (gear icon) → **Register** (adds "Open with" + right-click menu).
3. Click **Set as default app…**. If Windows asks, pick *Aime Markdown* → **Always**.

Command line: `"Aime Markdown.exe" --register [--default] [--silent]` / `--unregister [--silent]`.

If you move the `.exe`, register again.

All registration is per-user (`HKCU\Software\Classes`).

## macOS (`Aime Markdown.dmg`)

Open the `.dmg` and drag **Aime Markdown** to **Applications**. Needs macOS 11 or later.

The app is not signed with an Apple Developer ID, so the first time macOS says it cannot verify the
developer: right-click the app → **Open** → **Open** (or *System Settings → Privacy & Security →
Open Anyway*).

Once it is in Applications, Finder lists it under *Open With* for `.md` files. To make it the default:
**Settings** (gear icon) → **Set as default app…**, or in Finder select a `.md` file → *Get Info* →
*Open with* → **Aime Markdown** → **Change All…**

## Linux (AppImage, `.deb`, `.rpm`)

- **.deb / .rpm**: install with your package manager. The app appears in the app menu and under
  *Open With* for Markdown files.
- **AppImage**: make it executable (`chmod +x`) and run it. Then **Settings** → **Register** to add it
  to the app menu and *Open With* (per user, `~/.local/share/applications`).

**Settings** → **Set as default app…** makes double-click open `.md` files here (`xdg-mime`).
Needs WebKitGTK 4.1 (installed with the package; most desktops have it already for the AppImage).

On Wayland, dragging a tab into *another window* may not work (Wayland does not tell apps where the
cursor is); reordering tabs and the rest of the app work as usual.

## Build

Requires Node 18+ and Rust, plus:

- **Windows**: Visual Studio C++ Build Tools. The target machine needs WebView2, which ships with Windows 11.
- **macOS**: Xcode Command Line Tools (`xcode-select --install`). Build on a Mac.
- **Linux**: `libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev patchelf` (Debian/Ubuntu names), and
  `rpm` for the `.rpm`. Build on Linux.

```powershell
npm install
npm run tauri dev     # development
npm run release       # Windows: release\Aime Markdown.exe (portable); Linux: release/aime-markdown
npm run installer     # also the installers: Setup.exe / .dmg / AppImage + .deb + .rpm
```

Each OS builds its own installers. Without a Mac or a Linux machine, push the project to GitHub and
run the **Build** workflow (`.github/workflows/build.yml`, Actions tab): it builds all three and
attaches the installers to the run.

Platform-specific code: `src-tauri/src/assoc/` (default app), `src-tauri/src/pdf/` (Export PDF),
the `win32` / `portable` parts of `src-tauri/src/windows.rs` (tab dragging between windows), and
`src-tauri/tauri.macos.conf.json` / `tauri.linux.conf.json` (packages, file types).

Every `release` / `installer` build bumps the patch version first (1.0.1 → 1.0.2 …) in
`tauri.conf.json`, `package.json` and `Cargo.toml` (`scripts/bump-version.js`). The version shows in
About, the installer, *Settings → Apps* and the exe's file properties. Change the major/minor number by
editing `version` in `src-tauri/tauri.conf.json`.

## Author

**Linh Pham** — Solution Architect
✉️ [duylinh191@gmail.com](mailto:duylinh191@gmail.com)
