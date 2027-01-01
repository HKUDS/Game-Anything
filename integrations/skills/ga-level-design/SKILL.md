---
name: ga-level-design
description: Design spatial layouts, encounters, progression, puzzle dependencies, pacing, checkpoints and retry difficulty. 关卡与节奏。 Not for release administration.
---

# Separate learning from endurance

Find the smallest skill the next situation assumes. Give the player a readable place to try it. Change one condition to test transfer, then combine demands when the combination itself is interesting. Repeating an identical solution with less time mostly tests execution.

Trace the safe route and what a tempting detour costs. A locked shortcut teaches navigation only if the player can recognize the place when they return. Compare sightlines in both directions. A threat just beyond a forced camera cut gives no opportunity to prepare.

Count new demands and recovery time separately. A quiet planning interval can carry a hard decision. Measure the time from an error to the next useful attempt, including repeated travel and dialogue. [Difficulty and retries](references/levels.md).

[Players pass the lesson and stall at the next encounter](references/transfer.md)

## Further reading

[difficulty](references/difficulty.md) · [encounter patterns](references/encounter-patterns.md) · [levels](references/levels.md) · [pacing](references/pacing.md) · [spatial](references/spatial.md)

[Encounter planning, content data and the level editor](workflow.md)

## Replay the old policy

Hold the player's reasoning fixed across situations, even when coordinates change. Compare a safe and a risky line before and after the new constraint. Record the cue, what is lost, the recovery option and which choice you would now make. In a routing puzzle, vary the destination or the order in which switches close. In a race, a wet bend can favor braking early while a dry passing lane rewards carrying speed. A longer route to the same solution or a missed coordinate alone provides no evidence of a new decision.

When controls stay comparable, compare_routes accepts two setups and two routes. Each setup is a sequence of ordinary inputs from the opening. Both routes run after each setup. Check that both situations were reached. Inspect the frames for the contrast even if the published outcomes differ.

## Test the old solution, including shortcuts

Read `inputEvidence.winningPatterns` as a playtest lead. A period counts controls within one level. A `fromLevel` means two clears used the same full input sequence. Waits are ignored. Check what the controls actually did and whether timing or mastery makes the repetition intentional. If the player can skip the intended decision, change one visible cost or constraint. Replay both plans with the same controls and budget, then ask a fresh player where their plan changed.

Keep the old goal configuration and try to reconstruct it from each new start. Also try the same reasoning with controls remapped. A fresh layout can defeat recorded coordinates while rewarding the identical plan. For discrete levels, compare the sets of successful configurations where practical. A common solution invites a memorization test. Disjoint sets still allow trivial one-move answers.

In a rescue game, first teach the player to open a sluice and float a raft. Next, show that opening it strands a second passenger. Compare boarding first with opening first, including the cost of the return trip. Then test the last legal move, recovery after a wrong commitment and a restart at the new checkpoint. Show where and why the old plan starts losing value.

When a game can identify a winning configuration, publish a stable solutionKey with the won state and numeric level. Derive it from meaningful choices in the actual rules. Exclude the level number, elapsed time and cosmetic changes. A repeated key is a reason to investigate. Distinct keys alone cannot demonstrate depth.

## Change the value of a choice

Give the first encounter a forgiving route. In the next, change one visible constraint so an overlooked plan earns something useful. In the last, let an earlier commitment affect what the player can afford. A blocked path can teach a rule but only tests compliance when it leaves one legal click. Test whether the player can adapt in two ways. Keep the best short encounter when another stage only repeats instructions.

Separate navigation clicks from gameplay in the test record. Try a mistake, pay for recovery, and verify the restored position and remaining allowance. A closed dialog alone does not prove recovery.

## Vary the question across encounters

Sketch the likely action sequence with the artwork hidden. In the next encounter change what the player must predict. An early commitment could remove a rescue option later. A reserve kept for that rescue could cost a bonus now. Carry one visible consequence across the boundary. Give the player a chance to exploit the new situation before adding pressure. Keep inputs stable.

Test a single repeated move with one emergency switch and an alternating pair. Record the final payout compared with a deliberate plan. A cheap survival route can be good accessibility if planning earns a genuinely different outcome. Avoid an extra confirmation, a moving button or a forced interlude to defeat a test. Check the blind player's reasons before claiming variety.

## graybox production bundle

Use `ga project invoke --tool graybox --operation build --input input.json --out NEW --json`. Preserve manual anchors and replay measured steps after each patch. See `harness/cli/lib/project/production/DESIGN.md` and `examples/graybox.json`.
