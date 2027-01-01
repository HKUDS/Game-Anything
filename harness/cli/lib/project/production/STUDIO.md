# Eight independent production tools

Use a new output path for each revision. A build never merges over files that an artist or designer may have changed.
Keep edited scenes in version control. Diff two generated directories before selectively adopting changes.
Place a runtime bundle together in one subdirectory of an existing Godot 4 project. Retain relative paths.
Include *.json in the export filter. Keep pipeline source manifests, caches, probes and review notes outside shipping builds.

## Choose an entry point

From a checkout after npm ci, run the following with any tool name below.
For an installed CLI use ga and set src to node_modules/game-anything/harness/cli/lib/project/production.

~~~sh
src=harness/cli/lib/project/production
tool=atelier
node harness/cli/ga.mjs project capabilities --json
cp "$src/examples/$tool.json" my-request.json
node harness/cli/ga.mjs project invoke --tool "$tool" --operation build --input my-request.json --out "$tool" --json
~~~

Edit the request first. Omit --out for a preview. From the project SDK call
`projectHost().invoke(tool,'build',input)`. For a single dependency-free SDK, stage only the tool you need.

~~~sh
node "$src/../pack-sdk.mjs" "$tool" ./staged
npm pack ./staged --offline
npm install --ignore-scripts --offline "./game-anything-$tool-1.0.0.tgz"
~~~

~~~js
import {invoke,writeBundle} from '@game-anything/atelier';
import {readFileSync} from 'node:fs';
const request = JSON.parse(readFileSync('my-request.json'));
writeBundle('revision2',invoke('build',request));
~~~

Each SDK includes example.json. Replace atelier in the import to select another tool.
Inspect sdk-lock.json before copying the package. Generated scripts have no CLI dependency.

## atelier

Specify a palette of RGB hex colors. Each named layer is a simple polygon in local pixel coordinates.
Use Accent for the changeable ink. The first variant is canonical and additional actor scenes are concept alternatives.
Inspect concepts.json for names and hashes. Instance stage_Harbor.tscn and stage_Ridge.tscn in the project,
then edit actor_Finch.tscn once to change both. Cast positions and scales stay independent.
Each layer pivots about its first vertex. Keep layers simple, without crossing edges. Unknown cast and ink IDs fail.
For existing Blender meshes use art batch from the main package.

## dynamics

Add dynamics.gd to a Node2D at the origin. The simulation creates a compound CharacterBody2D,
breakable and permanent static barriers, a rope, fabric and a sampled water surface.
Use pixels, seconds and positive Y down. Bind your sprite to car and drive throttle in [-1,1].
Connect fractured(point,speed) to debris or a score event. Read points and edges to draw ropes or cloth,
pins to move anchors and waves for vertical offsets every five pixels.
Water uses a height field with buoyancy and drag. Fabric uses positional constraints with an approximate circular hull.
The default car starts at x=30 on the waterline. Move it after adding the node for another spawn.
Use 30–120 physics ticks per second. Very long stalls discard time above eight substeps.
A contact below fracture speed blocks the hull. The solver rejects rows × columns × iterations above 16384.

## director

Add director.gd to a sibling of the gameplay input node. Use a current Camera2D, a dedicated Label,
and Node2D actors positioned in their respective local spaces. Supply AudioStream values keyed by voice.
A lip frame starts at zero seconds, increases in time and must precede the shot end.
For example, with nodes already in the tree:

~~~gdscript
director.bind_face("Finch", actor.get_node("Mouth"))
director.play(camera, {"Finch":actor}, caption, controller, voices)
director.interrupt()
director.interrupt(false)
director.stop()
~~~

An optional third bind_face argument accepts a dedicated AnimationPlayer with clips named by pose.
Use performance(actor,pose,frame) for viseme sprites or rigs instead of scaling the mouth.
Use finished(skipped) to advance the story. Play again after stop or completion. The controller's process mode,
camera position, actor positions and caption are restored. Keep gameplay input separate from the director.
A missing performer rejects play. Absent voice clips give a text-only shot.

## soundscape

Add soundscape.gd to a Node2D. Assign clips to a dictionary of AudioStreams.
Set looping on the source stream for a continuous environment.
Use trigger("bed","wind") for a non-positional bed and trigger("vehicle","engine",Vector2(200,0),1.1)
for a moving emitter. Update the returned player's position or pitch_scale each tick.
Move the current AudioListener2D to change perspective. Reusing the channel switches events.
Use mix("Effects",-12) for group gain in dB and stop("bed") to end ambience.
Unknown clips or events return null and leave the previous channel intact. Route dialogue with
`director.player.bus = soundscape.buses.Effects` after both nodes enter the tree.

