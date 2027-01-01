# Teach a new subject through drawing code

[Open the working source](code2anything.mjs). The scene uses ordinary Canvas 2D. Follow one value through it first. Raising `charge` closes the distance to the target and spreads its petals. A hit briefly recoils the body. The game owns the clock, collision and outcome.

## See it move

In a new browser project copy the example beside the game entry as `art.mjs`. Keep an existing project’s entry and render loop intact. This small exercise uses a button press to stand in for a rule.

```html
<canvas width="1000" height="600" style="width:100%;display:block"></canvas>
<button>Advance</button>
<script type="module">
import {draw} from './art.mjs';
const ctx = document.querySelector('canvas').getContext('2d');
let charge = 0, impact = -1;
document.querySelector('button').onclick = () => {
  charge = (charge + 0.5) % 1.5;
  impact = performance.now();
};
function frame(ms) {
  draw(ctx, {time: ms/1000, charge, hit: Math.max(0, 1-(ms-impact)/180)});
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
</script>
```

## Make the next drawing yours

Start a fresh module for the actual game. Keep the small drawing helpers you need. Use a different silhouette, pose, material and spatial arrangement. For example, a mechanical crane gripping a fragile load needs a vertical gap, an elbow joint, brushed steel and tension in its cable.

1. **Place the decision first.** In the example the middle is quiet so the narrowing gap reads instantly. For the crane, put the pivot above the play area and the cargo below. Leave the drop corridor clear. Make the target visible even when the arm is extended.
2. **Draw the outer contour at its joint.** In `at(x,y,angle,size,fn)` the origin is a hinge. Give the arm a heavy shoulder, a narrow wrist and an offset hook. Let its length and angle also determine the grab point. Using the same transform for drawing and interaction prevents invisible misses.
3. **Describe a surface.** Follow the clipped scales in `carp()`. Replace the pattern with alternating narrow highlights on steel or a seam around worn leather. Let lit planes face one consistent direction. Push background values closer together so detail cannot hide the moving edge.
4. **Give a cause to motion.** Connect the claw opening to actual grip and cable sag to measured slack. Ease a purely visual aftershock back to zero on release. Let the player see the load respond before the next choice. Keep reduced-motion and paused states readable.

Compare the idle, maximum reach and failed pickup frames. Hide the captions briefly. Can you still see what changed, where to act, and why the pickup failed? If only a counter changes, make the physical state visible. If the new game still resembles a pond after recoloring, replace its large forms and their arrangement before adding detail.
