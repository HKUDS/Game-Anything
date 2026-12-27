---
name: ga-performance
description: Investigate startup latency, frame spikes, memory churn, excessive draw calls and slow restarts or missing WebGL geometry. 性能、卡顿与渲染异常。 Not for release administration.
---

# Isolate the expensive moment

Time first visible scene and first accepted action separately. An animated loader can mask an unresponsive start. Record a crowded sequence and a second traversal. A stall only on first contact suggests compilation, decoding or lazy construction. Growing cost on every retry suggests leaked resources.

At 60 Hz a frame has roughly 16.7 ms. Inspect slow frames as well as the mean. Change one cost at a time. Reduce render scale while holding simulation constant to probe pixel load. Freeze nonessential updates while keeping the same picture to probe CPU work. Check object, texture, listener and audio voice counts after repeated restarts.

Replay the same difficult input after optimizing. Lowering particle density is often harmless until those particles are the only warning.

## When the HUD responds but the scene disappears

Compare the first frame with a moving view several frames later. If a reused offscreen target loses geometry after a fullscreen pass, inspect WebGL’s `DEPTH_WRITEMASK` immediately before clearing depth. A pass that leaves `depthMask(false)` can prevent the next clear from replacing old depth. Restore depth writes before clearing that target and replay the movement. If the mask was already enabled, inspect the active framebuffer, clipping planes and face culling before changing the art.

## Further reading

[recipes](references/recipes.md)

[Smooth browser play](workflow.md)
