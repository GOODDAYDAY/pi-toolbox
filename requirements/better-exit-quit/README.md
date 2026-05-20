# better-exit-quit — Type-to-Exit Session Shutdown

## Domain Description

When a user types exactly `exit` or `quit` into the pi prompt, this extension intercepts the input and triggers a graceful shutdown of the pi session. The message is consumed so it never reaches the LLM, mirroring the familiar `exit` behavior of a terminal shell.

The extension is intentionally minimal — a single input hook, 12 lines of source — and prioritises exact matching over heuristics to avoid false positives.

## User Stories

### US-01: Exit session by typing "exit"

**Actor:** pi user

**Scenario:** The user wants to end the current pi session.

```
Given the user is in an active pi session
When the user types "exit" as the complete message
Then the pi session shuts down gracefully
And the message is not sent to the LLM
```

### US-02: Exit session by typing "quit"

**Actor:** pi user

**Scenario:** The user wants to end the current pi session using an alternative keyword.

```
Given the user is in an active pi session
When the user types "quit" as the complete message
Then the pi session shuts down gracefully
And the message is not sent to the LLM
```

### US-03: Case-insensitive matching

**Actor:** pi user

**Scenario:** The user types the exit command with varying capitalisation.

```
Given the user is in an active pi session
When the user types "EXIT", "Quit", "QUIT", or any case variation of "exit" or "quit"
Then the pi session shuts down gracefully
```

### US-04: Whitespace-tolerant matching

**Actor:** pi user

**Scenario:** The user types the exit command with accidental leading or trailing spaces.

```
Given the user is in an active pi session
When the user types " exit ", "  quit" or any trimmed variation of "exit" or "quit"
Then the pi session shuts down gracefully
```

### US-05: Non-matching input does not trigger shutdown

**Actor:** pi user

**Scenario:** The user types a message that happens to contain "exit" or "quit" as part of a larger sentence.

```
Given the user is in an active pi session
When the user types a message that contains "exit" or "quit" but is not exactly "exit" or "quit"
(e.g. "don't exit yet", "how do I quit vim")
Then the pi session continues normally
And the message is forwarded to the LLM
```

## Domain Refresh Result

- **domain**: better-exit-quit
- **status**: created
- **stories_added**: US-01, US-02, US-03, US-04, US-05
- **ambiguities**: none
