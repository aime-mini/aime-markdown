# Exporting

## PDF: `Ctrl+P`

- A4 pages, **light theme**, no toolbar or sidebar.
- Diagrams, math and highlighted code are rendered like in the preview.
- Pick the destination in the save dialog.
- Drawings are never included.

Command line, without opening a window:

```powershell
"Aime Markdown.exe" notes.md --pdf notes.pdf
```

This is handy in scripts and CI. See [Command Line](Command-Line).

## HTML: `Ctrl+Shift+P`

Creates **one self-contained `.html` file**:

- light theme,
- images embedded,
- Mermaid diagrams rendered and embedded,
- math fonts embedded.

It opens in any browser, offline, and can be attached to an email or dropped on a share as is. Drawings are never included.

## Which one?

| | PDF | HTML |
| --- | --- | --- |
| Print or archive | ✅ | |
| Fixed page layout | ✅ | |
| Selectable, searchable, reflows to screen size | | ✅ |
| Works without a PDF viewer | | ✅ |
| Scriptable from the command line | ✅ | |

## Tips

- Export from **Read** or **Edit** mode; both give the same result.
- Local images must exist at export time. Check the problem counter in Edit mode for links to missing files.
- Page breaks in the PDF follow the content; there is no manual page-break syntax.
