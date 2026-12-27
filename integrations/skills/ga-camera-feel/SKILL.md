---
name: ga-camera-feel
description: Frame fast movement, tracking, aiming, perspective, occlusion, shake and camera recovery in 2D or 3D. 镜头、运镜、眩晕与视野。 Not for release administration.
---

# Budget the view in seconds

Measure the useful space ahead after reserving UI and touch controls. A turn visible 18 m ahead at 15 m/s gives 1.2 s to read and act. Subtract braking or steering time. If the sign disappears behind scenery for half that interval, increasing contrast alone will do little.

Start with the frame steady. For a follower, keep a small neutral area and anticipate the useful direction. Smooth by elapsed time with a blend of 1 − exp(−dt / τ). A longer τ delays a reversal. Cut on teleport, clamp against the viewport extent at the current zoom and test backing into a wall.

Compare the same approach at low and high render rates. Pause on the last safe input. Check the target stays visible during impact and in reduced motion. [Composition](references/visual.md).

For a browser camera, check the [3D scene scale and renderer](../ga-threejs/SKILL.md) before compensating with a wider lens.

## Further reading

[Test a moving frame during aiming](../ga-assets/references/source-fit.md#framing)

[visual](references/visual.md)

[Follow and exposure implementation](../ga-animation/workflow.md#source-examples) includes focus blending and bounded shake.

[Camera and game feel](workflow.md)
