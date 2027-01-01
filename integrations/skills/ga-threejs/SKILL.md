---
name: ga-threejs
description: Build an offline Three.js or WebGL game with playable scale, readable depth, local modules, lighting, procedural scenery and reliable camera movement. 三维场景、3D 网页游戏、离线依赖、空间辨识。 Not for unrelated server development.
---

**设计模式（明确选择时）**　纯文本模型优先运行 `ga design-game --prompt --lines` 获取选择，模型每行返回一个 `键=值`。宿主原样通过标准输入传到 `ga design-game --lines`，本地制作并实玩。结构化模型可在两端都省略 `--lines`，改用单个 JSON。用 `--check` 可先校验参数。自由创作仍可直接编辑源码。

先定支撑点和剪影。四足 runner、双足 upright、多足 crawler 可选背覆 mantle。滑翔 glider 的 wing 可搭配 ear。载具用 machine 加 drive 选择 wheels、tracks 或 hover。设计模式直接给字段，自由模式写在 shape 里。

**Three.js first pass**　先按玩家的动作选 mode 和 layout。你设计角色、空间、叙事和关键动作。题材和道具可以全新，下面四种规则已各有三关、失败恢复和输入。

- 等合适时机出手、躲开危险物 → timing。左右两侧用 duet，中间危险。横扫五个位置用 arc。contact catch 把目标送到角色。
- 在有限步数内跳跃、收集、到达终点 → route。每次前进一或两格，trail 曲折、rise 上升，5–7 个落点。
- 点一个、连带翻转几个、限次全亮 → switch。orbit 环、bench 台面、arc 弧，3–7 点。body none 做无人物装置，token flame 做有明暗的灯。自带连线、联动预览和可解关卡。
- 先后到达、工时与期限不同、决定顺序 → queue。bench 或 arc。省略 orders 自动错峰到来。

**开工**　在项目根目录直接运行 `./node_modules/.bin/ga build-game '{"subject":"林间信使","mode":"route","body":"runner","layout":"trail","scenery":"canopy","shape":{"profile":"pear","head":1.12}}' --chapters --brief`。换成你的设计。无需先查文件。原生工具可用 `use_part({"id":"three","game":{...}})` 预览，再用 refine 复测。

**验收**　先看 review.path 实拍图。verified=true 表示桌面失误恢复、竖屏按键三关已过，未测触控或真人。看轮廓和关键动作是否像、操作点是否清楚。满足需求立即交付入口、操作、关卡变化与不足。已玩版本见 playedCopy。避免为额外装饰重写可用的游戏。

**有明确缺口再精修**　用 `./node_modules/.bin/ga refine-game '{"framing":"portrait","shape":{"eyes":1.1}}' --brief` 改需要的字段并复测。shape、loft 按字段合并，parts 整组替换。看新的实拍图。若缺关键道具或动作，在 game/sketch.mjs 的 setup、animate 加一小段造型代码并复测，规则和镜头可沿用。只有玩法不匹配或明确要求从零写时再用自定义路径。

先选身体结构，再选配色和局部装饰，参数直接放在 game 顶层。只需选用适合题意的行。

- 宽翼、细尾、扁平或流线型生物，首选连续曲面 `"loft":{"width":3.6,"height":0.85,"length":3.4,"bend":0.5,"tail":0.63,"pattern":"edge"}`。宽 1.25–4，高 0.55–2.5，长 2–5，弯曲 -1–1，尾长占后段 0.18–0.82，纹样 spots/bands/edge/dorsal/plain，夜间非 plain 默认有辉光，loft.glow 0–1 可调。眼睛贴面，翼尾随动作弯曲。loft 自带头尾，不加 parts。
- 有四肢用 body 和 shape。runner/upright 的 shape.tail 选 brush 蓬松、ringed 环纹、tuft 毛簇、short 短尾、fork 叉尾、fan 扇尾。零件半径 0.03–0.36，length/spread/bend 在 ±1.4 内。
- 远景落差用 relief gorge 或 open，适用 ridge、lagoon、dunes。发光小生物选 token mote。route/timing 的 reward 是 1–5 字的计分物名，如 "蒸汽"。goal 最多 24 字显示开场动机。switch 自带联动预览。
- queue 用 cargo 选 basket 编织篮、crate 木箱或 machine 设备。token 决定内容，交付时货物飞出，空箱留下。

