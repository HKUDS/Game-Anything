# Environment card · Not One Atom (reaction 0.1.1)

- **Rules and build** · Game ID `reaction`, version 0.1.1. One rules file, `game/rules.js`
  (`window.GAME_RULES`), runs under `game/ga-kernel.js` in Node and in the browser. Headless entry:
  `node harness/cli/ga.mjs env games/reaction` (JSON Lines) or `--http 0`. Browser entry: `game/index.html`.
  `node harness/cli/ga.mjs build-id games/reaction` prints the build digest the numbers below belong to.
- **Capability** · `stoichiometric-planning`: balance a chemical equation from atom counts, then buy
  and pour reagents in the mole ratio so the limiting reagent covers an order after the still's
  stated percent yield, under a patience (turn) budget and a money budget. The repeatable decision
  is "which dial, which jar, how many scoops, when to pull the lever"; one order is 4–20 actions,
  one episode 1–6 orders. The consequence shows in the flask (reacting molecules, leftover excess
  ringed red), the bottle (actual product against the order line) and the purse.
- **Tasks and difficulty** · `GAME_RULES.task(difficulty, seed)` and `setup()` build a shop day.
  Difficulty 1 is one starter order (seeded one-jar recipe, target and patience, pre-balanced with exact stock). Difficulty 2: teach +
  balance orders. Difficulty 3: balance + mole ratio + percent-yield orders. Difficulty 4: ratio,
  yield, two-step blend and a tight climax order (stock = need + 1). Axes: whether dials are
  locked, coefficient size (up to 8), percent yield (50–100%), stock slack, patience pace and
  rent. Step budget 400 (`ga.json` playtest.maxSteps). Measured success is in the table below;
  the env suite picks the 20–80% window from the random policy (difficulty 1 lands in it).
- **Splits** · Seeds from `ga.json` env.tasks.splits: train 100000–199999, held-out
  400000–499999, showcase 700000–709999. Seeds are disjoint; the arena draws 64 seeds per split
  and difficulty. No selection history: the informed policy was written from the rules, not tuned
  on held-out seeds.
- **Observation and actions** · Single seat. `GAME_RULES.observe(S)` returns the current order
  (target mol, percent yield, pay, locked flag), coins, rent, reputation seals, patience, the last
  result and, per species, its side, atom-count vector over 11 elements, dial coefficient, scoops
  poured, stock, price and whether it is the ordered product. It does not expose the smallest
  balanced coefficients, the required scoops or future orders. Actions (13 ids): `pour-0..2`,
  `up-0..3`, `down-0..3`, `fire`, `wait` (idle; stokes the stove and spends patience). Legal
  actions come from `legalActions()`. Leak check (`counterfactual`): future orders, the reset seed
  and the kernel RNG vary while the current order, dials, flask and purse stay fixed; the env suite
  reports `no leaks` over 3 variants.
- **Verifier** · `GAME_RULES.verify(S)` returns `{ success, outcome, score, metrics }`.
  Success = all orders closed, at least one reputation seal left and coins ≥ rent at sundown.
  Score = coins − rent + 10 × delivered. Metrics: delivered, orders, coins, rent, wasted (mol of
  reagent lost to excess, misfires or discarded batches when a customer walks out).
  Reward is `progress()` deltas during play and the verified outcome at the end.
  The kernel rejects action IDs outside the legal list.
  A timeout (step budget) counts as a loss.
- **Known exploits and limits** · Rent is set from the day's orders (advance + 80% of their
  profit, rounded up), so skipping the last order cannot pay rent; this closed an exploit found
  while tuning. Percent yield is a fixed number per order, not derived from conditions; atom
  balance is checked exactly, product amounts use real-valued extent of reaction. Chemistry is
  restricted to 12 named reactions with conventional atomic masses from the cited table. The browser view only
  stages events; it never changes rules state.

Historical measurements before the starter recipe, target and patience were randomised.

| Frozen policy and version | Evaluation family and difficulty | Outcome or score | 95% interval and method | Independent seeds | Action/model budget |
| --- | --- | --- | --- | --- | --- |
| Legal random (harness `random`) | held-out, d1 | 49/64 won | 0.649–0.853, Wilson | 64 | 400 steps |
| Legal random (harness `random`) | held-out, d2 / d3 / d4 | 0/64 each | 0.000–0.057, Wilson | 64 each | 400 steps |
| Legal random (harness `random`) | train, d2 | 0/64 | 0.000–0.057, Wilson | 64 | 400 steps |
| Greedy immediate reward (env suite action-value table, 12 random train episodes) | held-out, d1 / d2 / d3 / d4 | 15/16, 0/16, 0/16, 0/16 | d1 0.717–0.989; others 0.000–0.194, Wilson | 16 per tier | 400 steps |
| Tabular learner (env suite delayed-outcome value table, same 12 episodes) | held-out, d1 / d2 / d3 / d4 | 16/16, 0/16, 0/16, 0/16 | d1 0.806–1.000; others 0.000–0.194, Wilson | 16 per tier | 400 steps |
| Informed reference `agents/informed.mjs` | held-out, d1 / d2 / d3 / d4 | 64/64 each | 0.943–1.000, Wilson | 64 each | 400 steps |
| Informed reference `agents/informed.mjs` | train, d2 | 64/64 | 0.943–1.000, Wilson | 64 | 400 steps |
| LLM adapter | not evaluated | — | — | — | — |

Commands (repo root):

```sh
node harness/cli/ga.mjs arena games/reaction --split heldout --n 64 --difficulty 1 --policies informed,random
node harness/cli/ga.mjs arena games/reaction --split heldout --n 64 --difficulty 4 --policies informed,random
node harness/cli/ga.mjs arena games/reaction --split train --n 64 --difficulty 2 --policies informed,random
node harness/cli/ga.mjs verify games/reaction --only env,groundTruth
node harness/cli/ga.mjs env games/reaction          # JSON Lines: reset / step / observe
```

Knowledge ablation (`verify --only groundTruth`): the informed browser agent wins 100%; agents that
take the misconception action whenever the rules offer it win 0% — K1 `violate` = pull the lever on
an unbalanced equation, K2 `violate` = keep pouring a reagent already at the amount the limiting
reagent needs, K3 `violate` = fire when theoretical yield covers the order but actual yield
(percent yield × theoretical) does not.

With the variable starter, legal random won 6/16 at d1 and 0/16 at each
higher difficulty in the paired environment check. The informed policy won
16/16 on each tier. On unlocked orders, firing also tests whether the brass
balance is level (K4).
