---
name: ga-start
description: Create a new playable game from a brief or reshape a prototype. Choose what to make playable first and what to leave open. Not for packaging or publishing.
---

For a new Three.js game, choose by player action. Use `route` for path choices, `timing` for a moving target, `switch` for linked changes or `queue` for scheduling. If one fits, choose a subject, silhouette and setting in [ga-threejs](../ga-threejs/SKILL.md). Pass your plan to `use_part` with `id:"three"` and `game`, or run `./node_modules/.bin/ga build-game '<plan JSON>' --chapters --brief`. Check the actual frames under `review.path` and use `ga refine-game` for a specific visual change. Replay after edits. Automated keyboard checks do not establish touch support or player understanding.

For explicitly requested design mode, `ga design-game --prompt --lines` lists the choices. Send only the model’s key=value lines to `ga design-game --lines` on stdin. For other mechanics, write the game directly.

For a custom 3D sketch, use specialty `threejs` and call use_part with `{"id":"three","sculpt":true}`. On a new project add sketch with your first action to the same call as shown in design_reading.art. Use art.compose for lighting, subject framing, forms and jointed actions. See the [short contact example](../ga-threejs/references/first-contact.mjs). For a walking or winged subject try [first gait](../ga-threejs/references/first-gait.mjs). Use stage.actor for upright characters. Adapt the structure to the subject. Play it immediately. For 2D, start from the [runnable drawing study](../ga-art-direction/references/code2anything.mjs). Adapt the silhouette to the subject and tie the pose to a rule. For an offline Canvas renderer call use_part with id code2anything, or run `ga kit PROJECT code2anything --json`. Add `--scene config.json` for a playable opening. See node_modules/game-anything/harness/cli/lib/creation/CODE-ART.md for the fields. Inspect actual gameplay and recovery frames.

For a requested [WebGL2 effect](../../../harness/capabilities/README.md#webgl2-effects),
use the effects builder. Match the brief to creation.choices under effects
or pass its exact folio ID. For existing Web games preview and apply the
managed binding yourself when the entry is safe. Check the actual overlay,
game input and frame cost. Keep the MIT notice and avoid double mounting.

For recipes, NPCs, backend saves, LiveOps or collaboration, check the
[shared creation workflow](../../../harness/capabilities/README.md#workshop-tools-in-a-creation-round).
Use the current creationKit or run `ga project compose --dir PROJECT --brief "<request>" --out FRESH --json`
for an existing game. Inspect defaults and replace sample settings. When the
project is trusted and NPCs are requested, exercise the controller with
`--trusted-package` on a fresh compose or the next creation turn. Check both
replay and gameplay outcome. Only use `--informed` for a separately reviewed
advisor. Keep simulation data separate from live accounts and events.

For new or existing Godot 4, Unity or Unreal projects, once gameplay code
exists, preview `ga project bind <engine-root> --brief "<requested changes>" --preview --json`.
Inspect candidates against the active scene and owner, then select --source
yourself and preview again with any --input tuning JSON. Apply the same
arguments without --preview and with --expect <revision> from that preview.
Check unmatched tools. Exercise the ordinary entry and report engine evidence
separately from source edits. Never wire the adapter from a test. Undo before
switching scripts. See [native binding](../../../harness/capabilities/README.md#native-game-scripts).

For Web gameplay changes, read creationKit.callbacks on start and next.
When ready, run `ga project bind <dir> --json` yourself. New adoptions link
automatically. For another public game object use --api with its global name.
For private Web engines, preview `ga project bind <dir> --preview --json`.
Read callbacks.engine.sites and the referenced source lines for the world,
renderer, camera and actor. Apply the derived modules, then play the normal
entry and verify document.documentElement.gaEngine alongside visible results.
Detach before editing original scripts and rebind after changes.
If missing or pending, inspect the actual input, state and render functions
and implement the smallest adapter in the game itself. Never rely on a test
script to connect it. Preserve conflicts. Play the served entry with real
input, verify the state, visible feedback and reset. Check for double steps.
Use `ga project bind <dir> --undo` to detach a managed link.

Read `creationKit` from the current creation result. Use
`ga project capabilities --all --brief "<request>" --json` for available
tools and specialist routes. Follow the [integration guide](../../../harness/capabilities/README.md).
Replace defaults with project content, connect the relevant runtime exports
and test the player's action. Preserve edited outputs. Do not count staged
files as gameplay or launch an engine just to discover tools.

Start from [what the player came to do](../ga-game-design/SKILL.md). Which uncertain moment could make the rest of the design unnecessary? Make it possible to try that moment with real input and readable feedback. A small scene can answer whether aiming feels expressive. A menu describing the aiming system cannot.

For a game about conducting, a missed beat might change the next entrance or simply sound wrong. Try a late cue and listen for a reason to adjust. If the pleasure comes from shaping a phrase, scoring every tap might get in the way. Choose what fits this brief.

Ask which detail could change the cost of a mistake. Braking before a blind corner depends on [sight lines](../ga-camera-feel/SKILL.md) as well as [traction](../ga-physics-tuning/SKILL.md). A promise that matters later depends on [what the character remembers](../ga-npc-behavior/SKILL.md).

When a decision fails in play, match the observed problem to [sound and mute](../ga-audio/SKILL.md), [interactive simulation](../ga-simulation/SKILL.md), [3D staging](../ga-threejs/SKILL.md), [Blender geometry](../ga-blender/SKILL.md) or [first-play research](../ga-playtest-research/SKILL.md). Search for optional parts only when a concrete problem calls for them.

[CLI projects and existing checkpoints](workflow.md)
