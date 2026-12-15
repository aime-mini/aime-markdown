# Release Notes

The newest release is always on the [Releases page](https://github.com/aime-mini/aime-markdown/releases).

## 1.0.26

**Draw on screen while presenting**

- A **pen button** now appears in the top-right corner of the presentation, next to the close button. Click it to
  start and stop drawing. `Ctrl+D` still works.
- The button is highlighted while drawing is on, shows on mouse movement and hides with the cursor.
- Clicking it never changes the slide.
- As before, each slide keeps its own drawings and **drawings are never saved** to the file, the PDF or the HTML export.

**Repository and documentation**

- Source published on GitHub: [aime-mini/aime-markdown](https://github.com/aime-mini/aime-markdown).
- New README and a full wiki.

## Earlier highlights

- **Renamed** from *Markdown Viewer* to *Aime Markdown*. The installer removes an installed Markdown Viewer and keeps
  its settings.
- **Cross-platform**: macOS (`.dmg`) and Linux (`.AppImage`, `.deb`, `.rpm`) builds through GitHub Actions, alongside
  Windows.
- **Writing help** in Edit mode: format bar, `/` menu, suggestions, live checks for Markdown, Mermaid and math,
  smart paste and image drop, `F1` syntax help.
- **Export HTML** (`Ctrl+Shift+P`) to a single self-contained file, next to Export PDF.
- **Draw on screen** in Read, Edit and Present mode.
- **Tabs** with drag-to-reorder, drag out to a new window and drop onto another window.
