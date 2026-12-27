# Green Wave · 一路绿灯

```js
import {createTown} from './town.mjs';
const town = createTown({THREE, seed:42, palette:{roofRed:0x306c70}, flow:1});
scene.add(town.object);
camera.position.set(-14,52,45);
camera.lookAt(0,1,0);
// In the host loop, before rendering
town.update(1/60);
// On input
town.configure({share:25,cycle:48,offsets:[0,12,10]});
console.log(town.snapshot().vehicles);
// On teardown only
town.dispose();
```

Provide a lit Three.js scene, perspective camera (26° vertical FOV) and WebGL2 renderer. The example includes Three r187, shadows and optional two-pass tilt-shift postprocessing. Run python3 -m http.server 8181 --bind 127.0.0.1 here and open http://127.0.0.1:8181/ or /?alt. Click Switch priority to change the main road green split and advance two seconds, Next block to move the camera. Use the same THREE instance throughout your app.

Y is up. The main road runs along X, with intersections at −30, 0 and 32. A foreground car is about 1.5 units long. Replace the host camera, add player objects, query snapshot() for local coordinates and stop states, or edit PALETTE and the shop/house builders. This is ambient lane traffic with signal control, without turns, navigation, player physics or scoring. For gameplay, transform the returned positions by the group's matrixWorld. configure accepts flow 0–2, cycle 20–180 simulated seconds, main share 10–90 percent and three offsets in simulated seconds. Six signal seconds pass per real second. Pass elapsed seconds to update, capped to avoid catch-up stalls. warmup defaults to 12 seconds.

Two static instance batches and six car batches, at most 220 cars drawn. Signal heads use individual meshes. For slower GPUs skip post.js and shadows. The host owns the renderer, lights, camera and loop. Dispose the optional lens separately.

人工选择原作的建筑、道路、信号灯和跟车逻辑。自动复制审核过的源码段与依赖。人工适配种子、配色、车流、时间和清理接口。原作关卡、人物和排队统计未包含。适合微缩城市和路口调度，不能直接用作自由驾驶物理。

https://github.com/HKUDS/Game-Anything/tree/3c255d3921248977d2cc79010ab8a7ee9ef60b2d/games/traffic · MIT · 0.1.1
