# 小物志

![十件作品的默认视角](collection.jpg)

所有模型由 Three.js 几何体、曲线、参数曲面和程序材质构成。拉面摊的招牌在浏览器用 CanvasTexture 绘制，字形随系统字体变化。没有导入模型、图片或远程资源。画廊使用真实渲染的缩略图，单件页为 WebGL 实时画面。

| 作品 | 可编辑细节 |
| --- | --- |
| [宵夜食堂](../../harness/reuse/community/ember-ramen/index.mjs) | 瓦垄、灯笼、暖帘、汤面和蒸汽 |
| [金翠圣甲](../../harness/reuse/community/iris-beetle/index.mjs) | 鞘翅参数曲面、金丝镶边、开合与节肢 |
| [逐星台](../../harness/reuse/community/pocket-orbit/index.mjs) | 悬浮岩体、圆顶、观星镜和行星轨道 |
| [鲸空邮局](../../harness/reuse/community/cloud-liner/index.mjs) | 鲸身截面、吊舱、胸鳍和螺旋桨 |
| [双锦](../../harness/reuse/community/lotus-koi/index.mjs) | 锦鲤斑纹、摆尾、莲瓣与瓷盆 |
| [苔帽小屋](../../harness/reuse/community/moss-house/index.mjs) | 菌盖轮廓、圆窗、石径与萤火 |
| [稻荷之面](../../harness/reuse/community/fennec-mask/index.mjs) | 面壳深度函数、贴面笔触、花饰和流苏 |
| [薄荷半格](../../harness/reuse/community/mint-camera/index.mjs) | 调焦滚花、镜片、旋钮、闪光灯和皮带 |
| [温室标本](../../harness/reuse/community/glass-garden/index.mjs) | 玻璃切面、黄铜骨架、多肉叶序和蝴蝶 |
| [花见瀑布](../../harness/reuse/community/spring-gate/index.mjs) | 鸟居、岩层、樱树、落花和水沫 |

## 取用

[检索、调用和示例路径](rows.json)来自本地安装包的 creation-host。逐件用表中对应的 query 搜索，传 tryPreview 给 preview_part，然后 use_part。保留同级的 [atelier](../../harness/reuse/community/atelier/sculpt.mjs) 目录和 MIT 许可。每个模型可独立加入游戏，不需要导入 [展台](../../harness/reuse/community/atelier/view.mjs)。例如在已安装素材的 game 目录里，使用游戏现有的 scene 和循环。

```js
import * as THREE from './part-three/three.module.js'
import {createBeetle} from './part-iris-beetle/reuse/community/iris-beetle/index.mjs'
const beetle = createBeetle(THREE)
scene.add(beetle.object)
// 每帧传入累计秒数，移出关卡时调用 beetle.dispose()
beetle.update(elapsedSeconds)
```

金属材质需要环境光照和反射。查看器用数学函数生成摄影棚反射图。软件渲染器 SwiftShader 等默认按需刷新，点击巡览可启动动画。画面使用风格化运动，瀑布和鱼尾无需物理求解。模型按单件近看制作，大量同屏使用前应在目标设备评估绘制开销。

## 复验

下载版解压后，在包含 game 的目录执行最后一条命令即可。仓库复跑从根目录执行以下命令，需本机有 Node、npm、Chromium 和 Python 3。

```sh
work=$(mktemp -d)
npm pack --pack-destination "$work"
cp eval/three-atelier/{install.mjs,check.mjs,index.html} "$work/"
cd "$work"
npm install ./game-anything-*.tgz
node_modules/.bin/game-anything init
node install.mjs
cp index.html rows.json game/
python3 -m http.server 28755 --bind 127.0.0.1 --directory game
```

访问 [画廊](http://127.0.0.1:28755/)。在同一临时目录的另一终端运行 `node check.mjs` 检查十件模型的旋转、放大、拖动、复位、切换与窄屏入口。窄屏检查使用桌面浏览器模拟。
