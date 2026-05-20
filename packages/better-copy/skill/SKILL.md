---
name: better-copy
description: "Clean assistant message formatting and copy to clipboard"
---

# better-copy

Cleans up assistant message formatting and copies the result to the system clipboard. Solves the problem of hard line breaks and extra whitespace introduced when copying from the terminal.

## Usage

| Action | Description |
|------|------|
| `/cc` | Open the line selector — browse the output and pick lines to copy |
| `/cc all` | Copy the last full message directly (formatting cleaned) |
| `/cc raw` | Copy the raw text directly (no cleaning) |
| `Ctrl+Shift+Y` | Quick-copy the last full message (formatting cleaned) |

## Line Selector Interaction

`/cc` opens the last message in a line-by-line selector:

- **↑↓** — move cursor line by line
- **space** — select the current line, entering range-select mode
- **hold space + ↑↓** — continuously select every line the cursor passes through
- **a** — select all
- **enter** — copy all selected lines
- **Esc** — clear selection if any; close if nothing is selected

## Cleaning Rules

Formatting is automatically cleaned on copy:
- Regular paragraphs: consecutive lines broken by terminal hard-wraps are merged into one line
- Code blocks (inside ``` fences): preserved exactly as-is
- Lists, headings, blockquotes, tables, horizontal rules: preserved as-is, not merged
- Blank lines (paragraph separators): preserved
