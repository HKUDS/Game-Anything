# In-game systems and local services

Use `ga project capabilities --all --brief "HUD"` to inspect selection.
Use `ga project compose --brief "HUD" --out review` for a fresh directory.
Change inputs in review/recipe.json, then compose with `--input review/recipe.json --out revised`.
Each section names a tool and a phrase that selects it. Select exact tools
with `{"jobs":[{"tool":"hud"}]}`. Each module runs independently.
For a standalone SDK use `node harness/cli/lib/project/pack-sdk.mjs hud ./sdk`.
In the SDK call `writeBundle('./out',invoke('build',input))` with example.json.
Run services from trusted outputs on a local machine. Never include server
code, stores or credentials in game/. Browser modules live in web/index.mjs.

## Play a full local round

~~~sh
ga project compose --brief "HUD, IAP, dedicated server, party chat, fair play, hot updates" --out rehearsal
ga project serve --input rehearsal/recipe.json --dir ./private --supervisors 2 --play --json
~~~

Open playUrl in a local browser. Select 打开对席 to open the second seat.
Take 1–3 stones on each turn. The player who takes the last stone wins.
Send a message, open 补给, simulate a checkout, restore and refund it. Check
that the other seat has separate grants. Use --play-port to pin the UI port.
Play requires fleet. The menu, chat and sandbox store follow recipe selection.
In the SDK set play:true. The two guest seats are intentionally shared across
local tabs and accounts are freshly generated on each run. Use a dedicated
test directory. Never expose these loopback addresses or use real purchases.
Without --play there is no browser listener or guest provisioning.

## Start a local test server

Use Node 22.13+ with SQLite. In an npm project with game-anything installed,
select any subset of commerce, social, fleet, fairplay, rollout and ugc in your recipe.

~~~sh
ga project compose --brief "IAP, chat, dedicated server, fair play, hot updates" --out review
ga project serve --input review/recipe.json --dir ./private --json
~~~

Use the printed loopback URL from a Node client. The command rebuilds validated
jobs from recipe data and runs the included turn game. It never imports your
game or a generated script from disk. It creates a private ga-sandbox
subdirectory for local test accounts, saves and orders. Keep this directory
outside the game. Use a separate directory per project. Stop with Ctrl+C.
For existing work use production/kit-*/recipe.json from the chosen round.

~~~js
import {client} from 'game-anything/harness/cli/lib/workshop/client.mjs'
import {randomUUID} from 'node:crypto'
const c=client(process.argv[2])
await c.call('register',{user:'local1',password:randomUUID()})
const call=(tool,body)=>c.call('extension',{tool,body})
const order=await call('commerce',{action:'checkout',sku:'cape',requestId:'1'})
await call('commerce',{action:'simulate',order:order.id})
console.log(await call('commerce',{action:'restore'}))
await call('commerce',{action:'refund',order:order.id})
~~~

Run as an .mjs file with the URL as the first argument. Use login instead
of register for returning users with a saved test password. Use separate
clients for two players. Call fleet with {op:'invite',peer:'local2'} then
{op:'rooms'} as the peer. Take turns with {room,rev,action:2,requestId}.
Each player removes 1–3 stones from a pile of 15. Read current config
and your own alerts by calling rollout and fairplay with {}. Use social
actions below. simulate and refund are local-only test operations for
the player's own orders. Never expose this sandbox to the network.

In the SDK use await projectHost().serveLocal(recipe,{dir}). The returned
object has url, tools, services and an async close(). For custom games,
pass the trusted game module to fleet directly as described below.

### Combine sessions

The backend in the social example also accepts these extensions. Use a
trusted seat lookup returning a nonnegative index for authorized players,
and return undefined for anyone else. Project a private state for each seat.

~~~js
const extensions={
  social:group.request,
  commerce:shop.request,
  fleet:pool.endpoint(resolveSeat,game.view)
}
const api=await serve('./private',{extensions,guard:policy})
const call=(tool,body)=>c.call('extension',{tool,body})
const order=await call('commerce',{action:'checkout',sku:'cape',requestId:'cart-42'})
const turn=await call('fleet',{room:'match',rev:0,action:1})
~~~

Login first as shown under social. Use commerce actions catalog and restore.
Keep notify on the trusted provider channel. Omit action on fleet requests to
read a projected snapshot. A client-supplied seat never determines membership.

## hud · "HUD"

For an existing Web game run `ga start ./my-game "HUD" --offline`, then
`ga project bind ./my-game --preview` and `ga project bind ./my-game`.
A public state() supplies scalar stats, inventory counts keyed by item ID and
skills as learned IDs. Only legalActions() enables step(action). Put prerequisite
skills first. Edit colors, scale, labels and action mappings in the recipe.
Without matching actions the buttons stay disabled. The Game tab lists live actions.
Use Menu, arrows, Enter and Escape, or standard gamepad Start, D-pad, A and B.
The dialog consumes menu keys. Pause simulation separately in real-time games.
For manual integration use `const ui=hud.mount(game)`, call `ui.refresh()` on
state change and `ui.dispose()` on exit. Keep local edits and recompose to a
new directory on conflict. Use bind --undo to detach the managed tag.

