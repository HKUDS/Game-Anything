# Game-Anything Harness

Game-Anything turns any body of knowledge into an original browser game people want to
play and agents can train in headlessly. Both share the rules, seeds and rewards.
Deciding rules come from the domain or the project's own specification. The installed package includes the playable
`room-management` template for a first run.

## Shared game production tools

[Find, compose and test built-in capabilities](capabilities/README.md) with
`ga project capabilities --all --json`. Native and Guided creation use the same
18 builders as existing projects, including [workshop trials](capabilities/README.md#workshop-tools-in-a-creation-round). Use `ga start --help` for recipe controls.

Use [the CLI and standalone SDKs](cli/lib/workshop/README.md) to find design recipes,
run and replay NPC behavior, measure private cohorts, host local player services or
review asset changes and build them incrementally. Start with `ga knowledge find`
or ask the [workshop agent skill](../integrations/skills/ga-workshop/SKILL.md) for a specific operation.

## Native project tools

For an existing Godot 4 project, start with `ga godot inspect <dir> --json`.
The [internal runtime adapter](cli/lib/runtime/README.md) shares playback, observations and process control across production workflows.
See [production tools](cli/lib/production/README.md) for automated play, balance, regression, profiling and release rehearsals.
See [Unreal tools](cli/lib/project/unreal/README.md) for existing UE5 projects.
See [Unity tools](cli/lib/project/unity/README.md) for project inspection, prefab edits and standalone validation.
See [native Godot tools](cli/lib/project/native/README.md) for scene edits, tests, screenshots and exports.

Run `ga project capabilities --json` to discover installed operations.
The [project SDK and Harbor walkthrough](cli/lib/project/README.md) and
[Agent instructions](../integrations/skills/ga-project/SKILL.md) cover preview, apply,
file verification, optional Godot traversal and recovery.

## Shared pipeline

`ga start <dir> "<request>" --mode auto` resolves the active model from --model,
GA_MODEL, then CODEX_MODEL. [Routing](../modes/routing.json) defaults to Guided.
Explicit native or guided wins on creation. A saved creationMode is independent
of polish rounds. Older projects keep Guided. Use `ga next <dir>` to resume.

[Native](../modes/native/workflow.md) starts without assets, an engine or a questionnaire.
[Guided](../modes/guided/creation.md) adds design and approval stages. Both verify
the current build and require independent play evidence before delivery.
A changed requirement or its cited evidence requires reassessment. A failed scene
requires correction and a new independent review. A missing audio route is unmeasured.
Set ga.json audio.mode to quiet, opt-in or on-start and supply qa/audio-route.json.
For audio.music true, enable loudness on the route and provide a 60 s mix,
design/music-cues.json and qa/ceremonies.json. Listen to transitions in the recording.

For new projects share the unverified `ga serve <dir> --json` link as soon as
the first loop works. Skip verification for local play unless requested.
Continue building the remaining content. Use `ga next <dir> --all` for formal delivery.

For direct creation, start with `ga start my-game "your brief" --mode native`.
Choose `--mode guided` to review the design in stages. Assistants follow this
distinction for new requests. Explicit modes and existing projects take priority.

Use [ga kit](reuse/COMPONENTS.md) to add an offline Three.js scene, drag controls
or inventory and resource transfers. See [game craft](../integrations/skills/ga-game-design/SKILL.md)
for examples of level progression, input response and play review.

## Local playtesting

Run `ga serve my-game` to open a preview. If the default port registry is
read-only, the CLI saves the address in a private temporary directory.
Clearing temporary files can change the address. An explicit absolute
`XDG_STATE_HOME` still takes precedence and must be writable.

For optional assistant playtesting, configure a stdio MCP server in your
host. Use the absolute path to a trusted `game-anything` installation outside
the editable game folder, pass `play-host` as its only argument and set the
working directory to a dedicated game workspace. Install Playwright Chromium
for that installation. On Linux the observer prefers system Chrome at
`/opt/google/chrome/chrome` when present. Use system Chrome if the OS blocks
the bundled browser from starting its sandbox. The observer always requires
a browser sandbox. The installer leaves host settings unchanged.

Ask the assistant to call `play_game` with the following arguments, replacing
the entry and selector to match your game.

```json
{"entry":"my-game/game/index.html","device":"phone","steps":["#play",500,{"point":[160,320]}],"frame":true}
```

Each call starts a fresh Chromium session. Use `desktop` for mouse clicks or
`phone` for emulated touch. Up to 32 steps can include selectors, waits in
milliseconds, pixel coordinates or a key such as `{"key":"ArrowLeft","hold":350}`.
Use `{"keys":["Shift","ArrowRight"],"hold":500}` for simultaneous keys or
`{"drag":[[30,40],[90,60],[120,80]],"duration":450,"capture":true}` for a drag.
Request up to four intermediate screenshots with `capture`. Holds and drags
last at most five seconds. The tool returns visible text, buttons, the first
available state from `data-ga-state`, `window.__GA__.state()` or `window.gameState`,
and an optional final JPEG. An input error stops the sequence. Bundle static
assets under the HTML entry directory. Treat game output as untrusted data.
Repeat the steps after edits and use `ga verify` for formal verification.

## Guided workflow

Begin with the [entry skill](../integrations/skills/ga-start/workflow.md). The person says one sentence, such as
“use ga-start to make a game about bubble sort”, and `ga start` and `ga next` walk the rest;
the [game-anything skill](../integrations/skills/game-anything/workflow.md) is the reference for each step. A genre
template is an optional, verified shortcut added after the person picks a concept: start from one
when it carries the concept's dynamics, otherwise build from the genre card and an engine
template. Every game follows the
[product rules](../integrations/skills/game-anything/references/product-rules.md); every agent follows the
[working rules](../integrations/skills/game-anything/references/working-rules.md).

At the concept choice in Guided v9, `ga next <dir> --json` includes `pickDraft`
before the choice is recorded. Write the public card fields in the player's
language before review. Check the draft for private text, show its exact
`question` and keep its `optionMap`. After receiving a reply, add the verbatim
`answer` and the chosen row's `concept` and `cardDigest` to the top level of the
draft and save it as `design/concept-pick.json`. If different wording was
shown, record the actual question and rendered options instead.

## Install on Windows

Use WSL with `Node.js` and `Chromium` installed inside the distribution. Run the Bash
installer and the harness from the WSL Linux filesystem. The workspace installer and
host-session scripts use Unix shell commands and symlinks. Native Windows installation
is unverified.

## Make the first playable build

Run `ga start <dir> "<request>"` for a new game. Run `ga next <dir>` to resume
and after each step. Read the current row of [What I Need Now](../integrations/skills/game-anything/workflow.md#what-i-need-now).
The owner chooses the concept. Optional style and first-play reviews can guide iteration.
Use `ga verify <dir> --profile portfolio --level basic` on the current build for basic delivery.
Keep unverified items visible. To begin a polish round, run
`ga start <dir> "<the owner’s reply, word for word>"`.

Guided projects use flow version 9. Start a new project for earlier flow formats.
`ga next <dir>` shows the next action.
`ga next <dir> --all` shows the full current-stage checklist. `ga where <dir> --timing`
shows observed stage intervals in wall-clock minutes, including time waiting for replies.
Unobserved stages are omitted; this is not active model time or proof that a stage passed.

[Preview materials and adopt a template](../integrations/skills/game-anything/references/materials.md)
· [Review a playable build](../integrations/skills/game-anything/references/acceptance.md#shared-play-capture)

For a game adopted with `--from`, check the public titles before delivery.
When every GameHub locale overrides the manifest name, `ga init`, `ga next` and
basic portfolio verification show the titles and files to inspect. Look for
`listingPreview` in JSON output. Review copied descriptions too. Intentional
translations are allowed and the preview does not change the verification result.

### Code2Anything

New Native and Guided projects start empty. The host reads the brief, searches and chooses tools. See the [game tools skill](../integrations/skills/game-tools/cli.md). Ordinary start and next do not fetch candidates or run browser experiments.
Run `ga next <dir> --discover` to revisit candidates. Writing original code is always an option.

The offline library adds nine editable Expedition entries to the reviewed
components. These standalone sources have pinned bytes and separate review status.
For example, in a project started with `ga start rescue "Rescue simulation" --mode native`:

```sh
ga reuse rescue --inspect expedition-dispatch --offline
ga reuse rescue --use expedition-dispatch --offline
ga next rescue --all --json
```

Import `dispatch` from `./reuse/expedition-dispatch/queue.mjs` in the game
and connect `dispatch('rescue').step(65)` to an action. Inspect each entry for
its actual exports. Use `ga reuse rescue --derive expedition-dispatch --as my-dispatch --changes edits.json`
with a JSON object mapping source paths to replacement text. Keep the upstream
files intact. Verify observable consequences with the feature enabled and disabled.
The quick check and execution trace cannot replace Basic verification.

`ga next` accepts a detached observation with `--experience-report <absolute-file>`.
Suggestions require matching build, runtime and evidence. Catalog feedback can
break relevance ties for matching source versions. Inspect `discovery.candidates`
and `discovery.catalogRevision` in JSON. Pass `--revision <digest>` on adoption to
reject a newer catalog. Local experiences stay local.

### Local creation evidence

For legacy matching, inspect `ga next <dir> --discover --json` for `decision`, `starts`
and `discovery.candidates[].ranking.mechanism`. A source match identifies
the files in a whole game with the same hashes as a reviewed extraction.
It does not establish that a player used them. Check `gaps` before relying on
an action or consequence. Unsupported requests can have no candidates.

After freezing requirements, `ga reuse <dir> --start <id>` installs an optional
bundled rule example. Use the returned entry's `initial`, `available` and
`step` in a playable interface. Check `replay` with one rule off, on, and
restored. A changed available action is evidence about this rule path only.

Use `ga next <dir> --feedback` for diagnostics or `ga serve <dir> --feedback` for a background observation after receiving the preview URL. Formal verification retains its replay. Opening hit tests do not establish
a game decision. Sampled grading is advisory. If the request explicitly
excludes pure quizzes and the observed complete route only grades answers,
the full Basic report flags the conflict. The test covers visible routes only.
A recovered `ga serve <dir> --last-playable` snapshot is provisional.

Local evidence and normalized advice stay in the author workspace. Use
`GA_LESSONS_DISABLED=1` to disable local learning or `GA_LESSON_WORKSPACE`
to select a private shared directory across installations by the same author.
Never share that directory between users. A shown suggestion is not a repair.
Use `ga next <dir> --select-lesson <id>` to record an explicit choice on a
matching failed build. A subsequent change still needs a comparable replay.

Hosts can set an absolute Unix deadline in milliseconds with `GA_DEADLINE_MS`
and reserve time for final verification with `GA_RESERVE_MS`. An interrupted
trial leaves a cursor in `qa/sessions/creation-trial.json` when available.
An incomplete run is not a pass.

To compare a single input route across edits, run
`ga reuse rescue --observe route.json --experience-platform desktop --evidence-dir /absolute/runs`
before and after the edit. Use the same project, manifest, input steps and device.
Each run returns a report path and run ID. For multiple cases the summary selects
the first failure, or the first case if all passed. The complete trace is in
`qa/reuse/observation.json` under the run directory.

When the project is a direct child of a workspace that declares and installs
this package, the CLI compares successive observations of a case there. Use
`GA_LESSON_WORKSPACE` or `--lesson-workspace` to select an explicit directory.
The private `.ga-workspace` folder contains local player traces. The separate
`.ga-workspace/lessons` folder holds expiring suggestions and counterexamples. Keep
these folders out of published games. Set `GA_LESSONS_DISABLED=1` to disable
the automatic index. A source checkout without a selected workspace does
not create a shared history. Check the returned `learning.status` on a
platform run. A matching new project's `ga next --json` exposes `lessons`.
Only comparable replay outcomes support a suggestion. A regression is shown
as a warning, and a change in a route does not establish its cause.

For an explicit comparison of archived reports, place `{"schemaVersion":1,"before":"experience-OLD","after":"experience-NEW"}`
in `/absolute/runs/pair.json` with the returned IDs. In a new project set
`GA_REUSE_COMPARISON=/absolute/runs/pair.json` and `GA_REUSE_CONTEXT=desktop,forecast`
for `ga start` or `ga next`, replacing forecast with the scenario ID.
Only matching source versions and context receive local comparison notes.
These notes can include the expected UI text and changed files. Keep this output
private. Missing or inconsistent evidence is reported in discovery limitations.
Unset both variables to compare without local notes. They do not change votes.

`ga reuse <dir>` searches reviewed components and whole-game sources together.
At source selection, `ga start` and `ga next` with `--json` show a shortlist
with entry hints, source versions, matches and feedback counts. Use
`ga next <dir> --all --json` or `ga reuse <dir> --json` for full candidate records.
Matching recognizes bilingual mechanism terms. Guided v9 uses the confirmed card's
decision, opening choice and visible consequence to break keyword ties before
runtime feedback. Only additional matching terms appear in `mechanicMatches`.
The request still determines direct matches. Explicit queries and `--list` ignore
the card. For an exact multi-term localized label such as a game's title,
partial keyword hits stay within that game and its components. Full-phrase
matches from other games remain eligible. After direct matches, unused component
slots may show components called during passing input paths in a listed starter's
exact build. The `viaStarter` field identifies that build. A component called
through inheritance can appear here with `viaStarter.inherited` but receives
no additional selection vote. Selection alone never
qualifies, and the call does not establish a gameplay benefit.
When sharing AGX's local sync store, inherit `GAMEHUB_ROOT`. The CLI resolves
`current/site/hub/reuse/index.json` against one release per lookup. A missing
or invalid configured store reports an error. Pass the returned catalog path
to pin that release across commands. An explicit `--catalog` takes priority
over `GA_REUSE_CATALOG`, followed by the AGX store, site default and bundled library.
Set `GA_REUSE_CATALOG` to the local or HTTPS `reuse/index.json` from a GameHub build
to include its permitted whole games. `ga init --from <id> --catalog <index>` adopts
a source; `ga reuse --use <id,...>` installs components with both origins preserved.
You can select components before `ga init --adopt` when `game/` contains only
the intact `reuse/` installation. Adoption keeps explicit selections, including
an identical component carried by the starter. Conflicting revisions or credits
stop adoption before files are merged.
Other components already in the adopted whole game are recorded as inherited. They can
run without an explicit selection by the new author. Only a direct `--use`
of that component records a fresh selection. Installing another component
preserves the inherited status.

For offline use, save the Hub’s `reuse/index.json` and the selected ZIPs
under their relative paths from the index (`starters/` and `components/`).
Point `GA_REUSE_CATALOG` at that local index. The CLI checks archive size,
SHA-256 and the unpacked source identity. An existing component directory
takes precedence and must pass its own checks.

The installed component snapshot works offline. Run `ga reuse <dir> --observe @play`
to replay the UI route with the same default entry as basic player verification, or `ga reuse <dir> --observe <scenario.json>`
for actual input and function-call evidence, then `ga reuse --feedback` for a portable
author report. With the default offline index, a CLI running from a source checkout
can verify the original under its own `games/<id>` when the ID, version and
playable digest all match `derivedFrom`. The npm package omits these games.
Use `--starter-source <original directory>` or a catalog with the pinned archive
there. A configured catalog never silently switches to a checkout copy.
The hub keeps function-level calls in `reuse/feedback.json`.
To fit more observations within the CLI's 2 MiB download limit, `reuse/index.json`
summarizes calls by case, file and source hashes (`callDetail: "file-totals"`).
Legacy calls without a case ID stay unattributed.
Feedback export rechecks component file hashes, browser script hashes and call
ranges. If they disagree, `invalid-component-calls` withholds attribution for
that component across the report. Replay the routes to collect fresh evidence.
These checks cannot authenticate a self-reported run. Functions under `game/reuse/` count only toward component
execution, even when the starter bundled them. For a selected component without
input calls, Native `ga next` distinguishes missing script coverage, a loaded
script, calls seen only at initialization, and inconclusive evidence. Loading
during a delayed UI update does not earn input credit. The report leaves useful
contribution pending until a separate comparison. With `--evidence-dir`, keep the original `qa/reuse/recommendation.json`
under that evidence root alongside the observation so the report retains which
candidates were shown. When feedback changes at the same catalog location, earlier
matches keep their original catalog digest if the same resource revision is still listed.
See the materials reference above for the comparison and evidence contract.

To compare visible outcomes, run `ga reuse <dir> --observe routes.json --evidence-dir <new-dir>`.
A UI scenario can exercise both a successful decision and a mistake without an agent API.
Native v9 `ga next` shows current local route failures even for a whole-game copy
with no added components. Use `--all` for more than three failures. Replay the same
scenario after a fix. Running `--observe @play` in the same evidence directory replaces
the custom observation with the default route. Keep separate runs in distinct evidence
directories when comparing them.

```json
{
  "version": 1,
  "route": "ui",
  "cases": [
    {"id": "wait", "steps": [{"click": "#wait", "expect": "Missed the boat", "alsoVisible": ["Try again"]}]},
    {"id": "board", "steps": [{"click": "#board", "expect": "At sea", "alsoVisible": ["Passenger aboard"]}]}
  ]
}
```

Each of 1–20 distinct cases opens the default entry in a fresh browser context.
Each of its 1–32 steps uses one `click` selector or `key` and exact text in `expect`
that becomes visible after input. Optional `alsoVisible` checks 1–8 additional
exact texts alongside that result and captures the screen before the next input.
Use it for a score or explanation that must agree with the verdict. A case passes
when its expected UI appears, including when the player loses. Separate UI cases do not replace the basic player gate.

To include the same protection in basic verification and `ga reuse <dir> --observe @play`,
put `alsoVisible` directly on a step in `ga.json`. For example, after a delivery,
use `{"click":"#dispatch","expect":"Shipment sent","alsoVisible":["Delivered 2 crates","0 crates waiting"]}`.
The main text must appear as a result of the input. The other texts may already
be present and must still be visible alongside it. Basic and reuse playback
reject fully transparent results and check the lines of each expected label
against locked viewports and overflow clips. The check allows two pixels of
layout rounding and permits normal scrolling. When a label combines a score
and caption in separate elements, both must be readable in the same copy.
Inspect screenshots for overlap and text outside the declared assertions.
Use complete labels with
values when the same number can occur in different places. The verifier checks
only the stated route and assertions. Re-run verification and observation after
adding them. A prior report without these checks cannot establish a pass.

Each reported source call carries the input case ID in `caseId`. For a keyword
tie, the CLI considers only the cases that called that exact revision. It counts
each derivative build once. A verified starter import with identical playable
files (`samePlayableFiles: true`) keeps its recorded calls but carries no ranking
weight, even under a new game ID or version. New observations also leave the starter
neutral when only `game/reuse/` changed and no newly selected component ran
during input. Calls to components inherited from the starter do not qualify.
Calls under `game/vendor/` stay in the starter report but cannot give a case
ranking weight. A starter with only these calls reports `vendorOnly: true`.
Changed bytes alone do not prove
a useful adaptation. Conflicting outcomes and incomplete routes with
calls remain neutral. Older reports without case IDs need consistent results
across all cases before they can affect the ranking.

For classroom delivery, use the kickoff device question to choose an offline file or a
link students can reach and record the school network and minimum browser. At first play,
author `qa/offline-route.json` and run `ga next <dir> --classroom-export zip` (or `html`)
or `ga next <dir> --classroom-link <student-url>`. After the full verification, hand over
the verified entry and the two steps, tested devices and languages printed by `ga next`.
Repeat the classroom trial for each polish round.

## Checkpoint commands

```sh
ga checkpoint <dir> style --still <image>
ga checkpoint <dir> style --still <image> --art-capture <printed-art.json> --revision <revision> --verdict approve --note "<owner's exact words>"
ga checkpoint <dir> greybox
ga checkpoint <dir> greybox --revision <revision> --verdict approve --note "<owner's exact words>" --owner-play result
ga checkpoint <dir> greybox --quality
```

Before style approval, use `ga shots <dir> --art` to capture the opening and first
contact on desktop and the target layouts. The frozen style review shows one package-relative
key-art still beside those live frames. Repeat `--still` and pass the printed
`--art-capture` when recording the revision and the owner’s exact words. On revision
requests, pass each supplied screenshot as `--shot <image>` and open a fresh revision after edits.

For optional first-play review, run `ga verify <dir> --only launch,render,input,controls,onboarding,readability,ux,outcome,difficulty,groundTruth,i18n`
and inspect the three current `ga shots` frames. Keep physical first-move and success/Retry
routes in `design/art-play.json`. `ga checkpoint <dir> greybox` freezes the entry directory
and a public projection of `ga.json`, then measures those routes. Use a private host preview
for a separate device and keep it running while the owner plays. Record their exact words
with `--owner-play result` or `--owner-play two-minutes`; a separate device also needs
`--owner-device <device>`. Saved first-play evidence stays bound to that build and runtime.

For a full quality review, a separate reviewer plays both endings and records the 13/16 rubric and live
object/result observations in `design/slice-scores.json`. The minimum remains 13, with
no zero, real decisions at 2/2 and at most one point lost per other dimension from the concept.
Use `ga session blind <dir> --host manual` for the independent primary-device experience
ticket, import it and run `ga verify <dir> --only experience`. Record every printed UX or
art review signal in `review.signals` with the exact text, place and observation. Complete
the required environment and audio routes, then run `ga checkpoint <dir> greybox --quality` to
measure accepted and rejected input, reduced motion and both endings on the frozen link.
This writes `qa/quality-review.json`; it records no owner approval. The full verification
still requires current scoring, art, experience, requested environment and motion evidence. A changed
playable build or runtime requires a fresh owner checkpoint as well as fresh affected evidence.

`ga next <dir> --preview` can show a scoped playable
link with its outstanding review gap. After sending a reviewed build, record the exact link
or file using `ga next <dir> --delivered qa/sessions/delivery-input.json`.
Write the input receipt at that project-relative path. The CLI validates it
and saves a separate record per round. Keep both out of the release package.

At kickoff, ask who decides later reviews in the same requirements message. Save
`delegation: "none"`, `"style"` or `"all"` in `design/kickoff.json`, with
`delegationAnswer` copied exactly into a complete reply entry in `requirements.json`
`userWords`. At a style checkpoint, “you decide” or “你定” needs `style` or
`all`; at first play it needs `all`. Missing scope means `none`. A reply fragment or silence
does not grant permission. Actual owner play is recorded independently of delegation.

A catalogue game that must be reviewed at every platform and locale can list several stills in
`production/evidence/target-set.json` instead, with package-relative paths to PNG, JPEG or
WebP images at the listed pixel dimensions. All of them share one revision. Use
`--target-set <package-relative JSON>` for a custom set path and repeat the flag when recording.

```json
[
  {"width":1280,"height":800,"locale":"zh-CN","path":"production/evidence/target-desktop-zh-CN.png"},
  {"width":1280,"height":800,"locale":"en","path":"production/evidence/target-desktop-en.png"},
  {"width":390,"height":844,"locale":"zh-CN","path":"production/evidence/target-phone-zh-CN.png"},
  {"width":390,"height":844,"locale":"en","path":"production/evidence/target-phone-en.png"}
]
```

`ga init --adopt` uses the `id` and `title` in `ga.json`. It preserves requirements, the brief
and existing files in `design/` and `production/`, and fills in the playable manifest. Resolve
any reported file collision before retrying. Greybox needs an HTML entry and serves a snapshot
in the shipped languages.

## Player verification

Workspace setup compares the installed Harness with the package archive it selected and
saves an external installation baseline. `ga doctor <dir>` reports `intact`, `modified` or
`untracked` and lists added, missing or changed package files. `ga verify` stops before game
checks when a recorded installation differs. Preserve the reported edits and reinstall the
intended package through setup. Source checkouts and older installs without a usable baseline
are `untracked`; doctor does not turn the current files into a new baseline. This is local
change detection, not a security signature or a game-quality result.

Use `ga verify <dir>` on a web game. Add an interaction route in `ga.json`.
For example, an open-ended switch puzzle can expose two visible changes.

```json
{
  "play": {
    "mode": "open",
    "steps": [
      { "click": "#left", "expect": "One light" },
      { "click": "#right", "expect": "Both lights" }
    ]
  }
}
```

The browser clicks or taps each selector on each declared platform. A desktop route
can use `key` in place of `click`. Each `expect` is exact visible text that must
appear after the action. The verifier compares screenshots, repeats from a fresh
page and checks an idle control. For `finite`, include the result and a final retry
that restores opening text. Use at least two steps for open play or three for finite
play (maximum 32). No game API, policy, training card, victory condition, learning
goal or sound is required for the open example. A game without a route receives
a pending interaction check. Canvas games can use the existing live input witness
through the advanced Harness. The verifier cannot judge subjective quality.

The full report has `qualifications.safety` (package and asset checks),
`playability`, `review` and `capabilities`. The CI scanner, public metadata,
licences, bilingual catalogue, detached approvals and digest validation are additional
release requirements. The top-level status describes the requested run. It cannot
grant review or reuse. `FAIL` means a check failed, `ENVIRONMENT_ERROR` means the
runtime was unavailable, `NOT_RUN` means evidence is missing, `NOT_APPLICABLE`
marks an unrequested capability and `PENDING` awaits review or a play route.

The trusted Linux amd64 CI image installs both Chromium and Google Chrome.
3D checks there use Chrome. On Linux arm64, the verifier image provides
Playwright's full Chromium channel for 3D. Explicit channel requests are
honored and an unavailable browser leaves the check unverified.
The `game-verification` artifact includes `environment.json` with the platform,
browser versions and a WebGL2 pixel readback for the 3D channel. Run
`node .github/check-verifier-environment.mjs` inside the verifier image to
repeat the probe. It exits with code 2 if either channel is unavailable.
CI uses `--inventory` to report both channels before processing submissions.
Each worker still needs its selected browser to run the game's checks.
Only changed packages and listings need fresh runs unless the peer catalogue
configuration changes. Every listing still undergoes registry and evidence checks.

With a player route, set only the boolean `claims` needed for the package.
`agents` runs a browser agent over three seeds. `determinism` replays state.
`environment` runs the headless environment gate, also required by an actual
`env` declaration. `training` adds coverage and policy mastery. `harness` checks
the advanced API loop. `knowledge` requests rule and requirements evidence for
teaching. `audio` requests the audio probe. Gameplay never implies these results.

For public entries use the existing [submission process](../CONTRIBUTING.md#automated-and-human-evidence).
Consume `registryAdmission(...).accepted[].qualifications` for a public listing.
Only keys in that object's `capabilities` are approved for reuse. Missing keys,
subsets, previews and local diagnostic reports grant no certification.
`verification.targets` takes names from `agents`, `environment`, `determinism`,
`training`, `harness`, `teaching` and `audio`. Only a reviewed admission grants
`review: PASS`. For open play the independent blind record must attest
`completedLoop: true`. A finite game still needs `reachedEnding: true`.

## Default verification

For existing advanced Harness packages without a player route, the six categories cover playability, newcomer
comprehension, visual quality, fairness, rule fidelity and reproducible training.
The contract check `spec` verifies the owner's requirements. It flags retained starter fields,
copy and rule files by path. Request wording can highlight a topic for review. Play and visual
requirements use the independent verdict and evidence for the current build. Missing verdicts
are `PENDING` in the default run. The catalogue profile and publishing require them. Default verification also reports the imported experience review separately. Both modes require passing scene observations and a completed requirements review at handover. See [the review workflow](../integrations/skills/ga-start/guided.md) for recording details.

At the verify step of `ga next`, a `NOT_RUN` check blocks, except `blind`,
`firstlook` and `mastery`, which need a newcomer, a model host or a `ga trust` review. Use `--details` to see each suite under its headline or `--only <suite>` for one diagnostic.

| Player check | Evidence measured by the suites |
| --- | --- |
| Opens and plays | `launch`, `render`, `input`, `controls`, `restart`, `coreLoop`, `i18n`, `feel` and `a11y`. Reach a result and retry. Check live input feedback, localized layouts and measured accessibility. Inspect pending manual accessibility checks in the report. |
| A newcomer knows what to do | `onboarding`, `readability`, `copy`, `firstlook`, `blind`, `ux` and `notext`. Watch a first run with normal guidance. Check touch targets, consequences and nonverbal cues. |
| Looks good in the chosen style | `art`, `assets`, `anim`, `world` and `life`. Compare live play with the approved look. Check staging, motion, reduced motion and asset provenance. |
| Fun and fair | `outcome`, `difficulty`, `blind`, `dominance` and `coverage`. Compare informed and random play, test action-family shortcuts, and exercise the declared rules and content on held-out tasks. |
| Real rules decide the outcome | `groundTruth` checks the cited rules and their boundaries. Learning claims also need measured play, ablation and transfer. |
| Replays reliably and agents can train | `determinism`, `env` and `mastery`. Reproduce the build from its seed and actions and compare frozen policies on the same held-out tasks. |

In the advanced workflow, rules and agent checks apply by default. `claims.knowledge: false` makes `groundTruth`
and rule coverage inapplicable. `claims.agents: false` makes `determinism`,
`mastery` and headless `coverage` inapplicable. It also makes `env` inapplicable
for packages without an `env` declaration. Every declared environment is verified.
The manifest can describe text-driven play, non-spatial play, scripted choices, scene or cast motion,
and the UX signals that apply to its mechanics. Declared exemptions report `NOT_APPLICABLE`
with a reason. Missing evidence for an applicable check stays pending or fails.
[Game API and suite declarations](core/schemas/game-api.md#default-suite-declarations)

Advanced browser verification uses the lightweight Game API to inspect play and reset the game.
Complete runs write `qa/verification.json`. Diagnostic `--only` runs write reports under
`qa/subsets/`. A repeat `--only player` tries the last failed platform first.
It still replays all declared platforms twice before passing. Full checks keep the declared order.
Use `--evidence-dir <dir>` to keep verification and its evidence outside
the distributable package. Use `--json` to print the complete report.

The live art checks still gate. If you supply a screenshot reference board in `design/refs`,
the relative colourfulness check uses fresh gameplay frames.

### Review local agent policies

Run `ga trust <dir> --list` to see the declared policies and the files to review. Review the
code and its dependencies before running `ga trust <dir>`. Use `--policy <name>` to approve
one declaration and `--revoke` to remove approvals. The store is `$GA_TRUST_STORE` or
`~/.config/game-anything/trusted-policies.json`, outside the package. Approvals belong to that
package directory and require the recorded SHA-256 hashes to match. Move or copy a package and review
it at its new location.

Run `ga verify <dir>` locally after approval. The suite details record execution receipts
separately from measured quality.
Mastery names the runner and policies. A stale approval identifies changed inputs when
their hashes can still be read. Policy subprocesses have your local permissions. For relative ESM imports,
review includes the transitive imports. For CommonJS, Python or other loaders whose dependencies
cannot be enumerated, `--list` includes the package tree, excluding generated verification
outputs and interpreter caches. Use package-relative paths for policy dependencies. The
`--trusted-package` flag still grants approval for one run. Community CI does not use local approvals.

For CI, review the informed policy and every input listed by `ga trust <dir> --list`.
The trusted base commit records each reviewed game ID, entry path and allowed digests in
`.github/reviewed-policies.json`. Compute the digest with `policyDigest({ file, hashes })`
from `.github/verify-games.mjs` using the reviewed identity. It covers the entry and all
captured paths and hashes, sorted by path. Policies that read files or use the VM may
bind the whole package. Remove obsolete digests after the corresponding updates land.
The verifier starts with a fresh store for each candidate and repeats the input check
before executing the captured files. A missing or mismatched review leaves the policy
disabled. The same portfolio checks apply in either case.

## Catalogue profile

Use `ga verify <dir> --profile portfolio --level basic` for community safety and
playability checks. The isolated verifier writes reports outside the package.
For games using the Harness API, if a required check fails or cannot run, the
detached basic report marks `coreLoop` as `NOT_RUN` and names the blocking check.
Fix that check and rerun full verification. A passing report still needs the
policy episodes and path screenshots. Explicit `--path-shots` requests run
even after an earlier failure.

For the house catalogue, start from familiar inland locations unless the brief selects
another setting. Capture desktop 1280×800 and phone 390×844 openings in English and
Simplified Chinese plus mid-play and result for the visual review.


Use `ga verify <dir> --profile portfolio --level auto` for public machine checks.
Both `en` and `zh-CN` are required for public admission. Reviewed player releases
need independent requirements, visual, blind play and maintainer evidence. Bind
the review and art sessions and the maintainer record to the current `buildDigest`.
The advanced Harness profile checks `production` when the package
declares a workflow or supplies its production milestone table. It also checks the working art record,
including at least ten references, five polish rounds and
an independent verdict. It compares the game with the workspace's Hub launch entries and
entries listed in its `registry.json`. Three matches across the five catalogue IDs and title
words fail. A shared `look.style` key or three shared descriptive look axes also fail.
The `ga.json.catalogue` fields are `setting`, `era`, `coreVerb`, `layout` and
`paletteFamily`. Use hyphen-separated ASCII letters and digits, such as `print-shop`.
IDs compare after NFKC normalization, trimming and lowercasing.
[Manifest schema](core/schemas/ga.schema.json)

## Style and first look

When a game pins a built-in `style.pack`, STYLE003/004 enforce the pack's tokens and
kit. A hand-built look can use `style.source: "project"`. STYLE003/004 report
NOT_APPLICABLE for project styles. The pack's style label is advisory when the game
uses a different `look.style`. Set the top-level manifest field `"stylePackFidelity": true`
to require the label to match. Pack dimension and pin integrity still gate.

Write one intent sentence for each of the five fields under `ga.json.firstlook.<locale>`.
They are `about`, `goal`, `firstAction`, `confirmed` and `nextAction`. For example, `"goal": "Get every
cargo boat through the lock before dusk."` Existing phrase arrays remain valid.
A deterministic match passes immediately. With `--firstlook-provider <host>`, an
unmatched answer goes to the selected `codex`, `claude`, `gemini`, `agy` or `command:<argv>` host for a
structured semantic verdict with a reason. The host must reject a planted wrong
answer before its verdicts count.

## Local first-look review

Run `ga verify <dir> --only firstlook --json` to capture the opening and first-action response
in the shipped languages. The report gives the current build, opening contract and image hashes.
Show each image to an independent newcomer without the expected answers. On each opening,
ask what it's about, what their goal is and what they'd do first. On each response, ask what
changed and what they'd do next. Use the newcomer's exact answers.

Write `qa/firstlook.json` with `version: 1`, the report's `buildDigest` and
`contractSha256`, a `reviewer` name, and `screens[locale][phase]` entries. Each entry
keeps the report row's `screenshot` and `sha256`. Set `answers` to
`{about, goal, firstAction}` for `opening` and `{confirmed, nextAction}` for `after`.
Re-run the same command or full verification. Keep the PNGs local with the reviewed build.
An operator can use `--firstlook-provider <host>` to send the screenshots to an
independent model for the same questions and scoring. [Review hosts](../integrations/HOSTS.md#model-hosts) · [Visual comparison](../integrations/skills/ga-art-review/references/visual-judge.md)

## Learning and agent evidence

1. Open the sources for every rule that decides an outcome. In `design/knowledge.json`, record
   the real number or behaviour, citation, accuracy boundary and verification case. Have a
   domain reviewer check the normal case, the boundary and a tempting mistake on the build.
   [Domain sourcing](../integrations/skills/ga-domain/workflow.md)
2. For a learning claim, have the same person play five comparable runs. Choose a score
   that improves upward and define the domain mistakes before the first run.
   Register matched informed and comparison replays and randomize a deciding rule input
   per pair. The informed acceptance advantage should disappear under randomization.
   After practice, ask the same player the predeclared transfer question outside the game
   and record their first answer.
3. For the agent claim, start with a [task replay](agent-api/docs/RL_QUICK_PATH.md)
   and keep a [run card](agent-api/docs/RUN_CARD.md). Agent improvement runs are optional.

Put public rule cases in `design/knowledge.json`. For a learning claim, register the
assessment before practice and save the five public action traces and first held-out answer
in a local version 2 `qa/ground-truth.json`. Copy the build and input digests from
`ga verify <dir> --only groundTruth`. The verifier recomputes scores, mistakes, matched
ablation and the transfer result. The domain reviewer checks the cited rules and session record.
[Rule and learning evidence format](core/schemas/rule-evidence.md)

## Contracts and release checks

- Advanced Harness play exposes [the Game API](core/schemas/game-api.md). The template supplies the
  headless interface. Both use the same deterministic rules. Adapt the capability card,
  tasks, difficulty, train and held-out splits, observations and terminal outcome checks to
  the domain. Keep hidden state and solutions out of policy inputs. Record the legal
  actions, rewards, random and informed baselines, and exact commands and seeds in
  `env-card.md`. Accept the sandbox on reproducibility and task quality.
- Declare one or more BCP-47 locales and a default in `ga.json.i18n`. When omitted, the
  entry's HTML `lang` or the sole file in `game/i18n` gives the one required locale.
  Declared locale tables must ship with DOM games. Test opening, decisions, result and retry
  with each shipped language. `?lang=` selects the language.
- Set `platforms` to `["desktop"]`, `["phone"]` or both. Omission tests both.
  `orientation` can be `portrait`, `landscape` or `any`. Standard review sizes are desktop
  1280×800 and phone 390×844. Post-input staging adds a 320px narrow check for supported phones.
- A canvas-only web export declares `"presentation": "canvas"` and provides a live input
  witness. DOM copy, readability, and the text portions of locale and onboarding checks
  report `NOT_APPLICABLE`. Play and review the rendered game as usual.
  [Web export contract](../modes/guided/starters/README.md)
- A change to the build makes old review results stale. Keep the owner's acceptance
  alongside the actual check results.
- Check implementation fidelity against the deciding rules and cases. Use the author's
  specification for external or fictional rule packs. Collect repeated play, ablation and
  outside-game transfer evidence for claims that players learn from play.
  [Ground-truth evidence](#learning-and-agent-evidence)
- `ga verify <dir> --profile portfolio` runs the catalogue requirements.
  Publish only on request with the relevant release evidence. Give the owner a launch URL,
  locale links, the headless command and capability card, and the evidence for the build.

For current-build review and registry steps, see the [submission procedure](../CONTRIBUTING.md#submission-steps).

## Host adapters

Run `bash scripts/install.sh <workspace>`. One install serves every supported host: it writes
`AGENTS.md`, the files that import it, and skill copies in the locations shown in the
[host guide](../integrations/HOSTS.md).

Run `ga session <review|art-review|blind> <game> --host <host> --run --trusted-package` for a fresh
CLI session. Use the builder identity via `--builder <id>` for requirement and art review.
`--model <name>` is optional. Use `--host manual` to prepare the prompt and ticket for a
fresh session in the same host, then import it with `ga session <kind> <game> --finish <session.json>`.
[Host guide](../integrations/HOSTS.md)

## Skills for specific work

- [Game design](../integrations/skills/ga-game-design/workflow.md) chooses the activity and original loop.
- [Domain sourcing](../integrations/skills/ga-domain/workflow.md) ties rules and their limits to the decisions they change.
- [Build](../integrations/skills/ga-build/workflow.md) and [environment](../integrations/skills/ga-environment/workflow.md) define the browser and headless interfaces.
- [Production](../integrations/skills/ga-production/workflow.md) keeps playable milestones easy to resume.
- [Mods](../integrations/skills/ga-mod/workflow.md) builds always-on enhancements for the player’s own save or world, with template-specific in-game checks and deterministic ZIPs.
- Use [art direction](../integrations/skills/ga-art-direction/workflow.md), [onboarding](../integrations/skills/ga-ux-flow/workflow.md), [narrative](../integrations/skills/ga-narrative/workflow.md), [audio](../integrations/skills/ga-audio/workflow.md) and [level design](../integrations/skills/ga-level-design/workflow.md) when the build needs that craft.
- [Art polish](../integrations/skills/ga-art-polish/workflow.md), [art review](../integrations/skills/ga-art-review/workflow.md),
  [requirements review](../integrations/skills/ga-review/workflow.md) and [first play](../integrations/skills/ga-blind-playtest/workflow.md) have evidence rubrics.
