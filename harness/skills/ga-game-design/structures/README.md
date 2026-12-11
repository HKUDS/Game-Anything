# Template campaign structures

Each JSON file describes one reusable play sequence. The level IDs `l01` onward are also the proposed phase IDs. An act's `focus` is a production instruction. Levels name the player action and acceptance condition, the main new element and its relevant slot IDs. Keep terms and concrete domain values inside `examples`.

A slot defines a rule shape, the names and JSON types of the inputs a fill supplies, and its progression through play. A fill supplies all parameters under the same names, a claim with its applicable conditions, and a glossary of distinctive terms. Each example supplies a complete, independent fill for every slot. Parameter strings describing an operator or test are authoring data for selecting a bounded evaluator. Array order, units, nested fields and allowed operators need a template-specific content contract when the runtime is built.

| Shape | Relationship in play | Existing code that informed it |
| --- | --- | --- |
| `additive-combination` | Combine independently contributed amounts, possibly signed or vector-valued. | `card-duel/rules/calibration.mjs` adds two readings in one join mode. |
| `bottleneck` | The least available capacity limits all-or-nothing flow or caps actual service. | `production-chain/rules/domain.js` dispatches the minimum of stock, demand and capacity. |
| `classification` | Select a class, eligibility or effect from feature values or a keyed mapping. | `breeding-sim/rules/domain.js` maps latent states to visible traits. |
| `conservation` | Start from a reserve and account for every inflow and outflow or retained excess. | `production-chain/rules/domain.js` updates stock through make and send. |
| `delayed-cause` | Store a cause and evaluate its effect at a scheduled time or after a lag. | `policy-turns/rules/domain.js` advances delayed effects from command history. |
| `evidence-update` | Change a candidate set or belief using provenance, likelihood or a discriminating observation. | `breeding-sim/rules/domain.js` narrows parental candidates using observed outcomes. |
| `ordering-constraint` | Precedence, sorted rank or composition order determines legal or scoring outcomes. | `room-management/rules/domain.js` advances only the next requested operation. |
| `periodic-alignment` | Match phases within a cycle, accounting for offsets and elapsed time. | `timing-arcade/rules/domain.js` wraps time and constructs directional cue offsets. |
| `ratio-trade-off` | One input scales the effect or cost of another through a ratio, rate, product or nonlinear response. | `racing/rules/model.mjs` models a square-root speed limit from radius and grip. |
| `spatial-constraint` | A relationship between positions, edges, directions or regions determines legality or quality. | `grid-tactics/rules/geometry.mjs` supplies line-of-sight and intersection checks. |
| `threshold` | A comparison against a boundary changes an outcome. The comparator defines endpoint membership. | `courtroom-reaction/rules/domain.js` uses inclusive absolute tolerance. |
| `transformation` | Map an input state or representation to an output using an explicit operation. | `logic-puzzle/game/data/solver.mjs` applies lane transforms. |

Paths in the final column are relative to `harness/kits/genre-templates/`. Choose the shape that captures the main decision, then use parameters to specify its variant. A threshold can depend on a scaled quantity. An arrival can depend on both a delay and phase alignment.

| Stage | Required opportunity |
| --- | --- |
| Meet | Reach the first clear interaction where applying the slot changes a consequence. |
| Practise | Repeat the decision after a relevant condition changes. |
| Combine | Make a choice where at least two already familiar slot constraints matter together. |
| Transfer | Apply the relationship in a different configuration or with a changed boundary, without repeating the original solution. |

Run `node harness/skills/ga-game-design/structures/validate.mjs` from the repository root. It checks the live registry, schema, references, stage order, planned pacing and complete typed example bindings. It searches the skeleton's keys and values for the declared example topics and glossary terms after case, punctuation and Unicode normalization. For the action, card and city pilots it also compares each example's claim with the matching template knowledge statement. Review new fills for accurate claims, applicable conditions, consistent units and meaningful outcomes.

For a reusable campaign, build two reviewed topics from the same pinned structure. Run
`ga verify <dir> --only difficulty,groundTruth,coverage` on each build. Then run
`node harness/cli/lib/structure-witness.mjs <first-fill-dir> <second-fill-dir>` to check
both replays, a changed decision at a matched transfer slot, and qualified human pacing on
each build. Replays supply causal evidence while timing is pending. [Built-game evidence and pacing format](difficulty-check-proposal.md)
