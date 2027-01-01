import {argsForPlan,designHeader,refineGame,artChoices} from '../harness/cli/lib/creation/refine-game.mjs';
import {gameSchema,gamePlan} from '../harness/cli/lib/creation/game-plan.mjs';
import {stageId,art,sceneSchema,installStage} from '../harness/cli/lib/creation/stage.mjs';
import {declaredGameImports} from '../harness/cli/lib/creation/play-diagnosis.mjs';
import {browserMedia} from '../harness/cli/lib/creation/agx.mjs';
import {studioContext} from '../harness/cli/lib/creation/studio.mjs';
import {mkdtempSync,realpathSync,lstatSync,writeFileSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {join,relative,posix} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {findParts,communityParts,matchingExamples,matchCatalog} from './find-parts.mjs';
import {catalog,install,gameFolder,failure} from './community-host.mjs';
import {regularFile,sha256} from '../harness/cli/lib/reuse-files.mjs';
import {VERSION} from '../harness/core/version.mjs';

// Parse only. Keep ordinary ES modules (including imports) unchanged. When a
// local name shadows a provided helper, isolate the sketch and expose only its
// input and frame callbacks. Never evaluate submitted code in the host.
async function sketchModule(study,source,header=""){
  const {parse}=await import('acorn');
  const shell=readFileSync(new URL('sketch.mjs',study),'utf8');
  const build=body=>header+shell.replace('/* INSERT */',()=>body);
  const check=code=>parse(code,{ecmaVersion:'latest',sourceType:'module'});
  const plain=build(source);
  try{
    check(plain);
    return plain;
  }catch(original){
    const isolated=build(`let press,frame;
{
${source}
  connect(typeof press==='function'?press:null,typeof frame==='function'?frame:null);
}
function connect(input,step){press=input;frame=step}`);
    try{
      check(isolated);
      return isolated;
    }catch{
      throw Error('Check the sketch before installing: '+original.message);
    }
  }
}

// Source in a JSON string can expand on escaping. The host still enforces
// its separate 65536-character line limit, including metadata and escapes.
const sketchLimit=32768;
const sketchFiles=['direction.mjs','compose.mjs','anatomy.mjs','rig.mjs','world.mjs','visibility.mjs'];
const schema=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false});
const shelf=communityParts();
const byId=new Map(shelf.map(row=>[row.id,row]));
const extensionIds=[...byId.keys()];
const parts=[
  {name:'find_parts',description:'Use titles for a compact offline shortlist of named parts in one call, or query for discovery. By default, try the skill-designed game first. Search for a specific shortcoming, a comparison candidate or an explicitly requested part. Replay the same inputs before keeping a change. Pass tryPreview to preview_part. Copy import into your entry and follow resolve. Local search includes a dated GameHub index. Indexed IDs need a download only when selected. online:true sends only query to AGX, optional for offline games.',inputSchema:schema({titles:{type:'array',items:{type:'string',maxLength:120},minItems:1,maxItems:24},query:{type:'string',maxLength:120},online:{type:'boolean'}})},
  {name:'use_part',description:'Install editable source with license, dependencies and imports in game/. For a new 3D game use id three with game:{subject,mode,layout,scenery}. Installs editable three-level play and previews the first move. Design each hero from shape and parts. Then call use_part again with id three and refine:{changed fields} to edit and play all chapters. Try timing duet for two sides, arc for five. Choose route trail/rise, switch orbit/bench/arc, queue bench/arc. For custom mechanics use sculpt:true and sketch. For Canvas use code2anything. Include scene for an editable playable plan, catch or sequence game. Omit scene for a Canvas renderer with your own rules. Offline Three.js is available as three or scene (with physics). Returns optional GameHub imports resolved locally on play. Only remote IDs require network. Never overwrites files.',
    inputSchema:schema({
      game:gameSchema,
      refine:{type:'object',description:'With id three alone after creation, pass only changed game fields like {framing:"portrait",shape:{eyes:1.08}}. Merges shape and loft, replaces parts. Edits the generated plan and plays loss, retry and three levels.'},
      scene:sceneSchema,
      sculpt:{type:'boolean',description:'Only for a custom mechanic outside route, timing, switch and queue. For three only. Install editable details.mjs and return a tiny interactive HTML study instead of catalog suggestions. Add sketch on a blank project for an authored first move.'},
      sketch:{type:'string',maxLength:sketchLimit,description:'With three and sculpt:true on a blank project. Supply a few lines of your own browser JS including function press(x,y,key){}. Writes game/index.html and game/sketch.mjs. Optional frame(t,dt) in seconds. For 3D use design_reading specialty threejs. art.compose provides staging, forms, grip and impact. Use stage.creature for animals, stage.actor for upright characters. art.pick(x,y,[mesh]) returns the nearest supplied root or null. T or THREE, scene, joint, finish, oval, panel, link, solid, seam, say(text) and state are ready. Full sizes. Visible span 6.'},
      id:{type:'string',maxLength:120,description:'code2anything, three, scene or an ID from find_parts'},
      query:{type:'string',maxLength:120,description:'Optional design need for three or scene. Rank local imports without downloading or adding them.'},
      include:{type:'array',description:'Optional bundled GameHub IDs from search or localImports. Each returns a working import and preview path.',items:{type:'string',maxLength:120},uniqueItems:true}
    },['id'])}
];
const previewTool={name:'preview_part',description:'Try a bundled GameHub example in a temporary browser before choosing it. Accepts localImports module IDs or search results with preview:true. Optional play_game steps. Nothing installed into the game.',
  inputSchema:schema({id:{type:'string',maxLength:120},steps:{type:'array',maxItems:32}},['id'])};
const mediaTool={name:'game_media',description:'Find licensed images, GLB models or audio in AGX for a playtest gap, a comparison or a direct request. An online request fetches the index, query stays local. Supply a returned id alone to recheck and install with attribution.',
  inputSchema:schema({query:{type:'string',maxLength:120},kind:{enum:['image','model','audio'],type:'string'},id:{type:'string',pattern:'^[a-f0-9]{16}$'}})};
const verify={name:'verify_project',description:'Run the existing portfolio basic checks for this workspace’s ga.json project. Other release requirements still apply.',inputSchema:schema({})};

