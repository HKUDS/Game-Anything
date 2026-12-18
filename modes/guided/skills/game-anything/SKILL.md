---
name: game-anything
description: Guided mode only, after ga start selects Guided. Make an original browser game whose outcomes follow the real rules of its domain. Use for a new Game-Anything package, owner checkpoints, playable feedback and release. Agent training is enabled by default. Not for quizzes, lesson apps or copies of existing games.
---

# Game-Anything

Every game must meet the [product rules](references/product-rules.md); work by the
[working rules](references/working-rules.md).
In material published in this repository, describe references by genre and mechanism and put optional credits in the central acknowledgements. The product rules describe the reference-line exception for genre and style guidance. When a user names a reference, use it in the design process and in private notes for that user.
For an enhancement to a game the player already owns, use
[the mod workflow](../ga-mod/SKILL.md).

Start, resume or polish with [ga-start](../ga-start/SKILL.md). Follow the current
stage printed by `ga next` and read its row here as needed.

## What I Need Now

| Step | Current Stage | What to Read or Do |
| --- | --- | --- |
| 1 | Ask for every requirement at the start | Check host image tools and `ga art tier <dir>`. Ask once about the object, in-game judgement, need for a measured learning claim, audience, devices, run length, look and limits. In the device question, offer self-play, a class offline file or a student link and record the devices, school network and browser floor. For a separate device, check the private preview route before kickoff. A loopback URL is local. [Kickoff interview](references/interview.md) |
| 2 | Design the experience | Source deciding constraints and attach an independent review of a located passage, an ordinary and boundary or misconception pair, and a visible consequence to each passing card. Design the player’s memorable moment first. With agent support, sketch the task, public inputs and terminal witness. [Game design](../ga-game-design/SKILL.md) · [Domain sourcing](../ga-domain/SKILL.md) · [Agent environment](../ga-environment/SKILL.md) |
| 3 | Let the person choose the concept | Show passing cards with one recommendation, both examples and their visible consequence. Record the choice and exact reply. Keep the signature event and its sound-off cue with the chosen hook. [Concept approval](../ga-game-design/SKILL.md) |
| 4 | Write the art bible and choose the art route | Try the best available route and record what happened. Plan the decision, common mistake and decisive ending in `design/animation.md`. [Generated art](references/generated-art.md) · [Feedback plan](../ga-animation/references/planning.md#feedback-for-the-first-playable) |
| 5 | Add the template that carries the concept | Use the chosen knowledge shape and examples to identify the template slot or engine rule, then install the compatible look and bind the owner’s content. For a class, use the target devices, browser floor and network to choose the engine and assets. Offline play needs locally shippable runtime assets. [Material discovery and adoption](references/materials.md) |
| 6 | Make the art and let the person approve the style | Capture opening and contact with `ga shots <dir> --art`. Show one key-art still with the live frames from `ga checkpoint <dir> style --still <image>`. Point out the first term and the scene object it acts on. Check the declared device layouts and shipped languages. [Style approval](../ga-art-direction/SKILL.md#approve-the-style) · [Checkpoint commands](../../../../harness/README.md#checkpoint-commands) |
| 7 | Build the first playable and let the person play it | Share the unverified local link via `ga serve <dir> --json` first. For formal review run the quick check and `ga verify <dir> --only copy`. Replay both rule examples, record their visible results and have an independent reviewer play both endings. For a class, try the first move from the actual student file or reachable link before the existing owner play session. Inspect the motion evidence from `ga checkpoint <dir> greybox`, then ask the owner to play for two minutes or to their first result. [Play capture and review](references/acceptance.md#shared-play-capture) |
| 8 | Verify the build | Run `ga verify <dir>`, address failures and keep its disclosure. For offline classes, check the current export receipt for the same file, covering first input, result and restart. [Six verification categories](../../../../harness/README.md#default-verification) |
| 9 | Hand over the playable build | Give the owner the playable entry, concept, assumptions and art route. Include the source, accuracy boundary, rule checks and the scope of any measured human learning printed by `ga next`. For a class, include the file or verified student link, languages, tested devices, two-step instructions and unknowns printed by `ga next`. Copy **Not verified** or **尚未验证** verbatim. Ask once what should change first. After sending, record with `ga next <dir> --delivered <receipt.json>`. Start a new round with `ga start <dir> "<their reply, word for word>"`. |

## Ask once, at the start

Use the [kickoff interview](references/interview.md) to send one message in the owner's
language with a recommendation for each choice. In the device question, settle whether they
will play themselves, send an offline file, or share a reachable student link. Include the
devices, school network and oldest browser version in that reply. Keep the exact answer and
the announced defaults when you freeze `requirements.json` and write `design/kickoff.json`.

## Craft routing

Route work from the request at kickoff and revisit the route once the owner picks the concept.
Record who can make the first real move, the target device and the gesture. Confirm the owner
can reach the preview from that device, and observe the move at the first playable checkpoint.
For a separate device, check the private preview route before handing over the link. Load only
the applicable skills and bring the named play evidence to the slice. One builder can cover several
routes. For an existing build, use the observed defect to choose the route.

| Trigger | Role and timing | Read |
| --- | --- | --- |
| Scarce resources, rewards or a dominant action | Economy / Balance or Systems Design, before greybox tuning | [Economy and balance](../ga-economy-balance/SKILL.md) |
| Opponents, allies or autonomous cast with gameplay decisions | Gameplay Programming with Systems Design, before the first encounter | [NPCs and opponents](../ga-npc-behavior/SKILL.md) |
| Seeded maps, cases or encounters that affect play | Level Design and Engine / Tools Programming, before authoring the generator | [Procedural content](../ga-procedural-content/SKILL.md) |
| Following camera, contact feedback or a decisive ceremony | Art Direction and Gameplay Programming, at the style review for framing and greybox for motion | [Camera and game feel](../ga-camera-feel/SKILL.md) |
| The first move uses touch, multiple input modes or remapping | Gameplay and UX check the target layout at style review and observe the first gesture on the intended device at greybox | [Controls and mobile play](../ga-input-controls/SKILL.md) |
| Persistent runs, unlocks, Continue or a content migration | Gameplay and Build / Release Programming, before the first save format | [Saves and progression](../ga-save-progression/SKILL.md) |
| Distinct seats take turns or commit moves together | Systems, gameplay and environment check the live active-seat move, inactive-seat rejection, round resolution and seat view at greybox | [Multi-seat play](../ga-multi-seat/SKILL.md) |
| Traversal, forces or contacts decide outcomes | Gameplay and environment record a repeatable maneuver with measured limits and browser/headless replay before tuning | [Physics tuning](../ga-physics-tuning/SKILL.md) |
| A slow opening, hitch, expensive asset set or busiest-scene workload | Gameplay and technical art measure a cold opening and a representative play route against the existing budgets before and after changes | [Performance](../ga-performance/SKILL.md) |

## Verify and deliver

Ship translated tables for the declared locales. With agent support, match seeded play
between browser and headless, and supply legal actions, public observations, rewards, verifiers,
difficulty levels, train and held-out seeds, random and informed baselines and a run card.
With the knowledge claim, keep [sourced rules](../../../../harness/README.md#learning-and-agent-evidence).
If the requirements additionally claim learning, record the same player's first and fifth runs,
randomized-rule ablation and a short transfer assessment outside the game.

The portfolio requires both claims, `zh-CN` and `en`, and evidence under the
[catalogue profile](../../../../harness/README.md#catalogue-profile).
Run `npx --no-install ga verify <dir>` on the candidate. The full run puts its **Not verified**
or **尚未验证** block at the end of the output and `qa/verification.json`. It lists every `NOT_RUN` or `PENDING` suite,
why it is outstanding and how to rerun it. It also names the standing limits covering real
players' learning, long sessions and devices outside the platforms declared in `ga.json`.
Keep independent requirement, art and first-play evidence tied to that build. For delivery,
provide the browser and headless launch commands, locale links, check results, the play-first
record and the owner verdict. Copy the block as-is into the hand-over message
with the playable entry. Ask once whether the direction is right and what should change first.
Any grade below B blocks release. When asked to publish,
run `npx --no-install ga verify <dir> --profile portfolio --level auto` for Auto admission and confirm the [release conditions](references/acceptance.md#four-grades-and-the-release-floor).

### Classroom delivery

Write a real-input route in `qa/offline-route.json` using `ga export --help`. At the first
playable, run `ga next <dir> --classroom-export zip` for an offline file, or use `html` when
students need a single file and the export passes. The command runs the same exporter as
`ga export`. It opens the student file offline and records first input, result and restart
for the declared devices and languages. For a link, run `ga next <dir> --classroom-link <student-url>`
to try the first move at the actual entry. Use a link the school network can open.

After the full verification, use the file or link `ga next` prints for this round and include
its languages, tested device/browser combinations, two-step guide and unknowns. Check the
actual file or link from the lowest target device on the intended network when available.
Describe browser emulation and physical-device results as measured. For a file, copy the
`artifact` and `artifactSha256` from `deliveryIdentity` in `ga next <dir> --json`. For a link,
copy `link` from the same object. Keep the other identity fields and add `version: 1`,
`verifiedAt` and `route: "offline-file"` or `"classroom-link"` as appropriate. Record the
receipt after sending. Each polish round needs a fresh classroom trial and handover.
