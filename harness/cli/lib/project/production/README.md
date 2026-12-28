# Reusable gameplay and content operations

See [eight standalone build tools](STUDIO.md) for shared character art, interactive
physics, cinematics, spatial mixing, mobile input, weather shaders, translation QA and incremental asset builds.

Use Node 20.10+ and the [project host](../README.md). From the repository root run
the following after npm ci. For the installed CLI use ga and set the examples path
to the corresponding directory in node_modules/game-anything.

~~~sh
src=harness/cli/lib/project/production
work=$(mktemp -d)
generate_bundle() {
  node harness/cli/ga.mjs project invoke --tool "$1" --operation "$2" \
    --input "$src/examples/$1.json" --out "$work/$2" --json
}
generate_bundle gameplay move
generate_bundle gameplay practice
generate_bundle world layout
generate_bundle narrative quest
generate_bundle economy audit
generate_bundle art prepare
~~~

Replace the sample with your JSON. Omit --out for a file-by-file preview. The SDK uses
`projectHost().invoke(tool, operation, input)`. Inspect schemas through
`ga project capabilities --json`. Only new output directories are accepted. Keep originals
and manual overrides outside the generated folder. On failure inspect the reported directory,
retain any diagnostics and regenerate in a new directory. Remove unused bundles after checking
references. Include *.json in Godot export filters for runtime tables.

## Offline CLI for a team

From a trusted checkout with a clean npm ci installation, run this
on the same OS, processor architecture, Node version and native runtime
as the destination. Use a new directory. The packer copies installed
production dependencies listed in npm-shrinkwrap.json, checks package
versions and tests the tarball with a fresh offline npm cache. It runs
a PNG encode and a JavaScript transform before returning the archive
path. Treat the installed dependency tree as trusted input. Local
changes to files inside dependencies can travel with the archive.

~~~sh
node harness/cli/lib/project/production/pack-offline.mjs ./offline-kit
~~~

Move the resulting tgz to a new local project directory and run these
commands there. Install Blender and Godot separately for native work.
Browser binaries are separate too. This path was exercised on macOS
arm64 with Node 24. Do a fresh build for other platforms.

~~~sh
npm init -y
npm install --offline --ignore-scripts --no-audit --no-fund ./game-anything-*.tgz
./node_modules/.bin/ga project capabilities --json
npm uninstall --offline --ignore-scripts --no-audit --no-fund game-anything
~~~

For a full installation regression from the source checkout, set
GA_OFFLINE_CLI to the archive path, GA_GODOT and GA_BLENDER to the
native executables and run `node harness/cli/test/content-install.mjs`.
The five individual SDKs remain separately installable without bundling
the CLI. If packing fails, fix the reported dependency in the build
checkout, then rerun with a fresh output path.

## Individual workflows

**Drive a streamed character from a walking clip.** Use gameplay stride
with a flat, looping art retarget clip baked using strideFit. In the Godot
project keep the two GLBs with their import settings, asset.tscn, asset.gd,
pulse.gdshader and budget.json together under res://actor. Generate a world
stream scene under res://regions. Mount a walkable collision surface under
the spawn point. Configure the sector key, collision mask, lookahead distance
in metres, resource paths, clip ID and moveset in examples/stride-fighter.json.

~~~sh
node harness/cli/ga.mjs project invoke --tool gameplay --operation stride \
  --input "$src/examples/stride-fighter.json" --out "$project/controls" --json
godot --headless --path "$project" --import
godot --path "$project" res://controls/crossing.tscn
~~~

The standalone @game-anything/gameplay package exports stride-fighter.json.
Use invoke('stride', recipe) and writeBundle in a new directory. Reuse
stride_fighter.tscn directly by assigning its terrain property to the
pager before adding the actor. The actor registers as an observer. Keep
the default upright metre scale. The camera and attack aim use the fighter's
facing. The rig follows travel direction. WASD moves and Q/E turns the view.
Keep local_controls off to supply direction and commands from your project.

- At startup the driver checks both imported clip lengths, motion joint
  endpoints and the loop seam of its descendants. It checks integer samples
  in each reported stance against maxDrift and verifies the motion joint and
  planted foot against both imported rigs at the first, middle and last
  stance frames (1 mm tolerance). Run check_motion.gd for subframe coverage
  before distributing a character. An invalid binding keeps
  the proxy visible and stops travel. Reimport both GLBs with the matching
  budget.json and instantiate the fighter again.
- The capsule moves at the clip's average speed by default. Disable
  use_clip_speed to use the fighter speed. The animation clock advances by
  accepted horizontal distance. The model subtracts baked travel once.
  Check stride_state, stride_distance and phase. Ground probes stop a step
  on unavailable terrain and resume automatically after mounting. Combat
  keeps ticking during the wait. Jumping holds the walking pose in the air.
- Stance intervals keep the model facing fixed, then ease toward the new
  direction in swing. Sharp reversals release a hold when its horizontal
  correction exceeds the capsule radius. Inspect turn_releases. Use a
  dedicated walkable collision mask. The probes check the centre and leading
  edge, and do not certify the entire sole or shoulder clearance. Validate
  slopes, transitions, turns and attack animations separately on your rig.

**Layer combat over a walk.** Add a combatPose field to the stride input
using examples/combat-pose.json or @game-anything/gameplay/combat-pose.json.
The timing example uses the same Reach clip for all moves to compare
different startup windows. For production, supply the matching attack
for every move and a reaction for hurt. Bake these clips in the same art
retarget run as Walk. In the example rig add Interact → Reach and Hit_A →
Hurt to examples/stride.json under clips. The 120 fps bake places the
right hand's furthest forward reach relative to the motion joint at frame
64. Set impactFrame in zero-based baked frames, independently of tickRate.

To author a slash from an existing take, see warrior-stride.json.
Keep Interact → Reach and add Interact → Cut with a rotationTracks
entry for Cut. Each source can supply one unedited action plus edited
variants. Each target clip and mapped target bone pair accepts one
axis and a sequence of frame and degrees keys. Use a nonzero vector
with components in [-1,1] in Blender target world coordinates, Z up.
The baker normalizes the axis, interpolates signed degrees linearly
from frame zero, and holds the final value. Return to zero explicitly
for a neutral finish. Keep changes below 180 degrees per baked frame
and inspect fast spins after export. Parent rotations affect descendants
first. For an edit that follows the limb, replace axis with
`"axisFrom":"lowerarm.r"` on wrist.r. Use the mapped direct parent.
The positive axis runs from its head to the child head, following the
parent pose and all ancestor edits each frame. Roll distribution and
support IK run afterwards and can modify the final pose.

Experimental swivelTracks use clip, upper, mid, tip and the same keys
as rotationTracks. Use a direct chain. After rotations and before twist
and IK, the middle joint orbits the posed upper-to-tip axis. Verify the
tip again between baked samples and after downstream corrections.

The Warrior example winds the right arm out to -54 degrees at baked
frame 28. Bind sweep to Cut with impactFrame 64. Compare against Reach
using the same target, controls and timing. Edit the recipe for a new
bake or adjust the generated FK action in editable.blend directly.
Keep direct edits in a separate file when rebuilding.

- Use the same arm or upper-body bone names on both LODs. Each listed
  bone must have a rotation track in every clip. The driver rejects
  ancestors and descendants of stance joints, including the feet themselves.
  Check stride_state before enabling input. Correct invalid bindings and
  instantiate again. Run check_motion.gd for the full motion report.
- The first active tick samples impactFrame even on a miss. A later
  collision uses the current pose. Startup and recovery interpolate around
  this point. blendTicks controls entry, cancel and return to walking.
  A damaging hit immediately selects the hurt marker and follows the
  remaining reaction through stun. Inspect combat_pose.clip, seconds and
  weight in combat_sample after the fighter is ready.
- Only the selected local rotations are layered. The controller keeps
  travel, aim and foot placement. Without a weapon the forward ray also
  decides attack contact.
- For a twistVolume sleeve, list all helpers and the hand together in
  combatPose.bones, or leave them all on the walk. Include the forearm
  to layer elbow motion. The driver uses the local helper rotation after
  blending to update the baked GA_Roll keys on each LOD. It leaves other
  shapes on the walk. If one helper's local roll spans 180° or more
  across the bake including rest, split that share across more helpers
  and rebake. Check partial blends, cancel, hurt and reset on the actor.
  A successful check_motion.gd run alone only covers the original clips.

**Replay a moving fighter.** A stride build with combatPose includes
check_stride.gd beside crossing.tscn. Copy examples/stride-replay.json
or the same file from @game-anything/gameplay and adapt the target and
events to your level. Keep check_motion.gd and pose_surface.gd beside
the GLBs for twistVolume actors. Import before running.

~~~sh
godot --headless --path "$project" --import
godot --headless --fixed-fps 60 --path "$project" --script controls/check_stride.gd -- "$PWD/replay.json"
godot --fixed-fps 60 --path "$project" --resolution 720x540 --script controls/check_stride.gd -- "$PWD/replay.json" "$PWD/review"
~~~

Use physicsHz 30, 60 or 120 with a matching fixed frame rate. The
commands use zero-based combat ticks. A button (light or heavy) and
incoming hurt apply once. Direction [x,z] persists until changed and
takes effect at the next physics step. A step can serve multiple combat
ticks. Set ticks (2 to 3600), minimum accepted travel minDistance in
metres and at least one expected tick and event. Optional target [x,y,z]
places a stationary damageable sphere with radius in metres and expected
total damage. Use requireWeapon for a mounted blade and requireVolume
for a corrective skin. Remove these requirements for unarmed or ordinary
actors. The example assumes a hit on tick 4 enabling the cancel on 7.

For a rigid weapon, set `"gripContacts":[{"mesh":"Rescue","radius":0.17}]`
using unique mesh node names present in both LODs. Keep check_prop.gd
and pose_surface.gd in the actor folder. Remove gripContacts to skip
the check. Each listed mesh must touch the prop within its radius in
metres from the socket. Intersections outside that sphere or on any
unlisted mesh fail the replay. Unknown top-level replay keys also fail.

Enable traceWeapon for a mounted weapon to include weapon_trace in
GA_STRIDE. Each combat tick records the clip, walk phase, and Base
and Tip in world metres. The optional sweep field reports the action
frame and result for that tick only. For a hit, fraction locates the
sample within the step and steps counts substeps visited. Compare
against an unchanged action on the same target to check the timing.

To check a rebind or changed animation against an approved take, record
each run with traceWeapon enabled. Check the exit code and save stdout
to a separate file for each. With both projects in the same world frame,
run the generated comparator from either project. The last argument is
the maximum marker displacement in millimetres.

~~~sh
godot --headless --path "$project" --script controls/compare_grip.gd -- \
  "$PWD/reference.log" "$PWD/candidate.log" 0.05
~~~

Require one GA_GRIP report with empty failures and exit 0. Exit 4 means
the recordings are incomplete, failed or incompatible. Record both with
the current checker. The replay_digest covers the two clock rates,
duration in combat ticks, commands, target and target radius. It does
not identify level geometry, so use the same map and starting transform.
Exit 5 flags event, damage or sweep differences (including substeps)
or excessive marker displacement. worst includes the combat tick,
marker, clip names and displacement. Check the individual replay logs
for the two complete paths. This compares sampled world positions.
It does not test every instant or infer artistic intent.

Each LOD reports grip samples on combat ticks and intervening physics
steps. The first 16 failed samples include clip blend, elapsed_s on
the combat clock, missing contacts and triangle witnesses in socket
coordinates. Tick -1 means before the first combat tick. When changing
physicsHz, recalibrate the target against the actual strike. Review
all three rates. This tests sampled edge crossings. It can miss motion
between samples, coplanar faces or a fully enclosed mesh. Use the
separate clip check for denser sampling.

Require a GA_STRIDE record with empty failures and exit code zero.
The report covers stance joint drift during each support window, both
rigs against the mounted Base and Tip, and corrected radii per combat
tick. Use check_motion.gd separately for sole vertices and subframes.
For the graphical command use a fresh absolute output directory. The
last sampled pose stays fixed while the camera crosses the LOD range.
Set viewYaw in degrees from -180 to 180 relative to the default camera.
For a side view of a grip issue at combat tick N, replay N+1 ticks,
drop later commands and events, and match damage and minimum movement
to the shortened interval. A grip failure still saves the final pose
when other checks pass, with exit code 5. These images do not capture
an intermediate physics step.
Keep the generated pose_surface.gd beside check_stride.gd. The camera
fits the posed geometry of both LODs and the mounted prop in one view.
Each view records how many visible primitives disappear when hiding
Near or Far independently. Use a stationary background and keep the
actor in view. Inspect both PNGs for seams, grip and silhouette.

**Bind a weapon.** Add examples/weapon.json (also available from
@game-anything/gameplay/weapon.json) as the weapon field beside combatPose.
Edit stride.json and reload crossing.tscn to adjust the volume. Match base
and tip to the centres of the capsule caps in metres along the named bone's
local axes, ignoring skin scale. The volume extends radius past each cap.
Both rigs need this bone on or below a masked joint. The near rig drives
physics across LOD changes.

For a visible weapon, copy examples/short_blade.tscn or the SDK export
@game-anything/gameplay/short_blade.tscn into the project root. Set the
following weapon field in your stride input. The handle extends back
toward the wrist. The damaging segment starts at the guard.

```json
{
  "bone": "hand.R", "scene": "res://short_blade.tscn",
  "base": [0, 0.2, 0], "tip": [0, 0.75, 0],
  "radius": 0.04, "mask": 1, "maxSubsteps": 32
}
```

The scene is optional. Use trusted rigid Godot scenes with script-free
Node3D, Marker3D and unskinned MeshInstance3D nodes. Place two Marker3D
children named Base and Tip directly under the root. The root transform
places the entire prop in bone space. Both transformed markers must match
the recipe within 0.5 mm. Correct a missing scene, an unexpected physics
body or mismatched markers before reloading. Keep the scene in the game
export preset when exporting selected resources.

One prop follows the near skeleton during movement, attacks, reaction and
reset. It replaces the practice arc. Check the mesh against the markers
after edits. Run check_prop.gd on both rigs for surface crossings. When
using a rotation from fit_socket.gd, compose it into the prop root once
and inspect the result with an identity Grip on that bone. Review the
far rig separately if its orientation differs from the near rig.

- Include damageable bodies with take_hit and blocking geometry in mask.
  Interaction keeps its forward ray. A chest-to-contact ray checks cover.
  Inspect weapon.last for tick, frame, steps, status and any overlap point.
  A blocked swing stays blocked until the next attack. A hit deals damage
  once and supplies the physics point to combat_sample.
- The first active tick checks the current capsule. Subsequent active ticks
  interpolate translation and shortest-arc rotation at up to one radius
  of estimated travel per step. A limit result suppresses the remaining
  swing. Check for teleports and discontinuities before raising maxSubsteps
  (up to 128). Test with a thin target between samples and behind cover.
- This is sampled single-target melee. Review weapon alignment and camera
  framing on the actual attack clips.

**Moving targets.** By default the blade tests bodies at the current
physics snapshot. A fast body can cross the blade between two snapshots.
For relative motion, register each nearby opponent on the attacker after
adding both to the world. Use a unique stable string key per opponent.

```gdscript
if not attacker.weapon.track("guard_7", guard):
    push_error("Check target key and collision shape")
# On despawn or before a teleport
attacker.weapon.untrack("guard_7")
```

Use a PhysicsBody3D with take_hit and one direct CollisionShape3D holding
a sphere or capsule. Keep uniform positive scale. The generated Fighter
already has a capsule. Move all targets before the attacker's combat tick.
For synchronized encounters, drive combat_tick in your own fixed loop
with automatic physics processing disabled on those fighters. Sample each
participant once per tick and update locomotion explicitly in that loop.

- The first active tick only tests present positions. Subsequent active
  ticks interpolate both centres and orientations. The relative translation
  plus angular travel determines the sample count. Registering late, changing
  shape or exceeding maxSubsteps disables that target's bridge for this tick.
  Its current pose is still tested. Inspect weapon.last.skipped for excess
  movement or invalid geometry. Re-register after teleporting. Round reset
  clears history and keeps registrations.
- World geometry and unregistered bodies use Godot rest contacts first at
  each sample. Among registered bodies in the first overlapping sample,
  the contact nearest the blade base wins, then the lexically smaller key.
  Inspect weapon.last.target, fraction and point. A chest ray checks cover
  against unregistered bodies. Registered targets do not act as cover.
  Keep walls and blockers outside the registry.
- This interpolates observed poses. Grazing contacts, curved paths between
  ticks, turns over 180 degrees and moving cover can still escape detection.
  Limit registrations to the encounter. The cost of reading shapes grows
  with registered bodies and the inner loop tests nearby candidates at each
  substep. For the short blade fixture run stride_relative.gd with
  -- 60 and then -- 60 baseline. Run stride_contact_bench.gd in the same
  project to time single-attacker stationary misses at four crowd sizes.
  Both scripts are under harness/cli/test/production.

**Combat.** Copy the practice folder into a Godot 4 project and run practice.tscn.
For an empty test project create a project.godot containing config_version=5 in the folder,
then run `godot --path "$work/practice" practice.tscn`. Use WASD, Q/E to turn, Space to
jump or vault the low obstacle, J to attack, K to guard, F to reset the target in reach.
Yellow telegraphs the next hit. The training geometry is a blockout. Change move.json
or use only the move bundle. Instantiate combat.gd with the parsed dictionary and call
step(attack,guard,incomingDamage,contact) once per logical tick. The cancel window
includes its first tick and excludes its last. Incoming damage interrupts cancellation.
Long chains return the latest 33 attack ticks. Bind sound and effect IDs via combat_event.
Set local_controls=false to drive direction, attack_pending and jump_or_vault from game code.
Use the move alone to leave an existing controller and camera intact.

**Combos and round comparisons.** Keep the single-move API above for one
attack. To author a graph of attacks, copy examples/moveset.json and run
the following from the repository root.

~~~sh
node harness/cli/ga.mjs project invoke --tool gameplay --operation moveset \
  --input "$src/examples/moveset.json" --out "$work/fight" --json
echo config_version=5 > "$work/fight/project.godot"
godot --path "$work/fight" performance.tscn
~~~

The standalone @game-anything/gameplay package exports moveset.json for
invoke('moveset',input). For an existing controller copy move.json and
combat.gd only. Call command(button,guard,incoming,contact) once per
logical tick. Supply "light", "heavy" or an empty string for no new press.
Use a damageable target in reach for contact. The example fighter uses the
first collider on a forward ray. Walls block the ray without confirming a hit.
Bind combat_event to your own sound and animation libraries. The practice
scene shows timing and a flash. Open performance.tscn for a jointed training
dummy with three example strikes, procedural swing and contact sounds, and
sparks at the actual ray intersection. Both scenes use the same simulation.

- In performance.tscn select Fighter/Performer. Clips maps move IDs to
  AnimationPlayer names. Defaults cycle through Thrust, Cut and Hammer in
  recipe order. Markers maps each clip name to its first active pose as a
  fraction strictly between zero and one. Startup and follow-through stretch
  independently. Zero startup samples the marker immediately.
- Edit performer.tscn in Godot to replace the children of Rig and the tracks
  in AnimationPlayer. Use a dedicated manual player with transform or blend
  shape tracks, a common rest pose at time zero and matching end poses.
  Keep root motion off the physics body. A missing clip or invalid marker
  leaves the base fighter in place and prints the move ID.
- Assign AudioStream resources by sound ID in Sounds, a separate Impact Sound,
  a project audio Bus and Color values by effect ID in Colors. The swing
  starts at the first active tick. Only a confirmed hit triggers Impact
  and Burst, including late contacts. Cancels, interruptions and resets stop
  both voices. Hold freezes poses and sparks while started audio plays out.
  Use T then N to inspect, F to reset while facing the target.

- All moves share one tick rate. openers maps the two buttons to idle attacks.
  Each source move and button has at most one link. A link uses the source
  move's half-open cancel window. The condition is any, hit after contact on
  a previous tick, or miss after all active ticks ended without contact.
  The new move pays its own cost and can hit once. Incoming damage interrupts
  before input unless guarded while idle.
- The most recent press replaces the pending press. Age equal to bufferTicks
  is valid. A value of zero allows only the current tick. A rejected spend
  clears the press without interrupting the current move. Returning to idle,
  guarding while idle and taking damage clear pending input. Long-chain
  diagnostics include actual button, press tick and acceptance tick for
  the last 33 attacks. A long sequence alone does not establish an infinite combo.
- In the moveset practice scene tap J for light and L for heavy. Hold K to
  guard. F resets the round when facing the target in reach. T holds the
  fighter and dummy, N steps combat by one tick while held. The white line
  marks the next frame and green marks the cancel window. For the example
  press J at tick 0 and L at ticks 4 and 15. A hit on each attack gives
  accepted ticks 0, 7 and 17. P saves the round under user:// and prints
  the full path. Save before exceeding 9,999 ticks. Start another round
  with F. Recording is opt-in outside practice via combat.recording at reset.
- Generate a second moveset at the same tick rate in a fresh folder. Compare
  it against the unedited saved round. Use absolute paths below. The script
  checks every original tick and the ledger before writing a comparison.

~~~sh
godot --headless --path "$work/fight" --script compare.gd -- \
  "$round" "$work/proposal/move.json" "$work/compare"
node harness/cli/ga.mjs project invoke --tool economy --operation replay \
  --input "$work/compare/candidate-replay.json" --out "$work/new-audit" --json
~~~

Read comparison.json and candidate-ticks.json for changed ticks, accepted
inputs, refusals and nominal damage. The proposal is a simulation holding
the recorded input, incoming damage and contact signals fixed. Repeat
live play when changing reach, movement or opponent behavior. Original
practice saves use playtest. For scripted captures supply simulation to
capture(route,origin). The opening energy grant has ledger time 1. An
accepted move at tick t has time t+2. To compare a forced spend, audit a
copy of the original replay.json with edits set to [{"row":4,"amount":31}].
In the sample, that transaction would put energy at -1. Replaying the
actual command with slam cost 31 rejects the attack and leaves 30 energy.
The two reports answer different questions.

