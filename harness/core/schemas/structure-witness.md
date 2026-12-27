# Campaign structure witness

A game can opt into the built-in campaign structure contract in
`design/levels.json`. Pin `structure: { id, version, sha256 }` to the installed
`integrations/skills/ga-game-design/structures/<id>.json`. Hash the exact file bytes and
write the lowercase hex digest. Keep the required phase IDs in their original
order, end with a climax beat, map the scheduled slot IDs to unique entries in
`design/knowledge.json`, and declare planned pacing and new concepts. Campaigns
with no receipt keep their ordinary difficulty and requested duration.

The stock browser entry exposes three optional methods on the [Game API](game-api.md):

```js
structureWitness()                     // JSON case inputs for the currently shipped fill
structureParameters()                  // { K1: { limit: 10 }, K2: { /* … */ } }
setStructureParameter(slot, key, value) // update a single scalar input to the live evaluator
```

Keep witness data in the playable package. `structureWitness()` must return
plain JSON, without stepping or configuring the game. The parameter reader must
include the active slot parameters. The setter targets exactly one scalar
input to the evaluator already used in normal play. It must leave the current
state, campaign clock, other rules and unrelated actions intact. Reset must
restore the shipped configuration. Keep this hook in the verification API and
off the player's controls. Normal play and the headless environment use the
same rules implementation.

A witness for one fill has this shape. Each route includes every required
phase, slot case and new element. The following shows one case and one element
from a route.

```js
{
  version: 1,
  structure: { id, version, sha256 },     // same receipt as design/levels.json
  fill: 'example-a',                      // versioned content identifier for this build
  estimate: { model: 'fixed action time', secondsPerAction: 3.5 }, // optional
  routes: [{
    seed: 1000,
    actions: ['choose-left', 'lock', /* … */], // ordinary action IDs through a win
    cases: [{
      phase: 'l01',
      id: 'K1',
      at: 0,                        // zero-based index of the first decisive move
      length: 1,                    // length of the successful slice of actions
      misread: ['choose-right'],     // plausible competing move from the same state
      control: ['wait'],             // third action, independent of this slot
      accept: { path: ['local', 'passed'], equals: true },
      effectPath: ['local', 'measured'],
      conditionPath: ['local', 'target'],
      flip: { key: 'limit', value: 9 }
    }],
    elements: {
      l01: {
        id: 'K1', slot: 'K1',        // the authored new element and one of its slots
        conditionPath: ['local', 'target'], present: 10,
        effectPath: ['local', 'measured']
        // For active rests also give restAt (action index) and restPath (affected field).
      }
    }
  }]
}
```

- Use distinct uint32 seeds for multiple routes in a fill. Suitably different
  fills ship in independently built packages with the same structure identity.
  Run the checks on both. Test at least two valid solutions where the design
  supports them. Each shipped package verifies its own routes.
- Pick reachable cases within the configured full episode action budget. Each
  case forks at a different or shared index in the route. The checker reaches
  the fork again from reset, then checks snapshot restoration between branches.
  It executes the correct slice and misread under the shipped rule. They start
  with different moves, whose tags must agree with observed success and failure.
  Use a local acceptance field from ordinary scoring and a distinct world
  value. Preserve the measured result long enough to observe it on the last
  action in the slice. Use a separate local commit if preparation has several
  steps. The independent control shares the same fork and must remain legal
  with the same effects when the changed rule is active.
- Use a single scalar change that crosses the live boundary. The checker runs
  the correct action IDs again with that value. Record legality changes for
  the tested actions and require a changed world value and local result. If a
  newly illegal move prevents the rest of that branch, it stops at the
  blocked move and records the state there. Legitimate changes to general
  action permissions need a narrower independent case.
- At practise and transfer, the same condition field must show a different
  value than it did at the earlier fork for that slot. At transfer, the misread
  must try the earlier correct first action in the changed context. Use the
  optional `from` field to identify a specific earlier phase for that slot.
  At a multi-slot combination, supply one fork index and one correct action slice
  for all combining slots, with an independent flip for each slot.
- For the new element, use a decision condition that was absent in earlier
  phases of that route and a field where the correct and misread effects
  differ. Use an actual rule input and result, such as a target, allowable
  load or resource gain. At active rests, reference a reversible or
  restorative move in the route with an observable effect in that phase.
  Keep the visible and audible cues in the normal presentation layer.

Difficulty keeps its existing deaths or turn-pressure checks and compares the
phase sequence of the authored and sampled winning routes. Ground truth
keeps its whole-episode misconception comparison. Coverage keeps its held-out
headless sample and also requires the live witnesses for bound campaigns.
The three suites share a measurement result in the same verification run.
Its `details.structure` contains the playable and level-plan digests, the
receipt, the fill, routes, route phase order and outcomes, paired branch
effects and introduced elements. Difficulty also reports phases in sampled
informed wins. Route diagnostics count unchanged actions and
consecutive repeated actions with at most one non-idle option. These are leads
for investigating padded wins. The existing minimum winning move count and
statistical floors still apply. A successful route within budget on a missed
search seed proves that seed was feasible. Other misses remain undetermined.

## Human pacing

Keep local timing in `qa/structure-pacing.json`, tied to the current playable and
level-plan digests. Version 2 records ordinary-entry attempts, pause and menu
intervals, anonymous participants, outcomes and a predeclared calibration
protocol. Version 1 elapsed-only records remain diagnostic. The two-fill
campaign verdict needs successful stock replays, a changed decision at a
matched transfer slot, and a qualified active-time median of 900–1,200 seconds
on both fills. See the [evidence procedure](../../../integrations/skills/ga-game-design/structures/difficulty-check-proposal.md#human-pacing-and-the-two-fill-verdict).