// These examples use the selected archive's public exports and caller-owned state.
const examples={
  'glider-sailplane':['create','const plane=create({THREE,scene,camera}); plane.place(0,0,0,3,0); // root faces +X. Visual model only, no flight physics.'],
  'hub-material':["createMaterial", "const wood=createMaterial({THREE,kind:'wood'}); mesh.material=wood; // wood | stone | masonry | wall | tile | bark. Reuse across meshes."],
  'hub-lighting':["createLighting", "const rig=createLighting({THREE,positions:[[0,2,1]]}); scene.add(rig.object); // Move rig.lamps[0] with the actor."],
  'hub-water':["createWater", "const lake=createWater({THREE,width:16,depth:12,level:0}); scene.add(lake.object);\n// One extra scene draw. Before renderer.render each frame, with a PerspectiveCamera:\nlake.update(seconds,renderer,scene,camera);"],
  'hub-building':["createBuilding", "const house=createBuilding({THREE,style:'inn'}); scene.add(house.object); // tea | inn | stall | brick"],
  'hub-glider':["createGlider", "const flight=createGlider({altitude:900}); flight.controls({targetSpeed:100,bank:30});\nflight.step(0.5); const state=flight.snapshot();"],
  'raincourt-rain':['createRain',`const rain=createRain({THREE,count:2400,courtyard:false,width:24,depth:32,height:12});
scene.add(rain.object);
// Per frame: follow the camera on a flat surface. Position Y sets the splash plane.
rain.object.position.set(camera.position.x,0,camera.position.z);
rain.wind.set(0.5,0); rain.update(seconds);`],
  'raincourt-camera':['sampleShot','sampleShot({THREE,camera,shot:{from,to,lookFrom,lookTo},progress,seconds,sway:0});'],
  'canal-complete-scene':['createCanalStage','const stage=createCanalStage({THREE,renderer,width,height}); stage.render({seconds,progress});'],
  'canal-authored-camera':['sampleCanalCamera','sampleCanalCamera({camera,progress,seconds,from,to,lookFrom,lookTo});'],
  'earcraft-cue-player':['createCuePlayer',"// Inside a user gesture, reuse the same player for later cues.\nconst context=new AudioContext(); const cues=createCuePlayer({context}); cues.play('tide'); // or 'good'"],
  'earcraft-result-feedback':['createFeedback',"const feedback=createFeedback({element,stage}); feedback.show(text,'good');"],
  'playcraft-preemptive-queue':['createScheduler',"const queue=createScheduler({jobs:[{id:'A',work:3,patience:6,state:'running',station:0},{id:'B',work:1,urgent:true,patience:2}]});\n// Make a button per queue.actions() entry. On click render queue.step(action.id)."]
};
const directImports=new Map(shelf.filter(r=>examples[r.id]||r.exampleCall).map(row=>['./part-'+row.id+'/'+row.entry,row]));
const renderer=new URL('../modes/guided/starters/3d/renderer-min/',import.meta.url);
const bundled=[
  {id:'three',match:/\bthree(?:[. ]?js)?\b|三维渲染|3d (?:renderer|rendering|engine)|3d引擎/i,
    source:'Three.js',description:'Offline Three.js ES modules, including three.core.js and MIT notice.',api:"import * as THREE from './part-three/three.module.js'"},
  {id:'scene',match:/\b3d (?:scene|physics)\b|三维场景|3d场景|场景物理/i,
    source:'Game-Anything',description:'Optional Three.js scene helper with separate physics module.',api:"import {THREE,createScene} from './part-scene/ga-scene.mjs'"}
];
function available(part){
  return ['three.module.js','three.core.js','LICENSE'].every(name=>existsSync(new URL(name,renderer)))&&
    (part.id!=='scene'||existsSync(new URL('../harness/cli/lib/creation/scene-runtime.mjs',import.meta.url)));
}

const gameHub=JSON.parse(readFileSync(new URL('./gamehub-index.json',import.meta.url),'utf8'));
const bundles=new Map(shelf.flatMap(row=>{
  const hit=gameHub.items.find(item=>item.id===row.sourceId);
  if(hit){
    const receipt=JSON.parse(readFileSync(new URL('../harness/'+row.provenance,import.meta.url)));
    if(receipt.sha256!==hit.sha256||receipt.files?.[hit.entry]!==sha256(readFileSync(new URL('../harness/'+row.entry,import.meta.url))))
      return [];
  }
  return hit?[[hit.id,{...row,archiveId:hit.id,sha256:hit.sha256}]]:[];
}));
// Adapted exports can change independently of the upstream game archive.
const adapters=new Map(shelf.filter(r=>!bundles.has(r.sourceId)).map(r=>[
  r.id,sha256(readFileSync(new URL('../harness/'+r.entry,import.meta.url)))
]));
const archiveKey=row=>row.archiveId?'agx-'+row.archiveId+'@'+row.sha256:
  'part-'+row.id+(adapters.has(row.id)?'@'+adapters.get(row.id):'');
