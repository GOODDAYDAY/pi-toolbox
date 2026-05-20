/**
 * Clean text for clipboard — merge terminal-wrapped lines while
 * preserving intentional formatting (paragraphs, code blocks, lists, etc.)
 */

/** States for the line-by-line parser. */
const enum State {
	/** Normal prose paragraph. */
	Prose,
	/** Inside a fenced code block (``` or ~~~). */
	Code,
}

/** Test whether a line opens or closes a fenced code block. */
const isFence = (line: string): boolean => /^(`{3,}|~{3,})/.test(line.trim());

/** Test whether a line is a list item (-, *, +, 1., etc.) */
const isListItem = (line: string): boolean =>
	/^\s*[-*+]\s|^\s*\d+[.)]\s/.test(line);

/** Test whether a line is a heading (# ... ) */
const isHeading = (line: string): boolean => /^\s*#{1,6}\s/.test(line);

/** Test whether a line is a blockquote (> ...) */
const isBlockquote = (line: string): boolean => /^\s*>\s?/.test(line);

/** Test whether a line is a table row (| ... |) */
const isTableRow = (line: string): boolean => /^\s*\|/.test(line);

/** Test whether a line is a horizontal rule (---, ***, ___) */
const isHorizontalRule = (line: string): boolean =>
	/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line);

/**
 * Determine whether a prose line is "continuation-safe" — i.e. it looks like
 * the tail of a paragraph that was hard-wrapped, so we should join it with the
 * previous line. A line is NOT safe to merge if it starts a new structural
 * element.
 */
const isContinuationLine = (line: string): boolean => {
	if (line.length === 0) return false;
	if (isListItem(line)) return false;
	if (isHeading(line)) return false;
	if (isBlockquote(line)) return false;
	if (isTableRow(line)) return false;
	if (isHorizontalRule(line)) return false;
	if (isFence(line)) return false;
	// Indented by 4+ spaces could be indented code
	if (/^ {4,}\S/.test(line)) return false;
	return true;
};

/**
 * Clean markdown text for clipboard consumption.
 *
 * - Inside fenced code blocks: preserve everything verbatim.
 * - In prose: merge consecutive non-blank continuation lines into one line
 *   (removes hard wraps inserted by the terminal or renderer).
 * - Preserve blank lines (paragraph breaks).
 * - Preserve structural elements (headings, lists, blockquotes, tables, HRs).
 */
export function cleanForClipboard(text: string): string {
	const lines = text.split("\n");
	const out: string[] = [];
	let state = State.Prose;
	let paragraphBuffer: string[] = [];

	const flushParagraph = () => {
		if (paragraphBuffer.length > 0) {
			out.push(paragraphBuffer.join(" "));
			paragraphBuffer = [];
		}
	};

	for (const raw of lines) {
		const line = raw; // keep original indentation for detection

		// --- Code block handling ---
		if (state === State.Code) {
			if (isFence(line)) {
				flushParagraph();
				out.push(line);
				state = State.Prose;
			} else {
				out.push(line); // verbatim inside code
			}
			continue;
		}

		// Entering a code block?
		if (isFence(line)) {
			flushParagraph();
			out.push(line);
			state = State.Code;
			continue;
		}

		// --- Prose handling ---

		// Blank line → paragraph break
		if (line.trim().length === 0) {
			flushParagraph();
			out.push("");
			continue;
		}

		// Structural elements: flush and emit as-is
		if (!isContinuationLine(line)) {
			flushParagraph();
			out.push(line);
			continue;
		}

		// Normal prose line — accumulate into paragraph buffer
		paragraphBuffer.push(line.trim());
	}

	flushParagraph();

	// Clean up trailing empty lines
	while (out.length > 0 && out[out.length - 1]!.trim() === "") {
		out.pop();
	}

	return out.join("\n");
}
