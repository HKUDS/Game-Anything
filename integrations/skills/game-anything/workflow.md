# Game-Anything

For a new creation use [Guided creation](../../../modes/guided/creation.md). Choose [interaction design](../ga-interactions/workflow.md) or [game tools](../game-tools/cli.md) as needed. The host controls search and implementation. You can play a local sketch before preparing delivery files.

## Staged projects and release

Every game must meet the [product rules](references/product-rules.md); work by the
[working rules](references/working-rules.md).
In material published in this repository, describe references by genre and mechanism and put optional credits in the central acknowledgements. The product rules describe the reference-line exception for genre and style guidance. When a user names a reference, use it in the design process and in private notes for that user.
For an enhancement to a game the player already owns, use
[the mod workflow](../ga-mod/workflow.md).

Explore with `ga reuse <dir> --explore <id>` or write original code. Follow the [guided instructions](../../../modes/guided/creation.md) for adoption.

Start, resume or polish with [ga-start](../ga-start/workflow.md). Follow the current
stage printed by `ga next` and read its row here as needed. New Guided projects use
flow version 9: implement and verify a real playable path, then deliver without requiring
personal owner play. Run `ga verify <dir> --profile portfolio --level basic`.
Use `ga next <dir> --all` for the full current-stage checklist.

For version 9, the style and first-play approval instructions below are optional personal
review tools. They do not block basic delivery. At steps 7 and 8, use the current basic
report to check package safety, licensing, launch, physical input, core play and restart.
Preserve its unverified disclosures. Training, independent review and experimental claims
need their own evidence and receive no credit from a basic pass.

## What I Need Now

