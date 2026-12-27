# 十种动法 · 可交互美术素材

[十件总览](collection.jpg) · [操作后画面](played.jpg) · [试听合成器](orbit.wav) · [安装后接入代码](rows.json) · [交互读数](results.json)

这一批使用本地 Three.js、Canvas 程序绘制和 Web Audio。画廊里的缩略图来自浏览器实拍。点开后按当前输入实时绘制。每件的目录都含 MIT 许可、可编辑源码、文件校验值和实际调用模块的 demo.html。运行时保留 [printroom](../../harness/reuse/community/printroom/README.md) 与随安装包一起复制的依赖。黏土生物和圣堂复用了上一批的基础造型函数，没有导入已有作品、外部贴图或模型。

| 作品与源码 | 技术和操作 | 玩法接入 |
| --- | --- | --- |
| [江上有山](../../harness/reuse/community/cloud-scroll/index.mjs) | 拖动山水，分形山脊、皴笔、递归松枝分层移动 | visited 记录三个探索区段，可据此解锁地图 |
| [七号线末班车](../../harness/reuse/community/neon-express/index.mjs) | 按住右侧加速，进入站台区后按住左侧刹车。像素天际线、雨线和逐行倒影随速度变化 | stops 仅在停靠范围内降到低速才增加，同一站不重复算 |
| [一拳打出画框](../../harness/reuse/community/pulp-strike/index.mjs) | 在靶心按住蓄力后松开。机械拳套使用网点着色、反面描边与打击停顿 | hits 同时检查落点和力度 |
| [灯下游龙](../../harness/reuse/community/lantern-dragon/index.mjs) | 拖火珠或让龙翻身。镂花龙头带动 32 节等距链条 | 读取 joints 做接触判定，示例按 turns 统计翻身 |
| [借一束光](../../harness/reuse/community/prism-rose/index.mjs) | 点镜片旋转，观察折线光路和星门 | route 给出逐次反射位置，lit 控制门。采用理想直角反射 |
| [万花筒没有尽头](../../harness/reuse/community/disk-palace/index.mjs) | 拖动双曲圆盘，轻点切换拼花。着色器通过圆反演与角域折叠绘制八边形镶嵌 | pattern 为纹样编号。边缘最多迭代 25 次 |
| [星环唱机](../../harness/reuse/community/wave-orchestra/index.mjs) | 先播放，点音轨改节拍，拖动改明亮度。六轨合成、立体声回声和示波器 | notes 给出已调度音符数。需要手势启动，精确同步应读音频时钟 |
| [只吃甜甜圈](../../harness/reuse/community/clay-maw/index.mjs) | 点移动糖果，或用按钮自动瞄准。形变网格、凹凸纹理、十格定格动作 | 舌头收回才计入 eaten，糖果稍后再生 |
| [玫瑰窗下](../../harness/reuse/community/abbey-vault/index.mjs) | 拖动观察和调整肋拱高度，按按钮沿中殿前进 | bay 指示视点，可作为探索进度。拱顶为程序造型 |
| [南渡](../../harness/reuse/community/paper-migration/index.mjs) | 按下切阵，拖动引导群鸟。折面绕轴扇动，邻域避让与队形吸引共同驱动顶点 | formation 区分两种队形 |

## 复验方法

使用空目录。仓库根执行以下命令。本机需要 Node、Chromium 和 Python 3。解压独立包后可直接在包含 game 的目录执行最后一行。不要用 file 协议打开。

```sh
work=$(mktemp -d)
npm pack --pack-destination "$work"
cp eval/interactive-arts/{install.mjs,check.mjs,sound.mjs,index.html} "$work/"
cd "$work"
npm install ./game-anything-*.tgz
node_modules/.bin/game-anything init
node install.mjs
cp rows.json index.html game/
python3 -m http.server 28760 --bind 127.0.0.1 --directory game
```

访问[本地画廊](http://127.0.0.1:28760/)。在临时目录另一个终端运行 `node check.mjs` 和 `node sound.mjs`。安装脚本通过 creation-host 依次调用 find_parts、preview_part 和 use_part。check.mjs 从画廊逐件进入，使用点击、按住、拖动和示例按钮验证 ◆ 对应的状态。自动化覆盖桌面 Chromium，未在真实手机、低端显卡或实体音箱上验收。离线音频用同一合成器渲染默认 16 步，共 18 个音符，双声道 44.1 kHz，峰值 0.2542，均方根幅值 0.0450。
