import {chooseEffect} from './rendering/effects.mjs';
import {workshopDefault,knowledgeFilter} from './workshop.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {builders as tools} from './registry.mjs';
import {check,digest,json,writeBundle} from '../cli/lib/project/production/common.mjs';

const sample=name=>JSON.parse(fs.readFileSync(new URL('../cli/lib/project/production/examples/'+name+'.json',import.meta.url),'utf8'));
const record=x=>x!==null && typeof x==='object' && !Array.isArray(x);
const fields=(x,names)=>record(x)&&Object.keys(x).every(k=>names.includes(k));

// Match positive clauses independently so exclusions don't switch on a tool.
export function positiveBrief(request){
  check(typeof request==='string','Expected request text');
  const clauses=request.split(/[,，。；;！!\n]|\bbut\b|但是|但要/i);
  const positive=clauses.map(s=>s.split(/不要|不需要|不用|无需|禁用|排除|不含|没有|不加|\b(?:without|no|avoid|exclude|not)\b/i)[0]);
  return positive.join(' ');
}
export function select(request,dir){
  const text=positiveBrief(request);
  const spatial=/3\s*d|三维|立体|rapier|three\.js/i.test(text);
  const jobs=[];
  for(const [tool,row] of Object.entries(tools)){
    if(!row.match.test(text))continue;
    const operation=tool==='dynamics'&&spatial?'space':row.operation;
    const job={tool,operation};
    if(tool==='spatial'&&/增强现实|\bar\b/i.test(text))job.input={...sample(tool),mode:'ar'};
    if(tool==='effects')job.input=chooseEffect(text);
    if(tool==='knowledge'&&!dir)job.input=knowledgeFilter(text);
    if(tool==='handheld'){
      const fps=Number(text.match(/(\d{2,3})\s*(?:fps|帧)/i)?.[1]);
      if(fps>=15&&fps<=240)job.input={...sample(tool),fps,eco:Math.min(fps,30)};
    }
    if(tool==='weather'&&/暴雨|heavy rain/i.test(text))job.input={...sample(tool),rain:1};
    jobs.push(job);
  }
  // Join matching defaults only. Explicit recipes keep their own data and links.
  const selected=new Map(jobs.map(job=>[job.tool,job]));
  if(selected.has('loadout')){
    if(selected.has('hud'))selected.get('hud').from={skills:'loadout/hud-skills.json',items:'loadout/hud-items.json'};
    if(selected.has('balance'))selected.get('balance').from={fighters:'loadout/fighters.json'};
  }
  if(selected.has('graybox')&&selected.has('ugc'))selected.get('ugc').from={layout:'graybox/layout.json'};
  return {jobs};
}

// A production bundle contains private working files. Only runtime assets ship by default.
const distributable={
  graybox:['layout.json','layout.tscn'],
  ugc:['manifest.json','release.json'],
  tables:['config.json']
};
function graph(results){
  const assets=[];
  for(const [tool,out] of results){
    // Workshop reports, checkpoints and collaboration inventories describe private workspaces.
    if(tools[tool].domain==='workshop')continue;
    for(const file of out.files){
      if(tools[tool].domain==='design'&&!distributable[tool]?.includes(file.name))continue;
      if(!/\.(json|tscn)$/.test(file.name)||['baseline.json','recipe.json'].includes(file.name))continue;
      assets.push({name:tool+'_'+digest(file.name).slice(0,12),path:tool+'/'+file.name,deps:[],
        ...(tool==='ugc'&&{sha256:digest(file.content)})});
    }
  }
  for(const asset of assets){
    const [tool,name]=asset.path.split('/');
    if(!name.endsWith('.tscn'))continue;
    const text=results.get(tool).files.find(f=>f.name===name).content;
    for(const other of assets)if(other!==asset&&other.path.startsWith(tool+'/')&&
      text.includes('path="'+other.path.slice(tool.length+1)+'"'))asset.deps.push(other.name);
  }
  check(assets.length||![...results.keys()].some(t=>tools[t].domain==='design'),
    'No distributable assets. Supply a reviewed pipeline manifest or omit pipeline');
  // Metadata only. A recipe contains every job's raw inputs, including future additions.
  if(!assets.length)assets.push({name:'pipeline',path:'pipeline/manifest.json',deps:[]});
  return {targets:['godot','web'],assets};
}