**Routes.** Points are piecewise linear in Y-up metres. Route IDs and point order determine
segment names. Protected boxes reject placement. Obstacles describe existing scene objects
for conservative swept-box and sightline checks. Include them in the actual parent scene for
playtests. Jump links are endpoint candidates only. Open district.tscn, assign observer
to a moving Node3D to toggle distant sectors and collision. All meshes remain resident.
Each view_NAME.tscn shows the generated geometry and can be passed to ga godot capture.
For a width-only update copy the previous layout.json segments array into the new input's
previous field. Keep the other parameters fixed. Set resize.json scene to the district's
project-relative path and follow [Godot plan, apply, verify and revert](../native/README.md).
Unchanged dimensions emit no edit. Only changed meshes and collision shapes are assigned.
Transforms, hand-placed nodes and material overrides stay in the scene. Refresh protected
bounds from the actual layout before editing. Rebuild changed topology separately.

**Survey a saved district.** Generate a fresh world layout under zone in a
trusted Godot 4 project. Run from a copy with the project scripts enabled.
The last argument uses the actual P05 practice controller, whose upright
capsule must match the recipe. Omit it for a standalone CharacterBody3D probe.
Use absolute paths for project and work. Each report needs a new directory.

~~~sh
godot --path "$project" --fixed-fps 60 --script zone/survey.gd -- \
  res://zone/district.tscn . "$work/baseline" res://combat/fighter.tscn
godot --path "$project" --fixed-fps 60 --script zone/survey.gd -- \
  res://port.tscn Bay "$work/host" res://combat/fighter.tscn
~~~

The second command assumes port.tscn contains the generated district as Bay.
Use the real host and instance path to include scenery and blockers. For a
reproducible obstruction copy harness/cli/test/production/blocked_port.tscn to
port.tscn in a scratch project with the default zone and combat recipes.

- Read survey.json. Exit 5 indicates a failed walk or obstructed physics ray.
  Exit 4 indicates setup or output failure. Require an actual report and
  successful exit for approval. Each route runs both ways in the same scene.
  Use a static host without other players, competing cameras or scene changes.
  The test follows waypoints and does not jump between routes. Rays include
  collision bodies. Check screenshots for visual occlusion without collisions.
  Headless runs provide camera coordinates only. A fall may have no blocker.
- Edit only width in widths.json. Moved decks, missing segments, changed
  mesh dimensions or collision shapes are flagged under lock. Keep a copy
  of the survey. Treat it as trusted input and rerun after edits. Changes
  to sibling scenes or the layout recipe require a fresh survey as well.
  Only the external district file is digest-checked before native preview.
- Run the following command or use invoke('resize',request) from
  @game-anything/world. Review changes.json. Identical widths emit no edit.
  A locked edit, a width below capsule diameter or overlap with a protected
  recipe box stops the entire request. In the example, 3 m works for Pier_1
  and 6 m conflicts with lamp.

~~~sh
node harness/cli/ga.mjs project invoke --tool world --operation resize \
  --input "$work/host/widths.json" --out "$work/proposal" --json
~~~

Pass proposal/resize.json to the native Godot plan, apply and verify commands
above. Repeat the survey into a fresh directory before accepting. Revert on
a failed walk. Until the layout baseline is updated, an edited width stays
locked against accidental changes. World layout alone cannot detect manual
scene edits.

For repeated changes include the original world layout input as the
optional `recipe` field of the resize request. Keep the layoutDigest
written by survey.gd. Older surveys need a fresh run. The recipe must
reproduce the exact surveyed layout.json. This compares the generated
layout data, so keep the original seed, density and streaming settings
under version control too. A stale source, incomplete row set, changed
capsule radius, protected box or segment geometry rejects the request.

~~~js
const request = {...widths, recipe};
request.segments.find(s => s.key === 'Pier_1').width = 3;
const proposal = invoke('resize', request);
writeBundle('review', proposal);
~~~

With actual edits, review also contains recipe.json and layout.json.
The recipe keeps each route's default width and sets segmentWidths
by key, for example `[{"key":"Quay_1","width":2.5}]`. Width overrides
are in metres. They also apply to clearance and marker placement on a
fresh layout generation. The native resize operations only change the
selected meshes and shapes. Review any existing edge posts manually.

After native verification, stage the proposed layout.json beside
survey.gd in a project copy. Run the same survey again. Check both
directions, confirm the approved keys are editable and check all
previous hand edits remain protected. Keep the recipe and layout
together with the scene once accepted. On rollback restore both
data files alongside the native revert. The tool never replaces
them automatically. An unchanged request emits only changes.json.

**Open world.** Use `--tool world --operation stream --input examples/stream.json`
from this directory. The example expects the layout files under res://zone/.
Use saved Node3D scenes from the project for each sector. Assign an observer to
open_world.tscn. Set startup_sector to the player spawn ID to mount that tile synchronously
before physics starts. Wait for entered before teleporting actors to a cold destination.
For multiple live actors, assign additional_observers in the Inspector
or append Node3D references at runtime. The primary observer can be empty.
Distinct local positions share a resident set and one global load, mount
and release budget. Each successful mount pass rotates first choice among
live positions. The pager considers current coverage before reservations
and preload margins. It only retires a tile outside every live position's
retention radius and active previews. Freed and detached nodes are ignored.
Erase references to actors that leave permanently. The final observer's
departure suspends paging and keeps resident scenes until tracking resumes.
A larger union of active areas needs more memory. Check ground_hit separately
for each actor, including when two actors share a sector.

The pager uses a multiscale spatial grid. Graphical sessions default to four concurrent background loads,
one mount and eight releases per frame. It retains a sector within the
hysteresis band and frees it past the outer radius. Save gameplay state on leaving
and restore on entered. Headless runs of open_world.tscn load on the main
thread by default because concurrent construction of new meshes can fail on
the dummy renderer. Budget for synchronous file I/O there. Listen for unavailable and restore the missing scene.
Call pager.retry_failed("Bridge") with its sector ID, or pager.retry_failed()
for all failures. The return value counts cleared failures. The next paging
pass retries in-range tiles under the usual budgets and admission checks.
Wait for entered and verify ground_hit before moving. Include the referenced
scenes in exports. Adjust spare_scenes (default 12 distinct resources) to fit memory.
Scene instantiation runs on the main thread. Measure on the target device.
From the repository root run `node harness/cli/test/world-benchmark.mjs` for 4096 tiles,
with an optional path to a trusted baseline pager.gd and GA_PAIRS=5 for alternating runs.
Set GA_SEGMENTS=1 for 100 long diagonal segment queries. The benchmark
compares every sector against a full scan outside the timer and requires
identical ordered results across builds. Compare segments.p95_us alongside
startup_us, peak_static_bytes and pager_us. Compact centres and double
precision radii trade startup work and memory for cheaper repeated queries.
Set GA_FOUR_ROUTES=1 to add four parallel tracks 288 metres apart.
The first 128 ticks fill the preload rings. The next 1,728 ticks check the
nearest sector on each track. This measures paging and residency only.
Raw microseconds and counts go to .ga-tmp/world-*/. Headless fixed-step wall intervals
exclude display pacing and GPU cost. Static memory is Godot's allocation counter.

**Fast routes and cold transfers.** To prefetch along a known path, call
`world.preview_route(points)` before each paging pass. Provide up to eight
future observer positions in travel order as a PackedVector3Array, in the
World node's local coordinates. The request lasts one pass. Empty, oversized
or nonfinite inputs clear the previous request. The last two return false.
Current coverage takes priority over forecast coverage, followed by the
ordinary preload margin. The existing load and mount limits still apply.
Longer forecasts can retain more sectors.

For a jump use `world.crossing_sectors(start, goal, padding)` in world-node
local coordinates. The result includes sector spheres touching the padded
segment, in stable bucket order. Supply a conservative nonnegative padding
for the arc and capsule. Pass the keys to preview_sectors and check ground
after mounting. For a long trip split the route into short legs to avoid
pinning the whole corridor. Reload the scene after changing the catalog.

For independently moving actors pass the tracked Node3D as a second
argument to `world.preview_route(points, actor)` or
`world.preview_sectors(keys, actor)`. Submit before the pager processes.
Each actor has one slot per method. A new submission replaces only that
slot. Empty arrays cancel it. Untracked actors are ignored at consumption.
Calls without an actor share a separate default slot per method. Explicit
sector keys precede point samples within a slot pair. Actors take turns,
even if they currently stand together, and shared tiles mount once.
Preserve the live observer while
a destination is loading. For example, in a controller's physics tick:

~~~gdscript
# destination is in the World node's local coordinates. Layer 4 holds ground.
world.preview_route(PackedVector3Array([destination]))
var hit = world.ground_hit(destination, 1.0, 3.0, 8)
if not hit.is_empty():
    actor.global_position = hit.position + world.global_basis.y.normalized() * foot_offset
~~~

Use a dedicated ground layer. The ray runs from rise metres above the point
to drop metres below it in local space. It returns a physics hit with sector
ID only if the first collider belongs to a mounted sector. Stop requesting
to cancel. Handle unavailable and check for capsule clearance, slope and
moving obstacles in your controller before moving a live actor.

For offline animation fitting, sample a stationary actor footprint after
the sectors have mounted and physics has caught up. Use an upright rigid
transform relative to the pager, X/Z half extents, vertical reach above
and below the actor, ground mask and maximum vertical residual in metres.

~~~gdscript
var pose := Transform3D(Basis(Vector3.UP, 0.6), Vector3(24, 2, 0))
var result = world.support_plane(pose, Vector2(0.6, 0.6), 1, 1, 0.001)
if result.passed:
    recipe.soleFit.merge(result.fit, true)
else:
    push_error(result.reason)
~~~

The optional grid radius (1–8, default 2) gives 3×3 to 17×17 physics
rays. Pass the actor as the last argument to exclude its collider.
Check sectors and max_error_m. Missing hits, unsupported slopes and
excess deviation from one fitted plane produce no fit. A small obstacle
can fall between grid points. Recheck the actual skinned shoes with
`check_motion.gd --terrain` after baking. Keep all transforms unscaled.

For an automated coverage run, add the optional survey object to your
`world stream` input. This example expects a continuous deck with colliders
on layer 1 from x=0 through x=96. Sector A contains the start.

~~~json
{"start":"A","points":[[0,1,0],[96,1,0],[0,1,0]],"speed":420,
 "leadTicks":6,"rise":1,"drop":2,"mask":1}
~~~

Generate into a fresh directory in the project. Reuse the CLI or call
`invoke('stream',input)` and `writeBundle` in @game-anything/world. Set
speed in metres per second, leadTicks from 0 to 8, mask to a physics layer
bitmask. Run in a trusted project, substituting your directory for regions.

~~~sh
godot --headless --path "$project" --fixed-fps 60 --script regions/survey_stream.gd
godot --path "$project" --fixed-fps 60 --script regions/survey_stream.gd
~~~

The probe advances one physics step per sample, stopping at each waypoint.
It deliberately crosses missing floors. STREAM_SURVEY records the first 32
gap coordinates, total misses, failed sectors, startup time, peak residency
and paging times including forecast construction. Exit 4 flags missing
coverage, failed loads or a step below coordinate precision. Compare leadTicks
0 with a short forecast on the same route. Headless timings do not predict
background loading or frame presentation. These are point samples, so also
run your controller over narrow gaps, jumps and overhangs.

From the repository root, use `GA_TRAVEL=1 GA_PAIRS=2 node harness/cli/test/world-benchmark.mjs`
to create 4,096 separate tile scenes with shared imported props and run the
7.3 km route in both test orders. Add `GA_TRAVEL_RENDER=1` for a graphics run.
The benchmark stores travel.json and engine logs under .ga-tmp/world-*/.

**Controller clearance on streamed routes.** After the point survey, use
walk_stream.gd in the same bundle to drive an actual P05 CharacterBody3D.
For a new controller in a project with the stream bundle under regions, run

~~~sh
node harness/cli/ga.mjs project invoke --tool gameplay --operation practice \
  --input harness/cli/lib/project/production/examples/gameplay.json --out "$project/combat" --json
godot --headless --path "$project" --fixed-fps 60 --script regions/walk_stream.gd -- res://combat/fighter.tscn
~~~

- To save a report, append a fresh absolute directory after fighter.tscn.
  The parent must exist. Open walk.json for position and view coordinates.
  In a graphical run, failures after spawn also save stop.png. Orange marks
  the blocking collision shape and red marks the hit or missing ground sample.
  The review camera adds light and shows only currently loaded sectors.
  A capture or report write failure returns exit 6.
- Supply a trusted P05 controller with an upright Collider capsule and its
  feet at the origin. Use a separate physics layer for walkable floors.
  Set survey.mask to that layer and the fighter's collision_mask to include
  both floors and obstacles. If a roof shares the floor layer, a ray from
  above can select the roof as the starting surface. Keep the route points
  near intended foot height and within rise and drop of the surface.
- The test places the fighter once at spawn, checks initial clearance,
  then drives its direction input at survey.speed. It checks ground support
  every half capsule radius or 20 cm, whichever is smaller. It brakes for
  up to one physics second if the next step lacks support. Inspect waits
  even on a passing route. Godot handles collisions through move_and_slide.
  Unmarked segments require continuous ground contact. Mark jumps and
  vaults as shown below. Test moving platforms and ladders separately.
- STREAM_WALK reports position, zero-based segment, ticks, waits, sampled
  rays and peak resident count. Exit 4 reports the first failure, including
  a gap coordinate or the blocking node and contact point when available.
  The floor samples follow the centre line. Check narrower holes, edge
  balance and all approach angles separately. For automated comparisons
  keep the same controller resource, engine physics rate and layer masks.
- Run `GA_WALK=1 GA_TRAVEL=1 node harness/cli/test/world-benchmark.mjs`
  for the raised-deck failure and flush-deck control in the generated test
  project. Add GA_TRAVEL_RENDER=1 for graphical background loading.

**Authoring jumps and vaults.** In a fresh Godot project with the world
and gameplay packages installed, run this module from the project root.
The repository recipe is examples/crossing.json. Each deck and the hurdle
remain editable in their district scenes.

~~~js
import {invoke,writeBundle} from '@game-anything/world'
import {invoke as gameplay} from '@game-anything/gameplay'
import input from '@game-anything/world/crossing.json' with {type:'json'}
import fighter from '@game-anything/gameplay/example.json' with {type:'json'}

for (const deck of ['west','east']) writeBundle(deck,invoke('layout',input[deck]))
writeBundle('regions',invoke('stream',input.stream))
writeBundle('combat',gameplay('practice',fighter))
~~~

Run the walk command above. In regions/route.json, survey.actions becomes
the top-level actions array. An entry such as
`{"segment":1,"kind":"jump","landing":"East","tolerance":0.14}`
starts at points[1] and targets the ground beneath points[2]. Use "vault"
for a low obstacle. Put a walk segment between crossings to adjust the approach.
The point survey still flags gaps on this route.

- Include the full collision bounds in each sector radius, including overhead
  geometry. The walker reserves nearby sectors along the crossing through
  touchdown, allowing up to one physics second for loading before takeoff.
  The pager keeps its normal per-frame mount limit. Extra sectors near
  the path can contribute to waits and peak residency.
- The fighter faces the goal, invokes jump_or_vault and steers toward the
  target each tick. The controller selects the actual action. Inspect
  actions[].actual, peak_m above takeoff, landed and error_m at first floor
  contact. The landing must match the sector and 3D tolerance in metres.
  A wrong action, wall or ceiling hit stops the run. Adjust the approach,
  obstacle or destination in the project, then rerun to a new report folder.
- This is a standing takeoff with automatic steering. Test running starts,
  player input timing, moving obstacles and off-axis vaults in play as well.

**Coastal districts.** Generate into an empty folder inside a trusted Godot 4 project.
The portable world package exports the same recipe as `@game-anything/world/coast.json`.

~~~sh
node harness/cli/ga.mjs project invoke --tool world --operation coast \
  --input harness/cli/lib/project/production/examples/coast.json --out "$PROJECT/bay" --json
godot --headless --path "$PROJECT" --import
godot --path "$PROJECT" res://bay/coast.tscn
godot --headless --path "$PROJECT" --script bay/bake_coast.gd
godot --path "$PROJECT" res://bay/baked_coast/district.scn
~~~

Use Tab for the panorama, T to follow the road, WASD to take over, Shift to run,
Space to jump, Q/E or right drag to turn and R to respawn. The default body is a capsule.
For the practice controller put the gameplay practice bundle in bay/combat. Add a licensed
traveler.glb with Idle, Walking_A, Running_A and Jump_Idle clips for animated playback.
The repository test creates both variants. Run
`GA_TEST_DIR="$PWD/.ga-tmp" node --test harness/cli/test/coast.test.mjs` after creating .ga-tmp.
Open the reported port/project.godot with Godot 4.7. Run
`node harness/cli/test/coast-review.mjs /absolute/path/to/port` on a graphics machine
for five paired headless load and traversal checks followed by panorama and street
captures. The load interval includes scene loading, instantiation and tree entry.
It excludes engine startup, import and presentation.

Use metres in local Y-up coordinates. Set shore knots to [z, east edge x, base height]
in increasing z. Land extends west, piers east. Road, spawn and building anchors
are [x,z]. Boats take [x,z,yaw in degrees]. Choose a road starting near spawn and
ending at the beacon. Review turns, slopes, clearance and scenery on foot after edits.
The validator checks bounds and inlet crossings, without solving arbitrary intersections.
Move named scene nodes in a copy of coast.tscn, then bake from that copy's directory.
Keep the companion scripts, JSON and shaders. The bake writes a new binary scene with
shared material, static meshes and collision bodies. This skips procedural construction
on load. It leaves the source unchanged. Use a new directory per revision, and switch
the scene reference back to roll back. Keep custom materials as node overrides.
To integrate in another world, turn off playable and provide_lighting on the district
root in the editor and save a wrapper scene. Keep one sky, one sea and one player
per view. The district contains its own horizon and water plane, so avoid overlapping
copies. This operation authors a single bay. Use stream for separately authored sectors.

**Continuous coasts.** Use world corridor for a single long shoreline with several
vegetation zones, one sky, one sea and a shared road. The recipe is also available as
`@game-anything/world/corridor.json`. Author the shore and road like world coast.
Add sorted non-overlapping zones with local Z limits from (inclusive) and to (exclusive),
ground and leaves as six-digit sRGB hex, scale, and a species of fir, broadleaf, cypress
or pine. The first road point is the upland destination. The last is the beacon.
The sample mixes a conifer ridge, orchard, uplands and the fishing village.

~~~sh
node harness/cli/ga.mjs project invoke --tool world --operation corridor \
  --input harness/cli/lib/project/production/examples/corridor.json --out "$PROJECT/trail" --json
godot --headless --path "$PROJECT" --import
godot --headless --path "$PROJECT" --script trail/bake_coast.gd -- --stream 24 52
godot --path "$PROJECT" res://trail/streamed_coast/district.scn
~~~

Choose a new folder for each bake. Both coast and corridor accept the same streaming
arguments. The first sets band length along local Z in metres (8–256), the second
sets the preload distance from a band edge (8–1024). Bands stay loaded an extra
half length on retreat. Smaller bands divide collision work across more scene mounts.
Tune against a real route and measure streaming overhead. Keep every band, its JSON
manifest and companion scripts in exports. The scene keeps the continuous terrain
surface, landmarks, buildings and coarse tree silhouettes resident. Near trees, verge
detail and terrain collision stream from the band files. Trees with authored children
or Boolean metadata keep_resident set to true stay in the parent. For manual edits
keep the generated Terrain transform at identity. Work in a copy of the source scene
and retain the previous bake until the new one has been checked in the engine.

Press U to follow the road toward the first point and I to head back toward the last.
Steer manually to end guidance. If a band cannot be loaded, the built-in walker waits
at the edge. Restore the matching band file, then press L. R returns to spawn.
When integrating a separate controller, set playable to false, assign stream_observer
to your actor and wait for ground_ready(local_position) before moving the body.
Without a live observer the district issues no new sector requests. Removing the
observer drains outstanding requests and keeps mounted sectors until tracking
resumes or the district is freed. Check
pager.unavailable for diagnostics. The safety margin assumes normal walking and
running speeds. Teleports need a held actor until the destination floor loads.

For the sample benchmark, place the generated files at the root of a new test project
with project.godot, import and run both the ordinary bake and the streamed bake.
Use `node harness/cli/test/corridor-benchmark.mjs "$PROJECT"`. Append another project
with matching sources and a different band length for a third pass. This runs five
alternating rounds at fixed 60 Hz simulation time. floor_us starts at scene load and
ends when the actor first reports floor contact. Wall-clock physics intervals and the
Godot static allocation counter exclude the first 120 ticks. These headless numbers
exclude presentation and GPU cost.

On an Apple M5 with Godot 4.7.2 and the bundled corridor recipe, the five-run
median of the worst physics interval was 6.05 ms at 24 m per band and 1.90 ms
at 8 m. Both used 52 m preload. The median P99 rose from 0.478 to 0.523 ms
at the smaller size, with 15 instead of 6 bands resident at peak. The whole
baked scene had a 0.835 ms median worst interval and 0.517 ms median P99.
Choose the smaller size to limit mount spikes on this route and recheck the
tradeoff after changing assets or hardware.

For sampled views, create an empty capture folder
and run the following from the repository root on a machine with graphics output.

~~~sh
godot --path "$PROJECT" --resolution 1280x720 --fixed-fps 60 --disable-vsync \
  --script "$PWD/harness/cli/test/production/corridor.gd" --quit-after 13500 -- capture "$CAPTURES"
