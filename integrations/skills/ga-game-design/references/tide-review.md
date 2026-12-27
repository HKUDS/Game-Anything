# Heron Tide play notes

Open [the game](../examples/tide.html) beside its [rules](../examples/tide.js). E means East (D), W means West (A). Each row starts fresh. Try early selects the prototype, unwinnable on Spring and Neap. Try tuned restores the revised rule. The target stays at 18.

| Tide and route | Early | Tuned | What to inspect |
| --- | ---: | ---: | --- |
| Spring EWWEEWWW | 10 | 21 | Cast three changes from theft to +4. Cast four still punishes staying. |
| Spring EWEWEWEW | 17 | 17 | Automatic switching misses the streak. |
| Neap EWWEEWWW | 11 | 18 | East on four draws a dive on five. |
| Neap EWWEWEEW | 13 | 21 | Switch on five and watch the threat follow the rich catch. |

Only the shoal threshold for attracting a dive changes from one to three. With two banks and eight inputs there are 256 routes per chart. On Spring and Neap, Early peaks at 17 and 16 respectively. Tuned peaks at 21 on both, with 46 Spring and 41 Neap routes reaching the target. These are route counts, not player success rates.

## Does the forecast matter?

On the first two charts, taking a strictly smaller catch never improves the best reachable finish. Try Next tide twice from Spring. Flood changes only cast seven from 1/2 to 3/3. After EWWEEW you have 15. West pays four but summons a dive over the final three. Switch East on eight and finish at 20. Instead take East for three on seven and West for three on eight to finish at 21. This is a reason to look ahead even with a safe lead. Flood has one winning route in Early and 43 in Tuned.

The source checkout regression runs with `node --test harness/cli/test/design-tide.test.mjs` after installing project dependencies and Chromium. It enumerates all three charts and plays selected routes through the browser at 390 × 740. The comparison establishes attainable streaks and a reason to adjust tactics. Independent player comprehension and willingness to replay remain open.