## handheld

Add one handheld.gd node per application. Connect contact(index,uv,pressed) for safe-area normalized input.
Drag, cancel, lost focus and resize remove stale contacts. Set safe_override in viewport units for desktop tests.
Inject battery_percent (-1 for unknown), charging and thermal from the host. The idle, battery or thermal policy
sets Engine.max_fps until the node leaves. Eco above the active cap is rejected.
The C bridge uses Android motion-event pointer **indices** and a content rect in window pixels.
Track pointer IDs in the host. On iOS pass a UITouch and its view to gaIOS, enable battery monitoring in the host
before gaIOSCap and pass idle seconds. Use gaCap on Android with the host's battery and thermal data.

~~~sh
cd handheld
"$NDK_BIN/aarch64-linux-android30-clang" -shared -fPIC touch.c -landroid -o libtouch.so
xcrun --sdk iphoneos clang -arch arm64 -fmodules -c touch.m -o iphoneos.o
xcrun --sdk iphonesimulator clang -arch arm64 -fmodules -c touch.m -o iphonesimulator.o
~~~

Set NDK_BIN to the installed LLVM toolchain bin directory. Link the bridge into your own application.
Report compilation, simulator and signed device runs separately. Compare power only on the same device
with fixed brightness, workload and duration, recording temperature, measured energy and missed frames.

## weather

Add weather.gd as a CanvasLayer below the HUD. Call attach(meshInstance3D,directionalLight3D)
with a mesh using UVs and tangents. Use set_rain(0.5), set_quality(2) for the full kernel, 1 for additive rain without screen copy, glow or exposure,
or 0 to return to the original light and material. Select zero before detaching. Values outside the
4–48 full-quality sample range fail generation. Compare warmed frame distributions on the same viewport.
The probe uses an embedded Metal surface and saves PNGs. Its wall clock includes terminal readback.

## languages

Instantiate languages.gd as a RefCounted. Call audit(font,pixels,values,clips) with the actual Font, interpolation
dictionary and voice ID to AudioStream mapping. Investigate missing glyphs, single-line overflow, missing audio and
overruns. Provide explicit line breaks for multiline text. Test long real player names and each fallback font.
Use subtitle(locale,time,values) for text, voice and seek offset. Times are seconds on half-open intervals.
Assign director.shots from localize(originalShots,locale,values) only after checking for a nonempty result.
It requires matching shot boundaries. Retain originalShots for locale changes. A placeholder mismatch fails generation.
A native speaker should review regional wording, context and imagery separately in review.json.

## pipeline

Declare named assets, relative paths and direct dependencies. The example expects atelier and director bundles
under the supplied root. Only listed assets enter the graph. Symlinks, missing edges and cycles are rejected.
Use trusted source and prior output directories. Each run reads source bytes for hashing and compiles only
changed nodes and descendants. Every destination receives a complete copy. Plan for Base64 expansion at runtime. This builds asset packs for a host application.

~~~sh
node pipeline/compile.mjs build . full
node pipeline/compile.mjs build . incremental full
node pipeline/compile.mjs build . fresh
cmp incremental/assets.mjs fresh/assets.mjs
cmp incremental/assets.json fresh/assets.json
node pipeline/compile.mjs migrate legacy.json v2.json
node pipeline/compile.mjs rollback v2.json recovered.json
cmp legacy.json recovered.json
~~~

Legacy format is `{"version":1,"files":[{"id":"pilot","file":"pilot.svg","requires":[]}]}`.
Review the new file and place it beside compile.mjs and ugc-check.mjs as manifest.json.
The compiler and web packager reject private recipe, research and review files.
Recompose old automatic lists from a trusted recipe in a new directory. A kit
with no runtime data may contain only public pipeline metadata. Private-only
design jobs require an explicit runtime selection or omitting the pipeline.
Optional sha256 pins refer to the actual file bytes. For UGC retain the pair
ugc/manifest.json and ugc/release.json with both pins from a reviewed build.
Compile them with compile.mjs before including the resulting asset pack in a
web build. Retain the trusted pipeline manifest separately from editable data.
Preserve the .rollback sidecar. Rollback refuses edited migrations. See report.json for changed, reused and removed IDs.
Import the default array from assets.mjs in Web code. Call `load("res://packs/assets.gd").unpack()`
in Godot for parsed JSON and byte arrays. Arbitrary scene bytes remain data and require the original project for execution.

## Reproduce from source

~~~sh
GA_STUDIO_COUNT=10000 node --test harness/cli/test/studio-tools.test.mjs harness/cli/test/studio-team.test.mjs
node harness/cli/test/studio/run.mjs ./native-results
~~~

