# Troupe · 体素演员

```js
import {createTroupe} from './troupe.mjs';
const group = createTroupe({THREE, members:[
  {id:'crew', at:[0,0], speed:3, style:{shirt:0xb53527,hat:0xeac134,vest:0xe98024}}
]});
scene.add(group.object);
group.move('crew',[2,1],'work');
// In your frame loop, before rendering
group.update(1/60);
// React to a host event for 0.7 seconds
group.cue('crew','react',.7,[0,3]);
// When leaving the scene
group.dispose();
```

Provide a lit Three r187 scene. Y is up. Positions are [x,z]. Characters stand about 2.25 units high. Change shirt, vest, pants, skin, hair, hat or scale at creation. Use lookAt(id,otherId) or lookAt(id,[x,z]). A timed cue overrides the current pose while movement continues. On expiry the walk or arrival pose resumes. Available poses are idle, walk, work, react, celebrate and fail. Optional route(from,to) returns waypoints including the destination. No pathfinding, collision or player controls. Use small groups, each body part is a separate mesh. Pass reduced:true to suppress looping movement.

原作表情、肢体动作和 Cast 时序保留。人工适配成员配置、路线、动作触发与清理，示例舞台为新场景。适合店员、队友、工人和剧情演出。未包含寻路、碰撞和玩家输入。每帧传秒。用浏览器打开本地 HTTP 服务的 index.html，点击 Next cue 或 Walk forward。

https://github.com/HKUDS/Game-Anything/tree/3c255d3921248977d2cc79010ab8a7ee9ef60b2d/games/traffic · MIT · 0.1.1
