# pi-extension-model-stats

> Global token and cost statistics — persistent usage tracking with a live footer and rich query commands.

## Features

- **Live 2-line footer**: session path, git branch, token breakdown, costs, context usage %, model name
- **Persistent storage**: append-only `usage.jsonl` + fast-read `totals.json`
- **Per-source labeling**: distinguishes main agent turns, compaction, branch summaries, sub-agent calls
- **`/stats` command** with 7 sub-commands for time, model, directory, source, and per-turn breakdowns
- **Bar chart visualization** for source and per-turn cost reports
- Zero I/O on footer render — all counters are kept in memory and updated incrementally

## File Structure

```
pi-extension-model-stats/
├── package.json
└── extension/
    ├── index.ts      # Extension entry — hooks, footer, /stats command
    ├── store.ts      # Persistence layer (JSONL + totals)
    └── format.ts     # Formatting utilities (tokens, costs, bar charts)
```

## Footer Layout

The footer renders two lines, width-responsive:

**Line 1** — location and totals:
```
~/self/my-project (main) • session-name        session 42.3K $0.12 5r | total 1.2M $3.45 89r
```
- Left: `cwd (git-branch) • session-name` (truncated with `...` if too narrow)
- Right: `session <tokens> <cost> <requests>r | total <tokens> <cost> <requests>r`

**Line 2** — token breakdown and model:
```
↑12.1K ↓8.3K R21.5K W1.2K $0.12 45.3%/200K (auto)        claude-sonnet-4-5 • medium
```
- Left: `↑input ↓output R-cacheRead W-cacheWrite $cost context%/window (auto)`
- Right: model ID, optional provider (when multiple providers), thinking level if applicable
- Context % color-coded: red > 90%, yellow > 70%, white otherwise

## Storage

Files live in `~/.pi/agent/stats/` (or `$PI_CODING_AGENT_DIR/stats/`):

| File | Format | Purpose |
|---|---|---|
| `usage.jsonl` | Append-only, one JSON record per line | Full detail for queries |
| `totals.json` | Single JSON object | Fast footer reads (no full file scan) |

### `UsageRecord` schema

```ts
{
  timestamp: number,          // Unix ms
  sessionId: string,
  cwd: string,
  model: string,
  provider: string,
  source?: string,            // "agent" | "compaction" | "branch_summary" | "subagent" | ...
  turnIndex?: number | null,  // null for non-turn calls (compaction, branch summary)
  inputTokens: number,
  outputTokens: number,
  cacheReadTokens: number,
  cacheWriteTokens: number,
  cost: number,
  estimated?: boolean,
}
```

### `UsageTotals` schema

```ts
{
  totalInputTokens: number,
  totalOutputTokens: number,
  totalCacheReadTokens: number,
  totalCacheWriteTokens: number,
  totalCost: number,
  recordCount: number,         // Must equal line count of usage.jsonl
}
```

### Consistency guarantee

`loadTotalsConsistent()` compares `totals.recordCount` against the actual line count of `usage.jsonl`. If they differ (version upgrade, write failure, manual edit), it rebuilds `totals.json` from scratch. This runs once on `session_start` and once on `agent_end`.

## Event Hooks

| Hook | Action |
|---|---|
| `session_start` | Load totals + session records, resolve git branch, set footer |
| `model_select` | Update `modelId`, `modelProvider`, `modelReasoning` |
| `thinking_level_select` | Update `thinkingLevel` |
| `agent_start` | Set `currentPhase = "agent"` |
| `turn_start` | Set `currentTurnIndex` |
| `session_before_compact` | Set `currentPhase = "compaction"` |
| `session_compact` | Clear `currentPhase` |
| `session_before_tree` | Set `currentPhase = "branch_summary"` |
| `session_tree` | Clear `currentPhase` |
| `message_end` | Update `contextPercent` + `contextWindow` |
| `agent_end` | Clear phase/turn, reload global totals from disk |
| `session_shutdown` | Unsubscribe usage listener |

## Unified Usage Collection

`addUsageListener(fn)` from `@earendil-works/pi-ai` fires for **every** LLM call in the process — main agent turns, compaction, branch summaries, sub-agent calls. The callback receives `(message, model, label?)`.

Source resolution priority: `label` (explicit) → `currentPhase` (lifecycle inference) → `"unknown"`

This single hook ensures no usage escapes tracking regardless of call site.

## `/stats` Command

### `/stats` — Global totals

```
--- Global Statistics ---
  Requests:     89
  Input:        234.5K
  Output:       89.2K
  Cache Read:   876.3K
  Cache Write:  45.1K
  Total Tokens: 1.2M
  Cost:         $3.45

By source:
  agent             987.4K     $3.12   89.9%   (67r)
  compaction        123.4K     $0.28    8.0%   (12r)
  branch_summary     89.2K     $0.05    2.1%   (10r)

By model:
  claude-sonnet-4-5              1.1M     $3.23  (78 reqs)
  claude-haiku-4-5             123.4K     $0.22  (11 reqs)
```

### `/stats session` — Current session only

Same format filtered to the active session ID.

### `/stats source [session]` — Source breakdown with bar chart

```
  Total    1.2M tokens     $3.45  89 reqs
           ↑234.5K  ↓89.2K  R876.3K  W45.1K
  ────────────────────────────────────────────────────────────

  agent          ████████████████░░░░   89.9%     1.1M      $3.23  67r
                 ↑210.1K  ↓82.3K  R800.0K  W40.1K

  compaction     ███░░░░░░░░░░░░░░░░░░    8.0%  123.4K     $0.28  12r
                 ↑15.2K  ↓4.1K  R100.0K  W4.1K
```

### `/stats dir [path]` — Filter by directory

Statistics for sessions run under a specific directory (prefix match on `cwd`). Defaults to current directory.

### `/stats model [id]` — Filter by model

With `id`: detailed stats for that model. Without `id`: table of all models sorted by cost.

### `/stats time <range>` — Time range filter

```
/stats time today
/stats time week
/stats time month
/stats time 2026-05-01..2026-05-18
```

### `/stats turns` — Per-turn cost visualization

```
--- Per-Turn Cost (session abc123...) ---

  T  0 ████████████████░░░░     42.3K    $0.08  2r  [agent]
  T  1 ████████░░░░░░░░░░░░     21.1K    $0.04  1r  [agent]
  T  2 ████████████████████     89.2K    $0.18  3r  [agent]

  (non-turn)                   123.4K    $0.28  12r  [compaction,branch_summary]
```

Bar width proportional to max turn cost. Non-turn calls (compaction, branch summary) reported separately at the bottom.

## Design Decisions

- **In-memory counters for footer** — `renderFooter()` performs zero file I/O; all data was captured during LLM events. This keeps the footer rendering instant regardless of file size.
- **Two-file storage** — `usage.jsonl` grows unboundedly but is only read on explicit `/stats` queries; `totals.json` is tiny and fast for the footer.
- **`addUsageListener` over hooks** — the pi hook system only fires for the main agent session's LLM calls. `addUsageListener` is a process-level subscription that catches all LLM activity including compaction and sub-agents.
- **Source inference from phase** — eliminates "unknown" source records even when the call site doesn't pass an explicit label.
