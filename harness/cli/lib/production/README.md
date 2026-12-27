# Production tools

Use `ga production --help` or `node harness/cli/ga.mjs production --help`. Requests are JSON files.
Use --out with a new filename to retain a report. All operations except balance and simulate require
--trusted-package because the request can run arbitrary local code. Review the entire request
and all executable content first. Copies, temporary homes and network restrictions do not
isolate malicious code. Use a dedicated build directory without credentials or unrelated files.

~~~js
import { production } from 'game-anything/harness/cli/lib/production/index.mjs';
const report = production('balance', table);
const tested = production('play', request, {trusted:true});
~~~

## Balance

~~~sh
ga production balance table.json --json --out comparison.json
~~~

~~~json
{
  "routes": [{
    "route":"A","initial":{"energy":3},"assumption":"One reward, then one upgrade",
    "rows":[
      {"time":1,"source":"quest","sink":"inventory","amount":0,"unit":"energy","claim":"first"},
      {"time":2,"source":"inventory","sink":"upgrade","amount":4,"unit":"energy"}
    ]
  }],
  "combat":[{"route":"A","move":"cast","unit":"energy","damage":4,"health":5,"cost":1}],
  "changes":[{"coordinate":"/routes/0/rows/0/amount","before":0,"after":3}]
}
~~~

Use nonnegative integers in minor units. Exactly one side of each transfer is inventory.
Claims identify one-time rewards. Combat compares the final balance against a separate
fixed-damage scenario. The report includes the first deficit, minimum extra inventory,
changed routes, candidate table and inverse changes. The original file stays untouched.
To undo, pass the candidate table with changes set to the inverse array.

## Automated play and reproduction

~~~sh
ga production play play.json --trusted-package --out observed.json
ga production repro failure.json --trusted-package --out failure-report.json
~~~

To reproduce a discovered violation, review the exploration report first. The first two
commands below exit 5 when they detect the failure. The last should exit 0 after a repair.

~~~sh
ga production explore search.json --trusted-package --out trace.json
ga production repro trace.json --finding 0 --trusted-package --destination . --out failed.json
ga production repro trace.json --finding 0 --trusted-package --reference failed.json --repair ./fixed
~~~

Use the zero-based index in findings, which may differ from its attempt ordinal.
A range finding carries the original inclusive bounds on the final observation.
Other events use present:true to require the same keys in order while allowing changes
to their values. For a process incident this verifies successful completion and the
expected event shape only. Possible stalls require human review. The SDK accepts
`production('repro',trace.findings[i].repro,{trusted:true})`. The recorded build ID
must still match on replay. Use --repair for a different project or QA build.

An existing Godot 4 source project can use the bundled headless driver directly.

~~~json
{
  "build":{"root":"harness/cli/lib/project/harbor","engine":"godot"},
  "route":{
    "scene":"res://port.tscn","quality":"headless","stepMs":16.666666666666668,"seed":1,
    "inputs":[{"zone":"move","frames":240,"actions":["ui_up"],
      "observe":[{"node":"Player","property":"position:x","key":"x"}]}],
    "expected":[{"key":"x","value":14,"tolerance":0.25}]
  }
}
~~~

An action block holds the listed input actions for the requested physics ticks. Observe
scalar node properties relative to the scene root. This driver measures elapsed physics
tick intervals and static memory. It uses a fixed rate rounded to integer Hz. For project-specific
saves or extra telemetry, provide a reviewed executable adapter instead.

A build can specify `{"root":"dist","command":["Game","--automated"]}`. A relative
executable runs from the copied build root. An absolute executable is an external dependency.
The adapter reads JSON from the path in GA_PLAY_REQUEST with scene, inputs, stepMs, quality,
seed and optional save. It must apply the requested settings and inputs and print exactly
one line like this before exiting successfully.

