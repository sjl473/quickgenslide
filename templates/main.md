---
title: "Markdown Syntax Field Guide"
shorttitle: "Markdown Field Guide"
subtitle: "A complete Slide Studio rendering example"
author: "Alex Morgan · Platform Engineering"
institute: "IBM Design-inspired Document Systems"
date: "December 2026"
toc: true
---

# Text and Structure

## Inline typography

This slide combines **bold**, *italic*, ***bold italic***, and ~~strikethrough~~ text.
Use `inlineCode()`, H~2~O for subscripts, and 2^10^ for superscripts.

- **Bold** for emphasis and *italic* for terminology
- `const inline = true` for inline code
- \*Literal asterisks\* and \[literal brackets\]
- [A named link](https://pandoc.org/) and an automatic URL: https://github.com
- An inline footnote.^[Inline notes are useful for short annotations.]

## Lists and quotations

> A blockquote can introduce a principle.
> It may span multiple lines and contain **inline markup**.

1. Ordered first item
   1. Nested ordered item
   2. Another nested item
2. Ordered second item
   - Mixed unordered child
   - Another child
3. Ordered third item

- Unordered parent
  - Nested unordered child
    - Third-level child

## Tasks and definitions

- [x] Parse YAML metadata
- [x] Render GFM tables
- [ ] Explore the remaining examples

Document compiler
: A service that transforms structured text into a portable document.

Incremental rendering
: Rebuilding output after the source changes.

---

## Tables and alignment

| Component | Purpose | Status | Coverage |
|:--|:--|--:|--:|
| CodeMirror | Source editing | Stable | 100% |
| Express | HTTP API | Stable | 100% |
| Pandoc | Structured conversion | Enabled | 100% |
| XeLaTeX | PDF typesetting | Enabled | 100% |
| PDF.js | Browser preview | Enabled | 100% |

Alignment is controlled with colons: left, center, and right.

## JavaScript with highlighting

```js
const documents = [
  { format: "markdown", pages: 18 },
  { format: "resume", pages: 2 },
];

async function compile(source, format = "markdown") {
  const response = await fetch("/api/compile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source, format, theme: "dark" }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.blob();
}
```

## Python with highlighting

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class CompileResult:
    pages: int
    elapsed_ms: float


def render(source: str, *, theme: str = "dark") -> CompileResult:
    """Render a document and report its page count."""
    assert source.strip(), "Source must not be empty"
    return CompileResult(pages=1, elapsed_ms=42.0)
```

# Mathematics and Raw LaTeX

## Inline and display mathematics

Inline expressions work inside prose: $E = mc^2$, $\alpha \in [0,1]$, and
$\mathbf{x}^\top\mathbf{W}$.

$$
\mathcal{L}(\theta) =
\underbrace{\frac{1}{N}\sum_{i=1}^{N}\ell_i(\theta)}_{\text{empirical risk}}
+ \lambda\lVert\theta\rVert_2^2
$$

$$
\begin{aligned}
\min_{x}\quad & \frac{1}{2}x^\top Qx + c^\top x \\
\text{s.t.}\quad & Ax \leq b,\qquad x \geq 0
\end{aligned}
$$

## Matrices and cases

$$
A = \begin{bmatrix}
1 & 0 & \cdots & 0 \\
0 & 1 & \cdots & 0 \\
\vdots & \vdots & \ddots & \vdots \\
a_{n1} & a_{n2} & \cdots & a_{nn}
\end{bmatrix}
\qquad
f(x)=
\begin{cases}
x^2, & x \geq 0,\\
-x, & x < 0.
\end{cases}
$$

A final equation can be referenced using raw LaTeX: $\Pr(X=k)=e^{-\lambda}\lambda^k/k!$.

## Beamer blocks via raw LaTeX

\begin{block}{Structured input}
Pandoc converts Markdown into a complete Beamer document.
\end{block}

\begin{exampleblock}{Composable output}
The same source can use headings, lists, code, mathematics, and images.
\end{exampleblock}

\begin{alertblock}{Compilation boundary}
Shell escape remains disabled; external commands are not executed by TeX.
\end{alertblock}

# Image Layouts

## Text left, image right

::: {.text-image}
**Two-column layout**

- Eight grid columns for text
- Eight grid columns for media
- A consistent 2 mm gutter

![Right-side image caption.](images/placeholder.png)
:::

## Image left, text right

::: {.image-text}
![Left-side image caption.](images/placeholder-alt.png)

**Reverse composition**

Use the same grid while placing the visual first. Captions remain attached to
the image rather than the surrounding paragraph.
:::

## Full-page image

::: {.full-image}
![Full-width image with a concise caption.](images/placeholder.png)
:::

## Two images

::: {.two-images}
![First image caption.](images/placeholder.png)

![Second image caption.](images/placeholder-alt.png)
:::

# Closing

## Source annotations

Footnote references can collect implementation details without interrupting the
main narrative.[^pandoc] They support **markup** and concise explanations.

[^pandoc]: Pandoc performs the structured conversion before XeLaTeX runs.

## Summary

- Metadata, headings, emphasis, links, and escapes
- Ordered, unordered, nested, task, and definition lists
- Tables, highlighted code, mathematics, and raw LaTeX
- Footnotes, blockquotes, horizontal rules, and four image layouts

**Next:** open the LaTeX and Resume examples for their complete documents.
