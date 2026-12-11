# Timed lane planning

Steer left or right and use `wait` to maintain course. The cart collects a spark or hits a
barrier according to its lane on the crossing tick. The observation includes the current lane,
nearby waves and steering recovery. Waves beyond sight range stay private.

Start the runner with `ga env .`. The training split uses seeds 100000–199999 and the held-out
split uses 400000–499999. Try held-out seed 400001 at difficulties 1, 2 and 3. Each rung changes
the timing, wave count and spark target.

Compare uniform legal-action sampling with `agents/informed.mjs`, which steers toward upcoming
sparks using the visible wave schedule. The verifier reports spark count and whether the cart
cleared the run, with +1 for a win or −1 for a loss.