~~~text
GA_OBSERVATION {"scene":"motion","consumed":1,"events":[{"key":"x","value":1}],"samples":[{"ms":3.2,"zone":"move"}],"save":{"version":1,"x":1}}
~~~

The host checks scene, input count and ordered events against the withheld expected array.
For repro add report (player text), attempts (default 2), and optionally minimize:true with
a passing control build. Reduction removes an input only if the control passes and the
same failure recurs twice. Without a recording the report stays unreproduced. Use a previous
failing report as reference when testing the same route on the same machine after repair.
Retain the original build and save. Reports contain local data and should be reviewed before sharing.

For a timed action route, add `"minimize":true, "minimizeFrames":true` with a passing
`control` build and at least two attempts on the same seed. After removing redundant
actions, the reducer shortens holds, including blocks with observations. It keeps
the observation bindings and tests at most 32 shorter durations across the route.
Each accepted duration must pass on the control and reproduce the original failure
twice. Inspect `frameTrials` for the tested frame counts and `reducedInputs` for
the result. Timing windows can be non-monotonic, so a shorter solution may exist.
With `--destination`, replay `minimal.json` separately from the original `replay.json`.

## Performance comparison and optimization

~~~sh
ga production profile pair.json --trusted-package --out timeline.json
ga production optimize alternatives.json --trusted-package --out selection.json
~~~

Supply baseline and candidate build objects and one route. Use warmup to discard initial
samples (default 1). The adapter returns samples with zone and elapsed ms, optionally cpuMs,
gpuMs and memoryBytes, plus top-level loadMs and boolean thermal or interference warnings.
Omitted measurements remain null. The profile reports raw events, distributions and correlated
zones for five alternating pairs. Each side uses the median of five p95 values. The default
warning requires at least four slower pairs and increases of both 10 percent and 2 ms.
Tune relative, absoluteMs, metric and budgetMs for the target device. For optimize, replace
candidate with candidates, an array of objects containing label and build. Selection requires
a measured improvement and passing gameplay checks. It does not overwrite the project.
Treat elapsed script timings separately from GPU or frame timings.

A short transition can stall even when the full route gets faster. Set optional
`zoneBudgets` on profile, optimize or tune requests to protect specific parts
of a route. For example, add this field to the request.

~~~json
{
  "zoneBudgets": [
    {"zone":"combat","stat":"p95","limitMs":16.67},
    {"zone":"transition","stat":"peak","limitMs":33.33}
  ]
}
~~~

Use a unique zone and statistic combination (`p95`, `p99` or `peak`). Each zone
must have samples after warmup in every run. For the selected timing metric, the
report lists five values per side, their medians and the number of candidate runs
over the limit in `zoneChecks`. A candidate median above any limit sets
`zoneOverBudget`, fails the profile and prevents selection. The whole-route
`overBudget` flag remains independent. A peak is the worst frame of each run,
so inspect the individual runs for intermittent stalls.

## Release rehearsal

~~~sh
ga production release release.json --trusted-package --out rehearsal.json
~~~

Supply previous and candidate builds, an existing destination directory outside both, and
three routes named first, upgrade and rollback. Specify saveVersions such as [1,2], languages
as a list, and rights as an array of asset, owner and license records. Both builds need a
command adapter returning a save object with an integer version. Upgrade and rollback use
the same separately preserved previous save. Each step extracts a fresh archive, verifies
file content and permissions, runs its checkpoints and records the output save. Tar and
gzip are required. macOS uses sandbox-exec to deny network access to the player. Set
offline:false on other hosts for a connected rehearsal. Connected runs and external
runtimes are marked partial. Language and rights entries are declarations for human review.
The install rehearsal does not sign or publish. For detached signatures use the separate matrix mode below.

Exit 5 indicates failed assertions or validation, 6 indicates an unreproduced report or a partial release rehearsal.
A passing rehearsal covers only the supplied routes, machine and build artifacts.

## Runtime adapters and automation