脸小试 framing portrait，操作位置密试 tableau，表面细节用 craft inlaid、carved 或 plain。

- body auto/runner/upright/swimmer/glider/crawler/machine or none for a device. shape can set head, width, height, length, limbs, eyes (0.75–1.3), support ground/air/water, arms pair/none, membrane true for a curved wing or fin, legs none or pair/quad/talon (pair, quad and talon are only for runner, upright or glider), profile round/pear/taper/box, stance low/tall/neutral, face wide/slender/round/bevel, gaze round/almond/dot/display and expression bright/sleepy/gentle/fierce. parts attach to crown/temple/cheek/back/shoulder/hip. Select side left/right/both. Draw a horn/fin/plume/rod/tuft with length, spread, bend or a local path from the socket (+x out, +y up, +z forward). The rig fits the result and carries it through play.
- Pick scenery canopy/ridge/lagoon/interior/clouds/coast/dunes/cosmos, ridge climate frost/dry/temperate, detail sparse/layered/lush, finish auto/paint/satin/enamel, light dawn/noon/dusk/night, interface auto/trail/dial/ledger/pulse and token pearl/leaf/gear/star/crystal/fruit/flame/mote/bloom. Set dressing to botanical, industrial, festive or quiet. Choose renderStyle studio, velvet or ceramic.
- Each chapter changes the decision. For timing use `{"waitForCursor":0}` then `{"key":"1"}` to aim manually. Omit orders for staggered jobs. Use only supported fields. You can edit every module after creation.

**自定义路径**　For direct edits change the JSON at the top of game/sketch.mjs and run `play_game({"chapters":true,"device":"phone"})` or `./node_modules/.bin/game-anything check-play --chapters`. Read engine code only for a specific missing mechanic or failed check. Use ordinary steps for custom games. No image assets or downloads.


