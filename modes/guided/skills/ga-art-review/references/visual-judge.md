# Visual comparison

Use this still-image comparison alongside the [independent art review](../SKILL.md). Give the reviewer the opening,
a live decision and a result at 1280 × 800 and 390 × 844 in English and Simplified
Chinese. Capture a real playthrough at those sizes and keep the files local.
Record the seed, route, viewport, locale and current playable build digest
alongside the images.

## Build a comparison plan

Use a version 1 JSON plan. Resolve image paths relative to the plan and freeze
each original file with `shasum -a 256`. Place the images under the plan directory. To use
a different approved evidence directory, pass its path as `evidenceRoot` to both judge calls. Keep the plan and reference files steady
while iterating on the game. A changed build needs new candidate screenshots and
a new run.

| Field | What to record |
|---|---|
| `mode` | `game` |
| `buildDigest` | The playable digest returned by `playableIdentity` |
| `pack` | The game's `style.pack` ID and the current digest returned by `stylePackDigest` |
| `builder`, `builderModel` | Builder session name and actual model ID |
| `brief` | The activity, its main verb and the agreed art direction |
| `checklist` | Observations specific to the activity, keyed by `premise`, `artSystem`, `ui`, `subjects`, `defaults` or `placeholders` |
| `anchors` | Rows with `id`, `file`, `sha256` and `kind` |
| `screens` | Twelve rows, one for each moment, size and language |

For a `sample` anchor, capture the playable gallery scene for the chosen pack and
set the anchor's `pack` to its ID. Include the pack's cited screenshot URLs as
`reference` anchors, with `source` exactly as cited by the pack and a `note`
describing the useful visual treatment. Record author and licence where provided.
Pick comparisons that share a visual problem, such as a focal object disappearing
behind controls on a phone. An opening on one game can be compared with a different
moment on another if the shared visual problem is visible in both. Use
`localOnly: true` on any private candidate or reference.

A screen row uses this shape. Repeat for stages `first`, `mid-play` and `result`,
views `desktop` and `phone`, and locales `en` and `zh-CN`.

```json
{
  "id": "first-desktop-en",
  "file": "shots/first-desktop-en.png",
  "sha256": "<64 lowercase hex characters>",
  "stage": "first",
  "view": "desktop",
  "locale": "en",
  "anchors": [
    { "id": "pack-opening", "compare": "How the first target stands out from the scene." },
    { "id": "released-game-shot", "compare": "How the controls leave room for the first action." }
  ]
}
```

The checklist supplements the shared bar. A fishing opening might ask whether
the rod and landing spot read at phone size. A result might ask whether the catch
is easy to find while the player can still see the water. Keep directions tied
to visible features.

## Run and read a review

Run `ga judge <dir>` for a game with a plan in `qa/visual-judge.json`.

