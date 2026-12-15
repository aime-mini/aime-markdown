# Presentation Mode

Press **`F5`** (or the Present button) and the open document becomes full-screen slides. There is no separate
deck to maintain: edit the `.md`, present it again.

## How slides are made

1. If the document contains `---` horizontal rules, each `---` starts a new slide.
2. If it has none, slides start at each **H1 / H2** heading.
3. A section that is too long for one slide **continues on extra slides** (“… (cont.)”). Long lists and tables are
   split between slides, so text stays full size instead of shrinking.
4. A single oversized block (a big diagram, image or code listing) is scaled down to fit.
5. A slide with only headings or short text gets a centered **title layout**.

Example:

```markdown
# My talk
Subtitle · Date

---

## Agenda
- Problem
- Solution
- Demo

---

## Architecture
​```mermaid
flowchart LR
  A --> B --> C
​```
```

## Navigating

| Action | Keys / mouse |
| --- | --- |
| Next slide | `→` `↓` `PageDown` `Space` `Enter` `N`, click on the right two thirds, scroll down |
| Previous slide | `←` `↑` `PageUp` `Backspace` `P`, click on the left third, scroll up |
| First / last slide | `Home` / `End` |
| Exit | `Esc`, `F5`, or the **✕** button in the top-right corner |

The slide counter is at the top-left and a progress bar runs along the top edge. They sit at the top because the
Windows taskbar can cover the bottom edge when the window is not in the foreground, for example while sharing a screen.

The mouse cursor hides after two seconds without movement.

## Drawing while presenting

Click the **pen button** next to the close button, or press **`Ctrl+D`**, to draw on the slide: pen, highlighter,
shapes, eraser. Each slide keeps its own drawings, and nothing is ever saved. Details: [Draw on Screen](Draw-on-Screen).

While drawing is on, clicks draw instead of changing slides. Turn drawing off (`Esc`) to navigate by click again;
the keyboard keeps working either way.

## Tips for screen sharing

- Share the **window** or the display where the presentation runs.
- Links on slides open in your browser when clicked.
