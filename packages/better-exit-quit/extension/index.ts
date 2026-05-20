import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const QUIT_WORDS = new Set(["exit", "quit"]);

export default function (pi: ExtensionAPI) {
  pi.on("input", async (event, ctx) => {
    if (QUIT_WORDS.has(event.text.trim().toLowerCase())) {
      ctx.shutdown();
      return { action: "handled" as const };
    }
  });
}