The native runner requires Apple Silicon, the pinned official Godot 4.7.2 binary and the macOS STHeiti font.
Pass a second argument pointing to an installed game-anything package to test that copy.
It writes probes into disposable projects, uses embedded Metal and Dummy audio,
and keeps per-run logs and readbacks. Test streams exercise timing and routing only.

## Iteration in a shared project

### Artist handoff

Keep baseline.json in the editable copy. Build the revised request into a new candidate.
Run the candidate helper from outside the game.

~~~sh
node candidate/reimport.mjs working-copy candidate reconciled
~~~

The helper compares each managed scene with its prior generated text. It matches properties by
parent, node name and type, tolerating Godot property order, unique IDs and float32 serialization.
Review edits and removals in merge.json before adopting the new directory. Keep unrelated scripts,
textures and additional artist files in the project. The helper stages only managed scenes and
regenerates metadata. Load both scenes in context before replacing references. A conflicting value,
deleted property needed by a patch or simultaneous structural revision requires manual reconciliation.
Never use a generated baseline as an artist copy. Give actors stable names and retain variant order.

### Physical interactions

Use cut(localStart,localEnd) to sever intersecting constraints, tug(index,velocity) for a free node
and splash(localX,impulse) for a ripple within the sampled strip. Query the number of severed edges
before updating a cloth mesh. Set wind (Vector2 acceleration) and current (horizontal flow parameter)
in local pixel units. Pins resist tug. The height field has fixed edges and one sample every five pixels.
The 120 Hz accumulator handles variable dt, with eight steps maximum per tick. Inspect simulated_steps,
dropped_seconds and simulation_usec before increasing mesh density. Ropes use distance constraints,
without self-collision. Body and fabric contacts are approximate.

### Cinematic editing and playback

Call seek_to(seconds) during playback, including while interrupted. The endpoint is exclusive.
The dedicated player samples its pose at the shot time. Persist checkpoint() with the game save.
After recreating the same localized shots and calling play, pass the dictionary to resume_at.
A mismatched timeline, invalid timestamp or destroyed actor rejects restoration. Handle false explicitly,
for example by stopping playback and offering a restart. Keep timeline-specific effects outside the
per-frame performance signal unless they are idempotent.

### Sound direction

Set voice_limit before triggering events. At capacity the lowest priority channel is replaced, oldest
first on ties. A lower priority request returns null without disturbing the current mix.
Use trigger("bed","wind",Vector2.ZERO,1.0,3,0.4) for priority 3 and a 400 ms linear gain transition.
Each channel may retain one extra fading player. Replacing it interrupts the old fade.
Inspect rejected and stolen. Call duck("speech","Air",-18) during a speech cue, then
duck("speech","Air",0) to release only that token. The strongest active attenuation applies to the base mix.

### Handheld budgets

Call add_stick("move",Vector2(0.2,0.75),0.14) and listen to stick(name,vector).
Center is normalized to the safe rectangle, radius is relative to its shortest side.
The first contact owns the stick until release or cancellation. Focus loss clears all contacts.
report() exposes the cap, last 60-frame p95 in milliseconds and the cause of throttling.
One overloaded active window lowers the cap. Three healthy windows permit an active-rate retry.
The Android C API requires API 30. Use gaAndroidPointer to map an event index to a stable pointer ID.
Poll gaAndroidStatus occasionally and supply thermal according to the game's device policy.
Treat a negative status as unknown. From a checkout run the native compilation and host math probes with
`NDK_BIN=/path/to/bin sh harness/cli/test/studio/mobile.sh /path/to/handheld` in a disposable copy.

### Weather groups

Use attach_all([meshA,meshB],sun) for a shared wet material. Keep a group homogeneous.
The overlay preserves current rain across quality changes and hides on a dry reduced pass.
Feed observe(measured_frame_ms,budget_ms) a positive wall-clock or measured GPU duration per draw.
Two consecutive 60-frame windows with p95 over 110% lower quality by one step. Four below 72% restore
one step. Listen to quality_changed(level,p95). Disabling the overlay restores the group's saved
materials if the tool still owns them. Validate the HUD layer order and compare images as well as times.

### Localization handoff

The first locale is the source. Give each translator a separate checkout. Edit text and voice fields only.
Review cultureNote separately and keep any review decisions in the team's review system.
Use the current input for integration. A changed source, target, timing or culture note invalidates that delivery.
A parallel edit to a different target locale survives.

