# Read Claude MD — Domain Requirements

## Domain Description

The read-claude-md extension automatically discovers and injects CLAUDE.md instruction files into the agent's context. On session start, it searches for CLAUDE.md files from the global scope (user home directory) and the project scope (current working directory upward to filesystem root), following a cascade precedence from farthest to nearest. Discovered file contents are injected as a conversation message before the main agent starts, so the model receives user and project instructions without manual intervention. A `/claude-md` command lets users inspect which files were loaded and their scope assignments.

---

## User Stories

### US-01: Global CLAUDE.md loading

As a user, I want my global CLAUDE.md located at `~/.claude/CLAUDE.md` to be automatically discovered and loaded, so that my personal cross-project preferences and conventions are always available to the agent.

**Acceptance Criteria**

- Given the file `~/.claude/CLAUDE.md` exists, when a session starts, then the file is discovered with scope "global" and its contents are injected into the agent context.
- Given the file `~/.claude/CLAUDE.md` does not exist, when a session starts, then the extension silently skips it without error.

---

### US-02: Global rules directory loading

As a user, I want all markdown files inside `~/.claude/rules/` to be automatically discovered and loaded with global scope, so that I can organize my global instructions into multiple focused files.

**Acceptance Criteria**

- Given the directory `~/.claude/rules/` exists and contains `.md` files, when a session starts, then all those files are discovered with scope "global".
- Given the directory `~/.claude/rules/` does not exist, when a session starts, then the extension silently skips it without error.

---

### US-03: Project-level CLAUDE.md discovery

As a user, I want the extension to search for CLAUDE.md files by walking upward from my current working directory to the filesystem root, so that project-level, team-level, and organizational instructions are discovered from any depth.

**Acceptance Criteria**

- Given the current working directory is a subdirectory of a project that has a `CLAUDE.md` file in an ancestor directory, when a session starts, then that file is discovered with scope "project".
- Given no `CLAUDE.md` file exists in any ancestor directory, when a session starts, then the extension silently continues without error.
- Given multiple `CLAUDE.md` files exist along the upward path, when a session starts, then all of them are discovered, ordered from farthest ancestor to nearest.

---

### US-04: Hidden dot-claude directory in projects

As a user, I want the extension to also search for `.claude/CLAUDE.md` and `.claude/rules/` at every directory level on the upward walk, so that I can keep project instructions in the conventional `.claude/` directory structure.

**Acceptance Criteria**

- Given a directory on the upward walk contains `.claude/CLAUDE.md`, when a session starts, then that file is discovered with scope "project".
- Given a directory on the upward walk contains `.claude/rules/` with `.md` files, when a session starts, then those files are discovered with scope "project".

---

### US-05: Local-only configuration files

As a user, I want `CLAUDE.local.md` files to be discovered with scope "local" (taking precedence over global and project scopes), so that machine-specific or environment-specific overrides are separate from shared project instructions.

**Acceptance Criteria**

- Given a `CLAUDE.local.md` exists in any directory on the upward walk, when a session starts, then that file is discovered with scope "local".
- Given no `CLAUDE.local.md` exists, when a session starts, then the extension silently continues without error.

---

### US-06: Deduplication by absolute path

As a user, I want the same file to never be loaded twice even if it matches multiple discovery rules, so that the context is not polluted with duplicate content.

**Acceptance Criteria**

- Given a file path could be discovered through multiple rules (e.g., both `CLAUDE.md` and `.claude/CLAUDE.md` resolve to the same file via symlink or the same path), when a session starts, then that file appears only once in the loaded list.

---

### US-07: Automatic injection before agent start

As a user, I want all discovered CLAUDE.md files to be injected as a structured section into the agent's context before the main agent begins work, so that the model follows my instructions without needing an explicit `read` command.

**Acceptance Criteria**

- Given one or more CLAUDE.md files were discovered, when the main interactive agent is about to start, then a conversation message containing the full list and contents of all files is injected into context.
- Given no CLAUDE.md files were discovered, when the main interactive agent is about to start, then no injection occurs.
- Given the session has already received injection and the current working directory has not changed, when another agent cycle starts, then injection is skipped to keep the system prompt stable.

---

### US-08: Sub-agent exclusion

As a user, I want only the main interactive session to receive CLAUDE.md injection, so that sub-agents (which may have different working directories) do not waste tokens or destabilize the prompt cache.

**Acceptance Criteria**

- Given a sub-agent session starts, when it triggers the before-agent event, then no injection message is created.
- Given a main interactive session triggers the before-agent event, when it has a user interface, then injection proceeds as normal.

---

### US-09: Session-start notification

As a user, I want to see a notification when the session starts telling me how many CLAUDE.md files were loaded, so that I can confirm my configuration was picked up.

**Acceptance Criteria**

- Given one or more CLAUDE.md files were discovered on session start, then a notification is shown with the file count.
- Given zero CLAUDE.md files were discovered, then no notification is shown.

---

### US-10: Inspect loaded files via command

As a user, I want to run a `/claude-md` command to see which CLAUDE.md files are currently loaded along with their scopes and the current working directory, so that I can verify discovery order and debug unexpected behavior.

**Acceptance Criteria**

- Given the `/claude-md` command is issued and files are loaded, then a notification shows the current working directory and a numbered list of loaded files with their scope labels.
- Given the `/claude-md` command is issued and no files are loaded, then a notification indicates that no CLAUDE.md files were found.
- Given the current working directory has changed since last discovery, when the `/claude-md` command is issued, then discovery is re-run against the new directory before showing results.
