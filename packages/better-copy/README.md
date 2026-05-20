# pi-extension-better-copy

> Interactive line selector + smart text cleaning for copying assistant messages to clipboard.

## Features

- **Interactive selector** — browse and paint-select specific lines from the last assistant message
- **Smart cleaning** — merges terminal hard-wraps in prose while preserving code blocks, lists, and headings
- **Three copy modes** — interactive picker, full-message (cleaned), full-message (raw)
- **Keyboard shortcut** — `Ctrl+Shift+Y` for instant one-keystroke copy
- **Platform-aware clipboard** — `pbcopy` on macOS, OSC 52 escape sequence as fallback

## File Structure

```
pi-extension-better-copy/
├── package.json
├── extension/
│   ├── index.ts        # Command registration (/cc) + shortcut (Ctrl+Shift+Y)
│   ├── clean.ts        # Text cleaning state machine
│   └── selector.ts     # Interactive TUI line selector
└── skill/
    └── SKILL.md        # AI skill documentation
```

## Usage

### `/cc` — Interactive selector

Opens a full-screen line picker for the last assistant message. Navigate with arrow keys, select lines, confirm with Enter.

### `/cc all` — Copy full message (cleaned)

Copies the entire last assistant message after running it through the text cleaner. Hard-wrapped prose lines are joined; code blocks are preserved verbatim.

### `/cc raw` — Copy full message (raw)

Copies the entire last assistant message exactly as-is, with no cleaning.

### `Ctrl+Shift+Y` — Quick copy

Instantly copies the full last assistant message (cleaned), no UI interaction needed.

## Text Cleaning Pipeline (`clean.ts`)

The cleaner is a line-by-line state machine with two states:

| State | Behaviour |
|---|---|
| `Prose` | Accumulates continuation lines into a paragraph buffer; flushes on blank lines or structural elements |
| `Code` | Passes every line through verbatim until the closing fence |

**What gets merged** (hard-wrap removal):
- Consecutive non-blank prose lines that don't start a new structural element are joined with a space

**What is preserved as-is**:
- Fenced code blocks (``` or ~~~)
- Blank lines (paragraph breaks)
- Headings (`# …`)
- List items (`-`, `*`, `+`, `1.`)
- Blockquotes (`> …`)
- Table rows (`| … |`)
- Horizontal rules (`---`, `***`, `___`)
- Indented code (4+ spaces)

## Interactive Selector (`selector.ts`)

A custom TUI component rendered via `ctx.ui.custom()`:

**Viewport**: 20 lines, scrolls to keep cursor visible

**Keybindings**:

| Key | Action |
|---|---|
| `↑` / `↓` | Move cursor |
| `Space` | Select current line + enter paint mode |
| `↑` / `↓` (paint mode) | Move and auto-select (continuous range) |
| `a` | Select all lines |
| `Enter` | Confirm and copy selected lines (or cursor line if nothing selected) |
| `Esc` | Clear selection / exit paint mode; close if nothing selected |

**Visual indicators**:
- `▶` cursor + selected, `▸` cursor only, `│` selected only
- Accent color for cursor/selected, muted for unselected
- Footer: selected count, paint-mode label, scroll position

Selected lines are gathered in document order (not selection order) and joined with `\n`.

## Clipboard Strategy

1. **Primary**: spawn `pbcopy` (macOS) — reliable, supports arbitrary binary
2. **Fallback**: write an OSC 52 escape sequence to stdout — works in terminals that support it (e.g. iTerm2, kitty, tmux with `set-clipboard on`)

Reports byte count and mode (`cleaned` / `raw`) in a notification after copy.

## Platform Notes

- `pbcopy` is macOS-only. On Linux, consider wrapping `xclip` or `xsel` in the same slot.
- OSC 52 fallback requires terminal and/or multiplexer support — not universal.
- The extension currently has no Windows clipboard path.

## Design Decisions

- **Cleaning is opt-in** — `raw` mode is always available for exact output
- **Selection returns document order** — avoids confusion when paint-selecting spans non-contiguous lines
- **No notify during selector** — the TUI component owns the entire input loop; notifications would compete
- **Lazy `require("node:child_process")`** — avoids import cost at extension load time