For existing state shapes, set the following before the managed script loads.

~~~js
game.hudOptions={
  locale:'zh', title:'营地', statLabels:{turn:'回合'},
  mapState:s=>({...s,turn:s.round,inventory:s.bag,skills:s.learned})
}
document.addEventListener('ga:hud',e=>game.setMenuPaused(e.detail.open))
~~~

Set hudOptions.menuKey to a KeyboardEvent code such as KeyI. Text inputs
keep their keys. Set controller to a Gamepad index and buttons to partial
overrides of {menu:9,back:1,select:0,up:12,down:13,left:14,right:15}.
Use seven distinct indices and padHint for custom button captions.

Implement setMenuPaused in your game, keeping other pause reasons separate.
Omit locale to follow document language (Chinese or English). Configure item
and skill labels in the recipe.

When a compiler update changes a linked Web kit, run
`ga project bind ./my-game --upgrade --preview` and inspect the file list.
Repeat without --preview to archive the exact old browser modules and link
record in a .ga-retired-* sibling of the project, then switch the active
kit. The project parent must be writable and on the same filesystem. Keep a
backup of the project first. The original generated kit stays in production.
This retains the existing callback and never rewrites your HTML. Edited or
extra Web modules, changed adapters, project-derived recipes and engine
bindings need manual review and a fresh compose.

## commerce · "IAP, rewarded ads"

Node 22.13+ with node:sqlite. In a trusted server import {store,sandbox} from
commerce/store.mjs. Use an authenticated player ID from your session.

~~~js
const provider=sandbox()
const shop=store('./orders.sqlite',provider.verify)
const order=shop.checkout(player,'pass')
await shop.notify(provider.issue(order))
console.log(shop.restore(player))
await shop.notify(provider.issue(order,'refunded'))
shop.close()
~~~

To opt into automatic binding add `<div data-ga-shop></div>` to the entry
HTML before binding and supply `game.shop={catalog,checkout,restore}` on the
public API before it connects. Without this element commerce remains manual.
The client retries a failed checkout with the same request ID while mounted.
Inspect callback stats for mounted or missing-session.