~~~

**Roadside buildings.** Call world frontage with a landscape recipe and
a frontage object (examples/frontage.json). The separate world package
exports both examples. To plan and bake in one pass, put frontage on
landscape or on woodland's nested landscape.

~~~js
import {invoke, writeBundle} from '@game-anything/world';
import landscape from '@game-anything/world/landscape.json' with {type:'json'};
import frontage from '@game-anything/world/frontage.json' with {type:'json'};
const layout = invoke('frontage', {landscape, frontage});
writeBundle('survey', layout);
const resolved = JSON.parse(layout.files.find(f=>f.name==='landscape.json').content);
writeBundle('project/town', invoke('landscape', resolved));
~~~

- Distances are metres along the road from its first point. Left and
  right face increasing station. Each row tests from, from+1, … through
  to. Stable IDs combine row ID and metre offset. Rows run by ID. Existing
  houses reserve both space and IDs. Copy a chosen house and its pad back
  into the source to keep them fixed. For fully manual editing use the
  resolved landscape.json, which contains no placement rules.
- Setback adds space outside the road and lot. Gap separates lots.
  The house envelope has radius 4.2 m. With optional padDepth the radius
  becomes 5.6 m. Each row stops at limit. Missing minimum fails before
  output. See frontage-report.json for rejection counts and pre-pad
  terrain measurements. Roof options are gable, hip and terrace.
  roofColor and shutters are six-digit hex. Doors and terraces are
  decorative, with a solid wall collider and no interior navigation.
- maxRelief bounds sampled height range across the original footprint.
  padDepth caps each vertex displacement from the graded grid. The
  combined terrain must still fit grading.maxCut and grading.maxFill.
  grading.json lists actual pad peaks. The solver checks support at
  121 footprint samples and the front step. It does not certify an
  accessible path from that step to the road.
- After --grid-batch, run Godot with --headless --path project --script
  town/survey_pads.gd. It checks the baked house and uses six physics
  rays per pad with a 2 cm tolerance. Exit 4 indicates a stale or
  missing grid, missing pads or a failed inspection. Check the route
  separately with survey_road.gd.

**Inland terrain and two-dimensional paging.** Use world landscape to grade a
mountain road, shape the two coasts and inspect the result from above. The following
commands create a new project from the repository root. For an existing project use
a fresh subfolder and prefix the Godot script and scene paths with its relative name.

~~~sh
project=$(mktemp -d)/island
node harness/cli/ga.mjs project invoke --tool world --operation landscape \
  --input harness/cli/lib/project/production/examples/landscape.json --out "$project" --json
printf 'config_version=5\n[application]\nrun/main_scene="res://coast.tscn"\n' > "$project/project.godot"
godot --headless --path "$project" --import
godot --headless --path "$project" --script bake_coast.gd -- --grid 16 28
godot --path "$project" res://grid_coast/district.scn
~~~

The separate package exports `@game-anything/world/landscape.json`. Use the same
controller options as coast. M opens the aerial view, Tab toggles walking and the
panorama, U follows the switchbacks inland and I follows the road back to the beacon.
The mesh is a single-valued height field. It supports one land interval per local Z,
with a separate mesh for each building. It does not model caves or stacked roads.

- Author west as ordered [z,x] knots covering the same Z limits as shore.
  Both edges need at least two metres of separation. Positions use local metres.
- Add named relief brushes with at [x,z], radii [rx,rz] and signed lift. Each brush
  fades to zero at the ellipse boundary. Set alpine.treeline and alpine.snowline
  in metres. Steep rock faces and high ridges exclude tree placement. Circular
  clearings reserve trunk positions. They leave the terrain and hand-placed nodes intact.
- To draw a ridge or ravine in landscape or woodland, add landforms to
  the landscape recipe. Try the array from `@game-anything/world/landforms.json`
  with the example landscape and an empty relief array. Each path has
  2–128 local [x,z] positions on land. Its symmetric section contains
  [distance from path, signed lift] pairs in metres. Start at distance
  zero, increase distance by at least one metre per point, and end at
  zero lift within 160 m. Lift ranges from −80 to 80 m. For example,
  the following valley has a low floor, raised sides and smooth shoulders.

~~~json
{
  "landforms": [
    {"id":"RedGorge","path":[[-29,40],[-23,57],[-33,78],[-15,109],[-4,138]],
     "section":[[0,-15],[5,-14],[11,7],[18,8],[28,0]]}
  ]
}
~~~

  Distance uses the closest segment, including the end caps. A path
  crossing itself applies once. Separate features add together before
  coastal taper, rock detail and road grading. Compare rawY and gradedY
  at path control points in grading.json. A point can move vertically
  when the nearby road is cut or filled.
- grading.slope is the target centreline angle in degrees. grading.shoulder controls
  the transition to natural terrain in metres. Review grading.json for the maximum
  cut and fill, peak coordinates cutAt and fillAt, per-segment slopes and
  the sequence of grading passes. Optional grading.maxCut and grading.maxFill
  reject excessive vertical changes at terrain grid vertices, in metres.
  A failure gives the local [x,z] location to edit.
  Samples on the finished triangles are spaced at most 0.5 m apart. A warning after
  four passes calls for a route or terrain edit. Check the outer edges and controller
  clearance in Godot separately. Edit the original recipe and regenerate to a fresh path.
- The grid baker also accepts coast and corridor. Supply the tile side and preload
  distance. It assigns each collision triangle once, tracks its actual extents across
  boundaries, and checks overlapping tiles before movement. Each compressed sector
  holds the full ground, collision and near vegetation. When it leaves, an indexed
  proxy replaces it. The baker keeps exposed edges intact and collapses only
  closed six-triangle fans. It first tries a shared plane with 3 cm
  vertical tolerance. For a regular three-row patch it can instead check
  the centre and the intersections of the old and new diagonals. Between
  these points the height difference is piecewise linear. Both methods
  preserve a 6 cm vertical envelope on the single-valued surface.
  Check the terrain counts in sectors.json and inspect color changes
  on transition. Road, buildings,
  ocean, tree and terrain proxies remain resident. For an external actor
  with playable disabled, set stream_observer and wait for ground_ready(local_position)
  before releasing physics. Use the complete matching bake on the same engine build.
  Missing or displaced ground geometry and stale collision stop the built-in walker. Restore the correct
  tile from that bake and press L to retry.
- Audit the saved terrain after baking. Use the matching grid name and
  replace the example triangle budget with your own.

~~~sh
godot --headless --path "$project" --script survey_lod.gd -- grid_coast
godot --headless --path "$project" --script survey_lod.gd -- batched_coast --max-far-triangles 75000 --max-error-mm 60
~~~

  LOD_SURVEY reads the stored collision and near mesh, separates terrain
  from tree slots, and matches the oriented faces of the distant mesh.
  It verifies intact rims, samples the removed centres and intersects the
  original spokes with replacement diagonals. worst.district_xyz is the
  local point to inspect. The optional error budget accepts 0–60 mm.
  The triangle budget counts the district's complete far terrain, including
  currently hidden tiles. It excludes trees and other props. Exit 4 means
  invalid input, incompatible topology or missing data. Exit 5 means a
  measured budget failed. Require both exit 0 and passed=true. This check
  covers geometry. Evaluate materials and frame pacing in a graphical run.
- For the sample project, bake again without arguments and with `--stream 16 28`
  to add whole and band controls. Use `--grid-base 16 28` for a grid with the
  original resident land mesh and uncompressed sectors in grid_base_coast.
  Run `node harness/cli/test/corridor-benchmark.mjs "$project"` to compare them.
  For a continuous rendering sample on the mountain route, run the following
  with grid and grid-base in turn. It measures frame_post_draw intervals and
  Godot draw counters for 2,400 frames after warm-up. Display pacing can cap the
  result. The intervals include waiting for presentation and CPU work.
  DRAW_SAMPLE also reports render_cpu and render_gpu in milliseconds for
  the root viewport, with sample counts and P50, P95 and P99. Unsupported
  counters return null. Check actual resolution, device and sample count.
  Run scenes sequentially in the foreground and repeat in reverse order.
  Draw calls and primitives are medians across the entire renderer.
  For visual review, replace `present grid` with
  `live "$work/frames" grid 2,60,450,1350` using a fresh absolute path
  under an existing directory. Pick batch for --grid-batch. This saves
  step*.png after each selected draw with the normal render loop active.
  Keep the quit limit above the last tick and check the last LIVE_SHOT.
  Run timings separately to exclude image readback. Sparse forced draws in
  capture mode can show black terrain during startup on Metal.

~~~sh
godot --path "$project" --resolution 1280x720 --fixed-fps 60 --disable-vsync \
  --script "$PWD/harness/cli/test/production/corridor.gd" --quit-after 2600 -- present grid
~~~
  Run `godot --headless --path "$project" --script "$PWD/harness/cli/test/production/inspect_grid.gd" --quit-after 120`
  to compare all sample tile faces with the whole scene and ray-test the grading report.
  For the same Metal or other graphics capture as above use `--quit-after 21500`
  and append `grid` after the capture directory.

**Mixed woodland.** Use world woodland to replace the default random forest
with explicit planting areas on the same landscape. From the repository root run

~~~sh
work=$(mktemp -d)
node --input-type=module - > "$work/forest-input.json" <<'JS'
import fs from 'node:fs';
const recipe = name => JSON.parse(fs.readFileSync('harness/cli/lib/project/production/examples/'+name+'.json'));
console.log(JSON.stringify({landscape:recipe('landscape'),...recipe('stands')}));
JS
node harness/cli/ga.mjs project invoke --tool world --operation woodland \
  --input "$work/forest-input.json" --out "$work/valley" --json
~~~

Use the same project.godot and grid bake as landscape. For the standalone SDK,
import landscape.json and stands.json from `@game-anything/world` and call
`invoke('woodland',{landscape,...stands})`.

- Draw each stand as a simple [x,z] polygon in metres, without repeating the
  first vertex. The target is polygon area times perHectare divided by 10,000,
  rounded per stand. The sum including pins must fit landscape.trees (up to 600).
  Put priority stands first. Overlap respects the greater trunk spacing.
- Edit elevations in metres, slope in degrees, patchSize in metres, species
  weights, scale ranges and leaf tints. Slope uses centred one-metre differences.
  Roads, structures, clearings, treeline and shores constrain procedural planting.
  Inspect forest.json for actual transforms, shortfalls and rejected candidates.
  The mixture weights are probabilities. The generator tries 48 candidates per
  requested tree and reports a warning if it runs out of space.
- Give each stand a unique ID to keep its random sequence independent. Use
  pinned entries for hero trees. Copy at, yaw, variation, species, scale and tint
  from forest.json and supply an ID. Pinned trees keep local XZ, follow terrain
  height and stay in the parent scene. Pins override ecological limits and
  clearings. A blocked pin fails with its ID. The tool does not read editor
  changes back into a recipe. Rebuild to a fresh directory and retain originals.

- The optional top-level woodland field `canopy` defaults to
  `{"branches":7,"droop":0.35,"irregularity":0.7}`. Set branches to 0
  for the earlier lightweight shapes. Values 1–10 control secondary
  branches on pine and broadleaf and the density of branch layers on
  fir and cypress, which retain at least three boughs per layer.
  Droop and irregularity range from 0 to 1. The former lowers branch
  tips and the latter varies spacing and reach. Placement and seed stay
  fixed. For individual overrides edit the Grove node in coast.tscn,
  save and reopen the scene, then rebake. The frozen mesh holds the result.
- Run a grid or band bake with `treeBudget` omitted or 0 first. Inspect
  canopy in sectors.json and the CANOPY log. nearTriangles sums all
  streamed tree meshes, residentTriangles counts unpaged trees, and
  proxyTriangles counts distant substitutes. Inspect sectors[].canopy
  for individual counts. The totals exclude child decorations, grass,
  terrain and all additional render passes. Use a continuous sample to
  measure frame cost with your camera and hardware.
- Set top-level `treeBudget` or Coast's Tree Budget to cap the near
  tree triangles per cell (1–1,000,000). On exit 8 with
  TREE_BUDGET_EXCEEDED, check the peak sector ID and measured count.
  Reduce branches or planting density, or try smaller cells. Use a fresh
  destination on retry. The check runs before sector writes. Whole-scene
  baking has no cell budget.

**Tree silhouettes at streaming distance.** Woodland defaults to
`treeProxy: "fitted"`. It fits crown width, offsets and colour to the local
foliage mesh, following separate fir branch layers when available.
`treeProxy: "simple"` keeps the earlier cones and shorter build path.
For an individual project toggle Fit Tree Proxies on the Coast root and
rebake from the editable scene. Inspect canopy.fitted in sectors.json.
Empty or degenerate foliage sections fall back to simple geometry.
Pinned and decorated trees remain in the parent. Fitting does not change
the treeBudget limit, which applies to streamed near trees only.

Landscape also accepts treeProxy, canopy, treeTransition, treeBudget,
proxyBudget and morphRoadDistance directly. Omit those fields to preserve
its original scatter defaults. For woodland keep them on the outer request.
Use `treeProxy: "hull"` to fit broadleaf and pine foliage from extreme
vertices in 26 directions. Each closed crown uses up to 48 triangles plus
the trunk. Degenerate support sets fall back to section fitting. Check
canopy.hull and canopy.fitted on the baked manifest. Review silhouette
and colour changes per species before choosing an approach.

Use `treeProxy: "branch"` to retain the layered fir and cypress profile
at a higher triangle cost. The bake keeps five faces per core and two per
bough, uses hull fitting on pine and broadleaf, and falls back to section
fitting on unbranched crowns. Check canopy.branched and proxyTriangles,
set proxyBudget per district and rebake. The default is seven branches
per lower whorl in this mode. Set canopy.branches to tune density.

For close roads and hero viewpoints use `treeProxy: "morph"`. This keeps
individual branches and folds the smaller features into their parent
edges. The opaque surface uses one draw during transition. It needs more
distant triangles and storage. Add these fields to a woodland request to
concentrate the cost on the travelled route.

~~~json
{
  "treeProxy": "morph",
  "morphRoadDistance": 10,
  "treeTransition": 5,
  "proxyBudget": 80000
}
~~~

- Omit morphRoadDistance to apply morph to the whole stand. When set,
  the bake checks each edited stem position against the nearest road
  centreline segment in local XZ metres. Distant stems use fitted proxies.
  In the Coast inspector enable Morph Tree Proxies and set Morph Road
  Distance (zero for all). Rebake after changing either. Pinned and
  decorated trees keep their original meshes.
- proxyBudget caps the **total** triangles of the distant forest across
  all cells. Omit or use zero for no cap. A failed bake exits 8 with
  PROXY_BUDGET_EXCEEDED before writing sectors. Reduce the road distance,
  planting density or branch count, then retry in a fresh destination.
  Inspect canopy.morphed, fitted and proxyTriangles in sectors.json.
  The sample with a 10 m distance used 78,536 triangles across 509 trees.
  Always remeasure after edits. treeBudget still limits near trees per cell.
- Grid transitions need the CUSTOM0 position stream and tree_morph.gdshader.
  Keep them together when moving the native scenes. During transition the
  shader interpolates one set of vertices. At the outer boundary the pager
  replaces the mesh with the surviving triangles. With treeTransition 0
  only the immediate swap remains. Check silhouette, shadow motion,
  first draw time and memory on the intended hardware before shipping.

For an A/B review, generate two fresh projects with the same woodland
recipe except for treeProxy. Standalone packages include review_canopy.gd.
Bake the unbatched grid for both and keep the same renderer and resolution.

~~~sh
for mode in simple fitted
do
  godot --headless --path "$work/$mode" --script bake_coast.gd -- --grid 16 28
  godot --path "$work/$mode" --resolution 320x240 --fixed-fps 60 \
    --script review_canopy.gd -- "$work/$mode-shots"
done
godot --headless --path "$work/fitted" --script review_canopy.gd -- \
  compare "$work/simple-shots" "$work/fitted-shots"
~~~

- Use fresh absolute output directories. Append space-separated populated
  sector IDs after the directory for a smaller review. Each cell produces
  three pairs of transparent near and far PNGs from fixed orthographic
  angles. The camera fits the near geometry. canopy.json lists the poorest
  overlap first. IoU divides shared silhouette pixels by their union with
  an alpha threshold of 0.5. rgb_mae measures mean absolute display RGB
  error on shared pixels only, on a 0–1 scale. Check both measures and
  open the images, especially sparse trees and narrow treetops.
- Compare mode reads the saved PNGs again. It rejects missing pairs or
  changed near references with exit 4. Use CANOPY_COMPARE to identify
  regressions. Rendering, asset and camera changes can invalidate references.
  These are isolated tree views. Walk through the district separately to
  review occlusion, shadows and switching against terrain. Use present
  batch to measure actual batched cost. A detailed proxy can increase
  triangle counts even when draw calls remain unchanged.
- For the included sample, run the graphical comparison from the repository
  root with `GA_CANOPY_REVIEW=1 node --test --test-name-pattern='woodland proxy review' harness/cli/test/coast.test.mjs`.
  Set GA_TEST_DIR to an existing directory to retain the projects and images.

**Transitions while moving.** For woodland grids `treeTransition` sets the
horizontal distance in metres over which each streamed tree changes detail.
The default is 5. The inspector exposes Tree Transition on Coast. Rebuild
after editing it. Choose 0 for an immediate sector swap without storing
individual distant meshes. Existing bakes without those meshes keep their
original behaviour. The allowed range is 0–32 m. The transition spans up
to 75% of the preload distance so there is always a fully detailed inner
region. With preload 28 and width 5, a stem is fully detailed within 23 m,
uses both meshes between 23 and 28 m, then uses its distant shape.

- The closest live observer determines detail using local XZ distance. Fitted and simple trees use complementary screen samples across 32
  steps. During the transition there is an extra mesh draw and some
  fine stippling. A narrower interval can reduce simultaneous draws.
  Pinned trees, decorated trees and material overrides are left alone.
  Streaming still switches ground and collision together. Teleports
  and late loads can bypass part of the transition.
- To compare widths, generate two otherwise identical woodland projects,
  bake each with `--grid 16 28`, and run the following in each with a
  different fresh absolute output path. Pick a populated sector from
  sectors.json. Use a graphical Godot process.

~~~sh
godot --path "$project" --resolution 320x240 --fixed-fps 60 \
  --script travel_canopy.gd -- Tile_0_12 "$work/motion-5"
~~~

- travel.json records one admission and release on a round trip, with
  mean, peak and frame-by-frame absolute changes averaged over RGBA
  channels and all pixels on a 0–1 scale. Check before.png and after.png
  at the largest change. The orthographic camera follows the moving
  observer from behind to keep scale fixed. It isolates one cell's
  tree meshes, uses synchronous loads and omits shadows. Compare matching
  routes, resolution and settings. Measure frame costs separately with
  `present batch` and review perspective footage in the playing scene.
- For four sample cells, run `GA_CANOPY_TRAVEL=1 node --test --test-name-pattern='moving observer' harness/cli/test/coast.test.mjs`.
  Set GA_TEST_DIR to retain the per-frame reports.

**Walkable close-ups.** For landscape and woodland, select the Coast root in
coast.tscn and edit Grid Bake in the Godot inspector before baking with
`--grid` or `--grid-batch`. Keep an unbaked copy. The values are scene
overrides and are not included in the coast.json digest.

- Tufts Per M2 controls candidate density per horizontal square metre.
  Zero disables grass. Meadow Slope caps the incline in degrees. The seeded
  scatter skips shore elevations below 1 m, terrain above the treeline, road
  shoulders, circular clearings, buildings and strips at pier crossings.
  Masks follow recipe positions. Add a clearing around manually moved props.
- Meadow Distance controls the end of the camera fade in metres. Keep it
  below preload distance with room for camera offsets and loading latency.
  Meadow Wind controls blade motion. Set zero for still frames. The meadow
  count in sectors.json describes the whole district. The headless bake
  stores transforms and colors on the CPU. Verify the rendered result too.
- Worn Trail adds ruts and stones in a UV channel measured along the road.
  Trail Feather M blends each shoulder into the actual terrain over 0.55 m
  by default, capped at 60% of the half-width to protect narrow paths.
  Verge Scatter sets the chance of gravel at each eligible roadside sample.
  Set it to zero for bare shoulders or set Trail Feather M to zero for
  continuous stone edging. Turning Worn Trail off keeps the original
  road material and edging. Rebuild into a fresh directory after editing.
  The trail is a raised visual overlay. Ground triangles determine contact.
  Autumn leaves follow the terrain outside the road corridor.
  Compare the same controller,
  resolution and renderer when measuring changes. Grass adds geometry and
  draw calls. It has no collider. Playable grids synchronously load the
  tiles touching the spawn before movement. Include this cost in startup
  measurements. External observers still need to wait for ground_ready.

**Terraced headlands.** To shape the eastern cliff without moving the road,
copy examples/headlands.json into the optional headlands field of landscape
or woodland's nested landscape. From the repository root run

~~~sh
work=$(mktemp -d)
src=harness/cli/lib/project/production
node --input-type=module - "$src" > "$work/coastline.json" <<'JS'
import fs from 'node:fs';
const read = name => JSON.parse(fs.readFileSync(process.argv[2]+'/examples/'+name+'.json'));
console.log(JSON.stringify({...read('landscape'),headlands:read('headlands')}));
JS
node harness/cli/ga.mjs project invoke --tool world --operation landscape \
  --input "$work/coastline.json" --out "$work/port" --json
echo config_version=5 > "$work/port/project.godot"
godot --headless --path "$work/port" --import
godot --headless --path "$work/port" --script bake_coast.gd -- --grid-batch 16 28
godot --headless --path "$work/port" --script survey_cliffs.gd -- batched_coast
godot --path "$work/port" res://batched_coast/district.scn
~~~

