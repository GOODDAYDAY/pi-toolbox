# pi-extension-better-exit-quit

> Exit pi gracefully when the user types `exit` or `quit`.

## Features

- Intercepts exact `exit` / `quit` input (case-insensitive, trimmed whitespace)
- Calls `ctx.shutdown()` for a clean graceful exit
- Returns `{ action: "handled" }` — the input never reaches the LLM

## File Structure

```
pi-extension-better-exit-quit/
├── package.json
└── extension/
    └── index.ts      # The entire extension — one input hook, 12 lines
```

## How It Works

The extension registers a single `input` event hook:

```ts
const QUIT_WORDS = new Set(["exit", "quit"]);

pi.on("input", async (event, ctx) => {
  if (QUIT_WORDS.has(event.text.trim().toLowerCase())) {
    ctx.shutdown();
    return { action: "handled" };
  }
});
```

1. User types `exit` or `quit`
2. The hook matches the trimmed, lowercased text against a `Set`
3. `ctx.shutdown()` triggers pi's graceful shutdown sequence
4. `{ action: "handled" }` prevents the message from forwarding to the LLM

## Usage

Just type in the pi prompt:

```
exit
```

or

```
quit
```

No commands, no configuration, no setup. It just works.

## Design Decisions

- **Exact match only** — avoids false positives on messages like "don't exit yet" or "how do I exit vim"
- **No confirmation dialog** — mirrors standard terminal shell behavior where `exit` is immediate
- **Case-insensitive** — `EXIT`, `Quit`, `QUIT` all work
- **Intentionally minimal** — demonstrates that a genuinely useful extension can be 12 lines of code
