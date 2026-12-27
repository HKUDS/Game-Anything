# 朱门入秋 · 秋雨

Three.js + GLSL 构建双进院落。所有几何、材质和声音由程序生成。入口 main.js，lighting.js 末尾的 shots 是镜头起止位置、目标、视角和光圈参数。shoot.mjs 将四段渲染以每秒 24 帧导出。mix.mjs 合成雨声、环境音和配乐，合成 24 秒成片。

使用 Node.js 22、支持 WebGL2 和 H.264 WebCodecs 的 Chromium、安装有 AAC 和 libmp3lame 编码器的 FFmpeg。若 FFmpeg 不在 PATH 上，设置 FFMPEG 环境变量。在解压根目录运行

    npm install
    npx playwright install chromium
    node films/raincourt/shoot.mjs check
    node films/raincourt/shoot.mjs
    node films/raincourt/mix.mjs
    node films/raincourt/models.mjs

media 中的 raincourt-0、1、2、3 为无声分镜，film 为有声成片，score、effects、mix 分别为配乐、环境音效和混合音轨。三件建筑 GLB 仅包含静态网格和顶点色，动态光影与风吹落叶需运行渲染程序。

四个镜头依次为铜环（4 秒）、雨落青石（6 秒）、穿门入院（8 秒）和檐灯转焦（6 秒）。main.js 构建庭院，rain.js 控制降雨，lighting.js 控制湿地反射和景深。
