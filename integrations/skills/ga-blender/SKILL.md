---
name: ga-blender
description: Create an editable Blender prop, export a GLB and debug scale, material or pivot problems in an offline browser game. Blender 程序化建模、导出、导入游戏和试玩。 Not for publishing or modifying a user's open scene.
---

# Test a moving landmark

Sketch the decision first. For a rotating signal, identify the observer's camera, the safe direction and which part moves. Test the silhouette at playing distance before spending triangles on railings.

## Make a private working copy

When a player cannot see where a beam points, try `find_parts` with “Blender 灯塔” and `preview_part` with id `watchtower` and steps `["button"]`. Use `use_part` with that id to bring the MIT source, GLB, importer and matching Three.js into the game. Inspect the [generator](../../../harness/reuse/community/watchtower/build.py). Edit the installed game copy. Run in a new background process with a fresh output name. The generator resets its own scene.

```sh
dir=game/part-watchtower/reuse/community/watchtower
blender --background --factory-startup --python-exit-code 1 --python "$dir/build.py" -- "$PWD/$dir/revision.glb"
```

On macOS the executable may be `/Applications/Blender.app/Contents/MacOS/Blender`. Without Blender, the packaged GLB still runs. Disclose that regeneration remains unchecked.

## Put it into play

```js
import * as THREE from './part-three/three.module.js'
import {loadBeacon} from './part-watchtower/reuse/community/watchtower/index.mjs'
const tower = await loadBeacon(THREE, new URL('./part-watchtower/reuse/community/watchtower/revision.glb', import.meta.url))
scene.add(tower.object)
tower.aim(Math.PI / 4, true)
```

The base is at Y=0. The beam starts along +X and rotates around +Y. Keep the light at the lantern height when editing the shaft. The reader accepts this joined, transform-applied static export. Preserve the lamp material name. Use a full glTF loader for rigs, textures or compressed meshes. A grey export calls for checking the Principled BSDF base color. A missing model calls for checking the URL and the GLB response before changing the camera.

Open the returned example with `play_game`, then test the actual game with `inspect_scene`. Check beam on, off and edge-on, including portrait. Retain a fallback direction cue. Dispose on teardown. Compare an original input with `replay_guest`, then check a fresh player's direction choice when authorized. See [3D staging](../ga-threejs/SKILL.md).
