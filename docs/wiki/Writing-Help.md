# Writing Help

In Edit mode (`Ctrl+E`) Aime Markdown helps you write Markdown, Mermaid diagrams and math without looking up
syntax. There are five aids, and you can use any combination.

## 1. Format bar

The bar above the editor inserts, or wraps the selection in:

heading · bold · italic · strikethrough · inline code · bulleted / numbered list · checklist · quote ·
alert box · link · image (file picker) · table · code block · formula · **Diagram** menu.

The **Diagram** menu inserts a working Mermaid starter for: flowchart, sequence, class, state, ER, Gantt, pie,
mind map, timeline, user journey, git graph and quadrant chart.

At the right of the bar a counter shows the number of problems in the document. Click it to jump to the next one.

## 2. Slash menu

Type `/` at the start of a line (or after a space). A searchable menu lists everything the format bar can insert,
with a preview of each item. Keep typing to filter, `↑` `↓` to choose, `Enter` to insert.

Templates have **fields**: after inserting, `Tab` jumps to the next field to fill in.

## 3. Suggestions while typing

Suggestions appear automatically, or press `Ctrl+Space`.

| You type | You get |
| --- | --- |
| Inside a `mermaid` block | Diagram types, keywords, arrows and the node names already used |
| `> [!` | Alert types (NOTE, TIP, IMPORTANT, WARNING, CAUTION) |
| `](#` | The headings of this document |
| `](` or `![](` | Files and folders next to the document |
| An opening code fence | Code languages |

Typing ```` ``` ```` and pressing `Enter` closes the block for you.

## 4. Live checks

Mistakes are underlined with a short explanation and, where possible, a **one-click fix**.

- **Mermaid**: errors reported on the correct line, for example text containing brackets that needs quotes, a
  missing `end`, an unknown diagram type.
- **Formulas**: KaTeX errors.
- **Markdown**: broken tables, `#Heading` without a space, unclosed code blocks, links to files or headings that do
  not exist, footnotes without text, unknown alert types.

## 5. Smart paste and drop

- Copy cells from **Excel or Google Sheets** and paste: you get a Markdown table.
- Select text and paste a **URL**: the text becomes a link.
- **Drop an image** on the editor: it is inserted with a path relative to the document.

## Syntax help (F1)

`F1` opens a searchable reference: every element with its source, a rendered example and an **Insert** button.

## Tips

- Use `Ctrl+B`, `Ctrl+I`, `Ctrl+K` in the editor for bold, italic and link.
- Diagram not rendering? Look at the problem counter first: Mermaid mistakes are reported with the line number.
- Writing help only runs in Edit mode. Read mode never changes your file.
