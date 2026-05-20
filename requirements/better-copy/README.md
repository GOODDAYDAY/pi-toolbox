# Better Copy — Interactive Clipboard with Smart Text Cleaning

Copies assistant messages to the system clipboard. Provides an interactive line-by-line selector for granular selection, a smart text cleaner that merges terminal hard-wraps while preserving code blocks and structured content, and a keyboard shortcut for instant copy.

## User Stories

### US-01: Copy entire last assistant message with cleaned formatting

**Actor**: User

**Scenario**: The user has received a long assistant response with terminal-wrapped prose and wants to copy it somewhere else without ugly line breaks.

- **Given** the conversation contains at least one assistant response
- **When** the user triggers the full-message copy command
- **Then** the entire last assistant message is cleaned of terminal hard-wraps and copied to the system clipboard
- **And** a notification shows the character count

### US-02: Copy entire last assistant message as raw text

**Actor**: User

**Scenario**: The user needs the exact, unmodified output of the assistant — for example, to diff against another piece of text.

- **Given** the conversation contains at least one assistant response
- **When** the user triggers the raw copy command
- **Then** the entire last assistant message is copied verbatim to the system clipboard with no formatting changes
- **And** a notification shows the character count

### US-03: Interactively select specific lines to copy

**Actor**: User

**Scenario**: The assistant produced a long response containing multiple code blocks, explanations, and lists, but the user only needs a specific portion.

- **Given** the conversation contains at least one assistant response
- **When** the user opens the interactive line selector
- **Then** the last assistant message is displayed as a scrollable, 20-line viewport with cursor navigation
- **And** the user can move the cursor line by line with arrow keys
- **And** the user can select individual lines with the space bar, entering a paint-select mode
- **And** while in paint mode, moving the cursor automatically selects every line passed through
- **And** the user can select all lines at once
- **And** pressing Enter confirms the selection, cleaning the text and copying it to the clipboard
- **And** if no lines are explicitly selected, pressing Enter copies only the current cursor line
- **And** pressing Escape clears any active selection; pressing Escape again with no selection closes the selector without copying
- **And** selected lines are always gathered in document order regardless of the order they were painted

### US-04: Quick-copy last message via keyboard shortcut

**Actor**: User

**Scenario**: The user wants to copy the assistant's last response with one keystroke for fast workflows.

- **Given** the conversation contains at least one assistant response
- **When** the user presses the configured keyboard shortcut
- **Then** the entire last assistant message is cleaned of terminal hard-wraps and copied to the system clipboard instantly
- **And** a notification shows the character count

### US-05: Smart prose merging with structure preservation

**Actor**: User

**Scenario**: The assistant message contains a mix of prose, code, lists, and headings. After cleaning, the user expects prose to be rejoined but everything else to remain intact.

- **Given** an assistant message containing paragraphs that were broken by terminal hard-wrapping
- **When** the text is cleaned for clipboard
- **Then** consecutive prose-only lines are joined into single lines with a space separator
- **And** fenced code blocks (delimited by ``` or ~~~) are left completely untouched
- **And** blank lines that separate paragraphs are preserved
- **And** headings, list items, blockquotes, table rows, horizontal rules, and indented code blocks are each emitted as-is, never merged into an adjacent prose line

### US-06: Clipboard via system command or terminal fallback

**Actor**: User

**Scenario**: The user runs the tool on macOS (with pbcopy) or on another platform that supports OSC 52 in the terminal.

- **Given** the system has pbcopy available (macOS)
- **When** any copy operation completes
- **Then** the clipboard is set via pbcopy
- **Given** the system does not have pbcopy but the terminal supports OSC 52
- **When** any copy operation completes
- **Then** the clipboard is set by emitting an OSC 52 escape sequence to standard output
- **Given** neither pbcopy nor OSC 52 are available
- **When** any copy operation completes
- **Then** a failure notification is shown

### US-07: No-op when no assistant message exists

**Actor**: User

**Scenario**: The user triggers a copy command but the session has no assistant output yet (e.g., just started a new conversation).

- **Given** the conversation has no assistant response yet
- **When** the user triggers any copy command or keyboard shortcut
- **Then** a warning notification is displayed indicating there is nothing to copy

## Domain Refresh Result

- **domain**: better-copy
- **status**: created
- **stories_added**: US-01, US-02, US-03, US-04, US-05, US-06, US-07
- **ambiguities**:
  - The selector's paint-mode exit behavior: pressing any unrecognized key (not just Escape) exits paint mode. This is a side effect of the catch-all branch in the input handler. It may surprise users who press unrelated keys while selecting.
  - The selector displays a 20-line viewport with no configuration surface — the viewport height is hardcoded with no option to resize.
  - Clipboard support is macOS-first (pbcopy). The OSC 52 fallback works on some terminals but is not guaranteed. There is no Windows-specific clipboard path (no clip.exe or PowerShell-based strategy).
  - The "hold space + arrows" label in the skill docs is a simplification — the actual code uses a toggle model: Space enters paint mode, then subsequent arrow movements auto-select. Users do not need to hold space continuously.
