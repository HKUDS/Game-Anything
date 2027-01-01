# Three Glass Jars · independent play

Three separate agent contexts played the Chinese desktop build at 1100 × 720. The author made a fresh `ga blind-pack games/garden` for each. A trusted local adapter forwarded ordinary inputs to `player-view` and returned only its progress and JPEG. Each agent had instructions to use that adapter alone. This was procedural isolation within the shared machine. No human preference, paid provider comparison or formal blind verdict was measured.

| Run | Decision and result | Evidence |
| --- | --- | --- |
| Original at `9f2d2a16` | First garden solved in two pours. The agent said it guessed when a pour stops. In garden 2 it repeated left → right → middle twice and won in four pours. It wanted to continue but cited the input budget. | [Calls and report](before/play.json) · [opening](before/01.jpg) · [halfway](before/06.jpg) · [win](before/07.jpg) |
| Author replay | Replayed call 2 on the edit. The same two clicks now predict that jar 2 will fill. This checks the cue only. | [Original](before/02.jpg) · [current](replay.jpg) · [timed inputs](replay.json) |
| Fresh player | Selected left, read the two capacities, predicted the remainder and solved in two. Stopped at the first win. No second-garden observation. | [Calls and report](after/play.json) · [selection](after/02.jpg) · [result](after/04.jpg) |
| Additional fresh player | Asked to try two stages if possible. Read the fill cue, solved in two then four, and described temporarily moving away from the middle jar's target. The opening repeated across gardens. Continuation was prompted. | [Calls and report](extended/play.json) · [cue](extended/02.jpg) · [new goal](extended/05.jpg) · [return pour](extended/08.jpg) · [win](extended/10.jpg) |

The first run used the existing guest host. Its private record was carried into the installed creation host for replay and the second invitation. The additional player used a separate history and the same edited build. Reports are verbatim. Call numbers identify end-of-batch frames. The endpoint text is author-side diagnostic data. The game may continue animating between calls.

## What changed

The original text explained selection but omitted the automatic stopping rule. The edit names both limits and previews which one will stop the current pour. The first move already worked before the edit. These observations cannot establish a higher success rate.

For garden 2, keep capacities 5/3/2 and a four-pour optimum. Change the target from 1/3/1 to 4/0/1. The old repeated inputs now leave the middle jar full. The new player filled the middle jar, moved two units right, returned those two left and transferred the remaining unit right. This creates a different second-half decision, while the first two pours still match garden 1. The changes were tested together. Neither enjoyment nor retention is established.

## Recheck

Run `node eval/independent-player/check.mjs` from the repository root with dependencies and Chromium installed. The check first replays the original win. Only the second garden repeats a four-key block twice. The author gets a suggestion to test a different plan. A local `win` leaves the overall outcome unknown. The check then applies the [two edits](garden.patch) to a temporary copy of the game. The catalog game stays unchanged. Both the original and edited builds lack the full portfolio API (including `legalActions` and `snapshot`) and fail `ga verify --profile portfolio --level auto`. The old route must now fail and the new route must win in four pours. The shared opening alone should trigger no warning. This uses a pre-existing patch, so it does not measure whether an AI can design the change. It uses game state for assertions. For another blind test follow [the host instructions](../../integrations/HOSTS.md) and withhold this directory and all author guidance from the player. Keep device, language and stage coverage comparable. The remaining gardens, mobile layout, English comprehension and human replay interest were outside these observations.

See [other cases](cases.md) for incomplete runs and the limits of scripted evidence.
