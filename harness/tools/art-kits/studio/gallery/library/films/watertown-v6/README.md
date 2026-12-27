# 水巷灯市

main.js 控制各栋房屋的开间、檐口、临水廊道、灯位、系船和水面反射。构图参考乌镇夜景，街区为虚构。 audio.mjs 独立合成立体声。渲染不读取外部影像、录音或模型。

在解压目录使用 Node.js、支持 WebGL2 和 WebCodecs 的 Chromium 及带 libmp3lame 和 AAC 的 FFmpeg。渲染器默认使用 macOS Metal。若 FFmpeg 不在 PATH，请将环境变量 FFMPEG 指向其可执行文件。

    npm install
    npx playwright install chromium
    node films/watertown-v6/render.mjs --check
    node films/watertown-v6/render.mjs
    node films/watertown-v6/audio.mjs

输出在 media/studies/water6/ 下。--check 只渲染检查图。完整渲染后运行音频脚本会生成 watertown-mix.mp3 和 watertown-film.mp4（12 秒，1920×1080，24 fps）。重复运行会覆盖同名输出。

plots 各列依次为房屋中心横坐标、开间总宽、临水面位置、檐高、进深和建筑类型，单位为米。yaw 控制每栋房屋的朝向，局部坐标下的室内灯和门窗随房屋一起偏转。tree 内的 limb 控制分叉和枝干收细。修改灯杆位置时，请同步修改水面着色器里的灯位。

灯光由 light 函数建立。六个主光源在第一次渲染时计算静态阴影。若调整了遮挡物的位置，需要在相应帧将 renderer.shadowMap.needsUpdate 设为 true。木窗后有可编辑的茶铺内景。后期使用全分辨率 HDR 画面的多级采样计算灯晕。
