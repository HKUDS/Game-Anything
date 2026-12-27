# Game design

## Designing directly in a new game

Keep the player's role, requested controls, win conditions and explicit teaching goals. Find a moment where the player has to notice something and act on it. If the brief already gives the action, work out its consequences before inventing extra mechanics.

- **Find the decision.** In a fishing game a taut line tells the player to ease off. Reeling brings the fish closer but increases tension. Easing off gives up distance to save the line. Show both distance and tension while the player can still react.
- **Tune the first attempt.** Try reeling continuously, then alternate reeling and resting. If both always win, tension has little effect. If the line snaps before the warning is readable, move the warning earlier or slow the rise. Preserve any difficulty or timing the player requested.
- **Build progression from what changed.** A second fish might surge after a visible wind-up, asking the player to anticipate the pull. Check whether the first strategy now needs adjustment. A new sprite alone changes the presentation.
- **Check coverage.** For a supplied collection, trace entries from the data through the actual selection rules. Compare two runs. Look for unreachable items, broken retries and repeats that crowd out new content.

For input handling, alternative actions and recovery see [interaction design](../ga-interactions/workflow.md). For deeper examples choose a topic from [game development knowledge](SKILL.md), including alternative actions and consequences. Use whichever examples fit the game. New direct projects can stop here.

# Existing staged projects

The remaining instructions apply when resuming a recorded concept or design stage.

Inputs: `brief.md`, `requirements.json`, `design/knowledge.json`.
Outputs: `design/concept.md`, `design/design.md`.

## Concept (Step 2)

