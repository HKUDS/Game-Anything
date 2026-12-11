# Conveyor sorting (realtime threshold sort)

A realtime sorting template. Items ride a belt toward a three-way gate. Each item carries one measured value. Two inclusive lower boundaries split the range into three bins. The player flips the gate before the item crosses the striped cutoff; after the stripe the gate keeps its route for that item. The belt speeds up for the second half of the shift. The same rule kernel, action space, observation and reward serve every theme. A theme changes only its data, copy and art.

| Theme | Domain and rule | Look |
| --- | --- | --- |
| `default` | Apples by diameter, under 60 mm, 60–71 mm, 72 mm and up | Warm packing shed |
| `cider` | Cider apples by diameter on a faster belt | Cozy Pixel, lantern-lit mill |
| `mail` | Mail by weight band, with cuts at 101 g and 751 g | Travelling post-office carriage |
| `airport` | Checked bags, with cuts at 24 kg and 33 kg | Bold Comic, baggage hall |

```sh
node harness/cli/ga.mjs init .ga-tmp/apple-sort --template conveyor-action --pack cozy-pixel
node harness/cli/ga.mjs init .ga-tmp/mail-sort --template conveyor-action --theme mail --pack ink-and-paper
node harness/cli/ga.mjs init .ga-tmp/bag-sort --template conveyor-action --theme airport --pack bold-comic
node harness/cli/ga.mjs serve .ga-tmp/apple-sort
node harness/cli/ga.mjs arena .ga-tmp/apple-sort --split heldout --n 64 --policies informed,random
```

Tap a bin or press keys 1–3. The latest press is sampled at the next fixed tick. The belt runs on its own only while a person plays; a Game API caller that steps or restores the game drives the clock itself until the next tap or key. Escape toggles pause. Select the language in the top bar or append `?lang=en` or `?lang=zh-CN`. Append `?seed=17` for a seeded run. With `?fast=1`, the clock is manual and each click advances one deterministic tick.

## What the scene shows

A dial above the belt reads the current item's value and matches the three bands to the bins. The gate lamp shows whether the route is set, switching or locked. Items slide down the active chute and pile up in the bins. Three workers react to each landing. The belt speeds up in the second half, and the quota meter warns when the items left leave little room for a miss.

The three named looks share scene positions and timing. Cozy Pixel uses stepped silhouettes and slatted wood, Ink and Paper uses paper grain and rounded woven containers, and Bold Comic uses faceted shapes, halftone and inked bursts. The template stages the selected pack's audio and sends separate input, contact, pressure, sorting and result events.

## Make a theme

1. Copy `rules/default.json` to `rules/<theme>.json`. Set two ascending `cuts` (inclusive lower bounds of bins 2 and 3), the seeded `sizes` (include both sides of each boundary), two `opening` values that fall in bins 1 and 2, the tick, settle and travel times and the three tier quotas.
2. Copy `theme.json` to `themes/<theme>/theme.json`. Give it a slug `id`, a `domain`, a 2D style `pack`, both locale tables, the first-look answer key and a `knowledge` block (goal, misconception, source URL, verification, boundary, camera) for the new domain.
3. Set `art.item` to `apple`, `letter` or `bag`. The materializer binds that symbol and the localized noun and cues to the payload role in `game/data/content.json`. Keep the existing art fields when authoring a theme for the shared action materializer.
4. For a theme backdrop, add `wide.webp` and `tall.webp` to `art/<theme id>/`, with both prompts in `provenance.json`. The implicit theme route ships these backdrops. An explicit `--pack` draws its own scene and cast.

The verifier scores correct sorts and checks the tier quota. [Visual and rule references](references.md).
