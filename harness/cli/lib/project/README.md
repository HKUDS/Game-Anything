# Native project operations v1

From the repository root after npm ci, use a fresh folder and a copy of the supplied Godot 4 project.
The source checkout and the npm archive include the same sample. For an installation, run the example
from the installed package root with a writable scratch directory elsewhere.

~~~sh
ga_local() { node harness/cli/ga.mjs "$@"; }
sample=harness/cli/lib/project
work=$(mktemp -d)
cp -R "$sample/harbor" "$work/port"
ga_local project capabilities --json
ga_local project inspect "$work/port" --json
ga_local world plan "$work/port" --input "$sample/bridge.json" --out "$work/change.json"
id=$(node -p 'require(process.argv[1]).id' "$work/change.json")
ga_local project apply "$work/port" --plan "$work/change.json" --json
ga_local project verify "$work/port" --change "$id" --json
ga_local project run "$work/port" --case cross-pier --change "$id" --trusted-package --json
ga_local project revert "$work/port" --change "$id" --json
~~~

Run the trusted sample interactively with Godot 4.3+ using `godot --path "$work/port"`.
Walk forward with ↑ and steer with ← and →. Set GA_GODOT to an executable for CLI discovery.
Only the native run starts Godot. It copies four files into the evidence folder and runs the same
character controller headlessly. A copy provides isolation from accidental imports, **not a sandbox**.
Review project code before running it. The case requires floor contact at midspan and on the far dock.
It records the engine version, file hashes, lamp position and reached coordinate. File verification
alone makes no claim about playability, rendering or export.

The sample accepts a 1–6 m deck between fixed endpoints. Only the generated pier.tscn format is writable.
Hand-place the lamp in port.tscn before planning. To test a conflict, edit pier.tscn after planning.
Apply will refuse the stale plan. Save and close the editor before applying or restoring changes.
There is no live editor integration or protection against another process racing the final rename.

## Game development and content

See [individual production operations](production/README.md) for attack timing, a third-person
practice scene, route construction and scoped resizing, Blender processing, quests, audio and ledger audits.
The original world pier operation remains available.

## Stable boundaries

Keep Agent instructions and CLI parsing thin. Both call the SDK. The host owns capability lookup,
one project lock, file transactions and evidence. Only installed handlers interpret domain inputs.
The local plugin registry describes executable tools. R1 catalogues describe reusable sources and R2
describes mechanics and play traces. A catalogue record never registers a handler. An engine case
does not establish improvement, licence or publication eligibility.

| Change | Where it belongs |
| --- | --- |
| New workflow using existing tools | Agent skill |
| New data operation | Tool manifest, input/output and handler |
| New edit or native check for an engine | Engine binding and registration |
| Another engine | Adapter with discovery and supported methods |
| Breaking wire format | New schema version, compatibility reader and regression fixture |

## SDK and extensions

~~~js
import { projectHost } from './harness/cli/lib/project/index.mjs';
const host = projectHost();
const input = { anchors: [[0,0,0],[12,0,0]], widthM: 3, protected: ['lamp-7'] };
const request = host.invoke('world', 'pier', input); // standalone, no project
const project = host.open(process.argv[2]);
const plan = project.plan('world', 'pier', input);
console.log(request, project.inspect(), plan.diff);
~~~

Use `project.apply(plan)`, `project.verify(plan.id)`, `project.run('cross-pier', { trusted: true, change: plan.id })`
and `project.revert(plan.id)` as needed. The same standalone operation is available through
`ga project invoke --tool world --operation pier --input bridge.json`.
Use `ga project plan <dir> --tool world --operation pier --input bridge.json`
for a project-bound preview. The shorter `ga world plan` calls that same operation.
Use `npm pack ./harness/cli/lib/project/core` to package the dependency-free host alone.
Import createHost from the resulting @game-anything/project-core package and supply
`createHost({ plugins: [myPlugin] })`. Remove the registration to disable a plugin.
The composition root index.mjs selects the two bundled plugins. No project manifest,
catalogue entry, network service or training package loads executable code.

