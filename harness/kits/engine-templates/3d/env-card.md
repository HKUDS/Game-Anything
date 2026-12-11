# Timed spatial capture

Use the movement and turn actions to line up with the scout and reach the keeper. Fire bolts
at the scout and time the capacitor pulse against the open shield. Stand inside the relay
ring to capture it. Observations include your heading, armor, clock, charge, visible shield
phase and the scout's position when visible.

Start the runner with `ga env .`. The training split uses seeds 100000–199999 and the held-out
split uses 400000–499999. Try held-out seed 400001 at difficulties 1, 2 and 3. The opening
deployment trial and the two full arena tasks vary the goal, armor and time available.

Compare uniform legal-action sampling with the arena plan in `agents/informed.mjs`. The
verifier reports capture success, time and remaining armor. A win rewards +1 and a loss −1.
