# 水巷灯市 · 可编辑场景和镜头

`canal.mjs` 保留《水巷灯市》原始源包的完整建筑布局、程序化几何和材质。它是可用于创作的 3D 展示场景，没有玩法。每个单位为一米，镜头约在水面上方 3.3 米，建筑、廊道和船使用同一尺度。作者可选择只参考源码，或采用模块后自行改写布局和材质。

真实来源是 [AGX《水巷灯市》6.0.0](https://agx.cool/#/gamehub/assets/182ddb919c027b25)。2026-12-20 匿名在线下载，HTTP 200，452365 字节。压缩包 SHA-256 与实际目录记录一致，完整压缩包在 `original/source.zip`。`original/main.js` 是包内未改动的原稿，原说明和第三方声明也保留。许可为 MIT，见同目录 `LICENSE`。逐文件哈希、版本、源页面及改动说明在 `provenance.json`。

## 试用

在仓库根目录执行 `python3 -m http.server 8190 --bind 127.0.0.1`，打开 `http://127.0.0.1:8190/harness/reuse/community/stagecraft/demo.html`。也可把本目录放进导出 kit 的 `reuse/community/stagecraft/`，使用 kit 自带的 Three.js。示例通过项目本地 Three.js 运行，不依赖 CDN、素材下载、音轨或额外构建步骤。

示例的滑杆直接改变镜头路径进度，按钮改变环境光、屋顶颜色及更新时钟。`canal.mjs` 和 `camera.mjs` 均可直接修改。

```js
import * as THREE from './three.module.js';
import { createCanalStage } from './canal.mjs';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(960, 640);
document.body.append(renderer.domElement);
const stage = createCanalStage({
  THREE, renderer, width: 960, height: 640,
  seed: 3711, reflectionSize: [640, 360], exposure: 1.2,
});

// Your own loop supplies seconds and framing progress.
function draw(milliseconds) {
  stage.render({ seconds: milliseconds / 1000, progress: 0.5 });
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
```

组件不创建 WebGLRenderer、不注册输入、不启动动画循环。返回的 `scene`、`camera`、`materials`、`boats`、`water` 都是普通 Three.js 对象。可改变材质颜色、位置、灯光和相机，也可删改原稿中的几何布局。`seed` 影响原稿的细节随机分布，整体街区布局仍在代码中定义。

`stage.render({view: myCamera, animateCamera: false, postprocess: false})` 使用调用者自己的镜头，并关闭原稿后处理。水面需要先渲染反射，再渲染主场景，这两个 pass 由 `render` 完成。`postprocess` 默认增加一个景深、镜头散射和调色 pass。调用完成后会恢复 renderer 的目标、曝光、色调映射及阴影设置。

`stage.update(seconds)` 只更新船、桨、水面时钟，不负责绘制。单独调用 `renderer.render(stage.scene, stage.camera)` 不会更新反射。移动物体的阴影沿用原稿静态阴影策略，改变光照调用 `setLighting` 会让阴影重新生成。水面反射尺寸可通过创建参数降低，建筑几何和材质细节保留原稿强度，需按目标设备实际测量开销。

窗口变更时自行执行 `renderer.setSize(width,height)` 和 `stage.resize(width,height)`。离开场景调用 `stage.dispose()` 释放本组件创建的几何、材质、阴影和渲染目标。重复释放有效，调用者的 renderer 继续保留。

## 镜头

```js
import { sampleCanalCamera } from './camera.mjs';
const target = sampleCanalCamera({
  camera: stage.camera,
  progress: 0.7, seconds: 3,
  from: [-6.95, 3.31, 14.49], to: [-5.02, 3.31, 14.67],
  lookFrom: [7.19, 1.39, 4.41], lookTo: [4.13, 1.5, 4.41],
  fov: 29.8, sway: 0.026,
});
```

所有坐标、视野角与摇移强度可由作者提供。调用者选择进度和时间，组件不会切换玩家控制。后处理保留原稿 0.08–180 米的景深线性化参数，使用不同裁剪范围的镜头时应关闭或自行调整后处理。

## 浏览器验证

2026-12-20 在项目已有 Chromium 实机运行，77 个顶层物体、101 个网格、86531 个实例及 35 盏灯。通过真实点击和滑杆改变镜头、环境光与屋顶颜色，前后画面有变化，无页面错误。验证覆盖了原始源码哈希、参数生效、反射与后处理运行、调用者 renderer 设置恢复和可重复释放。这是组件运行验证，未声称它能改善任意新作的玩法。
