# Glide Home · 山谷飞行

```js
import {createFlight} from './flight.mjs';
const flight=createFlight({THREE,seed:4,paint:{trim:0xe85d43,winglets:true},air:({x})=>3*Math.sin(x/800)});
scene.add(flight.object);
flight.controls({bank:45,targetSpeed:110});
// In your frame loop
const state=flight.update(1/60);
const p=flight.player.position;
camera.position.set(p.x-380,p.y+210,p.z+630);
camera.lookAt(p);
// On exit
flight.dispose();
```

Provide a lit Three r187 scene. Use a perspective camera with FOV 34°, near 5, far 23000 and fog at 1600–6500 units. Y up. Positive X follows the route. Render X is 0.3 times physical metres. Plane scale 2.2 preserves readable wings. Terrain spans −5 to 30 km with 4 km mesh chunks and instanced trees and villages. Seed shifts hill phases. Use ground(x) for centreline elevation only. Change paint.body, trim, cap and winglets, or edit PAL. The 70 rising motes and 26 speed streaks share one instance buffer. Supply seconds per step, wind and vertical air in m/s, targetSpeed in 60–180 km/h and bank in 0, 30, 45 or 60 degrees. Controls return false during stall recovery. The example advances two simulated seconds per real second, with extra steps on input.

原作几何、坡面、跑道、飞行员动画与气流粒子按源码段保留，复用已有 motion-glider 的载荷、能量交换、转弯与失速模型。场景连接、跟随镜头、气流函数及控制界面由人工适配。适合侧视航线与盘旋，不提供任意航向、地形碰撞、着陆判定或原作胜负。低速大坡度会失速。试按转弯和减速，观察失速与恢复。宿主管理渲染器、光照、镜头及游戏结束条件。

https://github.com/HKUDS/Game-Anything/tree/3c255d3921248977d2cc79010ab8a7ee9ef60b2d/games/glider · MIT · 0.1.1
