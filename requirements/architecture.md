# Pi Toolbox — Architecture

## Core Patterns

### Extension Structure

Every package in this monorepo follows the same structural convention:

```
packages/<name>/
  package.json         # npm package manifest with "pi" registration key
  extension/
    index.ts           # default export: (pi: ExtensionAPI) => void
    ...                # optional supporting modules
  skill/
    SKILL.md           # optional: Claude Code skill definition for the package
```

**`package.json`** declares the extension entry point via a `"pi"` key:

```json
{
  "pi": {
    "extensions": ["./extension"]
  }
}
```

Three of the four packages (`model-stats`, `better-exit-quit`, `read-claude-md`) use only the `extensions` array. `better-copy` additionally registers a skill:

```json
{
  "pi": {
    "extensions": ["./extension"],
    "skills": ["./skill"]
  }
}
```

**`extension/index.ts`** is the sole entry point for pi's extension loader. Each file exports a single default function that receives the pi `ExtensionAPI` object and registers hooks, commands, and shortcuts against it. All local state (variables, listeners, caches) is captured in the function's closure — no classes, no module-level state (except the process-level singleton listener in `model-stats`).

**Supporting modules** are internal to each package with no cross-package imports:

| Package | Supporting Modules | Purpose |
|---|---|---|
| model-stats | `store.ts`, `format.ts` | Disk persistence (JSONL + totals cache); display formatting |
| better-copy | `clean.ts`, `selector.ts` | Markdown-aware text cleaning; interactive line picker UI |
| better-exit-quit | _(none)_ | Single-file, 12-line extension |
| read-claude-md | _(none)_ | Single-file, self-contained discovery logic |

### Complete Independence (No Cross-Imports)

The four extensions are deliberately isolated from one another:

- **No package depends on another package.** There are no `import` statements that reference a sibling package.
- **No shared library.** There is no `packages/shared/` or common utility package. Each extension duplicates or self-contains whatever helpers it needs.
- **No runtime coupling.** If one extension fails to load, the other three continue operating unaffected.
- **Installation is permissive.** The `install.sh` script installs all four, but users can comment out individual `install_pkg` lines to install a subset.

This design makes each extension independently testable, removable, and understandable.

### Hook Patterns

The extensions collectively use the following pi lifecycle hooks:

| Hook | Used By | Purpose |
|---|---|---|
| `session_start` | model-stats, read-claude-md | Initialise state, discover files, register footer |
| `input` | better-exit-quit | Intercept "exit"/"quit" before LLM |
| `before_agent_start` | read-claude-md | Inject CLAUDE.md content as conversation message |
| `model_select` | model-stats | Track model changes in footer |
| `thinking_level_select` | model-stats | Track thinking level in footer |
| `agent_start` | model-stats | Track lifecycle phase for source attribution |
| `agent_end` | model-stats | Reload totals, reset phase tracking |
| `turn_start` | model-stats | Record turn index for per-turn stats |
| `session_before_compact` | model-stats | Tag following usage as "compaction" |
| `session_compact` | model-stats | Reset compaction phase marker |
| `session_before_tree` | model-stats | Tag following usage as "branch_summary" |
| `session_tree` | model-stats | Reset branch summary phase marker |
| `message_end` | model-stats | Poll context usage after each agent message |
| `session_shutdown` | model-stats | Unsubscribe the usage listener |

Key pattern: hooks are used for **state initialisation** (`session_start`), **lifecycle tracking** (model-stats phase markers), **input interception** (better-exit-quit), and **content injection** (read-claude-md). No extension uses hooks for cleanup beyond model-stats' `session_shutdown` — the extensions are stateless enough that process exit handles cleanup naturally.

### Command and Shortcut Registration

| Extension | Commands | Shortcuts |
|---|---|---|
| model-stats | `/stats` (7 subcommands) | — |
| better-copy | `/cc` (all, raw, interactive) | `Ctrl+Shift+Y` |
| better-exit-quit | — | — |
| read-claude-md | `/claude-md` | — |