- Each trusted local module declares a ga.plugin/1 manifest with a unique id, slot from
  host.discover().modules and exact numeric version. The 16 slots describe integration points.
  Only registered operations are available. Use separate hub and environment plugins for P13 and P14.
  Existing ga env, game manifests and catalogues retain their own schemas.
- See world.mjs for synchronous handlers. Input and output schemas support closed required objects,
  nonempty strings, bounded numbers and constants. Plugins are trusted in-process code.
- See godot-adapter.mjs for the engine and harbor.mjs for one independently registered binding.
  `createGodot({ edits: { 'tool.operation': edit }, cases: { name: scenario } })` is the registration
  point. Each binding matches static project metadata. Inspection lists matching tools and case names.
  Native execution still needs explicit trust and a supported local engine.
- Preview declares target or targets, dependencies, diff and checks. The engine binding transforms
  each file using `apply(bytes, request, relativePath)`. `saveReload(bytes, request, relativePath)`
  must return true. The host stages every output before replacing any file. A native scenario
  declares files, engine arguments and a verifier returning an evidence object.
- Use `--change` for a native run bound to the exact applied targets and dependencies. The host
  checks the digests before execution and supplies those snapshots. An unbound run is a standalone
  observation. In both cases the engine runs only in a trusted local context.
- Pin versions. Replan after moving a project or changing plugins. File restoration only needs
  the same adapter ID and local journal, even if the editing tool has been removed.

## Local evidence and recovery

Use the same private data folder for all writers. The CLI accepts GA_PROJECT_DATA and the SDK
accepts dataDir. Both default to ~/.ga/changes. Preserve the folder during upgrades and uninstall.
A local preview binds the UUID, project, versions, inputs and file digests. The journal contains
original bytes. Keep it out of source control and community uploads. The project lock coordinates
writers using that folder. If a process dies, check the PID in the reported writer file and clear
only a confirmed stale lock. Retry the same plan or revert its ID. A changed target blocks restoration.
Single-file plans retain ga.operation/1. Multiple targets use ga.operation/2 and ordered output
digests. Only existing files can be replaced. Each rename is atomic. The set is recoverable, with
no guarantee of simultaneous visibility. On interrupted apply, retry the same plan or revert.
During reversal a manually changed target is preserved, and other unchanged outputs can be restored.
The current file backend cannot coordinate unsaved editor buffers, asset creation or deletion.

Exit codes are 0 for success, 2 for invalid input, 3 for an unavailable capability or missing trust,
4 for conflict, 5 for failed validation, 6 for an incomplete replacement and 7 for timeout.
Run `node --test harness/cli/test/project.test.mjs` from source. The native case skips without Godot.

## Audit a game economy

From the repository root, run the example with a fresh output directory. No engine is required.

~~~sh
node harness/cli/ga.mjs project invoke --tool economy --operation audit \
  --input harness/cli/lib/project/production/examples/economy.json --out economy-review
~~~

The player starts with 10 charge, spends 7 repairing the pier and needs 4 for the light.
Open `economy-review/audit.json`. The repair route first runs short by 1 at
`/ledger/2/amount`. Changing the repair cost to 6 leaves exactly enough for the light.
The detour still ends with 6. Omit `--out` to receive the files inline as JSON.

- **audit** starts each route and currency at zero. Use integer amounts in the smallest
  unit. Each row moves funds to or from `player`. Event keys must be unique per route
  and times must never decrease within a route. Edits use one-based row numbers.
  The report lists balances and affordable moves after each transaction. The product
  of ledger rows and combat moves may not exceed 100,000.
- **replay** takes the same input for one route plus a `capture` such as
  `{"origin":"playtest","route":"repair","revision":2,"closing":[{"unit":"charge","amount":3}]}`.
  Use strictly increasing positive action numbers through the revision. The original
  transactions must be affordable and match every closing balance. The caller supplies
  the origin (`simulation` or `playtest`).
