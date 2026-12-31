# Twelve Months at the Bank / 央行十二月

Capability: **lagged stabilisation**. Set a policy rate and forward guidance from where inflation and
jobs are heading, not from this month's print, so that a year of shocks (an oil spike, a demand
boom, a credit crunch) ends with inflation near 2%, unemployment near its natural rate and trust
intact. The rules are a small three-equation teaching model (IS curve with a two-to-three-meeting
lag, expectations-augmented Phillips curve, trust-anchored expectations) in `game/rules.js`; the
sourced rules K1–K5 are in `design/knowledge.json`.

| Setting | Value |
|---|---|
| Difficulty 0 | 6 meetings, shocks ×0.5, year-end inflation band ±0.95, unemployment ≤ 6.0%, trust ≥ 25 |
| Difficulty 1 | 9 meetings, shocks ×0.8, band ±1.1, unemployment ≤ 6.0%, trust ≥ 30 |
| Difficulty 2 (default, browser campaign) | 12 meetings, shocks ×1.0, band ±1.0, unemployment ≤ 5.9%, trust ≥ 35; first two meetings allow only quarter-point moves |
| Difficulty 3 | 12 meetings, shocks ×1.25, band ±0.8, unemployment ≤ 5.7%, trust ≥ 45 |
| Train | 100000–199999 |
| Held out | 400000–499999 |
| Showcase | 700000–709999 |
| Public input | month, months, stage (decide / press), rate, headline inflation, core inflation, unemployment, inflation expectations, trust, last promise, news key, the last three rate moves still in the pipe, and the year-end band. The output gap, the real-rate history that drives it, future shocks and the RNG are hidden. |
| Actions | Decide stage: `cut-50`, `cut-25`, `hold` (idle), `hike-25`, `hike-50` (rate stays within 0–12%). Press stage: `say-tighten`, `say-steady`, `say-ease`, `no-comment` (idle). One meeting = one decision + one press answer. |
| Reward and verifier | Each month: (previous squared loss − new squared loss) / 10, where loss = (inflation − 2)² + (unemployment − 4.5)². ±1 on a win or loss. Loss: headline ≥ 8.5% (spiral), unemployment ≥ 8.5% (recession), trust 0, or a year end outside the bands (checked on today's values and the two-meeting forecast). `verify` reports success, outcome, score = 100 − summed loss, and inflation / unemployment / trust / broken promises. |

Baselines. `agents/informed.mjs` sees only the observation: it projects core inflation and
unemployment two meetings ahead using the visible move history, current expectations and news. It moves
toward the Taylor (1993) rate, gives guidance in the same direction and never breaks it.
`agents/ablated.mjs` is the historical comparison policy: it reacts
to the headline print, ignores the pipe and treats guidance as cheap talk.

Held-out results, 128 tasks per difficulty (2026-12-02, game digest `3c7c0fa7…`):

| Difficulty | informed | ablated | random |
|---|---|---|---|
| 0 | 128/128 (100%) [97.1, 100] | 78/128 (60.9%) [52.3, 69.0] | 99/128 (77.3%) [69.4, 83.7] |
| 1 | 112/128 (87.5%) [80.7, 92.2] | 0/128 (0%) [0, 2.9] | 40/128 (31.2%) [23.9, 39.7] |
| 2 | 87/128 (68.0%) [59.5, 75.4] | 0/128 (0%) [0, 2.9] | 6/128 (4.7%) [2.2, 9.8] |
| 3 | 36/128 (28.1%) [21.1, 36.5] | 0/128 (0%) [0, 2.9] | 0/128 (0%) [0, 2.9] |

The knowledge ablation removes the informed advantage at every difficulty above 0. Browser and
headless play run the same `rules.js` through `ga-kernel.js`.

```sh
node harness/cli/ga.mjs verify games/monetary --only env,determinism,outcome,groundTruth,difficulty
for d in 0 1 2 3; do
  node harness/cli/ga.mjs arena games/monetary --split heldout --n 128 --difficulty $d \
    --policies informed,games/monetary/agents/ablated.mjs,random
done
```
