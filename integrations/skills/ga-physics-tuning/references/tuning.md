# Tuning through contrasting play

Choose an uncertain explanation that could change a design decision. Predict an observable difference between two plausible approaches and a result that would make you revise the explanation. Select both approaches from this game’s actions so the comparison addresses the design question.

## Choose an informative comparison

Try a reasonable low-effort strategy that ignores the cue. Repeating a short sequence can be stronger than holding one button. Compare it with an attentive player under two different conditions. Look at what remains possible after the move, including recovery. If both strategies win, compare cost, control and expressive range before changing the rules.

For a runnable comparison use [Ink and paper](../../ga-game-design/examples/print.html). A mask that protects blank paper removes the penalty for a wide stamp. A narrower stamp now needs a different purpose if choosing widths is meant to matter. Repeating Triple in several positions is a better challenge to the design than stamping one spot forever.

For a small deterministic puzzle, enumerate short patterns and inspect an unexpected success with physical inputs. For a variable game, preserve an unfamiliar starting state for later. If success follows memorizing a particular seed, try a new one before crediting a rule change.

Keep the initial situation, device and timing comparable. Preserve both complete input sequences and the build. If offered by the host, `compare_routes({entry, prefix, routes:[routeA, routeB]})` runs two author-selected input sequences using the `play_game` input format. The optional prefix supplies their shared opening. After an edit, use the receipt’s `replayRequest` to repeat the whole pair. The repeated input alone does not fix random game state. A seed or restored state helps when available. Otherwise inspect the starts and repeat enough to see whether chance explains the difference. A tool comparing route traces cannot decide whether the design is enjoyable.

The examples below are invented prototypes with calculated outcomes. Their values illustrate reasoning and need adapting to the game’s actual rules and intended experience.

## Pressure on a mining drill

Suppose gentle pressure removes 6 units of rock per second and adds 2 heat per second. Hard pressure removes 12 units per second and adds 12 heat per second. At 60 heat the drill stalls, removes no rock and cools at 6 heat per second until it reaches 20. There is no cooling while drilling. The player can change pressure immediately.

Starting at zero heat, the rules imply these outcomes.

| Rock to remove | Input | Completion time | What explains it |
| --- | --- | --- | --- |
| 48 units | Hold gentle pressure | 8 seconds | Finishes at 16 heat |
| 48 units | Hold hard pressure | 4 seconds | Finishes at 48 heat |
| 72 units | Hold gentle pressure | 12 seconds | Finishes at 24 heat |
| 72 units | Hold hard pressure | About 12.67 seconds | Drills 60 units, stalls for 6.67 seconds, then drills 12 |
| 72 units | Hard pressure for 4 seconds, then gentle | 8 seconds | Removes 48 then 24 units and finishes at 56 heat |

The mixed attempt gives the player a reason to watch heat and remaining rock. Play these inputs in the same seam and inspect the first stall, the pressure change and completion. If the hard attempt finishes early in the running build, inspect the implemented heat and stall rules before adjusting the limit. The calculation and runtime may disagree.

Suppose the pressure change is effective but players cannot anticipate it. A visible temperature band and a change in drill vibration could explain the approaching stall. Changing the heat limit would alter the challenge. Improving the cue would alter the information. Choose the change that addresses the observed cause, then repeat the original inputs and try a warm starting drill. Compare work completed, interruption and recovery in the context of the requested pace.

## A jump that always falls short

For a simple jump with vertical launch speed 8, gravity 20 and horizontal speed 4, returning to launch height takes `2 × 8 / 20 = 0.8` seconds. The horizontal range is `4 × 0.8 = 3.2` units. This assumes immediate launch, constant horizontal speed, no air control, equal landing height and no input forgiveness. Distances are between launch and landing collision positions for a point character. In a running game, account for the character's collision shape and the ledges when measuring the required travel.

A 3.4 unit gap exceeds that range. A 2.8 unit gap leaves 0.4 units of horizontal margin. Try both from the same launch position and speed. If both fail, capture takeoff and contact, then inspect input consumption, collision shapes and simulation timing. If only the wider gap fails, the geometry and trajectory may already explain the result.

For a separate early-input problem, a press 80 milliseconds before landing can be lost because the character is airborne. A 120 millisecond input buffer would retain that press and consume it on contact. Replay that timing alongside a press just after landing. Check that a held button produces the intended number of jumps. Buffering changes the accepted intention window, while the airborne trajectory still follows its movement rules. Choose geometry, motion or input changes according to the intended challenge.

## Predict the boundary of a change

Decide what the edit should change and what should remain difficult. A larger input area may rescue a near miss while a distant click stays invalid. A clearer timing cue may leave the original early press unsuccessful, yet let the player choose a later press. Preserve the original input for comparison, then observe that adjustment as a separate attempt. Author-selected successful timing establishes reachability. A player discovering it establishes learning.

## Read the result as a player would

A completion count, score, accuracy and rating can describe different things. Trace each displayed quantity to the events that update it. Compare a clean attempt with an attempt that recovers from a mistake or spends a different resource. Check whether the label, denominator, rounding and rating describe what actually happened, including the final screen. Identical completion can coexist with different efficiency. Decide whether that difference matters to the intended experience, and whether the player can perceive it.

## Keep the comparison interpretable

A useful record can be one short trace with the build, initial situation, held inputs and observation at the point of divergence. Include release timing for continuous controls. Identical action labels can produce different behavior when one test releases between moves and another holds them together.

Treat a changed camera, viewport, simulation speed or device as another condition. In games whose simulation slows under load, game time and elapsed wall time answer different questions.

After a focused edit, repeat the preserved routes on the changed build before selecting a new successful approach. Check the predicted difference and the effect on the other route. If the change does not produce the expected result, reconsider the cause, undo it or try another explanation. If it helps one route but removes the reason to choose the other, judge that tradeoff against the requested experience. Confirm the change and recheck other observed anomalies on the final files; one rescued attempt does not resolve them all.

Small calculations help reject an explanation or choose an experiment. They cover their stated assumptions. Repeat the relevant action in the actual build, inspect what the player can see and try a nearby alternative after the edit. For questions about understanding, effort or enjoyment, use [play review](../../ga-playtest-research/references/play-review.md) to observe a player.
