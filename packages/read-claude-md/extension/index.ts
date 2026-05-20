import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

interface ClaudeFile {
  path: string;
  scope: "global" | "project" | "local";
  content: string;
}

function fileExists(filePath: string): boolean {
  try {
    return fs.existsSync(filePath) && fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function readFileIfExists(filePath: string): string | undefined {
  try {
    if (!fileExists(filePath)) return undefined;
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return undefined;
  }
}

/** Recursively find all .md files under a directory and return a sorted list of absolute paths */
function findMarkdownFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;

  function walk(current: string) {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        results.push(full);
      }
    }
  }

  walk(dir);
  return results;
}

/** Collect all directories upward from startDir (including itself) to the filesystem root */
function collectDirsUpward(startDir: string): string[] {
  const dirs: string[] = [];
  let current = path.resolve(startDir);
  while (true) {
    dirs.push(current);
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return dirs;
}

function discoverClaudeFiles(cwd: string): ClaudeFile[] {
  const results: ClaudeFile[] = [];
  const seen = new Set<string>();

  function addFile(filePath: string, scope: ClaudeFile["scope"]) {
    const resolved = path.resolve(filePath);
    if (seen.has(resolved)) return;
    const content = readFileIfExists(resolved);
    if (content === undefined) return;
    seen.add(resolved);
    results.push({ path: resolved, scope, content });
  }

  function addDir(dir: string, scope: ClaudeFile["scope"]) {
    for (const f of findMarkdownFiles(dir)) {
      addFile(f, scope);
    }
  }

  // ── 1. Global scope ─────────────────────────────────────────────────────
  addFile(path.join(os.homedir(), ".claude", "CLAUDE.md"), "global");
  addDir(path.join(os.homedir(), ".claude", "rules"), "global");

  // ── 2. Project scope (farthest-first, CSS cascade style) ───────────────
  // Collect all directories from cwd upward to filesystem root, then reverse
  // → processes farthest ancestor first, down through git root, all the way to cwd
  const dirs = collectDirsUpward(cwd).reverse();

  for (const dir of dirs) {
    addFile(path.join(dir, "CLAUDE.md"), "project");
    addFile(path.join(dir, ".claude", "CLAUDE.md"), "project");
    addDir(path.join(dir, ".claude", "rules"), "project");
    addFile(path.join(dir, "CLAUDE.local.md"), "local");
  }

  return results;
}

function buildPromptSection(files: ClaudeFile[]): string {
  const fileList = files
    .map((file, index) => `${index + 1}. [${file.scope}] ${file.path}`)
    .join("\n");

  const fileContents = files
    .map(
      (file, index) =>
        `### ${index + 1}. ${file.path} (${file.scope})\n\n\`\`\`md\n${file.content.trim()}\n\`\`\``,
    )
    .join("\n\n");

  return `
## Loaded CLAUDE.md Instructions

The following CLAUDE.md instruction files were automatically loaded for this session.
Follow them as repository/user instructions. Files are ordered from most general (global) to
most specific (nearest project), so later entries take precedence over earlier ones.

Loaded files:
${fileList}

Contents:

${fileContents}
`;
}

export default function readClaudeMdExtension(pi: ExtensionAPI) {
  let cachedCwd = "";
  let cachedFiles: ClaudeFile[] = [];
  let injected = false;

  function refresh(cwd: string) {
    cachedCwd = cwd;
    cachedFiles = discoverClaudeFiles(cwd);
    injected = false;
  }

  pi.on("session_start", async (_event, ctx) => {
    refresh(ctx.cwd);
    if (cachedFiles.length > 0) {
      ctx.ui.notify(`Loaded ${cachedFiles.length} CLAUDE.md file(s)`, "info");
    }
  });

  pi.on("before_agent_start", async (_event, ctx) => {
    // Only inject for the main interactive session.
    // Sub-agents don't need CLAUDE.md; injecting there wastes tokens and breaks prompt cache
    // stability (sub-agents may have different cwds, causing different system prompts each call).
    if (!ctx.hasUI) return;
    if (ctx.cwd !== cachedCwd) {
      refresh(ctx.cwd);
    }
    if (cachedFiles.length === 0) return;
    // Inject once per session (or once per cwd change) as a conversation message,
    // not as a system prompt modification. This keeps the system prompt stable across
    // turns so Anthropic's prompt cache can work effectively.
    if (injected) return;
    injected = true;
    return {
      message: {
        customType: "claude-md-context",
        content: buildPromptSection(cachedFiles),
        display: false,
      },
    };
  });

  pi.registerCommand("claude-md", {
    description: "Show discovered CLAUDE.md files currently loaded by the extension",
    async handler(_args, ctx) {
      if (ctx.cwd !== cachedCwd) {
        refresh(ctx.cwd);
      }
      if (cachedFiles.length === 0) {
        ctx.ui.notify(`No CLAUDE.md files found.\nCWD: ${ctx.cwd}`, "info");
        return;
      }
      const lines = [
        "📘 Loaded CLAUDE.md files:",
        `CWD: ${ctx.cwd}`,
        ...cachedFiles.map((file, index) => `  ${index + 1}. [${file.scope}] ${file.path}`),
      ];
      ctx.ui.notify(lines.join("\n"), "info");
    },
  });
}
