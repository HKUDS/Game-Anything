# Action RPG environment

Read a drive's frame, reach its contact, avoid the guard and choose a fitting for later rooms. All ten campaign phases use the same deterministic browser rules. The current observation exposes the position, guard footprint, open window, legal contact group, required direction, fitting, stamina and current deadline. Future layouts and private RNG are excluded.

## Interface

Version 1 Game API and a single-seat headless environment. Each decision consumes one beat. The entry task starts at or beside a contact pad with one latch to release and a seeded room, frame and deadline. Higher tiers and ordinary browser play verify a win on the final latch of the tenth room. Verifier metrics include released drives, stamina and decision count. A loss follows a depleted stamina meter or an expired room clock.

The browser seed-one opening teaches the first strike and dodge. Tasks use train seeds 100000–199999, held-out seeds 400000–499999 and showcase seeds 700000–709999. Held-out tasks reserve a different final frame. Tiers vary stamina, wraps and open windows.

Train on `family-front`, validate on `family-offset`, and hold out `family-back` and `family-mirror`. The families rotate and mirror the active drive in the entry drill or the final drive in the ten-room trial. The ten-room trial retains the same opening.

The informed policy reads visible contacts, the guard and both available aim lines with the same slot resolver. The random baseline samples legal actions.

```sh
node harness/cli/ga.mjs env <package>
node harness/cli/ga.mjs arena <package> --n 8
node harness/cli/ga.mjs arena <package> --split heldout --difficulty 2 --n 8
```
