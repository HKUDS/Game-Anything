# Harness production capabilities

See [in-game systems and local services](../cli/lib/project/production/SERVICES.md) for editable recipes and runtime APIs.

Start with the player's brief. Both creation modes and existing projects use
the same builders. Installing separate SDKs is optional.

~~~sh
ga project capabilities --all --brief "3D racing in heavy rain, mobile touch at 90 fps" --json
ga start race "3D racing in heavy rain, mobile touch at 90 fps" --offline --json
ga next race --offline --json
~~~

Look at creationKit.directory, tools, defaults, browser and state. This brief
runs dynamics.space, weather.build and handheld.build. Defaults identify
editable starter data. Replace starter characters, dialogue, budgets and
rules with the project's own material. The heavy rain setting and 90 fps cap
come from the request. The cap is a target, not a measurement.

## Start and revise

* The bilingual matcher uses explicit Chinese and English terms. It can miss
  paraphrases. Use --recipe none for an empty start or pass --recipe plan.json
  to set the complete tool list and exact inputs. With no match the ordinary
  creation flow stays intact. The original request and approval gates remain.
* A new game starts with a versioned production/kit-* directory. Each tool has
  its own subdirectory. Keep recipe.json and build.json for review. Do not
  ship production/ as part of the game. ga start does not choose a template.
* With --opening spatial the generated Three.js scene uses selected 3D contacts,
  touch steering, a prop palette, fog and impact sounds. Turn-based openings
  use selected labels, touch sizing and sound feedback. The opening remains
  an editable interaction, not a completed game.
* Template adoption or the next active creation turn can install the selected
  browser modules in game/ga-tools once game/ exists. An existing game in a
  polish round initially receives staged outputs. The Agent should run
  `ga project bind <dir> --json` when callbacks are ready. See below.
  Native scripts and build tools remain in the kit. See the
  [engine and browser bindings](../cli/lib/project/production/STUDIO.md).
