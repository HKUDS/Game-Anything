# Design tools

Run `ga project capabilities --all --json` to see closed input schemas.
Each tool supports `ga project invoke --tool NAME --operation build --input input.json --out NEW`.
Start with the corresponding production/examples/NAME.json. In a standalone SDK,
import `invoke` and `writeBundle` from index.mjs and call
`writeBundle('new-dir',invoke('build',input))` using example.json as a starting point.
Always keep original inputs. Review changes in a fresh directory. Revert by selecting
the previous bundle. Composition and creation never execute an emitted script.

To try all ten, run
`ga project compose --input harness/cli/lib/project/production/examples/design.json --out trial`.
The example links graybox to UGC and equipment to balance. Add a job with tool
`pipeline` to prepare a runtime manifest. For design tools its automatic selection
is limited to graybox geometry, live UGC with its manifest and active table config.
With only private outputs it requires an explicit, reviewed asset list.
All saved automatic manifests carry a derivedAssets digest. Rebuilding refreshes
the list, including publication and withdrawal. The old single recipe.json
placeholder is recognized and replaced. Recompose legacy kits into a fresh
directory before compiling. Do not reuse an old compiler or release archive.
The private recipe, study allocations, workshop checkpoint and review history
must stay outside the build. To manage the list by
hand remove derivedAssets and review every referenced file before release.
Keep the working directory private, including recipe.json and revision histories.
Review the active table values, map objects, author credits and browser modules
before distribution.

## Preproduction and tuning

* preflight runs an integer-resource loop with named actions. The first origin opens
  play. Enter each competitor observation with its source and the resulting decision.
  Label scripted tests honestly and increment revision whenever rules change.
  GDD, trials and cost share a design digest. Rates use whole currency units.
  Tasks are topologically ordered. Duration assumes independent work can overlap.
* graybox carves odd-sized dungeons, cuts rooms then applies ordered expected/value
  edits. Coordinates are zero-based x,y on the floor, corresponding to X,Z in
  layout.tscn. Hand anchors live in editable.json. Rebuild from that file.
  A blocked anchor or illegal recorded step fails the build. Steps exclude the start.
  navigate(layout,steps) returns visits and shortest path. Omit steps to plan a route.
* loadout migrates save IDs from each version to the next before applying jobs,
  growth, learned skills, gear and affixes. Points equal level. Use the emitted
  saves.json as saves on the next build. The portrait previews head, body and hand
  colors. Other attachment slots remain available in roster.json.
* balance tests full replacement rows on identical trial seeds for all pairs.
  Both attack each turn with ±25% spread before armor, minimum one damage.
  Simultaneous deaths and 100-turn timeouts score half. Lower is better on all
  four objectives. The frontier can contain expensive changes. Check draw rate
  before accepting a low score gap. Use duel(left,right,seed) on replays.json.

Link actual stats with `ga project compose --input plan.json --out NEW`.
Links replace the named field on every compose, including when rebuilding recipe.json.
Only JSON outputs of selected siblings are eligible. Remove the link to freeze a field.

```json
{"jobs":[{"tool":"loadout"},{"tool":"balance","from":{"fighters":"loadout/fighters.json"}}]}
```

When a brief selects both loadout and HUD, the menu takes public definitions
from loadout/hud-items.json and loadout/hud-skills.json. Prerequisites come first.
Use the item and skill IDs as action IDs. Supply inventory counts and learned
skill IDs through the HUD state. The game decides legal actions, class access
and point costs. Review labels and map IDs to your game before distribution.
For larger catalogs, select up to 64 entries per list with distinct menu IDs
and at most 16 prerequisites per skill. Use an explicit HUD input to override.
Briefs also link loadout to balance and graybox to UGC when both are selected.
Explicit recipes use only the links you supply.

Replace the example candidates with patches for the supplied fighter IDs.
The included comparisons, costs, players and matches are illustrative.

## Community and competition

