import type { UsageRecord, UsageSummary } from "./store.ts";

export function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function formatCost(n: number): string {
  if (n === 0) return "$0";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

export function formatSummaryLine(summary: UsageSummary): string {
  const parts = [
    `${formatTokens(summary.totalTokens)} tokens (in:${formatTokens(summary.totalInputTokens)} out:${formatTokens(summary.totalOutputTokens)} cache:${formatTokens(summary.totalCacheReadTokens)})`,
  ];
  if (summary.totalCost > 0) parts.push(formatCost(summary.totalCost));
  parts.push(`${summary.recordCount} requests`);
  return parts.join(" | ");
}

export function formatSummaryBlock(title: string, summary: UsageSummary): string[] {
  return [
    `--- ${title} ---`,
    `  Requests:     ${summary.recordCount}`,
    `  Input:        ${formatTokens(summary.totalInputTokens)}`,
    `  Output:       ${formatTokens(summary.totalOutputTokens)}`,
    `  Cache Read:   ${formatTokens(summary.totalCacheReadTokens)}`,
    `  Cache Write:  ${formatTokens(summary.totalCacheWriteTokens)}`,
    `  Total Tokens: ${formatTokens(summary.totalTokens)}`,
    `  Cost:         ${formatCost(summary.totalCost)}`,
  ];
}

export function formatGroupedStats(
  records: UsageRecord[],
  groupBy: "model" | "cwd" | "provider" | "source",
): string[] {
  const groups = new Map<string, UsageRecord[]>();
  for (const r of records) {
    const key = (groupBy === "source" ? (r[groupBy] || "main") : r[groupBy]) ?? "unknown";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }

  const lines: string[] = [];
  const sorted = [...groups.entries()].sort(
    (a, b) => b[1].reduce((s, r) => s + r.cost, 0) - a[1].reduce((s, r) => s + r.cost, 0),
  );

  for (const [key, recs] of sorted) {
    const totalTokens = recs.reduce(
      (s, r) => s + r.inputTokens + r.outputTokens + r.cacheReadTokens + r.cacheWriteTokens,
      0,
    );
    const totalCost = recs.reduce((s, r) => s + r.cost, 0);
    lines.push(`  ${key.padEnd(40)} ${formatTokens(totalTokens).padStart(8)} ${formatCost(totalCost).padStart(8)}  (${recs.length} reqs)`);
  }
  return lines;
}

interface SourceData {
  count: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  tokens: number;
  cost: number;
}

function aggregateBySrc(records: UsageRecord[]): Map<string, SourceData> {
  const sources = new Map<string, SourceData>();
  for (const r of records) {
    const src = r.source || "agent";
    const e = sources.get(src) ?? { count: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, tokens: 0, cost: 0 };
    e.count += 1;
    e.input += r.inputTokens;
    e.output += r.outputTokens;
    e.cacheRead += r.cacheReadTokens;
    e.cacheWrite += r.cacheWriteTokens;
    e.tokens += r.inputTokens + r.outputTokens + r.cacheReadTokens + r.cacheWriteTokens;
    e.cost += r.cost;
    sources.set(src, e);
  }
  return sources;
}

/** Compact one-liner per source — used inside broader stat blocks. */
export function formatSourceBreakdown(records: UsageRecord[]): string[] {
  const sources = aggregateBySrc(records);
  const totalCost = [...sources.values()].reduce((s, d) => s + d.cost, 0);
  const sorted = [...sources.entries()].sort((a, b) => b[1].cost - a[1].cost);
  const lines: string[] = [];
  for (const [src, d] of sorted) {
    const pct = totalCost > 0 ? ` ${(d.cost / totalCost * 100).toFixed(1)}%` : "";
    lines.push(`  ${src.padEnd(16)} ${formatTokens(d.tokens).padStart(8)} ${formatCost(d.cost).padStart(8)}${pct.padStart(7)}  (${d.count}r)`);
  }
  return lines;
}

/** Full source report with bar chart, percentages, and token breakdown per source. */
export function formatSourceReport(records: UsageRecord[]): string[] {
  const sources = aggregateBySrc(records);
  const sorted = [...sources.entries()].sort((a, b) => b[1].cost - a[1].cost);

  const totalCost   = sorted.reduce((s, [, d]) => s + d.cost, 0);
  const totalTokens = sorted.reduce((s, [, d]) => s + d.tokens, 0);
  const totalInput  = sorted.reduce((s, [, d]) => s + d.input, 0);
  const totalOutput = sorted.reduce((s, [, d]) => s + d.output, 0);
  const totalCR     = sorted.reduce((s, [, d]) => s + d.cacheRead, 0);
  const totalCW     = sorted.reduce((s, [, d]) => s + d.cacheWrite, 0);
  const totalCount  = sorted.reduce((s, [, d]) => s + d.count, 0);

  const BAR = 20;
  const lines: string[] = [];

  // ── Total block ──────────────────────────────────────────────────────────
  lines.push(`  Total   ${formatTokens(totalTokens).padStart(8)} tokens  ${formatCost(totalCost).padStart(8)}  ${totalCount} reqs`);
  const tParts: string[] = [`↑${formatTokens(totalInput)}`, `↓${formatTokens(totalOutput)}`];
  if (totalCR > 0) tParts.push(`R${formatTokens(totalCR)}`);
  if (totalCW > 0) tParts.push(`W${formatTokens(totalCW)}`);
  lines.push(`  ${"".padEnd(10)}${tParts.join("  ")}`);
  lines.push(`  ${"─".repeat(60)}`);

  // ── Per-source blocks ────────────────────────────────────────────────────
  for (const [src, d] of sorted) {
    const pct = totalCost > 0 ? d.cost / totalCost : (totalTokens > 0 ? d.tokens / totalTokens : 0);
    const pctStr = `${(pct * 100).toFixed(1)}%`;
    const filled = Math.round(pct * BAR);
    const bar = "█".repeat(filled) + "░".repeat(BAR - filled);

    lines.push("");
    // source  bar  pct  tokens  cost  count
    lines.push(`  ${src.padEnd(14)} ${bar}  ${pctStr.padStart(5)}  ${formatTokens(d.tokens).padStart(8)}  ${formatCost(d.cost).padStart(8)}  ${d.count}r`);
    // token detail
    const parts: string[] = [`↑${formatTokens(d.input)}`, `↓${formatTokens(d.output)}`];
    if (d.cacheRead  > 0) parts.push(`R${formatTokens(d.cacheRead)}`);
    if (d.cacheWrite > 0) parts.push(`W${formatTokens(d.cacheWrite)}`);
    lines.push(`  ${"".padEnd(14)} ${parts.join("  ")}`);
  }

  return lines;
}