~~~sh
node languages/translate.mjs checkout request.json es es-work.json
node languages/translate.mjs integrate request.json es-work.json revised.json
printf '%s\n' '{"name":"Sol"}' > values.json
node languages/translate.mjs vtt revised.json es preview.vtt values.json
~~~

Rebuild from revised.json and run the font and clip audit. To preview speech use envelope(clip)
on a 16-bit PCM AudioStreamWAV and assign the resulting array to the localized shot's lips.
Review length against shot duration before attaching. Energy levels approximate mouth opening.
For a spoken regression, set GA_STUDIO_VOICES to an absolute directory with six PCM16 WAVs
named for the example voice IDs and long.wav longer than one second. Leave it unset for timing-only fixtures.

### Asset change review

~~~sh
node pipeline/compile.mjs scan . resolved.json
node pipeline/compile.mjs build . first - resolved.json
node pipeline/compile.mjs scan . revised-graph.json
node pipeline/compile.mjs impact . first revised-graph.json
node pipeline/compile.mjs build . next first revised-graph.json
~~~

Scan follows literal Godot ext_resource paths, shader includes and simple GDScript load/preload
strings. Review resolved.json for dependencies in comments and declare dynamic paths explicitly.
Scan again from the original manifest after edits. Review causes, removed nodes and downstream IDs
before building. Only use a trusted private cache. The compiler streams each asset into both consumers,
so budget memory for the graph and largest individual asset. It stages on the destination volume
and needs hard link support. Require report.json before consuming a new directory. Keep the previous
good pack until the new build passes a load test. Do not update sources during compilation.

## Existing 3D and web games

Keep the original world, renderer, audio context and win rules. Start with a disposable
copy of a trusted project. The integration drivers in harness/cli/test/studio/field
show each binding in the repository games and fail on changed source anchors.

### Dynamics in 3D

Use the installed CLI with src as above. Copy space.json to edit the fixed step,
wheel dimensions, mass, fabric and wave budget, and impact threshold before invoking.

~~~sh
ga project invoke --tool dynamics --operation space --input "$src/examples/space.json" --out ./physics3d --json
~~~

The standalone dynamics SDK exposes ./space.json and invoke('space',input).
The existing build operation remains 2D. Use metres, seconds and Y up.
For Rapier 3D initialize the host world first. Match world.timestep to config.step.
Load config from the generated space.json. Pass the same Rapier module as the host.

~~~js
import {bindSpace} from './physics3d/space.mjs'
const sim = bindSpace(R, world, config, {
  advance: () => model.advance(),
  impact: hit => damageIfAllowed(hit.body, hit.point, hit.speed)
})
const van = sim.vehicle({x:10,y:1,z:10})
const rope = sim.fabric({x:2,y:4,z:1},1,10)
function frame(seconds, throttle, turn) {
  sim.tick(seconds, () => { van.throttle = throttle; van.turn = turn })
}
~~~

Call frame once per update. advance must step the world exactly once per physics tick.
Return true from impact for a successful fracture. The host owns scoring and undo.
Use fire(origin,velocity) for CCD shots, fabric with several columns for cloth,
and cut(predicate) on a sheet for severing links. Dispose individual assemblies
on unload. Call sim.dispose() before replacing the world on undo, then rebind.
Monitor sim.stats.dropped after frame stalls. For buoyancy create pool(config,origin)
and call step() then float(body,localSamples,depth,lift) in the tick callback.
This is a height field with sampled lift. It cannot model overturning waves.

For Godot add a Node3D with space.gd and keep space.json alongside it. Set the
project physics rate to 1/config.step. After ready use vehicle(position), drive(body,
throttle,steer,brake), fabric, cut and remove_net. Use pool before buoy. Register
breakable(body,hits) and listen to fractured. See site.gd for collision layers,
compound shapes and coordinates. The two solvers have different suspension and
contact responses. Tune each with the host project.

### Browser adapters

Use each tool's build operation and copy the corresponding module into the project.
Keep the host libraries at the project's versions.

