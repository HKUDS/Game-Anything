# Green Wave

The task measures signal timing over twelve ten-minute periods. Spend up to
three changes per period on the common cycle, green splits and offsets, then
run traffic. The observation includes junction timing, flow counts, forecasts,
queue lengths, storage and the gridlock warning. Demand noise and rush timing
at unopened junctions are hidden. Two consecutive periods with a full block
end the run. Finish with average delay at or below 55 seconds per vehicle to
win. Score is 100 minus average delay, rounded to the nearest integer.

Difficulties run from 1 to 4 and default to 2. Train seeds are 100000–199999,
held-out seeds 400000–499999 and showcase seeds 700000–709999. The informed
policy in `agents/informed.mjs` compares reachable cycle lengths and allocates
the remaining edits to splits and offsets. It estimates spillback from the
observed queues, block storage, signal timing and expected arrivals. Random samples legal moves.
Run from the repository root.

```sh
node harness/cli/ga.mjs verify games/traffic --only env,determinism
node harness/cli/ga.mjs arena games/traffic --split heldout --n 48 --difficulty 4 --policies informed,random
```