async function find({query='',online=false}){
  if(typeof query!=='string'||query.length>120||typeof online!=='boolean')throw Error('Invalid search');
  const matches=bundled.filter(item=>item.match.test(query)&&available(item));
  // Don't rank every mesh with a THREE or scene parameter as an engine.
  const subject=matches.length?query.replace(/\b(?:three(?:[. ]?js)?|3d|scene|rendering|renderer|engine|library|core|offline|runtime|dependency)\b/gi,' ').trim():query;
  const hits=matchCatalog(gameHub.items,subject);
  const rows=matches.length&&!subject?[]:findParts(subject,{combined:true,limit:6});
  // Keep multilingual catalog matches usable offline under the same archive identity.
  const offline=hits.filter(hit=>hit.id&&bundles.has(hit.id)).map(hit=>bundles.get(hit.id));
  // A weak tag in the catalog must not displace stronger implementation matches.
  // Reserve the last two positions for additional, distinct interfaces.
  const extra=offline.filter(r=>!rows.some(item=>item.id===r.id)).slice(0,2);
  rows.splice(6-extra.length,0,...extra);
  const engines=matches.map(({match,...item})=>({...item,license:'MIT',take:{tool:'use_part',id:item.id}}));
  const items=rows.slice(0,6).map(({id,entry,description,api,license,source,sourceName,dependencies,notes,demo,sourceId})=>({
    id,entry,...(bundles.has(sourceId)&&{archiveId:sourceId,sha256:bundles.get(sourceId).sha256}),origin:sourceId&&!sourceId.startsWith('local-')?'GameHub':'local',sourceName,dependencies,description,
    api:String(api??'').slice(0,260),license,source,...(demo&&{preview:true}),...(notes&&{limits:notes.slice(0,190)})}));
  if(/code2anything|procedural (?:art|scene)|game art|illustration|代码美术|程序化场景|游戏美术/i.test(query))
    items.unshift({...art,take:{tool:'use_part',id:stageId}});
  const result={query,items,...(engines.length&&{engines})};
  if(!online){
    const language=/\p{Script=Han}/u.test(subject)?'zh':'en';
    const indexed=hits
      .filter(row=>!row.unlisted&&!row.bundledOnly&&!bundles.has(row.id)&&!items.some(item=>item.api.startsWith(row.api.split('(')[0]+'(')))
      .slice(0,3).map(({id,name,use,api,license,bytes,version,dependencies,sha256})=>
        ({id,name:name[language],use:use[language].slice(0,170),api:api.slice(0,185),license,version,bytes,dependencies,sha256}));
    if(indexed.length)result.agx={state:'indexed',asOf:gameHub.fetchedAt,downloadRequired:true,items:indexed};
    else if(!items.length&&!engines.length)result.scope='No local match. Live AGX search is optional and sends the query.';
  }
  if(online){
    try{
      const {searchAgxParts}=await import('./agx-parts.mjs');
      const live=catalog(await searchAgxParts(query,{limit:3,timeoutMs:8000,browse:false}));
      result.agx={state:live.state,timing:live.timing,items:live.items.map(({get,...item})=>item)};
    }catch(e){result.agx=failure(e);}
  }
  return result;
}

const threeVersion=async()=>'r'+(await import(new URL('three.module.js',renderer))).REVISION;
async function provideThree(ws,dependencies){
  const need=dependencies?.find(dep=>/^Three\.js\b/i.test(dep));
  if(!need)return;
  const required=need.match(/\br\d+\b/i)?.[0].toLowerCase();
  if(required&&required!==await threeVersion())throw Error('Component requires Three.js '+required+'. Keep the current engine and check compatibility first.');
  const dep=join(gameFolder(ws),'part-three');
  if(!lstatSync(dep,{throwIfNoEntry:false}))await take(ws,'three');
  for(const file of ['three.module.js','three.core.js','LICENSE']){
    if(!readFileSync(regularFile(dep,file)).equals(readFileSync(new URL(file,renderer))))
      throw Error('Existing part-three differs from the bundled version. Keep the original and resolve engine compatibility first.');
  }
  return './part-three/three.module.js';
}

// In the kit the demo can reach a shared renderer above its directory.
// A standalone browser preview can only read below its own entry folder.
function localExample(ws,kit,row,three){
  if(!row?.demo)return;
  const path='part-'+row.id+'/'+row.demo;
  let html=readFileSync(regularFile(kit,row.demo),'utf8');
  // Inline only the packaged fixture. The browser still cannot read workspace JSON.
  const fixture="await fetch('./example.json').then(r=>r.json())";
  if(html.includes(fixture)){
    const file=posix.join(posix.dirname(row.demo),'example.json');
    const data=JSON.parse(readFileSync(regularFile(kit,file),'utf8'));
    html=html.replace(fixture,()=>JSON.stringify(data).replaceAll('<','\\u003c'));
  }else if(!three&&!row.dependencies?.some(d=>d.startsWith('community/')&&posix.dirname('reuse/'+d)!==posix.dirname(row.demo))){
    return 'game/'+path;
  }
  const game=gameFolder(ws),name='preview-'+row.id+'.html';
  html=html.replaceAll("from './","from './"+posix.dirname(path)+"/");
  if(three)html=html.replaceAll('../../../assets/three/three.module.js',three);
  try{writeFileSync(join(game,name),html,{flag:'wx'});return 'game/'+name;}
  catch(e){if(e.code!=='EEXIST')throw e;}
}

