# Godot 4 project tools

Use an existing standard Godot project, with or without ga.json. From a checkout run
`node harness/cli/ga.mjs godot --help`. With the package installed use `ga godot --help`.
Set GA_GODOT to the editor executable if discovery misses it. The native tests use the
standard 4.7.2 editor on Apple Silicon. Other 4.3+ builds require local verification.

## Inspect and run

~~~sh
ga godot inspect ./project --json
ga godot import ./project --trusted-package --json
ga godot check ./project --trusted-package --json
ga godot deps ./project --trusted-package --json
ga godot tree ./project --scene main.tscn --trusted-package --json
ga godot resource ./project --resource models/part.obj --trusted-package --json
ga godot run ./project --visible --frames 300 --trusted-package --json
ga godot capture ./project --frames 30 --trusted-package --json
~~~

Substitute paths listed by inspect. Paths are relative to the project or use res://.
Omit --scene to use the main scene. The scene tree includes the root at `.`, node paths,
owners, instance sources and stored properties. The dependency graph covers resources
recognized by the native loader. Dynamic script loads may only appear at runtime.
Check loads scene, resource and script files and reports native errors.

Only inspect, apply, verify and revert work without executing the editor. Other actions
require reviewed project code and --trusted-package. The engine runs with your local permissions
including access to user://, plugins and the network. A fresh copy protects the source from
import churn. **It is not a sandbox.** Dot-prefixed entries, node_modules and export_credentials.cfg
are excluded. Linked files are refused. Import reports artifacts in the temporary import cache.
Each engine action imports its own copy, then removes that copy. Save and close the editor before writing.
Unsaved buffers are invisible to the CLI.

## Edit an existing scene

Save this as edit.json outside the project. Supply an actual scene path and choose an unused node name.

~~~json
{
  "scene": "main.tscn",
  "ops": [
    {"op":"create","parent":".","name":"Pivot","type":"Node3D"},
    {"op":"set","node":"Pivot","properties":{"position":[1,2,0]}},
    {"op":"create","parent":"Pivot","name":"Body","type":"StaticBody3D"},
    {"op":"create","parent":"Pivot/Body","name":"Box","type":"MeshInstance3D",
     "properties":{"mesh":{"new":"BoxMesh","properties":{"size":[2,1,1]}},
       "material_override":{"new":"StandardMaterial3D","properties":{"albedo_color":[0.3,0.6,0.8,1]}}}},
    {"op":"create","parent":"Pivot/Body","name":"Collider","type":"CollisionShape3D",
     "properties":{"shape":{"new":"BoxShape3D","properties":{"size":[2,1,1]}}}},
    {"op":"create","parent":"Pivot","name":"Player","type":"AnimationPlayer"},
    {"op":"animation","node":"Pivot/Player","name":"lift","target":"Pivot/Body",
     "property":"position","keys":[[0,[0,0,0]],[1,[0,1,0]]]}
  ]
}
~~~

- `{"op":"instance","parent":".","name":"Part","scene":"parts/item.tscn"}` keeps the
  original scene reference. Imported PackedScenes can also be instanced.
- To attach an existing reviewed script, set `"script":{"load":"logic.gd"}` in properties.
  To bind an imported mesh use `"mesh":{"load":"models/part.obj"}`.
- Values can be booleans, numbers, strings, node paths, numeric vectors, RGBA colors,
  loaded resources or nested new resources. Animation adds a numeric or vector property track
  to a new clip on an AnimationPlayer. Times are in seconds. Existing clips are protected.
- The operation list must describe a consistent final state. All requested values are checked
  after saving. Godot may normalize the entire scene, including serialization and internal IDs.
  Inspect diff.stagedScene before accepting, especially in hand-authored text scenes.
  This workflow writes one existing .tscn. It does not edit scripts, import settings or binary sources.

~~~sh
ga godot plan ./project --input edit.json --out change.json --trusted-package --json
ga godot apply ./project --plan change.json --json
id=$(node -p 'require("./change.json").id')
ga godot verify ./project --change "$id" --json
ga godot test ./project --change "$id" --input assertions.json --trusted-package --json
ga godot capture ./project --scene main.tscn --change "$id" --trusted-package --json
ga godot revert ./project --change "$id" --json
~~~

An optional sceneDigest on an edit request pins the source .tscn SHA-256 before preview. If the file changed, repeat the survey and regenerate the edit. The normal project checks still apply after preview.

Example assertions.json checks the running scene after startup, including script effects.

~~~json
{"scene":"main.tscn","frames":8,"checks":[
  {"node":"Pivot","type":"Node3D","properties":{"position":[1,2,0]}},
  {"node":"Pivot/Body/Collider","type":"CollisionShape3D"}
]}
~~~

Use --change on engine commands after apply to pin the input file set. File verification alone
does not launch the game. Run is a bounded smoke test (1–3600 frames). Test requires at least
one assertion. Capture requires a display and writes a real viewport PNG. Inspect the result
for visual quality. Local JSON receipts link the log and artifacts. Keep GA_PROJECT_DATA private
and outside the project. See [transaction recovery](../README.md#local-evidence-and-recovery)
for interrupted operations and exit codes. Use the godot command family for Godot plans.

## Build and export

~~~sh
ga godot build ./project --preset Web --trusted-package --json
ga godot export ./project --preset Web --trusted-package --json
ga godot export ./project --trusted-package --json
~~~

Build produces a PCK. Export uses a configured release preset and matching export templates.
The output path is always in a new local evidence folder. Without a preset on macOS, the host
creates a temporary local preset, enables ETC2 ASTC import in the copy, and uses the editor's
macos.zip or the absolute path in GA_GODOT_MACOS_TEMPLATE. The local app is ad-hoc signed.
A package digest verifies output bytes only. Launch the exported artifact separately.
No distribution signing, notarization, credentials, upload or publication is performed by the host.

## JavaScript

~~~js
import { openGodot } from 'game-anything/harness/cli/lib/project/native/index.mjs';
const project = openGodot('/absolute/project', { trusted: true });
const nodes = project.tree({ scene: 'main.tscn' }).nodes;
const plan = project.plan({ input: { scene: 'main.tscn', ops: [
  { op: 'create', parent: '.', name: 'Origin', type: 'Marker2D' }
] } });
console.log(nodes.length, plan.diff);
~~~

Methods are synchronous. Pass `{ plan }` to apply, `{ change: plan.id }` to verify or revert,
and `{ input: assertions, change: plan.id }` to test. Use dataDir in openGodot to share the CLI's
custom evidence location. A local receipt belongs to the canonical project path on that machine.
