---
name: ga-environment
description: Build and evaluate a Game-Anything environment with shared browser and headless rules, tasks, difficulty, seat views, verifiers, and reproducible policy comparisons. Not for rendering or player-facing copy.
---

# Game environments

Define the observations the player could obtain and the actions the rules accept. Reproduce a short trace in the browser and headless environment. Check terminal state and reset before training.

[Game environments](workflow.md)

## Local task authoring

Run `ga environment init DIR` in a new directory for a rules-only courier, or on a copy of a game with ga.json, LICENSE and shared game/ga-kernel.js and game/rules.js. Existing sorter, traffic and the rival market scenario have recorded input recipes. For other games fill cases.json with success, failure and truncated action arrays plus one illegal input. For simultaneous turns use {"moves":{"left":"wait","right":"wait"}}. Set the scenario, difficulty and action units in task.json. Match the participating seats. The local host is trusted with all seats. Each player must receive only its projected observation.

Use `ga environment init DIR native` for the Godot harbor. Set GA_GODOT to the executable. For a different trusted Godot scene supply native.json, driver.gd and LICENSE in the project copy. List flat project filenames, privateAssets, actions, goal, maxSteps, units and id. The headless SceneTree driver reads reset or one action per line, runs fixed 60 Hz physics, then prints TASK followed by JSON containing x, y, z in metres and event playing, won or lost. Use the generated driver as the editable reference. Private files stay out of the pack. Bind matching files with GA_SCENE_ROOT. Never run unreviewed scene code.

After changing code or the native manifest run `ga environment refresh DIR 2.0.0` with a new major version. Recheck the generated defaults and cases. Use `ga environment check DIR` then `ga environment pack DIR NEW_DIR`. Verify independently with `node NEW_DIR/run.mjs replay`, `node NEW_DIR/verify.mjs` and `python3 NEW_DIR/verify.py`. This exercises actual transitions and reset budgets. For interactive local clients use `ga environment serve DIR` over the existing JSON Lines protocol. Keep hidden evaluation inputs separate. A rules replay cannot certify a browser build.
