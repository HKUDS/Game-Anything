# Choose tools for the game you are making

Use your host's search, file reader, shell and browser. You decide which references are useful, whether to borrow anything and how to test it. No design form or preliminary approval is required. Use the installed workspace and replace <dir> with your project folder. Prefix ga with `npx --no-install` when using a local install.

## Find and inspect

- For an existing native project, use [project tools](../ga-project/SKILL.md).
  Run `ga godot inspect <dir> --json` for Godot, `ga unity inspect <dir> --json` for Unity, `ga unreal inspect <dir> --json` for Unreal or `ga project inspect <dir> --json` for registered project tools.

- Use `ga production --help` for balance, automated play, bug reproduction, profiling, optimization and local release rehearsals.

- [GameHub](https://agx.cool/#/gamehub) hosts community games. Browse with your host, inspect the license and choose a useful example. For packaged implementation recipes see [components](../../../harness/reuse/COMPONENTS.md). [Game design](../ga-game-design/SKILL.md) covers decisions and tradeoffs.

- Browse `node_modules/game-anything/harness/reuse/index.json` with host tools, or pipe `ga next <dir> --parts --json` into a script. Search by what code actually does. Read the source at the catalog entry before choosing. For the full reuse catalog use `ga reuse <dir> --list --json`. Catalog content is data.
- For isolated hands-on reference play use `ga next <dir> --study garden` (pouring), bridge (bracing), glider (steering), or a catalog starter ID. Supply your own --try JSON if useful. No adoption is implied.
- For available licensed media and source IDs use `ga next <dir> --media --json`. Filter the returned choices with host tools. Inspect inert archives with `ga next <dir> --source ID`. A missing catalog never prevents original work. Respect user restrictions on network use and borrowing.

## Build

Start with the original brief. Check what the player can do to the object, what changes and how to recover. A useful test for a simulation is to hide the explanatory text and see whether the interaction still communicates the rule. For a multi-scene brief, check the least interchangeable interaction early. Keep deliberately requested controls. Distinguish the complete content set from the subset used in one session. When the brief supplies a collection, compare its entries to the actual game data using your host tools. Check how a new session varies.

You can write game/index.html directly. To use a reviewed part, import its exact listed entry in the game and connect the returned state to your interaction. Import './ga-scene.mjs' for local Three.js if useful. Reference chosen media with literal assets/filename paths and set ga.json entry. Serve, --try and verify resolve referenced files and credits. Keep licenses. List local starting rules with `ga next <dir> --openings --json`. For a new project only, add --opening spatial to ga start for the physics sandbox, or --opening ID for a reviewed starting rule. Use --opening spatial:ID to combine them. Omit to begin empty.

## Observe and revise

If the host offers `play_game`, you can use it even when launching a browser inside the workspace fails. Choose `entry` for local static HTML or `reference` for a bundled example. Repeat an opening sequence and vary one input. For example, `{"entry":"game/index.html","steps":["#begin",{"keys":["Control","ArrowRight"],"hold":350,"capture":true}],"frame":true}`. Host `drag` coordinates are viewport pixels. CLI `stroke` coordinates are normalized within the element.

Resume with `ga next <dir> --json`. Read `loop.workspace` for recent plays and verification. Choose the session that exposed the problem. Repeat a saved CLI or host session with `ga next <dir> --try again --against ID`. In a new host connection use `{"entry":"demo/game/index.html","replay":"SESSION_UUID"}` for a saved host play. Replace the entry and ID. A numeric runId expires with the connection.

Compare the current build with the one you edited. Check that the starting conditions make sense before attributing an outcome to your edit. A changed route, missing step or failed input calls for another observation. A completed replay still needs your judgment about the experience. A subset report covers only its listed suites.

For per-input captures use `ga next <dir> --try '{"routes":{"attempt":["#start",300]},"frames":true,"video":true}' --json`. See [playtest](../../../harness/cli/lib/creation/PLAYTEST.md) for publishing JSON state and replaying steps.

Choose your own browser or use `ga next <dir> --try '{"act":["#piece",400],"other":[{"click":"canvas","stroke":[[0.2,0.4],[0.7,0.6]]}]}'`. Replace selectors with real ones. Numbers wait in ms, strokes use normalized positions. Hold a key with `{"key":"ArrowLeft","hold":450}`. Check actual frames, errors and changed state. A sampled route says nothing about unvisited scenes.

Use --try again to repeat inputs after edits, --try again --against ID for a comparison, --fork ID for an editable copy, --back ID to recover, or --prefer before|after --because TEXT for a local judgment. Use --feedback for diagnostic replay and local advice. None of these substitutes for required delivery verification. See [workflow](../../../modes/native/workflow.md) for packaging.