Start from the activity. In a fishing game, anglers pick water, depth and tackle, read the
bite and land the catch. Species, habitat, season and behaviour change what lands. The
collection gives players a reason to fish new waters. For a larger release, use
[ga-domain](../ga-domain/workflow.md) to choose situations and rule families that add decisions.
Use the setting agreed in the brief. For a house release follow the [catalogue profile](../../../harness/README.md#catalogue-profile).
Open the governing constraints with [domain sourcing](../ga-domain/workflow.md) and choose a genre for the activity before writing concept cards.

Run the seven-step [activity-first derivation](references/activity-first.md) and write
the practitioner, verb, stakes, rules, genre, collection and scale in `concept.md`.
Then run the [hook method](references/hooks.md): friction list, ban the five obvious concepts,
at least 22 hooks through 11 lenses, a four-line card each, and the eight tests. Only hooks that
score 10 of 16 go on to the vetoes below; every concept must be fun to watch as well as to play.
Then design each surviving concept backwards with [experience first](references/mda.md): the
experience the player should feel, the dynamics that produce it, then the rules. Run its early
loop: calibrate on the obvious design, have a separate reviewer score the rubric, revise up to
three rounds, and drop concepts that still fail. No template is chosen before this loop passes.

Read the genre cards in `genres/` whose "Knowledge fits" match the rule shapes in the knowledge
map. Write at least three concepts, one paragraph each: the player's role, the core verb, what is
at stake, and how the main skill rule decides wins and losses. Then veto any concept that fails:

1. **Ablation** – swap the domain rules for arbitrary ones: if play would feel the same, veto.
2. **Outside the loop** – the knowledge appears only in text, questions or rewards: veto.
3. **Number go up** – progress is only scrolling text or growing counters: veto.
4. **The person's words** – the concept contradicts a `user` requirement: veto.
5. **Reader** – the player would mostly read text, pick from cards or click a list of buttons on
   a panel: veto. Show a place with inhabitants, objects the player can act on and staged results.
   The built game is checked too: `ga verify` fails a game whose turns are mostly a worded choice
   menu (U28).
6. **Stepper** – the player carries out the domain's procedure step by step, each turn has one
   obviously right move, or the screen tells the player which move is right: veto. Put the procedure's laws in the
   world and give the player a problem they do not solve for them (see the plays-itself red flags
   in [experience first](references/mda.md)).

Each concept names the location, era, player verb and camera. Describe who or what moves on
screen, the targets of the player's actions, and the payoff the game should stage. Sketch two
different ways to frame the same decision. For example, a tactics board can show threats from
above, while a close inspection view can place the evidence and the disputed event in one shot.
Choose controls and a HUD that leave the action readable at the target play size. The card
examples show possible premises. Derive a fresh premise and give it a plain working title. Record the five catalogue IDs when preparing a portfolio submission.

At least two concepts must pass the separate reviewer's rubric. Mark the one you recommend and
say why in `concept.md`; the owner picks among the passing concepts, shown as cards (step 3 of
`ga next`). If the requested genre fails the veto, describe the
specific loop failure and offer the closest passing concept. From the matching [genre teardown](teardowns/),
pick one playable reference with a comparable core decision and payoff. In published `concept.md`
and `brief.md`, record its genre, mechanism, teardown path and comparison segment. Keep the
playable source and version in private working notes. Carry the reference into [play-first acceptance](../game-anything/references/acceptance.md).
Match the chosen genre card to
the [workflow ID](../ga-production/workflows/README.md#genre-card-routing), then pass the
concept and workflow to [production](../ga-production/workflow.md).

## Develop the Chosen Design

`design.md` holds, in this order:

**Experience targets.** The primary and secondary experience as moments a player would retell,
the dynamic behind each and the behaviour a recording would show, copied from the passing
concept with its rubric scores. Every later section serves these.

**Knowledge → mechanic table.** One row per skill rule:
`rule | the world object the player manipulates | the decision it creates | what the misconception does in play | the feedback that shows why`.
Name an object in the scene such as a cart, valve or courtier. In a card battler, give the
card a target in the world and stage its effect there. Name feedback the player can see or
hear in the world, such as a queue forming, a wall cracking or a customer leaving.

**Core loop** in one line: observe → decide → act → the world answers → read the result.
The loop should present consequential choices, whether they resolve per turn, per event or continuously.

**Opening.** What the player sees first, the one thing they can do, and how they learn it
by doing. They act on purpose within 30 seconds, with at most two controls introduced.
During the first minute, a new player should have met a meaningful decision, received a clear
response and seen what is at stake. Observe the normal opening before giving help.

**Beats.** Follow the rule dependencies. Give the player a safe first encounter, repeat under
pressure, stage a costly temptation and combine familiar rules. Introduce one new idea per
beat where possible and respect the two-concept ceiling.
Plan beats, difficulty, pacing and balance and write `design/levels.json` with `ga-level-design`.

**The hook (上头).** Aim for a game people want to replay. Teach the controls in the scene and let
the world's response reveal how the rules work (润物细无声). Design three nested loops and write each in
one line with its time scale:
- **Moment loop (seconds)**: act → instant, juicy answer in the world (ga-ux-flow feel tiers).
- **Run loop (minutes)**: a run, a day, a match or a level with rising stakes, a near miss that
  shows how close the player was, and a result screen staged as a ceremony.
- **Meta loop (hours)**: what persists and grows across runs (collection log, tech tree, city,
  roster, rank) and the next goal visible before the current one ends ("one more run").
Add variety the player can read (new situations, rare finds, rivals), choices that create
stories, and a reason to replay with a different strategy. The knowledge rides on all three:
it is what makes the moment land, the run succeed and the collection grow. The blind playtest
asks whether the player wanted another run; "no" is a P1.

**Rule granularity (the action grammar).** Express play as a small set of general verbs (often
move, speak/signal, interact, plus the genre's own: build, trade, aim…) acting on objects that
carry attributes, and let rules combine them, instead of one bespoke button per situation. Fine,
robust rules are what let strategies emerge, let agents find play humans did not script, and make
the same grammar the environment's action space for humans and agents alike. Systems depth comes
before visual polish: a beautiful world on thin rules is not immersive.
Give actions that share a verb the same explicit `type` in `legalActions()` and keep their
IDs stable per target. For example, two circuits can use `probe-input` and
`probe-output` with type `probe`.

**Win, lose, and recovery.** Losing must be possible through the misconceptions, legible
(the player can say why), and cheap enough to retry. Winning should take many decisions.

**Progress heuristic.** Define `progress(S)` in 0..1 as how close a careful player is to winning
(not just score). The search agent in `npx --no-install ga verify` uses it; a poor heuristic makes a winnable game
look unwinnable.

**Knowledge tags.** For each action, when it is `K:follow` and when `K:violate`. Tag the action
that acts out the misconception at the moment it would.

**Agent environment.** Name the capability, the longer-horizon task that exercises it and
the baseline to beat. Define the rules-based verifier, observations and legal actions, the
difficulty controls and the train/held-out split. Use the shared rules and test for leakage.
Follow [ga-environment](../ga-environment/workflow.md).

**Scope.** List what is in this build, what is a thin stand-in, what is later. Cut features,
never the gates.

**Visible response.** For each verb from [activity first](references/activity-first.md),
name the acting role, the target, the first visible response and the state it exposes. A rival
can change posture, a crew can move a load, or a system can show a physical state change. Plan
idle, action and recovery for the chosen cast. Select speech, gesture and instrument feedback
where each helps the player read the decision.

## Feel rules that apply to every genre

- Every action answers within a fraction of a second: motion, sound, a number that moves.
- The cause of every loss is visible on screen at the moment it happens.
- Show consequences in the world first, numbers second, words last.
- Randomness creates situations; it should not decide outcomes the player could not influence.
- Each beat leaves the player with one clear next goal on screen.