* A conflict or edited state preserves the existing version. Compare with a
  fresh build, carry over intentional changes, and re-run the original game
  tests. Use the [artist handoff](../cli/lib/project/production/STUDIO.md#artist-handoff)
  for generated Godot scenes. Keep engine execution on its reviewed command path.

## WebGL2 effects

The effects builder selects one of 30 MIT-licensed Folio effects for a Web
game. Ask for “underwater caustics”, “霓虹隧道特效” or an exact ID such as
`folio-fireworks`. Review the effect ID in routes.builders and the full
choices in creation under effects. A generic WebGL2 effect defaults to
`folio-boreal`. Use one effect per recipe.

~~~sh
ga project capabilities --all --brief "meteor shower" --json
ga start orbit "流星雨特效" --again --offline --json
ga project compose --dir ./my-game --brief "folio-abyssal" --out ./review --json
~~~

For an existing project, start a polish round with the same brief. Preview
`ga project bind ./my-game --preview --json`, then use `ga project bind ./my-game`
to install the managed link. Undo with `ga project bind ./my-game --undo`.
New rounds link on adoption or the next creation turn with a game entry.
Composition alone writes a review bundle. Edit the effects job in recipe.json
and recompose to a fresh directory. Inputs are id, opacity (0–1), fps (1–60)
and maxEdge (64–2048 pixels). Keep the embedded MIT notice with the module.

The independent canvas overlays the game without intercepting input. Pointer
motion steers the effect and pointer presses toggle its action. Reduced motion
holds a still frame. Missing WebGL2 or context loss removes the overlay.
For a custom scene, import effects from web/index.mjs and call
`effects.create(canvas)` on a dedicated canvas. Drive walk(u,v), action(),
draw(seconds) and dispose() from your scene. Alternatively call effects.mount()
and dispose the returned handle on exit. Check readability and frame cost in
the actual game. Native engine shader conversion is outside this Web path.

## Automatic gameplay callbacks

For an existing Web game with a ga.json entry, start a change using the
player request. On a fresh creation, adoption or the next active creation
turn links compatible controls automatically.

~~~sh
ga start ./my-game "Add touch controls, sound effects and bilingual subtitles" --offline --json
ga project bind ./my-game --preview --json
ga project bind ./my-game --json
ga next ./my-game --offline --json
~~~

The binder reads local HTML and scripts without running them. It adds one
external module tag and a content-addressed adapter under game/ga-tools.
It recognizes window.__GA__, window.game or window.Game with state().
Use --api GameSession for another public global. Compatible actions come
from legalActions() and step(id), or from detected arrow, number, Enter,
Space and Backspace handlers. Reset uses reset(). Action labels reuse native
controls when possible. Open Controls to use the additional touch panel.
The original inputs stay available. The adapter follows changes in turn,
pours, attempts, level, flight mode, aim and terminal state. Sound feedback
uses the selected mixer after interaction. English and Chinese captions
follow the document language. Game-specific translations remain in the game.

Check creationKit.callbacks. A linked tag still needs a live test. Verify an
actual action, its visible result, reset and the report property of
`document.querySelector('[data-ga-controls]')`. The host emits ga:gameplay.
Inspect callbacks.engine.sites for private source locations. Check pending for unmatched tools.
Do not infer collision rules or change private game state to force a match.
For missing-api, inspect the public API or add a narrow state/action adapter
in the game's source. Resolve conflicts against the author's edits first.
Use `ga project bind ./my-game --undo` to detach the managed tag and disable
automatic reattachment. Generated files are retained for review.

Run `node harness/cli/test/studio/field/callbacks.mjs .ga-bind .` with
GA_HEADLESS_SHELL as described below. On Apple Silicon, set GA_TEST_METAL=1
to use the local GPU in headless Chromium. This exercises normal served entries
using touch input, without injecting test hooks into game files.

## Private engine bindings

Use the same project bind command when the browser game keeps its renderer,
actors or physics world in closures. Preview reads the project's actual HTML
entry, local ES modules and inline module imports with Acorn. It does not
execute game code. For example, in a fresh copy of a Three.js project, run

~~~sh
ga start ./flight "3D ballistics, weather, character design and cinematics" --offline --json
ga project bind ./flight --preview --json
ga project bind ./flight --json
ga next ./flight --offline --json
~~~

Read `callbacks.engine.sites` for the file, line and inferred bindings.
A missing tool stays in `callbacks.pending`. The supported patterns are

* A local Three.js namespace and a WebGLRenderer drawing a Scene through a
  PerspectiveCamera. The adapter applies exposure and existing fog for the
  draw, then restores both. The opening uses shot durations and camera travel
  to animate a relative move over the host camera. Input ends the move.
  Reduced motion disables it. Hit testing uses the original camera again.
* One recognizable character factory or userData pilot in the drawing
  scope. The adapter inspects the live mesh, prefers named clothing colors
  and excludes recognized skin, hair and eye hex constants. It clones the
  material or vertex paint and uses a new color from the selected palette.
  Review the result on the actual actor. Names cannot identify every skin
  tone, texture or costume.
* A sampled three-axis flight with a separate target position and two
  strict rectangular limits. The space module evaluates plane crossings.
  The original rule handles boundary rounding and unsupported motion.
* A Rapier class owning its world with an argument-free fixed step. Each
  native step is advanced once through the space clock. A new world starts
  a new clock. Fast dynamic bodies can enable CCD using the impact speed
  and radius in the recipe. A timestep mismatch retains the host step and
  records the mismatch.

Original scripts stay in place. Generated sibling modules and their importers
share a content key. The entry switches to the derived graph. Edit original
sources only after detaching with `ga project bind ./flight --undo`, then
bind again. Drift returns a conflict. Keep the generated files for comparison.
Preview and binding do not run an editor or modify a native binary. Unresolved
dynamic URLs, minified closures, ambiguous actors, custom shader pipelines
and other engines may need a project-specific adapter.

During local play inspect `document.documentElement.gaEngine` for actual
draws, restored state, actor changes, gates, physics steps and errors.
For a checkout with GA_HEADLESS_SHELL set, run
`node harness/cli/test/studio/field/private.mjs .ga-private .`.
On Apple Silicon set GA_TEST_METAL=1. The runner uses ordinary input and
the served entries. It checks rollback and compares browser frame intervals
on the same flight scene. These intervals include presentation scheduling
and cannot isolate GPU time.

## Native game scripts

Use the actual engine root, including the engine directory of a new starter.
The CLI and `projectHost({dataDir}).bindNative(root, options)` share discovery,
application and undo. The API returns null for other project layouts.

~~~sh
ga project bind ./game --brief "3D physics and camera" --preview --json
ga project bind ./game --source Scripts/Pilot.gd --brief "3D physics and camera" --input tuning.json --preview --json
ga project bind ./game --source Scripts/Pilot.gd --brief "3D physics and camera" --input tuning.json --expect "$REVISION" --json
ga project bind ./game --undo --json
~~~

Select a relative source from the candidate list when needed. Use the
`revision` of the **second** preview as REVISION. Read the generated insertions,
dependencies and unmatched tools. Without a brief the command requests all
four supported adjustments. A profile is optional. Example tuning.json for
a Godot actor with a float speed used in its velocity expression follows.

~~~json
{"speed":14,"snap":0.25,"fov":61}
~~~

| Engine | Evidence used | Runtime scope |
| --- | --- | --- |
| Godot 4 | GDScript _ready or physics callback, typed SubViewport, velocity assignment | Character floor snap and optional speed, rigid CCD, active camera, scene directional lights, actor child mesh first surface or material override |
| Unity | MonoBehaviour initialization, fields, typed sibling out parameters, matching .meta GUID and same-object text scene or prefab | Rigidbody CCD, lens, light, renderer property block. A frame callback alone needs matching serialized components |
| Unreal | C++ actor with matching header, Super call in BeginPlay or PostInitializeComponents | Component pointers and character accessors for CCD, camera, light and skeletal mesh material parameters |

The defaults are FOV 68 degrees, orthographic vertical span 8 (Unity half
height 4), snap 0.25, sun intensity 1.15 and tint 6cb8ca. A UE point light
uses 1500 engine units. The material must support the relevant color parameter.
The scanner matches common source forms and skips ambiguous or unsupported
sites. It cannot infer Blueprint-only logic or resolve arbitrary macros.
Godot and Unity log GA_NATIVE on matched paths. Run the project's normal
play loop and check the actual values, controls and visible output. A linked
report describes a source edit only. No compiler or editor runs during bind.

One managed source is active per project. Keep the local journal (GA_PROJECT_DATA
or ~/.ga/changes) for undo. Detach before changing profiles or scripts. When
a file has changed, save your work separately and reconcile the diff before
undo. The command refuses to overwrite an edited source.

## Workshop tools in a creation round

The shared registry now has 29 builders. The [five workshop tools](../cli/lib/workshop/README.md)
also retain their individual commands and offline packages. Use Node 24 or
a Node release with built-in SQLite for accounts and LiveOps.

~~~sh
ga start harbor "Grid tactics, knowledge base, NPC behavior trees, cloud saves, LiveOps and team builds" --offline --json
ga project compose --dir ./my-game --brief "制作知识库、NPC 行为树、账号后端、运营活动、协作构建" --out ./review --json
ga project compose --dir ./my-game --input ./review/recipe.json --out ./rebuild --json
~~~

| Builder | What runs | Editable output |
| --- | --- | --- |
| knowledge.find | Match a template or inspect a local gameplay contract | Source cards and a recipe when exactly one matches |
| npc.run | Simulate and replay a behavior tree. Reuse a compatible grid recipe | Session, replay result and a controller for supported games |
| backend.checkpoint | Start a temporary loopback service, register a test account, save and restore the NPC state or supplied save, then close and remove the database | Starter inventory and restored checkpoint |
| liveops.preview | Quote an event basket against an empty simulation calendar | Calendar and before/after prices |
| collab.manifest | Validate the kit asset graph or inventory an existing ga.json project | Manifest and, for a project, source hashes |

With no game yet, edit the generated defaults in recipe.json. Use the same
project with --dir to rebuild a project recipe. Keep output outside game/.
Binding or changing game code can change the controller and asset inventory.
When next reports projectInputsChanged, use its refresh command with a fresh
directory to review the updated files. The original kit stays available for
comparison and unbinding. Manual changes to kit outputs still stop binding.
A successful simulation alone does not show that the player can finish the game.

For reviewed local games, select NPC and run the integrated trial. The other
selected tools participate automatically. Use a fresh output directory.

~~~sh
ga project compose --dir ./my-game --input ./review/recipe.json --trusted-package --out ./trial --json
ga npc replay --dir ./my-game --input ./trial/session.json --trusted-package --json
~~~

The trial plays the matching controller, saves and restores the session when
backend is selected, verifies replay and reports simulated events when LiveOps
is selected. With collab it compares a full and incremental build in temporary
storage and replays across the build boundary. Check trial.json for both
replay.verified and verdict.success. A reproducible loss still needs tuning.
Use --informed only after separately reviewing the project's host-side advisor.

The same opt-in is available on start and next when the game exists and
an NPC kit is ready. Read creationKit.trial. A saved recipe cannot opt into
running project code. Use the standalone commands for persistent accounts,
calendar changes, asset exchange and deployment preparation.

## Existing project or explicit inputs

Preview without --out. The same preview works through
projectHost().compose(briefOrRecipe, {out, dir}). For a single operation keep
using projectHost().invoke or ga project invoke. Only local bundle operations
can be combined. By default no project script, provider, editor or deployment runs.

~~~sh
ga project compose --brief "3D racing with mobile touch and rendering" --out first --json
ga project compose --input first/recipe.json --out revised --json
~~~

A minimal plan.json can contain the following. Omitted inputs use the registered
starter for that operation. Other operations require full input from the
schema in ga project capabilities. An omitted pipeline input derives the
asset manifest from sibling runtime outputs. Workshop reports and the full
recipe stay private. Recompose old manifests in a fresh directory. A UGC review
must identify the approved content by digest as described in
[Design tools](../cli/lib/project/production/DESIGN.md). Supply exact dependency paths for external
assets, and review dynamic dependencies before compilation.

~~~json
{"jobs":[
  {"tool":"dynamics","operation":"space"},
  {"tool":"handheld","input":{"fps":90,"eco":30,"idle":15,"battery":20}},
  {"tool":"pipeline"}
]}
~~~

## Where to extend the harness

| Responsibility | Owner |
| --- | --- |
| Builder identity, domain, operation, Skill and browser file | [registry.mjs](registry.mjs) and the implementation in each domain folder |
| Request matching, validated execution and fresh output | [compose.mjs](compose.mjs) |
| Workshop simulation and trusted trials | [workshop.mjs](workshop.mjs) and [workshop-trial.mjs](workshop-trial.mjs) |
| Creation lifecycle, drift checks and installation | [creation.mjs](creation.mjs) |
| CLI, skills and reusable component inventories | [catalog.mjs](catalog.mjs) and [routes.mjs](routes.mjs) |
| Engine adapters, transactions and compatibility imports | [project](../cli/lib/project/README.md) |
| Trusted QA, profiling and release commands | [production](../cli/lib/production/README.md) |
| Per-tool SDK resources and legacy runtime templates | [resources.mjs](resources.mjs) and [templates](../cli/lib/project/production/) |

Run `node --test harness/cli/test/{unified,workshop-creation,workshop-install}.test.mjs` for host and SDK parity.
From the checkout, set GA_HEADLESS_SHELL to an absolute path to a local Chrome
Headless Shell. Run these tests in fresh paths. Replace the final dot with an
installed game-anything directory to test the package.

~~~sh
node harness/cli/test/studio/field/opening.mjs .ga-open .
GA_CREATION_TRIALS=1 node harness/cli/test/studio/field/trials.mjs .ga-games .
node harness/cli/test/studio/field/run.mjs .ga-legacy .
~~~

The adoption trials retain the original game rules. Test hooks bind actions
in disposable copies to the installed modules. The legacy runner uses the
original single-tool CLI and requires the pinned Apple Silicon Godot runner.

For a migration check, run the original single-tool path against an earlier
local package. Compare it with the creation-enabled .ga-games run above.
Keep the checkout, browser and game sources fixed across both runs.

~~~sh
node harness/cli/test/studio/field/trials.mjs .ga-before /path/to/earlier/game-anything
node harness/cli/test/studio/field/migration.mjs .ga-before .ga-games
~~~

The comparison checks the puzzle solutions in both orientations, the traffic
replay and the flight state, geometry, culling counts and hit decisions.
Each browser trial independently checks rendering error. Timing is excluded
from equality checks.

## Design and content tools

[Design workflows](../cli/lib/project/production/DESIGN.md) cover preflight,
graybox, loadout, balance, ugc, league, study, tables, society and marketing.
Use the same jobs in start, an existing project's polish round, or project compose.
Each tool is optional. Use from to feed a sibling JSON asset into a job.
The browser exports are direct APIs for game code. Review and import explicitly.
Keep private research, moderation and acquisition inputs outside game/.
