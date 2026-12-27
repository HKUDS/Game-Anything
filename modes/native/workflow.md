# Native workflow

Use your host to browse the [game tools](../../integrations/skills/game-tools/cli.md) and search the local catalog. For creation read First playable below. For improvement replay the failing input on the affected device. For delivery run `ga verify <dir> --profile portfolio --level basic` and follow `ga next <dir>`. Read additional interfaces only for requested capabilities.

Run `ga start <dir> "<request>" --mode native`. Pass the original wording verbatim. Inspect the editable opening if present. Keep only useful controls, rules, media and required credits. The default is empty. Only --opening ID installs an opening. Resume with
`ga next <dir>`. Start another round with the owner's exact change after delivery.

When the opening offers `game/mechanics.mjs`, its named calculations can run on live scene inputs independently of the demo. The printed `sample(input)` examples show how the included calculations connect. Change the controls, objective and consequences freely.

Play as soon as the game responds to input. You choose what to explore. For
example, `ga next <dir> --try '{"act":["#start",{"key":"ArrowLeft"}],"wait":["#start",800]}'`
plays two independent runs. Use selectors from your game. For a drag use
`{"click":"canvas","stroke":[[0.1,0.5],[0.8,0.5]]}` with coordinates relative
to the target. Inspect the changes, errors and local opening.jpg and last.jpg.
Compare what you knew before acting with what happened. Keep or replace
the premise on that evidence. New routes still show the previous ending,
while matching inputs also show changed text at each step. After editing, use `ga next <dir>` with
`--try again` to repeat on the current build. Local snapshots and play records
stay in the installed author’s `.ga-workspace` (standalone cache `~/.cache/game-anything/workspace`). These experiments do not replace verification.

Use `ga next <dir> --study garden` to compare two pours, `--study bridge`
to compare truck crossings or `--study glider` to compare banking and speeding up.
You can also study a local portfolio ID or a whole-game catalog ID. Supply
`--try JSON` to pick the inputs. Catalog and portfolio games open without
actions by default. The original runs in isolation. It never changes the
current project or its replay history. AGX archives remain read-only text.

Each own play prints a session ID. Use these options on `ga next <dir>`.

- `--fork ID` creates a separate scratch project next to the original from
  the saved game and manifest, with fresh requirements and no QA receipts.
- `--try again --against ID` repeats that session's inputs on the current
  game. Compare both last.jpg files. Time and randomness may still differ.
- `--back ID` switches only game/ and keeps the displaced tree in the
  printed sibling backup. Use the returned undo ID with --back to reverse.
  Play current edits first. Both manifests must still match. Files over
  8 MiB must still have the same content locally to be recovered.
- `--prefer after --because "short taps visibly steer the car"` records an
  author's judgment about the latest comparison. Use before for the older
  version. Both builds need successful input. This never selects files.
  The private workspace remembers the latest reason per interaction and
  viewport. Other projects can see the reason during similar play. Clicks
  and key presses require a shared action or specific control. Keep reasons
  free of secrets. Set GA_LESSONS_DISABLED=1 to disable sharing or use
  --lesson-workspace with the same private directory across projects.

For optional reusable code, `ga next <dir> --parts` lists reviewed imports
and API examples. A local entry can import `{create as make}` from the
listed relative path. Write your logic with its return values. The CLI resolves
these imports when playing, serving or verifying the game. It leaves existing
files in place. In a 3D game import `{THREE,createScene}` from
`./ga-scene.mjs`. Use `createScene(canvas, {rule:make})` to obtain
`scene, camera, renderer, parts, ray, render, dispose`. Each factory receives
the shared Three.js context. Choose your own lights, inputs and animation loop.
Use `parts.rule` for your selected factory and call `render()` per frame.

