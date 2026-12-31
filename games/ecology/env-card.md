# Ten Winters

The task measures lagged population control. Difficulties 0, 1, 2 and 3 last
3, 5, 8 and 10 years respectively. The environment defaults to 2. Each spring
and autumn, spend up to two ranger days on the herd, the wolf pack or the meadow.
End the season to advance the food web. Keep at least 15 deer, 2 wolves and
25 meadow points through the final winter. Each completed season scores one
point. Winning adds the full season count again.

The observation includes the census history, forage, grazing capacity, supplies,
remaining time and the forecast for the current decision. Later weather and
population noise are hidden. The informed policy in `agents/warden.mjs` uses
stock, food and predator ratios. Random samples legal moves.

Train seeds are 100000–199999, held-out seeds 400000–499999 and showcase seeds
700000–709999. Run from the repository root.

```sh
node harness/cli/ga.mjs verify games/ecology --only env,determinism
node harness/cli/ga.mjs arena games/ecology --split heldout --n 48 --difficulty 3 --policies informed,random
```
