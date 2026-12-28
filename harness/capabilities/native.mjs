import {unityScenes} from './unity-scenes.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {atomic,file,snapshot,store} from '../cli/lib/project/core/files.mjs';
import {digest,requireThat} from '../cli/lib/project/core/contracts.mjs';
import {select,positiveBrief} from './compose.mjs';
import {godot,unity,unrealTypes} from './native-runtime.mjs';

const tools=['dynamics','director','weather','atelier'];
const engines={godot:['','.gd'],unity:['Assets','.cs'],unreal:['Source','.cpp']};
function* walk(root,dir,ext){
  const here=path.join(root,dir);
  if(!fs.existsSync(here)||!fs.lstatSync(here).isDirectory())return;
  for(const item of fs.readdirSync(here,{withFileTypes:true})){
    if(/^(?:\.|Editor$|Tests?$|addons$|Plugins$|ThirdParty$|node_modules$|Intermediate$)/i.test(item.name))continue;
    const name=path.posix.join(dir,item.name);
    if(item.isDirectory())yield* walk(root,name,ext);
    if(item.isFile()&&name.endsWith(ext))yield name;
  }
}
function mask(text,gd=false){
  const pattern=gd?/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[^\n]*/g:
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|@"(?:""|[^"])*"|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g;
  return text.replace(pattern,s=>s.replace(/[^\n\r]/g,' '));
}
function gdPlan(text,jobs,tuning){
  const src=mask(text,true);
  const actor=src.match(/^extends[ \t]+(CharacterBody3D|RigidBody3D|Node3D|Control|Node2D)\b/m)?.[1];
  if(!actor||src.includes('_ga_native_apply'))return;
  const ready=/^func _ready\([ \t]*\)[ \t]*(?:->[ \t]*void)?[ \t]*:[ \t]*\r?\n/m.exec(src);
  if(!ready&&(!/^func _physics_process\(/m.test(src)||/^func _ready\(/m.test(src)))return;
  const at=ready?.index+ready?.[0].length;
  const indent=(ready?src.slice(at):src).match(/^([ \t]+)\S/m)?.[1];
  if(!indent)return;
  const views=[...src.matchAll(/^var[ \t]+(\w+)[ \t]*:[ \t]*SubViewport\b/gm)];
  const embedded=['Control','Node2D'].includes(actor);
  if(embedded&&(views.length!==1||!src.includes('Camera3D.new()')))return;
  const viewport=embedded?views[0][1]:'get_viewport()';
  const active=jobs.filter(j=>embedded?j==='director':actor!=='Node3D'||!['dynamics','atelier'].includes(j));
  if(!active.length)return;
  // Require an actual velocity use, not just a similarly named field.
  const speeds=[...src.matchAll(/^(?:@export\s+)?var[ \t]+(\w*speed\w*)[ \t]*(?::[ \t]*float)?[ \t]*:?=[ \t]*\d+\.\d+[ \t]*$/gim)]
    .filter(m=>new RegExp('^\\s*velocity(?:\\.[xyz])?\\s*=[^\\n]*\\b'+m[1]+'\\b','m').test(src));
  const speed=speeds.length===1&&actor==='CharacterBody3D'?speeds[0][1]:null;
  if(tuning.speed!=null&&(!speed||!active.includes('dynamics')))return;
  const {call,tail}=godot(actor,active,indent,!!ready,viewport,tuning,speed);
  return {hook:'_ready',sites:active.map(tool=>({tool,ref:{dynamics:tuning.speed!=null?speed:actor,director:viewport,weather:'current_scene',atelier:'child meshes'}[tool]||actor})),
    edits:[...(ready?[[at,call]]:[]),[text.length,tail]]};
}
function closing(src,start){
  let depth=1;
  for(let i=start;i<src.length;i++){
    if(src[i]==='{')depth++;
    if(src[i]==='}'&&!--depth)return i;
  }
  return -1;
}
const csTypes={Camera:'director',Rigidbody:'dynamics',Light:'weather',MeshRenderer:'atelier',SkinnedMeshRenderer:'atelier',SpriteRenderer:'atelier'};
function csPlan(src,jobs,tuning,sibling,scene){
  const fromScene=()=>scene?.types.flatMap(type=>jobs.includes(csTypes[type])?
    [{tool:csTypes[type],ref:'GetComponent<UnityEngine.'+type+'>()',via:'scene'}]:[])??[];
  const classes=[...src.matchAll(/\bclass\s+\w+\s*:\s*(?:UnityEngine\.)?MonoBehaviour\b[^{}]*\{/g)];
  if(classes.length!==1)return;
  const start=classes[0].index+classes[0][0].length;
  const end=closing(src,start);
  const scope=src.slice(start,end);
  const method=/\b(?:void|IEnumerator)\s+Start\s*\(\s*\)\s*\{/.exec(scope)||
    /\bvoid\s+Awake\s*\(\s*\)\s*\{/.exec(scope);
  if(end<0)return;
  if(!method){
    const sites=fromScene();
    if(!sites.length||/\b(?:Start|Awake)\s*\(/.test(scope)||!/\bvoid\s+(?:LateUpdate|FixedUpdate|Update)\s*\(/.test(scope))return;
    return {hook:'Start',sites,edits:[[end,'\n    private void Start() {\n        '+
      sites.map(s=>unity(s.tool,s.ref,tuning)).join('\n        ')+'\n    }\n']]};
  }
  const begin=start+method.index+method[0].length;
  const stop=closing(src,begin);
  if(stop<0||stop>=end)return;
  const body=src.slice(begin,stop);
  const at=begin+(body.search(/^[ \t]*(?:while\s*\(true\)|yield\b)/m)<0?body.length:
    body.search(/^[ \t]*(?:while\s*\(true\)|yield\b)/m));
  const prefix=src.slice(begin,at);
  if(/^[ \t]*#(?:if|else|endif)/m.test(prefix)||/\bgaTarget\b/.test(scope))return;
  if((prefix.match(/{/g)||[]).length!==(prefix.match(/}/g)||[]).length||/\b(?:return|yield)\b/.test(prefix))return;
  const sites=[];
  for(const [type,tool] of Object.entries(csTypes)){
    if(!jobs.includes(tool)||sites.some(s=>s.tool===tool))continue;
    const field=new RegExp('(?:^|[;{}\\n])\\s*(?:\\[[^\\n]+?\\]\\s*)?(?:(?:private|protected|public|internal|readonly)\\s+)*(?:UnityEngine\\.)?'+type+'\\s+(\\w+)\\s*[;=,]','g');
    const refs=[...scope.matchAll(field)].filter(m=>{
      const prior=scope.slice(0,m.index+1);
      return (prior.match(/{/g)||[]).length===(prior.match(/}/g)||[]).length;
    });
    const local=new RegExp('\\bvar\\s+(\\w+)\\s*=\\s*[^;{}]*\\b(?:AddComponent|GetComponent)<'+type+'>\\s*\\(').exec(prefix);
    const ref=refs.length===1?'this.'+refs[0][1]:!refs.length&&local&&!prefix.slice(0,local.index).includes('{')?local[1]:null;
    if(ref&&refs.length&&/\[NonSerialized\]/.test(refs[0][0])&&!prefix.includes(refs[0][1]+' ='))continue;
    if(ref)sites.push({tool,ref});
  }
  // A controller may initialize a sibling's body rather than storing it locally.
  const outputs=[...prefix.matchAll(/\bTryGetComponent\s*\(\s*out\s+(\w+)\.(\w+)\s*\)/g)];
  if(jobs.includes('dynamics')&&!sites.some(s=>s.tool==='dynamics')&&outputs.length===1){
    const [,owner,member]=outputs[0];
    const type=new RegExp('\\b(\\w+)\\s+'+owner+'\\s*;').exec(scope)?.[1];
    if(type){
      const definition=sibling(type+'.cs');
      if(definition&&new RegExp('\\bpublic\\s+Rigidbody\\s+'+member+'\\s*;').test(definition))
        sites.push({tool:'dynamics',ref:'this.'+owner+'.'+member});
    }
  }
  for(const site of fromScene())if(!sites.some(s=>s.tool===site.tool))sites.push(site);
  if(sites.length)return {hook:method[0].includes('Start')?'Start':'Awake',sites,
    edits:[[at,'\n    '+sites.map(s=>unity(s.tool,s.ref,tuning)).join('\n    ')+'\n    ']]};
}
function uePlan(src,header,jobs,tuning){
  const methods=[...src.matchAll(/\bvoid\s+(A\w+)::(BeginPlay|PostInitializeComponents)\s*\(\s*\)\s*\{/g)];
  const matches=methods.some(m=>m[2]==='BeginPlay')?methods.filter(m=>m[2]==='BeginPlay'):methods;
  if(matches.length!==1)return;
  const m=matches[0], begin=m.index+m[0].length, at=closing(src,begin);
  const body=src.slice(begin,at);
  if(at<0||!body.includes('Super::'+m[2]+'(')||/\breturn\b/.test(body))return;
  const decl=new RegExp('class\\s+(?:\\w+_API\\s+)?'+m[1]+'\\b[^;{}]*\\{').exec(header);
  if(!decl)return;
  const start=decl.index+decl[0].length;
  const fields=header.slice(start,closing(header,start));
  const sites=[],includes=new Set(),lines=['// GA_NATIVE'];
  for(const [type,[tool,include,call]] of Object.entries(unrealTypes(tuning))){
    if(!jobs.includes(tool))continue;
    const refs=[...fields.matchAll(new RegExp('(?:TObjectPtr\\s*<\\s*(?:class\\s+)?'+type+'\\s*>|\\b'+type+'\\s*\\*)\\s*(\\w+)\\s*[;=]','g'))];
    const getter={UCapsuleComponent:'GetCapsuleComponent()',USkeletalMeshComponent:'GetMesh()'}[type];
    const inherited=getter&&decl[0].includes('public ACharacter')&&src.includes(getter);
    if(refs.length!==1&&!(refs.length===0&&inherited))continue;
    const ref='this->'+(refs.length?refs[0][1]:getter);
    sites.push({tool,ref});
    includes.add('#include "'+include+'"');
    lines.push('if (IsValid('+ref+')) { '+ref+'->'+call+'; }');
  }
  if(m[2]==='PostInitializeComponents'){
    includes.add('#include "Engine/World.h"');
    lines.unshift('if (GetWorld() && GetWorld()->IsGameWorld()) {');
    lines.push('}');
  }
  const includeAt=src.search(/^#[ \t]*include\b/m);
  if(includeAt<0)return;
  if(sites.length)return {hook:m[1]+'::'+m[2],sites,edits:[[at,'\n    '+lines.join('\n    ')+'\n'],
    [src.indexOf('\n',includeAt)+1,[...includes].join('\n')+'\n']]};
}

export function nativeBind(root,args={}){
  root=fs.realpathSync(root);
  const entries=fs.readdirSync(root);
  const kinds=[entries.includes('project.godot')&&'godot',
    entries.includes('Assets')&&entries.includes('ProjectSettings')&&'unity',
    entries.some(n=>n.endsWith('.uproject'))&&'unreal'].filter(Boolean);
  if(!kinds.length)return null;
  requireThat(kinds.length===1&&!args.api,'Choose one native project root without --api');
  const engine=kinds[0];
  if(engine==='godot')requireThat(/^config_version=5\s*$/m.test(fs.readFileSync(file(root,'project.godot'),'utf8')),'Requires Godot 4');
  requireThat(!args.undo||!(args.input||args.preview||args.source||args.brief||args.expect),'Undo takes no source or tuning');
  const tuning={fov:68,size:8,snap:0.25,sun:1.15,tint:'6cb8ca'};
  if(args.input){
    const input=JSON.parse(fs.readFileSync(args.input,'utf8'));
    requireThat(input&&typeof input==='object'&&!Array.isArray(input),'Expected native tuning object');
    for(const [key,value] of Object.entries(input)){
      const range=({fov:[1,170],size:[0.01,10000],speed:[0.01,1000],snap:[0,10],sun:[0,100]})[key];
      requireThat(key==='tint'?typeof value==='string'&&/^[0-9a-f]{6}$/i.test(value):
        Array.isArray(range)&&Number.isFinite(value)&&value>=range[0]&&value<=range[1],'Invalid native setting '+key);
      tuning[key]=value;
    }
  }
  requireThat(tuning.speed==null||engine==='godot','speed requires a Godot velocity field');
  const db=store(root,args.dataDir??process.env.GA_PROJECT_DATA);
  const record=path.join(db.folder,'native-binding.json');
  return db.locked(()=>{
    if(fs.existsSync(record)){
      const saved=JSON.parse(fs.readFileSync(record,'utf8'));
      const {name,before,after,report}=saved;
      const now=snapshot(root,name);
      requireThat(now.digest===after||now.digest===digest(before),'Source changed, preserving edits in '+name,4);
      if(args.undo){
        if(now.digest===after)atomic(file(root,name),before,now.mode,()=>check(root,name,now.digest));
        fs.unlinkSync(record);
        return {...report,state:'disabled'};
      }
      if(now.digest===after){
        requireThat((!args.source||args.source===name)&&(!args.brief||args.brief===saved.brief)&&(!args.input||digest(tuning)===digest(report.tuning)),'Undo previous binding first');
        requireThat(!args.expect||args.expect===report.revision,'Native preview changed',4);
        for(const ref of saved.refs??[saved.dependency].filter(Boolean))check(root,ref.path,ref.digest);
        return {...report,state:'linked'};
      }
    }
    requireThat(!args.undo,'No native binding to undo');
    const wanted=args.brief?select(args.brief).jobs.map(j=>j.tool):tools.slice();
    if(args.brief&&/镜头|camera/i.test(positiveBrief(args.brief)))wanted.push('director');
    const jobs=tools.filter(t=>wanted.includes(t));
    requireThat(jobs.length,'Specify 3D physics, camera, lighting or palette');
    const [dir,ext]=engines[engine];
    const paths=[...walk(root,dir,ext)].sort();
    const headers=engine==='unreal'?[...walk(root,dir,'.h')]:[];
    const sceneFor=engine==='unity'?unityScenes(root,[...walk(root,dir,'.unity'),...walk(root,dir,'.prefab')]):null;
    const choices=[];
    for(const name of paths){
      if(args.source&&args.source!==name)continue;
      if(fs.statSync(file(root,name)).size>2097152)continue;
      const src=snapshot(root,name),text=src.bytes.toString();
      if(!Buffer.from(text).equals(src.bytes)||text.includes('GA_NATIVE'))continue;
      let plan,dependency;
      const scene=sceneFor?.(name);
      if(engine==='godot')plan=gdPlan(text,jobs,tuning);
      if(engine==='unity')plan=csPlan(mask(text),jobs,tuning,sibling=>{
        const other=path.posix.join(path.posix.dirname(name),sibling);
        if(!paths.includes(other))return;
        dependency=snapshot(root,other);
        return mask(dependency.bytes.toString());
      },scene);
      if(engine==='unreal'){
        const matches=headers.filter(h=>path.basename(h)===path.basename(name,'.cpp')+'.h');
        if(matches.length!==1)continue;
        dependency=snapshot(root,matches[0]);
        plan=uePlan(mask(text),mask(dependency.bytes.toString()),jobs,tuning);
      }
      if(plan){
        const refs=plan.sites.some(s=>s.via==='scene')?scene.refs:[];
        if(dependency)refs.push({path:dependency.path,digest:dependency.digest});
        choices.push({name,plan,refs,hash:src.digest});
      }
    }
    const candidates=choices.map(({name,plan,refs})=>({source:name,hook:plan.hook,sites:plan.sites,dependencies:refs.map(r=>r.path),
      unmatched:jobs.filter(tool=>!plan.sites.some(s=>s.tool===tool))}));
    if(choices.length!==1){
      const action=choices.length?'Choose --source from '+choices.map(c=>c.name).join(', '):'No supported native lifecycle and component pair';
      requireThat(args.preview,action);
      return {engine,state:'pending',candidates,action};
    }
    const {name,plan,refs,hash}=choices[0];
    const src=snapshot(root,name),before=src.bytes.toString();
    requireThat(src.digest===hash,'Source changed during discovery');
    let output=before;
    for(const [at,value] of plan.edits.sort((a,b)=>b[0]-a[0])){
      output=output.slice(0,at)+value.replaceAll('\n',before.includes('\r\n')?'\r\n':'\n')+output.slice(at);
    }
    const revision=digest({name,hash,refs,output:digest(output)});
    requireThat(!args.expect||args.expect===revision,'Native preview changed. Inspect the new preview.',4);
    const report={engine,tuning,revision,...candidates[0],verification:'source-only'};
    if(args.preview)return {...report,state:'preview',insertions:plan.edits.map(([at,code])=>({line:before.slice(0,at).split('\n').length,code}))};
    atomic(record,JSON.stringify({name,before,after:digest(output),brief:args.brief,refs,report}));
    atomic(file(root,name),output,src.mode,()=>{
      check(root,name,hash);
      for(const ref of refs)check(root,ref.path,ref.digest);
    });
    return {...report,state:'linked'};
  });
}
function check(root,name,hash){
  requireThat(snapshot(root,name).digest===hash,'Source changed: '+name,4);
}
