import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export const library = fileURLToPath(new URL('../', import.meta.url));
export const root = resolve(library, '../../../../../..');
export const output = resolve(process.argv.find(a => a.startsWith('--out='))?.slice(6) || join(root, 'exports/gamehub-media'));
const media = join(library, 'media');
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const text = (path, content) => {mkdirSync(dirname(path), {recursive:true}); writeFileSync(path, content)};
const license = 'MIT';
const epoch=new Date('2026-12-18T00:00:00Z');
function normalizeTimes(folder){
  for(const file of readdirSync(folder)){const p=join(folder,file);if(statSync(p).isDirectory())normalizeTimes(p);utimesSync(p,epoch,epoch);}
}
const three = join(root, 'modes/guided/starters/3d/game/assets/three');
const definitions = [
  {id:'raincourt', version:'1.0.0', name:['朱门入秋','Autumn at the Vermilion Gate'], description:['秋雨中的双进庭院，包含四段运镜、独立音轨与三件静态建筑模型。','A rainy Chinese courtyard with four camera shots, separate audio tracks and three static architectural models.'], tags:['国风','庭院','雨','建筑','写实','courtyard','rain'], duration:24, folder:'films/raincourt', main:'main.js', render:'shoot.mjs', audio:'mix.mjs', poster:'raincourt-2-poster.jpg', film:'raincourt-film.mp4', sounds:[['raincourt-score.mp3','score.mp3',['秋雨配乐','Autumn rain score'],'music'],['raincourt-effects.mp3','effects.mp3',['庭院雨声与脚步','Courtyard rain and footsteps'],'sfx'],['raincourt-mix.mp3','mix.mp3',['庭院完整混音','Courtyard full mix'],'mix']], models:[['door','朱漆双扇门','Vermilion double door'],['gate','月洞门墙','Moon gate wall'],['hall','格扇厅堂','Timber hall']]},
  {id:'sunset', version:'1.0.0', name:['夏末电车','Late Summer Tram'], description:['纯代码绘制的日漫晚霞电车镜头，包含独立配乐和环境音。','A code-drawn anime sunset tram scene with separate music and ambient sound.'], tags:['日漫','晚霞','电车','天空','anime','sunset','tram'], duration:12, folder:'cinema', main:'sunset.js', render:'shoot.mjs', audio:'mix.mjs', poster:'sunset-0-poster.jpg', film:'sunset-film.mp4', sounds:[['sunset-score.mp3','score.mp3',['夏末配乐','Late summer score'],'music'],['sunset-effects.mp3','effects.mp3',['电车与城市环境音','Tram and city ambience'],'sfx'],['sunset-mix.mp3','mix.mp3',['夏末完整混音','Late summer full mix'],'mix']]},
  {id:'lujiazui', version:'7.0.0', name:['上海陆家嘴 · 浦江夜航','Lujiazui · Huangpu River at Night'], description:['八秒夜景延时航拍，建筑、幕墙、交通、水面及音轨由代码生成。','An eight-second night timelapse with code-generated architecture, facades, traffic, water and sound.'], tags:['上海','陆家嘴','城市','航拍','夜景','city','aerial','Shanghai'], duration:8, folder:'films/lujiazui-v3', main:'main.js', render:'render.mjs', audio:'audio.mjs', poster:'studies/timelapse/lujiazui-0-poster.jpg', film:'studies/lujiazui-v7-night.mp4', sounds:[['studies/timelapse/lujiazui-mix.mp3','mix.mp3',['浦江夜航环境混音','Huangpu night ambience'],'mix']]},
  {id:'cascade', version:'6.0.0', name:['林涧瀑声','Forest Cascade'], description:['不规则水粒下落、撞岩飞溅、体积水雾、湿岩与森林植被。','Irregular falling water, rock impacts, volumetric mist, wet stone and forest foliage.'], tags:['瀑布','森林','水雾','山川','写实','waterfall','forest','mist'], duration:12, folder:'films/cascade-v6', main:'main.js', render:'render.mjs', audio:'sound.mjs', poster:'studies/water6/cascade-0-poster.jpg', film:'studies/water6/cascade-film.mp4', sounds:[['studies/water6/cascade-mix.mp3','mix.mp3',['林涧瀑布混音','Forest cascade sound mix'],'mix']]},
  {id:'watertown', version:'6.0.0', name:['水巷灯市','Lanterns on the Canal'], description:['参考乌镇构图的虚构水巷，包含临水建筑、木廊、乌篷船与夜景倒影。','A fictional Wuzhen-inspired canal with riverside buildings, wooden walkways, covered boats and night reflections.'], tags:['江南','水巷','夜景','建筑','写实','canal','architecture','night'], duration:12, folder:'films/watertown-v6', main:'main.js', render:'render.mjs', audio:'audio.mjs', poster:'studies/water6/watertown-0-poster.jpg', film:'studies/water6/watertown-film.mp4', sounds:[['studies/water6/watertown-mix.mp3','mix.mp3',['水巷夜泊混音','Canal night sound mix'],'mix']]},
];

