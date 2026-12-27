# GameHub 标准素材包

五套已选定作品使用同一份 index.json 交给 AGX 的 GameHub 素材页。按实际文件类型列出视频、音频、静态模型、源码和整包，来源与版本写入每套 manifest.json。

在 Game-Anything 仓库根目录运行。

    node harness/tools/art-kits/studio/gallery/library/packs/prepare.mjs
    node harness/tools/art-kits/studio/gallery/library/packs/verify.mjs
    node harness/tools/art-kits/studio/gallery/library/packs/verify-audio.mjs

输出到 exports/gamehub-media/，可用 --out=/absolute/path 改变目录。FFmpeg 不在 PATH 时可设置 FFMPEG。构建需要仓库现有渲染成片和 Node 依赖，源码包解压后可以独立安装依赖运行。

《夏末电车》使用 cinema/sunset.js 的原始动画，《陆家嘴》固定为 V7 八秒夜景延时档。两套 V6 水景保留主粒子与体积水雾源码。只有《朱门入秋》当前带有已导出的 GLB，其他作品的 3D 场景通过源码编辑。

package.zip 包含该作品所有文件、独立 source.zip、许可和 manifest.json。包内 manifest 不列出 package.zip 自身，避免循环校验。顶层 index.json 记录所有下载文件的大小与 SHA-256，包括 package.zip。视听文件使用 MIT 许可，源码包附带 Three.js 等依赖的许可说明。参考录像不分发。

verify-audio.mjs 将五套源码分别解压后合成全部九条音轨，与已选定音轨逐字节比对。临时复现文件保存在 .ga-tmp/gamehub-pack-verification/，无需浏览器。源码 ZIP 和整包固定内部时间戳与 ZIP 属性，相同输入产生稳定哈希。

本目录的 index.json 固定本次交付的文件清单和指纹。原始渲染输出位于本地 library/media/，成片、音频、模型及下载包不放进 Git。要校验已有导出，运行 verify.mjs，无需重新渲染。重新生成时需先备齐 prepare.mjs 中 definitions 指定的渲染输出和封面，再运行打包与校验。每次发布应核对导出清单后再更新本目录的 index.json。
