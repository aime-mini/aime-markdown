# Installation

Download from the [Releases page](https://github.com/aime-mini/aime-markdown/releases/latest).

| Platform | File | Best for |
| --- | --- | --- |
| Windows 10 / 11 | `Aime-Markdown-Setup.exe` | Most people: installs per user, registers `.md` files |
| Windows 10 / 11 | `Aime-Markdown.exe` | Portable: one file, no install |
| macOS 11+ | `Aime Markdown.dmg` | Drag to Applications |
| Linux | `.AppImage` / `.deb` / `.rpm` | Any desktop with WebKitGTK 4.1 |

## Windows: installer

1. Run `Aime-Markdown-Setup.exe`. No administrator rights are needed.
2. It installs into `%LOCALAPPDATA%\Aime Markdown` and:
   - registers the app for `.md` and `.markdown` files,
   - adds **Open with Aime Markdown** to the right-click menu (Windows 11: *Show more options*),
   - adds a Start menu shortcut,
   - opens a welcome document.
3. Windows only lets *you* choose a default app, so it shows **Pick an app** once. Choose
   **Aime Markdown** and **Always**.

**Update:** run a newer installer. It offers “Update X → Y?” and installs over the old version, keeping your
settings and the default-app choice. An older installer will not downgrade a newer install.

**Uninstall:** Settings → Apps → Aime Markdown. This removes the file association, the menu entry and the shortcut.

**Silent install / uninstall** (for IT deployment):

```powershell
"Aime Markdown Setup.exe" /S
"%LOCALAPPDATA%\Aime Markdown\uninstall.exe" /S
```

Silent installs exit with code `2` when refusing a downgrade.

**Coming from *Markdown Viewer*?** The app was renamed. The installer removes an installed Markdown Viewer first
and keeps its settings. Windows will ask once again which app opens `.md`.

## Windows: portable

1. Copy `Aime-Markdown.exe` to a permanent folder, for example `C:\Users\<you>\Tools\`.
2. Open it, then **Settings** (gear icon) → **Register**. This adds “Open with” and the right-click entry.
3. Click **Set as default app…** and pick *Aime Markdown* → **Always** if Windows asks.

Registration is per user (`HKCU\Software\Classes`). **If you move the file, register again.**
The PC needs the WebView2 runtime; it ships with Windows 11 and is common on Windows 10.

## macOS

1. Open `Aime Markdown.dmg` and drag **Aime Markdown** to **Applications**.
2. The app is not signed with an Apple Developer ID. The first time, right-click it → **Open** → **Open**
   (or *System Settings → Privacy & Security → Open Anyway*).
3. To make it the default: **Settings** → **Set as default app…**, or in Finder select a `.md` file →
   *Get Info* → *Open with* → **Aime Markdown** → **Change All…**

## Linux

- **.deb / .rpm**: install with your package manager (`sudo apt install ./aime-markdown.deb`,
  `sudo dnf install ./aime-markdown.rpm`). The app appears in the menu and under *Open With*.
- **AppImage**: `chmod +x Aime-Markdown.AppImage`, run it, then **Settings → Register** to add it to the app menu
  and *Open With* (per user, `~/.local/share/applications`).
- **Settings → Set as default app…** makes double-click open `.md` files here (`xdg-mime`).

On Wayland, dragging a tab into *another window* may not work because Wayland does not report the cursor
position to apps. Everything else works.

> macOS and Linux packages are built by the GitHub Actions workflow and were type-checked, not run, by the
> author. If something is off, please [open an issue](https://github.com/aime-mini/aime-markdown/issues).
