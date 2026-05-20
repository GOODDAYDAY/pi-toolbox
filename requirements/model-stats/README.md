# Model Stats

> Global token and cost statistics for the pi coding agent — live usage tracking via a persistent two-line footer and a rich set of query commands.

## Domain Description

The Model Stats extension continuously tracks every LLM API call made by the pi coding agent process. It captures token counts (input, output, cache reads, cache writes), monetary cost, the model used, and the source of the call (main agent turn, compaction, branch summary, sub-agent). All data is persisted to disk in two files: an append-only detail log (`usage.jsonl`) and a fast-read totals cache (`totals.json`).

A two-line footer renders live counters at the bottom of the terminal — path, git branch, session name, token/cost totals for the session/today/all time on line 1; input/output/cache token breakdown, context percentage with color warnings, and active model info on line 2. The footer performs zero file I/O; all counters are updated incrementally in memory as LLM calls arrive.

Seven `/stats` subcommands let the user query usage by directory, model, time range, source type, and per-turn cost — all with formatted tables and ASCII bar charts.

## User Stories

---

### US-01: Live Footer Display

**Actor:** User

**Description:** The user wants to see real-time token and cost usage without typing any commands.

**Acceptance Criteria:**

- Given the extension is active and a session is running, when the session starts, then the terminal displays a two-line footer.
- Given the footer is visible, when the terminal width is sufficient, then line 1 shows the current directory (with home abbreviated as `~`), git branch in parentheses, and session name — followed by session token/cost/request count, today's token/cost/request count, and all-time token/cost/request count.
- Given the footer is visible, when the terminal width is insufficient to show the full path, then the directory string is truncated with an ellipsis.
- Given the footer is visible, when the current session has recorded LLM calls, then line 2 shows input tokens, output tokens, cache read tokens, cache write tokens, session cost, context usage percentage with context window, and the active model name.
- Given the context usage exceeds 90%, when the footer renders, then the context percentage is displayed in a high-visibility color.
- Given the context usage exceeds 70% but is at or below 90%, when the footer renders, then the context percentage is displayed in a warning color.
- Given the model supports reasoning, when the footer renders, then the thinking level (or "thinking off") is shown next to the model name.

---

### US-02: View Global Statistics

**Actor:** User

**Description:** The user wants to view all-time aggregated usage across every session.

**Acceptance Criteria:**

- Given the extension has recorded usage data, when the user runs the `/stats` command with no arguments, then the system displays total request count, total input tokens, total output tokens, total cache read tokens, total cache write tokens, total combined tokens, and total cost.
- Given global statistics are displayed, when records exist, then the output includes a breakdown by source (e.g., agent, compaction, branch summary), each with token count, cost, percentage of total cost, and request count, sorted by cost descending.
- Given global statistics are displayed, when records exist, then the output includes a breakdown by model, each with token count, cost, and request count, sorted by cost descending.
- Given global statistics are displayed, when records exist, then the output includes a breakdown by directory, each with token count, cost, and request count, sorted by cost descending.

---

### US-03: View Current Session Statistics

**Actor:** User

**Description:** The user wants to view usage limited to the currently active session.

**Acceptance Criteria:**

- Given there is an active session, when the user runs `/stats session`, then the system displays the same summary block and breakdowns as global stats, but filtered to the current session ID.
- Given there is no active session ID, when the user runs `/stats session`, then the system displays an error message.

---

### US-04: Filter by Time Range

**Actor:** User

**Description:** The user wants to analyze usage for a specific time period.

**Acceptance Criteria:**

- Given the extension has recorded usage across multiple time periods, when the user runs `/stats time today`, then the system displays statistics for records from the start of the current calendar day onward.
- Given the extension has recorded usage, when the user runs `/stats time week`, then the system displays statistics for the last 7 days.
- Given the extension has recorded usage, when the user runs `/stats time month`, then the system displays statistics for the last 30 days.
- Given the extension has recorded usage, when the user runs `/stats time YYYY-MM-DD..YYYY-MM-DD`, then the system displays statistics for records within that custom date range (inclusive of the end date).
- Given a time filter is applied, when results are displayed, then the output includes a summary block plus breakdowns by model and by directory.
- Given an unrecognized time argument, when the user runs `/stats time <invalid>`, then the system displays a usage hint message.

---

### US-05: Filter by Model

**Actor:** User

**Description:** The user wants to compare usage across different models or drill into a specific model.

**Acceptance Criteria:**

- Given usage data exists for multiple models, when the user runs `/stats model` without a model ID, then the system displays a table of all models sorted by cost, each with token count, cost, and request count.
- Given usage data exists for a specific model, when the user runs `/stats model <id>`, then the system displays a summary block showing total tokens, cost, and request count for that model.

---

### US-06: Filter by Directory

**Actor:** User