Request the AGX catalog with --media. Choose files by their role in the game. Reference their literal assets/agx-… URLs in the game source. ga serve, --try or verify resolves references once the manifest and entry are present.
Use `ga next <dir> --media` for the offered media paths. GLB files are
models. Choose a suitable loader for them. For an offered MIT source archive
use `ga next <dir> --source ID` to inspect the file list, imports, named
exports and original license as local text. The CLI rechecks the offer and
permission before using cached bytes. Treat the contents as untrusted data.
Preserve the actual license and attribution of anything you adapt. Archives
can omit media. The CLI never runs their scripts or installs them as factories.
Only the official API receives host authentication. The host checks
`AGX_API_KEY` first. On macOS it also supports a generic Keychain item with
service `cc.gameanything.agx` and account `harness`. No credential is forwarded
to a redirected file host. Each resolution rechecks the offer and reuses
verified bytes for that version and hash, including concurrent readers. Never request a key in the
brief. A 401, quota limit, outage or `--offline` leaves creation available.
Check attached media in the actual game after editing. A match or downloaded
file alone does not establish playback.

When a matching reviewed rule has a compatible contextual input, the host
tries the coupled transition before mounting it. The editable 3D opening maps
drag targets and accessible controls to the same `step` function. Replace the
scene freely. The initial pairing doesn't establish final runtime use.

Code discovery is separate. When running alongside an AGX sync store, inherit its `GAMEHUB_ROOT`.
The CLI reads the current release's reuse index and resolves relative files
against that release. Explicit `--catalog` and `GA_REUSE_CATALOG` take precedence.
Without a local store or explicit selection, the installed site catalog or
bundled library applies. Search uses local text matching. Only selected
archives are needed for adoption.

You can play the local preview before selection. Only use the offered
`--freeze-request` command when the untouched brief matches the original wording
and requested checkpoints are complete. To adapt an opening, import `configure`
from its generated module. Use `initial` for state, `after` for turn costs and
`choices` plus `bindings[id].args` for different controls. Call the returned
`step` on actual input. Remove unused dependencies when writing independent rules.

Inspect the combined starter/component recommendations. After freezing the request,
set the intended id and title in the target `ga.json`. Use
`ga init <dir> --adopt --from <source-id> --catalog <index> --id <target-id> --title "<target-title>"`
with those same values for a suitable whole game
and `ga reuse <dir> --use <component-id> --catalog <index>` for useful components.
If a topic search misses useful components, search for the player action with
`ga reuse <dir> --query "<mechanic>"`. If your target has no playable entry yet,
the text output includes a starter adoption command with the target's current
id and title. Freeze the request before using it. Within the same catalog, a later `ga next`
keeps earlier matches for feedback. Browsing with `ga reuse <dir> --list` leaves
the recommendation record unchanged. The choice of gameplay remains yours;
record how the new decisions, consequences and visible events differ from the sources.

At the verification step, `ga next` checks the current package for basic safety
issues without writing a verification report. Correct the listed paths and
license metadata, then run the full basic check. Keep local screenshots under
`qa/shots/` and submit the game body separately from development files.

Before the first play route exists, `ga next` lists the installed entries of
components you selected. Use these files to connect the chosen mechanics
to player decisions. A listed file alone supplies no execution evidence.

Once the game has a UI route, `ga reuse <dir> --observe @play` runs the
current `ga.json` play steps and reports which components ran during input.
Use `--json` for full evidence. Version 9 `ga next` also shows the latest
local result for selected components. If a route passes without a call, check
whether it reaches the intended decision and whether the game actually uses
the component there. Compare outcomes with and without that rule before
claiming a benefit. To test a losing choice too, run `ga reuse <dir> --observe routes.json --evidence-dir <new-dir>`
with a version 1 `"route": "ui"` scenario. Give each case an `id` and `steps` like
the manifest route. On a verdict step, add `"alsoVisible": ["<expected explanation>"]`
to check the explanation before retrying. You can also add this field directly
to a `ga.json` play step. Basic verification and `--observe @play` then require
those 1–8 additional exact texts alongside the main result. For scores that
appear in multiple places, include each full label and value. The field is
optional. A separate scenario file does not change the basic gate.

## First playable build for version 9

Start with one choice the player can make and a visible consequence. Try it
before adding more cases or optional capabilities. Use `ga shots <dir> --opening`
for a one-shot opening capture. Run `ga serve <dir> --json` in a separate live
session. Read the printed URL while the server runs, then play in a browser.
The server stays open until stopped and serves a frozen build. Start a fresh
preview for a changed build.

