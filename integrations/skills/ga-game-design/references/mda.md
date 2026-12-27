<!-- package-only -->
# Experience first: Mechanics, Dynamics, Aesthetics

A designer builds rules (mechanics). Rules in motion make patterns of play (dynamics). Those
patterns are what the player feels (aesthetics). The player meets them in the opposite order:
they feel the game first and discover the rules last. So design backwards: decide the experience,
then the dynamics that produce it, then the smallest set of rules that produce those dynamics.
A design that starts from the topic's procedure and adds buttons produces a stepper, not a game.

Run this twice: once on the concept before any template or build (the early loop), and once on
the playable slice (the late loop). Both use the rubric below.

## 1. Aesthetic targets

Pick one primary and at most one secondary experience. Write each as a moment a player would
describe, never as an adjective.

| Experience | What the player feels | Written as a moment |
|---|---|---|
| Challenge | stretched to the edge of skill, then succeeding | "I had four ticks left and saved the last car by giving up on the middle." |
| Discovery | the world has a rule they can figure out | "Oh, the big ones always end up at the back, so I should fix the front first." |
| Fantasy | being someone, somewhere | "I'm the night yard master and the express leaves at six." |
| Narrative | a story unfolds from what they did | "The cook I ignored on day one ran the rival kitchen on day five." |
| Expression | leaving their own mark | "My route looks nothing like my friend's and still wins." |
| Fellowship | sharing it with people | "We both screamed when the last crate slid in." |
| Sensation | the moment feels good in eyes, ears and hands | "The swap clacks, the lamp flips green, the whole train shudders forward." |
| Submission | a calm loop to sink into | "One more shift before bed." |

## 2. Dynamics that produce them

For each target, name the dynamic that creates it and the player behaviour you would see on a
recording. If no behaviour is visible, the dynamic is not there.

Useful dynamics: tension that rises and releases; risk against reward; a trade-off with no free
option (time, space, resources, information); triage under pressure; planning ahead because a
move now changes options later; reading an opponent or a system; information that is partly
hidden and can be bought; combinations that grow stronger than their parts; comebacks; a skill
curve the player can feel themselves climbing; failure that teaches something visible.

## 3. Mechanics

Only now write the rules: verbs, objects, resources, information, timing, win and loss. Each rule
must serve a named dynamic; a rule that serves none is cut. The domain knowledge goes here as the
law of the world (what can move, what it costs, what happens next), not as the procedure the
player recites.

## 4. The player's view (UX)

For each dynamic, check the player can perceive it: the goal and stakes readable from across the
room, the first move obvious at its object, every action answered in the world within a fraction
of a second, the cause of a loss visible when it happens, at most two new ideas in the first
minute, and the next goal on screen after each beat.

## 5. The look carries the experience

Aesthetics includes what the screen looks like. Write: the place (a location and era, never a
blank panel), who is in it and how they react, the first screenshot, and the payoff shot (the
best ten seconds). These four become the subjects of the art bible and the style still in
[art direction](../../ga-art-direction/workflow.md). Tokens on a plain background with counters
across the top is a template look, not an art direction.

## Plays-itself red flags

Any one of these sends the design back:

- Each turn has one obviously right move, and a careful player never hesitates.
- The screen marks the next move (a "click here next" marker, a highlighted pair, a hint that is
  always on). Hints are earned or cost something, and the player can turn them off.
  A skippable first-move prompt and showing an action's consequence in the same turn are
  expected by the `ux` and `onboarding` checks and are not this red flag; the red flag is telling
  the player which action is right.
- The player executes the domain's procedure step by step (sorting algorithm, recipe, form) and
  the game checks each step. Put the procedure's *laws* in the world and let the player face a
  problem the procedure does not solve for them.
- Progress is a counter going up; nothing in the world changes.
- The topic could be swapped for another with the same buttons and the play would feel the same.

## Rubric (score 0, 1 or 2)