* ugc accepts graybox/layout.json through `"from":{"layout":"graybox/layout.json"}`.
  Append events to source.json and rebuild privately. The initial owner submits v1.
  An edit targets the head or live base and creates a draft. Submit, approve or
  reject, then publish. Rollback selects an earlier published version. Withdraw
  removes availability of that version. Only distribute release.json with its
  manifest.json. Pass them to verify(manifest,release) in verify.mjs and keep a
  trusted manifest copy. History contains private review notes. Identities, rights
  and decisions must come from your authenticated service. A digest detects drift,
  it cannot authenticate the sender or recall downloaded copies.
* league pairs adjacent ratings, updates Elo after ranked matches and seeds
  high versus low for knockout rounds. Start with games=[] and follow pending,
  appending point events in tick order until one side reaches goal. Seasons
  pull ratings halfway to 1500. The same observe(pair,goal).point(event) reducer
  drives live displays and replay(match). Compare frames with spectators.json.

### Review exact content

Build a private draft with events ending in submit. To inspect a specific
version set reviewVersion to its number in the build input. The private
history.json then includes review.payload and review.subject. The selection
does not change source.json or release state. Inspect the actual layout,
license, parent and credits for that version and retain history.json privately.
For approve, publish and rollback set the event's subject to the reviewed
64-character digest from that version in history.json. Other events may also
supply subject to check the target. Do not generate replacement approvals
by copying a new digest into old decisions. A changed tile, placement, author,
ancestor or license requires new review. For a live map use an edit against
the current head or live base for tile changes. Use a fresh map identity for
a replacement base. Keep the original history intact.

For older events without subject retain the original file as evidence. In a
new input replay only the prefix up to the first unsigned decision. Have the
reviewer and publisher inspect it and record fresh decisions before continuing.
If the old local service cannot replay stored decisions, stop it and keep
a backup of the whole private directory. Generate a fresh UGC kit with
`ga project compose --brief UGC --out recovery-kit`. As the directory owner run
`node recovery-kit/ugc/recover.mjs ./private Beacon ./export` (Node 24).
Use your map id instead of Beacon. This reads the local database without
starting a server and preserves the full event stream in export/ugc/source.json.
It never approves, verifies or publishes anything. Use the prefix procedure
above in a new private sandbox. Check later withdrawals before any distribution.

A digest identifies the approved content. Protect the event history and
pipeline manifest separately using your trusted account and storage system.
Use the generated compile.mjs with its sibling files to check the pinned
manifest and release together, including on incremental builds.

### Rehearse moderation with separate local accounts

Run `ga project compose --brief "graybox, UGC" --out maps` then
`ga project serve --input maps/recipe.json --dir ./private --json`.
Use the loopback client in SERVICES.md and register a separate session for
each role (Lee, Sam, Robin and Kai in the sample) plus a viewer. Use only
isolated test accounts. Local self-registration does not verify real identities.
The sample starts after rollback. Set the UGC input's events to an empty
array in a private recipe before first launch to rehearse from scratch.

~~~js
const maps = session => body => session.call('extension', {tool:'ugc', body})
const {revision, source} = await maps(lee)({op:'source'})
await maps(lee)({op:'append', revision, event:{
  action:'submit', version:1, note:'Ready', changes:[]
}})
const {manifest, release} = await maps(viewer)({op:'release'})
~~~

Only team accounts can read source, review and append events. For example,
use `const draft = await maps(robin)({op:'review', version:1})` to inspect
draft.payload as the reviewer. Compare the layout and credits with the
intended edit. If approved, use draft.revision for append and draft.subject
for the decision. Read again on conflict. Visitors can only request release. Omit actor, which is
bound to the session. Submit as the author, approve as the reviewer and publish
as the publisher. Read the current revision before each append. On a conflict
read the latest source and review intervening events before attempting a new
edit. After a lost response check history first. Export source for offline builds.
A viewer gets only the live pair or two nulls after withdrawal. Restart with
the same recipe and directory, then log in. Changed seed data requires a new
private directory. This service does not upload or publicly serve maps.

## Studies and persistent worlds

