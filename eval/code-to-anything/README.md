# 十项可玩的代码素材

[安装后画廊截图](shelf.jpg) · [检索词、操作、导入代码与结果](rows.json) · [帧间隔](timings.json) · [玩法判定](rules.mjs) · [对照数据](outcomes.json)

十项均为本轮新增，源码目录内含可改的 `index.mjs`、交互式 `demo.html`、MIT 许可和文件校验记录。下表的画面链接展示操作前后。Three.js 示例使用安装时生成的入口，自带引擎和许可。具体路径见上方记录的 entry 字段。

## 跨题材仿真

第二批由 GPT-6.3 Astra 直接实现。示例随输入实时步进。表中判定来自安装目录里的固定步长对照脚本，与浏览器中操作按钮的帧率采样分开记录。阈值是游戏规则示例，可按关卡调整。

| 源码与画面 | 可调操作和技术难点 | 两种玩法与对照结果 | 简化 |
| --- | --- | --- | --- |
| [silk-lab](../../harness/reuse/community/silk-lab/index.mjs) · [裂帛](../../harness/reuse/community/previews/silk-lab.jpg) | 拖切或 Slash，改变阵风和断裂应变。48 × 34 格布要同时满足拉伸、剪切、弯曲与球面接触。断链时重建三角面索引 | 潜行遮挡或风帆竞速。剪开中心后，采样区域不再有布面顶点，视线判定打开 | 位置约束，无自碰撞。视线示例仅采样顶点 |
| [vortex-ink](../../harness/reuse/community/vortex-ink/index.mjs) · [逆流](../../harness/reuse/community/previews/vortex-ink.jpg) | 拖动注入、反转涡旋、调旋度或移障。200 × 124 交错网格上平流三路染料，15 轮压力修正兼顾绕流和涡量 | 染色解谜或烟幕潜行。下游浓度积分从 0 到 1.064，触发闸门 | 二维近似不可压缩流，有数值耗散，无自由液面 |
| [rally-rig](../../harness/reuse/community/rally-rig/index.mjs) · [拉力](../../harness/reuse/community/previews/rally-rig.jpg) | 改抓地力和阻尼，加速后刹车。300 Hz 联动轮速、滑移、接触载荷、两组独立悬挂与车身俯仰 | 越野竞速或易碎货物运输。两秒低抓地 1.75 米，高抓地 9.85 米，后者过 6 米检查点 | 侧视两轮，限制俯仰和高速扭矩，无侧滑和完整翻滚 |
| [ridge-walker](../../harness/reuse/community/ridge-walker/index.mjs) · [山脊](../../harness/reuse/community/previews/ridge-walker.jpg) | 点击目的地并调抬脚高度。两组三足交替，支撑脚锁在世界坐标，躯干随坡度和关节可达范围调整，六条腿逐帧求逆运动学 | 星球勘测或采矿防守。从 120 走到 440，六足全部着地后才能取样 | 侧视高度场，无刚体平衡或任意三维障碍 |
| [fault-frame](../../harness/reuse/community/fault-frame/index.mjs) · [断层](../../harness/reuse/community/previews/fault-frame.jpg) | 点击接头或拆底层支撑，调屋顶载荷和侧风。120 Hz 求解轴向形变、累积损伤和载荷重分布，断裂继续扩散 | 拆除谜题或灾后救援。三秒对照从零断裂、11.99 米变为 118 根断裂、最高点 7.80 米 | 平面铰接桁架，节点接地，无梁弯曲或完整表面碰撞 |

本机 Chromium 159，1100 × 720。每项单独打开并点击第一个按钮后采约三秒，均无页面异常。按表顺序平均为 60、60、60、59.7、60 FPS，帧间隔 p95 为 16.7、16.7、16.7、16.8、16.8 ms。采的是 requestAnimationFrame 间隔，受刷新率上限影响。未测手机硬件、低端 GPU 或多项同时运行。仅供游戏使用。

## 港口玩法

| 源码与画面 | 接入与实测 |
| --- | --- |
| [harbor-bells](../../harness/reuse/community/harbor-bells/index.mjs) · [试听](cues.wav) | 用户手势后调用 play。离线渲染靠岸、危险、损失与选择提示，静音输出为零。未做真人听辨 |
| [watchtower](../../harness/reuse/community/watchtower/index.mjs) · [画面](../../harness/reuse/community/previews/watchtower.jpg) | [Blender 生成器](../../harness/reuse/community/watchtower/build.py) 导出 beacon.glb。Blender 5.2.4 在安装目录重新生成，文件与随包版本一致。浏览器加载六个网格，灯束转到 45° |
| [tidal-docks](../../harness/reuse/community/tidal-docks/index.mjs) · [画面](../../harness/reuse/community/previews/tidal-docks.jpg) | 按吃水和潮位驱动闸门，低潮仅一处可进，高潮三处均可进 |
| [rescue-line](../../harness/reuse/community/rescue-line/index.mjs) · [画面](../../harness/reuse/community/previews/rescue-line.jpg) | 调节绳长并读取 broken。连续收绳两次拉断，放绳不会自动修复 |
| [turn-ledger](../../harness/reuse/community/turn-ledger/index.mjs) · [画面](../../harness/reuse/community/previews/turn-ledger.jpg) | 克隆状态推演选择。实际接入[豆包《灯塔夜班》](../independent-player/cases.md#lighthouse)，桌面悬停和模拟触屏点选预测与提交一致。新玩家救回 0/3，未证实策略或留存改善 |

## 复跑

从 [ga-start](../../integrations/skills/ga-start/SKILL.md) 按需转到 [音效](../../integrations/skills/ga-audio/SKILL.md)、[3D](../../integrations/skills/ga-threejs/SKILL.md)、[Blender](../../integrations/skills/ga-blender/SKILL.md) 或 [仿真](../../integrations/skills/ga-simulation/SKILL.md)。先让独立玩家操作原构建，作者根据卡点用 find_parts 检索，传 tryPreview 给 preview_part，再用 use_part 取回源码、导入语句和示例。只改与问题有关的规则，保留旧操作回放，另请全新玩家盲玩。下列复跑仅测试素材，不调用模型。

从仓库根开始，使用空临时目录，需 Node、npm、Chromium 和 Python 3。画廊脚本创建 game/index.html，已有同名文件会停止。

```sh
work=$(mktemp -d)
npm pack --pack-destination "$work"
cp eval/code-to-anything/*.mjs "$work/"
cd "$work"
npm install ./game-anything-*.tgz
node_modules/.bin/game-anything init
node shelf.mjs
node rules.mjs
node gallery.mjs
python3 -m http.server 28753 --bind 127.0.0.1 --directory game
```

访问 [本地画廊](http://127.0.0.1:28753/)。服务运行时在同一临时目录另一终端运行 `node measure.mjs`。若用解压的画廊包，直接运行最后一条服务命令即可。要重建模型，在安装目录执行以下命令，输出文件须尚不存在。

```sh
src=game/part-watchtower/reuse/community/watchtower
blender --background --factory-startup --python "$src/build.py" -- "$PWD/rebuilt.glb"
cmp rebuilt.glb "$src/beacon.glb"
```