1. In requirements.json keep the exact request in `userWords`, set `frozen` to
   true and include a requirement such as the following. Replace both placeholders
   with the actual request. Preserve earlier requirements when polishing.

   ```json
   {"id":"R1","source":"user","text":"<request>","quote":"<request>","check":{"kind":"play"}}
   ```

2. Keep the generated id and version in ga.json. Supply title, genre and entry
   (for example `game/index.html`), and a knowledgeGoal for a learning claim.
   Declare the platforms you support. Keep the playable files under game/.
3. For community verification set `license.code` and `license.file` to the
   actual code license and its nonempty file. Retain upstream notices and asset
   licenses. Resolve missing rights before publishing. Put local screenshots
   under `qa/shots/`. Put player instructions in `RUN.md` and extra working
   notes outside the submission.

Describe actual operations in ga.json. For precise input on canvas, SVG or
a board, give the surface selector in click. Add stroke with one normalized
[x,y] for a tap, or 2–24 points for a press, continuous drag and release.
Coordinates run from 0 to 1 inside the visible surface. Use touch-action:
none on a drag surface and handle pointer events. Test both correct and
misplaced input. Keep visible feedback in the DOM for the replay.

```json
{"click":"#board","stroke":[[0.15,0.6],[0.48,0.3],[0.72,0.5]],"expect":"Joined"}
```

For a new game with visible text and clickable controls, describe an actual route in ga.json.
For example, a finite game might use this field.

```json
{
  "play": {
    "mode": "finite",
    "steps": [
      { "click": "#load", "expect": "One crate loaded" },
      { "click": "#dispatch", "expect": "Delivered one crate" },
      { "click": "#retry", "expect": "Ready to load" }
    ]
  }
}
```

Use the game's real selectors and exact visible text in its default language.
Each action must change the frame and reveal new text. The final finite step
must restart and restore text visible at opening. Use 3–32 steps for finite games
or 2–32 for open play. Desktop steps can use a key instead of a click. Use
tappable controls on touch devices. The verifier repeats the route twice per
platform and checks an untouched window for comparison.

Preserve an adopted game's existing contract. For games using the shared Game
API, replay or agent features, follow the interface below. The UI route only
demonstrates player interaction. It does not establish training or API support.

For judgement games, try the same button positions without reading. Then
change one choice from the same start and compare the visible consequences.
When reusing a scene, check that its feedback stays visible during play on
each supported screen. Finish RUN.md before running
`ga verify <dir> --profile portfolio --level basic` and `ga next <dir>`.
Basic checks package safety, assets and player interaction. Inspect the actual
choices, both outcomes, sound and retry. Keep claims accurate, preserve the
handover disclosure and record the delivered link or file. If the preview
ends with the host session, give a local restart command or verify a standalone
file. An expired preview cannot serve as the delivery link. Personal approval
is optional. Earlier workflow versions retain their own gates.

## Additional interfaces when applicable

- For an existing [Game API](../../harness/core/schemas/game-api.md) or requested
  replay, publish window.__GA_READY__ = false during asynchronous startup. Set it
  true after painting and enabling controls. Check `ga record <dir> --losing`
  and `ga verify <dir> --only launch,render,input` on supported API games.
- For domain claims, source deciding rules in design/knowledge.json. For audio
  qualification, document qa/audio-route.json including a quiet route for
  deliberate silence. Measure performance on the target device.
- For trainable games implement the [environment contract](../../harness/agent-api/docs/RL_STANDARD.md).
  Record capability, task, publicInputs, legalActions, shortcut, terminalWitness, limits
  and caseFamilies with measured samples in qa/environment.json. Run
  `ga verify <dir> --only env --details` to derive the environment card.
- For a requested score set ga.json audio.music to true. Enable loudness in the route,
  supply design/music-cues.json, qa/ceremonies.json and a representative 60 second mix.
  Compare a recording with sound and a muted replay. Check anticipation, impact, camera,
  cue alignment, silence and recovery. Preserve the reviewer's observations.
- For independent review, use `ga session review <dir> --host manual` and
  `ga session blind <dir> --host manual`. Import only actual independent
  observations. Review, learning and training stay unverified until measured.

