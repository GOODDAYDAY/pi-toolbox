import { spawn } from "node:child_process";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { cleanForClipboard } from "./clean.ts";
import { selectLines } from "./selector.ts";

type ContentBlock = {
	type?: string;
	text?: string;
};

type SessionEntry = {
	type: string;
	message?: {
		role?: string;
		content?: unknown;
	};
};

/** Extract text parts from a message content field. */
const extractText = (content: unknown): string => {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";

	const parts: string[] = [];
	for (const part of content) {
		if (!part || typeof part !== "object") continue;
		const block = part as ContentBlock;
		if (block.type === "text" && typeof block.text === "string") {
			parts.push(block.text);
		}
	}
	return parts.join("\n");
};

/** Get the last assistant message text from the session branch. */
const getLastAssistantMessage = (entries: SessionEntry[]): string | null => {
	for (let i = entries.length - 1; i >= 0; i--) {
		const entry = entries[i]!;
		if (entry.type === "message" && entry.message?.role === "assistant") {
			const text = extractText(entry.message.content).trim();
			if (text.length > 0) return text;
		}
	}
	return null;
};

/** Copy text to system clipboard via pbcopy (macOS) or OSC 52 fallback. */
const copyToClipboard = (text: string): Promise<boolean> => {
	return new Promise((resolve) => {
		try {
			const proc = spawn("pbcopy", [], {
				stdio: ["pipe", "ignore", "ignore"],
			});
			proc.stdin.write(text);
			proc.stdin.end();
			proc.on("close", (code: number | null) => resolve(code === 0));
			proc.on("error", () => {
				// pbcopy not available — try OSC 52
				try {
					const b64 = Buffer.from(text, "utf-8").toString("base64");
					process.stdout.write(`\x1b]52;c;${b64}\x07`);
					resolve(true);
				} catch {
					resolve(false);
				}
			});
		} catch {
			resolve(false);
		}
	});
};

export default function (pi: ExtensionAPI) {
	// ─── /copy — interactive block selector (default) ───
	// /copy        → open block selector for last assistant message
	// /copy all    → copy entire last message (cleaned, no UI)
	// /copy raw    → copy entire last message (raw, no UI)
	pi.registerCommand("cc", {
		description:
			"Clean-copy: interactive block picker for last assistant message. 'all' = full message. 'raw' = unformatted.",
		getArgumentCompletions: (prefix: string) => {
			const opts = [
				{ value: "all", label: "all", description: "Copy full message (cleaned format)" },
				{ value: "raw", label: "raw", description: "Copy raw text" },
			];
			const filtered = opts.filter((o) => o.value.startsWith(prefix));
			return filtered.length > 0 ? filtered : null;
		},
		handler: async (args, ctx) => {
			const trimmed = (args ?? "").trim();

			const branch = ctx.sessionManager.getBranch();
			const lastMsg = getLastAssistantMessage(branch);

			if (!lastMsg) {
				ctx.ui.notify("No assistant message to copy", "warning");
				return;
			}

			// ── /copy raw — raw copy, no UI ──
			if (trimmed === "raw") {
				const ok = await copyToClipboard(lastMsg);
				if (ok) {
					ctx.ui.notify(
						`✓ Copied to clipboard (${lastMsg.length} chars, raw)`,
						"info",
					);
				} else {
					ctx.ui.notify("Copy failed", "error");
				}
				return;
			}

			// ── /copy all — full message, cleaned, no UI ──
			if (trimmed === "all") {
				const cleaned = cleanForClipboard(lastMsg);
				const ok = await copyToClipboard(cleaned);
				if (ok) {
					ctx.ui.notify(
						`✓ Copied to clipboard (${cleaned.length} chars, cleaned)`,
						"info",
					);
				} else {
					ctx.ui.notify("Copy failed", "error");
				}
				return;
			}

			// ── /cc (no args) — interactive line selector ──
			const selected = await selectLines(lastMsg, ctx);

			if (selected === null) {
				// User cancelled
				return;
			}

			const cleaned = cleanForClipboard(selected);
			const ok = await copyToClipboard(cleaned);
			if (ok) {
				ctx.ui.notify(
					`✓ Copied to clipboard (${cleaned.length} chars, cleaned)`,
					"info",
				);
			} else {
				ctx.ui.notify("Copy failed", "error");
			}
		},
	});

	// ─── Ctrl+Shift+Y — quick copy entire last message (cleaned) ───
	pi.registerShortcut("ctrl+shift+y", {
		description: "Copy last assistant message to clipboard (clean)",
		handler: async (ctx) => {
			const branch = ctx.sessionManager.getBranch();
			const lastMsg = getLastAssistantMessage(branch);

			if (!lastMsg) {
				ctx.ui.notify("No assistant message to copy", "warning");
				return;
			}

			const output = cleanForClipboard(lastMsg);
			const ok = await copyToClipboard(output);
			if (ok) {
				ctx.ui.notify(`✓ Copied (${output.length} chars, cleaned)`, "info");
			} else {
				ctx.ui.notify("Copy failed", "error");
			}
		},
	});
}
