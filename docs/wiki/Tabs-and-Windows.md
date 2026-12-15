# Tabs and Windows

## Tabs

Every file opens in its own tab. Each tab keeps its own unsaved text, undo history, scroll position, outline state
and on-screen drawings.

| Action | How |
| --- | --- |
| Open in a new tab | `Ctrl+O`, drag a file in, or double-click a `.md` file |
| Next / previous tab | `Ctrl+Tab` / `Ctrl+Shift+Tab` |
| Close tab | `Ctrl+W` or middle-click |
| Reorder | Drag a tab left or right |

## One app, many files

Aime Markdown runs as **one process**. If it is already open and you double-click another `.md` file, the file is added
as a tab to the window you used last instead of starting a second copy.

## Several windows

- **Drag a tab out** of the window to open it in a **new window**.
- **Drop a tab on another window** to merge it there.
- Dragging a window's **last tab** onto another window merges the two windows.

While you drag, a small card with the file name follows the cursor and the window that will receive the tab is outlined.

## Platform notes

- **Windows, macOS**: everything above works.
- **Linux on Wayland**: Wayland does not tell apps where the cursor is, so dragging a tab into *another* window may not
  work. Reordering tabs and dragging a tab out to a new window are unaffected. X11 sessions work normally.

## Unsaved changes

Closing a tab or the window with unsaved edits asks first. If the file changes on disk while you have unsaved
edits, the app asks whether to reload instead of overwriting your work.