* study accepts pseudonymous IDs with pre-exposure session and failure counts.
  In randomized mode freeze a roster and seed with outcomes=[] first. Archive
  allocation.json before exposure. Copy its design value to frozenDesign in the
  analysis input. Keep the original allocation separately. A missing or mismatched
  value produces a descriptive report only. Never regenerate a receipt after
  seeing outcomes. Verify that players received the assigned experience.
  Use one binary retention observation per assigned player at windowDays. A missing
  participant or immature window disables the overall randomization test.
  The two-sided tail counts allocations at least as extreme in absolute retention
  difference under a sharp null. The assignment generator is deterministic for
  reproducibility. Segment gaps are descriptive, including prior failure and churn.
  Never infer causation from observational mode or synthetic starter outcomes.
* society consumes absolute ticks. Save snapshot.json as snapshot and submit only
  new events. At each tick upkeep precedes inputs and ordered triggers. Capacity
  evicts the oldest least-important memory. Cooldowns and consumed IDs persist.
  Use recall(state,actor,target) for dialogue context. Keep the rules digest with
  the save. New snapshots carry the exact rules and refuse drift in the SDK and
  browser. Old snapshots without rules warn on import. Compare the archived
  timeline before upgrading. This is a deterministic social simulation.

## Excel and configuration

Use Python 3 with openpyxl and reviewed XLSX files. Row one has typed columns.
Begin each sheet with id:key and use name:text, cost:int, total:long, weight:number, active:bool
or job:ref@Classes. Use plain values, without formulas, dates or empty cells.
Use int for signed 32-bit fields. For larger integers migrate the column to
long and the C# field to long in a fresh build. Keep values within the shared
exact range from −9007199254740991 to 9007199254740991. Keep identifiers as
text. The importer is also shipped in the tables SDK production folder.

```sh
python3 harness/cli/lib/project/production/workbook.py data.json v1.xlsx v2.xlsx
ga project invoke --tool tables --operation build --input data.json --out release
node release/sync.mjs 0 1 path/to/godot path/to/StreamingAssets path/to/web --preview
node release/sync.mjs 0 1 path/to/godot path/to/StreamingAssets path/to/web
node release/sync.mjs 1 2 path/to/godot path/to/StreamingAssets path/to/web
node release/sync.mjs 2 1 path/to/godot path/to/StreamingAssets path/to/web
```

Use --base release/history.json to append workbooks to a new input. The active
revision determines config.json and rows-Sheet.json for composition. Sync checks
the exact previous bytes in every target before replacing ga-config.json. Use 0
only for a first install. Ordinary failures restore prior files. If interrupted
inspect any .lock/old snapshots before retrying. Keep a separate backup.
Godot uses read_table(path,revision,sheet). C# uses ConfigReader.Read<Row>
with public fields matching the requested sheet, a JSON string and revision plus
sheet name. Web reads JSON tables by name. Use distinct public row types per sheet. The C# reader checks the index before
deserializing the requested sheet, so other sheets can reuse column names with
different types. For a Play Mode check from a source checkout, set
`GA_UNITY_EDITOR` to a licensed Unity 6 executable. Run
`node harness/cli/test/design/verify-tables.mjs NEW` in the repository root.
The command uses a fresh, isolated batch project to verify a mixed-type fixture,
two config versions, stale-reader rejection and rollback during one Play session.
An optional second argument accepts a workbook conversion of the fixture with
a Classes.attack text field set to melee in both revisions. A Gear.total:long
column in this test fixture should hold 4294967296 plus the revision number.

## Marketing

Start with the existing runtime recording convention, 000000.png onward.
Keep the frames outside the game build. Run
`node production/cut.mjs BUILD FRAMES` from the marketing SDK and put the
returned object in capture. Compare buildId(BUILD) before and after capture.
Set fps to the capture rate. Shots are half-open frame intervals. The example
hashes are placeholders. Supply daily channel rows, origin and source from
a reviewed export. Keep aggregate data outside public game assets.

Invoke marketing.build to create PLAN. Review store.md, cut.json and wishlist.json.
To change copy or cuts edit the input and rebuild. Set GA_FFMPEG if necessary.
Run `node PLAN/cut.mjs BUILD FRAMES NEW` to create a silent H.264 video,
WebVTT captions, cover, draft and receipt. The renderer verifies the supplied
build and frame hashes and store draft before encoding. It cannot independently
attest where third-party captures came from. Wishlist additions per visit are
descriptive. No platform upload occurs.