// Only schema-checked, in-process bundle operations may run during creation.
// Never start an editor, execute the project's code or load a user-supplied module.
export function prepare(recipe,host,{dir,inspect=false}={}){
  check(fields(recipe,['jobs','project'])&&(!Object.hasOwn(recipe,'project')||recipe.project===true)&&Array.isArray(recipe.jobs),'Expected {jobs:[{tool,operation,input}]}');
  const project=recipe.project===true||Boolean(dir&&recipe.jobs.some(job=>['knowledge','npc','collab'].includes(job?.tool)));
  check(!project||dir,'Supply the existing project with --dir');
  const seen=new Set(),results=new Map(),jobs=[],web=[],defaults=[];
  for(const job of recipe.jobs){
    check(fields(job,['tool','operation','input','from','derivedAssets'])&&typeof job.tool==='string'&&Object.hasOwn(tools,job.tool),'Unknown creation tool');
    check(!seen.has(job.tool),'Duplicate creation tool '+job.tool);
    seen.add(job.tool);
  }
  // Resolve explicit in-memory JSON links only. Never treat a link as a disk path.
  const ordered=[],pending=new Map(recipe.jobs.map(j=>[j.tool,j]));
  function visit(job){
    if(!pending.has(job.tool))return;
    check(pending.get(job.tool),'Cycle at '+job.tool);
    pending.set(job.tool,null);
    if(job.from!==undefined){
      check(record(job.from)&&Object.keys(job.from).length,'Expected field links');
      for(const [key,ref] of Object.entries(job.from)){
        check(/^[a-zA-Z][a-zA-Z0-9_]*$/.test(key)&&typeof ref==='string'&&/^[a-z]+\/[\w-]+\.json$/.test(ref),'Invalid bundle link');
        const source=ref.split('/')[0];
        check(seen.has(source)&&source!=='pipeline','Unknown upstream tool '+source);
        if(pending.has(source)){
          check(pending.get(source),'Cycle at '+source);
          visit(pending.get(source));
        }
      }
    }
    ordered.push(job);
    pending.delete(job.tool);
  }
  // Derive the pipeline manifest from the actual sibling bundles.
  const rank=tool=>({knowledge:-1,backend:1,collab:2,pipeline:3})[tool]??0;
  for(const job of [...recipe.jobs].sort((a,b)=>rank(a.tool)-rank(b.tool)))visit(job);
  for(const job of ordered){
    const {tool}=job,row=tools[tool];
    const operation=job.operation===undefined?row.operation:job.operation;
    check(typeof operation==='string'&&(row.plugin?Object.hasOwn(row.plugin.operations,operation):operation===row.operation),'Invalid operation for '+tool);
    let input=job.input;
    // Migrate only the exact old placeholder. Never reinterpret a custom asset list.
    const [first]=Array.isArray(input?.assets)?input.assets:[];
    const legacy=tool==='pipeline'&&input?.assets?.length===1&&fields(first,['name','path','deps'])&&
      first.name==='recipe'&&first.path==='recipe.json'&&Array.isArray(first.deps)&&!first.deps.length;
    const automatic=tool==='pipeline'&&!job.from&&(input===undefined||legacy||job.derivedAssets!==undefined);
    if(job.derivedAssets!==undefined){
      check(automatic&&Array.isArray(input?.assets),'Invalid derived asset list');
      check(job.derivedAssets===digest(input.assets),
        'Edited asset list. Remove derivedAssets to maintain a manual manifest');
    }
    if(automatic&&input!==undefined)input={...input,assets:graph(results).assets};
    if(input===undefined){
      check(operation===row.operation||(tool==='dynamics'&&operation==='space'),'Supply input for '+tool+'.'+operation);
      input=row.domain==='workshop'?workshopDefault(tool,dir,results):tool==='pipeline'?graph(results):sample(operation==='space'?'space':tool);
      if(tool!=='pipeline')defaults.push(tool);
    }
    if(job.from){
      check(record(input),'Expected link destination object');
      input={...input};
      for(const [key,ref] of Object.entries(job.from)){
        const [source,name]=ref.split('/');
        const file=results.get(source).files.find(f=>f.name===name);
        check(file,'Missing bundle asset '+ref);
        input[key]=JSON.parse(file.content);
      }
    }
    const result=host.invoke(tool,operation,input,{dir,results,inspect});
    check(result.tool===tool&&result.files?.length,'Expected bundle operation for '+tool);
    jobs.push({tool,operation,input,...(job.from&&{from:job.from}),
      ...(automatic&&{derivedAssets:digest(input.assets)})});
    results.set(tool,result);
    const module=result.files.find(f=>f.name===row.browser);
    if(module)web.push({tool,name:module.name,content:module.content});
  }
  finishWeb(jobs,web);
  const builds=jobs.map(({tool,operation})=>{
    const {buildDigest,warnings,files}=results.get(tool);
    return {tool,operation,skill:tools[tool].skill,buildDigest,warnings,files:files.map(f=>f.name)};
  });
  const summary={version:1,digest:digest([jobs,builds]),defaults,builds,
    browser:web.filter(f=>f.tool).map(f=>f.tool)};
  return {summary,recipe:{jobs,...(project&&{project:true})},results,web};
}

