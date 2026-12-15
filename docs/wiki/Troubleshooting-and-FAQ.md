# Troubleshooting and FAQ

## Opening files

**Double-clicking a `.md` file opens another app.**
Windows only lets the user choose the default. Right-click a `.md` file → *Open with* → **Aime Markdown** → **Always**.
In the app: **Settings → Set as default app…**

**I moved the portable `.exe` and “Open with” stopped working.**
Registration stores the path. Open the app → **Settings → Register** again.

**I want “Open with” but not as the default.**
Use **Settings → Register** and skip *Set as default app…*.

**A second double-click opens a new tab instead of a new window.**
By design: one app, many tabs. Drag a tab out to make a window. See [Tabs and Windows](Tabs-and-Windows).

## Display

**A Mermaid diagram does not render.**
Switch to Edit mode and look at the problem counter. Common causes: text with brackets or parentheses that needs
quotes, a missing `end`, a misspelled diagram type. Errors are shown on the line that caused them.

**An image is missing.**
Relative paths resolve from the document's folder. Check for typos and for a space in the path (use `%20` or
`<angle brackets>`). Edit mode underlines links to files that do not exist.

**The page looks too small or too large.**
Zoom: `Ctrl +`, `Ctrl −`, `Ctrl 0`, or `Ctrl` + mouse wheel.

**The window is blank on Windows.**
The WebView2 runtime is missing. Install the *Evergreen Runtime* from Microsoft.

## Presenting and drawing

**Clicking changes slides when I want to draw.**
Turn drawing on first: pen button in the top-right corner, or `Ctrl+D`.

**My drawing disappeared.**
Drawings are temporary by design: they are cleared by Clear, by opening another file, when the presentation ends, and
when the app closes. See [Draw on Screen](Draw-on-Screen).

**Are drawings in my PDF or HTML?**
Never.

**The slide counter is at the top. Can it move to the bottom?**
It stays at the top on purpose: the Windows taskbar can cover the bottom edge when the window is not in the
foreground, for example while sharing a screen.

## Installing

**macOS says the developer cannot be verified.**
Right-click the app → **Open** → **Open**, or *System Settings → Privacy & Security → Open Anyway*. The app is not
signed with an Apple Developer ID.

**Linux: the AppImage does not start.**
Make it executable (`chmod +x`) and check that WebKitGTK 4.1 is installed.

**Linux (Wayland): I cannot drag a tab into another window.**
Wayland does not report the cursor position to apps. Reordering tabs and dragging a tab out to a new window still work.

**The installer says it cannot downgrade.**
A newer version is already installed. Uninstall it first, or use the newer installer.

**Windows SmartScreen warns about the installer.**
The binaries are not code-signed. Choose *More info → Run anyway* if you trust the source.

## Saving

**Does Aime Markdown change my line endings?**
No. CRLF or LF is preserved when saving.

**The file changed on disk while I was editing.**
If you have unsaved edits the app asks before reloading. Without unsaved edits it reloads automatically.

## Reporting a problem

Open an [issue](https://github.com/aime-mini/aime-markdown/issues) with: your OS and version, the app version (shown in
About), what you did, what you expected, and a sample `.md` if it is about rendering.