- The independent SDK exports `@game-anything/world/headlands.json`. Use
  up to 64 nonoverlapping spans, each at least 6 metres long. Give each
  a unique id. Set from and to in local Z metres along the eastern edge.
  Reach (0.5–32 m) caps the horizontal extension toward positive X.
  Terrace (0–1) widens the middle ledge. Relief varies with the seed and
  rim elevation. Spans taper at both ends. Gaps become vertical faces.
  Omit headlands entirely for the original coastal skirt.
- The compiler samples the graded rim at metre intervals. Each section
  descends through four ledges to sea level and a submerged base. The mesh
  and collision share triangles. Decorative stones have no collider.
  The added width falls to zero within 3 m of pier Z and 4 m of boat Z.
  This protects the authored approach strips. Check actual hull clearance
  separately, especially after moving a pier in the editor. Use coast.json
  waterline for sea level and shore for the original top edge.
- Run the survey on the final grid. Pass grid_coast for a --grid bake.
  The tool loads all floor bodies without bringing the render meshes into
  the scene tree. It checks recipe and tile integrity, samples the submerged
  edge once per section and tests seven heights on shelves wider than 1 m.
  CLIFF_SURVEY emits JSON. Exit 4 identifies the invalid file or local
  [x,z] sample. Restore the matching tile or rebuild in a new folder.
  These samples do not verify every triangle or navigability at high tide.

**Coastal water.** Keep shore.json and shore.gd alongside coast.json when
moving a district. The world tool computes horizontal distance to the closest
point on the island, including both banks and the ends. It samples each bank
at most 0.25 m apart, then encodes a 512 × 512 R8 field with a 68 m margin.
The decoded range is 0–66 m. Pixel size depends on the district extent.
Use the result for color and foam. Use survey_cliffs.gd for physical contact.

- Open Sea → Material Override → Shader Parameters in the source scene.
  Set Foam Width M to zero to disable whitewater or adjust Wave Strength
  for surface variation. Rebuild the district after editing the source.
  In a shared archipelago the Ocean material controls all regions.
- The renderer packs one field per distinct source folder. Repeated
  placements share texels while retaining separate offsets, port checks and
  collision manifests. A single source costs 256 KiB of R8 pixels. A chart
  with 32 valid distinct sources allocates a 6 × 6 atlas (9 MiB before
  driver overhead). Headless surveys skip that upload.
- A chart with at least one field indexes water in cells at least 64 m
  wide. The R8 index costs at most 64 KiB. Open sea skips shoreline
  sampling. A single placement selects its own field or profile. Shared
  cells still scan every placement so the closest shore wins. Keep the
  index, shader and atlas from the same build.
- Missing fields keep the original cross-section shader for that island.
  An invalid checksum or changed coast.json also triggers a warning.
  Regenerate from the edited recipe in a fresh directory to restore the
  field. Rebaking an existing scene alone does not recompute shore.json.
- Run `node --test harness/cli/test/shore.test.mjs` to check off-grid
  distances against the individual coastline segments. For a GPU check use
  `GA_VIEW_BUDGET=1 node --test --test-name-pattern='archipelago streams' harness/cli/test/coast.test.mjs`.
  The test exercises a damaged field, repeated placement at 32 offsets,
  deliberate index corruption and timing failures.

To check an individual port's coastal region, run this in a generated
archipelago project, replacing Highland with the chart id.

~~~sh
godot --path . --resolution 640x360 --script atlas/survey_water.gd -- Highland
~~~

WATER_SURVEY isolates the ocean in a 2560 × 1440 orthographic viewport
without land or lighting. It freezes wave time, alternates full scans
and indexed draws, discards four warmups per block and measures 36
synchronous draws including image readback per mode. Compare median_us
and p95_us on the same device. It checks byte equality at each block
end. Add `--p95-ms 8` after the id to enforce an example 8 ms limit on
the indexed result. Exit 5 indicates a mismatch or budget overrun.
Exit 4 indicates setup failure, including a blank reference. Check
survey_islands.gd separately for real frame intervals and port latency.

**Weathered slopes.** For a grid bake, set `"rock":{"weathering":1,"bedHeight":1.35,"moss":0.72}`
in a coast, corridor or landscape recipe, or inside woodland's landscape.
Weathering controls the entire surface treatment from 0 to 1. Bed height
ranges from 0.3 to 4 metres. Moss controls coverage intensity from 0 to 1.
These defaults can also be changed on Coast under Grid Bake before baking.
Use the recipe for shared settings tracked by the district digest. The
material samples a 3D field in world space, so translating a district changes
its patterns. Both tile and distance meshes share the same settings.
It adds no collision or extra texture files.

**Near terrain checks.** Keep tile_payload.gd and tile_surface.gd beside
coast.gd. Bake into a fresh folder and retain the old bake and its scripts
for rollback. Grid and batch bakes serialize the ground positions, normals,
colours and material as a subresource. Godot prepares an ArrayMesh while
loading that resource. A threaded scene request can do this work off the
main thread. Scene instantiation, admission and collision stay on the main
thread. Spawn priming and headless runs can load synchronously.

The first instance takes the prepared mesh once. Another instance of the
same cached scene builds a separate editable mesh from the source. Changing
the channel data invalidates pending work. Older node-channel tiles still
build during instantiation. A fresh upload verifies its input vertices and
the actual collision faces against the manifest. Saved replacement meshes
and repeated checks of the same node use full readback. For direct GPU
buffer edits enable verify_ground_readback. The offline cliff survey always
reads the mesh. Restore a failing tile from the matching bake and retry.

Check mesh_preparation in the pair survey. Entries are grouped by worker
(threaded resource load), loader (main-thread resource load) or inline
(instance construction). Each group reports count, total_us and peak_us
for meshes that reached the scene. Missing groups had no samples. Timings
include CPU work and submission. They omit discarded resources and cannot
establish GPU completion time. Worker tasks can overlap. Do not add these
totals to the frame time.

**Batched distance meshes.** Bake with `--grid-batch 16 28` to write
batched_coast/district.scn. This groups up to nine neighboring terrain and tree
proxies in a single indexed mesh. COLOR.a contains the cell slot and foliage
flag. Its shader hides the slot when the original geometry loads. Each instance
has its own mask. New bakes also store each slot's local bounds on the
distance mesh. As cells arrive the culling box shrinks to fit the remaining
slots. Fully covered groups stop drawing until a cell leaves. Older bakes
without bounds use the shader mask alone. Keep that vertex channel and the
shader together. Near
geometry and collisions stay independent. Use `present batch` in the continuous
sample above and compare with `present grid` on your hardware. Larger bounds and
hidden triangles can increase submitted primitives even as draw calls fall.

**Shared road review.** For a baked district, use additional_observers on
Coast for companions alongside a playable actor or an external stream_observer.
The grid tracks local XZ and bands track local Z. Wait for each actor's own
ground_ready result before stepping. In each physics tick call
`district.preview_actor_road(body, next_index, direction, speed * lead_seconds)`
for each external stream_observer and companion following the road. Use a
zero-based destination waypoint, direction 1 or -1 and distance in metres.
Pass zero distance to cancel. The playable actor's built-in tour has its
own forecast. The sweep covers up to eight half-tile steps, stopping at
each bend. Grid tiles are ordered by first entry into the ground coverage
rectangle. Remaining side tiles cover drift. Check the return value and
keep the movement guard even after a successful request.

Compare the same road with and without one second of prediction.

~~~sh
godot --headless --path "$work/port" --fixed-fps 60 --script survey_pair.gd -- grid_coast 16
godot --headless --path "$work/port" --fixed-fps 60 --script survey_pair.gd -- grid_coast 16 1
~~~

The speed range is 1–18 m/s. Use batched_coast for the batched grid.
Omit --headless to test background loading. The test uses a translated,
rotated district and two capsules that collide with layer 1 and pass
through each other. Their endpoints use the tour's 2.9 m arrival radius.
Both walkers need floor contact and mounted terrain beneath them at
every step. The survey calls `pager.ground_hit(point,rise,drop,1,null,true)`
for grids. The optional final flag checks a missed centre ray against
two rays offset by 0.1 mm on opposite sides. The two mounted collision
faces must match the bake hashes, share two identical vertices and put
the requested XZ within 0.01 mm of their common edge. Such results
include shared_edge with the adjacent sector ID. The normal comes from
the positive offset face. Track seam_hits separately from step counts.
The default ground_hit still requires a direct ray hit.
The walkers must share a sector during the crossing. After removing the
first actor, the second must keep the same sector instance for 60 ticks.
Check PAIR_SURVEY for wait counts, shared ticks, peak residency and whether
the first actor's final sector was released (nearby endpoints can retain it).
On a woodland grid baked with `--grid 8 8`, try `--fixed-fps 10` and
18 m/s to stress the one-mount limit. Compare start_ticks and per-actor
waits alongside peak resident tiles. Fixed steps simulate a load budget
and do not measure display frame rate.
Require a passing report and exit 0. A missing sector, stalled walker,
failed contact, duplicate mount or failed handoff exits 4. This tests
local physics and streaming independently of rendering and network replication.

**Split-screen rendering and budgets.** Add split_view.gd to a Control in
a full-size UI layer. It divides the available width between two cameras
and resizes with the parent. Both cameras use the host's World3D. Leave
the parent viewport without a current 3D camera to avoid a third render.
Keep the two player nodes registered as observers on the district.

~~~gdscript
var rig = preload("res://split_view.gd").new()
rig.count = 2
rig.render_scale = 0.75
$HUD.add_child(rig)
rig.follow(0, $PlayerOne/Eye)
rig.follow(1, $PlayerTwo/Eye)
~~~

Set count (1 or 2) and render_scale (0.5 to 1) before adding the rig.
Use Node3D eye mounts looking along local -Z. Check the boolean return
from follow. Cameras hold their last pose after a mount leaves. Bind a
replacement after respawn, or pass null and drive rig.cameras directly.
The host owns input, player state, lights and any per-player UI.

Use a graphical Godot build with RenderingDevice to measure the road.
Supply lead seconds before --views. Each run needs a new absolute folder.
For a grid baked with --grid-batch 8 8, try the following example limits
and choose your own from measurements on target hardware.

~~~sh
godot --path "$work/port" --resolution 960x540 --fixed-fps 10 \
  --script survey_pair.gd -- batched_coast 18 1 --views 2 "$work/split" \
  --scale 0.75 --shadow-distance 120 --max-video-mib 124 --max-draws 1600
~~~

- Use --views 1 for one full-width camera with both walkers still active.
  Keep resolution, speed, lead time and physics rate fixed when comparing
  grids. Defaults are full 3D resolution and 120 m directional shadows.
  Use --shadow-distance 0 to disable them. Apply the tested distance on
  the host DirectionalLight3D separately. The survey leaves scenes unchanged.
- views.json records route identity, adapter, viewport sizes, sampled ticks
  and peak and P95 values during traversal. Each passes pair contains visible
  and shadow draw calls for one camera. draws sums these counters across
  cameras and excludes the final UI composite. video_bytes is the absolute
  device memory total reported by Godot, including engine allocations.
  before_bytes is a separate reading before district loading. Negative or
  oversized texture and buffer readings are null with invalid sample counts.
  These figures cannot establish physical VRAM residency or GPU frame time.
- Inspect start.png after camera initialization and crossing.png on the first
  rendered sample after the walkers share a cell. Fixed-step captures can
  skip physics ticks. By default the survey forces draws even when obscured.
  It does not measure loading peaks before departure or after the handoff.
  Compare foliage, road detail and shadows before adopting a cheaper profile.
- Limits are optional. Exit 5 preserves the evidence
  with a failed report and lists exceeded limits in route.render.violations.
  Exit 4 indicates invalid inputs, capture problems or a failed traversal.

For a timing comparison keep the same bake and rendering settings. First
run with --readback 1, then with --readback 0 in a fresh folder. Check
ground_checks for the actual number of uploads and readbacks. A district
with verify_ground_readback enabled always requests readback. Keep a
separate visual review run. --screenshots 0 removes image readback from
both timing runs. With screenshots on, PNG encoding runs after traversal.

~~~sh
godot --path "$work/port" --resolution 960x540 --fixed-fps 60 \
  --script survey_pair.gd -- batched_coast 18 1 --views 2 "$work/profile" \
  --screenshots 0 --readback 0 --max-pager-ms 8 --p99-frame-ms 16.667 \
  --max-frame-ms 33.334
~~~

For normal Godot frame scheduling, append `--native-loop 1` to the same
command with a fresh output path and keep the window visible. The survey
aims the cameras before node processing, then reads render counters after
the engine draws. It rejects skipped draws with exit 4 to avoid counting
a previous image twice. The forced mode draws before the next pager update.
Record native_loop and vsync_mode alongside hardware and simulation rate.
Compare profiles with matching presentation settings. draw_rate_hz divides
the number of full sample intervals by elapsed wall time. It does not
measure physical display refresh or guarantee consistent latency.

For a loading screen, mount the spawn cells, set the split cameras and
call `split.prime()` once before releasing control. It forces a draw and
synchronously reads both views. An empty result indicates failure. Use
this outside gameplay. Only visible spawn content is exercised. New
materials or shadow passes farther down the road may still stall.

Compare a normal run to `--prime-views 1 --max-prime-ms 100` in a fresh
folder. The latter records the separate startup cost in route.render.prime
(total_us, draw_us, readback_us and visible_draws). It fails the example
budget if that operation exceeds 100 ms. The route samples still begin
when movement starts. Use a fresh project and repeat runs to distinguish
first-use stalls from recurring costs. Driver caches may persist.

The example gates maximum pager time, P99 and maximum wall time between
view callbacks in milliseconds. Fixed FPS sets simulation steps. It does
not guarantee that display rate. Compare the frame distribution as well
as pager time. Synchronization may move to another part of the frame.

- In views.json use route.render.frame_us.index or pager_us.index to
  find the worst complete interval. Each intervals row starts at tick,
  ends at next_tick and contains both district-local positions plus
  mounted and retired sectors. Each mounted record includes its id,
  instantiate_us, admit_us, attach_us and listeners_us. These times are
  already included in pager_us. The final draw has no following sample.
- setup_us includes camera work. draw_us times the forced draw call or,
  in native mode, the time between the pre-draw and post-draw signals.
  capture_us measures screenshot readback and pager_us includes scene
  admission and release requests. other_us is the residual including
  physics, counters, deferred frees, scheduling and waits. These wall
  intervals cannot separate GPU execution from presentation waits.
  Require exit 0 and route.passed. To repeat the graphical regression set
  GA_VIEW_BUDGET=1 and run the coast.test.mjs suite.

**High-speed road review.** On a playable landscape or woodland grid,
set Coast's tour_speed in metres per second before calling follow_road(true)
or follow_road(false). Zero keeps ordinary walking and sprint input.
With a positive speed, each physics step stops at the next waypoint if
needed, checks upcoming ground coverage before moving, and adjusts downhill
snap for the step (up to 1 m with the default controller). A missing floor
holds the actor in place. Restore the tile and press L to retry.
This mode exercises the character controller. Vehicle suspension, braking,
steering limits and collisions with other traffic need separate tests.

Set tour_preview_seconds to 0 for ordinary radius paging or start with 0.5.
Each render frame the controller checks up to eight forward road segments,
each at most half a cell long. On grids it reserves floor tiles touched by
the swept bounds, including one metre for lateral drift. The request expires
after one paging pass. Calling follow_road before the first process frame
with prediction enabled primes up to two extra floor scenes synchronously
to cover initial physics ticks. Check primed_extra, route_start_us and
startup_us (scene load through first route start) against startup budgets.
Subsequent frames retain the usual mount and release budgets.
More lead time may increase peak residency. Headless coast runs default
to main-thread loading to keep mesh creation off dummy renderer workers.
Test asynchronous loading in a graphical session too.

From a fresh bake, run the same round trip with and without prediction.
Replace batched_coast with grid_coast for an ordinary grid.

~~~sh
godot --path "$work/port" --resolution 1280x720 --fixed-fps 15 \
  --script survey_road.gd -- batched_coast 60 0
godot --path "$work/port" --resolution 1280x720 --fixed-fps 15 \
  --script survey_road.gd -- batched_coast 60 0.5 0
~~~

Arguments after the grid are speed (1–60 m/s), preview (0–2 seconds)
and an optional total wait budget in physics ticks. Append `--round-trip`
to drive from spawn to waypoint zero, then to the last waypoint and all
the way back. The default stops at the last waypoint. When spawn is
mid-route, only the added leg checks the full reverse direction.
Check legs for ticks, metres, endpoint index and closest approach in metres.
At 60 Hz physics,
--fixed-fps 15 simulates four ticks per render frame. Leave it out to
measure real-time behavior. Avoid keyboard input during a run.
ROAD_SURVEY reports wall intervals between process frames including warmup,
distance, peak resident sectors, waiting ticks and the longest wait's position
and waypoint. Frame intervals include other work and display pacing.
Exit 4 flags invalid inputs, a failed tile, a missed endpoint, stalled
movement, lost ground contact or coverage, or an exceeded wait budget.
In CI require a passing ROAD_SURVEY record as well as exit 0.

**Connected islands.** Use world archipelago to page independently baked districts
under one ocean and sky. Each district still pages its own terrain. The example
takes three separate source recipes in the same Godot project. From the repository
root, with Godot 4 on PATH, run

