---
name: ga-physics-tuning
description: Tune jump arcs, braking, slopes, contact response, collision tunneling and physical consistency across frame rates. 物理与碰撞。 Not for release administration.
---

# Measure the maneuver

Draw the actual contact shape and the thinnest obstacle. At 12 units/s and 60 ticks/s a point crosses 0.2 units per tick. A thinner barrier can be skipped. Use a sweep for fast motion or substeps sized for relative travel. Enlarging every collider makes grazing feel unfair. Resolve the earliest hit and check the remaining motion at corners.

From rest on a flat approach, ideal braking distance is speed squared divided by twice the deceleration magnitude. Add distance traveled during input latency. Compare that sum with the visible warning distance. An impossible stop can look like sluggish steering.

Use fixed simulation steps and interpolate the picture. Compare identical timed presses at 30, 60 and 120 renders/s. Probe the last legal launch tick and first illegal one. Distinguish a missed input window from a trajectory that cannot reach the target. [Jump and timing examples](references/tuning.md).

## Further reading

[tuning](references/tuning.md)

[Physics tuning](workflow.md)
