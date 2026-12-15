---
title: Aime Markdown — Sample Document
author: Linh Pham
tags: demo, markdown
---

# Aime Markdown — Sample Document

Use this file to try the app's features. Press **Edit** (Ctrl+E) to open the editor side by side, or **Present** (F5) to show it as slides.

## Text formatting

Text in **bold**, *italic*, ~~strikethrough~~, `inline code`, ==highlight==, ++inserted++, H~2~O, E = mc^2^, and a [link](https://github.com). Emoji: :rocket: :tada: :white_check_mark:

*[HTML]: HyperText Markup Language
The HTML abbreviation shows a tooltip on hover.

> This is a blockquote. Aime Markdown reloads automatically when the file changes on disk.

- Unordered list
  - Nested item
- [x] Done task
- [ ] Open task

1. Step one
2. Step two

## Alerts

> [!NOTE]
> Useful information that users should know.

> [!TIP]
> Helpful advice for doing things better.

> [!IMPORTANT]
> Key information users need to know.

> [!WARNING]
> Urgent info that needs immediate attention.

> [!CAUTION]
> Advises about risks or negative outcomes.

## Table

| Feature        | Status | Notes                         |
| -------------- | :----: | ----------------------------- |
| Read mode      |   ✅   | Default                       |
| Split editing  |   ✅   | Drag the divider to resize    |
| Presentation   |   ✅   | F5, arrows to navigate        |

## Code

```javascript
function greet(name) {
  // Say hello
  return `Hello, ${name}!`;
}
console.log(greet('Linh'));
```

```python
def fib(n: int) -> int:
    return n if n < 2 else fib(n - 1) + fib(n - 2)
```

## Math

Inline math: $e^{i\pi} + 1 = 0$

$$
\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}
$$

## Mermaid diagrams

```mermaid
flowchart LR
    A[Double-click .md file] --> B{Registered?}
    B -- Yes --> C[Opens in Aime Markdown]
    B -- No --> D[Settings → Register]
    D --> C
```

## More

Term
: Definition of the term.

<details>
<summary>Click to expand</summary>

Hidden content inside a collapsible section.

</details>

A sentence with a footnote.[^1]

[^1]: This is the footnote text.

## The end

End of sample document.