Commands are registered via `pi.registerCommand()` with a `description` for help text. `better-copy` additionally implements `getArgumentCompletions()` on its `/cc` command for argument autocomplete.

Shortcuts are registered via `pi.registerShortcut()` with a key binding string (e.g., `"ctrl+shift+y"`) and a handler that receives `ExtensionContext`.

---

## Interface Contracts

### Extension to pi (ExtensionAPI)

Every extension depends on the `ExtensionAPI` type from `@earendil-works/pi-coding-agent`. The contract surface is:

```typescript
interface ExtensionAPI {
  on(event: string, handler: (event: Event, ctx: ExtensionContext) => void): void;
  registerCommand(name: string, opts: CommandOptions): void;
  registerShortcut(key: string, opts: ShortcutOptions): void;
}
```

The `ExtensionContext` provides:
- `ctx.cwd` — current working directory
- `ctx.hasUI` — whether the session has an interactive terminal
- `ctx.sessionManager` — access to conversation branch and session metadata
- `ctx.ui` — `notify()`, `setFooter()`, `custom()` for TUI interactions
- `ctx.model` / `ctx.modelRegistry` — model metadata
- `ctx.getContextUsage()` — context window fill percentage
- `ctx.shutdown()` — graceful session termination

### model-stats to pi-ai (usage listener)

model-stats depends on `@earendil-works/pi-ai` for the `addUsageListener` function:

```typescript
declare function addUsageListener(
  callback: (message: UsageMessage, model?: ModelInfo, label?: string) => void
): () => void;
```

The returned function unsubscribes the listener. model-stats registers this listener exactly once per process (see Key Decisions below).

### better-copy to system clipboard

better-copy implements a two-tier clipboard fallback chain:

1. **pbcopy (macOS)** — spawns `pbcopy` as a child process and pipes text to its stdin.
2. **OSC 52 (cross-platform terminal escape)** — writes `\x1b]52;c;<base64>\x07` to stdout, which terminals that support the Operating System Command 52 sequence interpret as a clipboard write.

There is no Windows-specific clipboard integration (no `clip.exe` or PowerShell `Set-Clipboard`). The OSC 52 fallback works on Windows terminals that support it (e.g., Windows Terminal with `terminal.integrated.copyOnSelection`).

### better-exit-quit to input stream

better-exit-quit hooks the `input` event and returns `{ action: "handled" }` to prevent the message from reaching the LLM. This is pi's standard input interception pattern — returning `"handled"` from an input hook signals to pi that the event has been consumed.

### read-claude-md to filesystem

read-claude-md reads CLAUDE.md files using `fs.readFileSync` and `fs.readdirSync`. The filesystem contract is purely one-way (read-only). No files are written.

---

## Glossary

| Term | Definition |
|---|---|
| **usage listener** | A callback registered via `addUsageListener` that fires after every LLM API call with token counts, cost, and model info. model-stats uses this to capture all LLM activity in the process. |
| **footer rendering** | The mechanism by which an extension provides a custom two-line footer at the bottom of pi's TUI. Set via `ctx.ui.setFooter()` with `{ render(width, theme): string[], invalidate(): void }`. model-stats is the only extension that uses this. |
| **OSC 52** | Operating System Command 52 (`\x1b]52;c;<base64>…\x07`), a terminal escape sequence that instructs the terminal emulator to write the decoded content to the system clipboard. Used by better-copy as a fallback when `pbcopy` is unavailable. |
| **CLAUDE.md discovery cascade** | The priority-ordered file search algorithm in read-claude-md: global rules (`~/.claude/CLAUDE.md` + `~/.claude/rules/*.md`) are loaded first, then project-level files (ancestor-directory-first from filesystem root down to cwd, each checking both `CLAUDE.md` and `.claude/CLAUDE.md` plus `.claude/rules/`), then local overrides (`CLAUDE.local.md` at each directory level). Later entries take precedence (CSS-like cascade). |
| **lifecycle phase tracking** | model-stats' fallback mechanism for source attribution. When an LLM call's `label` parameter is absent, the extension infers the source from the current lifecycle phase (e.g., `"agent"` during agent turns, `"compaction"` during compaction). This prevents "unknown" source records. |
| **paint mode / line selector** | better-copy's interactive UI mode where pressing Space marks the current line and enters a range-select mode. Subsequent arrow-key movements extend the selection, and pressing Enter copies all selected lines in document order. |