The human board is the default. After confirming the brief and screenshots may be shared
with the provider, pass `--judge-host codex`, `claude`, `gemini` or `agy`, or a quoted
`--judge-host "command:<argv>"` for another model host. [Review hosts](../../../../../integrations/HOSTS.md#model-hosts)
Name the vision model with `--judge-model <id>`. The module makes a fresh call for each order,
sends the two still images directly, and checks the effective model in the
response. Using the
same model as the builder requires `--allow-same-judge-model`. A different session
on its own does not qualify. A provider failure leaves unfinished pairs pending
and writes the human board. Use the human host for private references.

For a human review, open the generated `index.html` from disk. Use the brief,
choose a winner or tie, record a reason for each side and mark a crop on each
image. After both orders of every pair, download the ballots and rerun the command
with `--judge-ballots <file>`. Use a reviewer who did not build the game.

`result.json` gives the raw swapped votes, the decision after the checklist,
written reasons, and paths to PNG crops with digests. Agreement between the two
orders yields their shared win, tie or loss. A preference that changes with
order becomes a tie. A core checklist failure in either candidate view caps
the pair at loss, including a focal placeholder or emoji stand-in. Unseen
evidence leaves an otherwise passing pair pending. Each screen must meet the
pack sample and a cited reference. The static review measures visible finish
and legibility. Keep motion, input and play quality in the live review.

## Live decision evidence

Review the live object at the start of a decision, at contact after trusted input, and after
the result has settled. Each column shows the whole viewport and the same crop around the
object. The crop uses CSS pixels and keeps composited overlays. Ask a reviewer who did not
build the game to identify the object and say which state changed, from the screenshots with
the sound off. Read the crop first. Check neighboring elements and result overlays in the
whole frame. Check that the response is legible in the supported reduced-motion mode.

For one-sentence builds, capture a decisive choice and both endings on the promised
profiles. Start each route from a known seed, replay the legal prefix and use the player's
input for the decisive action. Compare a readable lean diagram and its reduced-motion
version with a covered target and a generic picture whose counters still advance. A correct
guess from the counters alone does not establish a visible cue at the object.

### Pack acceptance

Use three real candidate packs on each selected template. Freeze the viewport, locale,
seed, prefix, action and replay timing per comparison. Include an opening decision and a
terminal decision. Record any required overlay role and state in the scene plan. The
capture check compares rule bytes, input and target geometry, legal actions and state
throughout the replay. If they differ, resolve the discrepancy before collecting votes.
Review every required template role and state against the look contract. A fallback does
not demonstrate the required implementation.

Give the independent reviewer only the contact board and its images. The order is random
and image files use random labels. Keep the private receipt and any unblinded gallery
separate from the ballot. Ask for the pack name, the visible treatment that identifies it,
the state change, and whether the muted cue and its foreground contrast are readable.
The reviewer can answer `indistinguishable` for the style or `unclear` for the state.
Canvas and CSS cues both belong in the visual judgment. Keep the existing readability
and accessibility checks for numeric contrast diagnostics.

At least 90% of the genuine pack trials must be identified correctly. Their cues and
contrast must also pass. Include a recolor-only control with the original treatment
under a distinct candidate ID and a control that omits the terminal cue while the same
rules reach the terminal state. The recolor must fall below the identification floor and
be confused with its original or marked indistinguishable. The missing state must fail
the cue review. After the blind review, show the paired scenes with pack names and
reference boards to the owner. Keep the owner's written verdict against that capture digest.
A changed build or screenshot requires a fresh board.

### Capture and score with the review helpers

From the harness checkout, run a local cue review plan. It contains `mode` (`game` or
`pack`), `board` (a new directory), `receipt` (a new private JSON file outside the board)
and `builder` (the builder's session ID). A game plan also contains `root` and
`scenarios`. A pack plan contains `groups`. Paths are relative to the current working
directory or absolute.

```sh
node --input-type=module - ./review-plan.json <<'JS'
import { runCueReview } from './harness/cli/lib/artchecks.mjs';
const [planFile, ballotsFile, ownerFile] = process.argv.slice(2);
const result = await runCueReview({ repo: process.cwd(), planFile, ballotsFile, ownerFile });
console.log(JSON.stringify(result, null, 2));
JS
```

The capture prints the review status and board path. To score it, run the same command
with the ballot JSON path after the plan. Add the owner JSON path after the ballot for
a final pack decision.

A scenario has fields `id`, `seed`, `prefix` (action IDs), `action`, `expect` (`playing`,
`won`, `lost` or `draw`), `view` (`desktop` or `phone`), `width`, `height`, `locale`, `choices`
and the expected `changed` choice. Use `target` for a painted staging target ID, or
`object` for a unique CSS selector on the live object. If both are omitted, the input
control provides the crop. Use `motion: "reduce"` for reduced motion. Use `contactMs` and
`settleMs` to match meaningful authored cues. An optional `overlays` entry names a
`phase`, `method`, `role` and `state` to check in the painted DOM.

Each group contains `template`, `ruleFiles` (package-relative rule sources or compiled
files), `scenarios` and `candidates`. A candidate has `pack` and `root`. A control adds
`control: "recolor"` or `control: "missing-state"` and the `original` pack ID.

Ballots contain `reviewDigest`, `reviewer` and `responses` keyed by the random row ID.
Each response contains `changed`, `cueVisible`, `contrastReadable`, and `notes`. Pack
responses also name `pack`. For a pack decision supply an `owner` record with
`reviewDigest`, `reviewer`, `approve` and `notes`. Save the actual scores and evidence
paths with the QA record.

When choosing an image route, the active host can report the tool it can invoke using
`GA_HOST_IMAGE_TOOL=<tool-id>`. Use `none` when the host reports no tool. The output of
`ga art tier <dir> --json` shows this in `facts.hostImage` alongside the CLI provider
checks. Generate in the host and import the result if this route fits.
