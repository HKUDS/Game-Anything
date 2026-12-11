# First play

Start in a fresh browser session with no prior game state. Open the preview at normal
speed with the game's guidance enabled. Use the visible controls with mouse, touch or keyboard. Keep
source, scripts, strategy notes and earlier runs closed. Ask the builder for launch help
only. If you already saw the opening, received a hint or watched someone play, say what
you saw and when. Keep any resulting observations as follow-up evidence.

1. **Around five seconds.** In your own words, say what you're doing here, what you're
   trying to achieve and which visible object or control you'd try first. Say if you're unsure.
   If you've already acted, say what led to that action.
2. **By 60 seconds.** Record the first thing you actually tried, what you expected and
   what changed on screen. Say what you think your next goal is and whether you've reached
   the first goal. Keep the last thing you saw or tried if you stopped sooner. Note pauses
   and interruptions. If no one timed a moment, leave the time unknown.
3. **Result and retry.** If you reach a normal result, say what happened and why you think
   it happened. A loss is an ending too. Say whether you want another go. If you retry, note
   which control you used, what reset and what you changed. A second viewport after this run
   is follow-up evidence. If you leave early, record the reason you know, the last visible
   state and which steps you missed. An interrupted tool or connection can end the session.

If you can capture real game screenshots, save them under `shots/` in the pack. Use
distinct images for the opening and result. An extra first-action or last-visible frame
can help reproduce an issue. Leave missing images pending.

Write `playtest.json` in the pack, or to the report path specified by your session prompt.

| Field | What to record |
| --- | --- |
| `player`, `packId` | Your actual identity or agreed participant label and the ID from `.ga-blind.json`. |
| `source` | `human` for a person or `agent` for an independent agent using the visible game. Fixed input sequences go in the scripted QA record. |
| `reachedEnding` | `true` if you saw a normal ending in the agreed run, `false` if you stopped first. |
| `firstPlay` | `goal`, `firstAction`, `result` in your words. When available, add `startShot` and `resultShot` with separate `shots/` paths. Omit unobserved values. |
| `issues` | An array. For each observed game issue include `severity`, `repro`, `consequence` and an `evidence` path if you have one. Use `[]` if you have no issue to report. |
| `blocker`, `pending` | If play or review could not be completed, describe the blocker if known. List missed steps, devices, locales or captures in `pending`. |

Use `P0` for blocked play, `P1` for serious confusion or a broken core action, `P2` for
recoverable friction and `P3` for minor issues. Add your first-minute notes, earlier
exposure and retry in `observations` if available. Leave a failed click, unclear goal or
missing result in the record as it happened. The organizer imports the returned pack with
`ga blind-import <pack> <dir>` or finishes the prepared session.

## Opening, Middle and Ending

Use the experience browser when the session supplies a ticket. Start it before
opening any other preview. Read the supplied screenshots and use the visible game
at its ordinary speed. Keep the frozen source, earlier play traces and builder
notes closed. Leave judgments you could not make unresolved. A screenshot-only
or scripted QA run cannot supply player testimony.

The experience browser reads one JSON object per line and responds on stdout. Keep
the process open between decisions. The first response contains the normal entry
URL and the path to the opening image. Use `look` to get another image. A route is
`a` unless you set `"route":"b"`. Read the image before deciding what to do.

1. **Opening.** Before sending any input, ask “What can you act on, and what will
   you try to accomplish?” Record the answer with
   `{"op":"opening","actionable":"…","intent":"…"}`. Try a meaningful move
   using only what the player sees. Record the zero-based input index and what
   changed. Start or setup alone does not demonstrate the game action.
2. **Middle.** Reach a decision during play. Show two available actions. Before
   clicking either, ask “What do you expect each to change?” Record both in
   `{"op":"fork","options":[{"option":"…","prediction":"…"},{"option":"…","prediction":"…"}]}`.
   Take the first option and record the visible result with `{"op":"effect"}`.
   Use `{"op":"alternate"}` to replay the same prefix from a fresh browser
   context. Then take the second option on route b and call `effect` there.
   Keep follow-up inputs fixed where legal. Record the affected object,
   relation or opportunity, the visible cue, and the state paths that changed.
   A highlighted step, cosmetic flash or changed counter alone is insufficient
   when it leaves the decision and play unchanged. For DOM-only games the paths
   are `/visible` for page copy and `/controls` for form values.
3. **Ending.** Play both routes through a normal result. Find a success and an
   intended failure, or two materially distinct endings in a single-ending genre.
   Use `{"op":"end","route":"a"}` and the equivalent for b to capture the
   results. If the driver says play is still underway, keep playing to the actual result.
   Ask “What caused this result? How can you tell?” for each result.
   Give the observed payoff or cue. A solved grid, an outcome revealed by
   dialogue or an audible cue can qualify when it explains the result.
4. **Time and retry.** Continue ordinary play for the recorded 60-second and
   five-minute samples, or to the first ending if it comes sooner. The driver
   timestamps these samples and counts inputs. Record activity, interruptions
   and what made play stop or continue. Ask “Would you try a different approach?
   What would you do?” Keep their actual answer and reason, including a refusal.
   Agreeing to another turn without an approach is evidence of interest only.

