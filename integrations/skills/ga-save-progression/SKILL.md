---
name: ga-save-progression
description: Handle saves, retries, persistence, migration, progression unlocks and duplicate rewards. 存档与进度恢复。 Not for release administration.
---

# Restore the choice, including its costs

Separate episode state from campaign grants and preferences. Save at a committed boundary with the random state, pending effects, timers and schema version. Give durable grants a stable identity. Reloading on either side of an award must not duplicate it.

Compare playing straight through with resuming just before a choice. Give both the same next input and compare available options and results. Reset held input on resume. Check pause time and clocks across a background tab.

Test missing storage, interrupted writes, old data and an unknown future version. Keep the recoverable copy until migration succeeds. A failed local save should be visible without destroying the current run.

[A resumable reward transaction](references/implementation.md)

[Saves and progression](workflow.md)

## loadout production bundle

Use `ga project invoke --tool loadout --operation build --input input.json --out NEW --json`. Keep the old slot and re-import migrated saves to check idempotence. See `harness/cli/lib/project/production/DESIGN.md` and `examples/loadout.json`.
