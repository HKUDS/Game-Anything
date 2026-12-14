# Generate an environment card

For guided projects with agent support, use the selected concept's `card.agent` object as the basis
for `qa/environment.json`. Keep the capability and case family IDs. The capability must also be in
`ga.json.env.capabilities`. Add version 1 and the simulation limits. Give each family a descriptor
from the current env subset's `details.tasks` and its expected verifier output.

```json
{
  "version": 1,
  "capability": "deadline-sequencing",
  "task": "Complete the order by sequencing work at the preparation stations.",
  "publicInputs": "The active order, remaining time and each station's readiness.",
  "legalActions": "Move between stations and start the work allowed at that station.",
  "shortcut": "Repeat a fixed station order despite changes to the second order.",
  "caseFamilies": [
    {
      "id": "closing-slot",
      "case": "A late order needs the only oven slot before the deadline.",
      "sample": { "seed": 100000, "split": "train", "scenario": "shift", "difficulty": 0 },
      "expected": { "success": true, "outcome": "won", "score": 7 }
    },
    {
      "id": "shared-tray",
      "case": "One tray serves two overlapping orders with different expiry times.",
      "sample": { "seed": 400000, "split": "heldout", "scenario": "shift", "difficulty": 2 },
      "expected": { "success": false, "outcome": "lost", "score": 3 }
    }
  ],
  "terminalWitness": "The verifier counts completed orders and checks the delivery deadline.",
  "limits": "The simulation covers one shift and a fixed set of stations"
}
```

Use your own measured descriptors and expected results. Use at least two scenario or difficulty
settings so the same task setting cannot witness both families. Omit `scenario` if the environment
has no named scenario. The recorded samples witness the terminal verifier. The suite separately
measures task diversity, opening-only replay, the difficulty window, privacy and browser parity.

Run `ga verify <dir> --only env --details` in the package workspace. When the checks pass and the
witnesses match, the CLI derives `env-card.md` from the structured record and the current result.
The card prints aggregate scope and omits sample seed IDs. Keep the raw report and plan with QA.
For a family-holdout claim, add `"research": "family-holdout"` only after configuring named train
and held-out families and exact browser win and loss replays. Greybox approval then requires
measured support for that claim. The resulting scope covers those family checks. Report policy
comparisons and learning separately from the environment card. [Run card guide](../../../../../harness/agent-api/docs/RUN_CARD.md)
