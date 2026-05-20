import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { addUsageListener } from "@earendil-works/pi-ai";
import { truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import {
  appendRecord,
  emptyTotals,
  loadTotalsConsistent,
  queryRecords,
  summarize,
  type QueryFilter,
  type UsageTotals,
} from "./store.ts";
import { formatCost, formatGroupedStats, formatSourceBreakdown, formatSourceReport, formatSummaryBlock, formatTokens } from "./format.ts";

// Process-level singleton: ensures only ONE usage listener is ever registered
// per process, regardless of how many extension instances are created.
// Without this guard, each sub-agent session would register its own listener,
// causing every LLM call to be recorded N times (once per active sub-agent).
let _processUsageListener: (() => void) | null = null;

export default function (pi: ExtensionAPI) {
  // --- In-memory state (zero I/O on render) ---
  let sessionId = "";
  let unsubscribeUsage: (() => void) | null = null;
  let cwd = "";
  let gitBranch: string | null = null;
  let sessionName: string | undefined;
  let modelId = "";
  let modelProvider = "";
  let modelReasoning = false;
  let thinkingLevel = "off";
  let isSubscription = false;
  let autoCompactEnabled = true;
  let contextPercent: number | null = null;
  let contextWindow = 0;

  // Token totals — pure memory, updated on each LLM call
  let globalTotals: UsageTotals = emptyTotals();
  let sessionTotals: UsageTotals = emptyTotals();
  let todayTotals: UsageTotals = emptyTotals();

  // Lifecycle phase tracking — fallback source when label is missing
  let currentPhase: string | null = null;
  let currentTurnIndex: number | null = null;

  // --- Helpers ---

  async function resolveGitBranch(dir: string): Promise<string | null> {
    try {
      const { execFile } = await import("node:child_process");
      return new Promise((resolve) => {
        execFile(
          "git",
          ["--no-optional-locks", "symbolic-ref", "--quiet", "--short", "HEAD"],
          { cwd: dir, encoding: "utf8", timeout: 5000 },
          (err, stdout) => {
            if (err) resolve(null);
            else resolve(stdout.trim() || null);
          },
        );
      });
    } catch {
      return null;
    }
  }

  function totalTokens(t: UsageTotals): number {
    return t.totalInputTokens + t.totalOutputTokens + t.totalCacheReadTokens + t.totalCacheWriteTokens;
  }

  function renderFooter(width: number, theme: any): string[] {
    // --- Line 1: pwd (left) + stats (right) ---
    let pwd = cwd;
    const home = process.env.HOME || process.env.USERPROFILE;
    if (home && pwd.startsWith(home)) {
      pwd = `~${pwd.slice(home.length)}`;
    }
    if (gitBranch) pwd = `${pwd} (${gitBranch})`;
    if (sessionName) pwd = `${pwd} \u2022 ${sessionName}`;

    const statsParts: string[] = [];
    const st = totalTokens(sessionTotals);
    if (st > 0) {
      let s = `ses ${formatTokens(st)}`;
      if (sessionTotals.totalCost > 0) s += ` ${formatCost(sessionTotals.totalCost)}`;
      if (sessionTotals.recordCount > 0) s += ` ${sessionTotals.recordCount}r`;
      statsParts.push(s);
    }
    const dt = totalTokens(todayTotals);
    let d = `day ${formatTokens(dt)}`;
    if (todayTotals.totalCost > 0) d += ` ${formatCost(todayTotals.totalCost)}`;
    if (todayTotals.recordCount > 0) d += ` ${todayTotals.recordCount}r`;
    else d += " 0r";
    statsParts.push(d);
    const gt = totalTokens(globalTotals);
    let g = `all ${formatTokens(gt)}`;
    if (globalTotals.totalCost > 0) g += ` ${formatCost(globalTotals.totalCost)}`;
    if (globalTotals.recordCount > 0) g += ` ${globalTotals.recordCount}r`;
    statsParts.push(g);

    const statsRight = statsParts.join(" | ");
    const pwdLeft = theme.fg("dim", pwd);
    const pwdLeftWidth = visibleWidth(pwdLeft);
    const statsRightWidth = visibleWidth(statsRight);
    const statsRightStyled = theme.fg("dim", statsRight);

    let line1: string;
    const minGap = 2;
    if (pwdLeftWidth + minGap + statsRightWidth <= width) {
      const padding = " ".repeat(width - pwdLeftWidth - statsRightWidth);
      line1 = pwdLeft + padding + statsRightStyled;
    } else {
      const availForPwd = width - minGap - statsRightWidth;
      if (availForPwd > 10) {
        const truncPwd = truncateToWidth(pwdLeft, availForPwd, theme.fg("dim", "..."));
        const truncPwdWidth = visibleWidth(truncPwd);
        const padding = " ".repeat(Math.max(0, width - truncPwdWidth - statsRightWidth));
        line1 = truncPwd + padding + statsRightStyled;
      } else {
        line1 = truncateToWidth(pwdLeft, width, theme.fg("dim", "..."));
      }
    }

    // --- Line 2: session token breakdown (left) + model (right) ---
    const tokenParts: string[] = [];
    if (sessionTotals.totalInputTokens) tokenParts.push(`\u2191${formatTokens(sessionTotals.totalInputTokens)}`);
    if (sessionTotals.totalOutputTokens) tokenParts.push(`\u2193${formatTokens(sessionTotals.totalOutputTokens)}`);
    if (sessionTotals.totalCacheReadTokens) tokenParts.push(`R${formatTokens(sessionTotals.totalCacheReadTokens)}`);
    if (sessionTotals.totalCacheWriteTokens) tokenParts.push(`W${formatTokens(sessionTotals.totalCacheWriteTokens)}`);
    if (sessionTotals.totalCost || isSubscription) {
      const costStr = `$${sessionTotals.totalCost.toFixed(3)}${isSubscription ? " (sub)" : ""}`;
      tokenParts.push(costStr);
    }

    let contextStr: string;
    const autoIndicator = autoCompactEnabled ? " (auto)" : "";
    if (contextPercent !== null) {
      const contextDisplay = `${contextPercent.toFixed(1)}%/${formatTokens(contextWindow)}${autoIndicator}`;
      if (contextPercent > 90) {
        contextStr = theme.fg("error", contextDisplay);
      } else if (contextPercent > 70) {
        contextStr = theme.fg("warning", contextDisplay);
      } else {
        contextStr = contextDisplay;
      }
    } else {
      contextStr = `?/${formatTokens(contextWindow)}${autoIndicator}`;
    }
    tokenParts.push(contextStr);

    let statsLeft = tokenParts.join(" ");
    let statsLeftWidth = visibleWidth(statsLeft);

    if (statsLeftWidth > width) {
      statsLeft = truncateToWidth(statsLeft, width, "...");
      statsLeftWidth = visibleWidth(statsLeft);
    }

    let rightSide = modelId || "no-model";
    if (modelReasoning) {
      rightSide = thinkingLevel === "off" ? `${rightSide} \u2022 thinking off` : `${rightSide} \u2022 ${thinkingLevel}`;
    }

    const rightSideWidth = visibleWidth(rightSide);
    const totalNeeded = statsLeftWidth + 2 + rightSideWidth;
    let line2: string;
    if (totalNeeded <= width) {
      const padding = " ".repeat(width - statsLeftWidth - rightSideWidth);
      line2 = statsLeft + padding + rightSide;
    } else {
      const availForRight = width - statsLeftWidth - 2;
      if (availForRight > 0) {
        const truncRight = truncateToWidth(rightSide, availForRight, "");
        const truncRightWidth = visibleWidth(truncRight);
        const padding = " ".repeat(Math.max(0, width - statsLeftWidth - truncRightWidth));
        line2 = statsLeft + padding + truncRight;
      } else {
        line2 = statsLeft;
      }
    }

    const dimLine2Left = theme.fg("dim", statsLeft);
    const dimLine2Right = theme.fg("dim", line2.slice(statsLeft.length));

    return [line1, dimLine2Left + dimLine2Right];
  }

  // --- Events ---

  pi.on("session_start", async (_event, ctx) => {
    if (!ctx.hasUI) return; // Sub-agents and non-UI sessions must not affect stats state
    sessionId = (ctx.sessionManager as any).getSessionId?.() ?? "";
    cwd = ctx.cwd;
    gitBranch = await resolveGitBranch(cwd);
    sessionName = (ctx.sessionManager as any).getSessionName?.();

    // Initialize model info from current context (model_select only fires on change, not startup)
    if (ctx.model) {
      modelId = ctx.model.id;
      modelProvider = ctx.model.provider;
      modelReasoning = !!(ctx.model as any).reasoning;
    }
    isSubscription = ctx.model ? ctx.modelRegistry.isUsingOAuth(ctx.model) : false;

    // Load from disk once at startup — consistency check ensures session <= total
    globalTotals = loadTotalsConsistent();
    sessionTotals = summarize(queryRecords({ sessionId }));
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    todayTotals = summarize(queryRecords({ since: startOfDay.getTime() }));

    const usage = ctx.getContextUsage();
    if (usage) {
      contextPercent = usage.percent ?? null;
      contextWindow = usage.contextWindow ?? 0;
    }

    if (ctx.hasUI) {
      if (!_processUsageListener) {
        _processUsageListener = addUsageListener((msg, model, label) => {
          if (!msg.usage) return;
          const u = msg.usage;

          // Update in-memory totals (zero I/O, instant for footer)
          sessionTotals.totalInputTokens += u.input;
          sessionTotals.totalOutputTokens += u.output;
          sessionTotals.totalCacheReadTokens += u.cacheRead;
          sessionTotals.totalCacheWriteTokens += u.cacheWrite;
          sessionTotals.totalCost += u.cost.total;
          sessionTotals.recordCount += 1;

          globalTotals.totalInputTokens += u.input;
          globalTotals.totalOutputTokens += u.output;
          globalTotals.totalCacheReadTokens += u.cacheRead;
          globalTotals.totalCacheWriteTokens += u.cacheWrite;
          globalTotals.totalCost += u.cost.total;
          globalTotals.recordCount += 1;

          todayTotals.totalInputTokens += u.input;
          todayTotals.totalOutputTokens += u.output;
          todayTotals.totalCacheReadTokens += u.cacheRead;
          todayTotals.totalCacheWriteTokens += u.cacheWrite;
          todayTotals.totalCost += u.cost.total;
          todayTotals.recordCount += 1;

          // Resolve source: explicit label > lifecycle phase > fallback
          const source = label || currentPhase || "unknown";

          // Persist to disk
          appendRecord({
            timestamp: Date.now(),
            sessionId: sessionId || "unknown",
            cwd: cwd || "",
            model: msg.model || model?.id || "unknown",
            provider: msg.provider || model?.provider || "unknown",
            source,
            turnIndex: currentTurnIndex,
            inputTokens: u.input,
            outputTokens: u.output,
            cacheReadTokens: u.cacheRead,
            cacheWriteTokens: u.cacheWrite,
            cost: u.cost.total,
          });
        });
      }
      unsubscribeUsage = _processUsageListener;
      ctx.ui.setFooter((_tui, theme) => ({
        render(width: number): string[] {
          return renderFooter(width, theme);
        },
        invalidate() {},
      }));
    }
  });

  pi.on("model_select", async (event, _ctx) => {
    modelId = event.model.id;
    modelProvider = event.model.provider;
    modelReasoning = !!(event.model as any).reasoning;
  });

  pi.on("thinking_level_select", async (event, _ctx) => {
    thinkingLevel = event.level;
  });

  // ── Lifecycle phase tracking (fallback label inference) ───────────────
  //
  // If a call site forgets to pass `label`, we infer from current phase.
  // This eliminates the risk of "unknown" source records.

  pi.on("agent_start", async () => { currentPhase = "agent"; });
  pi.on("turn_start", async (event) => { currentTurnIndex = event.turnIndex; });
  pi.on("session_before_compact", async () => { currentPhase = "compaction"; });
  pi.on("session_compact", async () => { currentPhase = null; });
  pi.on("session_before_tree", async () => { currentPhase = "branch_summary"; });
  pi.on("session_tree", async () => { currentPhase = null; });

  pi.on("session_shutdown", async () => {
    if (unsubscribeUsage) {
      unsubscribeUsage();
      unsubscribeUsage = null;
      _processUsageListener = null;
    }
  });

  // Update context usage after each agent message
  pi.on("message_end", async (_event, ctx) => {
    const ctxUsage = ctx.getContextUsage();
    if (ctxUsage) {
      contextPercent = ctxUsage.percent ?? null;
      contextWindow = ctxUsage.contextWindow ?? 0;
    }
  });

  // ── Reload global totals + reset phase after agent loop ─────────────────
  pi.on("agent_end", async (_event, _ctx) => {
    currentPhase = null;
    currentTurnIndex = null;
    globalTotals = loadTotalsConsistent();
    const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
    todayTotals = summarize(queryRecords({ since: startOfToday.getTime() }));
  });

  // --- /stats command (reads full file on demand) ---

  pi.registerCommand("stats", {
    description: "Usage statistics: /stats [session|dir|model|time|source] [args]",
    handler: async (args, ctx) => {
      const parts = (args ?? "").trim().split(/\s+/).filter(Boolean);
      const sub = parts[0];

      if (!sub) {
        const records = queryRecords({});
        const total = summarize(records);
        const lines = [
          ...formatSummaryBlock("Global Statistics", total),
          "",
          "By source:",
          ...formatSourceBreakdown(records),
          "",
          "By model:",
          ...formatGroupedStats(records, "model"),
          "",
          "By directory:",
          ...formatGroupedStats(records, "cwd"),
        ];
        ctx.ui.notify(lines.join("\n"), "info");
        return;
      }

      if (sub === "session") {
        if (!sessionId) {
          ctx.ui.notify("No active session ID", "error");
          return;
        }
        const records = queryRecords({ sessionId });
        const total = summarize(records);
        const lines = [
          ...formatSummaryBlock(`Session: ${sessionId.slice(0, 8)}...`, total),
          "",
          "By source:",
          ...formatSourceBreakdown(records),
          "",
          "By model:",
          ...formatGroupedStats(records, "model"),
        ];
        ctx.ui.notify(lines.join("\n"), "info");
        return;
      }

      if (sub === "source") {
        const filter: QueryFilter = {};
        if (parts[1] === "session") {
          if (!sessionId) { ctx.ui.notify("No active session ID", "error"); return; }
          filter.sessionId = sessionId;
        }
        const records = queryRecords(filter);
        const scope = parts[1] === "session" ? `Session: ${sessionId.slice(0, 8)}...` : "Global";
        const lines = [`--- Source Breakdown: ${scope} ---`, ...formatSourceReport(records)];
        ctx.ui.notify(lines.join("\n"), "info");
        return;
      }

      if (sub === "dir") {
        const dir = parts[1] || ctx.cwd;
        const records = queryRecords({ cwd: dir });
        const total = summarize(records);
        const lines = [
          ...formatSummaryBlock(`Directory: ${dir}`, total),
          "",
          "By model:",
          ...formatGroupedStats(records, "model"),
        ];
        ctx.ui.notify(lines.join("\n"), "info");
        return;
      }

      if (sub === "model") {
        const model = parts[1];
        if (!model) {
          const records = queryRecords({});
          const lines = ["--- Usage by Model ---", ...formatGroupedStats(records, "model")];
          ctx.ui.notify(lines.join("\n"), "info");
          return;
        }
        const records = queryRecords({ model });
        const total = summarize(records);
        const lines = formatSummaryBlock(`Model: ${model}`, total);
        ctx.ui.notify(lines.join("\n"), "info");
        return;
      }

      if (sub === "time") {
        const range = parts[1] || "today";
        const filter: QueryFilter = {};
        const now = Date.now();
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);

        if (range === "today") {
          filter.since = startOfDay.getTime();
        } else if (range === "week") {
          filter.since = now - 7 * 24 * 60 * 60 * 1000;
        } else if (range === "month") {
          filter.since = now - 30 * 24 * 60 * 60 * 1000;
        } else if (range.includes("..")) {
          const [from, to] = range.split("..");
          filter.since = new Date(from).getTime();
          filter.until = new Date(to).getTime() + 24 * 60 * 60 * 1000;
        } else {
          ctx.ui.notify("Usage: /stats time <today|week|month|YYYY-MM-DD..YYYY-MM-DD>", "error");
          return;
        }

        const records = queryRecords(filter);
        const total = summarize(records);
        const lines = [
          ...formatSummaryBlock(`Time: ${range}`, total),
          "",
          "By model:",
          ...formatGroupedStats(records, "model"),
          "",
          "By directory:",
          ...formatGroupedStats(records, "cwd"),
        ];
        ctx.ui.notify(lines.join("\n"), "info");
        return;
      }

      if (sub === "turns") {
        const records = queryRecords({ sessionId: sessionId || undefined });
        const turnMap = new Map<number, { tokens: number; cost: number; count: number; sources: Set<string> }>();
        for (const r of records) {
          if (r.turnIndex == null) continue;
          const t = turnMap.get(r.turnIndex) ?? { tokens: 0, cost: 0, count: 0, sources: new Set() };
          t.tokens += r.inputTokens + r.outputTokens + r.cacheReadTokens + r.cacheWriteTokens;
          t.cost += r.cost;
          t.count += 1;
          t.sources.add(r.source || "agent");
          turnMap.set(r.turnIndex, t);
        }
        if (turnMap.size === 0) {
          ctx.ui.notify("No turn data in current session", "warning");
          return;
        }
        const sorted = [...turnMap.entries()].sort((a, b) => a[0] - b[0]);
        const maxCost = Math.max(...sorted.map(([, d]) => d.cost));
        const BAR = 20;
        const lines = [`--- Per-Turn Cost (session ${sessionId.slice(0, 8)}...) ---`, ""];
        for (const [idx, d] of sorted) {
          const pct = maxCost > 0 ? d.cost / maxCost : 0;
          const filled = Math.round(pct * BAR);
          const bar = "\u2588".repeat(filled) + "\u2591".repeat(BAR - filled);
          lines.push(`  T${String(idx).padStart(3)} ${bar} ${formatTokens(d.tokens).padStart(8)} ${formatCost(d.cost).padStart(8)}  ${d.count}r  [${[...d.sources].join(",")}]`);
        }
        // Non-turn calls (compaction, branch_summary)
        const nonTurn = records.filter(r => r.turnIndex == null);
        if (nonTurn.length > 0) {
          const ntTokens = nonTurn.reduce((s, r) => s + r.inputTokens + r.outputTokens + r.cacheReadTokens + r.cacheWriteTokens, 0);
          const ntCost = nonTurn.reduce((s, r) => s + r.cost, 0);
          const ntSources = [...new Set(nonTurn.map(r => r.source || "unknown"))];
          lines.push("");
          lines.push(`  (non-turn) ${formatTokens(ntTokens).padStart(8)} ${formatCost(ntCost).padStart(8)}  ${nonTurn.length}r  [${ntSources.join(",")}]`);
        }
        ctx.ui.notify(lines.join("\n"), "info");
        return;
      }

      ctx.ui.notify(
        "Usage: /stats [session|dir|model|time|source|turns]\n" +
          "  /stats            -- global totals\n" +
          "  /stats session    -- current session\n" +
          "  /stats dir [path] -- by directory\n" +
          "  /stats model [id] -- by model\n" +
          "  /stats time today|week|month|FROM..TO\n" +
          "  /stats source [session]  -- source breakdown with % bar\n" +
          "  /stats turns      -- per-turn cost for current session",
        "info",
      );
    },
  });
}