The [internal runtime adapter](../runtime/README.md) handles QA builds and player control.
Use a build spec with root and engine (godot, unity, unreal) for source projects, or
root alone for a directory containing ga-runtime.json. Supply explicit scenes.
Production uses the same input, observation, snapshot and quality contract as runtime.

- `ga production explore request.json --trusted-package` accepts build, route (scene, quality,
  stepMs), actions (strings), observe (bindings), frames per action, depth, limit and optional
  invariants such as `[{"key":"x","min":-5,"max":20}]`. It expands observed states breadth-first
  and reports attempted routes, trace failures, range violations and possible stalls. Precision
  sets numeric state bucketing. State coverage refers to the chosen observations only.
- For repro pass destination to retain report.json, replay.json, manifest.json, optional minimal.json
  and process incidents. Replays still need the pinned build. Keep the original input sequence.
  Removing an observation is not a valid reduction. A failed assertion returns exit 5.
- `ga production simulate grid.json` takes a balance table under table, a parameters list
  containing coordinate and candidate values, and optional targets with route, unit, min and max.
  By default it enumerates up to 4096 combinations, rejects intermediate deficits and unaffordable moves
  and selects a feasible solution with minimum total absolute change in minor units. This is
  deterministic scenario analysis. It does not infer player behavior.
- `ga production tune tuning.json --trusted-package --out tuning-result.json` takes a source
  baseline, one native binding, trial values and a profile route. For Godot use asset (scene),
  node and property. For Unity use asset, node, component and serialized property, omitting
  node and component for ScriptableObjects. For Unreal use a DataAsset path and property.
  A winning result includes the engine plan generated before profiling. Review it and extract
  the plan member to apply through the corresponding engine CLI. The default leaves the project untouched. See apply below.
  If all candidates fail, optimize returns failure. No measurable win returns partial.
- Release requires observed.loadedSave to match the previous save on upgrade and rollback.
  New saves must contain state beyond a version. A file-level incremental archive and deletion
  manifest are generated alongside both full archives. The patched install must match the
  full update before launch. Use gameplay checkpoints to check that restored progress matters.
  Select snapshot fields and saveVersion on all three routes when using built-in runtime probes.

For CI run the CLI with --json and --out pointing to a fresh artifact path, and propagate the exit
code. Keep 0 (success), 2 (request), 3 (missing capability or trust), 4 (conflict), 5 (failure),
6 (partial or inconclusive) and 7 (timeout) distinct. Archive the returned evidence folders.

## Goal-driven play and failure diagnosis

Use goals such as `[{"key":"x","min":10,"scale":2}]`. All goals must hold together.
Search prioritizes states by summed distance to the ranges divided by each positive scale.
stopOnGoal defaults to true. Coverage counts distinct quantized transitions, tested actions
and individual goal hits. A solution identifies the attempt containing a replayable route.
Reaching all goals separately may still leave the run partial. Invariants remain active.

Set continuous to true for a single live trajectory. The controller tries untested actions
then ranks them by average reduction in distance with a bonus for less-used actions.
The first action establishes the initial measurement. No branch rewinding occurs.
Use `await production('explore', request, {trusted:true})` in the SDK. Omit continuous
for the branching search over independent replays.

For intermittent reports supply seeds as an ordered list of 1 to 1000 signed 32-bit
integers to repro. Repeat seeds to isolate variability under the same inputs. A repair
must replay the entire baseline schedule in order, and may append more seeds. Reported
failure proportions include a descriptive 95% Wilson interval. For an intermittent
baseline, zero observed failures with overlapping intervals returns partial. Correlated
repeats cannot establish independent statistical confidence. Inspect the failure groups
and incident folders. Native logs are scanned for causes and stack lines, normalized
for changing addresses and grouped by signature. Keep raw logs for debugger analysis.
Minimization uses a single seed matching route.seed. Preserve the original schedule.

## Calibration and automatic tuning

