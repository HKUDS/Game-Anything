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
    if(tool==='effects')job.input=chooseEffect(text);
    if(tool==='knowledge'&&!dir)job.input=knowledgeFilter(text);
    if(tool==='handheld'){
      const fps=Number(text.match(/(\d{2,3})\s*(?:fps|帧)/i)?.[1]);
      if(fps>=15&&fps<=240)job.input={...sample(tool),fps,eco:Math.min(fps,30)};
    }
    if(tool==='weather'&&/暴雨|heavy rain/i.test(text))job.input={...sample(tool),rain:1};
    jobs.push(job);
  }
  return {jobs};
}

function graph(results){
  const assets=[];
  for(const [tool,out] of results){
    for(const file of out.files){
      if(!/\.(json|tscn)$/.test(file.name)||file.name==='baseline.json')continue;
      assets.push({name:tool+'_'+digest(file.name).slice(0,12),path:tool+'/'+file.name,deps:[]});
    }
  }
  for(const asset of assets){
    const [tool,name]=asset.path.split('/');
    if(!name.endsWith('.tscn'))continue;
    const text=results.get(tool).files.find(f=>f.name===name).content;
    for(const other of assets)if(other!==asset&&other.path.startsWith(tool+'/')&&
      text.includes('path="'+other.path.slice(tool.length+1)+'"'))asset.deps.push(other.name);
  }
  if(!assets.length)assets.push({name:'recipe',path:'recipe.json',deps:[]});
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
    check(fields(job,['tool','operation','input'])&&typeof job.tool==='string'&&Object.hasOwn(tools,job.tool),'Unknown creation tool');
    check(!seen.has(job.tool),'Duplicate creation tool '+job.tool);
    seen.add(job.tool);
  }
  // Derive the pipeline manifest from the actual sibling bundles.
  const rank=tool=>({knowledge:-1,backend:1,collab:2,pipeline:3})[tool]??0;
  for(const job of [...recipe.jobs].sort((a,b)=>rank(a.tool)-rank(b.tool))){
    const {tool}=job,row=tools[tool];
    const operation=job.operation===undefined?row.operation:job.operation;
    check(typeof operation==='string'&&(row.plugin?Object.hasOwn(row.plugin.operations,operation):operation===row.operation),'Invalid operation for '+tool);
    let input=job.input;
    if(input===undefined){
      check(operation===row.operation||(tool==='dynamics'&&operation==='space'),'Supply input for '+tool+'.'+operation);
      input=row.domain==='workshop'?workshopDefault(tool,dir,results):tool==='pipeline'?graph(results):sample(operation==='space'?'space':tool);
      if(tool!=='pipeline')defaults.push(tool);
    }
    const result=host.invoke(tool,operation,input,{dir,results,inspect});
    check(result.tool===tool&&result.files?.length,'Expected bundle operation for '+tool);
    jobs.push({tool,operation,input});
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