| Step | Current Stage | What to Read or Do |
| --- | --- | --- |
| 1 | Ask for every requirement at the start | Check host image tools and `ga art tier <dir>`. Ask once about the object, in-game judgement, need for a measured learning claim, audience, devices, run length, look and limits. In that same message, ask whether later style and first-play reviews are delegated; record `none`, `style` or `all` and the exact reply. In the device question, offer self-play, a class offline file or a student link and record the devices, school network and browser floor. For a separate device, check the private preview route before kickoff. A loopback URL is local. [Kickoff interview](references/interview.md) |
| 2 | Design the experience | Source deciding constraints and attach an independent review of a located passage, an ordinary and boundary or misconception pair, and a visible consequence to each passing card. Design the player’s memorable moment first. With agent support, sketch the task, public inputs and terminal witness. [Game design](../ga-game-design/workflow.md) · [Domain sourcing](../ga-domain/workflow.md) · [Agent environment](../ga-environment/workflow.md) |
| 3 | Let the person choose the concept | Show passing cards with one recommendation, both examples and their visible consequence. Record the choice and exact reply. Keep the signature event and its sound-off cue with the chosen hook. [Concept approval](../ga-game-design/workflow.md) |
| 4 | Write the art bible and choose the art route | Try the best available route and record what happened. Plan the decision, common mistake and decisive ending in `design/animation.md`. [Generated art](references/generated-art.md) · [Feedback plan](../ga-animation/references/planning.md#feedback-for-the-first-playable) |
| 5 | Add the template that carries the concept | Use the chosen knowledge shape and examples to identify the template slot or engine rule, then install the compatible look and bind the owner’s content. For a class, use the target devices, browser floor and network to choose the engine and assets. Offline play needs locally shippable runtime assets. [Material discovery and adoption](references/materials.md) |
| 6 | Make the art and offer an optional style review | Capture opening and contact with `ga shots <dir> --art`. Show one key-art still with the live frames from `ga checkpoint <dir> style --still <image>`. Point out the first term and the scene object it acts on. Check the declared device layouts and shipped languages. [Style approval](../ga-art-direction/workflow.md#approve-the-style) · [Checkpoint commands](../../../harness/README.md#checkpoint-commands) |
| 7 | Build and play | Inspect the opening, first decision, outcome and restart. Try alternative actions from the same start. Investigate surprises, edit and replay the same inputs on the changed build. Offer a personal review if requested. |
| 8 | Verify the build | Run `ga verify <dir> --profile portfolio --level basic` on the delivery build. Review the measured scope and disclose gaps. Use the independent review protocol for stronger claims. |
| 9 | Hand over the playable build | Give the owner the playable entry, concept, assumptions and art route. Include the source, accuracy boundary, rule checks and the scope of any measured human learning printed by `ga next`. For a class, include the file or verified student link, languages, tested devices, two-step instructions and unknowns printed by `ga next`. Copy **Not verified** or **尚未验证** verbatim. Ask once what should change first. After sending, record with `ga next <dir> --delivered <receipt.json>`. Start a new round with `ga start <dir> "<their reply, word for word>"`. |

## Ask once, at the start

Use the [kickoff interview](references/interview.md) to send one message in the owner's
language with a recommendation for each choice. In the device question, settle whether they
will play themselves, send an offline file, or share a reachable student link. Include the
devices, school network and oldest browser version in that reply. Keep the exact answer and
the announced defaults when you freeze `requirements.json` and write `design/kickoff.json`.

For optional personal reviews, write `delegation` as `none`, `style` or `all` and `delegationAnswer`
as the owner's exact reply in `design/kickoff.json`. Preserve that complete reply entry in
the `requirements.json` `userWords` text. At a later checkpoint, “you decide” or “你定”
permits style only with `style` or `all`, and first play only with `all`. Missing scope
means `none`; a fragment of an unrelated reply or silence does not grant delegation.
Record actual owner play with its stopping point whether or not reviews were delegated.

## Craft routing

Route work from the request at kickoff and revisit the route once the owner picks the concept.
Record who can make the first real move, the target device and the gesture. Confirm the owner
can reach the preview from that device, and observe the move at the first playable checkpoint.
For a separate device, check the private preview route before handing over the link. Load only
the applicable skills and bring the named play evidence to the slice. One builder can cover several
routes. For an existing build, use the observed defect to choose the route.

| Trigger | Role and timing | Read |
| --- | --- | --- |
| Scarce resources, rewards or a dominant action | Economy / Balance or Systems Design, before greybox tuning | [Economy and balance](../ga-economy-balance/workflow.md) |
| Opponents, allies or autonomous cast with gameplay decisions | Gameplay Programming with Systems Design, before the first encounter | [NPCs and opponents](../ga-npc-behavior/workflow.md) |
| Seeded maps, cases or encounters that affect play | Level Design and Engine / Tools Programming, before authoring the generator | [Procedural content](../ga-procedural-content/workflow.md) |
| Following camera, contact feedback or a decisive ceremony | Art Direction and Gameplay Programming, at style review for framing and at the printed quality-evidence step for full motion review | [Camera and game feel](../ga-camera-feel/workflow.md) |
| The first move uses touch, multiple input modes or remapping | Gameplay and UX check the target layout at style review and observe the first gesture on the intended device at greybox | [Controls and mobile play](../ga-input-controls/workflow.md) |
| Persistent runs, unlocks, Continue or a content migration | Gameplay and Build / Release Programming, before the first save format | [Saves and progression](../ga-save-progression/workflow.md) |
| Network players on separate devices | Author a server and seat client, test reconnection over sockets | [Online play](../ga-online/SKILL.md) |
| Distinct seats take turns or commit moves together | Systems and gameplay inspect the first active-seat move at first play; complete inactive-seat rejection, round resolution and seat-view evidence before final verification | [Multi-seat play](../ga-multi-seat/workflow.md) |
| Traversal, forces or contacts decide outcomes | Gameplay records a repeatable player maneuver for first play; complete measured limits and browser/headless replay before delivery | [Physics tuning](../ga-physics-tuning/workflow.md) |
| A slow opening, hitch, expensive asset set or busiest-scene workload | Gameplay and technical art measure a cold opening and a representative play route against the existing budgets before and after changes | [Performance](../ga-performance/workflow.md) |

## Verify and deliver

Version 9 community delivery needs a current basic report and an actually reachable
playable link or requested offline artifact. It does not require the owner to play,
four subjective grades, a 13/16 rubric or independent review. An experiment may still
require comparative evidence for its own claim; basic publication does not prove
originality, learning or effective component contribution.

For a full quality review, the slice rubric
still requires at least 13/16, no zero, real decisions at 2/2 and no other dimension more
than one point below the concept. Have the separate reviewer cite the current images in
`design/slice-scores.json` and explain the live object and both results in `artReview`.
Import the independent primary-device experience ticket and verify it. Complete
`qa/environment.json` and current environment evidence when agent support is enabled.
Keep the decision, rejection and reduced-motion plan in `design/animation.md`, then run
`ga checkpoint <dir> greybox --quality` for `qa/quality-review.json`. This captures
motion and result evidence and never supplies an owner verdict. All deferred evidence
must describe the current build. Reopen any personal checkpoint whose playable build changed.

Use `ga where <dir> --timing` for observed wall-clock stage intervals, including reply
waits; it does not report active model time or certify completion. Run `ga doctor <dir>`
to inspect the installed package. When an installation differs from its setup archive,
`ga verify` reports the file differences and stops; preserve the edits and reinstall the
intended package. An install without a usable baseline is `untracked`, not a verified
installation. Doctor does not establish a new baseline from the current files.

Ship translated tables for the declared locales. With agent support, match seeded play
between browser and headless, and supply legal actions, public observations, rewards, verifiers,
difficulty levels, train and held-out seeds, random and informed baselines and a run card.
With the knowledge claim, keep [sourced rules](../../../harness/README.md#learning-and-agent-evidence).
If the requirements additionally claim learning, record the same player's first and fifth runs,
randomized-rule ablation and a short transfer assessment outside the game.

The legacy auto/reviewed portfolio requires both claims, `zh-CN` and `en`, and evidence under the
[catalogue profile](../../../harness/README.md#catalogue-profile).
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
