# Expedition

Use a 960 × 540 canvas. All motion uses seconds supplied by the host.

```js
import {create} from './index.mjs'
import {record} from './record.mjs'
const scene = create({scene: canvas.getContext('2d'), audioContext}, {
  theme: 'rescue', seed: 8, speed: 1.4, shirt: '#a75442', strength: .35
})
scene.update(0, 0)
scene.allocate(60)
scene.update(.5, .5)
const webm = await record(canvas, scene)
scene.dispose()
```

Try 55 seconds with harbour and rescue. The former rewards spare dock time and a peak under 40. The latter needs zero waiting. Only finite inputs strictly between 0 and 90 are legal. Inspect dispatch in queue.mjs and approach for the state transition. For a different landscape change sunX or edit the peaks in terrain.mjs on a copy. Edit the fragmentShader in world.mjs and set material.needsUpdate on a Three.js ShaderMaterial after changing its source. Compute vertex normals on the terrain mesh before using relief. The optional WebGL path needs host Three.js and WebGL2. Canvas recording requires MediaRecorder WebM and captures video only.

Source adaptations from Game-Anything R1 109c85cb054cbc80b43724ba000b710dee3978e9 under MIT, copyright 2026 Game-Anything contributors. Under harness/tools/art-kits, cinematic/alpine.js supplies the terrain, textures/textures.js supplies texture, studio/cast.js supplies the scout, studio/camera.js the shots and studio/sound.js the bell partials and vowel-like greeting. The greeting cannot synthesize natural speech. Queue dynamics come from harness/reuse/rules/traffic-queues/index.mjs by Game-Anything Team at a0eda954b0c8811df8e9b48ddbbbd654f7f307aa6ede0ca6718d756055c814e8. No external assets or voice services.