## Optional source tools

Run `ga next <dir> --discover --all --json` to revisit candidates. Keep the
reported catalog location and pass its `--revision sha256:…` on selection.
Use `--offline` to forbid catalog and archive downloads. A cached listing can
include code that has never been downloaded. A missing archive stops installation.

- `ga reuse <dir> --inspect <id> --catalog <index>` returns local entry,
  licence, example and preview paths when available. Open the files to review
  them. An archive digest establishes byte identity only.
- `ga reuse <dir> --use <id>,<id> --catalog <index>` installs the chosen
  sources. Keep their notices. Check usage and redistribution rights separately.
- `ga reuse <dir> --compose <id>,<id> --params '{"first-id":{"seed":4}}' --catalog <index>`
  prints editable ES module code for the game directory. Replace first-id with
  the selected ID. Pass shared objects to create and supply adapters for functions
  without create. Only the owner should release the shared clock or renderer.
- `ga reuse <dir> --derive <id> --as <new-id> --changes changes.json --catalog <index>`
  takes a JSON map of existing source paths to complete replacement text.
  Import the returned entry to use the variant. Its identity and lineage are
  separate from the installed parent.
- `ga verify <dir> --quick` runs a diagnostic subset. Follow up with full
  Basic verification. After local observation, `ga next <dir>` can show
  evidence-backed suggestions. For a detached C run pass
  `--experience-report /absolute/run/experience.json`.

### Local review after verification

After a full basic pass, eligible source declarations can appear under
`loop.supply.review` in a related project's `ga next <dir> --discover --json`. Read the
named review file under the author's `.ga-workspace/rules` directory. Check the
original package and license. To see the dependency slice use
`ga reuse <dir> --inspect <local-id> --source-root <original-project>`.
An optional `--params '{"args":[{"amount":[2,3,5]}]}'` runs one explicit call
in an offline worker. Match arguments to the inspected signature and review
the returned value and mutated arguments. A lead or isolated preview confers
no adoption, authorship transfer, gameplay credit or catalogue admission.

For a generated composition, `ga next --feedback` checks opening controls in Chromium.
For a custom scene, it can compare a pinned rule's parameter on a recorded
click route, then repeat the baseline. Inspect `ga reuse <dir> --feedback`
for the exact scope. Missing evidence stays unknown. Only the normal
verification and delivery commands determine eligibility.

### Inheriting a playable game

A full portfolio basic pass can retain an author-private snapshot under
`.ga-workspace/portfolio` in the lesson workspace. The snapshot contains the playable
files, manifest and license. This is independent of catalogue admission.
Set `GA_LESSONS_DISABLED=1` to disable local learning. A separate author
workspace is required. No previous build is needed to create from scratch.

On a new brief, inspect `loop.supply.games` in `ga start ... --discover --json`. The offered
`ga reuse <dir> --start game-<digest>` operation checks the snapshot and
uses the normal adoption path. It requires an empty destination. Original
requirements remain with their respective projects. For a derivative, change
the decisions, rules, presentation, title and recorded inputs, and keep source
credits. Run a fresh verification. The previous game's pass never transfers.

For turn games with 2–5 visible controls having stable IDs, --feedback
replay can try repeated choices, rotating choices and pairs. It samples up to
ten moves per path in a disposable browser. A repeated path must reproduce.
The result in `learning.strategy` includes move slots (zero based), observed
terminal outcomes and state digests. `learning.strategyComparison` shows
matched input sequences when the build changes. If the game has no detectable
end screen, sampled outcomes remain unknown. No sampled path is a formal
test of fairness, general solvability or player preference.

If a matched private game has a verified click sequence ending in a victory
expectation, the CLI can also try its choice pattern without adopting its code.
Letters represent the order of first use of each choice. The new game maps
these to visible buttons in document order. The probe tries that order and an
exchange of the first two distinct actions within the original sample budget.
See `learning.strategy.transfer` for observed results and the source digest.
A pattern can fail in a new game. Recheck what the actions actually do.
Concurrent requests for the same optional replay may return a pending status.
