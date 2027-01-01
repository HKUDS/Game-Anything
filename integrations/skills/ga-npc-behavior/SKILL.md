---
name: ga-npc-behavior
description: Model NPC perception, patrols, rivals, believable reactions, planning, state transitions and deadlock recovery. 敌人 AI、NPC 行为与对手决策。 Not for release administration.
---

# Make intent observable

Track sensed information, memory lifetime, goal and current commitment separately. When a guard loses sight, remember a location for a bounded interval. Change the hidden player's path while preserving the guard's observations and random state. A different next turn may reveal accidental omniscience.

For two workers heading to one station, distinguish intent from a claim. Show the glance or gesture that precedes a commitment. Resolve simultaneous claims once. Release on cancellation, timeout or loss of access. A short commitment window can prevent oscillation when scores are nearly tied.

Block the route after intent is visible. Watch for a legible change of plan and check the abandoned resource can be claimed again. If surprise is intended, preserve a cue the player can recognize on a later encounter.

[The enemy seems to cheat or forces a single response](references/counterplay.md)

## Further reading

[characters](references/characters.md)

[Perception, hysteresis and blocked plans](references/implementation.md)

[NPCs and opponents](workflow.md)

## society production bundle

Use `ga project invoke --tool society --operation build --input input.json --out NEW --json`. Compare split saves with uninterrupted social simulation. See `harness/cli/lib/project/production/DESIGN.md` and `examples/society.json`. Reuse the saved rules when resuming a world and review legacy timeline digests before migration.