function sourcePackage(def, dest) {
  const stage = mkdtempSync(join(tmpdir(), 'ga-media-source-'));
  try {
    const moduleFolder = 'films/'+def.id;
    const original = join(library, def.folder);
    const included = def.id==='sunset' ? ['sunset.js','shoot.mjs','mix.mjs'] : readdirSync(original).filter(f => /\.(js|mjs)$/.test(f) && !['package.mjs','compare.py'].includes(f));
    for (const f of included) {
      let data = readFileSync(join(original, f), 'utf8').replaceAll('../../../../../../../../modes/guided/starters/3d/game/assets/three/', '../../');
      if (def.id==='sunset') {
        data=data.replace("const id=process.argv[2]||'autumn'", "const id=process.argv[2]||'sunset'").replace("new URL('../media/'", "new URL('../../media/'");
        if (f==='mix.mjs') data=data.replace(' mix.save(id+', " if(id==='autumn')continue;\n mix.save(id+");
      }
      if (['cascade','watertown'].includes(def.id)) data=data.replaceAll('media/studies/water6/', 'media/');
      if (def.id==='lujiazui' && f==='take.mjs') data="import {fileURLToPath} from 'node:url';\nexport const lapse=true;\nexport const duration=8;\nexport const folder=fileURLToPath(new URL('../../media/',import.meta.url));\n";
      text(join(stage,moduleFolder,f),data);
    }
    if (def.id==='raincourt') text(join(stage,'atlas/export.mjs'),readFileSync(join(library,'atlas/export.mjs'),'utf8').replace('../../../../../../../modes/guided/starters/3d/game/assets/three/','../'));
    for (const f of ['three.module.js','three.core.js']) copyFileSync(join(three,f),join(stage,f));
    for (const f of ['LICENSE','THIRD_PARTY_NOTICES.md']) copyFileSync(join(root,f),join(stage,f));
    mkdirSync(join(stage,'media'));
    const dependencies=Object.fromEntries(['playwright','esbuild',...(def.id==='raincourt'?['@gltf-transform/core']:[])].map(pkg=>[pkg,JSON.parse(readFileSync(join(root,'node_modules',pkg,'package.json'))).version]));
    text(join(stage,'package.json'),JSON.stringify({name:'ga-media-'+def.id,private:true,type:'module',version:def.version,dependencies},null,2)+'\n');
    const check=def.id==='raincourt'?' check':def.id==='sunset'?' sunset check':def.id==='lujiazui'?' check':' --check';
    const renderArg=def.id==='sunset'?' sunset':'';
    const commands=[`node ${moduleFolder}/${def.render}${check}`,`node ${moduleFolder}/${def.render}${renderArg}`,`node ${moduleFolder}/${def.audio}`,...(def.id==='raincourt'?[`node ${moduleFolder}/models.mjs`]:[])];
    const readme=`# ${def.name[0]} / ${def.name[1]}\n\nVersion ${def.version}. ${def.description[0]}\n\n所有几何、图像和声音均由代码生成。需要 Node.js 22+、Chromium 和带 AAC、libmp3lame 的 FFmpeg。若 FFmpeg 不在 PATH，设置 FFMPEG 为可执行文件绝对路径。在此目录执行。\n\n    npm install\n    npx playwright install chromium\n${commands.map(s=>'    '+s).join('\n')}\n\n第一条只生成检查图，第二条导出视频，第三条合成声音并混入视频。输出在 media/。重复执行会覆盖同名文件。视频渲染需支持 WebGL2、H.264 WebCodecs。macOS 使用 Metal。\n\n主代码为 ${moduleFolder}/${def.main}。音频生成入口为 ${moduleFolder}/${def.audio}。${def.id==='lujiazui'?'该包固定使用已选定的八秒 V7 延时档，take.mjs 定义时长与模拟时钟。':''}${def.id==='sunset'?'此素材为 Canvas 动画，未包含 3D 模型。':''}${def.id==='raincourt'?'GLB 包含静态网格与顶点色，程序材质、雨和光影需运行源码。':''}\n\n源码与生成的内容按 MIT 许可提供。Three.js 的许可包含在 THIRD_PARTY_NOTICES.md 中。参考实拍和第三方录像未包含在包中。\n`;
    text(join(stage,'README.md'),readme);
    normalizeTimes(stage);
    execFileSync('zip',['-X','-q','-r',dest,'.'],{cwd:stage,env:{...process.env,TZ:'UTC'}});
    return {entry:moduleFolder+'/'+def.main,commands};
  } finally {rmSync(stage,{recursive:true,force:true});}
}

