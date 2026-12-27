# Separate acceptance, contact and consequence

Record a short attempt with input, simulation ticks and visible frames. For one missed strike, find the press, first anticipation pose, active hitbox, target reaction and return of control. A pose at tick 1 and contact at tick 9 can communicate weight. Eight silent ticks before the pose feel like lost input. Move anticipation first while keeping damage on tick 9. Retest a deliberate dodge against the same attack.

If contact reads weakly, synchronize the target recoil and sound with the hit. Try a brief visual hold on heavy contact only. Check rapid light hits and play muted with shake disabled. If a hold swallows the next command, separate visual freeze from input sampling or remove it.

## Tune one missed jump

At a fixed 60 Hz simulation, a tap arriving four ticks before landing is about 67 ms early. Log the press tick, landing tick, first upward velocity and first visible displacement. If the press was sampled but discarded, try retaining it for four ticks. Consume it once on landing. Test three, four and five ticks early. A deliberate hold through the next landing must not fire another jump unless the game promises auto-jump.

If velocity changes immediately but the sprite stays planted, look for an animation transition waiting on the run cycle. Start the rising pose on launch. If the sprite moves but the jump feels floaty, measure time to apex and descent separately. Try stronger gravity on descent while preserving launch height. Replay a short hop under a ceiling and a long gap with the camera following.

For a drag, keep the grabbed point under the finger. Put the destination preview beside the finger and show why an invalid drop returns. Compare a fast release at the edge with a slow placement. A larger hit region helps near misses but can steal a drop from an adjacent target. Test the shared boundary from both directions.