Inputs use `{"op":"input","input":{"kind":"tap","x":210,"y":340}}` for
viewport coordinates (mouse or touch according to the profile), or a unique
visible `target` locator. Other input kinds are `key` (`key`, optional
`target` and `holdMs`), `type` (`target`, `text`), `drag` (`x`, `y`, `toX`,
`toY`), `scroll` (`y`), and `wait` (`ms`). A short `settleMs` can
capture delayed feedback. Do not call game methods, change the DOM, force
a control or skip game time.

### Scene evidence in each moment

Use `{"op":"scene","route":"a","step":4}` with the zero-based index returned by
the relevant input. Open its normal before/after frames and its HUD-hidden
before/after frames. At the ending also open `resultHidden` when returned.
Write your own answers before seeing the organizer's labels or any instrumented
verdict.

1. Where did your move land? Name the object or the panel, list, button bank
   or form you acted on. For a key, name what you controlled in the scene.
2. What changed in the play space? Name the object and what it did, or say
   whether you saw only numbers, text, meters or no visible response. For a
   placement, say where the piece started and what you can identify at the
   destination. Count a change limited to bar length, filled marks or a
   selection highlight as a readout, even when it depicts a resource.
3. Could you tell the outcome from the HUD-hidden scene? Say what the frame
   showed or what information you lost. In the ending, name a consequence in
   the playfield that reveals the result. The hidden frame removes result
   panels covering play. Decorative reactions alone do not show what happened
   to the objects you played with.

Cite the opening move from `opening.move`, a move between the middle fork and
its captured effect, and the final substantive move before a captured ending.
The cited step identifies the normal before frame for the landing, both
HUD-hidden frames for the change, and the HUD-hidden after frame for the outcome.
If play ran on after the last substantive move, use `outcomeStep` to cite the
final captured wait in the ending. Open that step's HUD-hidden frame too.
Record the ending scene for both routes when you reach them. Use `ending`
for the first and `endingAlternate` for the other. A win and an intended
loss both need a readable scene consequence, or two distinct results if
the session specifies a single-ending format. Record a witnessed scene
failure even if the other route is unfinished.

Finish with `{"op":"finish","review":{…}}`. Send the actual observations.
The fields below describe the review object. Use a true or false value only
for an observed judgment. Leave unknown judgments absent. Use `blocker` to
record an interrupted or impossible step with its reason.

| Field | Contents |
| --- | --- |
| `reviewer`, `source`, `blind` | Distinct reviewer label, `human` or `agent`, and whether they saw only the frozen build. |
| `opening` | `move` (input index), `purposeful`, `readable`, `reason`. |
| `middle` | `twoOptions`, `consequential`, `readable`, `reason`, `affected`, `observed`, `paths` (JSON pointers to the affected state), and `followUpReason` when routes require different later choices. |
| `ending` | `causesReadable`, `payoff`, `meaningfullyDifferent`, `reason`, and `a` and `b`, each with `outcome` (`won`, `lost`, `draw` or `terminal`), `cause` and `cue`. Use `terminalDifference` if both endings share the same outcome class. |
| `scene` | Entries keyed by `opening`, `middle`, `ending` and `endingAlternate` for the second route's ending. Each has `route`, `step`, optional `outcomeStep` and the three answers below. |
| `retry` | `answer` (`yes`, `no` or `unclear`), `reason`, and `approach` for yes. |
| `activity` | What the reviewer was doing and why at the recorded samples, including interruptions and inactivity. |

```json
{
  "route": "a",
  "step": 4,
  "landing": {"kind": "object", "answer": "I dragged the switch's handle."},
  "change": {"kind": "object", "object": "track switch", "answer": "The rails swung toward the siding."},
  "outcome": {"readable": true, "answer": "The connected rail shows the route to the siding."}
}
```

Use `landing.kind: "panel"` for panel inputs. Use `change.kind: "readouts"`
for numbers, text or meter changes, and `"none"` when there was no visible change.

Keep all three judgments independent. An incomplete record is pending. Report
an observed defect in the moment where it occurs even if the other moments
worked. Copy the first and result screenshot files to the legacy `shots/`
directory when also completing the original blind report.

Record a purposeful in-game move before setting the fork. If only one step is available after
reaching actual play, record the frame with an empty `options` array and say why the other
choice is unavailable. After both effects are captured, the driver supplies changed state path
names. Cite the paths that match the player-observed consequence.

An organizer can prepare a different device or locale using
`node harness/cli/lib/session-browser.mjs --prepare-experience <game> <review-dir> --device phone --locale en`
and import the review with
`node harness/cli/lib/session-browser.mjs --import-experience <game> <review-dir>`.
The organizer supplies the printed ticket to a fresh reviewer. For sound-led play,
a person can add `--headed` to the experience browser to hear the ordinary cues.
Enter the moves through the driver so they are present in the replay trace.

When the player wants to act on their retry answer, use `retry` with the same
`input` form after capturing the ending. This preserves the original result
and timing while recording the one visible restart action.
