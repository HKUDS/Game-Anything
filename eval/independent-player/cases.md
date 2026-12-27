# Where the play loop fell short

These are selected observations from development builds. The model sessions used Doubao Seed 2.1 Pro. There were no human participants. The [garden study](README.md) shows the complete sequence of first play, edit, replay and fresh play.

## Lighthouse

The first player entered the game but no ships appeared. The author found an undefined variable in ship creation. After the fix and the addition of a turn preview using [turn-ledger](../../harness/reuse/community/turn-ledger/index.mjs), a [new player](lighthouse/after/play.json) could act but rescued zero of three ships. Compare the [opening](lighthouse/after/01.jpg) and [last observation](lighthouse/after/07.jpg). The operator helped apply the generated patch. Multiple things changed together, so the effect of the preview on strategy is unknown.

## Theatre

The first player chose to stop after eight frames. The fresh player saw [18 frames](stage/after/18.jpg) starting [here](stage/after/01.jpg). Sixteen clicks and sixteen waits exhausted the old 32-input history. Two retries in act two started with the same pair of clicks. The [filtered record](stage/after/play.json) keeps only requested steps and published state for the retry regression. It cannot establish boredom or a complete win. The experiment needed manual continuation to obtain the second report.

## Deep-space radio

The unattended author run stalled before a player entered. A scripted strong-signal route cleared all three nights in the [draft](radio/controls/draft/strong.json) ([screen](radio/controls/draft/strong.jpg)). In the [last build](radio/controls/game/strong.json) ([screen](radio/controls/game/strong.jpg)), Continue returned to night one. The game wrote `won` while progression expected `cleared`. Neither a successful tool call nor the first win establishes campaign completion.

## Regression inputs

[Browser input tests](../../harness/cli/test/input-evidence.test.mjs) also use recorded routes for [transfer](transfer/controls), [level reuse](native-art/levels.json) and [delivery with and without asset input](arena/controls/delivery). These comparisons check sampled moves and reported outcomes. They cannot certify balance or player preference.
