# Price progression in actions

Plot what one action buys at the first encounter, first upgrade and final encounter. For 12, 18 and 24 HP, damage of 4, 6 and 8 gives three hits at every stage. Delay the middle upgrade and the same enemy takes five hits. Try one missed reward. If five hits exceed the safe attack windows, offer a recovery fight or move the upgrade earlier. If improvement should feel powerful, revisit a 12 HP enemy after the upgrade so the player can feel the two-hit kill.

Test a threshold on both sides. Raising damage from 6 to 7 against 18 HP still takes three hits. A jump to 9 saves a turn. Compare the saved turns over remaining fights against the turns spent earning the upgrade. Include overkill, downtime and the defensive option those resources could buy.

For short runs enumerate legal routes. In [Heron Tide](../../ga-game-design/examples/tide.html), Spring EWWEEWWW reaches 4, 6, 7, 10 after pairs of casts in Early and 4, 10, 15, 21 in Tuned. The gap opens on the first repeat. Lowering the target to ten would leave the streak broken. Change the trigger instead, then test mindless alternation and camping. Both EWEWEWEW and WWWWWWWW still miss 18 by one in Tuned.

For large spaces sample several openings with the same strategies and report the range. A best-known route is a lower bound on attainable score. A failed search alone cannot prove impossibility.

Use the [route comparison](../../ga-game-design/references/tide-review.md) to reproduce these values. For your own game, read the active difficulty settings, upgrade order and live damage or reward calculation. Compare observed values with the brief's targets. Label an invented target as a hypothesis. If a table predicts three hits but play takes four, trace armor, rounding and temporary effects before editing the table.
