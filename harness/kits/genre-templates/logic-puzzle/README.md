# Logic puzzle

Trace each signal through a three-wire patch board and light every marked socket. Two authored boards lead into a seeded final board. The shift ends after three tests.

From a source checkout, run:

    node harness/cli/ga.mjs serve harness/kits/genre-templates/logic-puzzle

Use the in-game language button to switch between English and Simplified Chinese. Append ?seed=17 to replay a generated board. Each operation consumes one move. Undo removes the last plug. The opening teaches one plug, then the goal line names the next mark to light and leaves the plug choice to you. Each hint level costs one move: it points to a probe, explains its required input, then suggests a move or an undo. Closing a hint is free, and the Hints setting turns them off. After a result, retry the same boards or generate a new final layout.

## Looks

    node harness/cli/ga.mjs init .ga-tmp/logic --template logic-puzzle --pack cozy-pixel

Use `cozy-pixel`, `ink-and-paper` or `bold-comic` for the same boards and controls. The template is materials with placeholder title and subtitle. Sound is off on entry and can be enabled in the workbench.

## Variants

    node harness/kits/genre-templates/build.mjs logic-puzzle curtain .ga-tmp/curtain
    node harness/kits/genre-templates/build.mjs logic-puzzle snowline .ga-tmp/snowline

The curtain sample uses Ink & Paper for a backstage cue-light tester. The snowline sample uses Cozy Pixel for a ridge beacon patch bay. Each variant has its own source order, probe layouts, bay masks and generated-board settings.

In rules/<theme>.json, masks use bit 1 for straight, bit 2 for cross lanes 1–2, and bit 4 for cross lanes 2–3. Probes use [one-based bay, zero-based output lane, zero-based input identity]. Lane order starts at the top. For generated boards, each tap lists a bay and the output lanes to mark. The generator takes those readings from a seeded valid connection. The verifier accepts every physically satisfying layout.

In a generated package, edit `game/data/rules.json` for board data. The solver and simulation sources are `game/data/solver.mjs` and `game/data/domain.js`. From that package, run `node build-rules.mjs` to rebuild and `node build-rules.mjs --check` to verify the generated `game/rules.js`. Run `node --test harness/kits/genre-templates/logic-puzzle/rules.test.mjs` from the checkout to test the resolver and generator.