- **worksheet** takes `ledgerCsv` and `combatCsv` as strings with the exported headers,
  plus `patches`. Each patch contains the full original row as `expected` and a new
  `amount`. The tool locates the event by route and key and rejects stale values.
  Cells accept identifiers or unsigned integers with optional double quotes.
  Review `candidate.csv` and the cell addresses in `audit.json`. Run the worksheet
  operation on `undo.json` in a fresh directory to restore the original CSV bytes.

## Build a bilingual campaign

![Campaign preview with two choices at Lantern Harbour](production/examples/campaign.png)

From the repository root, choose a new directory inside a Godot 4 project.
The example uses built-in tones and needs no external map or voice pack.

~~~sh
node harness/cli/ga.mjs project invoke --tool narrative --operation campaign \
  --input harness/cli/lib/project/production/examples/campaign.json --out path/to/game/story
~~~

Run the generated `journey.tscn` in Godot. Press **E** to talk, **1** to rescue
the crew or **2** to pursue the boat, then **→** to visit Highland. Press **E**,
**1**, **→**, **E**, then **F1** to pay for the ferry. The rescue route ends
with zero cells and pursuit leaves one. **T** switches languages. Reopen the scene
to resume, or choose another exported `slot` to try the other branch.
The scene uses `res://atlas/archipelago.tscn` when present. Clear `world_scene`
for standalone travel or set it to a [custom atlas](production/README.md).

- **quest** accepts the smaller [quest example](production/examples/narrative.json).
  It checks both subtitle tables, prerequisites and paths to an ending. The generated
  `routes.json` records completion choices by node and acquired flags. Optional
  voice entries need both languages. Use relative WAV or OGG paths or explicit
  `mute`. Provide the audio separately in the output directory before importing.
- **campaign** adds locations, rewards, purchases and local saves. Custom scenes
  can call `sync_region(id, district)` to apply configured visibility changes
  after loading a region or committing a transaction. Pass `audit_input("playtest")`
  from a session with transactions to the economy replay operation.
- **reprice** takes the previous campaign as `campaign`, a higher `version` and
  `edits` such as `[{"key":"sail","from":6,"to":7}]`. Check the generated
  `changes.json` before replacing a bundle. A completed payment keeps its original
  amount. If an amount has recorded dialogue, include matching bilingual takes.

Saves alternate between two files in `user://ga_campaign/<campaign>/<slot>`.
When another local window commits first, press **R** to reload the winning save.
For an interrupted writer, inspect the slot on the same machine and in the same
PID namespace with `node recover-slot.mjs SLOT_DIRECTORY`. Only after confirming
the writer has stopped, repeat with `--release OWNER` using the exact reported
marker. This archives the banks and staged files before releasing the lock.
Keep the recovery output private because it includes local paths and process IDs.

## Offline SDK selection

Run `node harness/cli/lib/project/pack-sdk.mjs godot /tmp/godot-sdk` with a new
destination. Choose godot, unity, unreal, gameplay, world, art, narrative, economy,
qa, performance or release. Compare sdk-lock.json with the previous release for
added, changed and removed files. Run `npm pack /tmp/godot-sdk` and install the
resulting .tgz with `npm install --offline --ignore-scripts --save-exact ./<archive>`
in the consuming workspace. Keep the archive, npm integrity lock and SDK digest together.
An engine package contains only that adapter and local support code.

~~~js
import {open} from '@game-anything/godot';
console.log(open('./harbor').execute('inspect', {}));
~~~

Use `invoke(operation, input)` for content. QA, performance and release expose
`operations` and `invoke(action, request, {trusted:true})` for reviewed inputs.
These three ship shared runtime and build adapters. No engine binary, network
service, Hub or environment interface is needed to import them.
Remove a tool with `npm uninstall --offline --ignore-scripts @game-anything/godot`.
Keep generated game files and local journals. Restore a previous archive and its
matching lock to downgrade. Engine projects are never migrated during installation.