For a requested [WebGL2 effect](../../../harness/capabilities/README.md#webgl2-effects),
use the effects builder. Match the brief to creation.choices under effects
or pass its exact folio ID. For existing Web games preview and apply the
managed binding yourself when the entry is safe. Check the actual overlay,
game input and frame cost. Keep the MIT notice and avoid double mounting.

See [changing a complete game](references/code2anything.md) to change structure, movement and objectives.

# Make the next move legible in 3D

**Original geometry first.** For custom play, Call `use_part` with `{"id":"three","sculpt":true}` for Three.js core and [editable construction code](references/details.mjs). In the same call on a blank project supply your rules and silhouette using [sketch](references/code2anything.md). Start with art.compose for responsive lights and framing. Use the [short contact example](references/first-contact.mjs) for moving mechanisms. Pick [stage.creature](references/first-gait.mjs) for quadrupeds, gliders or crawlers, stage.actor for upright characters, stage.track for custom forms. Change the proportions and signature gesture. For a stylized canopy scene you can use [first choice](references/first-choice.mjs) on its own. [Fix one thing at a time](references/lessons.md). Play the sketch, then edit it in place. Read individual functions only as needed. Without sketch, adapt the returned [study.html](references/first-frame.html) yourself. Make one move work, confirm the file exists and play it before adding polish. Keep edits small enough to finish. The standalone lever teaches a pivot. Replace its silhouette, rules and pose.

Only Three.js core is imported by the sketch beyond your editable local drawing code. Keep details.mjs and direction.mjs for pure procedural work. Start from the short example in design_reading.art.

Use full sizes, one local parent for both ends of a link, and a rotation on the mesh. Inspect a gameplay view and a side view with `view(.95,.3)`. Check eye and contact point with `sight(mesh)`, restore `view()`. [Transfer details](references/code2anything.md) from the [gait](references/first-gait.mjs) and [contact](references/first-contact.mjs) sketches. Inspect game/index.html?sculpt=left with inspect_scene, then remove the query to test play. For pure code skip the optional catalog sections.

Pick one approach where the player must judge distance. Put a familiar object on the ground near the decision point. A shadow or a base ring can reveal which surface a floating object belongs to. Bloom alone rarely will.

**Choose a renderer once.** Keep an existing engine if it works. In a blank project, the local renderer from `use_part` (ID `three` or the helper `scene`) returns ready-to-import GameHub modules alongside its own import. Add the static imports you need in the main HTML module or its sibling entry file. The first host play or scene inspection supplies just those sources, dependencies and notices for offline delivery. A hand-built projection can be cheaper for a constrained view.

**Sculpt an art asset.** Search for 拉面摊, 珠宝甲虫, 天文台, 鲸鱼, 锦鲤, 蘑菇屋, 狐狸面具, 复古相机, 玻璃花房 or 鸟居. Try the returned turn button with `preview_part`. For example, after `use_part` with `iris-beetle`, import `createBeetle` from the returned path. Use `const beetle = createBeetle(THREE)`, add `beetle.object` to the scene and call `beetle.update(elapsedSeconds)` each frame. Keep studio lights and orbit controls out of gameplay unless the player needs them. Call `beetle.dispose()` on removal. Check the silhouette at gameplay size and the reverse angle before spending more geometry on trim.

**Use an interactive art scene.** Search for 水墨长卷, 像素列车, 漫画重拳, 皮影游龙, 彩窗光路, 双曲镶嵌, 音画合成器, 黏土生物, 哥特穹顶 or 折纸群鸟. Preview the returned action and test a second input. Use the supplied demo as an integration reference. Forward pointer events in 1200 × 720 coordinates, update with delta and elapsed seconds, and render using your own Three.js renderer. Check the exposed state for the game objective. Start audio from a user gesture. Keep the shared printroom dependency. Release the scene on exit.

**Match the effect to the interaction.** For a moving light, parent the rig to the thing that moves. For planar reflections, update after camera motion and before the main render. On a tight frame budget, a simple ground mark can communicate height more clearly. For custom fog shaders, clone the engine fog uniforms as well as declaring the fog chunks. If distant objects turn white over several frames, compare `scene.fog.color.getHexString()` before and after ten draws. Three writes output colors back to uniforms. Assign `material.uniforms.fogColor = { value: scene.fog.color.clone() }` so conversion cannot change the scene itself. Keep the mirror enabled while checking the fix.

**Stage the decision.** When a player misses a blocked berth, search `find_parts` for “潮汐码头”. Run `preview_part` with id `tidal-docks` and steps `["button"]`. Compare the raised and lowered bars. After `use_part`, import `createDocks` from the returned path. Add `const port = createDocks(THREE, {draft: 1.6})` and `scene.add(port.object)`. In the game loop use `const readings = port.update(tide, seconds)`. Match the displayed clearance to the game's own pass condition. Release shared geometry once with `port.dispose()`.

Use `inspect_scene` on desktop and phone. Check depth at high and low water with the camera facing across the gates. If the bar disappears against the pier, adjust the camera or silhouette and repeat the original input. Test whether an unfamiliar player now picks a navigable berth. For an editable landmark follow [Blender export and import](../ga-blender/SKILL.md).

**A state change in the scene.** A flat sign on a closed gate can disappear into a detailed backdrop. A gate lit by a single lamp can show that it just unlocked. Here the player action changes the light and the physical opening together. The example uses the lighting export in the renderer's local import menu.

```js
const entry = createLighting({THREE, positions:[[0,2,0]], ambient:0, sunPower:0});
gateFrame.add(entry.object);
function setOpen(open) {
  entry.lamps[0].visible = open;
  gateLeaf.rotation.y = open ? Math.PI / 2 : 0;
  collider.enabled = !open;
}
```

At distance, emissive panels can work for a fraction of the lighting cost. Check whether turning off the lamp changes the player's next move. If the open gate alone reads well, leave it alone.

**Spend detail where it changes a decision.** Keep navigation landmarks distinct at thumbnail size. Repeated geometry works for the backdrop. Where players need to distinguish paths, vary silhouette and spacing before adding more textures. [Compare local scene parts and their costs](references/scene-choices.md).

**Test motion before decoration.** At full speed, turn late, stop, then approach from the other side. Check whether the camera exposes the safe landing in time. Repeat at phone width. If a turn works only on a fast device, compare elapsed time and simulation steps before changing the route. See [camera feel](../ga-camera-feel/SKILL.md) and [physics tuning](../ga-physics-tuning/SKILL.md).

For deforming surfaces, player-controlled vortices, suspension, leg placement or structural breakage, try the [simulation examples](../ga-simulation/SKILL.md).
