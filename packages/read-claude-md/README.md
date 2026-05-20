# pi-extension-tool-read-claude-md

> Automatically discover and inject `CLAUDE.md` instructions from both global and project scopes.

## Features

- Loads global `CLAUDE.md` from `~/.claude/CLAUDE.md`
- Walks upward from the current working directory to discover project-level `CLAUDE.md` files
- Injects discovered file contents into the system prompt before the agent starts
- Provides `/claude-md` command to inspect what was found
- Deduplicates repeated paths and preserves scope order

## Discovery Rules

The extension scans these locations:

1. **Global scope**
   - `~/.claude/CLAUDE.md`

2. **Project scope**
   - `CLAUDE.md` in `ctx.cwd`
   - then parent directories upward until filesystem root

Example:

If current working directory is:

```text
/Users/me/work/app/packages/web
```

The extension checks:

```text
/Users/me/.claude/CLAUDE.md
/Users/me/work/app/packages/web/CLAUDE.md
/Users/me/work/app/packages/CLAUDE.md
/Users/me/work/app/CLAUDE.md
/Users/me/work/CLAUDE.md
/Users/me/CLAUDE.md
/Users/CLAUDE.md
/CLAUDE.md
```

Only existing files are loaded.

## Injection Behavior

Before each agent run, the extension appends a section to the system prompt containing:

- which `CLAUDE.md` files were loaded
- the full contents of each file
- ordering from global to nearest project scope

This means the model receives the instructions automatically without needing to manually call `read`.

## Command

```text
/claude-md
```

Shows:
- whether the extension found any `CLAUDE.md`
- the current working directory
- the loaded file list in precedence order

## File Structure

```text
pi-extension-tool-read-claude-md/
├── package.json
├── README.md
└── extension/
    └── index.ts
```

## Design Notes

- File reads use synchronous fs APIs because the file count is tiny and discovery is fast
- Discovery runs on `session_start`
- Prompt injection runs on `before_agent_start`
- A refresh also runs lazily on `before_agent_start` in case cwd-related state changed after session start

## Limitations

- Currently only supports the global file at `~/.claude/CLAUDE.md`
- Injects full file contents; extremely large `CLAUDE.md` files will increase prompt size
- No frontmatter or conditional-path filtering; every discovered file is injected as-is