async function take(ws,id,expectedHash){
  if(typeof id!=='string'||!/^[a-zA-Z0-9_.:-]{1,120}$/.test(id))throw Error('Choose a component ID');
  if(/^(part:)?[a-f0-9]{16}$/.test(id)){
    const {component,...result}=await install(ws,id.replace(/^part:/,''),deps=>provideThree(ws,deps),expectedHash);
    const symbol=component.api?.match(/^([A-Za-z_$][\w$]*)\(/)?.[1];
    const integration=symbol?`import {${symbol}} from './${result.entry.slice(5)}';`+
      (symbol==='createTurns'?'\nconst sim=createTurns();\nconst choices=sim.actions(); // Connect the selected action id to sim.step(id), then render sim.snapshot().':''):undefined;
    return {...result,integration,source:component.source,api:component.api,manifestHash:sha256(readFileSync(regularFile(ws,result.directory+'/agx-part.json')))};
  }
  const builtin=bundled.find(item=>item.id===id&&available(item));
  const row=builtin?null:byId.get(id)??findParts(id,{combined:true,limit:10}).find(r=>r.id===id);
  if(!builtin&&!row)throw Error('No matching ID. Search by behavior with find_parts.');
  const {copyKitBundle,exportKit}=await import('./component-kit.mjs');
  const tmp=id==='scene'?mkdtempSync(join(tmpdir(),'ga-part-')):null;
  try{
    const installed=id!=='scene';
    const kit=installed?fileURLToPath(new URL('../harness/',import.meta.url)):join(tmp,'kit');
    if(!installed)exportKit(kit);
    const dir=join(gameFolder(ws),'part-'+id);
    const three=await provideThree(ws,id==='scene'?['Three.js']:row?.dependencies);
    const origin=row?.provenance?JSON.parse(readFileSync(regularFile(kit,row.provenance))):null;
    const bundle=copyKitBundle(installed?join(kit,'..'):kit,row?.entry??id,dir,{sharedThree:id==='scene',installed});
    const hashes=Object.fromEntries(bundle.files.map(f=>[f,sha256(readFileSync(join(dir,f)))]));
    const receipt={id,adapterSha256:adapters.get(id),...(bundles.has(row?.sourceId)&&{archiveId:row.sourceId}),source:row?.source??builtin?.source,version:origin?.version??row?.version??
      (id==='three'?await threeVersion():VERSION),packageVersion:VERSION,
      revision:origin?.revision??row?.revision,sourceSha256:origin?.sha256,three,license:builtin?'MIT':row?.license,
      imports:bundle.entries.map(f=>'./'+relative(join(ws,'game'),f).replaceAll('\\','/')),licenses:bundle.licenses};
    writeFileSync(join(dir,'part.json'),JSON.stringify({...receipt,hashes},null,2),{flag:'wx'});
    // Preview failure must not discard the receipt for an installed module.
    let example,warning;
    try{example=localExample(ws,kit,row,three);}
    catch{warning='Example unavailable. The component imports are installed.';}
    const usage=examples[id]??row?.exampleCall;
    const integration=usage?`import {${usage[0]}} from '${receipt.imports[0]}';\n${usage[1]}`:undefined;
    return {...receipt,example,warning,integration,directory:'game/part-'+id,manifestHash:sha256(readFileSync(join(dir,'part.json'))),files:bundle.files.length,api:row?.api??builtin?.api};
  }finally{if(tmp)rmSync(tmp,{recursive:true,force:true});}
}

export function creationTools(ws,player){
  const context=studioContext(ws,process.env,player);
  const media=browserMedia(ws);
  const offers=new Map();
  let recentNeeds=new Map();
  const illustrated=new Set();
  const systemFirst=(a,b)=>Number(!!byId.get(b)?.effect)-Number(!!byId.get(a)?.effect);
  // Rank by what the export actually produces. A shared noun like "camera"
  // or "particles" doesn't imply a matching update rule.
  const specializations={
    'silk-lab':/cloth|tearable|fabric|silk|布料|撕裂|剪切/i,
    'vortex-ink':/fluid|vort(ex|icity)|incompressible|dye|流体|涡旋|绕流|染料|烟雾/i,
    'rally-rig':/rally|suspension|tire|torque|悬挂|越野|轮胎|减震|抓地|扭矩/i,
    'ridge-walker':/tripod|inverse kinematics|multi.leg|\bIK\b|多足|足端|爬坡|越障|逆运动学/i,
    'fault-frame':/truss|axial|blast|structural failure|桁架|应力|建筑连续坍塌|爆破|结构断裂/i,
    'watchtower':/watchtower|lighthouse|beacon|blender|灯塔|航标|光束/i,
    'tidal-docks':/tidal|tide|docks?|berth|draft|潮汐|码头|涨潮|吃水|泊位/i,
    'harbor-bells':/harbor.bells|foghorn|bronze|船笛|钟声|警报|程序化音效/i,
    'rescue-line':/rescue.line|rope|winch|tow|绞盘|拖绳|绳索|张力/i,
    'turn-ledger':/turn.ledger|deadline|forecast|consequence|行动后果|回合|预判|风险提示|决策预览|资源变化/i,
    'shop-interior':/furniture|interior|bakery|café|cafe|aquarium|家具|内景|室内|咖啡馆|甜品|鱼缸/i,
    'hammer-actor':/hammer|worker|builder|挥锤|工人|锤子|敲击/i,
    'miniature-lens':/tilt.shift|depth of field|bokeh|lens blur|vignette|景深|移轴|焦外|微缩|暗角/i,
    'street-band':/jazz|saxophone|brass band|applause|爵士|乐队|掌声|萨克斯/i,
    'load-bearing':/load.bearing|pillars?|collapse|demolition|center of mass|承重|倒塌|失稳|重心|拆除/i,
    'salvage-run':/salvage|cash.out|push.your.luck|拆柱|拆迁|见好就收|风险收益/i,
    'hub-flight':/\b(glider|gliding|soaring|thermals?)\b|滑翔|热气流|盘旋/i,
    'hub-town':/\b(city|town|traffic|junctions?|taxi|streets?|intersection|neighborhood)\b|街道|城市|车流|街区|小镇|红绿灯|路口|交通/i,
    'hub-troupe':/\b(actors?|characters?|gestures?|npcs?|crew|crowd|people|performers?)\b|角色|行人|人物|演员|队员|人群/i,
    'raincourt-camera':/\b(pan|dolly|shot|zoom|fov|cutscene|cinematic|interpolation|transition)\b|转场|推镜|运镜|过场|镜头切换|变焦|相机插值/i,
    'canal-authored-camera':/\b(framing|cutscene|shot|cinematic)\b|取景|分镜|过场|机位/i,
    'hub-camera-kick':/\b(shake|kick|impact|recoil|hit)\b|受击|震动|后坐|抖动|震屏/i,
    'hub-smootherstep':/\b(smoothing|easing|transition|smootherstep|ease)\b|平滑|缓动|转场/i,
    'hub-spark-burst':/\b(impact|sparks?|shower|burst|explosion|bounce|debris)\b|火花|碎屑|爆炸|迸溅|反弹/i,
    'hub-ease-at':/\b(flash|fade|opacity)\b|淡入|淡出|闪光|透明度/i,
    'hub-lighting':/\b(lighting|lanterns?|streetlights?|lamps?|light rig|point lights?|shadows?)\b|照明|灯光|灯笼|路灯|光照/i,
    'hub-material':/\b(wood|stone|timber|tile|bark|masonry|wall|brick|textures?|materials?)\b|纹理|木质|木纹|砖墙|材质/i,
  };
  function fits(id,query){
    if(!query||query===id)return true;
    const row=byId.get(id);
    if(row?.sourceId===query||row?.sourceName?.split('/').some(title=>title.trim().toLowerCase()===query.trim().toLowerCase()))return true;
    if(id==='hub-water'&&/single[- ]pass|no (?:extra (?:pass|draw)|reflections?)|without reflections?|单遍|单次渲染|不要反射|无倒影/i.test(query))return false;
    if(id==='hub-troupe'&&/controller|physics|collision|pathfinding|寻路|物理|碰撞|控制器/i.test(query)&&!/animation|pose|动作|表情|动画/i.test(query))return false;
    if(id==='hub-town'&&/steer|driving physics|vehicle controller|驾驶物理|转向控制/i.test(query)&&!/background|scenery|街景|背景/i.test(query))return false;
    if(id==='hub-flight'&&/free flight|free roam|自由飞行|全向飞行/i.test(query))return false;
    if(row?.dependencies?.some(d=>/^Three\.js/i.test(d))&&/canvas\s*2d|no three|without three|纯二维|无引擎/i.test(query))return false;
    return !specializations[id]||specializations[id].test(query)||query.toLowerCase().includes((examples[id]??row.exampleCall)[0].toLowerCase());
  }
  function needMatches(query){
    const needs=new Map(matchingExamples(query).map(({id,match})=>[id,match]));
    for(const hit of matchCatalog(gameHub.items,query)){
      const part=bundles.get(hit.id);
      if(part&&!needs.has(part.id))needs.set(part.id,hit.name[/\p{Script=Han}/u.test(query)?'zh':'en']);
    }
    for(const r of shelf){
      if(r.effect&&specializations[r.id]?.test(query)&&!needs.has(r.id))needs.set(r.id,r.kind);
    }
    for(const id of needs.keys())if(!fits(id,query))needs.delete(id);
    return new Map([...needs].sort(([a],[b])=>systemFirst(a,b)));
  }
  const recall=(row,key)=>{
    if(row.id==='hub-water')row.renderCost='Planar reflection renders the scene twice. For custom fog, clone the fog uniforms to keep the scene color stable.';
    row.previouslyExecutedOn=context.previous('module/'+key);
    row.observedDuringInputOn=context.previous('input/'+key);
    const absent=context.previous('absent/'+key);
    if(absent)row.replayNote={build:absent,note:'Previously called, then absent on a clean replay of the same input after an edit. Reason unknown.'};
    const recovered=context.previous('recovered/'+key);
    if(recovered){
      row.recoveredOn=recovered;
      row.integrationCheck={build:recovered,note:'An earlier input loaded this export without calling it. The same input reached it after an edit.'};
    }
  };
  const observedFirst=(a,b)=>Number(!!b.observedDuringInputOn&&!b.replayNote)-Number(!!a.observedDuringInputOn&&!a.replayNote);
  // Only show inspectable files inside the host's own installation. An npx
  // cache or a development checkout outside the workspace is not a source path.
  const root=relative(realpathSync(ws),fileURLToPath(new URL('../harness/',import.meta.url))).replaceAll('\\','/');
  function inspectSource(row){
    if(!row?.entry||root.startsWith('..')||/^(?:[A-Za-z]:|\/)/.test(root))return;
    const path=posix.join(root,row.entry);
    try{regularFile(ws,path);return path;}catch{}
  }
  function previewPath(id){
    return 'reuse/community/previews/'+id+'.jpg';
  }
  function localGuide(modules){
    const entries=modules.filter(m=>m.inspect);
    if(!entries.length)return;
    const blocks=entries.map(m=>[
      '## '+m.id+' · '+m.role,
      '[Source](../'+m.inspect+') · '+m.license,
      ...(m.frames?['![Variants](../'+m.frames+')']:[]),
      m.effect,
      '```js\n'+m.import+'\n'+m.use+'\n```'
    ].filter(Boolean).join('\n\n'));
    const text=['# GameHub','Local examples for this renderer. The import paths below are resolved on play from game/index.html or a sibling entry module.',...blocks].join('\n\n')+'\n';
    try{
      writeFileSync(join(gameFolder(ws),'GameHub.md'),text,{flag:'wx'});
      return 'game/GameHub.md';
    }catch{} // Optional guide, never replace project files.
  }
  // Adding modules after inspecting the renderer must not reinstall it.
  function existingPart(id){
    const directory='game/part-'+id;
    const prior=context.selected(directory);
    if(!prior||!lstatSync(join(ws,directory),{throwIfNoEntry:false}))return;
    const manifest=readFileSync(regularFile(ws,directory+'/part.json'));
    if(sha256(manifest)!==prior.manifestHash||
       Object.entries(JSON.parse(manifest).hashes).some(([name,hash])=>
         sha256(readFileSync(regularFile(ws,directory+'/'+name)))!==hash))
      throw Error((['three','scene'].includes(id)?'The renderer':id)+' was edited. Keep your files and check compatibility before adding modules.');
    const {localImports,included,evidence,...receipt}=prior;
    return {...receipt,reused:true};
  }
  async function resolveImports(){
    const rendererReady=(context.selected('game/part-three')||context.selected('game/part-scene'))&&
      lstatSync(join(ws,'game','part-three'),{throwIfNoEntry:false})?.isDirectory();
    function read(name){
      try{
        const file=regularFile(ws,'game/'+name);
        if(lstatSync(file).size<=2*1024*1024)return readFileSync(file,'utf8');
      }catch{} // Leave missing or invalid scripts to normal browser diagnostics.
    }
    const html=read('index.html');
    if(!html)return;
    let remaining=32;
    const urls=await declaredGameImports(html,src=>{
      if(remaining-- > 0&&/^(?:\.\/)?[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,117}\.m?js$/.test(src))
        return read(posix.basename(src));
    });
    const resolved=[];
    for(const url of new Set(urls)){
      const row=directImports.get(url);
      if(!rendererReady&&row?.dependencies?.some(d=>/^Three\.js/i.test(d)))continue;
      if(!row||lstatSync(join(ws,'game','part-'+row.id),{throwIfNoEntry:false}))continue;
      try{
        const part=await take(ws,row.id);
        context.record('use_part',{...part,via:'static import'});
        resolved.push({id:row.id,source:part.source,license:part.license});
      }catch(error){resolved.push({id:row.id,error:error.code??'dependency unavailable'});}
    }
    return resolved.length?resolved:undefined;
  }
  const formal=existsSync(join(ws,'ga.json'));
  return {
    ...context,resolveImports,
    tools:[...parts,previewTool,mediaTool,...(formal?[verify]:[])],
    async call(name,args,observer){
      try{
        let result;
        if(name==='preview_part'){
          if(!shelf.some(row=>row.id===args.id&&row.demo))throw Error('Choose a bundled preview from find_parts.');
          const scratch=realpathSync(mkdtempSync(join(tmpdir(),'ga-example-')));
          try{
            const part=await take(scratch,args.id);
            const {observations:o,image}=await observer.observe(scratch,{entry:part.example,steps:args.steps??[],frame:true,profile:true});
            const evidence=context.record('preview',o,image);
            return {content:[{type:'text',text:JSON.stringify({id:args.id,exampleOnly:true,evidence,
              after:o.states.at(-1),display:o.display,errors:o.errors,api:part.api,source:part.source,license:part.license})},
              ...(image?[{type:'image',mimeType:'image/jpeg',data:image}]:[])]};
          }finally{rmSync(scratch,{recursive:true,force:true})}
        }
        if(name==='find_parts'){
          if(args.titles!==undefined){
            const {titles}=args;
            if(Object.keys(args).length!==1||!Array.isArray(titles)||!titles.length||titles.length>24||
              titles.some(t=>typeof t!=='string'||!t.trim()||t.length>120))throw Error('Supply only titles, 1 to 24 local titles or IDs.');
            const items=[],missing=[];
            for(const title of new Set(titles.map(t=>t.trim()))){
              const stage=title===stageId&&art;
              if(stage){items.push({...stage,title,license:'MIT'});continue;}
              const matches=shelf.filter(r=>r.id===title||r.sourceName===title);
              if(!matches.length)missing.push(title);
              for(const {id,sourceName,description,license,previewSteps} of matches){
                if(!items.some(item=>item.id===id))items.push({id,title:sourceName,description:description?.slice(0,130),license,
                  ...(previewSteps&&{tryPreview:{id,steps:previewSteps}})});
              }
            }
            const shortlist={items,missing};
            try{shortlist.evidence=context.record(name,shortlist);}catch{shortlist.warning='Local evidence unavailable';}
            return {content:[{type:'text',text:JSON.stringify(shortlist)}]};
          }
          result=await find(args);
          result.items=result.items.filter(item=>item.take||fits(item.id,result.query));
          const hits=needMatches(result.query);
          for(const row of result.items){
            const source=byId.get(row.id);
            if(!source)continue;
            row.effect=source.effect;
            if(source.exampleGame)row.exampleGame=inspectSource({entry:source.exampleGame});
            if(source.previewSteps)row.tryPreview={id:row.id,steps:source.previewSteps};
            const usage=examples[row.id]??source.exampleCall;
            if(usage){
              row.import=`import {${usage[0]}} from './part-${row.id}/${source.entry}';`;
              row.resolve=source.dependencies?.some(d=>/^Three\.js/i.test(d))?'use_part three or scene first':'Static import in game/index.html or sibling module installs on play_game or inspect_scene';
              if(hits.has(row.id)||result.query===row.id)row.use=usage[1];
            }
            row.frames=inspectSource({entry:previewPath(row.id)});
          }
          recentNeeds=hits;
          for(const row of result.items){
            if(row.take)continue;
            row.inspect=inspectSource(row);
            delete row.entry;
            recall(row,archiveKey(row));
          }
          for(const row of result.agx?.items??[]){
            offers.set(row.id,row.sha256);
            recall(row,'agx-'+row.id+'@'+row.sha256);
          }
          result.items.sort((a,b)=>Number(!!b.take)-Number(!!a.take)||Number(b.id===result.query)-Number(a.id===result.query)||
            Number(!!b.effect&&hits.has(b.id))-Number(!!a.effect&&hits.has(a.id))||observedFirst(a,b));
          result.agx?.items?.sort(observedFirst);
        }
        else if(name==='use_part'){
          if(args.refine!==undefined){
            if(args.id!=='three'||Object.keys(args).length!==2)throw Error('Use id three and refine alone.');
            return await refineGame(ws,args.refine,observer);
          }
          let build;
          if(args.game!==undefined){
            if(args.id!=='three'||args.sketch!==undefined||args.scene!==undefined||args.sculpt===false)
              throw Error('Use game with id three alone. For a custom sketch omit game.');
            build=gamePlan(args.game);
            args={...args,sculpt:true,sketch:`import {startGame} from './gameplay.mjs';
// Edit the plan at the top. The body, UI and levels are already playable.
// shape changes silhouette, gaze (round, almond, dot, display) and expression, coat/trim/accent set colors. accessory:true adds equipment.
// For an extra part use {kind:'fin',at:'shoulder',side:'left',length:.5,spread:.6}.
// loft: one continuous body. shape.tail: brush, fan, fork, tuft, ringed or short. queue cargo: basket, crate, machine or auto.
// craft: auto, carved, inlaid or plain. framing: auto, portrait or tableau. accessory:true adds equipment.
// ridge climate: frost, temperate or dry. finish: satin, paint or enamel.
// timing layout: duet = 2 safe sides and 1 danger, arc = 5 targets. pace .7–1.35. contact:'catch' follows the hand.
// For queue orders use three arrays of [duration,deadline,release] jobs. Space waits one hour.
// Level 2 changes the decision. Retry restarts this level. No need to implement either again.
// Optional startGame hook: arrangeScene({slots,hero,portrait}) returns {slots,hero,yaw,elevation}.
// Keep rule order and test both aspects. state.route exposes legal, minSteps and canFinish.
// Add custom details here. All dimensions are in local units. Never re-copy the engine.
function setup({hero,board,stage}){
  // Attach detail to hero?.root or board.roots[i] once. No hero on a device.
  // Helpers are in scope. Local +y up, +z forward. Use full dimensions.
  // For timing/route only, design your own pickup (auto-fit, keeps the catch):
  // board.model((g,i)=>{
  //   oval(g,finish(0x387990),[0,0,0],[1,.7,.6]);
  //   panel(g,finish(0xffdb70,.35,.5),[0,0,.26],[.52,.16,.16]);
  // });
}
function animate({hero,board,state},t,dt){
  // Seconds. For each new state.event.id, read kind hit/move/miss/lost/won/reset
  // and zero-based index. state.slots[i].kind and state.links describe the board.
  // Animate part transforms here. Leave input, state, layout and rules unchanged.
}
const session=startGame({T,kit,art,plan,state,canvas,setup,animate});
art.afterView=session.project;
function press(x,y,key){session.press(x,y,key)}
function frame(t,dt){session.tick(t,dt)}`};
          }
          const files=build?[...sketchFiles,'gameplay.mjs','composition.mjs','cast.mjs','mantle.mjs','chassis.mjs','loft.mjs','pieces.mjs','rules.mjs','habitat.mjs','scenography.mjs','vista.mjs','weather.mjs','instruments.mjs','edifice.mjs','biota.mjs','finish.mjs','interface.mjs','sculpt.mjs']:sketchFiles;
          if(args.query!==undefined&&(!['three','scene'].includes(args.id)||typeof args.query!=='string'||args.query.length>120))
            throw Error('Use a short local query with three or scene.');
          const include=args.include??[];
          if(args.sculpt!==undefined&&typeof args.sculpt!=='boolean')throw Error('sculpt must be true or false');
          if(args.sculpt&&(args.id!=='three'||include.length||args.query!==undefined))
            throw Error('Use sculpt:true with id three alone');
          const study=new URL('../integrations/skills/ga-threejs/references/',import.meta.url);
          let module;
          if(args.sketch!==undefined){
            if(!args.sculpt||typeof args.sketch!=='string'||!args.sketch.trim()||args.sketch.length>sketchLimit)
              throw Error('Use id three and sculpt:true. Pass at most '+sketchLimit+' characters of JS, then extend game/sketch.mjs directly.');
            module=await sketchModule(study,args.sketch,build?designHeader+argsForPlan(build.plan)+'\n':'');
            for(const file of ['index.html','sketch.mjs',...files]){
              if(lstatSync(join(gameFolder(ws),file),{throwIfNoEntry:false}))
                throw Error('Preserving game/'+file+'. Edit the existing project directly.');
            }
          }
          const helper=args.sculpt&&join(gameFolder(ws),'details.mjs');
          const source=helper&&Buffer.concat([readFileSync(new URL('details.mjs',study)),
            Buffer.from('\n/*\n'+readFileSync(new URL('../LICENSE',import.meta.url),'utf8')+'*/\n')]);
          const priorHelper=helper&&lstatSync(helper,{throwIfNoEntry:false});
          if(priorHelper&&(!priorHelper.isFile()||!readFileSync(helper).equals(source)))
            throw Error('Preserving game/details.mjs. Keep your edits and use the existing module.');
          if(!Array.isArray(include)||include.length&&(!['three','scene'].includes(args.id)||
              new Set(include).size!==include.length||include.some(id=>!extensionIds.includes(id))))
            throw Error('Choose distinct bundled Three.js parts with three or scene.');
          if(args.scene!==undefined&&args.id!==stageId)throw Error('Use scene with code2anything.');
          result=args.id===stageId?installStage(ws,args.scene):(include.length||args.sculpt?existingPart(args.id):undefined)??await take(ws,args.id,offers.get(String(args.id).replace(/^part:/,'')));
          if(args.sculpt){
            if(!priorHelper)writeFileSync(helper,source,{flag:'wx'});
            if(args.sketch!==undefined){
              // Never evaluate author code on the host or interpolate it into HTML.
              const notice=readFileSync(new URL('../LICENSE',import.meta.url),'utf8');
              for(const file of files)writeFileSync(join(gameFolder(ws),file),readFileSync(new URL(file,study),'utf8')+'\n/*\n'+notice+'*/\n',{flag:'wx'});
              writeFileSync(join(gameFolder(ws),'sketch.mjs'),module,{flag:'wx'});
              writeFileSync(join(gameFolder(ws),'index.html'),readFileSync(new URL('sketch.html',study)),{flag:'wx'});
            }
            result.study={helper:'game/details.mjs',license:'MIT',next:'Write a small game/index.html now. Adapt the shape and input below to the brief. Run a move before expanding. This example is a construction exercise only.',
              api:'solid(parent,geometry,material,centre,fullSize,rotationXYZ). Angles in radians. oval(parent,material,centre,fullSize), panel(parent,material,centre,fullSize,bevel), link(parent,material,start,end,radius), seam(parent,material,points,radius). All positions local. Check sight(mesh) after view().',
              inspect:'inspect_scene on game/index.html?sculpt=left and ?sculpt=above checks connections. Remove the query to play. See arm.act in .agents/skills/ga-threejs/references/first-contact.mjs for a moving contact point.',
              html:readFileSync(new URL('first-frame.html',study),'utf8')};
            if(args.sketch!==undefined){
              delete result.study.html;
              result.study.entry='game/index.html';
              result.study.runtime='Three.js core is the sole library. Keep the editable local modules alongside sketch.mjs. No external libraries or downloads beyond Three.js core.';
              result.study.next='Run play_game now. Edit game/sketch.mjs in small steps. Keep the working loop. Check phone and inspect_scene after each change. art.compose provides local lighting, props, joints and focus checks. For faces use art.actor. Preserve the playable canvas and stable level identifiers.';
            }
            if(build){
              result.study={entry:'game/index.html',...build,license:'MIT',
                decisions:{
                  route:'Jump one or two. The second path needs a key. The third rewards backtracking. state.route has legal and minSteps.',
                  timing:'Align then tap. Level 2 offers double or singles. Level 3 needs a key and return. In play_game use {waitForCursor:1} then {key:"2"} to aim at slot 2 (zero-based cursor, one-based keys). Choose a safe slot. Wall-clock delays drift.',
                  switch:'Follow the visible links. The first line wraps in chapter two. Chapter three changes neighbors.',
                  queue:'Duration / time left. +N = arrival in N. Space waits one unit. The character considers multiple options and reacts to zero slack. Default orders include staggered arrivals and a changed priority.'
                }[build.plan.mode],
                next:'This is the full editable game. Check the brief against the frames. Adjust a specific mismatch in const plan in game/sketch.mjs. shape and parts control the actor, finish, detail, interface and light style the shot. Play the changed entry once on phone using play_game and report the actual controls, changes and any gaps. For a missing rule edit only its function. Keep the other modules intact.'};
            }
          }else if(include.length){
            result.included=[];
            for(const id of include){
              try{
                const part=existingPart(id)??await take(ws,id);
                const evidence=context.record(name,part);
                result.included.push({id,evidence,reused:part.reused,integration:part.integration,example:part.example,license:part.license,source:part.source});
              }catch(error){
                result.included.push({id,error:error.code??'unavailable',message:error.message.slice(0,150)});
              }
            }
          }else if(args.id==='three'||args.id==='scene'){
            if(args.id==='three')result.sculpt='For complete original play on a blank project pass game:{subject,mode} with id three. Use sculpt:true with a sketch for custom mechanics requiring your own rules.';
            const needs=args.query?needMatches(args.query):recentNeeds;
            result.localImports={
              resolution:'Optional static imports in game/index.html or a sibling entry module. play_game or inspect_scene installs only imported local files with notices. No fetch.',
              modules:[...directImports].filter(([,r])=>needs.has(r.id)).map(([path,r])=>{
                const item={id:r.id,matched:needs.get(r.id),inspect:inspectSource(r),role:r.kind,
                  license:r.license,frames:inspectSource({entry:previewPath(r.id)}),effect:r.effect??r.description?.slice(0,138),
                  import:`import {${(examples[r.id]??r.exampleCall)[0]}} from '${path}';`,use:(examples[r.id]??r.exampleCall)[1]};
                recall(item,archiveKey(bundles.get(r.sourceId)??r));
                return item;
              }).sort((a,b)=>systemFirst(a.id,b.id)||observedFirst(a,b)||
                [...needs.keys()].indexOf(a.id)-[...needs.keys()].indexOf(b.id)).slice(0,3)
            };
          }
        }
        else if(name==='game_media')result=await media(args);
        else if(name==='verify_project'&&formal){
          const cli=fileURLToPath(new URL('../harness/cli/ga.mjs',import.meta.url));
          const {stdout}=await promisify(execFile)(process.execPath,[cli,'verify','.','--profile','portfolio','--level','basic'],{cwd:ws,timeout:80000,maxBuffer:4194304});
          result={passed:true,summary:stdout.slice(-1600)};
        }else throw Error('Unknown tool');
        const menu=result.localImports;
        if(menu?.modules.length)menu.guide=localGuide(menu.modules);
        try{result.evidence=context.record(name,result);}catch{result.warning='Local evidence unavailable';}
        // Only a freshly generated complete game gets this scoped preview.
        // Reuse the native host browser. No player invite, replay credit or gate result.
        if(name==='use_part'&&args.game&&result.study?.plan&&observer?.observe){
          // The generated source exists before the preview. Keep its edit
          // location even if the browser fails, without claiming play credit.
          result.study.edit={file:'game/sketch.mjs',target:argsForPlan(result.study.plan)};
          const images=[];
          try{
            const {firstSteps,describeMove,phoneSteps,inspectProgress}=await import('../harness/cli/lib/creation/play-check.mjs');
            const steps=firstSteps(result.study.plan);
            const {observations,image,captures}=await observer.observe(ws,{
              entry:'game/index.html',device:'desktop',steps,frame:true
            });
            result.study.play=describeMove(observations,steps);
            for(const data of [captures[0]?.image,image])if(data)images.push({type:'image',mimeType:'image/jpeg',data});
            if(result.study.play.complete){
              const play=result.study.play;
              const args={entry:'game/index.html',device:'phone',steps:phoneSteps(result.study.plan)};
              result.study.retest={tool:'play_game',args};
              result.study.chapters={tool:'play_game',args:{chapters:true,device:'phone'}};
              try{
                const check=await observer.observe(ws,{...args,frame:false});
                result.study.phone=inspectProgress(check.observations);
                if(play.recovery&&result.study.phone.enteredSecond){
                  try{
                    const {savePlayedCopy}=await import('../harness/cli/lib/creation/play-host.mjs');
                    result.study.playedCopy=savePlayedCopy(ws,observations,check.observations);
                  }catch{result.study.copyWarning='No separate local play copy was saved.';}
                }
              }catch{result.study.phone={enteredSecond:false};}
              const pass=result.study.phone.enteredSecond;
              result.study.refineOptions=artChoices(result.study.plan);
              result.study.edit={...result.study.edit,
                appearance:'Vehicles use body machine + shape.drive (wheels/tracks/hover). Back coverings use shape.mantle (quills/scales/curl). Gliders choose shape.wing (membrane/feather/petal). Gliders, runners and upright heroes can also choose shape.ear (point/round/long). coat colors the body, trim the belly and ornaments, accent the scarf or panels. shape.gaze changes the whole eye construction (round/almond/dot/display). craft auto / carved / inlaid / plain adjusts surface detail. framing portrait favors the actor, tableau the board.',
                direction:'Ridge climate auto, frost, temperate or dry. For timing choose layout duet for two sides, contact catch to carry pickups to the hand. Use loft for continuous forms, shape.tail for fur and cargo for queue containers. Extra detail belongs in sketch.mjs setup/animate.',
                action:'Next use id three with refine and only the changed fields. This edits the plan and plays all chapters. For a manual edit use chapters.args. retest repeats the opening.'};
              result.study.next=(play.recovery?'Desktop loss and retry confirmed. ':'Check loss and retry. ')+
                (pass?'Phone cleared level one and opened level two. ':'Phone progression unconfirmed. Check the input timing. ')+
                '看画面后调用 use_part({"id":"three","refine":{只写要改的字段}})。它会改源码并实玩重试和三关。已手改则用 play_game({"chapters":true})。符合要求就交付入口、操作和已知不足。仅缺玩法时查对应函数。';
            }
          }catch{
            result.study.play={complete:false,retry:'Game saved. Call play_game on game/index.html. Do not rebuild.'};
          }
          return {content:[{type:'text',text:JSON.stringify(result)},...images]};
        }
        const content=[{type:'text',text:JSON.stringify(result)}];
        // A frozen render avoids starting a second browser during dependency setup.
        const candidates=menu?.modules??(name==='find_parts'?result.items:[]);
        for(const {id} of candidates){
          if(illustrated.has(id)||!byId.has(id))continue;
          try{
            const image=readFileSync(new URL('../harness/'+previewPath(id),import.meta.url));
            if(image.length>48000)continue;
            content.push({type:'image',mimeType:'image/jpeg',data:image.toString('base64')});
            illustrated.add(id);
            break;
          }catch{} // Source links and usage remain available to text-only hosts.
        }
        return {content};
      }catch(e){return {isError:true,content:[{type:'text',text:JSON.stringify({...failure(e),message:(e.stdout||e.message).slice(-1200)})}]};}
    },
  };
}
