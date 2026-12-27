<!-- package-only -->
# Play-first acceptance

Use the shared capture for the first playable and later reviews. The scored reference
comparison and publication decision apply when publishing to the catalogue.

New projects use flow version 9: basic community delivery uses `ga verify <dir> --profile portfolio --level basic` and does not require personal owner play. The report must prove current package safety, licensing and real playability; unmeasured capabilities remain unverified. The checkpoint protocol below applies to optional personal reviews. Before inviting first play, inspect the current
opening, mid-play and result images from `ga shots <dir>` and run
`ga verify <dir> --only launch,render,input,controls,onboarding,readability,ux,outcome,difficulty,groundTruth,i18n`.
Fix failures and missing checks, retain the requested devices, and record physical first-move
and success/Retry routes in `design/art-play.json`. Open `ga checkpoint <dir> greybox`
to measure those actions on the frozen player link. Keep it running while the owner plays
for two minutes or to the first result, then record their exact verdict with
`--owner-play result|two-minutes` and `--owner-device <device>` for a separate device.
The resulting first-play record and unchanged witness frames bind the verdict to that build
and runtime. A playable change requires a new owner checkpoint.

For full quality review, the 13/16 rubric, independent experience ticket, required environment evidence,
live art review and full motion evidence belong to step 8 before delivery. Their checks keep
the same thresholds: no zero rubric dimension, real decisions at 2/2 and at most one point
lost per other dimension from the concept. Have the separate reviewer play both outcomes,
record the rubric and object/result citations in `design/slice-scores.json`, import the
independent primary-device ticket and run `ga verify <dir> --only experience`. Complete
the required agent evidence, copy and audio routes. Run
`ga checkpoint <dir> greybox --quality` to capture accepted and rejected input, reduced
motion and both endings in `qa/quality-review.json`. This command records evidence without
an owner verdict. Full verification and final delivery still require current-build evidence.

Ask about later review delegation in the kickoff message. In `design/kickoff.json`,
`delegation` is `none`, `style` or `all`, and `delegationAnswer` must be the exact
complete reply recorded in `requirements.json` `userWords`. The checkpoint accepts “you decide”
or “你定” at style only for `style` or `all`, and at first play only for `all`.
Actual owner play needs its real stopping point and does not need delegation. Missing
scope, silence or a fragment of an unrelated reply is not consent.

`ga next <dir>` shows the first pending action at the playable step; use
`ga next <dir> --all` for the full checklist. `ga where <dir> --timing` reports observed
wall-clock stage intervals, including time awaiting replies, rather than active model time.

## Shared Play Capture

Use a fresh player's normal entry on the frozen build and intended device, with the
shipped guidance and locale. Time entry to the first purposeful action. Let the player
decide what to do from what they see. Ask about their reading after the moment so
the observation does not coach the move. Keep the verdict for each moment independent.

| Moment | What to Record | What Sends It Back |
| --- | --- | --- |
| Opening | Time to the first purposeful action, the object, gesture and visible response | The control is below the fold, obscured, or found only after coaching |
| Middle | The chosen action, its meaningful alternative, what each risks, and the player's account of the consequence | An idle or forced move stands in for a choice, the stake is unreadable, or the world does not show what changed |
| Ending | First result, its visible cause, and whether the player voluntarily takes the retry opportunity and changes a move | The ending gives a cause unrelated to play, or its next move offers no way to apply what the player saw |

Keep one local capture index per reviewed build. At first play, link the measured first
input, result and Retry from the printed frozen checkpoint evidence. At step 8, extend the
index with the independent and motion reviews. Link the existing
`qa/shots/path.json`, the printed `ga shots --art` index and the frozen checkpoint
motion evidence where those exist. The index is a review handoff. The CLI still reads
each review record through its existing path. Use a row for each moment with a phase,
action ID, evidence locator and exact observation or pending status. Include both
played endings from matched starts on the same build, with the first observed result
marked in the index. Keep the independent review observations separate from scripted
or policy-driven routes. Never fill in a player's words from a replay.

```json
{
  "buildDigest": "sha256:<current build digest>",
  "device": "phone",
  "locale": "en",
  "seed": 7,
  "source": "human",
  "moments": {
    "opening": {"phase": "opening", "action": "open-shade", "seconds": 9, "frame": "qa/opening.png"},
    "middle": {"phase": "planning", "action": "water", "alternative": "open-shade", "stake": "one action before harvest", "consequence": "soil wet, yield unchanged", "frame": "qa/contact.png"},
    "ending": {
      "phase": "result",
      "firstResult": "loss",
      "win": {"frame": "qa/win.png", "cause": "light reached the bed before harvest"},
      "loss": {"frame": "qa/loss.png", "cause": "too little light before harvest"}
    },
    "retry": {"phase": "ready", "offered": true, "taken": true, "change": "open-shade before watering", "frame": "qa/retry.png"}
  }
}
```

The example shows the shape of a filled index. For a real session, preserve the gesture
and the player's exact explanation and retry reason in the linked notes. If time, cause
or retry intent was unobserved, mark that field pending. A headless witness can anchor
the action and rule consequence. A player retell establishes whether the cue communicated it.

### Three-Moment Examples

These are diagnoses from browser traces, with newcomer timing and voluntary retry unmeasured.

| Moment | Stronger Evidence | Weak Evidence |
| --- | --- | --- |
| Opening | A tap picks up a visible fraction piece and a second tap places it in a plate. The oversized piece bounces and costs a move. | A phone asks the player to choose a cell while the grid sits below the first viewport. Put a real actionable cell in view. |
| Middle | Water increases supply by two and yields zero. Opening shade yields two. Show moisture on the bed at contact and growth at harvest so the two quantities have distinct consequences. | A generous tray lets the player fill each plate by guesswork. Use a tight tray with a large piece worth reserving, then show what falls short after spending it. |
| Ending | A failed harvest identifies the beds' shortfall and the time that ran out. A same-start replay can test a light-first decision. | A wait-only loss advises saving large pieces. Name waiting as the cause and make the remaining move budget and retry clear. |

