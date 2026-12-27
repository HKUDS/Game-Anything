# Glide Home 飞行模型

提取自 Game-Anything contributors 的《Glide Home》0.1.1，MIT。本机 GA Git 修订 7ef5f16f8e2da20f0907f3ff2cada062ff8dc2d1 的 games/glider 干净源码为原件。当前公开 AGX source 目录没有它的源包记录。来源、确定性本地源码快照 SHA-256 和源码范围记录在 provenance.json。

```js
import {createGlider} from './glider.mjs';
const glider = createGlider({
  altitude: 900, speed: 100, bank: 30, wind: 1.5,
  air: ({x, z, altitude, time}) => 2
});
glider.controls({targetSpeed: 110, bank: 45});
const state = glider.step(0.5);
```

长度和高度用米，时间用秒，空速用 km/h，倾斜角为 0、30、45 或 60 度。原作极曲线、能量交换、载荷下沉、转弯半径和失速损失保留。step 最长接受 10 秒，自动分成最多 0.5 秒的子步。空气上升速度与圆心漂移由 air 和 centring 回调注入。宿主控制时钟，并将 snapshot 的位置、高度和方向赋给自己的对象。

controls 在四秒失速恢复期返回 false，恢复后可继续控制。snapshot 返回新对象。地面碰撞、着陆、航路、对手、热气流生成和胜负判定由宿主提供。组件沿用原作简化游戏模型，空速范围 60–180 km/h。

这是人工适配产物。原件中 2 秒一轮的舍入和两轮恢复改为连续状态、4 秒恢复。场景、图像、字体、音频与第三方引擎均未迁入，没有运行时外部依赖。

Use the returned example path for the local preview. The shared renderer, if needed, is installed alongside the part.
