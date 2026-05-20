# pi-toolbox

**Utility extension pack for [pi](https://github.com/earendil-works/pi).**
Token usage stats, smart clipboard, quick exit, and CLAUDE.md discovery — four independent extensions, one install.

---

## What's Inside

### 1. model-stats — Live Token & Cost Tracking

A real-time token usage monitor embedded in pi's TUI footer. Know exactly what you're spending at all times.

**Features:**
- **Live footer**: Session / Today / All-time token counts and cost, updated on every LLM call
- **Context monitoring**: Context window fill percentage with automatic warning coloring (>70% yellow, >90% red)
- **Model info**: Current model name, provider, thinking level, and subscription status
- **Source attribution**: Breaks down usage by source — agent turns, compaction, branch summaries
- **`/stats` command**: Full query interface with 7 sub-commands:
  - `/stats` — global totals
  - `/stats session` — current session breakdown
  - `/stats source` — per-source bar chart with percentages
  - `/stats turns` — per-turn cost bar chart
  - `/stats dir [path]` — by working directory
  - `/stats model [id]` — by model
  - `/stats time today|week|month|YYYY-MM-DD..YYYY-MM-DD`
- **Persistent storage**: All usage records saved to `~/.pi/agent/stats/usage.jsonl` (append-only) with a `totals.json` consistency checkpoint
- **Process-safe**: Singleton listener pattern prevents duplicate counting across sub-agent sessions

**How it works:** Subscribes to pi's global usage listener (`addUsageListener` from `@earendil-works/pi-ai`). Every LLM call — agent turns, compactions, branch summaries — fires a callback that updates in-memory totals and persists to disk. The TUI footer renders from memory (zero I/O on render). The `/stats` command reads the full record file on demand.

### 2. better-copy — Interactive Copy with Cleaning

Copy assistant responses to your system clipboard — interactively or in one keystroke.

**Features:**
- `/cc` — interactive block selector: scroll through the last assistant response with j/k, select lines with space, confirm with enter
- `/cc all` — copy the entire last response (cleaned formatting)
- `/cc raw` — copy raw text without cleaning
- `Ctrl+Shift+Y` — quick copy entire last response (cleaned)
- Fallback chain: `pbcopy` (macOS) → OSC 52 terminal escape (cross-platform)
- Text cleaning: strips markdown artifacts, normalizes whitespace

### 3. better-exit-quit — Type to Exit

Type `exit` or `quit` and press enter. That's it. No `/quit`, no `Ctrl+D`, no menu. Just type the word.

One hook, 12 lines of logic. Zero configuration.

### 4. read-claude-md — CLAUDE.md Discovery & Injection

Automatically discovers and loads CLAUDE.md instruction files so pi follows your project and personal conventions.

**Features:**
- **Three-tier discovery**: Global (`~/.claude/CLAUDE.md` + `~/.claude/rules/*.md`), Project (CLAUDE.md and `.claude/CLAUDE.md` from cwd upward to root), Local (`CLAUDE.local.md`)
- **Cascade priority**: Ancestor directories processed first, nearest wins — like CSS
- **Smart injection**: Uses a conversation message instead of system prompt modification, preserving Anthropic prompt cache stability across turns
- **Sub-agent awareness**: Only injects in interactive sessions (`hasUI`); sub-agents skip injection to avoid token waste and cache fragmentation
- **`/claude-md` command**: Shows all discovered files and their scope (global / project / local)

---

## Installation

```bash
git clone https://github.com/GOODDAYDAY/pi-toolbox.git
cd pi-toolbox
bash install.sh
```

The installer symlinks each extension package into `~/.pi/agent/extensions/`. Restart pi or run `/reload`.

To install only specific extensions, comment out the unwanted `install_pkg` lines in `install.sh`.

## Usage

All extensions activate automatically after installation.

| Extension | How to Use |
|---|---|
| **model-stats** | Footer appears automatically. Type `/stats` for detailed queries. |
| **better-copy** | `/cc` for interactive copy, `Ctrl+Shift+Y` for quick copy. |
| **better-exit-quit** | Type `exit` or `quit` at the prompt. |
| **read-claude-md** | Automatic on session start. Type `/claude-md` to see loaded files. |

## Package Structure

```
pi-toolbox/
├── packages/
│   ├── model-stats/          # Live token/cost footer + /stats command
│   ├── better-copy/          # Interactive clipboard copy with cleaning
│   ├── better-exit-quit/     # Type "exit" or "quit" to leave
│   └── read-claude-md/       # CLAUDE.md auto-discovery and injection
├── install.sh
├── README.md
├── README_zh.md
└── LICENSE
```

## Requirements

- **pi** (https://github.com/earendil-works/pi) v0.74.1 or later — `model-stats` requires the usage listener API (`addUsageListener` from `@earendil-works/pi-ai`)

## License

MIT — see [LICENSE](LICENSE).
