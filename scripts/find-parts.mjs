// Portable search over editable implementation indexes and a public AGX catalog.
// Reading a catalog does not download or execute its resources.
import {existsSync,readFileSync,realpathSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const read=file=>JSON.parse(readFileSync(file,'utf8'));
const normalize=text=>String(text??'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const oneLine=value=>typeof value==='string'?value:typeof value==='object'&&value?Object.values(value).filter(v=>typeof v==='string').join(' / '):'';
const resolveRoot=()=>{
  const here=path.dirname(fileURLToPath(import.meta.url));
  return existsSync(path.join(here,'reuse/index.json'))?here:path.resolve(here,'../harness');
};
// Index vocabulary for the bundled adapters. Keep project text local and
// never turn a partial keyword match into an installation.
const vocabulary={
  'hub-material':"textures wood stone materials 木质 木纹 纹理",
  'hub-lighting':"lighting lights lantern lamp dusk 照明 灯光 灯笼",
  'hub-water':"water lake pond reflections ripple waves 水面 湖水 倒影 水波 波纹 池塘 海面 湖面 水域 河面",
  'hub-building':"building buildings house houses village shop inn 村庄 小镇 房屋 店铺 酒楼 茶楼 旅馆 客栈 楼房 建筑",
  'hub-glider':"glider gliding lift stall 滑翔 气流 失速 热气流",
  'raincourt-rain':'rainfall rainy raindrops drizzle downpour rain 下雨 雨滴 雨夜 飘雨 降雨 阵雨 雨幕 雨天 溅水 雷雨 暴雨 雨中 雨帘',
  'raincourt-camera':'pan zoom dolly transition camera 运镜 推镜 变焦 镜头切换 转场 相机',
  'canal-complete-scene':'waterfront canal reflections 河道 水巷 水乡 运河 石桥 河岸 水面反射',
  'canal-authored-camera':'framing tracking 取景 视野 机位',
  'frostline-slab':'fracture destructible shatter breakable destruction 破碎 破坏 冰墙 碎裂',
  'earcraft-cue-player':'music melody soundtrack 配乐 音乐 sound sounds sfx audio cue 短音 提示音 音效 试听 听觉反馈',
  'earcraft-result-feedback':'feedback shake stamp confirm 反馈 震动 印章 动作确认 结果提示',
  'playcraft-preemptive-queue':'queue scheduling scheduler preemption priority dispatch 等候 排队 优先级 队列 排程 调度 加急 插队 抢占'
};
export function matchingExamples(text){
  const words=normalize(text);
  const tokens=new Set(words.split(' '));
  return Object.entries(vocabulary).flatMap(([id,terms])=>{
    const match=terms.split(' ').find(t=>/[a-z]/.test(t)?tokens.has(t):words.includes(t));
    return match?[{id,match}]:[];
  });
}
function getLocal(root){
  const lib=path.join(root,'reuse');
  const from=(file,origin)=>(existsSync(path.join(lib,file))?read(path.join(lib,file)).modules:[]).map(row=>({...row,origin}));
  const modules=[...from('index.json','local'),...from('components/index.json','local'),...from('community/index.json','community')];
  return modules.map(row=>{
    const file=path.join(lib,row.entry);
    const source=existsSync(file)?readFileSync(file,'utf8'):'';
    const exports=[...source.matchAll(/export\s+(?:(?:async\s+)?function|const|class)\s+(\w+)/g)].map(m=>m[1]);
    // Older first-party entries declare their renderer as an injected argument.
    const dependencies=row.dependencies??(/\bTHREE\b/.test(source)?['Three.js']:undefined);
    return {...row,dependencies,exports,entry:'reuse/'+row.entry,...(row.demo&&{demo:'reuse/'+row.demo}),...(row.provenance&&{provenance:'reuse/'+row.provenance}),...(row.sources?.[0]&&{sourceFile:row.sources[0].path})};
  });
}
function score(row,query){
  if(!query.length)return 1;
  const text=normalize([row.id,row.kind,row.description,row.name,row.sourceName,row.sourceId,row.use,row.tags,row.dependencies,row.exports,row.capabilities].map(v=>typeof v==='object'?JSON.stringify(v):v).join(' '));
  // A parameter in a usage example (camera, first, person) need not be
  // the behaviour supplied by the module. Keep actual export names searchable.
  let total=0,matched=0;
  for(const q of query){
    // A cue player is not a character controller. Ignore the ambiguous
    // noun in mixed requests unless there is an independent capability hit.
    if(query.length>1&&/^(a|an|on|in|with|by|to|for|of|the|and|as|from|player)$/.test(q))continue;
    if(q==='pointer'&&query.includes('lock'))continue;
    const matches=value=>/[a-z0-9]/.test(q)?value.split(' ').some(word=>word===q||word===q+'s'):value.includes(q);
    if(matches(text)){matched++;total+=1;}
    else if(/^\p{Script=Han}{3,}$/u.test(q)){
      // Chinese requests often join several short capabilities without spaces.
      const pairs=Array.from(q.matchAll(/(?=(..))/gu),m=>m[1]);
      const hits=pairs.filter(pair=>text.includes(pair)).length;
      if(hits)total+=hits/pairs.length;
      if((vocabulary[row.id]??'').split(' ').some(word=>word.length>=2&&q.includes(word)))total+=1;
    }
    if(matches(vocabulary[row.id]??'')){total+=4;}
    if(matches(normalize(row.id)))total+=2;
    if(matches(normalize(row.sourceName)))total+=2;
    if(matches(normalize(row.description)))total+=2;
    if(matches(normalize(row.capabilities)))total+=3;
  }
  return (total+matched)/query.length;
}
// Public metadata only. Rank specific terms above common API or genre words.
export function matchCatalog(items,query){
  const terms=normalize(query).match(/\p{Script=Han}+|[^\p{Script=Han}\s]+/gu)??[];
  if(!terms.length)return [];
  const ranked=new Map();
  const rendering=terms.some(t=>/^(webgl|shader|lighting|renderer|rendering|mesh|texture|camera|fov)$/.test(t)||/镜头|相机|渲染|光照|纹理/.test(t));
  const controls=terms.some(t=>/^(controller|wasd|steering|movement|controls)$/.test(t)||/操控|移动|操纵/.test(t));
  const audio=terms.some(t=>/^(sound|sfx|music|audio)$/.test(t)||/音效|音乐/.test(t));
  for(const term of new Set(terms.map(t=>t.replace(/游戏|组件|玩法|实现|机制/g,'')))){
    if(term.length<2||/^(an|in|as|to|of|on|is|it|how|the|for|and|with|from|game|offline|local|web|3d|2d|js|three|scene|engine|module)$/.test(term))continue;
    const hits=[];
    for(const row of items){
      // Words in a game's title alone (e.g. "space") describe its setting.
      // For a rendering request, simulation rules from that game are noise.
      if(rendering&&row.entry==='turn.mjs'&&!terms.some(t=>/^(turn|simulator|simulation)$/.test(t)))continue;
      if(controls&&!audio&&/audio|cue-player|chiptune/i.test(row.entry))continue;
      if(controls&&term==='player'||term==='pointer'&&terms.includes('lock'))continue;
      const match=score({id:row.id,name:row.name,tags:row.tags,use:row.use,exports:[row.api?.split('(')[0]]},[term]);
      const specific=row.tags.some(t=>/^\p{Script=Han}{2,}$/u.test(t)&&term.includes(t));
      if(specific||match>=0.25)hits.push([row,match+Number(specific)]);
    }
    for(const [row,s] of hits){
      const hit=ranked.get(row)??{weight:0,count:0};
      hit.count++;
      hit.weight+=s/hits.length;
      const exact=row.tags.some(tag=>normalize(tag)===term||/^\p{Script=Han}{2,}$/u.test(tag)&&term.includes(tag));
      const fn=normalize(row.api?.split('(')[0]);
      if(exact||fn.split(' ').includes(term)&&!/^(get|set|create|make|sample|player|at)$/.test(term)){
        hit.tag=true;
        hit.weight+=2/hits.length;
      }
      ranked.set(row,hit);
    }
  }
  return [...ranked].filter(([,hit])=>terms.length<3||hit.count>1||hit.tag)
    .sort((a,b)=>b[1].weight-a[1].weight).map(([row])=>row);
}
function summarize(row){
  return {id:row.id,version:row.version,revision:row.revision,kind:row.kind,entry:row.entry,description:row.description,api:row.api,license:row.license,...(row.exampleCall&&{exampleCall:row.exampleCall,effect:row.effect,exampleGame:row.exampleGame}),
    ...(row.exports?.length&&{exports:row.exports}),...(row.dependencies&&{dependencies:row.dependencies}),
    ...(row.demo&&{demo:row.demo}),...(row.previewSteps&&{previewSteps:row.previewSteps}),...(row.notes&&{notes:row.notes}),
    source:row.sourcePage||row.sourceFile||'Game-Anything',...(row.sourceName&&{sourceName:row.sourceName}),
    ...(row.sourceId&&{sourceId:row.sourceId}),...(row.provenance&&{provenance:row.provenance}),
    copy:'Copy the containing directory with its LICENSE, provenance and original files; inspect imports for further dependencies.'};
}
export function communityParts(root=resolveRoot()){
  return getLocal(root).filter(row=>row.origin==='community').map(summarize);
}
export function findParts(query='',{root=resolveRoot(),catalog,limit=3,combined=false}={}){
  if(!Number.isInteger(limit)||limit<1||limit>10)throw Error('limit must be 1..10');
  const local=getLocal(root),terms=normalize(query).match(/\p{Script=Han}+|[^\p{Script=Han}\s]+/gu)??[];
  // Engine names and general context are not capabilities when supplied
  // alongside an actual design need. Keep pure library lookups working.
  const specific=terms.filter(t=>!/^(?:3d|2d|three|js|scene|game|offline|library|module|local|starter|webgl|browser|场景|游戏)$/.test(t));
  const motion=specific.some(t=>/^(controller|controls|wasd|steering|movement)$/.test(t)||/操控|移动|操纵/.test(t));
  const audio=specific.some(t=>/^(sound|sfx|music|audio)$/.test(t)||/音效|音乐/.test(t));
  const ranked=rows=>rows.filter(row=>!(motion&&!audio&&/audio|cue-player|chiptune/i.test(row.id))).map((row,i)=>({row,i,score:score(row,specific.length?specific:terms)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,limit).map(x=>x.row);
  if(combined)return ranked(local).map(summarize);
  let online=[],catalogInfo;
  if(catalog){
    const data=read(catalog);
    if(!Array.isArray(data.items))throw Error('Expected public catalog {items:[...]}');
    if(data.items.length>10000)throw Error('Catalog is too large');
    online=data.items.filter(row=>/^[a-f0-9]{16}$/.test(row.id??'')).map(row=>{
      const components=local.filter(m=>m.sourceId===row.id);
      return {...row,name:oneLine(row.name),use:oneLine(row.use),capabilities:components.map(m=>[m.description,m.api,m.dependencies].flat().join(' ')).join(' ')};
    });
    catalogInfo={source:data.source||'provided public catalog',fetchedAt:data.fetchedAt||null,items:online.length,checkedOnline:false};
  }
  return {query,groups:{local:ranked(local.filter(m=>m.origin==='local')).map(summarize),community:ranked(local.filter(m=>m.origin==='community')).map(summarize),
    online:ranked(online).map(row=>({id:row.id,type:row.type,name:row.name,use:row.use?.slice(0,360),license:row.license,
      ...(row.capabilities&&{indexedCapabilities:row.capabilities.slice(0,500)}),get:'agx_get({id:"'+row.id+'"})',page:'https://agx.cool/#/gamehub/assets/'+row.id}))},
    indexed:{local:local.filter(m=>m.origin==='local').length,community:local.filter(m=>m.origin==='community').length},
    ...(catalogInfo&&{catalog:catalogInfo}),
    usage:'Results are optional. Open the implementation/API before choosing. Serve the kit locally to run demos. agx_get rechecks online availability, permission and integrity. Search does not download, select a game design or execute code.'};
}
// The exported offline kit has no network client. Only the trusted installation
// supplies a live search function, and only an explicit flag uses it.
export async function runFindParts(args,search){
  const words=[];
  let catalog,limit=3,live=false;
  for(let i=0;i<args.length;i++){
    const a=args[i];
    if(a==='--catalog')catalog=args[++i];
    else if(a==='--limit')limit=Number(args[++i]);
    else if(a==='--agx')live=true;
    else if(a==='--help'){
      console.log((search?'game-anything find-parts [--agx]':'node find.mjs')+' [query] [--catalog FILE] [--limit 3]');
      return;
    }else words.push(a);
  }
  const query=words.join(' '),result=findParts(query,{catalog,limit});
  if(!live && !search)result.liveLookup='Offline results only. Optional live lookup: find_parts in the host MCP tools, or game-anything find-parts --agx [query] with the installed CLI.';
  if(live){
    if(!search)throw Error('For live results use game-anything find-parts --agx [query] from the installed package.');
    try{
      const {total,items,source,browse,timing}=await search(query,{limit});
      const describe=({id,name,use,license,sha256,component})=>({
        id,name,use,license,sha256,component,get:'game-anything agx-parts get '+id+' NEW_DIRECTORY'
      });
      result.agx={state:'available',source,total,items:items.slice(0,limit).map(describe),timing,
        ...(browse&&{browse:{...browse,...(browse.items&&{items:browse.items.slice(0,limit).map(describe)})}})};
    }catch(error){
      result.agx={state:'unavailable',code:error.code??'request-failed',http:error.http,retryAfterSeconds:error.retryAfterSeconds};
    }
  }
  console.log(JSON.stringify(result,null,2));
}
if(process.argv[1]&&existsSync(process.argv[1])&&realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
  try{await runFindParts(process.argv.slice(2));}
  catch(e){console.error(e.message);process.exitCode=1;}
}
