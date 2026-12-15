<div align="center">

<img src="app-icon.svg" alt="Aime Markdown" width="96" height="96" />

# Aime Markdown

**A fast, focused Markdown reader, editor and presenter for Windows, macOS and Linux.**

Read beautifully. Write without remembering syntax. Present straight from your `.md` file.
Annotate live on screen. Export to PDF or a single self-contained HTML file.

[![Latest release](https://img.shields.io/github/v/release/aime-mini/aime-markdown?style=flat-square&color=2563eb&label=release)](https://github.com/aime-mini/aime-markdown/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/aime-mini/aime-markdown/total?style=flat-square&color=16a34a)](https://github.com/aime-mini/aime-markdown/releases)
[![Build](https://img.shields.io/github/actions/workflow/status/aime-mini/aime-markdown/build.yml?style=flat-square&label=build)](https://github.com/aime-mini/aime-markdown/actions/workflows/build.yml)
![Platforms](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-475569?style=flat-square)
![Tauri 2](https://img.shields.io/badge/built%20with-Tauri%202-ffc131?style=flat-square)

[**Download**](https://github.com/aime-mini/aime-markdown/releases/latest) ·
[**Wiki**](https://github.com/aime-mini/aime-markdown/wiki) ·
[**Report a bug**](https://github.com/aime-mini/aime-markdown/issues)

<a href="https://www.buymeacoffee.com/linhphamdev" target="_blank"><img src="https://img.buymeacoffee.com/button-api/?text=Buy%20me%20a%20coffee&emoji=&slug=linhphamdev&button_colour=FFDD00&font_colour=000000&font_family=Cookie&outline_colour=000000&coffee_colour=ffffff" alt="Buy me a coffee" height="48" /></a>

<br />

<img src="docs/screenshots/01-read-light.png" alt="Aime Markdown in Read mode with the outline sidebar" width="900" />

</div>

---

## Contents

- [Why Aime Markdown](#why-aime-markdown)
- [Screenshots](#screenshots)
- [Download and install](#download-and-install)
- [Feature tour](#feature-tour)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Command line](#command-line)
- [Installation details per platform](#installation-details-per-platform)
- [Build from source](#build-from-source)
- [Project layout](#project-layout)
- [Documentation](#documentation)
- [Author](#author)

## Why Aime Markdown

| | |
| --- | --- |
| **Reading first** | Opens in a calm Read mode: centered text, outline sidebar, reading progress bar, light and dark theme. |
| **Writing without friction** | A format bar, a `/` command menu, suggestions while you type and live error checks for Markdown, Mermaid and math. |
| **Present from the file** | Press `F5`: the document becomes full-screen slides. No separate deck to maintain. |
| **Annotate live** | Draw on the page or on a slide while you share your screen. Drawings are never saved. |
| **Share anywhere** | Export an A4 PDF or one self-contained `.html` file that opens in any browser. |
| **Small and native** | One ~6 MB executable on Windows. No Electron, no runtime to install, per-user install with no admin rights. |

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/04-edit-mode.png" alt="Edit mode: format bar, editor and live preview" /><br /><sub><b>Edit</b>: format bar, editor and live preview side by side</sub></td>
    <td width="50%"><img src="docs/screenshots/05-slash-menu.png" alt="The slash command menu with a preview" /><br /><sub><b>Writing help</b>: type <code>/</code> for a searchable menu with previews</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/02-read-alerts-table.png" alt="GitHub-style alerts and tables" /><br /><sub><b>Read</b>: alerts, tables, task lists, footnotes and more</sub></td>
    <td width="50%"><img src="docs/screenshots/03-read-mermaid.png" alt="A Mermaid flowchart rendered in the document" /><br /><sub><b>Diagrams</b>: Mermaid renders right in the page</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/08-present-draw.png" alt="A presentation slide annotated with the drawing tools" /><br /><sub><b>Present + draw</b>: annotate slides live, nothing is ever saved</sub></td>
    <td width="50%"><img src="docs/screenshots/06-read-dark.png" alt="Read mode in the dark theme" /><br /><sub><b>Dark theme</b> for late-night reading</sub></td>
  </tr>
</table>

## Download and install

Get the latest build from the [**Releases page**](https://github.com/aime-mini/aime-markdown/releases/latest).

| Platform | File | Notes |
| --- | --- | --- |
| Windows 10 / 11 | `Aime-Markdown-Setup.exe` | Per-user installer, no admin rights. Registers `.md` files and the right-click menu. |
| Windows 10 / 11 | `Aime-Markdown.exe` | Portable, a single file. Register `.md` from **Settings** if you want it. |
| macOS 11+ | `Aime-Markdown_<version>_universal.dmg` | Universal (Apple Silicon and Intel). Not notarized: right-click → **Open** the first time. |
| Linux | `.AppImage`, `.deb`, `.rpm` | Needs WebKitGTK 4.1 (already present on most desktops). |

> The macOS and Linux packages are built by the **Build** workflow
> ([Actions tab](https://github.com/aime-mini/aime-markdown/actions/workflows/build.yml)) and have only been
> type-checked locally, not run on those systems by the author. Please report anything that looks off.
> The Windows binaries are not code-signed, so SmartScreen may warn: choose *More info → Run anyway*.

## Feature tour

### Read

- Opens in **Read mode**: centered content, outline sidebar (`Ctrl+B`), reading progress bar.
- Full Markdown: GFM tables, task lists, footnotes, GitHub alerts (`> [!NOTE]`), math (KaTeX),
  `==highlight==`, `++insert++`, sub/superscript, emoji, abbreviations, definition lists, `<details>`,
  YAML front matter, **Mermaid** diagrams, and syntax highlighting with copy buttons.
- Relative image paths work, and links to other `.md` files open inside the app.
- **Auto-reload** when the file changes on disk (it asks first if you have unsaved edits).
- Zoom with the toolbar, `Ctrl +` / `Ctrl −` / `Ctrl 0`, or `Ctrl` + mouse wheel.

### Edit, with writing help

`Ctrl+E` opens a split view: editor on the left, live preview on the right. Drag the divider to
resize it (double-click resets to 50/50).

- **Format bar**: heading, bold, italic, strikethrough, code, lists, checklist, quote, alert box,
  link, image (file picker), table, code block, formula, and a **Diagram** menu with ready-made Mermaid
  diagrams: flowchart, sequence, class, state, ER, Gantt, pie, mind map, timeline, journey, git graph, quadrant.
- **`/` command menu**: type `/` at the start of a line for a searchable menu of everything above, each with a
  preview. Templates have fields; `Tab` jumps to the next one.
- **Suggestions while typing** (or `Ctrl+Space`): Mermaid diagram types, keywords, arrows and names already
  used; alert types after `> [!`; the document's headings after `](#`; files and folders next to the document
  after `](` and `![](`; code languages after the opening fence.
- **Live checks**: problems are underlined with a short explanation and, where possible, a one-click fix.
  Mermaid errors on the right line (text that needs quotes, a missing `end`, an unknown diagram type),
  KaTeX errors, broken tables, `#Heading` without a space, unclosed code blocks, links to missing files or
  headings, footnotes without text, unknown alert types. The format bar counts the problems; click it to jump
  to the next one.
- **Smart paste and drop**: cells copied from Excel or Google Sheets become a table; pasting a URL over selected
  text makes a link; dropping an image inserts it with a relative path.
- **Syntax help** (`F1`): every element with its source and a rendered example, searchable, with an Insert button.
- Keeps the file's line endings (CRLF or LF) when saving.

### Tabs and windows

- Every file opens in its own tab. Double-clicking another `.md` adds a tab to the running app (the window you
  used last) instead of starting a second copy.
- `Ctrl+Tab` / `Ctrl+Shift+Tab` switch, `Ctrl+W` or middle-click closes, drag to reorder.
- **Drag a tab out** of the window to open it in a new window, or **drop it on another window** to merge it
  there. A card with the file name follows the cursor and the target window is outlined.

### Present

`F5` turns the document into full-screen slides, split on `---` (or on H1/H2 headings when there is no `---`).

- Arrows, `Space` or click to move; `Esc` to exit.
- Long sections continue on extra slides (“… (cont.)”), splitting long lists and tables, so text always stays
  full size.
- A pen button appears in the top-right corner while you present, next to the close button.

### Draw on screen

`Ctrl+D` (or the pen button) in Read, Edit and Present mode. Made for screen sharing.

- Tools: pen, highlighter, circle, rectangle, arrow, eraser; 6 colors; Undo (`Ctrl+Z`).
- Clear removes everything: `Delete` while drawing, or `Ctrl+Shift+D` at any time. `Esc` stops drawing.
- Drawings scroll with the document, and each slide keeps its own.
- Drag the toolbar by its grip (double-click the grip to reset) or minimize it; both are remembered.
- **Drawings are never saved**: not written to the `.md` file, not in the PDF, not in the HTML export. They are
  gone on Clear, when another file is opened, when the presentation ends or when the app closes.

### Export

- **PDF** (`Ctrl+P`): A4, light theme, no toolbar.
- **HTML** (`Ctrl+Shift+P`): one self-contained `.html` file with the light theme, images, diagrams and math
  fonts embedded. It opens in any browser and can be sent as is.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+O` | Open file(s) |
| `Ctrl+W` | Close tab |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Next / previous tab |
| `Ctrl+S` | Save |
| `Ctrl+E` | Toggle edit mode |
| `Ctrl+B` | Toggle outline (in the editor: bold) |
| `Ctrl+I` / `Ctrl+K` | Italic / link (in the editor) |
| `Ctrl+Space` | Suggestions (in the editor) |
| `Ctrl+F` | Find (in the editor) |
| `F1` | Syntax help |
| `F5` | Present |
| `Ctrl+P` | Export PDF |
| `Ctrl+Shift+P` | Export HTML |
| `Ctrl+D` | Draw on screen (`Esc` to stop) |
| `Ctrl+Shift+D` | Clear all drawings |
| `Ctrl +` / `Ctrl −` / `Ctrl 0` | Zoom in / out / reset |

On macOS use `⌘` instead of `Ctrl` (the app shows `⌘` in its tooltips). `Ctrl+Space` stays `Ctrl+Space`.

## Command line

```powershell
# Export a PDF without opening a window, then exit
"Aime Markdown.exe" notes.md --pdf notes.pdf

# Portable build: register / unregister the .md association for the current user
"Aime Markdown.exe" --register [--default] [--silent]
"Aime Markdown.exe" --unregister [--silent]

# Installer: silent install and uninstall
"Aime Markdown Setup.exe" /S
"%LOCALAPPDATA%\Aime Markdown\uninstall.exe" /S
```

## Installation details per platform

<details>
<summary><b>Windows installer</b> (<code>Aime Markdown Setup.exe</code>)</summary>

Per-user install into `%LOCALAPPDATA%\Aime Markdown`. No admin rights needed. It:

- registers Aime Markdown for `.md` / `.markdown` and clears the previous default,
- adds **Open with Aime Markdown** to the right-click menu (Windows 11: under *Show more options*),
- adds a Start menu shortcut,
- opens a welcome `.md` file. Windows only lets the **user** confirm a default app, so it shows *Pick an app*
  once: choose **Aime Markdown** → **Always**.

Uninstalling (Settings → Apps) removes all of the above.

**Updating:** run a newer `Aime Markdown Setup.exe`. If an older version is installed it asks “Update X → Y?” and
installs over it in the same folder, keeping settings and the default-app choice. An older installer refuses to
downgrade a newer installed version (silent installs exit with code 2).

**Renamed:** the app used to be called *Markdown Viewer*. The installer removes an installed Markdown Viewer first
and keeps its settings. Windows asks once more which app should open `.md` files.

</details>

<details>
<summary><b>Windows portable</b> (<code>Aime Markdown.exe</code>)</summary>

1. Put `Aime Markdown.exe` somewhere permanent, for example `C:\Users\<you>\Tools\`.
2. Open the app → **Settings** (gear icon) → **Register**. This adds “Open with” and the right-click menu.
3. Click **Set as default app…**. If Windows asks, pick *Aime Markdown* → **Always**.

All registration is per-user (`HKCU\Software\Classes`). If you move the `.exe`, register again.
The target machine needs WebView2, which ships with Windows 11.

</details>

<details>
<summary><b>macOS</b> (<code>Aime Markdown.dmg</code>)</summary>

Open the `.dmg` and drag **Aime Markdown** to **Applications**. Needs macOS 11 or later.

The app is not signed with an Apple Developer ID, so the first time macOS says it cannot verify the developer:
right-click the app → **Open** → **Open** (or *System Settings → Privacy & Security → Open Anyway*).

To make it the default for `.md`: **Settings** (gear icon) → **Set as default app…**, or in Finder select a `.md`
file → *Get Info* → *Open with* → **Aime Markdown** → **Change All…**

</details>

<details>
<summary><b>Linux</b> (AppImage, <code>.deb</code>, <code>.rpm</code>)</summary>

- **.deb / .rpm**: install with your package manager. The app appears in the app menu and under *Open With*.
- **AppImage**: `chmod +x` it and run it. Then **Settings** → **Register** adds it to the app menu and *Open With*
  (per user, `~/.local/share/applications`).

**Settings** → **Set as default app…** makes double-click open `.md` files here (`xdg-mime`).
Needs WebKitGTK 4.1.

On Wayland, dragging a tab into *another window* may not work, because Wayland does not tell apps where the
cursor is. Reordering tabs and everything else works as usual.

</details>

## Build from source

Requires **Node 18+** and **Rust**, plus:

| OS | Extra requirements |
| --- | --- |
| Windows | Visual Studio C++ Build Tools |
| macOS | Xcode Command Line Tools (`xcode-select --install`) |
| Linux | `libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev patchelf` (Debian/Ubuntu names), and `rpm` for the `.rpm` |

```powershell
npm install
npm run tauri dev     # development with hot reload
npm run release       # portable binary: release\Aime Markdown.exe (Linux: release/aime-markdown)
npm run installer     # portable + installers: Setup.exe / .dmg / AppImage + .deb + .rpm
```

Each OS builds its own installers. Without a Mac or a Linux machine, push a `v*` tag or start the **Build**
workflow from the Actions tab: it builds all three platforms. A tag build also attaches the installers to the
GitHub release for that tag; a manual run keeps them as artifacts of the run.

Every `release` / `installer` build bumps the patch version first (1.0.1 → 1.0.2 …) in `tauri.conf.json`,
`package.json` and `Cargo.toml` (`scripts/bump-version.js`). To change the major or minor number, edit
`version` in `src-tauri/tauri.conf.json`.

## Project layout

```text
index.html              App shell (toolbar, tabs, presenter, drawing palette)
src/
  main.js               App logic: tabs, editor, preview, presenter, drawing
  markdown.js           markdown-it pipeline + DOMPurify sanitizing
  assist.js, snippets.js, help.js   Writing help: menu, suggestions, live checks, F1 panel
  platform.js           OS helpers (paths, shortcut labels, file URLs)
  style.css
src-tauri/
  src/main.rs           Entry point, single-instance, CLI (--pdf)
  src/windows.rs        Multi-window and tab dragging between windows
  src/assoc/            Default-app registration (windows / macos / linux)
  src/pdf/              PDF export (windows / macos / linux)
  installer-*.nsi|nsh   Windows installer template and hooks
  tauri*.conf.json      Tauri config, with macOS and Linux overrides
scripts/                Version bump and release copy scripts
.github/workflows/      Cross-platform Build workflow
```

Stack: [Tauri 2](https://tauri.app) (Rust) · Vite · vanilla JavaScript · CodeMirror 6 · markdown-it ·
Mermaid · KaTeX · DOMPurify.

## Documentation

The [**Wiki**](https://github.com/aime-mini/aime-markdown/wiki) has step-by-step guides:
installation, getting started, writing help, presenting, drawing, exporting, tabs and windows,
the command line, building from source, architecture and troubleshooting.

## Author

<table>
  <tr>
    <td valign="top">
      <h3>Linh Pham</h3>
      <b>Solution Architect</b><br />
      Creator and maintainer of Aime Markdown<br /><br />
      <b>Available for custom projects</b>: software built to your requirements.
    </td>
    <td valign="top">
      <b>Contact for work</b><br />
      ✉️ Email: <a href="mailto:duylinh191@gmail.com">duylinh191@gmail.com</a><br />
      💬 WhatsApp: <a href="https://wa.me/84356135162">+84 356 135 162</a><br />
      🐙 GitHub: <a href="https://github.com/LinhPham191">@LinhPham191</a>
    </td>
  </tr>
</table>

If Aime Markdown saves you time, you can support its development:

<a href="https://www.buymeacoffee.com/linhphamdev" target="_blank"><img src="https://img.buymeacoffee.com/button-api/?text=Buy%20me%20a%20coffee&emoji=&slug=linhphamdev&button_colour=FFDD00&font_colour=000000&font_family=Cookie&outline_colour=000000&coffee_colour=ffffff" alt="Buy me a coffee" height="48" /></a>