## Agree on what to compare

At concept time, select a playable game from the [genre teardowns](../../ga-game-design/teardowns/).
In published `brief.md` and `design/concept.md`, record the genre, mechanism, teardown path, and
the decision and payoff the reviewer will compare. Keep the playable source and version in private working notes. Keep that segment fixed
across updates. A fishing game might compare reading a bite and recovering from a late strike.
Use the new game's own rules, species, water, scene and controls.

## Record a session on the release candidate

1. Bind the required `ga verify` output to the candidate digest. A launch failure or dead control
   goes back to the builder with a reproduction. Apply the full verification plan and its budgets.
2. Play the agreed reference segment first. Record the move you tried and what it changed. If
   access fails, use footage for a provisional critique and leave the scored comparison pending.
3. Open the candidate normally and start the timer at entry. At five seconds, record what you
   think your job is. At the end of the first minute, note the first purposeful action, whether a meaningful
   choice has arisen and how the world answered it. Continue to a result and retry. Record the
   point of any stall or exit, including the action and the visible state.
4. Before looking at the automation output, let the player estimate reference attainment (RA)
   as a percentage for the agreed decision and payoff. Ask what the player did in each game,
   what the world showed, and which difference drove the estimate. Record the percentage and
   exact comments before assigning grades.
5. Save the reviewer, date, candidate digest, URL, reference segment, elapsed times, device,
   locale and evidence paths with the milestone. Record one observed incident for each grade.

## Four grades and the release floor

Read across the five levels for each of the four dimensions. Use pending if the session lacks
an observation. Human scores come from direct play of both games.

| Observation | D | C | B | A | S |
| --- | --- | --- | --- | --- | --- |
| Stability | Run cannot reach a result or retry | Repeated stalls or faults interrupt ordinary play | A player finishes and retries despite visible faults | One-off glitches leave the run intact | Opening, play, ending and retry remain steady throughout |
| Playability | No workable action toward the goal | Some controls work but the main activity falls apart | Player completes a loop and can describe a decision worth making, with friction | Choices and recovery flow with small control or pacing issues | The agreed activity feels as natural and rewarding to play as the comparison |
| Visuals | The world or essential targets are missing | Players struggle to read a bare or inconsistent scene | World, controls and result are legible in the intended style | The scene and interface look complete apart from small gaps | Opening, active scene and ending sustain the comparison's level of visual finish |
| Interaction feedback | The response is absent or points to the wrong outcome | The player often needs to guess what a move did | Core outcomes can be read, with some weak or uneven cues | Key responses are immediate and easy to distinguish | Object, motion and sound cues clarify cause and consequence throughout play |

The lowest grade caps acceptance. S/A/B/A yields B. A C or D blocks release, and a pending
grade leaves acceptance pending. Keep the reported RA even when it differs from the cap.
Resolve hard blockers first. Among comparable experience issues, address playability, then
visuals, interaction feedback and stability. For a legacy auto/reviewed acceptance decision, all four grades must be B or above,
with current-build verification and a passing visual review. A personal owner verdict is optional and only records a real response. Basic community publication does not require this graded decision.

## Save the publication decision

Save the direct-play record with the milestone. For an auto/reviewed publication, summarize its decision in
`qa/acceptance.json` within the detached evidence directory.
Copy `buildDigest` from `ga build-id <dir>` for the build the reviewers
accepted. Basic publication does not need this file.

```json
{
  "version": 1,
  "buildDigest": "sha256:<current playable digest>",
  "grades": {
    "stability": "S",
    "playability": "A",
    "visuals": "B",
    "interactionFeedback": "A"
  },
  "visualReview": { "reviewer": "<visual reviewer's name>", "verdict": "pass" }
}
```

Use `pending` for any grade or verdict still awaiting review. Record a passing visual verdict
after the visual reviewer checks the current build's captures. An optional `ownerAcceptance`
records only an actual person's play and response; its absence does not block publication. Save the decision before the final verification run
because the verification report's package digest includes this file. The basic public registry level needs its verified basic report; auto/reviewed retain the additional graded evidence. Local previews can be listed while acceptance is pending.

## Turn a player comment into a retest

Across playable updates after the hand-over, keep the player comments, RA and grades for each build.
A comment such as “I reeled in because the float looked like it had sunk” identifies a moment
worth reproducing. Trace it to the action and requirement, revise the cue, then ask the player
to revisit the same decision in the new build. Record the reference segment, exact comment,
requirement IDs, change and result together. Use focused machine checks to reproduce failures
and guard the repair. A failed gate needs a defect report and fix. Pick experience revisions
from observed play and player comments.

## Provisional review when human play is pending

For a provisional critique, inspect the chosen reference and follow the normal candidate route
from opening to decision to result and retry. Include absolute paths for both locales at
1280×800 and 390×844 on the opening, plus a mid-play frame, a result frame and the linked
reference evidence. Say which moments were observed. Use this record:

```text
Provisional play review
Build, reference segment, locale, device, replay times and frame paths
Stability — observed issue or pending evidence
Playability — compared decision and its effect
Visuals — compared frame and what the player can read
Interaction feedback — action, response and evidence locator
Priority change and replay for the retest
Human RA, four grades and owner acceptance pending
```

Owner acceptance remains pending until the owner plays and responds.