| Tool | Integration and teardown |
| --- | --- |
| atelier | Save inspectCast(actor) as approved JSON. Use applyLook(THREE,actor,approved,[{from:'#ff6924',to:'#f59a21'}]) on vertex colors. restore() checks edited geometry before swapping back. Keep the clone for review on conflict. |
| director | sequence(camera,shots,{lock,caption,pose,cue}) takes duration, from, to, aim, fov, line and pose per shot. lock returns a release function. Call play and advance(seconds), pause(true/false), seek(seconds) for silent scrubbing, stop on skip or unload. |
| soundscape | Connect sources to mixer(context,master,groups) via input(name) or spatial(name,radius). Move emitters and listen in world coordinates. Release each duck token with 0 dB. Dispose emitters and mixer before closing the context. |
| handheld | Bind steering(canvas,emit,options) with active and insets callbacks. Set touch-action to none on the play surface. Cancel on pause and dispose on scene exit. |
| weather | Apply atmosphere to compatible water ShaderMaterial only. Use reflectionBudget(renderer).draw(camera,key,render) around the reflection pass. Include lighting and scene revisions in key. Enable quality(true) for reduced frequency, invalidate on edits and restore the material on exit. |
| languages | catalog(tables,fallback).line(locale,key,vars) checks named variables. Run audit(elements) on each visible UI state after layout. Inspect missing keys and overflow separately from glyph, voice and cultural review. |
| pipeline | Run node pipeline/web-build.mjs game index.html dist2 dist1 with a fresh output and optional previous build. Install esbuild locally beside the module or inject it via packageWeb. |

The web packer expects one external module script (type then src) and local
stylesheets (rel then href). Scripts with defer then src retain their order and
names. Keep imported modules under the game root. For runtime fetches pass a
JSON array of relative files as the fifth CLI argument after the previous
directory (use - for no previous directory), or pass publicFiles to packageWeb.
For example use ["i18n/en.json","i18n/zh-CN.json"] next to a deferred loader. web-report.json
tracks digests and reverse impact. Each web build recompiles fully.

### Repeat the project trials

From a checkout with dependencies, the pinned macOS embedded Godot runner and
a local Chrome Headless Shell, use a fresh path under the checkout.

~~~sh
GA_HEADLESS_SHELL=/absolute/path/to/chrome-headless-shell node harness/cli/test/studio/field/run.mjs .ga-field-test ./node_modules/game-anything
~~~

Omit the last argument for the checkout CLI. Review wreck.log, godot*.log,
cafe/check and relay/{desktop,phone} reports and frames. Scripted actions run
against isolated game copies. Software WebGL and a portrait viewport do not
establish device GPU performance, power use or physical touch reliability.

### Sweeps, rendering and team revisions

- dynamics space exports crossing(path,gate,start,end) for a point under constant
  acceleration through a moving rectangular aperture. Supply origin, velocity and
  acceleration at time zero. Give the gate its center, orthonormal right and up,
  full width and height and optional drift velocity. Query consecutive times in
  seconds. A crossing belongs to the interval ending at the hit. Tangents, edge
  grazes and parallel travel are excluded. This does not sweep a solid body.
- For camera clearance call cameraBoom(R,world,{radius,ignore}).resolve(pivot,desired,dt)
  after physics. Pass the followed rigid body to ignore. Apply position to a
  world-space camera. An embedded pivot yields zero clearance. Reset on hard cuts.
- weather exports partitionInstances(THREE,meshes,cellSize) from reflection.mjs.
  Select static opaque instanced meshes only. Use source(cell,id) to remap picks,
  sync after local transforms and restore before editing. Keep hidden originals
  outside your raycast list. For moving cameras use cells.gd build(parent,mesh,
  poses,size,colors) with a zero-size baseline. For a locked shot use for_shot
  with camera after parent. Prebuild off the critical path. Rebuild if pose,
  viewport or projection changes. Use only on unshadowed objects, since offscreen
  casters can affect the shot. Budget both startup and retained memory.
- Preview common prop colors with paintProps(roots,from,to). Call restore once.
  Resolve reported conflicts before unloading. Persist a sequence checkpoint()
  with the save. Pass it to play(checkpoint) to skip duplicate event dispatch.
  Recreate ongoing sound separately. Count labels use counts({en:{one:'{count} jar',
  other:'{count} jars'}})('en',1). Supply every cardinal form required by Intl.
- For object transfers use transfer(canvas,pick,commit,{active}). Return null on
  pick misses. Cancel on pause, dispose on exit. For Web Audio call
  voicePool(limit).track(source,actionId) on a retained pool after start.
  Call cancel(actionId) on undo. Oldest sources are stopped at capacity.

Run these from the checkout with GA_HEADLESS_SHELL exported as above. The first
command drives Air Mail, Three Glass Jars and Traffic in isolated copies. Append
individual game directories by name (sky, garden or traffic) after the package
path to narrow the test. The second replays only the extracted static instances
and camera views with unlit materials on Metal. It measures 32-frame blocks
including a final readback. Inspect build_us separately. In summary.json 0 is
the original batch layout, 12 and 24 are grid sizes and -1 is fixed-shot culling.

~~~sh
node harness/cli/test/studio/field/trials.mjs .ga-games .
node harness/cli/test/studio/field/metal.mjs .ga-games/forest.json .ga-metal .
~~~
