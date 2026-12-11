# Timing arcade

Land a contact in the marked phase window. The first two cues wait for input, then the instrument runs in real time.
The finale speeds up and narrows the window. The three themes cover a center crossing, a pendulum turnaround and a voltage zero crossing.

```sh
node harness/cli/ga.mjs init .ga-tmp/timing --template timing-arcade --pack cozy-pixel
node harness/cli/ga.mjs serve .ga-tmp/timing
node --test harness/kits/genre-templates/timing-arcade/timing.test.mjs
```

Tap the action or press Space. Escape pauses or resumes. Retry uses the same seed.
Use `?seed=17&lang=en` for a different run or `?fast=1` for a manual clock.

Pair `themes/<name>/theme.json` with `rules/<name>.json` to add a theme. The instrument slot takes
`lantern`, `camera` or `relay`. Phase anchors are quarter turns from the rising crossing.
For each tier, set three periods, three inclusive half-windows in ticks and the seeded lead-in gaps.
