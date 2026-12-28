import {callbacks} from './bindings.mjs';
import {projectHost} from './index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {select,prepare,emit,writeFresh,finishWeb} from './compose.mjs';
import {builders} from './registry.mjs';
import {check,digest} from '../cli/lib/project/production/common.mjs';

const stat=f=>fs.lstatSync(f,{throwIfNoEntry:false});
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const kit=id=>'production/kit-'+id;
const idOf=summary=>summary.digest.slice(0,16);

export function buildForRequest(request,recipe,dir){
  if(recipe==='none')return;
  const plan=recipe===undefined?select(request,dir):recipe;
  if(Array.isArray(plan?.jobs)&&!plan.jobs.length&&Object.keys(plan).length===1)return;
  return prepare(plan,projectHost(),{dir});
}
export function stageKit(root,prepared){
  if(!prepared)return;
  const dir=path.join(root,kit(idOf(prepared.summary)));
  check(stat(path.dirname(dir))?.isDirectory(),'Expected real production directory');
  if(stat(dir)){
    check(stat(dir).isDirectory()&&stat(path.join(dir,'build.json'))?.isFile()&&
      read(path.join(dir,'build.json')).digest===prepared.summary.digest,'Creation kit conflict');
  }else emit(dir,prepared);
  return idOf(prepared.summary);
}

function matches(dir,files){
  return stat(dir)?.isDirectory()&&files.every(({name,content})=>{
    const f=path.join(dir,name);
    return stat(f)?.isFile()&&fs.readFileSync(f,'utf8')===content;
  });
}

// Staging does not claim that the game uses the tools. Only install on a
// normal creation turn after game/ exists. Never replace an author's module.
export function inspectKit(root,flow,options={}){
  const {install=false,bind=false}=options;
  const id=flow?.creationKit;
  if(typeof id!=='string'||!/^[a-f0-9]{16}$/.test(id))return;
  const base=kit(id),dir=path.join(root,base);
  try{
    check(stat(path.join(root,'production'))?.isDirectory()&&stat(dir)?.isDirectory(),'Missing creation kit');
    for(const name of ['recipe.json','build.json'])check(stat(path.join(dir,name))?.isFile(),'Missing '+name);
    const recipe=read(path.join(dir,'recipe.json'));
    const generated=prepare(recipe,projectHost(),{dir:recipe.project?root:undefined,inspect:true});
    const {summary,results,web}=generated;
    const saved=read(path.join(dir,'build.json'));
    const info={directory:base,tools:summary.builds.map(b=>b.tool+'.'+b.operation),defaults:summary.builds.map(b=>b.tool).filter(name=>saved.defaults?.includes(name)),
      skills:[...new Set(summary.builds.map(b=>b.skill))],browser:summary.browser};
    // Binding changes game sources. Compare project-derived outputs against
    // the original verified snapshot, keeping deterministic tools byte-exact.
    const changed=new Set();
    if(recipe.project&&saved.digest!==summary.digest&&id===idOf(saved)){
      const snapshot=summary.builds.map((b,i)=>{
        const prior=saved.builds[i];
        if(['knowledge','npc','collab'].includes(b.tool)&&prior?.buildDigest!==b.buildDigest){
          changed.add(b.tool);
          return prior;
        }
        return b;
      });
      if(changed.size&&digest([generated.recipe.jobs,snapshot])===saved.digest&&
          localKitFiles(root).has(base+'/build.json')){
        info.projectInputsChanged=[...changed];
        info.refresh='ga project compose --input '+base+'/recipe.json --dir <project> --out <fresh-dir>';
      }else changed.clear();
    }
    if((!changed.size&&(id!==idOf(summary)||summary.digest!==saved.digest))||
       [...results].some(([name,r])=>!changed.has(name)&&!matches(path.join(dir,name),r.files))||
       (web.length&&!matches(path.join(dir,'web'),web)))
      return {...info,state:'edited',action:'Review edits and run ga project compose --input '+base+'/recipe.json '+(recipe.project?'--dir <project> ':'')+'--out <fresh-dir>'};
    if(!web.length)return {...info,state:'built'};
    const game=path.join(root,'game'),target=path.join(game,'ga-tools');
    if(!stat(game))return {...info,state:'waiting-for-game'};
    check(stat(game).isDirectory(),'Expected real game directory');
    if(!stat(target)&&install&&(bind||flow.mode!=='polish')){
      writeFresh(target,stage=>{
        for(const {name,content} of web)fs.writeFileSync(path.join(stage,name),content,{flag:'wx'});
      });
    }
    if(!stat(target))return {...info,state:'built',callbacks:callbacks(root,{...info,state:'built'},generated.recipe,options)};
    if(!matches(target,web))return {...info,state:'conflict',action:'Keep the existing game/ga-tools. Compare it with '+base+'/web.'};
    const kit={...info,state:'installed',entry:'game/ga-tools/index.mjs'};
    try{kit.callbacks=callbacks(root,kit,generated.recipe,{...options,install:install&&(bind||flow.mode!=='polish')});}
    catch(e){kit.callbacks={state:'unavailable',action:e.message};}
    return kit;
  }catch(e){return {directory:base,state:'unavailable',action:e.message};}
}