function checkedCopy(from,to) {
  if(!existsSync(from)) throw new Error('Required accepted asset missing: '+from);
  mkdirSync(dirname(to),{recursive:true});copyFileSync(from,to);
}

export function prepare() {
  mkdirSync(output,{recursive:true});
  const index={version:1,packs:[]};
  for(const def of definitions) {
    const folder=join(output,def.id);mkdirSync(folder,{recursive:true});
    const files=[];
    function add(from,name,mediaType,names,cat,extra={}){
      const target=join(folder,name);checkedCopy(from,target);
      const row={path:def.id+'/'+name,media:mediaType,name:names,bytes:statSync(target).size,sha256:hash(target),cat,...extra};
      files.push(row);return row;
    }
    add(join(media,def.film),'film.mp4','video',def.name,'scene',{seconds:def.duration,w:1920,h:1080,poster:def.id+'/poster.jpg'});
    checkedCopy(join(media,def.poster),join(folder,'poster.jpg'));
    for(const [from,name,label,cat] of def.sounds)add(join(media,from),name,'audio',label,cat,{seconds:def.duration});
    if(def.id==='raincourt') {
      for(let i=0;i<4;i++){
        checkedCopy(join(media,`raincourt-${i}-poster.jpg`),join(folder,`shot-${i+1}-poster.jpg`));
        add(join(media,`raincourt-${i}.mp4`),`shot-${i+1}.mp4`,'video',[["铜环听雨","雨落青石","穿门入院","檐灯转焦"][i],["Rain on the door ring","Rain on stone","Entering the courtyard","Eaves and lanterns"][i]],'scene',{seconds:[4,6,8,6][i],w:1920,h:1080,poster:def.id+`/shot-${i+1}-poster.jpg`});
      }
      for(const [part,zh,en] of def.models){
        checkedCopy(join(media,`raincourt-${part}-poster.jpg`),join(folder,`${part}-poster.jpg`));
        add(join(media,`raincourt-${part}.glb`),`${part}.glb`,'model',[zh,en],'prop',{poster:def.id+`/${part}-poster.jpg`});
      }
    }
    const src=join(folder,'source.zip');
    if(existsSync(src))rmSync(src);
    const source=sourcePackage(def,src);
    files.push({path:def.id+'/source.zip',media:'source',name:[def.name[0]+' · 可编辑源码',def.name[1]+' · Editable source'],bytes:statSync(src).size,sha256:hash(src),cat:'source',entry:source.entry});
    const pack={id:def.id,version:def.version,name:def.name,description:def.description,tags:def.tags,author:'Game-Anything',license,poster:def.id+'/poster.jpg',files};
    text(join(folder,'manifest.json'),JSON.stringify(pack,null,2)+'\n');
    text(join(folder,'README.md'),`# ${def.name[0]}\n\n${def.description[0]}\n\nfilm.mp4 是完整有声成片。${def.sounds.map(s=>s[1]+' 是'+s[2][0]).join('，')}。source.zip 包含可独立运行的源码、依赖清单、生成步骤及许可。\n\n${def.models?'模型是静态网格与顶点色，程序光影和动态水雨需运行源码。\n\n':''}文件大小、SHA-256 与版本见 manifest.json。参考视频未分发。\n`);
    copyFileSync(join(root,'LICENSE'),join(folder,'LICENSE'));
    const archive=join(folder,'package.zip');if(existsSync(archive))rmSync(archive);
    normalizeTimes(folder);
    execFileSync('zip',['-X','-q','-0',archive,...readdirSync(folder).filter(f=>f!=='package.zip')],{cwd:folder,env:{...process.env,TZ:'UTC'}});
    files.push({path:def.id+'/package.zip',media:'package',name:[def.name[0]+' · 完整素材包',def.name[1]+' · Complete pack'],bytes:statSync(archive).size,sha256:hash(archive),cat:'package'});
    index.packs.push(pack);
    text(join(output,'index.json'),JSON.stringify(index,null,2)+'\n');
    console.log(def.id,files.length,'files',def.version);
  }
  return index;
}
if(resolve(process.argv[1]||'')===fileURLToPath(import.meta.url))prepare();
