# Compare a built campaign with its structure

Pin the structure template ID, version and digest with the build under test. For a template release, build two different fills of the same structure and verify both against that digest. List the required campaign phase IDs in `design/levels.json.beats[].id`, preserve their order, and compare them with ordered `phase()` transitions in uninterrupted successful replays. Verify that the last successful phase is the declared climax. Fail missing, unknown, skipped or reordered required phases. A checkpoint within a level can be recorded as a replay event while `phase()` continues to return the required ID.

Use `design/levels.json.beats[].rules` to map the slot IDs to `design/knowledge.json` and fill in the existing `kind`, `intendedDifficulty`, `newConcepts` and `goal` fields. Keep first introductions in eligible beat kinds. The current suite reads `beats` and aggregates random and noisy mortality by emitted phase, or samples informed turn-pressure replays at the declared checkpoints. Its minimum Spearman correlation depends on the number of usable points. Keep those thresholds, the opening survival check and the rule order checks. Structure tension is a planned dramatic curve and does not change the mortality or turn-pressure gate.

## Evidence from replays

| Measurement | Per-level method |
| --- | --- |
| Informed completion time | Record entry and objective completion on the authoritative gameplay clock. For live action use simulation ticks at the declared clock rate. For turn-based games use recorded active human pacing or a frozen human-calibrated action-time model on the informed trace. Count ordinary decision and interaction time, forced in-level animation and active rest activities. Exclude pause, menu dwell and harness execution time. Capture failures, skips and timeouts with entry denominators and censoring. Report median and spread for completed runs alongside completion rate. Compute the whole-game median from complete runs, since summing level medians can distort the answer. |
| New element appears | Arm an element witness for the first declared phase. Require a reached state presenting the new constraint, a legal player action under it and a rule-derived transition proving it was exercised. Mechanic witnesses record a new action's effect. Knowledge-rule witnesses record a boundary or relevant rule input and result. Combination witnesses record the coupled preconditions and joint effect. Pressure witnesses record the tightened limit actually binding a plausible alternative. Compare earlier traces and content for the same semantic element. A label, idle animation or emitted tag by itself supplies no witness. |
| Knowledge changes the outcome | At every promised rule and stage, classify a local success from the actual acceptance condition, such as a delivery made within limits, an in-range prediction, or a level clear. For recoverable teaching and rest levels measure the first scored attempt and eventual recovery separately. Measure paired informed and rule-ablated success and the paired difference, including confidence intervals and the two discordant counts. Record any campaign outcome differences and resource margins as supporting evidence. |
| Progression and pacing are observable | At meet, reach the first protected decision. At practise, change one relevant condition. At combine, show a case where varying either slot changes which joint action is valid. At transfer, vary the context and verify that a memorized earlier move fails on a held-out configuration. At each rest, exercise the specified low-cost or reversible action. Witness the midgame change and the climax through their state transitions, and review each ceremony in a normal-play recording. |

Replay through ordinary reset, legal actions and stepping. Record playable digest, campaign and policy versions, task family, seed, action sequence, phase, elapsed play time, local outcomes and witness inputs. Use the same scenario, seed, seat, opponent, budget and starting state for the policies. If normal full runs undersample a later phase, predeclare independent legal entry prefixes, replay them from reset and fork at the first reachable decision. Report conditional evidence alongside whole-game evidence and audit the snapshots or state hashes after replay. Missing decision opportunities fail the causal replay. Missing human clock evidence leaves the campaign pacing verdict pending.

A rule-ablated policy should have the same controls, execution competence, other rule models and planning budget as the informed policy. Remove the targeted inference from the policy or replace it with a specified plausible misconception. Leave the world's rule unchanged during this paired comparison. Audit leakage through search, progress heuristics and feedback gained before the fork. Separately run a same-seed, same-action rule counterfactual with one configured parameter or predicate changed. Require the expected state and acceptance difference at a real decision boundary. For example, replay a card value exactly at a comparator boundary and switch its inclusivity, or replay a scheduled action before and after increasing its declared delay. Ordinary transition results are the witness. Use alternate valid solutions and held-out configurations to test for memorized solutions.

## Human pacing and the two-fill verdict

Keep the local record at `qa/structure-pacing.json` for each build. Use version 2 with the
current `buildDigest` and `planDigest` from `details.structure`. Record the protocol's
`calibration.reference`, `calibration.frozenAt` and `calibration.minimumQualifiedCompletions`.
The reference identifies the protocol and its calibration results for the reviewer. Freeze
the qualification criteria, timing protocol and minimum sample before starting any attempt.

For each run record a unique `id`, an anonymous `player` ID, `cohort` (`first-play` or
`qualified`), `status` (`won`, `lost`, `draw` or `unfinished`), `entry: "ordinary"`
and `startedAt` as an ISO 8601 timestamp. Record `wallSeconds` from ordinary entry to
result or stop, and record disjoint `pauseSeconds` and `menuSeconds` within that span.
Active time includes thinking, interaction and forced in-level waits. Include all starts
in the distribution, including losses, draws, retries and incomplete attempts. Take the
first qualifying win from each anonymous player for the median and completed range.
Older elapsed-only version 1 records still display their recorded counts and timing as uncalibrated.
Model estimates stay in `routes[].estimatedSeconds`.

A `paced` result requires a current calibrated sample and a median of 900–1,200 active
seconds inclusive. The combined campaign requires both fills to be paced, both causal
replays to pass, and a common seed/phase/slot whose transfer branches produce different live
effects across topics. Each branch already tries the earlier successful action and shows why
it fails at transfer. Changing names or renderers alone gives no changed transfer effect.
Review the two ordinary suite runs, the timing protocol and the actual play evidence before
accepting a template.

## Calibration on both sides

1. Nominate existing playable games in several loop families. Review completed informed traces, a qualified player sample, meaningful first attempts and normal losses on a pinned healthy build before accepting it as a positive control. Use their current authored level budgets to calibrate the timing method and phase normalization. Short existing games can establish timing and witness error rates before any of the proposed campaigns ships. The first campaigns that are actually designed for 15–20 minutes supply the whole-game comparators for that duration.
2. Use controlled variants or fixtures from each healthy build and predeclare the failure they should expose. On the fast side, remove the relevant interaction, allow an early clear or let the new element be skipped. On the slow side, add a mandatory wait or increase the work until a qualified completion overruns the authored time. For outcome evidence, add an optional label-only rule, a rule-independent winning path and a mislabeled/reversed decision. Add a genuine strong-effect case as a positive control and a fake strong-effect case where the ablation also disables an unrelated action. This tests both equivalent outcomes and a spurious large difference.
3. Fit separate lower and upper bands on measured-to-target time by stage, using the healthy spread and the fast and slow controls. Choose cutoffs on the development controls by reporting false rejection of healthy builds and false acceptance of fast and slow builds separately. For outcome evidence, choose a minimum real paired effect and valid witness rate by stage and loop family where supported. Exercise the unrelated-action control against any abnormally large effect. Freeze cutoffs and minimum denominators before testing held-out builds, scenario families and seeds. Publish the held-out confusion counts by failure side, paired intervals bootstrapped by seed or scenario, and coverage including failed and censored runs. Overlap or inadequate support leaves the gate uncalibrated.
4. Keep the authored 8–12 required levels and 15–20-minute whole-session target as fixed bounds for the structure contract. Once timing and evidence cutoffs are supported by the held-out controls, fail on out-of-band time or absent causal witnesses and report each affected level, seed, rule and stage. Until then, report proposed metrics with raw counts and uncertainty inside difficulty diagnostics. An inconclusive diagnostic cannot certify structure compliance.