For manual integration use `commerce.mount(parent,{catalog,checkout,restore})` from
web/index.mjs with your transport. Map catalog to shop.catalog(), checkout(sku)
to server checkout with the second argument requestId then provider UI, and restore to the session's grants.
Money uses integer minor units. Each subscription period has its own order
starting at settlement or at the end of a still-active period. Returning a
period for refund recalculates subsequent expiry. Reuse a unique request ID
on retry with checkout(player,sku,requestId). A retry returns the same order
even after settlement. Forward the same order ID to your provider.
Rewarded ads require verified completion. Consume one from the trusted game
with consume(player,sku,requestId). Deduplicate the game-side reward using
the returned order ID. Inspect history(player) to reconcile grants, spends
and refunds. A refund cannot undo an already used in-game effect.
Never expose issue() or accept client assertions as verification. Replace
provider.verify with a trusted server lookup returning the order fields plus
a unique transaction string and paid/refunded status. Retry pending events.
This local fixture never contacts the [Steam sandbox](https://partner.steamgames.com/doc/features/microtransactions/implementation).
Keep platform reconciliation, partial refunds and recurring billing separate.

After checkout, the server may bind a single-item Steam purchase using
shop.bindSteam(order.id,{appid,orderid,steamid,itemid,net}). Supply exact
decimal strings for 64-bit IDs and the trusted expected amount excluding VAT
for net. On a notification or during reconciliation call
`await shop.reconcileSteam(order.id,query)`. Implement query({appid,orderid})
on your trusted server to return the parsed JSON envelope from
[QueryTxn v3](https://partner.steamgames.com/doc/webapi/ISteamMicroTxn).
Only a matching account, currency, net amount, item, quantity and final
status can change entitlements. Review partial refunds manually. This hook
does not authorize charges, finalize payments or hold a publisher key.

For durable delivery call shop.claim(leaseMs) in a trusted worker. A null
result means nothing is available. Apply the current grants snapshot for
the player and SKU and deduplicate event.key inside your game's transaction.
Use event.id to deduplicate ad effects. Call shop.acknowledge(event) only
after commit. If the worker exits the lease expires and another worker
can retry. A later refund can already be reflected in grants.

## fleet · "dedicated servers"

For a team rehearsal add `--supervisors 2` to project serve with fleet selected.
Each move now requires requestId. Use a new ID per seat and turn and reuse
it only on a retry. In Node, import {cluster} from fleet/cluster.mjs and call
cluster('./rooms.sqlite',{count:2,game:trustedModuleURL}). Await metrics()
before admitting players. Use endpoint(resolveSeat,view) with authenticated
accounts. read() is async. The supervisors distribute new rooms round-robin.
A lost supervisor can fail over to a surviving or replacement process.
The pool replaces a previously responsive supervisor on exit, except when
draining. A failed boot does not trigger a respawn loop. Correct the fault
and call repair() for a failed boot, then await metrics(). Both supervisors and reducer processes
run locally with one local SQLite authority. Do not use network-mounted SQLite.
Review retention for the turns table before a long-lived deployment.

For a single supervisor import {fleet} from fleet/fleet-server.mjs on Node 22.13+. `const pool=fleet('./match.sqlite',trustedModuleURL)`.
Omit the URL to run arena.mjs. Existing ga online turn modules supply version,
seats, initial(), valid(state,seat,action), reduce(state,moves,step), result(state).
Pass only trusted pure modules. Authorize membership and determine seat at
your existing backend boundary. Never send private snapshots directly to clients.

~~~js
const first=await pool.turn('room1',0,0,2)
console.log(first.rev,pool.workers())
pool.unload('room1')
await pool.close()
~~~

Rooms stick to a least-loaded process until unload or failure. Finished rooms
release automatically. Idle rooms unload on the next turn or explicit sweep()
after five minutes. Set idleMs in the third options object. Unload retains the
last committed snapshot. For lost replies pass requestId in the endpoint body
or as turn's fifth argument. An exact repeat of the most recent turn returns
the committed snapshot, including after restart. Otherwise refresh with read.
Inspect metrics(), call drain() to refuse new turns, then close when inflight
is zero. Pass guard in the same options object to count illegal turns. This hosts turn execution
on one machine. Matchmaking, realtime ticks and public transport remain with
the existing online layer.

## publishing · "Steamworks"

From publishing/ run `node distribution.mjs stage ./build ./preview`.
Record the printed digest outside the package. During handoff run
`node distribution.mjs verify ./preview EXPECTED_DIGEST` to rescan content
and check the manifest and preview script. Both commands exit 2 on missing
IDs or pending rights. In the SDK use verifyStage(dir,digest) after
`stage('./build','./preview')` on a
reviewed presentation build, excluding all private files. Read store.json,
the content tree and [SteamPipe preview](https://partner.steamgames.com/doc/sdk/uploading).
Zero IDs and pending rights are blockers. An empty local list still requires
platform metadata, legal review, SDK testing and the normal release rehearsal.

Use `steam({stats,ugc,cloud})` with your partner binding after initialization.
[Achievements](https://partner.steamgames.com/doc/features/achievements)
use unlock(id). [Workshop](https://partner.steamgames.com/doc/features/workshop/implementation)
update(itemIDString,title,absoluteFolder,absolutePreview) targets an existing
owned item. Implement the named SDK calls as promises resolving to success
booleans after completion, except StartItemUpdate returns a valid handle.
[Cloud](https://partner.steamgames.com/doc/features/cloud) FileRead returns
bytes or null for a missing file and throws on failure. Save the version from
sync(slot,value,base) alongside the local save. Show both copies on conflict
and retry after user resolution using remote.version. Use read(slot) to restore a validated save. Writes to
one slot are serialized within one adapter instance and checked by reading back.
Coordinate independent processes through your storage provider.
The read/write bridge cannot guarantee cross-device atomicity. Tests use a
local binding double. No partner SDK or credentials are included.

For outages use offline(privateDbPath,account,adapter,currentAccount) on
Node 22.13+, passing the initialized steam adapter and a function reading
the active account. Queue unlock(id) and save(slot,value,base), inspect
pending() and await flush() after reconnecting. It returns completed and
conflicts. Retain local progress until confirmed. After presenting both
versions pass {slot:{keep:'remote',version:remote.version}} to flush to
take the cloud copy or choose 'local' to upload. Substitute your real slot
name. Any newer remote version forces a new choice. Use one worker per
account and finish pending calls before switching the platform session.
Portable package checks reject case collisions, reserved Windows paths
and extra files outside the reviewed content.

## social · "friend requests and party chat"

Node 22.13+. From the repository or installed package use the existing
loopback backend and client. Run this code in a trusted Node host.

~~~js
import {serve} from './harness/cli/lib/workshop/backend.mjs'
import {client} from './harness/cli/lib/workshop/client.mjs'
import {community} from './review/social/community.mjs'
const group=community('./private/community.sqlite')
const api=await serve('./private',{extensions:{social:group.request}})
const c=client(api.url)
await c.call('login',{user,password})
const send=body=>c.call('extension',{tool:'social',body})
await send({action:'friend',peer:'bob'})
console.log(await send({action:'state'}))
~~~

Create private/ with mode 0700 first. Standalone hosts call
request(authenticatedName,body,{exists}) with a synchronous account lookup.
Use friend in both directions, then chat with text, invite and join with
peer, or leave. Send voice to a party friend with pcm (base64 of 320 signed
16-bit little-endian mono samples at 16 kHz). Poll with action poll for
queued events. Voice frames are evicted before chat. Invitations expire after
two minutes. Set inviteMs on community's second argument to customize.
Use remove for unfriending or unblock to end a block without restoring friendship.

For a Web client copy only voice.mjs and voice-worklet.mjs together into
your public modules. Supply a permissioned mono AudioNode and an authenticated
host transport. Use the following in a secure context after user interaction.

~~~js
const tx=await transmitter(source,frame=>send({...frame,peer}),showError)
tx.talk(true) // while the user holds push-to-talk
tx.talk(false)
const rx=receiver(audioContext.destination)
for(const e of await send({action:'poll'}))if(e.from===peer&&e.pcm)rx.push(e)
~~~

Repeat polling with your host transport. Each speaker needs a separate
receiver. Close both ends on party changes, stream restart, mute or exit,
and stop any owned input tracks. The playout buffer handles small arrival
variations. This transport uses uncompressed PCM. It does not request
microphone access or implement public voice infrastructure.
Block via block. Use report with text. Keep reports() and review(id,'mute')
or review(id,'dismiss') on the trusted host. Pass an operator ID as a third
argument. Use review(id,'lift',actor) for a specific mute and audit() for
the decision history. Leaving a party drops queued voice frames. Parties and queues are ephemeral.
Close the backend and group on exit.

## fairplay · "server validation"

Use `--trade-limit 20` with project serve and fairplay, or set tradePerWindow
on guard. The quota applies to outgoing quantities per account and item over
windowMs, checked at acceptance inside the inventory transaction for each
party. An over-budget counterparty causes neither transfer nor a penalty for
the caller. Run only on backends using the transfer hook.

Import {guard} from fairplay/guard.mjs. Pass `guard:policy` to serve() with
`const policy=guard()`. Use a server catalog and ga online rules. Purchase
limits use server-quoted coins per buy. Trade limits apply to each offered
quantity when creating a new offer. Existing offers keep their terms.
The session, legal move, inventory and idempotency checks stay active.
Standalone servers call limit(user,'trade' or 'purchase',amount) before
mutation, after deduplication. Feed observe(user,reason) only server-confirmed
violations. Inspect alerts() privately. A burst within the configured window
triggers review and resets that counter. Expired quotes, insufficient funds,
duplicate packets and matching retries are excluded. Tune defaults against
your game's legitimate traffic. In-memory mode holds 10,000 recent users and 1,000
alerts per process. For restart recovery use guard(Date.now,{file,spendPerWindow})
with a dedicated private SQLite file separate from the account store on Node
22.13+. The optional cumulative purchase budget uses the same time window,
inside the inventory transaction. Only committed spends count. Choose your
own limit. Alerts returns the latest 1,000. Call close() after shutdown and
set a retention policy for the local review database. No client instrumentation or automatic bans.

## rollout · "canary rollout and crash analysis"

Use {rollout} from rollout/rollout-manager.mjs with Node 22.13+. Stage
trusted JSON data, never executable patches. Validate each release against
your game contract. Use load before the next round or shop quote to apply
the current data without restarting the process.

~~~js
const ops=rollout('./updates.sqlite',x=>Number.isInteger(x.bonus))
ops.stage('baseline',{bonus:1})
ops.stage('holiday',{bonus:2})
const {data,version}=ops.load(stablePlayerId)
const detach=ops.monitor(version)
~~~

To make progression depend on observed traffic, stage the candidate with
`ops.stage('holiday',data,{minimum:200,maxErrors:0.01,maxP95:250,holdMs:60000})`.
Choose thresholds from your own baseline. Wrap a trusted server operation in
`await ops.measure(player,uniqueRequestId,async ({data})=>apply(data))`.
Only candidate calls count. Throw on failure. For existing instrumentation
call observe(version,stage,requestId,success,durationMs) on the trusted
host. Duplicate IDs and late samples from an old stage are ignored.
Read health() for the current gate and metrics() for local Prometheus text.
Each increase requires fresh samples and a new hold interval. Once the
minimum is reached, excess errors or p95 latency roll back the candidate.
Use different version names for retries. Budget space for observation rows.

Advance with advance('holiday',expectedStage) after reviewing each cohort.
Pin the stage from state() at review time to reject stale approvals. The call after
100% commits it as the new baseline. Until then rollback('holiday') restores
the prior baseline. A corrupt or incompatible canary also falls back on read.
To restore an earlier accepted version after promotion, call
revert('baseline','holiday') with the expected current stable version. Use monitor only in a single-version Node process and
detach it on version changes. For mixed versions call failure(version,error)
at the request boundary. Use logs() and groups() for local review. The
failure limit counts crashes per version, not a rate. It emits a local
alert and rolls back an active candidate. No external paging. Keep version
IDs unique and back up the database. Call detach() before ops.close().

## mocap · "motion capture"

### Local 3D pose and expression tracking

On macOS 14+ with Xcode, work in the emitted mocap folder. Use a consented
single-person movie with visible joints and a well-lit, front-facing face.
This uses [Vision](https://developer.apple.com/documentation/vision/detecting-human-body-poses-in-3d-with-vision)
on disk, with no capture permissions. Omit --face if no face is visible.

~~~sh
xcrun swiftc -swift-version 5 vision.swift -o vision
./vision actor.mp4 24 joints.json --face
node body.mjs joints.json take.json
godot --headless --path . --script play_capture.gd -- hero.tres Character/Rig Character/Head
~~~

On other platforms provide {fps,frames:[{points,face}]} as JSON. Points map
joint names to XYZ triples in metres, right-handed with Y up. Face maps shape
names to numeric weights. Supply a third JSON argument to body.mjs to override
the exported humanoid array. Map name, from, to, parent and axis in parent-first
order, with root as the virtual parent. For direct clip export use an aligned
T-pose skeleton with identity rest rotations. Keep a copy of tracked joint data to refine mappings
and facial calibration. The converter rejects missing channels, uses a temporal
median filter and emits local quaternion rotations. No axial twist, root travel,
finger joints or foot locking are inferred. JawOpen and BlinkLeft/Right are
approximate landmark ratios. Inspect curves and adjust them for the performer
before delivery. The headless check verifies track playback on a reference
skeleton. Verify paths, bind pose and shape names against your actual model.

For an existing character with different bone names and local bind rotations
use motion.gd in the target project. Pass the trusted animation root, actual
Skeleton3D and face MeshInstance3D. Map source names to character names. Omit
identity mappings. Pass null for the face when there are no expressions.

~~~gdscript
var take = JSON.parse_string(FileAccess.get_file_as_string("res://take.json"))
var mapped = preload("motion.gd").retarget(take, self, $Rig, $Face,
    {"Spine":"Back"}, {"JawOpen":"Mouth"})
if mapped.has("error"):
    push_error(mapped.error)
    return
var library = AnimationLibrary.new()
library.add_animation("take", mapped.animation)
$AnimationPlayer.add_animation_library("capture", library)
$AnimationPlayer.play("capture/take")
~~~

Keep the same world-space rest directions and mapped parent order. Unmapped
intermediate bones should stay at rest. Nonuniform or reflected bases need
offline normalization. No imported asset is modified.

### Color markers and 2D tracking

Use a trusted local video with distinct colored markers on a plain background.
Match RGB colors and capture dimensions in the recipe. Set face distances
in scaled pixels at closed and open poses. List each parent before its children.

~~~sh
cd review/mocap
node capture.mjs original.mkv take.json
godot --headless --path . --script play_capture.gd -- wave.tres Hero/Rig Hero/Face
~~~

Provide FFmpeg on PATH or set FFMPEG. The extractor resamples video,
tracks connected marker regions, interpolates short interior gaps and median-filters
jitter. Separate same-color regions above minPixels are rejected. Long gaps, missing
endpoints and collapsed bones fail. Inspect take.json and repaired count.
For external landmarks call clean([{shoulder:[x,y], ...}, ...]) at the
configured sample rate, or use `node capture.mjs points.json take.json --landmarks`.
Coordinates start at top left. The Godot command above writes a fresh animation
resource, then reads it back to check paths and key counts. Pass your actual
skeleton and mesh paths relative to the animation player's root. Add the
.tres to an AnimationLibrary. Omit the arguments after play_capture.gd to
verify playback only. This is planar,
without depth inference or markerless tracking. Copy motion.gd into the
game and use `preload("motion.gd").clip(data,"Hero/Rig","Hero/Face")` in
an AnimationLibrary. Map +X rest bones and matching blend shapes. The
included headless check uses a test Skeleton3D and morph target, comparing
every animated sample with the clip.

## spatial · "OpenXR VR" or "AR 空间交互"

In an existing Godot 4 project copy rig.tscn and spatial_rig.gd together into
a fresh directory. Instance the scene under your level. Enable desktop_preview
in the inspector for a mouse simulator. Position Head at eye height, point,
hold left to grab, right to select or confirm, and hold Shift for the left
controller. The script uses both aim poses when live. Configure action and
confirm_action in the project's OpenXR action map. Use start_on_ready only
after setting up the XR runtime. Connect selected(hand,target) for selectable
bodies. For AR set placement_path to the movable prop and placement_size
to its clearance. Configure prop collision masks to include obstacles.
Sweeps test translation and the final orientation, not intermediate rotations.

For QA enable recording for up to 36000 controller rows. Save rig.tape as
local JSON. In the same initial scene with XR, desktop_preview and recording
off, feed each row to replay_row(row) on its relative physics tick (row[0]).
Check the returned bool, and compare the resulting signals or transforms.
Head position and level state are supplied by the host. Keep pose traces private.

Instantiate spatial/rig.tscn in Godot 4.7. In the project enable
[OpenXR at startup](https://docs.godotengine.org/en/stable/tutorials/xr/setting_up_xr.html),
configure the aim pose and trigger_click action, then call start_xr() on
the rig. Handle unavailable and passthrough-unavailable explicitly.
AR requests [alpha blend](https://docs.godotengine.org/en/stable/classes/class_xrinterface.html)
and transparent viewport. Configure the device's environment and permissions
separately. OpenXR is off in the test project to avoid launching device tools.

Connect focus_changed, grabbed and released. Mark movable StaticBody3D props
with the grabbable group, use a dedicated collision layer, and set reach in
meters. For a simulator feed sample(worldAim,down,tracked) in physics ticks.
From spatial/ run `godot --headless --path . --script check_spatial.gd` with
the default mask and reach. It exercises synthetic poses and real collision
queries. For VR teleportation tag a floor teleport and call
confirm_surface(worldAim,tracked) on a confirmed action in a physics tick.
For AR tag a surface placement and pass a placeable prop as argument three.
Use a floor pivot and give an axis-aligned clearance size in meters as argument
four. Layers must include both floor and obstacles. Use stop_xr() before
switching scenes. Verify interaction profiles, rendering and tracking on device.

## consoles · "PlayStation, Xbox and Nintendo Switch"

### C++ game integration

Add console_port.hpp to the native game's include path. Use one
ga::console::Port per local player with a profile from ga::console::profiles.
The header uses C++17 without exceptions, RTTI, platform symbols or storage
dependencies. Compile the standalone probe outside your shipping target.

~~~sh
c++ -std=c++17 -Wall -Wextra -Werror -fno-exceptions -fno-rtti console_probe.cpp -o probe
./probe
~~~

Route platform events on the game thread. Use trusted nonzero user and
controller handles with bind(owner,pad). Keep ticket() when starting a load
or save. Pass that exact ticket back to loaded or saved after completion.
Validate ownership before applying a decoded save. Migrate old payloads in
the host. Only report committed after the platform confirms the write.
Postpone gameplay while phase() differs from active. If resume arrives
during saving, check phase() after saved and start the queued load with
the new ticket. Handle recovery by prompting for a retry or backup.
Notify controller(owner,0) on disconnect. Call signout before releasing
a handle and cancel any outstanding platform I/O. Pass configured button
names to input(owner,pad,key) after the native event mapping. The probe
uses simulated callbacks and no partner SDK.

### JavaScript host and export preflight

Import {session} from consoles/console-port.mjs or use consoles.session
in web/index.mjs. Choose playstation, xbox or switch. Buttons are editable
studio defaults, subject to platform settings and user remapping.
Pass the signed-in user identifier and a trusted storage bridge with
read(key) returning a string or null, and atomic write(key,data) rejecting
on failure. Keys are opaque, never concatenate them to filesystem paths.

~~~js
const port=session('xbox',currentUser,storage)
const action=port.input(buttonName)
await port.suspend(game.state())
const save=await port.resume(currentUser)
if(save!==null)game.restore(save)
~~~

For versioned saves use session(target,user,storage,{backup:true,migrate,validate}).
The synchronous migrate(snapshot,oldVersion,newVersion) runs only on an older
save. validate(snapshot) must return true. Migration is in memory until the
next suspend. Reserve space for two copies when enabling backup. Recover only
after player confirmation using resume(user,{previousSave:true}). A valid
backup is preserved across repair. Reads always check account and target.

For OS callbacks, use lifecycle(target,storage,{snapshot,restore,pause,backup:true})
from console-port.mjs. Supply synchronous pause(boolean), an async snapshot()
and restore(data) that initializes a new game for null. Await dispatch({type,owner})
for open, disconnect, reconnect, suspend, resume, recover or signout. Forward
input(owner,button) only from a trusted platform identity. Sign out before
opening another user. Errors leave controls paused. Resolve save conflicts
explicitly before reloading. Avoid opening two device sessions for one user.

For local hosts on Node 22.13+, disk(privateDatabasePath) in console-lab.mjs
implements read and atomic commit(key,expectedBytes,newBytes,rotateBackup).
Call close() after signout. With commit adapters call resume before modifying
an existing save. Plain read/write bridges lack conflict detection.
Run `node consoles/console-lab.mjs [snapshot.json [exports]]` to exercise
the adapter on disk per configured profile. Supply non-null game state.
The optional exports directory contains one directory per target with the
metadata below. Qualification exercises the port, never executes binaries.

Wait for suspend before resuming. Reopen a session on account changes.
Check status() and handle quota or version errors before continuing.
For a reviewed build, run `node consoles/console-check.mjs ./export xbox`.
Supply a nonempty package and build.json in the same directory. Use the
actual SHA-256 of the exported bytes and results for the targeted platform.

~~~json
{"target":"xbox","saveVersion":1,"storageBytes":1048576,
 "buttons":["A","B","Menu"],"userChange":"reopen","suspendTest":"passed",
 "package":"game.bin","sha256":"replace-with-actual-digest"}
~~~

Local checks compare metadata and content. They cannot verify declarations
or certify builds. Use licensed bridges for native callbacks and test on
development hardware through [PlayStation Partners](https://partners.playstation.net/),
[Xbox GDK](https://learn.microsoft.com/en-us/gaming/gdk/docs/features/common/game-save/game-saves)
and the [Nintendo Developer Portal](https://developer.nintendo.com/the-process).

## Distributed live rooms (fleet)

Keep the SQLite supervisor for turn play on one machine. For fixed ticks use
the generated fleet directory in a trusted Node project with pg 8.23.1 and
a private PostgreSQL database. Inject DATABASE_URL from your runtime with
verified TLS across hosts. Never ship it to players. Run the schema install
once with a migration role. Give workers SELECT, INSERT and UPDATE on ga_live.
Use the same reviewed live game module, name and version on each host.

~~~sh
npm install --save-exact pg@8.23.1
node fleet/live-host.mjs install ./game.mjs harbor
ROOM_LIMIT=32 LEASE_MS=2000 node fleet/live-host.mjs run ./game.mjs harbor
~~~

~~~js
import {realtime} from './fleet/realtime.mjs'
import * as game from './game.mjs'
const live=realtime(pool,game,{name:'harbor'})
// Matchmaker only, after consent. Persist the room ID in your roster.
const room=await live.create(['alice','bob'])
// Pass as extensions to workshop/backend.mjs serve, or call request from
// your authenticated gateway. Enforce per-account quotas at ingress.
const extensions={live:live.request}
const sync=()=>client.call('extension',{tool:'live',body:{room}})
const {rev,ack}=await sync()
const body={op:'input',room,rev,seq:ack+1,action:1}
await client.call('extension',{tool:'live',body})
~~~

Use mode live, string version, ms (10–1000), seats, initial(), valid(state,
seat,action), reduce(state,moves,tick), view(state,seat), result(state).
Return JSON only and null for unfinished results. Keep these functions
synchronous and deterministic. Bump version on game changes. Drain old pools
after their rooms finish. Use a dedicated schema per environment. Archive
completed rows according to your retention policy.

Ack confirms durable receipt. Retry the identical body after a timeout.
Each tick uses the latest accepted input per seat and null otherwise.
Refresh after four revisions. Reconnect via sync. Observe metrics() by worker
and scale out on waiting rooms. SIGTERM releases leases. Lease expiry uses
database time and fences stale writes. Catch-up stops at five steps and
counts discarded intervals in skipped. Size leases for database latency.
One primary is required. Test your database failover, access control, quota
and latency budget on the target network before rollout. Run the repository
test with GA_TEST_PG set to a directory containing installed node_modules
contents, local node:22-bookworm-slim and postgres:17 images and Docker.

## Weak network voice (social)

Serve voice.mjs, voice-worklet.mjs and weak-voice.mjs together in a secure
context. Negotiate supported() with each peer before selecting the codec.
Use the existing PCM path if either peer lacks WebCodecs Opus. Capture only
with consent. Request echo cancellation and noise suppression from the host.
Call talk(true) on press and talk(false) on release or loss of focus.

~~~js
import {uplink,downlink} from './weak-voice.mjs'
const tx=await uplink(source,frame=>social({...frame,peer}),onError)
const rx=downlink(audioContext.destination,onError,{min:80,max:180})
for(const event of await social({action:'poll'}))
  if(event.from===peer&&event.opus)rx.push(event)
~~~

Poll continuously or use an authenticated push transport. Pass a separate
receiver per speaker. Close both ends and discard in-flight events on block,
party change or account switch. The optional previous Opus frame recovers a
single loss at additional bandwidth cost. Pass {redundancy:false} as uplink's
fourth argument for a constrained link. The decoder reorders 20 ms frames,
increases playout delay on jitter and fades up to three missing frames.
Monitor rx.stats() for recovered, lost, late, duplicates and missed audio
deadlines. These counters do not measure perceived speech quality. The
local relay serves a single instance and has no NAT traversal or voice SFU.

## Multi-device performance (mocap)

Record only with permission. Keep takes private. Body input uses the same
points and fps as body.mjs. Match axes (+Y up), neutral pose and a shared
slate across devices. Use a calibrated metric source for root position.
Root-relative Vision points alone cannot measure world translation.

On iOS feed authorized ARSession frames to FaceTake.append with a common
start timestamp. Check [ARFaceAnchor data](https://developer.apple.com/documentation/arkit/arfaceanchor/blendshapes)
coverage. On visionOS use HandTake.orientations on both neutral hands,
merge dictionaries as reference, then append synchronized tracked pairs
with root and Left/Right global forearm rotation deltas in the same frame.
Host handles permissions, sampling, device clock alignment and tracking loss.
Use separate Swift targets. Both writers refuse to replace a file.

~~~js
import {performance,faceKeys,hands} from './performance.mjs'
const take=performance(bodyInput,{face,pose,maxGap:.1,neutral:{jawOpen:.02},gain:{jawOpen:1.2}})
~~~

For other capture tools use sync.json with keys face and pose. Each has
offset in seconds (body time = stream time + offset) and increasing samples.
Face samples contain time and face with all exported faceKeys. Pose samples
contain time, root [x,y,z] in metres and bones with all 32 exported hands
names mapped to bind-relative local [x,y,z,w]. Include body bone overrides
for measured twist. Add Head or foot bones via extra entries with name,
parent and axis, including their rotations in every pose sample. Resampling
uses the shorter quaternion arc. Reject gaps, missing coverage and invalid
channels. Review qa for peaks and clipping before export.

~~~sh
node performance.mjs body.json sync.json take.json
godot --headless --path . --script play_capture.gd -- take.tres Hero/Rig Hero/Face
~~~

Bind the position track to the skeleton node or extract root motion in
your controller. Do not apply both. Validate joint roll, contact sliding,
expression calibration and timing on the actual actor and rig.

## Native adapters and service boundaries

**Steam**. Pass an initialized [steamworks.js client](https://github.com/ceifa/steamworks.js/blob/main/client.d.ts)
to steamClient(client,{confirmAchievement}) from publishing/steam-client.mjs.
Set your AppID and achievement IDs in the recipe. Use queue(file) as the
offline queue above. The injected confirmation must verify persisted state
for {app,owner,id} through your trusted backend. Without it a queued
achievement stays pending. Local activation and stats.store() alone do
not confirm remote delivery. Cloud operations require enabled account
and app settings. Workshop update requires reviewed rights and an existing
owned item for this app. Supply a decimal string for the 64-bit ID. Resolve
any agreement prompt on Steam before retrying. Never invoke update from CI
against a real app. Keep payload and preview in a reviewed staging folder.

**StoreKit**. In the Apple app target add commerce/AppleStore.swift.
Use a server-assigned UUID per account, a product ID allowlist and a transport
that POSTs signed transactions to your authenticated backend. Set scene
on visionOS. Call start at sign-in, recover on reconnect and stop at logout.
Show Product.displayPrice from the storefront. Only call buy on explicit user
action. Refresh entitlements after delivery. Unverified or uncommitted
transactions stay unfinished. See [transaction updates](https://developer.apple.com/documentation/storekit/transaction/updates).

~~~js
import {SignedDataVerifier,Environment} from '@apple/app-store-server-library'
import {appleOrders} from './commerce/apple-orders.mjs'
const environment=Environment.SANDBOX
const verifier=new SignedDataVerifier(appleRootBuffers,true,environment,bundleId)
const ledger=appleOrders(privateDb,{bundleId,environment,verifier,accountFor,
  products:{'your.game.permanent':'cape','your.game.monthly':'pass'}})
await ledger.submit(authenticatedUser,signedTransaction)
const grants=ledger.restore(authenticatedUser)
~~~

Use the [Apple server library](https://github.com/apple/app-store-server-library-node)
(v4), trusted Apple root certificates and an authoritative accountFor(uuid).
Use separate databases for each app and environment. Production also needs
the numeric appAppleId in the verifier. Route V2 transaction notifications
to ledger.notification(signedPayload). Handle unsupported notifications in a
separate durable queue. Grant non-consumables and auto-renewing access by
signed expiry. No consumable, Family Sharing, grace-period or revenue
accounting support in this adapter. Never use decoded client JSON or the
sandbox provider as a verifier. Test renewals and reversals in your account.

**Apple gamepads**. Use consoles/AppleGamepad.swift on the main actor.
Create one instance per profile and signed-in UUID in the app's private
save directory. On foreground call resume(validate:) and render its result.
Pass the selected GCController to connect, poll once per frame, and choose
swap from the player's button settings. Call suspend with a serialized game
snapshot before backgrounding. Handle conflicts by reviewing both saves.
Writes are atomic on a single local host. For console builds use the separate
C++ port and partner storage and user APIs. A profile never certifies a build.

## Reconnecting live clients (fleet)

For browser or native Node clients add ws 8.23.4 to the gateway server
project. Attach gateway to a dedicated HTTPS server before listening.
Use exact game origins. Native clients can omit Origin. Pass a verifier
for short-lived tickets bound to the room and player. Abort verification
on cancellation. Enforce account session limits and revocation with the
host's identity service. Never use the fixture identities in production.

~~~js
import {gateway} from './fleet/live-gateway.mjs'
const links=gateway(httpsServer,live,{
  origins:[gameOrigin],authenticate:verifyTicket,
  observe:(user,reason)=>guard.observe(user,reason)
})
~~~

Only live-client.mjs goes into game/. Supply a fresh ticket on reconnect.

~~~js
import {liveClient} from './live-client.mjs'
const channel=liveClient({url,room,ticket:getTicket,onState:render,onError:showFailure})
// From an input handler, false means busy, disconnected or finished.
const accepted=channel.move(1)
~~~

Use a wss URL with path /ga/live. The gateway sends per-seat snapshots.
One pending move survives reconnect in memory. On reload use the latest
authoritative snapshot. A session ends after a seat stops syncing for
ttlMs (default 30000). Set matching ROOM_TTL_MS on workers. maxInputsPerTick
defaults to eight per seat across connections. Duplicates do not consume
another slot. Use links.metrics() for connection counters. Close the channel
on logout, links on shutdown. The gateway test needs pg and ws in the same
GA_TEST_PG node_modules directory plus OpenSSL for disposable TLS fixtures.

## Worker scaling and database recovery

Use scaler(live,deployment,options) from fleet/live-scale.mjs. Invoke the
returned async function periodically from one existing deployment controller.
Supply read() returning {replicas,revision} and resize(target,revision) using
your scheduler's conditional replica update. Allow worker SIGTERM to complete.
Set capacity equal to ROOM_LIMIT, and use the recipe min and max or override
them explicitly. The default utilization target is 75%. After 60 seconds
of spare capacity with no unassigned rooms the controller removes one node.
Capacity exhaustion returns overloaded. Alert and stop new matches at the
matchmaker. Keep the local turn server and live worker budgets separate.

Use a single writable database endpoint with synchronous replication where
loss of confirmed inputs is unacceptable. Handle pg.Pool idle errors on every
gateway. Fence the previous writer before promoting a synchronized standby.
Keep the room title, game version, seat ordering and TTL unchanged. Verify
committed acknowledgements, resumed tick progress and final scores after
reconnecting. The Docker test switches a private DNS alias after checking
that the old writer stopped. It does not provide an automatic database
election service. Cross-region RTT and host failure require deployment tests.