---

## Key Decisions

### Why the four utilities are bundled together

Each extension is small, single-purpose, and independently useful. They are bundled into one repository because:

1. **Shared install surface.** All four are installed into `~/.pi/agent/extensions/` via the same `install.sh` script. Bundling reduces the user's install friction to one command.
2. **Shared maintenance context.** They target the same host application (pi) with the same TypeScript types (`@earendil-works/pi-coding-agent`), the same build and packaging conventions, and the same release cadence.
3. **No shared runtime code.** Despite being in one repo, they remain fully independent — no cross-imports, no shared libraries, no coupling. Users can install a subset by commenting out install lines.
4. **Versioning simplicity.** One repo, one version number, one changelog. Breaking changes in one extension do not affect the others.

### Why model-stats uses a process-level singleton listener

The `addUsageListener` function from `@earendil-works/pi-ai` fires on every LLM API call within the current Node.js process. pi's sub-agent architecture means multiple extension instances can coexist in the same process (one per sub-agent session). Without a singleton guard:

- Each extension instance would register its own listener.
- Every LLM call would fire N callbacks (one per active instance).
- Each callback would append a record to `usage.jsonl`, multiplying records by the number of active sub-agents.
- The in-memory totals would diverge since each instance maintains separate counters.

The fix (lines 19 and 218-263 of `model-stats/extension/index.ts`) uses a module-level variable `_processUsageListener` that is set once and reused by all instances. Only the first extension instance to call `session_start` with `hasUI` triggers the registration; subsequent instances skip it. On `session_shutdown`, the singleton is cleared, allowing re-registration on the next top-level session.

This is the only piece of shared state across extension instances in the entire toolbox.

### Why read-claude-md uses conversation messages (not system prompt) for injection

read-claude-md injects CLAUDE.md content via a conversation message with `{ customType: "claude-md-context", display: false }` (returned from the `before_agent_start` hook), rather than modifying the system prompt. The rationale:

1. **Prompt cache stability.** Anthropic's prompt caching keys on the system prompt content. If the system prompt changed between turns (e.g., because a different CLAUDE.md was found in a different working directory), the cache would miss on every turn. By injecting as a conversation message, the system prompt remains constant and the cache persists.
2. **Sub-agent isolation.** Sub-agents operate in different directories with potentially different CLAUDE.md files. If the content were in the system prompt, switching between main agent and sub-agent would require system prompt reconstruction. Conversation messages are ephemeral per agent loop.
3. **No token waste for sub-agents.** The `before_agent_start` hook checks `ctx.hasUI` and skips injection for sub-agents entirely, saving tokens and avoiding cache fragmentation from sub-agent-specific prompt content.

### Why better-exit-quit uses exact matching

The extension compares `event.text.trim().toLowerCase()` against a `Set(["exit", "quit"])`. This is deliberately strict:

- **No prefix matching.** `"exit now"` or `"quit please"` do not trigger shutdown, avoiding false positives when the user is asking about exit/quit in conversation.
- **Trim + lowercase.** Catches accidental whitespace and capitalization variations without being overly broad.
- **Return `{ action: "handled" }`** prevents the matched message from reaching the LLM, mirroring the experience of typing `exit` in a shell.

### Why there is no Windows clipboard path in better-copy

The extension implements only `pbcopy` (macOS) and OSC 52 (cross-platform terminal escape). Windows-native clipboard paths (`clip.exe`, `Set-Clipboard`) are omitted because pi's primary TUI runs on Unix-like platforms and Windows Terminal's OSC 52 support covers the most common Windows use case.

---

## Architecture Refresh Result

- **status**: created
- **sections_added**: Core Patterns, Interface Contracts, Glossary, Key Decisions
- **ambiguities**: none
