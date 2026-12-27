# 水巷灯市 / Lanterns on the Canal

Version 6.0.0. 参考乌镇构图的虚构水巷，包含临水建筑、木廊、乌篷船与夜景倒影。

所有几何、图像和声音均由代码生成。需要 Node.js 22+、Chromium 和带 AAC、libmp3lame 的 FFmpeg。若 FFmpeg 不在 PATH，设置 FFMPEG 为可执行文件绝对路径。在此目录执行。

    npm install
    npx playwright install chromium
    node films/watertown/render.mjs --check
    node films/watertown/render.mjs
    node films/watertown/audio.mjs

第一条只生成检查图，第二条导出视频，第三条合成声音并混入视频。输出在 media/。重复执行会覆盖同名文件。视频渲染需支持 WebGL2、H.264 WebCodecs。macOS 使用 Metal。

主代码为 films/watertown/main.js。音频生成入口为 films/watertown/audio.mjs。

源码与生成的内容按 MIT 许可提供。Three.js 的许可包含在 THIRD_PARTY_NOTICES.md 中。参考实拍和第三方录像未包含在包中。
