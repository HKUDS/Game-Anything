// Workshop commands retain their standalone packages. Creation only selects
// operations that can run without executing the project or committing changes.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {modules} from '../cli/lib/workshop/catalog.mjs';
import {find,execute as knowledge} from '../cli/lib/workshop/knowledge.mjs';
import {simulate as npc} from '../cli/lib/workshop/simulation.mjs';
import {execute as collab,graph} from '../cli/lib/workshop/collab.mjs';
import {fileDigest} from '../cli/lib/project/core/files.mjs';
import {check,json,digest} from '../cli/lib/project/production/common.mjs';

const base='harness/cli/lib/workshop/examples/';
const entry=(operation,match,example)=>({operation,match,example,domain:'workshop',skill:'ga-workshop'});
export const workshop={
  knowledge:entry('find',/制作知识库|知识库|制作配方|研发配方|\b(knowledge base|knowledge|production recipes?|design recipes?)\b/i,'search'),
  npc:entry('run',/行为树|群体战术|小队寻路|自动对战|npc|\b(behavior trees?|behaviour trees?|squad tactics)\b/i,'squad'),
  liveops:entry('preview',/运营活动|活动日历|限时折扣|运营分析|留存分析|\b(live[ -]?ops|event calendar|retention analysis)\b/i,'sale'),
  backend:entry('checkpoint',/账号后端|账户后端|后端服务|云存档|账号服务|玩家服务|\b(backend|player services?|cloud saves?|account services?)\b/i,'starter'),
  collab:entry('manifest',/协作构建|团队协作|资产交接|协作开发|协同构建|\b(collab|collaboration|asset handoff|team builds?)\b/i,'team')
};
export function workshopCatalog(){
  return Object.entries(workshop).map(([tool,{operation,skill,domain,example}])=>({
    tool,operation,skill,domain,operations:[operation],commands:modules[tool][0].split(' '),
    input:base+example+'.json'
  }));
}
export function knowledgeFilter(text){
  const subjects=[
    [/赛车|\bracing\b/i,'racing'],[/塔防|tower defense/i,'tower-defense'],
    [/战棋|grid tactics/i,'grid-tactics'],[/分支剧情|branching story/i,'branching-story'],
    [/平台跳跃|platformer/i,'platformer'],[/生产链|production chain/i,'production-chain'],
    [/房间经营|room management/i,'room-management'],[/godot/i,'godot-3d']
  ];
  const type=subjects.find(([pattern])=>pattern.test(text))?.[1];
  if(type)return {type};
}
export function workshopDefault(tool,dir,results){
  if(tool==='npc'){
    const recipe=results.get('knowledge')?.files.find(f=>f.name==='recipe.json');
    if(recipe){
      const scenario=JSON.parse(recipe.content);
      if(scenario.world&&scenario.frames)return scenario;
    }
  }
  if(dir&&tool==='knowledge')return {};
  return JSON.parse(fs.readFileSync(new URL('../../'+base+workshop[tool].example+'.json',import.meta.url)));
}

export function isolated(tool,input){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ga-workshop-'));
  try{
    check(typeof process.getBuiltinModule==='function'&&process.getBuiltinModule('node:sqlite'),
      'Workshop account and calendar checks require Node with node:sqlite (22.13+ or 24+)');
    const worker=fileURLToPath(new URL('./workshop-check.mjs',import.meta.url));
    return JSON.parse(execFileSync(process.execPath,[worker,tool,tmp],{
      input:JSON.stringify(input),encoding:'utf8',timeout:20000,maxBuffer:8*1024*1024,stdio:['pipe','pipe','pipe']
    }));
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}

export function workshopBundle(tool,operation,input,{dir,results,inspect=false}={}){
  check(Object.hasOwn(workshop,tool)&&operation===workshop[tool].operation,'Unsupported workshop operation');
  check(input&&Object.getPrototypeOf(input)===Object.prototype,'Expected workshop input object');
  const files=[],warnings=[];
  const file=(name,value)=>files.push({name,content:json(value)});
  const fields=(...keys)=>check(Object.keys(input).every(k=>keys.includes(k)),'Unexpected field for '+tool);
  if(tool==='knowledge'){
    const cards=find(input,dir);
    file('cards.json',cards);
    if(!cards.length)warnings.push('No matching recipe. Review the project contract or change the filter.');
    if(cards.length===1)file('recipe.json',knowledge('recipe',{id:cards[0].id},dir));
  }
  if(tool==='npc'){
    fields('world','frames','initial');
    const session=npc('run',input);
    file('session.json',session);
    file('replay.json',npc('replay',session));
    if(dir){
      const [card]=find({},dir);
      if(card)file('controller.json',knowledge('recipe',{id:card.id},dir));
      else warnings.push('No project controller matched. Only the supplied NPC scenario ran.');
    }
  }
  if(tool==='liveops'){
    fields('base','at','segment','basket','config');
    file('calendar.json',input);
    file('preview.json',isolated(tool,input));
  }
  if(tool==='backend'){
    fields('starter','save');
    const config={starter:input.starter};
    const state=results?.get('npc')?.files.find(f=>f.name==='session.json');
    const save=input.save??(state?JSON.parse(state.content).state:{level:1});
    // The worker asserts exact equality before any bundle is emitted. Reading
    // an existing kit must not open a listener or register another account.
    const loaded=inspect?save:isolated(tool,{config,save});
    file('service.json',config);
    file('checkpoint.json',loaded);
  }
  if(tool==='collab'){
    fields('assets');
    if(dir){
      check(!input.assets,'Use the project inventory or compose a custom manifest without --dir');
      const manifest=collab('manifest',{},dir);
      const hashes=manifest.assets.map(({path:name})=>[name,fileDigest(path.join(dir,name))]);
      file('manifest.json',manifest);
      file('hashes.json',Object.fromEntries(hashes));
    }else{
      const assets=input.assets??[...results??[]].flatMap(([name,bundle])=>
        bundle.files.map(f=>({path:name+'/'+f.name})));
      if(!assets.length)assets.push({path:'recipe.json'});
      const manifest={assets};
      graph(manifest);
      file('manifest.json',manifest);
    }
  }
  return {tool,toolVersion:'1.0.0',inputDigest:digest(input),buildDigest:digest(files),files,warnings};
}
