# Internal runtime adapter

Use the existing engine commands (`ga godot`, `ga unity`, `ga unreal`) for project work and
[production operations](../production/README.md) for automated workflows. Production uses
the shared runner directly. The runner launches native tools and reviewed players without
calling the ga command parser. Keep GA_PROJECT_DATA outside projects and packages.
Use only reviewed projects, plugins and builds. A copy is not a sandbox.

## Internal use

~~~js
import { runtime } from './index.mjs';
const info = runtime('inspect', directory);
const options = {trusted:true, input:route};
const run = runtime('run', directory, options);
const saved = runtime('save', directory, options);
if (saved.status === 'passed') {
  const continued = runtime('restore', directory, {
    trusted:true, input:continuation, save:saved.observed.save
  });
}
~~~

Each invocation starts a fresh player. Use one route for consecutive inputs.
Save records selected scalar properties and restore
checks their values before input. For full game saves, implement the game's serializer in a
[production adapter](../production/README.md). A scalar snapshot covers only the listed fields.
A Godot res:// main scene is the default. For other layouts and packaged players pass scene.

## A route shared by runtime and production

~~~json
{
  "scene":"res://port.tscn",
  "quality":"headless",
  "stepMs":16.666666666666668,
  "seed":1,
  "inputs":[
    {"actions":["ui_up"],"frames":30,"zone":"advance"},
    {"actions":[],"frames":2,"zone":"wait","observe":[
      {"node":"Player","property":"position:x","key":"x"}
    ]}
  ],
  "snapshot":[{"node":"Player","property":"position:x","key":"x"}],
  "saveVersion":1,
  "expected":[{"key":"x","value":0,"tolerance":0.01}]
}
~~~

A block holds simultaneous actions for its tick count. Observations occur at block boundaries. Runtime permits
observation without assertions. Production play and repro require expected events.
Set quality to headless or display. Capture and record require a display and use display
by default. Recording keeps numbered PNGs and uses ffmpeg with libx264 (set GA_FFMPEG
for a custom path). Frame collection changes timing, so use separate telemetry runs.

## Background runs, evidence and process control

~~~js
const {id} = runtime('start', directory, {trusted:true, input:route, timeout:120000});
const status = runtime('status', id);
const logs = runtime('logs', id);
runtime('stop', id);
~~~

Use the id returned by start. Stop requests cancellation of that job's player only.
Check status for actual exit. The timeout is in milliseconds for the player, separate
from editor build limits. The supervisor owns the child process group on macOS and Linux.
On Windows it only stops the direct child. Short runs may finish before cancellation.
Results live under GA_PROJECT_DATA/runtime or ~/.ga/runtime. The job folder holds requests,
logs, exit code, signal, elapsed time, observations and optional media. Logs returns the
last 64,000 characters per stream. Exit reports are not native debugger minidumps.

## Verify a player

~~~js
const result = runtime('verify', directory, {trusted:true, input:{first,continuation}, media:true});
~~~

Use a JSON object with two routes in the format above. The first route goes in
`first` and includes a nonempty snapshot. Put the follow-up in `continuation`.
Both routes need an action and expected checkpoints. Choose a continuation whose
expected values depend on the restored state. Omit saved input on both routes.

Verification builds once from source or reuses the supplied QA package. For a quick
Godot source check use source:true, which reports packaged=false. It saves, restores
from disk in a fresh process, checks the continuation, then repeats the first route
against its original assertions. Each step checks player identity and frame samples.
media:true also replays the first route in display mode for PNG and MP4 evidence.
Without it no media is tested. Steps retain job IDs for status and logs. A failed
check returns failed and stops subsequent runs. Use timeout in ms per player run.

## Instrumented builds

~~~js
const player = runtime('build', directory, {trusted:true, scene:route.scene});
const result = runtime('run', player.root, {trusted:true, input:route});
~~~

Build returns a directory containing ga-runtime.json. Use that directory as root in
production requests. These are **QA builds**. Ship ordinary engine builds using the
project's own release process. Runtime probes must not enter a public release.

| Engine | Source and build | Input and observables |
| --- | --- | --- |
| Godot 4 | Direct source execution or exported QA player with injected autoload. Use an export preset including GaRuntime.gd or the existing macOS template setup. | InputMap actions. Node paths relative to the scene root and indexed scalar properties such as position:x. |
| Unity 6 | Matching activated editor, standalone build support and image conversion module. Use enabled scenes or scene set to Assets/Main.unity. | Input System keyboard names such as W, exact hierarchy path including root and Component.member or Transform.position.x. Public scalar value fields only. |
| UE5 | GA_UNREAL_ROOT, C++ toolchain, project UAT on macOS/Linux. Builds a Development archive with a QA-only plugin. Use a cooked /Game map. | FKey names such as W. Use @pawn or a unique runtime actor name/path and location.x/y/z or reflected numeric/bool fields. Restore requires writable SaveGame fields or location. |

For Unity and Unreal source execution creates an instrumented build. Reuse its root for
repeated trials. Use existing engine-specific CLI commands for normal builds. Input
names, saved properties and checkpoints are project-specific. These drivers do not
translate controls automatically. The seed initializes the engine RNG, without guaranteeing
deterministic physics or external services. A successful inspect does not verify licensing,
compilation, input bindings or playability.

## Interactive sessions

The internal session API uses the same native launcher, request validation and observation
checks as single runs. Use freshly built QA packages containing the session protocol.
A source build uses the project adapters above. Supply a reviewed directory and choose the
scene, quality, seed and simulation step once. The first step launches the process.

~~~js
import {openSession} from './session.mjs';

const session = openSession(build, {trusted:true, scene, quality:'headless'});
try {
  const first = await session.step({inputs, snapshot});
  const next = await session.step({inputs:choose(first.observed.events)});
  const retry = await session.step({inputs:alternative, save:first.observed.save});
} finally {
  await session.close();
}
~~~

Each step advances the requested frames in the same process. The native probe waits at
the boundary for the next numbered request. Manual player input and ordinary window
events may be suspended during that wait. This mode is intended for an automated driver.
Choose short steps for interactive feedback. Keep the driver connected and issue the next
step within 60 seconds. A player closes itself after an idle timeout. Always close in a
finally block to remove the temporary installation. Overlapping steps are rejected.
A restore writes only the listed scalar fields. Use a fresh process for full replay.
Keep timing runs separate from input waits and captures. Display sessions accept
media set to capture or record per step. Evidence lives in session.folder, including
individual routes and observations, player logs, and termination status.

For continuous automated control pass continuous:true to production explore. It uses
this API internally. Legacy explore requests remain synchronous in the SDK.

### Recovery after an interruption

Use `const resumed = await resumeSession(session.folder, {trusted:true})` from
session.mjs on a reviewed journal and player. Close the resumed session in finally.
The checkpoint advances only across consecutive passed steps, stopping at the first
failed assertion or interrupted request. Recovery starts a new process on the pinned
build, replays that prefix and compares observed events and saved fields at each step.
The last accepted step must expose state. A mismatch closes the new player and
returns the failing step and recoveryFolder. The original failure stays in its
own journal. A failed input is never retried automatically.

This verifies the selected fields only. The engine executes the actions again,
including any external effects. Use isolated test data and replay-safe projects.
