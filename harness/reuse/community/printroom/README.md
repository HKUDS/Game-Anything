# Interactive art scenes · 互动美术

Use the Chinese query with find_parts. Pass tryPreview to preview_part, then use_part with the model ID. The ten demos are small game integrations. A ◆ beside the reading means the example objective is true. Replace the predicate with the rule in your game.

| Query and source | Input and result | Example rule |
| --- | --- | --- |
| [水墨长卷](../cloud-scroll/index.mjs) | Drag left across recursively subdivided, ink-washed mountains. The foreground moves faster than the distant ridges. | Explore all three scroll regions, tracked in the visited bit mask. |
| [像素列车](../neon-express/index.mjs) | Hold left to brake or right to accelerate. Rail, buildings and rippling reflections share a moving coordinate system. | Stop below 6 within 36 units of the lit platform. A stop scores once per pass. |
| [漫画重拳](../pulp-strike/index.mjs) | Hold on target for half a second and release. The outlined 3D gauntlet breaks the target with a halftone freeze frame. | Count hits with sufficient charge inside the target radius. |
| [皮影游龙](../lantern-dragon/index.mjs) | Drag the fire pearl or reverse it with the button. A steering head pulls a 32-link paper puppet. | Trigger two reversals. Use joints for contact tests. |
| [彩窗光路](../prism-rose/index.mjs) | Rotate mirrors with a tap. The ray walks the nearest intersections until an exit or a repeated state. | Light the star. Read route for intermediate triggers. |
| [双曲镶嵌](../disk-palace/index.mjs) | Drag to apply a disk automorphism. Tap to change the fundamental motif of the octagonal tiling. | Reach the third pattern. |
| [音画合成器](../wave-orchestra/index.mjs) | Press play, tap a ring to edit a beat, drag for brightness. Six pitched voices follow an audio clock. | Count 16 scheduled notes. For sample-accurate sync use the audio clock directly. |
| [黏土生物](../clay-maw/index.mjs) | Tap a moving sweet. An elastic tongue extends and retracts on a ten-frame clock. | Award two catches after the sweets reach the mouth. |
| [哥特穹顶](../abbey-vault/index.mjs) | Drag to look or change the height of a ribbed vault. Step through the bays with the button. | Reach the fifth viewpoint in the default nave. |
| [折纸群鸟](../paper-migration/index.mjs) | Drag the lead crane and tap to regroup. Folded triangle facets share a dynamic vertex buffer. | Switch from chevron to orbit. |

After installation, use the renderer provided by the game and the relative paths from the receipt. Keep the shared printroom directory and any included atelier helpers. The demo shell calls the same API. A 5:3 viewport avoids stretching. Use WebGL2. No remote asset requests are required.

```js
import * as THREE from './part-three/three.module.js';
import {createPrism} from './part-prism-rose/reuse/community/prism-rose/index.mjs';
const puzzle = createPrism(THREE);
function turn(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  puzzle.input('down', (e.clientX-rect.left)*1200/rect.width, (e.clientY-rect.top)*720/rect.height);
  gate.open = puzzle.lit;
}
renderer.domElement.addEventListener('pointerdown', turn);
function render(dt, seconds) {
  puzzle.update(dt, seconds);
  puzzle.render(renderer);
}
function leave() {
  renderer.domElement.removeEventListener('pointerdown', turn);
  puzzle.dispose();
}
```

For the other pieces use down, drag, hover, up or action. Pass seconds, not milliseconds. Call audio actions inside user gestures. Simulated media are stylized. The ink, pixel, shadow, mirror and musical plates use procedural 2D drawing on Three.js textures. The punch and birds combine plates with meshes. The palace uses a fragment shader with bounded folds. The clay creature and abbey use solid geometry. The mirror puzzle uses ideal right-angle reflections. The frame-limited clay poses do not guarantee a device frame rate.