For simulate, each parameter accepts either explicit values or inclusive integer min,
max and optional step. Set summary:true to stream up to ten million combinations.
counts reports evaluations, feasible results and overlapping failure counts. Only
the cheapest feasible edit and its inverse are retained. The optimizer is exact over
the supplied grid. It makes no assumptions about unlisted values or player populations.

Profile alternates AB and BA order across five pairs. Check timing coverage and regions.
CPU and GPU render statistics depend on the native API and may describe the last
completed render frame. Pressure names the larger p95 when the difference exceeds
20% and both series are complete. This is a diagnostic heuristic. Check scene costs
on the target device before attributing causality. Missing timing stays unknown.
Use display quality and a warmup for GPU measurement. Godot uses viewport timers,
Unity uses FrameTimingManager when supported and Unreal samples the active RHI.

Only set apply:true on a reviewed tune request intended to modify the source project.
The winning edit goes through the engine transaction and readback checks. A second
five-pair comparison runs against an untouched copy. A failed confirmation triggers
revert. Concurrent changes can prevent recovery, in which case the error includes the
change ID. Retain repair.change to revert a confirmed edit through the engine adapter.

## Build and device matrix

Use the existing production release operation with a matrix in place of a migration
request. This mode packages ordinary engine exports. Example for a local Mac and an
existing Godot Web preset:

~~~json
{
  "source":{"root":"./project","engine":"godot"},
  "destination":"./artifacts",
  "matrix":[
    {"id":"mac","platform":"darwin"},
    {"id":"browser","platform":"web","preset":"Browser"}
  ],
  "signing":false
}
~~~

Create destination outside the project. Run the same request on each trusted worker.
A row without device constraints or checks verifies build and archive round-trip only.
For device acceptance specify arch and optionally device (from machine.device), plus
checks containing first and continuation as in the [adapter](../runtime/README.md).
Set media:true to include captures. The worker runs those checks on a separate QA
build from the same project. The distribution archive excludes the QA driver.
A missing worker or outstanding device run returns partial. Reports record host identity.
No worker provisioning, remote execution, store upload or notarization is performed.

Godot exports via existing presets for darwin, win32, linux, android and web. Unity
and Unreal accept desktop targets darwin, linux and win32. Set crossBuild:true to
request a foreign desktop target on a host with the corresponding SDK and build
modules. Unity checks the active editor target. Unreal currently requires a host
with RunUAT.sh. Failed cross builds do not count as device checks.

For detached signatures provision an Ed25519 private PEM via GA_RELEASE_SIGNING_KEY
and an independently trusted public PEM via GA_RELEASE_VERIFY_KEY on a trusted
worker. Keep both files outside the project and artifact directories. Enable signing:true.
Each row signs manifest.json containing the archive digest, target, source digest and
host, then checks manifest.sig and build.tar.gz. To verify transferred output, import
verifyArchive from matrix.mjs and call verifyArchive(rowDirectory, trustedPublicKeyPath).
Compare the returned target and source digest with the intended release. macOS also
runs codesign verification and labels ad hoc signatures. Detached signatures do not
replace platform distribution certificates.

### Collect signed worker results

Give every worker the same releaseId, versioned project contents and target definitions.
Use a fresh releaseId for each candidate and signing:true on builders. Transfer successful
row directories containing build.tar.gz, manifest.json and manifest.sig to the collector.
Keep the verification key independent of these directories.

Run production release again with the original matrix and releaseId, plus a collect
object mapping each target ID to its local row directory. For example, use
`"collect":{"mac":"./incoming/mac","browser":"./incoming/browser"}`. This mode
only inspects project sources and signed results. It does not build, start a player
or require the signing key. It checks the archive bytes, engine, exact target settings,
release ID and current source digest. Device rows must also match host constraints
and contain signed QA step counts and media digests when requested. Missing rows
are partial. A supplied row with inconsistent evidence fails the matrix. Reports
describe the machine that signed each row and the separate collection host.