~~~sh
project=$(mktemp -d)
src=harness/cli/lib/project/production
printf 'config_version=5\n[application]\nrun/main_scene="res://atlas/archipelago.tscn"\n' > "$project/project.godot"
for pair in harbour:coast highland:landscape orchard:landscape atlas:archipelago
do
  folder=${pair%:*}
  recipe=${pair#*:}
  node harness/cli/ga.mjs project invoke --tool world --operation "$recipe" \
    --input "$src/examples/$recipe.json" --out "$project/$folder" --json
done
godot --headless --path "$project" --import
for folder in harbour highland orchard
do
  godot --headless --path "$project" --script "$folder/bake_coast.gd" -- --grid-batch 16 28
done
godot --path "$project"
~~~

**Coastal lighting and offshore scenery.** The optional daylight block in
examples/archipelago.json works on the chart or on a standalone coast,
corridor or landscape. For woodland put it in landscape. The chart supplies
one sky and sun to all mounted districts. Set provide_lighting to false
when embedding in a scene with its own lighting. Omitting daylight retains
the earlier exponential fog and 120 m shadow range.

- fogStart is the clear distance in metres. The fog reaches full density
  after another fogRange metres. Larger fogCurve delays the transition.
  Choose the range with the longest camera sightline and paging radius
  in mind. Check for exposed shallow water over unloaded islands.
- elevation and yaw are degrees above the horizon and around local Y.
  The sky disc follows the sun direction at creation. sunColor and
  fogColor are six hex digits without a hash. Tune sunEnergy and
  ambientEnergy together. Optional compatibility.sunEnergy and
  compatibility.ambientEnergy override the two energies in Godot’s
  Compatibility renderer. Compare highlights on both renderers.
  shadowDistance is metres, zero disables shadows.
  daylight.shadowMode selects split4 (default), split2 or single.
  Fewer cascades can reduce duplicated shadow draws at the same distance.
  Check contact detail and moving shadow edges on the target device.
  Measure frame times with shadows on your target hardware.
- For landscape or woodland add stacks from examples/stacks.json to the
  landscape recipe. Use an empty list for open sea. Omitting both stacks and reef keeps
  the legacy offshore rocks. Up to 64 formations can overlap one another.
  Each at is an XZ centre in metres. Keep the entire radius north of the
  first shore row and more than four metres from boat centres. height is
  the summit in metres. beds sets the ledge count, crown scales the rim
  at the top and color tints the rock. Stable IDs and seed preserve the
  footprints across list reordering. Each formation contributes
  13 × (4 × beds + 3) triangles to the resident district.
- The visual rocks and foam use the same 13-point waterline. Stack
  collision is opt-in. No navigation mesh is generated.
  Check the shore field at game scale. Large offshore extents reduce the
  sampling density of its fixed 512 × 512 raster.

~~~js
import { invoke, writeBundle } from '@game-anything/world';
import landscape from '@game-anything/world/landscape.json' with {type:'json'};
import stacks from '@game-anything/world/stacks.json' with {type:'json'};
import chart from '@game-anything/world/archipelago.json' with {type:'json'};
writeBundle('cape', invoke('landscape', {...landscape, stacks, daylight:chart.daylight}));
~~~

**Stack collision and boat clearance.** Add
`"stackCollision":{"layer":4,"depth":3,"freeboard":1}` beside a nonempty
stacks list. Use a dedicated physics layer (1–32, so layer 4 means
mask 8). Rebuild both the chart and the district with this version.
Bake the district in a fresh folder. Each Stack_ body follows its
district on load and unload. The bake and atlas verify its convex
pieces against the source footprint. Restore or rebake damaged hulls.

Depth (0.3–100 m) below sea level and freeboard (0.55–5 m) above it
define a vertical exclusion volume around the waterline. Use the
boat's draft and deck height to pick these values. Set the boat's
collision mask to include that layer. The visible rock tapers above
the waterline. This volume is for surface traffic only.

**Design an offshore formation and reserve shipping lanes.** For an
independent pass use world reef. The sample describes two rows of rock,
a hand-placed stack and a two-leg shipping lane.

~~~sh
node harness/cli/ga.mjs project invoke --tool world --operation reef \
  --input harness/cli/lib/project/production/examples/reef.json --out "$work/reef"
~~~

~~~js
import {invoke,writeBundle} from '@game-anything/world';
import landscape from '@game-anything/world/landscape.json' with {type:'json'};
import plan from '@game-anything/world/reef.json' with {type:'json'};
writeBundle('rock-study',invoke('reef',plan));
writeBundle('highland',invoke('landscape',{...landscape,reef:plan.reef,
  stackCollision:{layer:4,depth:4,freeboard:2}}));
~~~

- Standalone inputs use seed and northEdge (the first shore Z). The
  landscape or woodland landscape supplies both automatically. Choose
  reef or explicit stacks. The standalone tool writes stacks.json for
  further editing and reef-report.json with stations, the nearest stack
  and minimum extra clearance per channel. The integrated operation
  includes both outputs and checks the boats in the landscape.
- Each group places count stacks at equal distances along spine in XZ.
  Control points carry radius and height maxima in metres. Seeded
  variations stay below those maxima before rounding to 0.1 mm. spread
  sets the lateral search distance. The solver tries up to 20 offsets at
  each station. It fails on conflicts without silently dropping stacks.
  Reduce density, widen the strip or move a control point. gap is the
  minimum additional separation between bounding disks. Sorted group
  IDs give stable priority. Changing count redistributes the stations.
- Copy a stack into pinned and keep its exact ID (such as Spire_3)
  to override that generated slot. A new ID adds a manual formation.
  Pins take precedence. Keep the district seed to preserve the 13-point
  waterline. fracture from 0 to 1 varies the eroded shoulders and summit
  without shifting the base. Generated stacks use 1 and older hand-placed
  stacks default to 0. triangleBudget covers rock surfaces including pins.
- Channels use a polyline path and halfWidth in metres. Keep the whole
  corridor north of the mainland. Placement tests conservative stack disks
  against every segment and rounded end cap. Use stackCollision to test
  actual vessel sweeps in a mounted district.

~~~sh
godot --headless --path "$project" --script atlas/survey_channel.gd -- Highland --route Approach
~~~

From physics call `atlas.check_reef_route("Highland","Approach",hull)`.
The optional --hull or runtime shape must fit within halfWidth at every
heading about its pivot. The validator sweeps the supplied convex hull
along each leg and checks an enclosing cylinder at each interior waypoint
for an in-place turn. A blocked_turn can be conservative. Leg and turn
numbers are one-based. Check the blocker and adjust the route. Only the
selected collision layer participates. Ship dynamics, under-keel clearance,
current and vessels needing a moving turn require separate checks.

Test one straight leg at a time in local district XZ metres. Replace
Highland with the ID of the district containing examples/stacks.json.

~~~sh
godot --headless --path "$project" --script atlas/survey_channel.gd -- Highland 32 -160 32 -124
godot --headless --path "$project" --script atlas/survey_channel.gd -- Highland 38 -160 38 -95
~~~

The first leg is clear. The second meets Skerry. Read CHANNEL_SURVEY
and require exit 0. Exit 5 means blocked, including an overlapping
start. Exit 4 means invalid input or unavailable collision. The default
shape uses the four corners of the visible boat hull. Pass
`--hull res://barge.tres` to use your own solid ConvexPolygonShape3D
with its pivot at Y=0 and bow toward -Z. Include any required safety
margin in the shape itself. travel_m is the physics sweep's approximate
safe distance, contact is local XYZ.

In a physics tick after admission use
`atlas.check_channel(id, start_xz, end_xz, hull)`. The last argument is
optional. Retain the district throughout the check. Reject any result
with an error or without clear=true. The test only checks the selected
layer in the loaded physics space at a fixed heading. Validate turns,
unloaded islands, moving vessels and seabed clearance separately.

**Sharing code across districts.** The archipelago bundle includes reusable
runtime scripts and shaders. To use them, add `"sharedRuntime":"res://atlas"`
to a coast, corridor or landscape recipe. For woodland put it in the nested
landscape. Use the actual project-relative directory of the chart, without
a trailing slash. Generate the atlas and all linked districts with the same
tool version before importing or baking. A linked island needs that directory
to run. Omit sharedRuntime for a self-contained bundle. Both modes can
coexist in one chart. On startup the chart compiles shoreline profiles
for distinct directories in up to four worker tasks. Repeated placements
share a profile. Script loading stays on the main thread. When an observer or reservation
is within 1.5 m of the port, the threaded pager requests up to four
support tiles while loading the district. Only requests matching the
admitted tile catalog transfer to its pager. This does not pin the port
or bypass the normal collision checks. Cancel by releasing the marker.
Headless runs retain the serial loading path.

For example, after generating the chart in the example above, export a
separate linked island to a fresh folder and run its own survey.

~~~sh
node -e 'const r=require("./"+process.argv[1]);console.log(JSON.stringify({...r,sharedRuntime:"res://atlas"}))' \
  "$src/examples/landscape.json" > "$project/cape-input.json"
node harness/cli/ga.mjs project invoke --tool world --operation landscape \
  --input "$project/cape-input.json" --out "$project/cape" --json
godot --headless --path "$project" --script cape/bake_coast.gd -- --grid-batch 16 28
godot --headless --path "$project" --fixed-fps 60 --script cape/survey_pair.gd -- batched_coast 18 1
~~~

Switch a chart entry's scene to `cape/batched_coast/district.scn` to use it.
For large charts add `"directRuntime":true` alongside `sharedRuntime` to
bind the district root straight to the chart's coast.gd. Regenerate into
fresh directories and rebake before switching the chart. This skips
compilation of a subclass per district. Each root must come from its
declared district.scn and uses its own coast.json and sectors.json.
The local landmark.gd stays editable. Omit directRuntime on districts
that need local coast.gd overrides. Mix both modes in one chart.
Shared base edits affect all linked districts. Every district keeps its own
recipe, mesh data, port, actor paths and collision manifest. A graphical
atlas requests one region at a time and can load that scene's dependencies
in parallel. Compare on target hardware before choosing a configuration.

Replace the orchard recipe with your woodland input to vary the third island.
Use `invoke('archipelago', chart)` and `@game-anything/world/archipelago.json`
in the independent SDK. Paths in the chart are relative to the Godot project.
Use 2–32 regions and unique IDs. Set each origin to its local [x,z] offset
in metres. The tool rejects overlapping coast bounding rectangles. Keep room
for decorative rocks and piers outside those bounds. Bake inside the final
project so resource references resolve. Keep coast.json unchanged with its
bake. Rebuild in a fresh folder after edits. Old grids without a matching
recipe digest need a new bake.

- Without an observer, use Left and Right for a flyover at the configured
  speed. The camera waits at the next spawn until a ray hits its loaded floor.
  Restore a missing scene and press L to retry. Check problem for chart errors
  and connect unavailable for rejected or missing districts.
- To embed, set observer to a live Node3D before adding the scene. Disable
  provide_lighting and provide_ocean if the parent supplies those resources.
  Assign additional_observers to track other actors in both the outer
  pager and every loaded district. Setting only additional_observers
  before entering the scene also disables the flyover. Regenerate each
  district's scripts with the current world package for multi-actor use.
  Actors must live outside unloadable regions. The host owns their state.
- For travel, leave the tracked actor at the source and call
  `var hold = atlas.reserve_landing(id)`. A null result means the chart
  or destination is unavailable. While movement is paused, poll
  `atlas.landing_clear(id, actor)` on physics ticks for a PhysicsBody3D.
  It first checks landing_ready (tile coverage and a layer 1 ray against
  the currently mounted sector, excluding that actor). It then tests every
  enabled collision shape at the destination using the current orientation
  and collision mask. Include layer 1 in that mask. The check covers the
  arrival pose only. It does not reserve exclusive access, check a flight
  path or detect bodies outside the mask. Serialize simultaneous arrivals.
  Once clear, set actor.global_position to hold.global_position, clear
  velocity and call hold.queue_free(). Free the hold on timeout or cancellation
  too. Each request owns a separate marker, including simultaneous requests
  for one port. Avoid parenting an actor to its marker.
- Listen for unavailable(id,path) and tile_unavailable(region,tile,path).
  Restore missing files and call atlas.retry(id) to clear only that region's
  failures. Calling retry() without an ID clears all failed regions and tiles.
  Reservations can increase resident memory. Each island has its own inner
  mount budget. The outer pager projects all observers onto sea level.
  It loads regions within
  the shore radius plus preloadDistance and unloads after hysteresis. Each region
  retains a small chart entry and compiled script. Headless nested loading runs
  on the main thread to avoid concurrent mesh mutations in the dummy renderer.
  Test actual asynchronous behavior with graphics enabled. This is an island
  layout with aerial inspection. Add your own water traversal or travel rules.

Run a round trip on a rotated chart with a second body staying on Orchard.
Omit the last ID for a two-port test. Remove --headless to exercise background
loading. The survey checks physics without rendering a player view.

~~~sh
godot --headless --path "$project" --script atlas/survey_ports.gd -- Harbour Highland Orchard
~~~

Require exit 0 and a passing PORT_SURVEY record. Review start_ticks,
trips, floor_checks and peak region and tile counts. Missing sectors,
a timeout or a lost supporting floor exit 4. Use separate test projects
when deliberately removing a tile.

**Continuous travel between ports.** Optionally add an ordered list of
destinations to an archipelago recipe, for example
`"flightPlan": ["Highland", "Orchard", "Harbour"]`. The camera starts
at the first region in regions.json. Edit Flight Plan directly on the
Archipelago node and save the scene to adjust the stops. Press T to fly
the saved plan and Backspace to cancel. Keep the source recipe in sync
if you regenerate the scene.

On an atlas with its built-in camera,
call `atlas.fly_route(PackedStringArray(["Highland", "Orchard", "Harbour"]))`
from an already loaded port. The first ID is the next destination. A false
return leaves any previous flight intact. The route must be nonempty with
known IDs and distinct consecutive stops. An arrival signal is emitted for
each supported landing. The next leg is selected before emitting the signal.
Call `atlas.cancel_flight()` to stop in place. Arrow keys replace the queue.

The optional chart field flightLeadSeconds (default 0.4, range 0 to 2)
controls how far to predict at the configured speed. The camera predicts
through one upcoming turn and prioritizes the swept ground tiles in entry
order. A step advances at most 64 m. The camera holds until every intersected
district is present and its required tiles have mounted. Inspect flight_blocker
for the region and tile (empty tile means the district itself) and flight_waits
for cumulative held process updates. Restore missing resources and call
retry() or press L. Zero lead restores the earlier unguarded movement for
comparison. Regenerate atlas and district runtime scripts together for the
tile guard. A legacy district without travel_tiles keeps ordinary distance paging.

For an external observer submit `atlas.preview_travel(body, world_destination)`
every physics tick. This predicts a straight segment for a tracked primary or
additional observer. Use the body's current global position to clear the hint.
The outer pager samples eight points. Each resident district sweeps up to
eight cell widths. Real observers have priority over predictions. A true
return indicates a submitted hint. The host still controls movement and must
check ground contact, obstacles and destination clearance before transferring
an actor. Untracked bodies, invalid positions or incompatible district scripts
return false. The built-in camera guard checks floor residency only.

~~~sh
godot --headless --path "$project" --fixed-fps 24 --script atlas/survey_flight.gd -- \
  Harbour Highland Orchard Highland Harbour --speed 300
~~~

Omit all port IDs to check the saved scene plan from the first chart region.
With explicit IDs the survey starts at the first and flies through the rest.
Repeat ports
to test eviction and re-entry. Omit --headless to use the graphical loader.
Use --single-leg to issue each new leg only at the previous arrival, or
--lead-seconds 0 for the unguarded comparison. Speed accepts 1 to 300 m/s.
Omit both numeric overrides to use the chart. The fixed simulation rate
does not measure real frame time. Check FLIGHT_SURVEY for distance, per-leg
waits, peak resident counts and ground hits. The survey samples movements
at most one metre apart in district bounds. It checks coverage, then casts
layer 1 rays through the bed interior including shallows, excluding a 5 cm
edge strip. The ray can skip district props above the bed (occluders) and
must hit a resident floor with the expected near/far visibility. These are
scene checks, not a pixel comparison. Arrival still requires the regular
landing check. Exit 4 identifies invalid input, missing ground, an unavailable
resource or a stalled flight. Add --max-waits 0 for a no-holds gate. Exceeding
that budget exits 5. Require the final record and exit 0 for a passing run.

**Cut between ports without showing an unloaded destination.** For the
built-in camera press Shift+Left or Shift+Right, or call
`atlas.queue_cut("Highland", 10.0)`. The timeout is in wall-clock seconds.
A true result accepts the request. Listen for arrived(id) to confirm
the actual move. The source stays live while the destination streams
around a temporary marker. Both can consume memory during the cut.
On a physics tick the atlas checks terrain coverage and a floor hit
before moving the camera. This does not guarantee all decorative tiles
have arrived. For player bodies use landing_clear and reserve_landing.

An unknown ID, external observer or invalid timeout returns false and
preserves the active request. Backspace, cancel_cut(), another accepted
cut or a new flight releases the marker without emitting arrived.
A failed district, missing support tile or expired timeout emits
cut_failed(id, reason) and leaves the view in place. After repairing
files call retry(id) and queue the cut again. Older district scripts
without failed_support can take until the timeout to report missing tiles.

For graphical camera cuts set `"backgroundCutManifest":true` in the
archipelago recipe to parse the target sectors.json on a worker while
the district loads. One task may be in flight. If it is busy with another
port the usual inline path remains available. A late result can delay
speculative ground requests. The pager rechecks the file contents before
reuse and again before admission. Closing the chart joins the task.
Compare cut_manifest_hits, landing_adopted and landing_p95_us on target
hardware. Omit the option to keep inline parsing.

When a route or menu already knows the next port, call
`atlas.prefetch_cut_manifest("Highland")` before queue_cut. This works
independently of backgroundCutManifest. A true return accepts or reuses
a parse task. It does not confirm valid data, reserve terrain or change
the camera. It may return false for a busy slot, another active cut,
a resident or unknown port, or a main-thread loader. Continue using
queue_cut normally. Measure with `--jump-mode staged --orbit-draws 24
--cut-lookahead-draws 4` to request the next manifest four orbit steps
before each cut. Inspect prefetch_accepted and cut_manifest_hits.

**Island startup and landing budgets.** Use a graphical run to time camera
jumps in chart order. The following thresholds are examples in milliseconds.

~~~sh
godot --path "$project" --resolution 960x540 --fixed-fps 60 \
  --script atlas/survey_islands.gd -- --setup-ms 500 --landing-ms 250 --pager-ms 8
~~~

The loader compiles district scripts on the main thread while up to four
workers check source recipes, sample coastlines and decode distance fields.
Keep coast_header.json beside each generated coast.json to avoid parsing
the full height grid on chart startup. It holds landing, coast and channel
data. Missing headers, changed recipe digests or checksum failures fall
back to the full recipe. District admission still verifies the original
recipe digest against the baked manifest and scene. header_sources counts
distinct source folders using the header.

ISLAND_SURVEY reports wall times in microseconds. Use `--first-landing-ms`
to cap first_landing_us from scene load through the first draw after
confirmed ground contact. This includes setup and excludes engine launch.
The per-visit landing budget starts after setup. setup_us includes scene
load, instantiation and synchronous tree entry. Each visit measures time
from the jump request to region entry, a valid ground ray and the
subsequent draw. The default --jump-mode direct moves the camera immediately.
For --jump-mode staged the first landing is unchanged. Later visits exercise
queue_cut, verify the previous view remains at its port while loading and
count these frames in held_draws. contact_to_draw_us measures the remaining
time from valid contact through the first destination draw. Both modes
include all waiting frames in the budgets. Check shadow_cascades against
the requested light profile. landing_adopted counts tile requests transferred
to district pagers. landing_pairs counts passes that mounted two adopted
tiles together. At a port the atlas allows a second ready support tile
only if the first was admitted and the paging pass has used less than
landing_pair_us (default 2000 microseconds). This limits when a second
mount can start. It cannot cap the time that mount needs. Set the atlas
property to 0 before requesting a district for strict single mounts.
Ordinary streaming keeps its mounts_per_frame limit. Check visits and
floor contacts for the outcome.

For graphical port requests the atlas retains at most one parsed
sectors.json while the district loads. It reads the file again at
admission. Identical text increments manifest_reuses. If the text
changed, manifest_changes increments and the current manifest must
pass the same checks. Missing or invalid data rejects the district.
Restore the baked files and call retry(id) to resume.

For spikes compare mounts[].admit_us (district admission) with
tile_mount_p99_us (successful tile mounts) and tile_pager_peak_us
(whole tile paging step). tile_slowest records the district, next
draw number and each successful mount during that step. Its timing
fields separate instantiation, admission, tree attachment and event
listeners. An empty mounts list means the peak occurred outside a
successful mount. tile_preparation counts worker, loader and inline
ground builds. Worker preparation_us can overlap earlier frames and
must not be added to the step time. ground_checks separates fresh
uploads from mesh readbacks where the district supports these counters.
These are CPU wall times and do not measure independent GPU time.

A resident region can have zero region_us. These
jumps do not force cache eviction. frame_peak_us spans successive draws
and excludes first-frame startup. Set --first-draw-ms to bound the time
from starting the chart scene load through the first post-draw signal.
Review first_draw and slowest_frames (up to ten later intervals). Each
row records the target island and its state at draw completion. waiting
means no region entry yet, district means entered, and contact means a
valid ground ray. before_draw_us includes paging_us. draw_us measures
time between pre-draw and post-draw signals, including possible waits.
It cannot isolate GPU execution. The pager limit checks the maximum
individual outer or inner paging pass. It does not bound the combined
frame time. Use --frame-p99-ms to bound the 99th percentile of actual
draw intervals, including rendering and presentation waits. Review
frame_samples, frame_peak_us and landing_p95_us alongside that value.
Percentiles use the nearest rank. late_ports lists all islands exceeding
--landing-ms in visit order. Omit all limits for measurement alone. Exit 4 indicates bad
arguments or a failed visit. Exit 5 means a supplied budget was exceeded.
Use survey_ports.gd separately for controller contact and safe transfer.

**Spread district disposal across frames.** In a world archipelago chart,
set `"districtReleaseUs":600` to try a 600 µs cleanup slice on subsequent
paging passes. Omit it or use zero for the usual end-of-frame queue_free.
Use whole microseconds up to 8000. Generate the shared atlas scripts
together. District files can stay in their existing project folders.

On leaving, the pager emits its usual signal before detaching the district.
The detached district immediately leaves the scene and physics space.
Only the active instance can support a returning actor. Cleanup retains
at most two detached district roots, temporarily increasing memory use.
Further departures fall back to queue_free. Closing the atlas drains the
queue synchronously. One tile or child is an indivisible unit, so a slice
may exceed its target. Detaching the district also costs time up front.

In survey_islands.gd compare the same itinerary, graphics settings and
simulation rate with zero and nonzero budgets. In release, inspect
detached, completed, pending, fallback, peak_pending and slices. Timing
fields include detach_peak_us, slice_peak_us and slice_total_us. On frames
with departures, process_median_us and process_p99_us span process_frame
through frame_pre_draw, including other processing and deferred cleanup.
frame_p99_us in release measures the corresponding whole draw intervals.
Other frames still pay for cleanup. Check the overall paging, jump and
orbit limits as well. A shorter departure frame alone cannot establish a
faster route. Use the same renderer and hardware for both runs.

<a id="offscreen-acceptance-on-apple-silicon"></a>

**Offscreen acceptance on Apple Silicon.** Use a trusted, already baked
32-port project with this SDK's atlas scripts, four shadow cascades,
districtReleaseUs 600 and backgroundCutManifest enabled. Set GA_GODOT
to the official universal Godot 4.7.2 editor. Run
`ga world benchmark "$project" --trusted-package --out "$work/proof" --json`
with a new output directory outside the project. The standalone world
SDK exports the same benchmark from `@game-anything/world/offscreen`.

The launcher checks the editor digest before execution. It uses the embedded
display and offscreen Metal Forward+ with no desktop fallback. It records
the original arguments and chart hash in run.json, plus the complete log in
survey.log. The final 960×540 frame is read back after timing. Each port
must produce 24 orbit draws with collision checks. The runner reconstructs
both P99s and both paging peaks from the trace, including after failed
budget checks. Exit 5 marks failed verification or an exceeded 16.667 ms
frame P99 or 8 ms pager peak. Missing GPU timestamps remain unavailable.

When a staged cut prefetches a manifest, the worker also builds sector
buckets and the floor coverage map. The tile pager only reuses that index
after the source text, file path and parsed object match. Its request limit
includes higher-priority decoded tiles still waiting to enter the scene.

For a chart of isolated ports with one region entry per stop, run
`node harness/cli/test/archipelago-benchmark.mjs "$work/measure" "$project"`
from the repository root. Set GA_GODOT to the executable and use a
self-contained trusted project with a positive districtReleaseUs.
The benchmark creates a fresh copy, alternates three pairs of runs with
zero and configured budgets, and writes per-run logs, comparison.json
and medians.json. Each run checks 24 orbit steps per stop at 960×540.
Exit 5 indicates at least one failed 8 ms paging or 16.667 ms frame P99
budget. Results include startup stalls after the first draw. Use
survey_islands.gd directly for charts with overlapping resident regions.

Add `--cut-manifest` after the project path in the benchmark command
to hold districtReleaseUs fixed and compare inline and background parsing.
Use `--cut-lookahead` instead to compare background parsing at request
time against starting four orbit steps earlier. Both modes record raw
traces. The runner works on a fresh project copy. requestMedian and requestPeak
are the median and maximum of main-thread request time summed per port
in microseconds, including deferred work. Inspect the original limits too.

For a single survey add `--trace-frames 4096` (1–32768). The JSON trace
has columns, rows in draw order, omitted count and nearest-rank p50,
p95, p99 and peak statistics after the first draw. The trace cap does
not shorten the route or the budget check. Device measurements add
overhead. Compare runs with matching instrumentation. render_cpu_us and
gpu_us are viewport readings that may lag the draw. Unavailable counters
are null and excluded from statistics. static_bytes measures Godot static
memory, video_bytes the reported video allocation. Neither measures RSS.

The last six columns split the district pager in microseconds. drain frees
detached nodes, poll collects loaded scenes, retire removes old districts,
request includes support selection, mount includes admission and attachment,
and other covers the remaining work. paging_us includes nested tile pagers
as well. Even without a trace, pager_slowest identifies the longest district
step and its phase totals. The port identifies the camera destination, which
can differ from the district being retired.

For a sustained graphics test add --orbit-draws 60. After timing each
landing, the camera circles the port in 60 steps. Each step requires a
physics tick with supporting ground and a subsequent draw. Choose 4 to
3600 steps per island. Use --fixed-fps 60 for repeatable simulation steps.
Allow enough time for all visits when using --quit-after. A missing final
ISLAND_SURVEY record means the test did not finish. Orderly shutdown
during a survey reports passed=false, interrupted.destination, orbit_step
and frame_samples with exit 4. Discard those partial timings and rerun
with enough frames. Require a complete report even if the process exits 0.

Read jump_p99_us and orbit_p99_us separately. The frame limit applies to
both, so longer orbits cannot hide slow landings. frame_p99_us still covers
all post-startup intervals. Without orbits, orbit_samples and orbit_p99_us
are zero. Check display for the reported driver, window size, refresh rate
and synchronization mode. Slow frame records include the orbit step
(0 outside an orbit), draw calls and rendered primitives. Use --max-draw-calls
and --max-primitives for positive integer limits on the renderer counters
across all frames including startup. Check peak for the run and visits[].peak
for each destination. These counters include other visible regions and
render passes. They differ from saved triangle counts. orbit_tile_peak counts
resident tiles of the destination at physics checks. This stationary
ground test complements the moving controller and road surveys.

**Static clusters.** Supply a recipe such as
`{"cellSize":24,"scenes":[{"id":"Market","scene":"town.tscn","props":["Cart","Barrel"]}]}`
to world cluster and choose a fresh output under the project, e.g. res://merge.
Run `godot --headless --path "$PROJECT" --script merge/cluster.gd` after import.
Select only independent opaque static visuals by direct child name. Verify there are
no animation tracks, script references, overrides or other dependencies on those paths.
The baker rejects unsupported subtrees and checks the reloaded placement transforms.
Review merge/baked/mapping.json and compare the new Market.tscn against the original
before changing stream references. Retain the merge scripts. Return to the original
sector references to undo. Discard partial outputs without a successful receipt.
Grouped visibility and mesh LOD can change small details and overdraw.
Run `GA_PAIRS=5 GA_RENDER_WORLD=1 node harness/cli/test/world-benchmark.mjs` on a
machine with graphics output for alternating 960×540 offscreen passes, retained
scene resources, 48 warmup frames and 384 measured frames. Inspect paired PNGs
and JSON distributions. CPU submission and forced draw intervals exclude presentation.
A null GPU timer indicates unavailable measurements.

**Blender.** Set GA_BLENDER to a local Blender executable. Use --derive for an editable
animated beacon. Replace --derive with --blend /absolute/path/to/input.blend for a saved
source. The same option accepts GLB with its texture dependencies. Only run with reviewed assets. Blender opens the source in memory with embedded
scripts disabled, retains relative texture paths and exports into a new folder. This is
not OS isolation. Repeat per file for a batch. The standalone art SDK also exports
deriveAsset(input, directory, {trusted:true, source}).

~~~sh
node harness/cli/ga.mjs project invoke --tool art --operation prepare \
  --input "$src/examples/art.json" --derive --trusted-package --out "$work/model" --json
~~~

**Hand off an editable master with textures.** Add `"packTextures": true`
to the prepare or retarget rules, including individual batch jobs. Use
a reviewed source and a fresh output directory outside your game. This
saves editable.blend after bone remapping and before mesh reduction or
shape flattening. Blender packs the used single-file images in memory.
Inspect all referenced images, including those outside the scene, before
sharing the master. For linked libraries see the assembly workflow below. Convert UDIM,
multiview, sequence and movie inputs to supported stills on a working
copy if appropriate. This option does not collect caches or fonts.

In budget.json, textures[].packed describes the original and editablePacked
confirms packing in the working copy. exports.model.embeddedTextures and
exports.low.embeddedTextures record actual GLB image names, MIME types,
byte counts and SHA-256 digests. Both exports must have the same image
inventory. Exporters may transcode textures. Check material assignments
in the engine as well. For a handoff test, reopen a copy of editable.blend
without the source directory, edit a material, save under another name
and run prepare again with the final bone names and an empty remap.
Retarget and texture packing both include editable.blend.import. Keep it with
the master so the editor skips direct Blender import. Ship only runtime
assets. Keep animation import settings with retargeted GLBs.

**Blender library assemblies.** Set both `"localizeLibraries": true`
and `"packTextures": true` in prepare, retarget or individual batch rules.
Review every linked library before running Blender, including indirect
links and the animation source. The batch root checks entry files only.
Use linked objects or collections in the scene hierarchy. Resolve library
overrides, unpack embedded libraries, give same-type blocks unique names
and make collection instances real on a separate working copy first.
Restore missing links before retrying. Keep the original linked project
for future upstream changes.

The operation makes linked data local in Blender memory before bone edits
or animation sampling. The editable target retains custom bone shapes.
Use dedicated widget meshes without child objects. The localized export
excludes these meshes from both runtime models. Check boneWidgets and
localizedLibraries in budget.json. Each dependency records the library
name, role (asset, motion or target), original digest and Blender data
blocks. Review the motion source separately. Only the target with its
baked actions is saved in editable.blend. Move a copy to a machine without
the linked libraries, inspect the controls and actions, and run
check_motion.gd on both imported LODs after retargeting.

For static meshes set bones and remap to empty arrays and contact to "none". For one
bound rig specify required final bone names, optional remap pairs with source and target,
and the contact bone. Naming remaps require compatible rigs. Inspect budget.json for
triangle counts, external texture hashes, root positions and contact height above Z=0
in Blender. Review the log for exporter warnings. Copy only model.glb, low.glb, asset.gd,
asset.tscn and pulse.gdshader into Godot. Instance asset.tscn, set paint, pulse,
animation and lod_distance. Collision is a convex hull per high-detail mesh at rest.
Disable generate_collision on characters using their own hitboxes. Use surface_overrides
for individual materials keyed by node name and zero-based slot such as Knight_Head/0.
Leave paint unset for per-surface changes. On reimport replace only the two GLBs together.
Keep the scene with overrides intact. Check budget.json for delivered surface counts,
triangle counts, clips, binding types, embedded texture dimensions and content digests.
Keep one armature. Neutral, unmuted relative shape keys based on Basis retain
their names in both LODs. Meshes with keys stay at full resolution by default.
Other meshes can still be reduced. Apply non-armature modifiers on a working copy
before exporting a scene with shapes. Separate animated or driven shapes first.
For optional per-mesh controls add these fields to prepare or retarget rules,
including rules inside batch jobs. Use actual Blender object names.

~~~json
{
  "preserveMeshes": ["Knight_Helmet"],
  "morphLod": {"ratio": 0.8, "maxErrorMeters": 0.01}
}
~~~

For a UV-free solid colour or self-lit part, declare its mesh name in
`"constantSurfaces": ["Skeleton_Warrior_Eyes"]`. Use one static
Principled BSDF directly connected to the active output. Its inputs
must be unlinked. Texture-driven parts still require UVs. The exporter
compares base colour, opacity, metallic, roughness and linear emission
on both GLBs and writes explicit metallic and roughness defaults.
For retargeted actors, run check_motion.gd to compare those values on
the imported materials. Verify advanced shader features separately.

For a textured test with emissive eyes use examples/warrior-stride.json
or @game-anything/art/warrior-stride.json with Knight.glb as motion
and Skeleton_Warrior.glb as target from the ga-animation families kit.
The recipe uses foot-weight selection and a rigid sole band. Its hand
socket is handslot.r. Bind combat to imported rotation tracks. A static
joint such as wrist.r may have no rotation channel in the imported GLB.
Use check_prop.gd to adjust the grip against the helmet across all clips.

Protected meshes skip reduction entirely. Missing names fail the job. Protect
thin shells that intersect the underlying skin when decimated. Check both
LODs visually even when their budgets pass. Material and skin bounds checks
do not detect clipping between adjacent meshes.

For eligible meshes with at least 12 polygons, morphLod transports shape
offsets through the same edge collapses as the base mesh. It changes vertex
indices. This ratio is independent of lodRatio. For masked keys use the
conversion below. Use weights that allow 0 and 1. The report
gives the maximum vertex-to-opposite-surface distance in both directions for
Basis and each isolated expression at full weight, measured in rest space.
This sampling does not bound every surface point or expression combination.
An over-budget result fails before publishing low.glb. Discard partial jobs
and retry in a fresh directory with a higher ratio or a protected mesh.
Look up per-object triangle counts under exports in budget.json.

**Soft masks and corrective shapes.** Add the following fields to prepare
or retarget rules for an unanimated Blender rig with chained relative keys
or vertex-group masks. Leave each key unmuted at zero. Resolve missing groups,
cycles and drivers in Blender before export.

~~~json
{
  "shapePolicy": "bakeRelative",
  "morphLod": {"ratio": 0.8, "maxErrorMeters": 0.01, "lockDeformed": true}
}
~~~

The exporter copies the mesh and gives each key its own Basis-relative
offset equal to (key − relative parent) × mask weight. An absent mask
uses 1. A vertex outside a named group uses 0. The original input and
the retargeted editable.blend keep their native controls. Inspect shapeBake
in budget.json for parent names, masks and displaced vertex counts. Blender
compares all evaluated vertex positions before and after conversion at
full weight per key and at half weight across all keys together (two or
more keys). A difference above 0.01 mm fails the conversion.

Omit morphLod to retain full detail on shaped meshes. Optional lockDeformed
excludes displaced vertices from reduction and checks each protected
coordinate against its source index for Basis and every shape. This may
prevent reaching the requested ratio. No reduction fails the job. Check
normals and shading visually. For retarget, run check_motion.gd after
Godot import. With bakeRelative it evaluates these expressions at the
first frame of every action on both LODs. For up to eight moving vertices
per probe it matches neutral and expressed positions on the same imported
vertex across all material surfaces (1 mm tolerance). Inspect expression_markers
and expression_marker_error_m. Cost grows with actions, shapes and vertex
count.

**Transfer keyed facial motion.** Add faceTracks to art retarget to
sample named Blender shape key actions alongside the source skeleton.
Choose the destination clip by its target name and the face action by
its source name. This example maps the same source control to two
different target keys. Both keys are reset explicitly when unused.

~~~json
{
  "faceTracks": [
    {"clip":"Walk","action":"Grin","sourceMesh":"SourceFace","targetMesh":"TravelerSkin",
     "keys":[{"source":"Smile","target":"CheekRight"}]},
    {"clip":"Celebrate","action":"Laugh","sourceMesh":"SourceFace","targetMesh":"TravelerSkin",
     "keys":[{"source":"Smile","target":"Lift"}]}
  ]
}
~~~

- Use a source .blend with a single Key slot per face action or a Key
  slot named for the source mesh. Use one layer and one strip. A shared
  action can have one armature object slot and Key slots. Curves are
  evaluated directly in the original skeletal action's frame range,
  including both endpoints. Bake drivers and NLA timing into isolated
  value curves first. The sampled weights must stay in [0,1].
- Supply a neutral single-user skinned mesh on the target. Do not
  animate its keys before transfer. Use bakeRelative for masks or
  relative parents. A target control accepts one input per clip.
- Reopen editable.blend and select matching action slots for the
  skeleton and shape keys. Muted NLA tracks retain the associations
  for glTF export. Inspect the two GLBs with check_motion.gd. It
  seeks each imported AnimationPlayer frame, verifies the bound mesh
  weights within 0.0001 and reports face_samples, face_weight_error
  and worst_face. The check includes zero resets on other clips.
  The imported runtime can interpolate between sampled keys.

**Geometry probes.** For a moving face add `"expressionStride": 1` to retarget rules with
`"shapePolicy": "bakeRelative"`. This tests every integer frame on every
clip against Blender. For faster iteration choose a step between 2 and
120. Sampling starts at zero and includes the final frame even when the
step does not divide the clip length. Omission keeps the first-frame
check. Use a target with skinned shape keys. This tests static expressions
on animated skeletons. Use faceTracks for animated key values. The
geometry probes do not cover arbitrary mixtures or subframe interpolation.

After importing both GLBs, run check_motion.gd. It reconstructs the
expected probes per mesh from the export inventory and rejects missing,
duplicate or off-schedule samples. For each clip and LOD inspect
expression_frames, expression_samples and worst_expression. The latter
identifies the frame, mesh and weights with the largest marker error
and is empty for zero error. Keep budget.json together with its GLBs.
Sampling every frame increases both export time and report size.

**Accessory coverage after reduction.** Use art fit to detect new exposure
of an inner mesh under a shell when switching between two animated GLBs.
Choose a known-good reference. The example compares Knight_Head and
Knight_Helmet during Walk and Celebrate on the test rig with CheekLeft.
For other characters edit the two imported Godot node names, clips, expression
names and viewing directions. For a neutral face use an empty expressions array
on a clip without expression tracks. Use self-contained trusted GLBs.

~~~sh
src=harness/cli/lib/project/production
node harness/cli/ga.mjs project invoke --tool art --operation fit \
  --input "$src/examples/fit.json" --model "$work/model.glb" --low "$work/low.glb" \
  --trusted-package --out "$work/helmet-test" --json
~~~

The command copies both files to a fresh Godot project, imports at the
specified FPS with key optimization off, and runs the check headlessly.
The standalone art package exports fit.json and
`inspectFit(input, directory, {trusted:true,model,low,godot})`. Pass the editor
executable as godot or set GA_GODOT. For existing projects, generate a
script bundle with invoke('fit',input) or omit both GLB flags. Put fit.gd,
pose_surface.gd and fit.json in a dedicated review folder. Keep existing
import settings. Run the following with paths relative to the project root.

~~~sh
godot --headless --path "$project" --script review/fit.gd -- \
  res://models/model.glb res://models/low.glb "$work/new-report"
~~~

- Each sample uses frame/fps seconds. The script seeks one AnimationPlayer
  per asset, updates bone attachments and reconstructs linear skinning.
  Expressions override the named inner mesh weights. Each eye vector points
  toward the viewer in Godot world coordinates. Use unique mesh names and
  the same world frame, scale and animation timing in both files.
- Read review/fit-report.json for a CLI run or fit-report.json for a native
  run. Each numbered PNG maps an orthographic view of the reference shell.
  Teal marks reference coverage. Red marks the low inner surface moving
  in front of the shell. Yellow marks a missing shell over visible skin.
  Dark pixels are excluded. The denominator counts rays where both reference
  surfaces exist and the shell is nearer by more than toleranceMeters.
  The same tolerance applies to depth reversals. maxDepthReversalMeters
  measures separation along a ray, not physical intersection depth.
- Exit 5 and a report indicate at least one sample exceeded maxExposedFraction.
  Inspect the named clip, frame and map. Increase detail or protect the
  shell with preserveMeshes and re-export to a fresh directory. An incomplete
  report, insufficient reference or matching skin samples (minCovered),
  missing meshes and failed imports are inconclusive. Never approve those runs.
- The example's 2 percent limit is a project choice. Increase resolution
  and sample density for thin features. This compares the nearest opaque
  triangles of two meshes. It ignores shaders, transparency, other occluders
  and defects already visible on the reference. Inspect both models visually.

**Motion transfer.** From the repository root try two existing CC0 KayKit characters
(see THIRD_PARTY_NOTICES.md). For a personal project substitute your source motion
and a different target model. Both may be GLB or saved Blender files.

~~~sh
node harness/cli/ga.mjs project invoke --tool art --operation retarget \
  --input "$src/examples/retarget.json" --trusted-package \
  --motion integrations/skills/ga-animation/kit/families/Knight.glb \
  --target modes/guided/starters/3d/game/vendor/kaykit/Traveler.glb --out "$work/bake"
mkdir "$work/review"
echo config_version=5 > "$work/review/project.godot"
cp "$work"/bake/*.{glb,glb.import,gd,gdshader,tscn,json} "$work/review/"
godot --headless --path "$work/review" --import
godot --headless --path "$work/review" --script check_motion.gd
godot --path "$work/review" preview.tscn
~~~

Use a fresh review directory. Open preview.tscn, orbit with A/D, zoom with W/S,
pause with Space and step with comma/period. Enter switches clips and Tab
switches LOD. For matching mesh paths and shape names, M cycles through
expressions and neutral. Up/down adjust weight on both LODs. With morphLod
enabled, check_motion.gd also compares each skinned expression at weight 1
on frame zero of the first transferred clip with Blender, within 5 mm per
axis. See expression_samples and expression_delta_m.
The two .glb.import files preserve animation keys on first import. For existing imports
keep their UIDs and overrides, set the animation FPS to match and disable AnimationPlayer
key optimization in Advanced Import Settings. Run the check again after reimport.
Keep pose_surface.gd beside check_motion.gd. The check samples both LODs. It rejects contact position errors over 5 mm or support
drift over 2 mm. On the first, middle, last and support boundary frames it reconstructs
linear skinning from Godot weights and bind poses, checks weight sums and compares
each skinned mesh's world bounds to Blender within 5 mm per axis. Reduced meshes have
their own reference after rest-pose decimation for armature-only stacks. Other modifier
stacks lack that low-detail check. Read skin_samples in GA_MOTION for coverage.
These are local review tolerances. Inspect actual foot placement,
mesh intersections and silhouette in the preview.

Map joints and action names explicitly. Choose a freely translatable source motionBone
with an unconnected corresponding target bone. translationScale scales displacement.
For characters facing different directions add an optional alignment object
to retarget rules. All four entries name distinct mapped **source** bones.

~~~json
{"alignment":{"left":"upperleg.l","right":"upperleg.r","base":"hips","top":"head"}}
~~~

Use a symmetric pair and a vertical pair with well-separated rest heads.
The tool computes an orthonormal body frame per rig, converts world rotation
deltas and root displacement before solving support, and records the correction
quaternion in Blender WXYZ order. It rejects coincident or nearly parallel
axes. Check left/right labels and the gait visually. Omit alignment when facing
already matches.

For different rest angles, such as a T-pose action on lowered arms, add
ordered chains to the same retarget recipe. Use mapped **source** names.

```json
{"restChains":[
  {"bones":["upperarm.l","lowerarm.l","wrist.l","hand.l"],"maxDegrees":60},
  {"bones":["upperarm.r","lowerarm.r","wrist.r","hand.r"],"maxDegrees":60}
]}
```

Each step goes to the next mapped descendant on both rigs. Unmapped helpers
may intervene. Keep chains disjoint and exclude the motion bone. After body
alignment the baker swings each target rest link toward its source direction,
carrying the correction down to the tip before solving contacts. It keeps
target lengths. Inspect link lengths and cumulative rotations under
`budget.json` → `transfer.restChains`. Set maxDegrees (0.01–179) to the largest
expected correction per chain. A reversal, a link shorter than 0.01 mm,
a correction above the limit or a sampled source link deviating from rigid
motion by over 0.1 mm stops the bake. Check mapping and bake out animated
stretch before retrying. Joint directions alone cannot determine axial roll.
Review weapon socket orientation and joint limits separately.

**Audit skinned exports.** Add skinAudit to art retarget or a batch
transfer. Start with just mesh, clip and substeps to measure the current
asset. The example limits below are specific to the Warrior Cut comparison.
Set budgets for each intended motion after reviewing both LODs.

```json
{"skinAudit":[{"mesh":"Skeleton_Warrior_ArmRight","clip":"Cut",
 "substeps":2,"maxEdgeDeltaMeters":0.015,"maxNewPairs":75}]}
```

Blender reimports model.glb and low.glb, restores the chosen animation
including shape keys, and evaluates every baked frame plus intermediate
samples. A 157-frame action at two subdivisions yields 313 poses per LOD.
Compare only like-for-like topology and sample rates. Each skin-audit.json
row records the GLB SHA-256, peak signed edge length change by magnitude,
vertex IDs and time, and self-intersections relative to the rest mesh.
IDs are local to that Blender reimport. A negative delta means compression.
maxNewPairs limits the peak simultaneous count of triangle pairs absent at
rest. newPairs counts distinct added pairs over the clip and pairSamples
sums the counts across samples. Use maxTotalPairs to also limit all
intersecting pairs at any sample, including pre-existing pairs. Compare
totalPeak and totalPairSamples when the edit changes the rest shape.
peak and totalPeak each include eight example pairs at most and the eight
largest groups of intersecting islands. Each island ID is the lowest
triangle index in that connected component using the audit seam tolerance.
These IDs can differ across exports and LODs.

Inspect even a failed budget from the output directory in a fresh
background Blender session. Use the same Blender version as the bake.
Choose model or low, the clip, mesh, peak or totalPeak and a new directory
outside the Godot project.

~~~sh
"$GA_BLENDER" -b --factory-startup --disable-autoexec --python-exit-code 5 \
  --python skin_audit.py -- model Cut Skeleton_Warrior_ArmRight peak ../cut-review
~~~

Open cut-review/intersections.blend. The isolated mesh freezes the exact
sample in world space. Red material marks both faces of each reported
pair. Inspect the object properties for frame, count and GLB fingerprint.
Use editable.blend for rig changes. The review checks the GLB hash and
the complete pair fingerprint before writing. Rebuild older reports
without pairsSha256. A stale model or occupied destination fails closed.

For two objects, set againstMesh to a second skinned mesh on the same
rig or a rigid bone attachment. Each pair lists the triangle on mesh
first and the triangle on againstMesh second, each in its own index space.
Edge deltas still refer to mesh. Append the second object name after the
review directory to inspect the two sides in red and amber.

This test excludes shared corners (rest positions rounded to five decimal
places in metres), coplanar overlap, and edge hits within 0.01 mm of either
endpoint. It does not measure penetration depth, intersections outside
the selected objects, changes to already intersecting pairs or unsampled poses.
Check costume layers, grips and camera silhouettes independently. A failed
limit leaves skin-audit.json for diagnosis and withholds budget.json.
Correct the input recipe and rebuild into a fresh directory.

**Rebind a disconnected part.** For a rigid accessory or mitt that
collapses under mixed weights, explicitly replace deform weights on one
connected island in the editable copy. For example, the Warrior recipe
can select the right mitt through positive hand.r weights.

```json
{"islandWeights":[{"mesh":"Skeleton_Warrior_ArmRight","seedGroup":"hand.r",
 "expectedVertices":240,"weights":[{"bone":"wrist.r","weight":0.15},
 {"bone":"lowerarm.r","weight":0.85}]}]}
```

The selection follows edges and exact coincident seam vertices in the
source mesh. All seed vertices must identify one island of the expected
size, separate from the rest of the mesh. Inspect the selection in Blender
first. Locked groups, overlapping edits and whole-mesh selections fail.
Provide up to four positive deform weights summing to one. Every selected
vertex receives those same weights before createOnMeshes distributes roll.
This removes independent hand deformation on that island. For articulated
fingers keep authored weights. See transfer.islandWeights for prior groups.
Compare the same action with and without the edit and retest grip contacts.

If a seed group spans several parts, specify seedVertex as the zero-based
vertex index in the original Blender import. It must carry positive weight
from seedGroup. Verify the index, group and expected size again after any
source topology changes.

For a separate rigid sleeve, bindOffset optionally shifts the original
geometry before roll redistribution. The following entry was tested on
the Warrior alongside the mitt entry above.

```json
{"mesh":"Skeleton_Warrior_ArmRight","seedGroup":"lowerarm.r","seedVertex":173,
 "expectedVertices":110,"weights":[{"bone":"lowerarm.r","weight":1}],
 "bindOffset":{"start":"lowerarm.r","end":"wrist.r","meters":[0,0.018,0],
 "fullUntil":0.1,"zeroAt":0.8}}
```

meters is a Blender world-space displacement at rest. Project the vertex
onto the line from the start bone head to its direct child end head.
The displacement is full through fullUntil, falls linearly to zero at
zeroAt, and stays zero beyond it. Both distances are fractions of that
line. Use a displacement shorter than the falloff span. The same delta
is applied to all existing shape keys. Check seams, textures and silhouette
in every required motion. This edit moves the surface and replaces weights.
It cannot infer clearance or prevent gaps on an arbitrary outfit.

**Share forearm twist.** In art retarget or batch, add twistChains to
share rotation around a limb axis among existing weighted helpers. Use
**target** names here. The example requires a target with two additional
bones between forearm.R and hand.R. The stock Basic Human lacks them.

~~~json
{"twistChains":[{"start":"forearm.R","end":"hand.R","helpers":[
  {"bone":"Roll1.R","weight":0.3333333333},
  {"bone":"Roll2.R","weight":0.6666666667}
]}]}
~~~

Map both endpoints in joints. Leave the helpers unmapped, with rotation
inheritance enabled. The default layout is serial. List every intervening
bone in parent order, each with one child. If the hand and both helpers
instead have forearm.R as their direct parent, set `"layout":"parallel"`
on that twistChains entry. Parallel helpers must be leaves. List the
helpers in increasing order along the limb. In both layouts each helper
head must lie strictly between the endpoint heads, within 0.01 mm of
the axis at unit scale. Keep these
chains separate from planted limbs. Weights increase strictly between
zero and one and describe cumulative roll from the start. A 90 degree
turn above yields 30 and 60 degrees relative to the forearm. Keep skin
weights on the intended joints. By default both layouts require existing bones.

To bind a rig without rollers, add a mesh list to a parallel chain.
For example, use this entry in the Warrior recipe's twistChains array.

```json
{"start":"lowerarm.r","end":"wrist.r","layout":"parallel",
 "createOnMeshes":["Skeleton_Warrior_ArmRight"],
 "helpers":[{"bone":"RollA.r","weight":0.22},{"bone":"RollB.r","weight":0.63}]}
```

Each weight doubles as the helper's position along the rest axis.
The editable copy gets new deform bones and vertex groups. Only the
start group's weight is split linearly between neighboring stops, clamped
at the last helper. Existing wrist, hand and elbow weights stay intact.
Use a direct child endpoint, unused names, single-user meshes with one
Armature modifier, and unlocked normalized donor weights. Reserve room
for a fourth influence where weights split. Inspect transfer.createdTwists
for edited vertex counts and maximum absolute donor weight error.
The wrist retains its original independent attack blend in this mode.
Compare the original and bound actions with the same wrist mask and
add the new helpers to the bound mask. Inspect mixed-weight seams in
Blender separately from the pure roll radius test below.

The baker takes the relative rotation of the calibrated endpoints, extracts
twist about the rest axis and unwraps it independently per clip. The first
sample starts on the shortest arc. Keep changes below 180 degrees between
samples. Increase fps for fast spins. At a singular swing or ambiguous
half turn, adjust the source pose or sample times. Inspect loop seams when
a clip contains full turns. The endpoint keeps its mapped orientation,
including flexion. For a runtime combatPose mask include helpers and the
hand when overriding forearm motion. For pre-existing chains the combat layer blends parallel
helpers and the wrist using successive relative rotations, then restores
the sibling poses. This keeps a long roll from folding back during
recovery. Keep each successive roll difference under 180 degrees over
the blend range. Rebuild the gameplay scripts and actor together and
check the return to idle and early cancels with compare_grip.gd.

Inspect transfer.clips[clip].twists in budget.json for unwrapped degrees
and world-space deformation quaternions (Godot XYZW). After importing,
run check_motion.gd for both LODs. twist_samples counts all chain joints
at each baked frame. worst_twist locates the largest discrepancy by bone
and frame. Error above 0.1 degree fails the check. Reimport both GLBs and
the matching budget together. This check covers keyed orientations.
Review sleeve deformation and joint limits visually before approval.

For a skinned target run the graphical limb view on a fresh directory.
Use an animation name, ancestor, descendant and zero-based baked frame
(fractional frames allowed). The same command works on the control bake
with twistChains omitted.

~~~sh
godot --path "$work/review" --resolution 900x540 --script check_motion.gd -- \
  --review-roll Turn forearm.R hand.R 90 "$work/roll-view"
~~~

Compare model.png and low.png. The stripes follow rest coordinates on
the posed skin. The camera looks across the current joint axis. Only
complete triangles with a majority of weights inside the selected
ancestor's subtree are shown. The overlay assumes mesh rest vertices
and the skeleton share coordinates. It replaces materials for inspection.
Inspect silhouettes and pinching in the original textured asset too.

**Keep sleeve radius through a turn.** With the chain above, use a
single-user skinned mesh with a single linear Armature modifier. Add
these fields to the same retarget recipe.

~~~json
{"twistVolume":[{"start":"forearm.R","mesh":"Rescue","maxKeys":4,"maxErrorMeters":0.00025}],
 "morphLod":{"ratio":0.5,"maxErrorMeters":0.02,"lockDeformed":true}}
~~~

The bake fits up to eight radial shape keys per chain and mesh. It
uses the same keys across clips and inserts linear action curves on
the mesh Key slot. Edit GA_Roll controls in editable.blend. Reserve
these names when mapping facial animation. Only vertices blended
entirely between the start and helpers are corrected. Normalize to
at most four influences. Inspect excludedMixed in transfer.twistVolume
for transitions to the hand or elbow. A collapsed ring needs weight
edits. If the fit exceeds tolerance, increase maxKeys and rebake.
Corrected vertices are locked during morph reduction. Without morphLod
the mesh with shape keys retains its original resolution.

Run check_motion.gd after import. The twist_volume records give the
peak radial deviation from rest in metres, baked frame and imported
vertex count per clip and LOD. UV and normal splits can increase this
count. The check includes other animated shapes active on those points.
It covers baked samples, excluding subframes, cloth physics and
cross-joint blends. Inspect those separately before approving a take.

For different proportions, `translationFit` measures selected rest chains in
world metres before baking. Pick matching limb spans on the left and right.
Each start is the first **source** bone of one complete rest chain.

~~~json
{"translationScale":1,
 "translationFit":{"starts":["upperleg.l","upperleg.r"],"maxRelativeError":0.02},
 "restChains":[
   {"bones":["upperleg.l","lowerleg.l","foot.l"],"maxDegrees":45},
   {"bones":["upperleg.r","lowerleg.r","foot.r"],"maxDegrees":45}
 ]}
~~~

For source and target lengths s and t, the fit uses sum(s*t)/sum(s*s).
Each length sums successive bone-head distances. If any fitted length
differs from its target by more than maxRelativeError times the target,
the job stops. Inspect the chain endpoints and avoid mixing arms and legs
with different proportions. The effective displacement multiplier is this
fit times translationScale and must stay within 0–100. Keep translationScale
at 1 for automatic fitting. Omit translationFit for manual scaling.
Review transfer.translationFit in budget.json for all lengths and residuals.

Use examples/rigify.json (also @game-anything/art/rigify.json) for KayKit
Knight to Blender Basic Human on an unconstrained FK metarig with a skinned
mesh. A generated Rigify controller needs an FK export skeleton first.
The recipe holds the ankles in Celebrate from frames 0–96 at 60 fps.
Walk has no planted interval. Check the imported ankles and toes with
`--substeps 8 --marker foot.L toe.L --marker foot.R toe.R --max-drift-mm 0.2`
after the Godot argument separator. Measure actual sole clearance separately.

Run check_motion.gd to verify the exported tracks for every calibrated
joint. To compare against an approved bake, import both sets of model.glb,
low.glb and their import settings into separate project folders. Include
each budget.json and the candidate's compare_motion.gd and pose_surface.gd.
Use matching clip names, rates, sample counts, world frames and scale.
The comparison measures absolute joint positions in metres, including
root displacement and differences in proportions.

```sh
godot --path "$project" --script calibrated/compare_motion.gd -- \
  res://ref Celebrate 0.001 "$work/review-16" --frame 16 \
  lowerarm.l wrist.l hand.l lowerarm.r wrist.r hand.r
```

Use a fresh absolute output directory. The script checks every sample of
both LODs and writes motion.json with peak errors by source joint and frame.
Graphical runs also save model.png and low.png with reference on the left.
Omit --frame to capture each LOD's worst sample, or choose a zero-based
frame for repeatable review. Add --headless before --path for numeric CI.
Exit 0 means within tolerance, 5 means an exceeded tolerance and 4 indicates
an input or output error.

**Prop attachment calibration.** Matching joint positions can hide roll
differences. If a prop already sits correctly on an approved actor, import
both bakes in the same project as above. Include the candidate's fit_socket.gd.
Use the actual imported bone names, including helper bones omitted from the
transfer mapping. For example, fit the left socket to sample 16 of Celebrate
and check every sample against 1 mm and 0.1 degree limits.

```sh
godot --headless --path "$project" --script calibrated/fit_socket.gd -- \
  res://ref handslot.l handslot.l Celebrate 16 0.001 0.1 "$project/left"
```

Arguments are reference folder, reference bone, candidate bone, calibration
clip, zero-based frame, position tolerance in metres, angular tolerance in
degrees and a fresh absolute output folder. Clip names, counts, rates and
world coordinates must match. Use resampled animations and unit-scale,
right-handed socket transforms. In each LOD the tool fits one local rotation
at that sample and retains the candidate socket origin. Inspect socket.json
for the rotations (Godot XYZW), before/after peak angles and positional
drift by clip. Exit 5 writes the failed comparison without socket scenes.
Check rest pose, root motion or bone selection before retrying. Exit 4 means
invalid input or an I/O failure. Require exit 0 before using either scene.

On success instance left/model.tscn below the near Skeleton3D and
left/low.tscn below the far Skeleton3D. Each editable BoneAttachment3D
contains a Grip marker. Parent the original prop to Grip using the same
local transform it had under the approved bone. For one rig at runtime:

```gdscript
var socket = preload("res://left/model.tscn").instantiate()
rig.add_child(socket)
var prop = prop_scene.instantiate()
socket.get_node("Grip").add_child(prop)
prop.transform = approved_bone_local_pose
```

Allow a frame for newly added attachments to register before sampling.
Assign matching visibility ranges to prop meshes if both LODs are alive.
Re-run after reimport or a rig change. Inspect the actual prop in motion
for mesh penetration. A fixed offset cannot compensate for animated
relative twists or retime an action.

**Prop contact review.** Save the intended prop as a trusted Godot
scene, with the same local transform you would use under Grip. Use a
Node3D parent if the mesh needs an offset or rotation. Keep the prop
separate from the fitted socket scenes during inspection. Copy check_prop.gd
and pose_surface.gd beside the candidate budget.json and imported GLBs.
The left folder below contains both attachment scenes from fit_socket.gd.

```sh
godot --headless --fixed-fps 60 --path "$project" \
  --script calibrated/check_prop.gd -- res://left res://lamp.tscn \
  "$work/check-left" --require-contact Knight_ArmLeft 0.15

godot --resolution 800x600 --path "$project" \
  --script calibrated/check_prop.gd -- res://left res://lamp.tscn \
  "$work/view-left" --review Celebrate 16 --require-contact Knight_ArmLeft 0.15
```

Use a fresh absolute output folder per run. By default every detected
surface crossing fails. Add actor mesh name and radius pairs to allow
contact inside a sphere centred at Grip, in metres. This example allows
the left arm to intersect the handle within 15 cm. A crossing farther
up the same arm still fails. Choose the smallest radius that covers the
intended grip. With --require-contact each named mesh must intersect the
prop at every sampled frame. Omit that flag for props released during a clip.

Use imported triangle surfaces or solid Godot primitive meshes. Points
and incomplete reports are invalid. Check for a successful process exit,
a PROP_CONTACT record and one check for every clip on each LOD.

The tool evaluates both LODs with skin weights and current blend shapes,
then tests edges against triangles in both directions. Include only the
intended character meshes, since it also checks hidden surfaces. Review
contacts.json for zero-based frame lists, missing contacts, first crossing
in Grip coordinates and triangle indices. In graphical mode --review saves
model.png and low.png focused on Grip. Red dots mark one example per
intersecting mesh pair even when hidden behind the character. Exit 5 means
a contact rule failed, 4 indicates invalid inputs or output errors.
Require exit 0 and a passing report.

For thin or fast-moving parts, use --substeps 4 to evaluate each quarter
frame in Godot. Choose 1 to 64 subdivisions per interval (default 1).
Allow at most 500,000 samples per LOD across all clips. For a
moving prop, use --animate to synchronize its own AnimationPlayer and
include enabled prop key times between regular samples. For example,
inspect a swinging lamp at frame 16.5 with both players paused there.

```sh
godot --resolution 800x600 --path "$project" \
  --script calibrated/check_prop.gd -- res://left res://swing.tscn \
  "$work/view-swing" --animate --substeps 4 --review Celebrate 16.5 \
  --require-contact Knight_ArmLeft 0.15
```

Use one prop AnimationPlayer without an AnimationTree. Give every actor
clip a matching non-looping prop clip with the same name and duration.
Use the same enabled tracks in every clip, each keyed at time zero.
Bake motion into position, rotation, scale or blend shape tracks within
the prop scene. Keep skinned parts and their skeletons together. Omit
--animate for rigid scenes without skeletons or players.

Use failed_samples for acceptance across the entire timeline. The frames,
failed_frames and allowed_frames counters cover whole frames only.
samples includes extra_keys between grid points. Contact and missing
lists can contain fractional frames. Pass one of those values to --review
with the same sampling options. Each failure_windows entry groups adjacent
failing samples by their indices and first and last sampled times in seconds.
The times bound observations only. Fully enclosed meshes with no surface
crossing, coplanar overlap, motion between samples, shader displacement
and procedural motion need separate review. The report does not estimate
penetration depth.

Use metres, uniform positive scale, one source armature slot
and an unconstrained FK target. The bake transfers world-space rest rotation deltas
through the target hierarchy, preserving its bone lengths. It replaces actions only
in the new editable copy. Unmapped helpers outside twistChains follow their parent. Target materials,
attachments and binding remain on the target. Retain the original project and dependencies.

**Convert in-place walking to a moving clip.** Use examples/stride.json or
`@game-anything/art/stride.json` as a starting point for a Basic Human FK
target. Adapt the names, contact intervals and limits to the character.
Include the target motion joint in contacts and define plants for at least
two distinct feet in the same clip. Add the following top-level field.

~~~json
{"strideFit":[{"clip":"Walk","maxSpeed":3,"maxResidual":0.17,
               "maxDrift":0.0005,"substeps":8}]}
~~~

For each selected clip the baker fits one constant horizontal velocity
by least squares against ankle displacement from each support's first
sample. It adds this velocity to scaled motion before two-link IK, includes
rise on the configured grade, and smooths hip corrections while preserving
reach. Use for a straight stride. Split turns and speed changes into
separate clips. Avoid adding controller travel twice in the game.

- maxSpeed limits the fitted addition in m/s. The final pelvis can move
  faster during a step. maxResidual limits the largest remaining horizontal
  offset in metres before IK. Review support timing if either fails.
- maxDrift limits post-IK ankle displacement in metres at 2–16 subdivisions
  per frame. Blender rejects failures before export. If increasing fps,
  rescale start, end and release to preserve the time windows. Godot
  uses the stricter drift limit and the denser sample request per clip.
- Read transfer.clips.Walk.strideFit in budget.json for the fitted Y-up
  velocity, pre-IK offset, peak root correction and worst subframe.
  In the imported project inspect motion_delta_m, motion_horizontal_m,
  drift_m, sole slip, span and swing penetration on both LODs. With
  --terrain each foot reports sector_hits for the mounted collision geometry.
- On shared skins, set soleFit.selection to footWeights and add
  `"lockLod":true` inside soleFit to exclude majority-weight foot vertices
  from edge collapse. The exporter verifies their vertex identities and
  positions and records lockedFootVertices by mesh. Inspect the reduction
  achieved on the rest of the body. Separate shoe meshes can use preserveMeshes.

List tracked target joints under contacts. For single support, add a plants entry such as
`{"clip":"Walk","bone":"foot.l","start":1,"end":6,"release":6,"maxShift":0.35}`.
The target joint is held at its first sample through the inclusive end by translating
the motion bone, then the offset eases to zero over release frames. Frames start at zero.
Bound correction in metres and use only descendants of the motion bone. For a
two-foot stance, set plants in examples/retarget.json to the following array.

~~~json
[
  {"clip":"Celebrate","bone":"foot.l","start":0,"end":38,"release":10,"maxShift":0.15},
  {"clip":"Celebrate","bone":"foot.r","start":0,"end":38,"release":10,"maxShift":0.15}
]
~~~

When different supports overlap, including release, the entire clip uses two-link
IK baked as editable FK keys. By default map the ankle and its two direct
parents on each independent chain. Newly baked two-link clips use linear key interpolation
in the editable Blender file to avoid overshoot between FK samples. The
ankle keeps its initial position and orientation at keyed frames during
the hold. The solver follows the animated knee plane and can move the common root
to reach both anchors. Check before, after, rootShift and contactTracks in
budget.json. Keep windows for each ankle ordered and allow release to finish
before its next hold. If a correction exceeds maxShift, review the support
timing and target proportions. Check the feet against the actual terrain and
inspect knee bends during release. The solver has no floor or joint limit model.

**Single-foot rotation and helper bones.** If a planted ankle still
lets the toes slide, add a supportChains array to the retarget recipe.
For a single Walk support on foot.l use this array.

~~~json
[{"upper":"upperleg.l","mid":"lowerleg.l","tip":"foot.l"}]
~~~

Use mapped **target** names. Each tip needs a plants window. A matching
tip selects two-link IK for every support in that clip, including solo
holds. Add a separate entry for the right foot if it also has helper
bones. The solver walks upward from the tip to the mid joint and then the
upper joint. Unmapped intermediate FK bones keep their rest transforms
relative to their parents. Check helpers in each support report for the
actual path. Skipping another mapped joint, using the opposite leg or
placing the upper joint at the motion root fails the bake. Bake driven
twist controls separately. This option assumes rigid links.

Measure an ankle and its toe on the imported model and low LOD with

~~~sh
godot --headless --path "$work/review" --script check_motion.gd -- \
  --substeps 8 --marker foot.l toes.l --max-drift-mm 0.2
~~~

The marker must be a descendant bone in the imported skeleton. Repeat
--marker for another support. Omit it for intentional foot rolls. Each
hold uses its own first position as the anchor. The script seeks the
imported animation at 1–64 subdivisions per frame (default 1) and allows
up to 500,000 support samples per clip per LOD. The drift limit applies
to both the support and marker and can be tightened from 2 mm. Two-link
holds must also stay within 0.1 degrees of their initial orientation.

Review marker_peak for the worst fractional frame and marker_drift_m
for distance in metres. Exit 4 indicates invalid options. Exit 5 indicates
a failed review. If only interpolated poses fail, try a higher bake fps.
When doubling fps, double start, end and release to preserve timing. Copy
both updated GLB import settings and reimport before comparing. This
check measures joint positions. Mesh deformation, floor height, shoe
clearance and motion between samples still need separate review.

**Measure and fit skinned soles.** An ankle lock can still leave a shoe
below the floor. Before changing weights, inspect existing holds with

~~~sh
godot --headless --path "$work/review" --script check_motion.gd -- \
  --substeps 8 --sole foot.l Knight_LegLeft --sole foot.r Knight_LegRight
~~~

For manual --sole pairs, use one skinned shoe or leg per support. The
checker measures the lowest vertex against Y = 0 by default. It tracks
the horizontal displacement of the same vertices within 2 mm of that
minimum at the first sample. Inspect gap_m, penetration_m, slip_m and
their peak frames per hold and LOD. Gaps, penetration and slip default
to 2 mm limits on unfitted assets.

For a flat floor add the following soleFit value to a retarget recipe.
All lengths in the recipe are metres. These settings are specific to
the example footwear. Start without rigidBand and maxTiltDegrees.

~~~json
{
  "floorY": 0,
  "maxCorrection": 0.04,
  "maxError": 0.002,
  "feet": [
    {"bone":"foot.l","mesh":"Knight_LegLeft"},
    {"bone":"foot.r","mesh":"Knight_LegRight"}
  ],
  "rigidBand":{"height":0.025,"fade":0.035},
  "maxTiltDegrees":30
}
~~~

- By default each planted bone needs a separate mesh. For one skinned
  body, set `"selection":"footWeights"` inside soleFit and use the same
  mesh in both feet entries, e.g.
  `"feet":[{"bone":"foot.l","mesh":"TravelerSkin"},{"bone":"foot.r","mesh":"TravelerSkin"}]`.
  Apply non-armature mesh modifiers and normalize bone weights first.
  A vertex belongs to a foot when that bone and its descendants together
  carry more than half the bone weight. The two bone families must be
  disjoint. Inspect ambiguous ankle weights near 50% and check for
  unweighted soles or accessories that extend below the shoe. The mask
  cannot distinguish these by material. Fit and verify each LOD separately.
  Compare selectedVertices and lowSelectedVertices with the imported
  selected_vertices counts allowing for seam splits. The --review-sole
  view draws triangles fully inside the mask. Measurements include every
  selected vertex. The clip preview follows the fitted floor and grade.
- Use supportChains for
  intermediate helpers. The fit enables two-link IK and holds mapped toe
  rotations during support. It samples evaluated Blender geometry and
  translates the motion bone by one constant vertical offset per clip,
  centring the range of planted minima on floorY. Inspect shiftY before
  blending clips with different offsets. maxCorrection bounds this offset
  separately from plant maxShift. maxError bounds the vertical residual
  at support keys, with lowAfter recorded for armature-only reductions.
- rigidBand opts into editing weights on the derived mesh. The bottom band
  retains foot and descendant influences in their existing ratios. Other
  bone weights fade back above it. Keep the fade below the rest ankle.
  Review weightEdits and the editable Blender file. Locked groups that
  need changes, shared mesh data and missing foot weights stop the edit.
- For a horizontal rest sole, maxTiltDegrees enables levelling at the
  start of each hold. Excess tilt stops the bake. The correction eases
  in over available preceding frames up to the release length, then the
  ordinary release restores motion. Omit it to retain heel-first contact.
  Inspect short approaches and loop seams.
- For a fixed ramp add `"grade":{"x":0.2,"z":-0.15}` inside soleFit.
  In actor coordinates ground Y equals floorY + x × X + z × Z. Each
  component is rise per metre in [-1,1]. Set maxTiltDegrees explicitly.
  The solver rotates the rest sole and adjusts each planted ankle height
  before fitting the shared clip offset. Check gradeShiftY and shiftY.
  maxCorrection bounds each adjustment and their sum. For the test shoes
  we used 50 degrees and 0.14 m. Set limits for your rig and terrain.
- Optional minBendDegrees (0–90, straight is zero) limits knee extension
  during holds and tapers on release. Inspect bendDegrees and rootShift.
  Try 18 degrees when a nearly straight leg causes between-key drift.
  If the hold still fails between keys, raise the bake rate and rescale
  frame numbers to keep the same times. Check the exported motion again.
  A recipe shares one plane across all clips. Dynamic terrain following,
  toe rolls and automatic detection of shoe boundaries require separate work.
- To measure steps between holds, first run check_motion.gd with
  `--substeps 8 --max-swing-penetration-mm 0.3`. On clips with holds it
  samples each declared shoe outside its own holds, including a foot
  without a hold on that clip. Use --terrain for the actual ground.
  Use --review-sole at the reported fractional frame to inspect the
  reference plane. This view shows the fitted plane even with --terrain.
- To correct those steps, add `"swing":{"clearance":0.002,"maxLift":0.15,"substeps":4}`
  inside soleFit. Values are metres and subdivisions per frame (1–16).
  Blender lifts reachable ankles vertically without changing the fitted
  root, ankle orientation or planted keys. The requested margin tapers
  near contact. Exceeding maxLift or leaving penetration above maxError
  on either mesh fails the bake. Inspect swingBefore, liftMeters,
  poleCorrections, swingAfter and lowSwing in budget.json. The checker
  automatically uses at least the bake density for swings. The flag
  can tighten maxError. Increase sampling to check fast moves between
  keys. Sampled bounds cannot guarantee continuous clearance.

After reimport the checker reads soleFit automatically. For a graphical
side view at frame 2 use a fresh absolute output folder. Choose the
minimum contact span for the actual shoe size and intended pose.

~~~sh
godot --resolution 800x460 --path "$work/review" --script check_motion.gd -- \
  --substeps 8 --marker foot.l toes.l --marker foot.r toes.r \
  --max-gap-mm 0.3 --max-slip-mm 0.2 --min-span-mm 250 \
  --review-sole Walk foot.l 2 "$work/sole-view"
~~~

--max-gap-mm can tighten the baked maxError for both clearance and
penetration. For a flat bake try --grade 0.2 -0.15 to measure contact on a
different plane before refitting. A conflicting baked grade is rejected.
Slip follows the plane. --min-span-mm checks the distance along the projected
ankle-to-marker direction between extreme vertices inside that vertical
tolerance on every sample. Two points can span a gap. This metric does
not establish contact area. Review model.png and low.png for holes and
heel lift. Red geometry lies below the black floor line. For reduction
cracks add the affected mesh names to preserveMeshes and recheck the
triangle budget. Screenshots use a diagnostic material and side view
along the contour (X on level ground). The numerical test works headless
without --review-sole.

For an independent collision check put the imported actor bundle and
streamed world in one trusted Godot project. Supply the world scene,
comma-separated sector IDs, actor origin in pager space, yaw in radians,
ground mask and vertical reach around the actor origin in metres.

~~~sh
godot --headless --path "$project" --script actor/check_motion.gd -- \
  --substeps 8 --marker foot.l toes.l --marker foot.r toes.r \
  --max-gap-mm 0.3 --max-slip-mm 0.2 --min-span-mm 250 \
  --terrain res://ramps/open_world.tscn B 24 2 0 0.6 1 1
~~~

This freezes paging and casts one ray per evaluated shoe vertex per
support sample on both LODs. Inspect terrain_rays, terrain_error_m,
terrain_frame, terrain_signed_m (negative means penetration) and
terrain_span_m. A missing floor, unexpected sector, excessive gap or
short span fails verification. Use static colliders. Review images show
the fitted plane. The ray checks run separately from the renderer.

**Team batches.** Put queue.json beside the source files. Each assets item contains
id, source and the full prepare input as rules. Each transfers item additionally needs
target and uses retarget rules. Paths are relative to the queue directory. For example,
the following uses the generated beacon and a copy of its rules.

~~~sh
node -e 'const fs=require("node:fs"), d=process.argv[1]; const rules=JSON.parse(fs.readFileSync(d+"/model/rules.json")); fs.writeFileSync(d+"/queue.json", JSON.stringify({assets:[{id:"Beacon",source:"model/editable.blend",rules}],transfers:[]}),{flag:"wx"})' "$work"
node harness/cli/ga.mjs project invoke --tool art --operation batch \
  --input "$work/queue.json" --out "$work/run" --derive --trusted-package --json
~~~

Preview without --derive. Execute from reviewed asset roots only. Each item runs in
a fresh Blender process and writes to its own folder. A mixed result exits 6. Inspect
results.json and individual blender.log files. Save corrected retry.json next to the
original queue under a new name, then submit just those jobs to a fresh output folder.
The standalone SDK exports retargetAsset(rules, dir, {trusted:true,source,target})
and deriveBatch(queue, dir, {trusted:true,root}).

**Branch completion.** Regenerate quest or campaign after editing the graph.
The compiler checks that every reachable combination of node and prerequisite
flags can reach a terminal node. It rejects circular exits even when a different
branch can finish. In routes.json, match the current node and the sorted subset
of awarded keys listed in relevant after calling enter. Each row supplies a next
choice and the minimum number of choices left. A null next marks an ending.
This checks quest choices only. Test travel and purchases separately in the game.

**Story.** Edit quest.json, zh.json, en.json and sounds.json independently. Keep event,
reward and node IDs stable. Reassemble the corresponding input fields for validation.
Start with `var q = preload("res://quest/quest.gd").new()`. Call `q.enter("zh")`,
display subtitle and choices, call `q.play_event(player, line.event)` with an
AudioStreamPlayer and use `q.choose(choice)` before the next enter. Save q.state with
the game's inventory in one checkpoint. Call restore with the decoded dictionary before
entering in either language. Add old/current aliases for renamed nodes. A reward key pays
once. Requires lists prior reward keys. A cycle needs an explicit exit choice. Audio accepts
tone, mute or a local WAV/OGG basename. Missing clips return a distinct missing status.

**Bilingual voice tracks.** Use a separate AudioStreamPlayer for speech.
Add voices to the quest input, or to campaign.quest, with one row per
event. Use paths relative to the generated quest directory. Mark deliberate
silence explicitly in each language. For example, the three-event quest
in examples/narrative.json accepts this additional field.

~~~json
"voices": [
  {"event":"bell","zh":"zh/bell.ogg","en":"en/bell.ogg"},
  {"event":"thanks","zh":"mute","en":"en/thanks.wav"},
  {"event":"motor","zh":"zh/motor.wav","en":"mute"}
]
~~~

Keep approved recordings separately and copy them under the generated
directory before import. Check voices.json into source control with the
language tables. Include JSON files and referenced audio in game exports.
Run the following from your project toolkit with story as the quest folder.

~~~sh
godot --headless --path "$project" --import
godot --headless --path "$project" --script story/check_audio.gd
~~~

Inspect AUDIO_CHECK for the event, channel, duration of each loaded file
and any failures. Exit code 4 means repair the table, path, subtitle,
material or import settings and run again. Disable looping on one-shot
clips. The check verifies resource loading and metadata. Listen separately
for voice quality, translation accuracy and timing.

Call q.play_voice(dialogue, line.event, language) after entering a line.
Switching languages replaces the dialogue without restarting the effect
in journey.tscn. Play returns playing, muted, unvoiced for a quest without
a table, or a diagnostic such as missing:en/bell.ogg. It never substitutes
another language. Call q.release_audio(dialogue) on interruption. Keep the
effect player separate and release that too when leaving the conversation.

**Persistent journeys.** Generate a campaign in a Godot project with or
without the archipelago above. With no default atlas, the [standalone preview](../README.md#build-a-bilingual-campaign)
uses the regions in the recipe and provides travel buttons. With an atlas,
travel requires docking. The example binds Harbour, Highland and Orchard
and applies visibility changes to two boat meshes in the example districts.

~~~sh
src=harness/cli/lib/project/production
node harness/cli/ga.mjs project invoke --tool narrative --operation campaign \
  --input "$src/examples/campaign.json" --out "$project/story" --json
godot --path "$project" res://story/journey.tscn
~~~

Use E or click to talk, T to change language, 1 or 2 to choose, and the arrow
keys to travel. At Highland talk again and select the delivery option. At Orchard
talk to unlock the ferry, then use F1 or click to pay. Reopen the scene to resume
the same slot. To compare branches duplicate the scene and change its exported
slot. Set `world_scene` to your atlas if its path differs, or clear it to
force standalone mode. A missing custom map blocks play. The supplied journey is
an optional native preview. The SDK exports the recipe as
`@game-anything/narrative/campaign.json` for `invoke('campaign', recipe)`.

- Assign each node a region and unit under stages. A reward key posts at most
  once across all branches. Purchases have unique keys, a region, a positive
  integer price and required reward flags. Effects set the visibility of
  direct district children on purchase or reward and reapply on remount.
  Use persistent visual nodes. Visibility does not disable a collider.
  Labels translate interface IDs separately from the subtitle and sound tables.
- For your own controller instantiate `preload("res://story/campaign.gd").new()`
  and call open_slot before bind(atlas, player). Register the player in
  observer or additional_observers first. Use one slot per participant.
  bind(atlas) selects the primary actor or built-in flyover. Check its return
  value. A failed bind blocks transactions until a valid bind succeeds.
  A bound session keeps its actor identity. Removal, a freed actor or a
  closed atlas blocks new transactions. Reopen the slot in a new session
  to replace a destroyed player. Port actions require the bound player
  within 2 m of the landing in 3D and a ready floor. The built-in camera
  checks horizontal distance after the flight ends. District visibility
  effects are shared by all viewers. Call visit(id), then enter(language),
  choose(key) and buy(key) as needed. Check
  return values and error before presenting effects. Play a successful line with
  quest.play_event. Without bind, your host controls region admission through
  visit and renders its own effects from quest.state.awards and purchases.
- Slots use two alternating files in `user://ga_campaign/<campaign>/<slot>`.
  The latest verified history is replayed against the current rules. If a bank
  is unreadable, check store.recovered and inspect the slot. Its damaged bytes
  are copied before reuse. If both fail, preserve the folder and restore a backup.
  Future versions and incompatible transactions fail closed. Keep old/current
  aliases for every renamed node. Use reprice below to change a settled
  amount. Never repurpose an existing reward key.
- Local processes using the updated checkpoint.gd serialize commits through a
  nonempty writer.lock directory. Publish still compares both bank fingerprints
  under the lock. Deploy the same writer to every process using the slot.
  Tested on local macOS storage. Avoid network shares, cloud sync, mixed
  writer implementations and concurrent calls on one session object. This
  checksum detects accidental damage. History is capped at 10,000
  committed actions and 16 MiB per bank. It stores the last visited region,
  quest progress and one-time transactions, not continuous character transforms.

**Recover a concurrent save.** A failed publish rolls back the action,
quest flags, purchase, ledger and balances. On writer_busy, stale_writer or
slot_changed, wait for the other writer to finish. The journey scene stops
both audio players and offers R to load the saved branch with a fresh atlas.
For a custom controller, discard the stale session, reopen and rebind. Show
the saved choices before the next purchase. Never replay a rejected debit
automatically.

After a crashed writer, inspect the exact affected directory on the same
machine and in the same PID namespace. Print the path with
`ProjectSettings.globalize_path(session.store.directory)` in Godot.
Close the other windows for that slot. Run the generated helper from the
campaign folder, substituting the absolute directory and reported marker.

~~~sh
node recover-slot.mjs "$slot"
node recover-slot.mjs "$slot" --release "$owner"
~~~

Use --release only for an abandoned local marker. The helper refuses a
live PID or a changed token and copies existing banks and staging files
to a fresh archive in the slot before moving the old marker. The saved
banks stay in place. Reopen normally, check the last action and compare
the balance before retrying. PID reuse may delay recovery. Preserve
unrecognized locks and both banks for review. A leftover private .claim
directory alone does not block publishing.

For OGG cues, a reimport status indicates that the imported stream disagrees
with the loop setting in its .import file. Reimport the asset in Godot
and run check_audio.gd again before reviewing dialogue.

**Change campaign prices across releases.** Start from the exact released
campaign recipe. Choose a higher quest version and list the expected and new
amounts for each transaction key. Prices and rewards are integer minor units.
A reward may become zero. A purchase must remain positive. Build into a
fresh directory. Reprice never writes a player's save.

~~~sh
src=harness/cli/lib/project/production
node -e 'const fs=require("node:fs"); const campaign=JSON.parse(fs.readFileSync(process.argv[1])); console.log(JSON.stringify({campaign,version:3,edits:[{key:"reserve",from:4,to:8},{key:"sail",from:6,to:7}]}))' "$src/examples/campaign.json" > "$work/rates.json"
node harness/cli/ga.mjs project invoke --tool narrative --operation reprice \
  --input "$work/rates.json" --out "$work/revised" --json
~~~

Call `invoke('reprice', {campaign, version, edits})` from the narrative SDK
for the same bundle. Check changes.json for the signed player balance delta
per transaction. Keep previous.json for the prior rules. Use recipe.json
for the next release, including amountHistory. Its through field is the
last version using that amount for the key. Keep rows ordered within a key.
In campaign subtitles, reference a transaction key with `{amount:sail}`
or `{amount:crew}`. The session renders the current amount until the
transaction posts. On later visits and language switches it shows the
settled amount. Call session.enter(language) for this substitution.
Update literal prices and recordings manually. For a line that speaks
one transaction amount, use the same amount token in both languages.
Reserve that event with zh and en set to mute in quest.voices. Add
amountVoices at the campaign root, with a take for every current and
historical amount for this key. Each take can use explicit mute for
either language.

~~~json
{"amountVoices":[{"event":"shore","key":"sail","takes":[
  {"amount":6,"zh":"zh/sail6.ogg","en":"en/sail6.ogg"}
]}]}
~~~

When raising the fare to 7 include these fields alongside campaign in
the reprice input. A return to an existing price reuses its take. No
new take is accepted for an unchanged key.

~~~json
{"version":3,"edits":[{"key":"sail","from":6,"to":7}],
 "voiceTakes":[{"event":"shore","amount":7,"zh":"zh/sail7.ogg","en":"en/sail7.ogg"}]}
~~~

Keep the audio files for both rates. After Godot import run check_audio.gd
to inspect all variants, including those used only by old saves. In a
custom UI pass the resolved amounts with the event from the same call
to session.enter(language). Use
`session.quest.play_voice(player, line.event, language, line.get("amounts",{}))`.
The built-in journey does this automatically. A missing take silences the
dialogue channel and returns a diagnostic. Restore its file or correct
the mapping, reimport, then replay the line. Review spoken content by ear.
The checker validates the mapping and stream.

Check a copy of each slot before rollout. Historical actions use their
original amounts and must still match the ledger. The next successful save
records version boundaries in versionEnds. Older banks without boundaries
use their saved quest version throughout. Changing units, endpoints, keys or
prerequisites can invalidate history. Restore a matching backup and rules
together for rollback. A previous recipe alone cannot open a newer save.

Send `session.price_review("simulation", combat)` to economy replay to
compare the posted ledger against current amounts for the same actions.
Use playtest for actual play. Inspect after.firstShortages and affordable
to see which purchases or moves the revised economy could prevent.
The comparison leaves the slot and actual balance untouched.

**Replay a captured economy.** After at least one posting, write the JSON value
of `session.audit_input("simulation", [], [{"row":4,"amount":8}])` to a fresh
file for the example. Use an empty edits list for the unmodified run. Choose
playtest only for a recorded human session. Capture origin is caller-supplied.

~~~sh
node harness/cli/ga.mjs project invoke --tool economy --operation replay \
  --input "$run_json" --out "$work/replayed" --json
~~~

Each ledger time is the committed action number. Replay checks the route,
transaction order, funds and closing accounts before applying hypothetical edits.
The example spends six cells and leaves zero after rescue or one after pursuit.
At a price of eight the first shortage is two or one cells on the fourth row.

**Economy.** Supply JSON rows in route time order. Each row transfers integer minor
units to or from player. Set a unique event key per route. Model opening stock as a
time-zero inflow. Edits use one-based rows and reports use zero-based JSON pointers.
Compare before and after balances, firstShortages, affordable moves and differences
in audit.json. Use candidate.json for the next iteration or original.json to reproduce
the baseline and edits. combat.csv separates damage and cost from inventory. These
are authored paths with no measured player behaviour.

**Review a spreadsheet change.** Audit and replay export ledger.csv and combat.csv.
For a shared sheet, use economy worksheet. Read CSV text as UTF-8 and pass the
complete original transaction in expected. Rows can move between routes while
each route stays in time order. A changed price, counterparty, time or unit
invalidates the patch. Each route and event key pair must be unique.

~~~sh
node --input-type=module - "$work/audit" <<'JS'
import fs from 'node:fs';
const read = file => fs.readFileSync(process.argv[2]+'/'+file,'utf8');
const expected = JSON.parse(read('original.json')).ledger.find(r=>r.route==='repair' && r.key==='fix');
fs.writeFileSync(process.argv[2]+'/review.json',JSON.stringify({
  ledgerCsv:read('ledger.csv'), combatCsv:read('combat.csv'), patches:[{expected,amount:6}]
}),{flag:'wx'});
JS
node harness/cli/ga.mjs project invoke --tool economy --operation worksheet \
  --input "$work/audit/review.json" --out "$work/review" --json
node harness/cli/ga.mjs project invoke --tool economy --operation worksheet \
  --input "$work/review/undo.json" --out "$work/reverted" --json
cmp "$work/audit/ledger.csv" "$work/reverted/candidate.csv"
~~~

Columns may be reordered. Use the exported headers, comma separators, identifiers
and integer minor units without padding. Quoting, BOM and LF or CRLF are preserved.
The candidate changes only the selected amounts. For later edits, put the latest
CSV text in undo.json's ledgerCsv before running the inverse patch in a fresh folder.
Inspect csvCell in audit.json for the first shortage and affected transactions.
Worksheet assumes the same purchases occur. Re-run the game and use replay
to observe rejected moves or changed decisions.

## Single package and tests

~~~sh
node "$src/pack.mjs" gameplay "$work/sdk"
npm pack "$work/sdk" --pack-destination "$work"
node --test harness/cli/test/{content-tools,campaign,coast,retarget}.test.mjs
node harness/cli/test/content-install.mjs
~~~

Substitute world, art, narrative or economy. Install the resulting archive locally.
Each package exports plugin, invoke(operation,input), writeBundle(directory,result)
and an example.json subpath. The standalone world package supplies layout, stream, coast, corridor, landscape and cluster.
Native tests require Godot and Blender. Set GA_BLENDER for the installed CLI export test.
The install test uses the local npm cache and retains its work under .ga-tmp.
