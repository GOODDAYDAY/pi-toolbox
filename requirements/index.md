# Pi Toolbox — Requirements Index

Pi Toolbox is a utility extension pack for pi. This directory uses requirement-driven development domain docs to record what the code actually does.

## Architecture

See [architecture.md](architecture.md) for cross-cutting patterns, interface contracts, glossary, and key decisions.

## Domains

| Domain | Path | Description |
|:---|:---|:---|
| model-stats | [model-stats/README.md](model-stats/README.md) | Live token/cost tracking: usage listener, footer rendering, /stats command, persistent storage |
| better-copy | [better-copy/README.md](better-copy/README.md) | Interactive clipboard copy with text cleaning and OSC 52 fallback |
| better-exit-quit | [better-exit-quit/README.md](better-exit-quit/README.md) | Type-to-exit: "exit" or "quit" triggers session shutdown |
| read-claude-md | [read-claude-md/README.md](read-claude-md/README.md) | CLAUDE.md auto-discovery and injection with cascade priority |

## Conventions

- User stories use `US-XX` format, written from an actor's perspective
- Acceptance criteria use Given/When/Then
- No status markers — documents describe what the code IS now
- Section headings in English; prose may be Chinese
- `[NEEDS CONFIRMATION]` marks anything ambiguous
