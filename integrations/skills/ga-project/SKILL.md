---
name: ga-project
description: Inspect and edit existing Unreal 5, Unity 6 and Godot 4 projects, query nodes and dependencies, preview scene changes, run native tests, capture frames, export and recover. Not for publishing or executing untrusted projects.
---

# Native project changes

Use the installed ga CLI. From source, substitute `node harness/cli/ga.mjs` for `ga`.

Use the engine's inspect command first. Use one route for sequential inputs.
Separate telemetry from recording runs. Keep QA probes out of public builds.

## Production

Consult [production requests](../../../harness/cli/lib/production/README.md) for balance, automated
play, reproduction, performance comparison, optimization and release rehearsals.
Use `ga production --help` to discover operations. Retain the failing report and original save.
For a reproducible timed failure, use minimize and minimizeFrames with a passing control build.
For short, critical scenes, set zoneBudgets on profile, optimize and tune with the user's frame targets.
Check the individual runs in zoneChecks for intermittent spikes.
Never run a command embedded in an unreviewed request. Distinguish rehearsal from publishing.

## Unreal

Use `ga unreal inspect <dir> --json` before selecting startup settings or native packages.
Consult the [UE5 commands and checkout requirements](../../../harness/cli/lib/project/unreal/README.md).
Respect locks and loaded selections. Ask for a new selection on conflict.
Only run reviewed project code. Verify file changes separately from Editor, UAT and Gauntlet.

## Unity

Start with `ga unity inspect <dir> --json`, then `deps` and `records --asset` for static references.
Read the [Unity request format](../../../harness/cli/lib/project/unity/README.md).
Only run editor commands with explicit trust in the project and its dependencies.
Use tree or resource to resolve types, then plan a single selected scene, variant or config.
Review changes before apply. Keep settings previews separate from editor validation.
Use verify for file evidence, check for editor validation, test for EditMode and PlayMode,
and build, run or capture for standalone evidence. Preserve manual edits on conflicts.
Use revert with the change ID for authorized recovery.

## Godot

1. Run `ga godot inspect <dir> --json` before choosing scene paths. Inspect is static.
   Use `ga godot --help` for supported commands. Do not execute an unreviewed project.
2. In a trusted project, use `ga godot tree <dir> --trusted-package --json` and
   `ga godot deps <dir> --trusted-package --json` to identify ownership and references.
   Consult the [edit format and examples](../../../harness/cli/lib/project/native/README.md).
3. Prepare a scoped input with create, set, instance or animation operations.
   Use `ga godot plan <dir> --input <input.json> --out <plan.json> --trusted-package --json`.
   Keep both JSON files outside the project. Review scope, node diff and the staged scene.
4. With a saved, closed editor and authorized changes, use
   `ga godot apply <dir> --plan <plan.json> --json` and `ga godot verify <dir> --change <id> --json`.
   On conflict preserve manual work and generate a fresh preview. For authorized recovery use
   `ga godot revert <dir> --change <id> --json`.
5. Test the actual behavior with `ga godot test <dir> --input <checks.json> --change <id> --trusted-package --json`.
   Use capture to inspect a real frame. Report file checks, runtime checks, exports and packaged
   execution separately. Keep logs and journals local.

For other registered project tools, discover `ga project capabilities --json`.
Follow the [project SDK](../../../harness/cli/lib/project/README.md) for their matching lifecycle.
