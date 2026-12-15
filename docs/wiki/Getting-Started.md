# Getting Started

## Open a document

Any of these works:

- **Double-click** a `.md` file (after setting Aime Markdown as the default app, see [Installation](Installation)).
- `Ctrl+O` and pick one or more files.
- **Drag and drop** files into the window.
- Right-click a file → **Open with Aime Markdown**.

Each file opens in its own tab. See [Tabs and Windows](Tabs-and-Windows).

## Read mode

The app opens in **Read mode**, designed for reading:

- centered content with a comfortable line length,
- an **outline** sidebar (`Ctrl+B`) built from your headings,
- a thin **reading progress** bar,
- light and dark theme (toolbar button),
- zoom with `Ctrl +`, `Ctrl −`, `Ctrl 0` or `Ctrl` + mouse wheel.

If the file changes on disk (another editor, `git pull`, a build step) the view **reloads automatically**. If you
have unsaved edits it asks first.

## Edit mode

`Ctrl+E` toggles a split view: editor on the left, live preview on the right.

- Drag the divider to resize it; double-click it to reset to 50/50.
- `Ctrl+S` saves. The file keeps its original line endings (CRLF or LF).
- `Ctrl+F` searches inside the editor.

You do not need to remember syntax: see [Writing Help](Writing-Help).

## Supported Markdown

| Feature | Example |
| --- | --- |
| Tables, task lists, footnotes | GitHub-flavoured Markdown |
| Alerts | `> [!NOTE]`, `> [!TIP]`, `> [!WARNING]` … |
| Math (KaTeX) | `$E = mc^2$` and `$$ … $$` blocks |
| Diagrams (Mermaid) | A ```` ```mermaid ```` code block |
| Highlight / insert | `==marked==`, `++inserted++` |
| Sub / superscript | `H~2~O`, `x^2^` |
| Emoji | `:tada:` |
| Abbreviations, definition lists | markdown-it plugins |
| Collapsible sections | `<details><summary>…</summary>…</details>` |
| Front matter | YAML block at the top of the file |
| Code | Syntax highlighting with a copy button |

Relative image paths resolve from the document's folder, and links to other `.md` files open inside the app.

## Next steps

1. Press `F1` for the syntax cheat sheet.
2. Type `/` in the editor to see the command menu.
3. Press `F5` to present your document: [Presentation Mode](Presentation-Mode).
4. Press `Ctrl+P` or `Ctrl+Shift+P` to share it: [Exporting](Exporting).