export function checkDestination(dir,out){
  if(!dir||!out)return;
  const game=path.join(fs.realpathSync(dir),'game');
  const parent=fs.realpathSync(path.dirname(path.resolve(out)));
  const target=path.join(parent,path.basename(path.resolve(out)));
  check(target!==game&&!target.startsWith(game+path.sep),'Keep production output outside game/');
}

export function writeFresh(dir,build){
  const parent=path.dirname(dir);
  check(!fs.lstatSync(dir,{throwIfNoEntry:false}),'Destination exists. Choose a fresh directory',4);
  const stage=fs.mkdtempSync(path.join(parent,'.ga-compose-'));
  try{
    build(stage);
    check(!fs.lstatSync(dir,{throwIfNoEntry:false}),'Destination exists',4);
    fs.renameSync(stage,dir);
  }finally{fs.rmSync(stage,{recursive:true,force:true});}
}
export function emit(dir,prepared,trial){
  const {recipe,summary,web,results}=prepared;
  writeFresh(dir,stage=>{
    for(const [name,bundle] of results)writeBundle(path.join(stage,name),bundle);
    if(web.length)writeBundle(path.join(stage,'web'),{files:web});
    if(trial){
      fs.writeFileSync(path.join(stage,'trial.json'),json(trial.result));
      fs.writeFileSync(path.join(stage,'session.json'),json(trial.session));
    }
    fs.writeFileSync(path.join(stage,'recipe.json'),json(recipe));
    fs.writeFileSync(path.join(stage,'build.json'),json(summary));
  });
  return summary;
}

export function finishWeb(jobs,web){
  const config={handheld:'mobile',weather:'light',atelier:'palette'};
  const bindings=jobs.filter(j=>Object.hasOwn(config,j.tool)).map(({tool,input})=>
    'export const '+config[tool]+' = '+JSON.stringify(tool==='atelier'?input.palette:input)+';');
  const source=web.map(({tool,name})=>"export * as "+tool+" from './"+name+"';").concat(bindings).join('\n');
  if(web.length)web.push({name:'index.mjs',content:source+'\n'});
}
