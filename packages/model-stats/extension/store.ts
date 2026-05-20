import * as fs from "node:fs";
import * as path from "node:path";

const STATS_DIR = path.join(
  process.env.PI_CODING_AGENT_DIR || path.join(process.env.HOME || "~", ".pi", "agent"),
  "stats",
);
const RECORDS_FILE = path.join(STATS_DIR, "usage.jsonl");
const TOTALS_FILE = path.join(STATS_DIR, "totals.json");

export interface UsageRecord {
  timestamp: number;
  sessionId: string;
  cwd: string;
  model: string;
  provider: string;
  source?: string;
  /** Turn index within the agent loop (null for calls outside turns, e.g. compaction) */
  turnIndex?: number | null;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  cost: number;
  estimated?: boolean;
}

export interface UsageTotals {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCacheReadTokens: number;
  totalCacheWriteTokens: number;
  totalCost: number;
  recordCount: number;
}

export interface UsageSummary extends UsageTotals {
  totalTokens: number;
}

export function emptyTotals(): UsageTotals {
  return {
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalCacheReadTokens: 0,
    totalCacheWriteTokens: 0,
    totalCost: 0,
    recordCount: 0,
  };
}

function ensureDir() {
  if (!fs.existsSync(STATS_DIR)) {
    fs.mkdirSync(STATS_DIR, { recursive: true });
  }
}

// --- Totals file (small, for footer) ---

/**
 * Load totals, rebuilding from usage.jsonl if out of sync.
 * Guarantees totals.recordCount == number of lines in usage.jsonl.
 */
export function loadTotalsConsistent(): UsageTotals {
  const totals = loadTotals();
  const records = loadRecords();
  if (totals.recordCount !== records.length) {
    // Out of sync (version upgrade, manual edit, write failure, etc.) — rebuild
    const rebuilt = summarize(records);
    writeTotals(rebuilt);
    return rebuilt;
  }
  return totals;
}

export function loadTotals(): UsageTotals {
  if (!fs.existsSync(TOTALS_FILE)) return emptyTotals();
  try {
    const content = fs.readFileSync(TOTALS_FILE, "utf-8");
    return JSON.parse(content);
  } catch (err) {
    console.warn(`[model-stats] Failed to parse ${TOTALS_FILE}:`, (err as Error).message);
    return emptyTotals();
  }
}

export function writeTotals(totals: UsageTotals): void {
  ensureDir();
  fs.writeFileSync(TOTALS_FILE, JSON.stringify(totals) + "\n");
}

// --- Records file (append-only detail, for queries) ---

export function appendRecord(record: UsageRecord): void {
  ensureDir();
  fs.appendFileSync(RECORDS_FILE, JSON.stringify(record) + "\n");
  // NOTE: totals.json is NOT incrementally updated here.
  // It's rebuilt on-demand by loadTotalsConsistent() to avoid
  // non-atomic read-modify-write races between concurrent processes
  // (main agent + sub-agents writing simultaneously).
}

export function loadRecords(): UsageRecord[] {
  if (!fs.existsSync(RECORDS_FILE)) return [];
  const content = fs.readFileSync(RECORDS_FILE, "utf-8").trim();
  if (!content) return [];
  const records: UsageRecord[] = [];
  for (const line of content.split("\n")) {
    try {
      records.push(JSON.parse(line));
    } catch {
      // Skip corrupted/partial lines (read-write concurrency edge case)
    }
  }
  return records;
}

export interface QueryFilter {
  sessionId?: string;
  cwd?: string;
  model?: string;
  provider?: string;
  since?: number;
  until?: number;
}

export function queryRecords(filter: QueryFilter): UsageRecord[] {
  let records = loadRecords();
  if (filter.sessionId) records = records.filter((r) => r.sessionId === filter.sessionId);
  if (filter.cwd) records = records.filter((r) => r.cwd.startsWith(filter.cwd!));
  if (filter.model) records = records.filter((r) => r.model.includes(filter.model!));
  if (filter.provider) records = records.filter((r) => r.provider === filter.provider);
  if (filter.since) records = records.filter((r) => r.timestamp >= filter.since!);
  if (filter.until) records = records.filter((r) => r.timestamp <= filter.until!);
  return records;
}

export function summarize(records: UsageRecord[]): UsageSummary {
  const totals = emptyTotals();
  for (const r of records) {
    totals.totalInputTokens += r.inputTokens;
    totals.totalOutputTokens += r.outputTokens;
    totals.totalCacheReadTokens += r.cacheReadTokens;
    totals.totalCacheWriteTokens += r.cacheWriteTokens;
    totals.totalCost += r.cost;
  }
  totals.recordCount = records.length;
  return {
    ...totals,
    totalTokens: totals.totalInputTokens + totals.totalOutputTokens + totals.totalCacheReadTokens + totals.totalCacheWriteTokens,
  };
}
