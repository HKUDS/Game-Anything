# Rule evidence for groundTruth

Use [knowledge.schema.json](knowledge.schema.json) to put public rule cases in
`design/knowledge.json`. Give every rule a unique K ID. When adding
`ruleCases`, declare every rule's role.

- A deciding rule changes a goal or a choice. Give it a paired replay.
- A fixed condition governs the current game without being a variable skill.
  Explain the constraint in `fixedReason` and demonstrate it with a stock
  public replay. Include a case at the boundary when the rule has one.
- A background fact affects neither the objectives nor legal actions.

Work out the expected state readings independently from the cited rule and
the case's inputs. Use `boundary` to describe which model or assumption makes
that reading applicable. Use paths into `state()` for the observed world
value and the local acceptance predicate. The path `["$status"]` reads
`status()`. The world value and predicate need distinct fields.

```json
{
  "id": "inclusive-limit",
  "ruleId": "K1",
  "boundary": "Two 120-ohm branches at six volts yield 100 mA, the inclusive upper limit.",
  "seed": 2,
  "prefix": [],
  "actions": ["parallel"],
  "control": ["wait"],
  "observe": { "path": ["currentMa"], "expected": 100, "counterfactual": 25 },
  "goal": { "path": ["$status"], "equals": "won", "accepted": true },
  "flip": { "key": "layout", "value": "series" }
}
```

The paired replay resets to the same seed and uses the same public action IDs
after changing one scalar through `setStructureParameter(K, key, value)`.
The complete `structureParameters()` record must reflect only that change.
The independent control must keep its legal actions, state and outcome under
both configurations. The chosen actions may become unavailable under the
changed rule. The verifier then stops at the blocked action and measures the
state there. All stock actions must be legal within the game’s playtest budget.
A fixed condition omits `control`, `flip` and the counterfactual reading.

To use an existing [campaign witness](structure-witness.md), supply
`id`, `ruleId`, `boundary`, `witness: {seed, phase}`, and
`observe: {expected, counterfactual}`. Ground truth compares both independent
expected values against the current witness. The existing complete campaign
witness can also cover scheduled deciding rules. The policy win rates still
measure the practical cost of acting out each skill misconception. Older
unbound maps without structured cases keep their policy checks.

## Recording a learning claim

Before the practice session, register `learningAssessment` in the knowledge
map. Record `preparedAt` in UTC, a common public practice `seed`,
`scorePath` (an increasing score or `["$status"]` for wins), and
`mistakeRules` (a move contributes one mistake if tagged `K:violate` for
one or more of these rules). Supply:

- At least two `ablation` entries with different case seeds. Use direct
  deciding `caseId` references and specify a competing `comparison` replay
  of the same length from the same prefix. Each entry includes `alternatives`
  with at least two distinct values for the case’s single rule parameter,
  including its verified flip. `randomizationSeed` pins the selection. Each
  pair runs both sequences on stock and randomized rules. The mean
  stock acceptance gap must be positive and the randomized gap at most zero.
- A `transfer` object with a `caseId` for a different direct deciding
  case, plus `questionId`, the independent `question` to ask, and a
  `conditionPath`. Its seed is excluded from practice and ablation, and
  its observed decision condition must be absent from the practice traces.
  The answer is the independently worked `observe.expected` for that case.

For a declared `requirements.json.learningClaim`, save a local
`qa/ground-truth.json` record:

```jsonc
{
  "version": 2,
  "origin": "human",
  "buildDigest": "sha256:…",
  "inputDigest": "sha256:…",
  "player": "anonymous-player",
  "domainReviewer": "reviewer",
  "runs": [
    { "attempt": 1, "player": "anonymous-player", "seed": 1,
      "at": "2026-12-10T12:00:00Z", "actions": ["series"] }
    // Include attempts 2–5 in the same format and in time order.
  ],
  "transfer": {
    "attempt": 1, "player": "anonymous-player", "questionId": "transfer-current",
    "at": "2026-12-10T12:20:00Z", "answer": 100
  }
}
```

Copy the digests from `details.ruleEvidence.details.identity` in the result
of `ga verify <dir> --only groundTruth`. They bind the playable bytes and
current case, manifest, requirement, level-plan and local source inputs.
Remote source declarations and versions are included through the requirements.
Keep the QA record outside those inputs. The fifth attempt must score higher
and contain fewer mistakes than the first. The verifier recomputes those
measures, the matched ablation gaps and correctness against the registered
answer. A human reviewer checks the cited source,
the preregistration and whether the timestamped record represents the first
five actual attempts and the first transfer answer. Synthetic records use
`"origin": "synthetic"` and cannot satisfy a claim about players.