export function projectKit(root,options){
  const production=path.join(root,'production'),file=path.join(production,'flow.json');
  if(!stat(production)?.isDirectory()||!stat(file)?.isFile())return;
  let flow;
  try{flow=read(file);}catch{return;}
  if(flow.version===9)return inspectKit(root,flow,options);
}

// For local verification only. Old rounds can coexist with the active one.
// Validate the on-disk snapshot without invoking builders or loading game code.
export function localKitFiles(root){
  const allowed=new Set();
  const dir=path.join(root,'production');
  if(!stat(dir)?.isDirectory())return allowed;
  for(const item of fs.readdirSync(dir,{withFileTypes:true})){
    if(!item.isDirectory()||!/^kit-[a-f0-9]{16}$/.test(item.name))continue;
    const base='production/'+item.name,folder=path.join(root,base);
    const paths=[];
    function text(relative){
      const file=path.join(folder,relative),info=stat(file);
      check(info?.isFile()&&info.nlink===1,'Expected regular kit file');
      paths.push(base+'/'+relative);
      return fs.readFileSync(file,'utf8');
    }
    try{
      const recipe=JSON.parse(text('recipe.json')),{jobs}=recipe;
      const saved=JSON.parse(text('build.json'));
      if(saved.version!==1||kit(idOf(saved))!==base||!Array.isArray(jobs)||
          jobs.length!==saved.builds.length||digest([jobs,saved.builds])!==saved.digest)continue;
      const web=[];
      for(const [i,{tool,operation,files,buildDigest}] of saved.builds.entries()){
        check(Object.hasOwn(builders,tool)&&tool===jobs[i].tool&&operation===jobs[i].operation&&
          stat(path.join(folder,tool))?.isDirectory(),'Unknown kit builder');
        const assets=files.map(name=>{
          check(typeof name==='string'&&/^[\w-]+\.[a-z0-9]+$/.test(name),'Invalid kit filename');
          return {name,content:text(tool+'/'+name)};
        });
        check(digest(assets)===buildDigest,'Changed kit output');
        const module=assets.find(f=>f.name===builders[tool].browser);
        if(module)web.push({tool,...module});
      }
      finishWeb(jobs,web);
      if(web.length){
        check(stat(path.join(folder,'web'))?.isDirectory(),'Missing web bundle');
        for(const file of web)check(text('web/'+file.name)===file.content,'Changed web bundle');
      }
      for(const name of paths)allowed.add(name);
      if(web.length){
        const browser=web.filter(f=>f.tool).map(f=>f.tool);
        for(const name of ['callbacks.json','engine.json']){
          if(!stat(path.join(folder,name)))continue;
          const raw=text(name);
          if(raw!=='{"disabled":true}'){
            const {entry,id,api,key,count,refs}=JSON.parse(raw);
            const engine=name==='engine.json';
            if(raw!==JSON.stringify(engine?{entry,key,count,refs}:{entry,id,api}))continue;
            const result=callbacks(root,{directory:base,browser,state:'installed'},recipe);
            if(engine?result.engine?.state!=='linked'||result.engine.key!==key:
              result.state!=='linked'||!id||result.api!==api)continue;
          }
          allowed.add(base+'/'+name);
        }
      }
    }catch{ /* Malformed, missing and edited files stay visible to package safety. */ }
  }
  return allowed;
}