| # | Dimension | 0 | 1 | 2 |
|---|---|---|---|---|
| 1 | Experience target | adjectives ("fun, educational") | a named type, no moment | a concrete moment a player would retell |
| 2 | Dynamics chain | none named | named, no visible behaviour | each target has a dynamic and a behaviour you could film |
| 3 | Real decisions | one right move per turn, or the screen shows it | some turns have options, most are obvious | most turns have two or more options a careful player weighs, and the move that looks best now is sometimes wrong later |
| 4 | Knowledge in the rules | knowledge is text, quiz or the procedure itself | knowledge shapes a few outcomes | removing the domain law would break the best strategy |
| 5 | Feedback and first minute | consequences are numbers or words | some world response, unclear first move | first move obvious at its object, consequences in the world first, loss cause visible |
| 6 | Place, cast and screenshot | tokens on a panel | a backdrop with no one in it | a specific place with characters who react, first screenshot and payoff shot described |
| 7 | Fun to watch | a watcher has nothing to follow | followable, no peak | a watcher can shout advice, and there is a clip-worthy moment |
| 8 | Replay | same run every time | variety in content only | a reason to try a different strategy next run |

**Pass:** at least 13 of 16, no zero, and dimension 3 scores 2.

## The early loop (concept, before any template)

1. Write the experience targets, dynamics and mechanics for at least three concepts.
2. **Calibrate the scorer.** Write the obvious design for the topic in three lines (for example,
   "click adjacent pairs to bubble-sort a row; a hint shows the next pair"). Score it. It must fail,
   with dimension 3 at 0. If it passes, the scoring is too generous: rescore everything more
   strictly before going on.
3. **Score with fresh eyes.** Use a separate reviewer (another session, a fresh agent or a person)
   given only the design text and this file. The reviewer's job is to find the lowest defensible
   score per dimension and quote the line that justifies it. The reviewer must be separate: the
   author's own pass does not count, and `ga next` refuses a reviewer named "self".
4. Revise the weakest dimension and rescore, up to three rounds. A concept that still fails is
   dropped, not padded. At least two concepts must pass. Record the final scores and the quoted
   evidence in `design/concept.md` and `design/concept-scores.json`.
5. Show the owner two or three passing concepts as cards (who you play, the decision, the first
   screen, the best ten seconds) with the one you recommend marked. The owner picks one before
   any template is chosen.

## The late loop (playable slice)

Score the same rubric again against the build, not the document: play it, and read the opening,
mid-play and result shots and a recorded run. For each dimension quote what is on screen. Every
dimension that drops from the concept score is a defect with a fix and a retest. A slice that
scores below the pass line is not ready for the owner's play session.

Before the owner's session, ask a fresh player to use the
[blind playtest protocol](../../ga-blind-playtest/PLAYTEST-V2.md) on the frozen build.
Keep the Opening, Middle and Ending judgments independent. Use the
[shared play capture](../../game-anything/references/acceptance.md#shared-play-capture)
to record what they can act on, what they predict before the fork and which visible
consequences explain each result. A high rubric total does not settle an unobserved
first action, an unclear consequence or a missing retry opportunity.

## Worked example: bubble sort

**Stepper (fails: 1, 0, 0, 0, 1, 0, 0, 0).** A row of numbered bubbles; click a pair, it swaps if
the left one is larger; a marker shows the next pair; counters count comparisons. The player
follows the marker. Nothing to decide, nothing to watch, and the knowledge is the procedure.

**Experience first (one possible answer).** Target: Challenge, written as "four ticks left, I gave
up the middle to save the front". Fantasy secondary: the night yard master on a single track.
Dynamics: triage under a departure clock; planning ahead, because each swap changes which cars
can leave next. Mechanics: cars sit on one track and can only trade places with a neighbour (the
law bubble sort lives by); each swap costs one tick; every few ticks the front car leaves, and it
must be in order with the cars already gone; the largest car drifts back one place per pass, so
the player learns where to spend swaps. Look: a yard at night under sodium lamps, a dispatcher
who shouts the clock, cars that clank and shudder; the payoff shot is the last car coupling as the
signal turns green. The player never recites the algorithm; they discover why adjacent swaps,
passes and inversions decide whether the express leaves full.
