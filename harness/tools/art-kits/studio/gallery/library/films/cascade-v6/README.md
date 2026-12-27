# 林涧瀑声

main.js 控制岩壁、植被、镜头和飞沫，discharge.js 计算主水流和二次飞溅，mist.js 控制撞击后的雾滴扩散与体积密度。 sound.mjs 独立合成立体声。渲染不读取外部影像、录音或模型。

在解压目录使用 Node.js、支持 WebGL2 和 WebCodecs 的 Chromium 及带 libmp3lame 和 AAC 的 FFmpeg。渲染器默认使用 macOS Metal。若 FFmpeg 不在 PATH，请将环境变量 FFMPEG 指向其可执行文件。

    npm install
    npx playwright install chromium
    node films/cascade-v6/render.mjs --check
    node films/cascade-v6/render.mjs
    node films/cascade-v6/sound.mjs

输出在 media/studies/water6/ 下。--check 只渲染检查图。完整渲染后运行音频脚本会生成 cascade-mix.mp3 和 cascade-film.mp4（12 秒，1920×1080，24 fps）。重复运行会覆盖同名输出。

discharge.js 中的 u 为水粒在瀑口的横向位置，born 是离开瀑口的时刻。vx、vy 和 drag 控制初速和空气阻力。ti 为求交得到的撞岩时间，shelf 为近似碰撞面。更改前景岩石位置后需同步更新碰撞面。主流使用 989200 个水粒采样位置，调整 count 时应同步调整 opticalMass，以免改变曝光。该着色器使用 1920×1080 深度缓冲区坐标。

mist.js 的 deposit 控制雾滴阻力、风和沉降。main.js 的 spray 控制从主体吹离的细小水滴。固定时刻渲染不依赖上一帧。