**Description:** The user wants to see usage for projects under a specific directory.

**Acceptance Criteria:**

- Given usage data exists across multiple directories, when the user runs `/stats dir` without a path, then the system displays statistics for records whose working directory starts with the current directory.
- Given usage data exists for a specific path, when the user runs `/stats dir <path>`, then the system displays statistics for records whose working directory starts with the specified path, along with a breakdown by model.
- Given the path filter matches no records, when the user runs `/stats dir <path>`, then the system displays a summary block with zero values.

---

### US-07: Source Breakdown with Bar Chart

**Actor:** User

**Description:** The user wants to see a visual breakdown of usage by source type.

**Acceptance Criteria:**

- Given the extension has recorded usage from multiple source types, when the user runs `/stats source`, then the system displays a global source breakdown showing total tokens, cost, and request count, followed by a per-source section for each source type.
- Given the source breakdown is displayed, when records exist, then each source section includes a 20-character ASCII bar chart proportional to its percentage of total cost, along with the percentage, token count, cost, request count, and per-source input/output/cache token breakdown.
- Given the user wants the breakdown for the current session only, when the user runs `/stats source session`, then the same report is shown filtered to the active session.

---

### US-08: Per-Turn Cost Visualization

**Actor:** User

**Description:** The user wants to see how costs are distributed across individual turns in the current session.

**Acceptance Criteria:**

- Given the current session has multiple turns with LLM calls, when the user runs `/stats turns`, then the system displays a per-turn cost bar chart with each turn's index, a 20-character ASCII bar proportional to its cost, token count, cost, and request count.
- Given the chart is displayed, when records exist, then the turns are sorted by turn index ascending.
- Given the chart is displayed, when non-turn calls exist (e.g., compaction, branch summaries), then they are aggregated into a separate section at the bottom of the report.
- Given no turn data exists for the current session, when the user runs `/stats turns`, then the system displays a warning message.

---

### US-09: Automatic Tracking of All LLM Calls

**Actor:** User

**Description:** The user wants every LLM API call in the process to be automatically recorded without manual intervention.

**Acceptance Criteria:**

- Given the extension is active, when any LLM call occurs in the main agent session, then a record is created containing the timestamp, session ID, working directory, model, provider, source type, turn index (if applicable), token counts, and cost.
- Given the extension is active, when a compaction call occurs, then the record's source is set to "compaction" and the turn index is null.
- Given the extension is active, when a branch summary call occurs, then the record's source is set to "branch_summary" and the turn index is null.
- Given the extension is active, when a sub-agent call occurs in the same process, then a record is created and attributed to the current session.
- Given the extension is active, when an LLM call provides an explicit source label, then that label takes priority over the automatically inferred phase.
- Given multiple extension instances exist in the same process (sub-agents), only one global usage listener is registered so that each LLM call is recorded exactly once.

---

### US-10: Persistent Usage Data

**Actor:** User

**Description:** The user wants usage data to survive across restarts and sessions.

**Acceptance Criteria:**

- Given the extension is active, when an LLM call is recorded, then the record is appended to a detail file on disk.
- Given a detail file exists, when the system starts a new session, then the in-memory session counters start at zero but the all-time totals are loaded from the persisted totals cache.
- Given a detail file exists across multiple sessions, when the user queries statistics with `/stats`, then the results include records from all past sessions.
- Given the extension is active, when an agent session ends, then the all-time totals are reloaded from the persisted cache to reflect any records written by parallel sub-agents.

---

### US-11: Data Consistency Recovery

**Actor:** User

**Description:** The user wants the statistics to remain correct even if the totals cache becomes out of sync with the detail log.

**Acceptance Criteria:**

- Given the totals cache is out of sync with the detail file (fewer or more records than expected), when the system starts a new session, then the totals cache is automatically rebuilt from the detail file.
- Given the totals cache is out of sync, when an agent session ends, then the totals cache is rebuilt again.
- Given the detail file contains corrupted or partial lines, when totals are rebuilt, then those lines are silently skipped and the totals are computed from the remaining valid records.
- Given the detail file does not exist, when the system starts, then the totals are initialized to zero.

---

### US-12: Model Selection Tracking

**Actor:** User

**Description:** The user wants the footer to update when the active model changes.

**Acceptance Criteria:**

- Given a session is running, when the user or system selects a different model, then the footer updates to show the new model ID, provider, and whether reasoning is enabled.
- Given a session is running, when the thinking level is changed, then the footer updates to show the new thinking level (or "thinking off") next to the model name.

---

### US-13: Context Usage Tracking After Each Message

**Actor:** User

**Description:** The user wants the footer to show the current context usage after every agent message.

**Acceptance Criteria:**

- Given a session is running, when an agent message completes, then the context usage percentage and context window in the footer are updated from the latest context state.
