/**
 * Line-by-line selector — navigate the message output and paint-select lines.
 *
 * Interaction:
 *   ↑↓         move cursor line by line
 *   Space      select current line + enter paint mode
 *   ↑↓ [paint] move and auto-select (hold space + arrows = continuous select)
 *   Enter      copy all selected lines
 *   Esc        clear selection (or close if nothing selected)
 *   a          select all
 */

import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { matchesKey, truncateToWidth } from "@earendil-works/pi-tui";

export async function selectLines(
	messageText: string,
	ctx: ExtensionContext,
): Promise<string | null> {
	const lines = messageText.split("\n");
	if (lines.length === 0) return null;

	return ctx.ui.custom<string | null>((tui, theme, _kb, done) => {
		let cursor = lines.length - 1;
		let paintMode = false;
		const selected = new Set<number>();

		// Viewport
		const viewportHeight = 20;
		let viewOffset = Math.max(0, lines.length - viewportHeight);

		const ensureVisible = () => {
			if (cursor < viewOffset) viewOffset = cursor;
			if (cursor >= viewOffset + viewportHeight)
				viewOffset = cursor - viewportHeight + 1;
		};

		// Render cache
		let cachedWidth: number | undefined;
		let cachedLines: string[] | undefined;

		const render = (width: number): string[] => {
			if (cachedLines && cachedWidth === width) return cachedLines;

			const out: string[] = [];

			// Content lines
			const visibleEnd = Math.min(viewOffset + viewportHeight, lines.length);
			for (let i = viewOffset; i < visibleEnd; i++) {
				const isCursor = i === cursor;
				const isSelected = selected.has(i);
				const lineText = lines[i] ?? "";

				let prefix: string;
				if (isCursor && isSelected) {
					prefix = theme.fg("accent", "▶ ");
				} else if (isCursor) {
					prefix = theme.fg("accent", "▸ ");
				} else if (isSelected) {
					prefix = theme.fg("accent", "│ ");
				} else {
					prefix = "  ";
				}

				let styledLine: string;
				if (isSelected) {
					styledLine = theme.fg("text", lineText || " ");
				} else if (isCursor) {
					styledLine = theme.fg("accent", lineText || " ");
				} else {
					styledLine = theme.fg("muted", lineText || " ");
				}

				out.push(truncateToWidth(prefix + styledLine, width));
			}

			// Footer
			out.push("");
			const info = selected.size > 0
				? theme.fg("accent", `  ${selected.size} lines selected`)
				: theme.fg("dim", `  ${lines.length} lines`);
			const modeLabel = paintMode
				? theme.fg("warning", " [selecting]")
				: "";
			const scrollInfo = lines.length > viewportHeight
				? theme.fg("dim", `  (${viewOffset + 1}-${visibleEnd}/${lines.length})`)
				: "";
			out.push(info + modeLabel + scrollInfo);
			out.push(
				theme.fg(
					"dim",
					"  ↑↓ move · space select · hold space+↑↓ range select · a select all · enter copy · esc cancel",
				),
			);

			cachedWidth = width;
			cachedLines = out;
			return out;
		};

		const invalidate = () => {
			cachedWidth = undefined;
			cachedLines = undefined;
		};

		const handleInput = (data: string) => {
			// ↑ move up
			if (matchesKey(data, "up")) {
				if (cursor > 0) {
					cursor--;
					if (paintMode) selected.add(cursor);
					ensureVisible();
					invalidate();
					tui.requestRender();
				}
				return;
			}

			// ↓ move down
			if (matchesKey(data, "down")) {
				if (cursor < lines.length - 1) {
					cursor++;
					if (paintMode) selected.add(cursor);
					ensureVisible();
					invalidate();
					tui.requestRender();
				}
				return;
			}

			// Space — select current line + enter paint mode
			if (matchesKey(data, "space")) {
				selected.add(cursor);
				paintMode = true;
				invalidate();
				tui.requestRender();
				return;
			}

			// Enter — copy selected (or current line)
			if (matchesKey(data, "enter")) {
				if (selected.size === 0) {
					// Nothing selected — copy current line
					done(lines[cursor] ?? "");
				} else {
					// Gather selected lines in order
					const result = lines
						.filter((_, i) => selected.has(i))
						.join("\n");
					done(result);
				}
				return;
			}

			// a — select all
			if (data === "a") {
				for (let i = 0; i < lines.length; i++) selected.add(i);
				paintMode = false;
				invalidate();
				tui.requestRender();
				return;
			}

			// Esc — clear selection or close
			if (matchesKey(data, "escape")) {
				if (selected.size > 0 || paintMode) {
					selected.clear();
					paintMode = false;
					invalidate();
					tui.requestRender();
				} else {
					done(null);
				}
				return;
			}

			// Any other key exits paint mode
			paintMode = false;
		};

		return { render, invalidate, handleInput };
	});
}
