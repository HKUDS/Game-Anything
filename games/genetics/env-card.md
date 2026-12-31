# What Will Bloom / 开什么花

A greenhouse breeder fills a season of snapdragon orders. Each order names a flower (colour, petal
form, height) and some orders also want a seed line whose seeds all come up true. The agent picks a
plant, then cross-pollinates it with another pot or selfs it; seedlings fill empty pots. It can hand a
plant over, compost it, put it back, or wait a week. The rules decide the outcome by Mendelian
genetics: incomplete dominance for colour (red × ivory gives pink), recessive frilly petals and dwarf
height that can hide in carriers, independent assortment of height, and linkage between the colour
and petal genes whose phase (cis or trans) is only on the label. A seed-line order grows out 12 seeds
from the delivered plant; one off-type seedling loses the season.

| Setting | Value |
|---|---|
| Capability | `cross-planning` |
| Scenarios | `season` uses the regular order sequence. `shuffled` permutes those orders with the same inheritance rules, deadlines and seed-line tests. |
| Difficulty d (1-4) | The first d orders of the season: 1 pink (red × ivory); 2 + dwarf from tall carriers, seed line; 3 + twins' red frilly plant, linkage phase, 5-week deadline, strikes; 4 + merchant's tall seed line proved by a test cross, 9-week deadline. In the environment an order without a deadline gets 12 weeks for pink and 8 for dwarf |
| Default difficulty | 4 |
| Train | 100000–199999 |
| Held out | 400000–499999 |
| Public input | Week, weeks left (-1 = no deadline), strikes and limit, order index and count, orders filled, the wanted colour / petal / height / seed line, the picked pot, and for each of 10 pots: colour shown, frilly, dwarf, petal and height labels (what the pedigree proves), linkage phase label, test-cross counts, parents, stock or bred. Hidden alleles and future stock are not observed. |
| Actions | `pick-0..9` pick a plant; `cross-0..9` dust its pollen on another pot; `self`; `deliver`; `compost`; `drop` put it back; `wait` advance a week (idle). 40 bench chores also end a week. |
| Reward and verifier | +0.25 per filled order, +1 when the season is complete (`won`), -0.1 per wrong flower on strike orders, -1 on a loss (deadline passed, 3 strikes, or a seed line that does not breed true). Score = filled - 0.25 × strikes. Metrics: filled, strikes, week. |

The pink order places the two parents in two distinct seeded pots. Read the occupied
positions before picking a plant. Restocking preserves these positions. The interactive
tutorial keeps its fixed opening.

Baseline policies: `informed` is `agents/informed.mjs`, a rule-aware planner that reads only the public
observation (cross red × ivory for pink; self or cross height carriers for dwarf; self the parent
whose phase label puts red and frilly on the same chromosome; test-cross a tall candidate against a
dwarf tester before selling a seed line; keep four pots free). `random` is uniform over legal actions.
`greedy` and the browser `noisy` / `misconception` agents are the harness's own.

Leak check: `env.counterfactual` reseeds the kernel RNG, changes the seed, flips hidden alleles of plants
whose labels leave them open, swaps the unknown phase of double heterozygotes and changes later
customers' stock; the observation must stay identical.

Historical held-out results from 2026-12-03, before pot randomisation.
The original `shuffled` control replaced inheritance and grow-out with coin flips.
To reproduce that control use the game at commit `a3282df`. The current
`shuffled` challenge permutes orders and the results below do not describe it.

| Scenario | d1 informed / random | d2 | d3 | d4 |
|---|---|---|---|---|
| season | 40 / 18 | 40 / 4 | 39 / 1 | 26 / 0 |
| shuffled (ablation) | 40 / 19 | 0 / 0 | 0 / 0 | 0 / 0 |

```sh
node harness/cli/ga.mjs verify games/genetics --only env,determinism
node harness/cli/ga.mjs arena games/genetics --scenario season --difficulty 4 --n 40 --split heldout
node harness/cli/ga.mjs arena games/genetics --scenario shuffled --difficulty 4 --n 40 --split heldout
```
