# Street Band

The task measures functional harmonisation in time. Pick a chord or vamp on
each bar. The lead sheet exposes the current melody note, the next two notes
and their phrase roles. Difficulty 1 uses two verses with half and full cadences
and a 20-tip target. Difficulty 0 retains the guided warmup. Previous voices, streak, crowd, tips and the target
are visible. Later notes and the random state for extensions are hidden.
Keep the crowd above zero and finish the set with at least the target tips.
The score is tips. The verifier also counts clean bars, faults and cadences.

Difficulties run from 0 to 3 and default to 1. Train seeds are 100000–199999,
validation seeds 200000–209999, held-out seeds 400000–499999 and showcase
seeds 700000–709999. The informed policy in `agents/informed.mjs` uses
`agents/theory.mjs` to score chord sequences over the visible bars. Random
samples legal moves. Run from the repository root.

```sh
node harness/cli/ga.mjs verify games/harmony --only env,determinism
node harness/cli/ga.mjs arena games/harmony --split heldout --n 48 --difficulty 3 --policies informed,random
```
