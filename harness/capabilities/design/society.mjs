import {studio,id,int,obj,list,check,json,unique,template,digest} from '../../cli/lib/project/production/common.mjs';
import {evolve} from '../../cli/lib/project/production/evolve.mjs';

const relation={actor:id,target:id},event={id,kind:id,tick:int(1),...relation},trust=int(-100,100);
const rules=obj({capacity:int(1,100),upkeep:int(0,100),
  events:list(obj({id,trust,stock:int(-100,100),danger:trust,importance:int(1,100)}),1,100),
  triggers:list(obj({id,...relation,minTrust:trust,maxStock:int(),minDanger:int(0,100),remember:id,kind:id,interval:int(1)}),0,100)
});
const snapshot=obj({version:{const:1},tick:int(),world:obj({stock:int(0,1e12),danger:int(0,100)}),
  actors:list(id,2,100),links:list(obj({...relation,trust})),
  memories:list(obj({...event,id:{type:'string'},importance:int(1,100)})),consumed:list(id,0,100000),
  cooldowns:list(obj({id,tick:int(1)}),0,100)});
snapshot.properties.rules=rules;
export const society=studio('society','narrative','build',{rules,snapshot,events:list(obj(event)),until:int()},input=>{
  const {rules:r,snapshot:s,events,until}=input;
  const kinds=r.events.map(e=>e.id);
  unique([...kinds,'any'],'kind');
  unique(s.actors,'actor');
  unique(s.consumed,'event');
  unique(s.memories.map(m=>m.id),'memory');
  unique(s.links.map(l=>l.actor+'/'+l.target),'relation');
  unique(s.cooldowns.map(c=>c.id),'cooldown');
  unique(r.triggers.map(t=>t.id),'trigger');
  for(const row of [...r.triggers,...s.links,...s.memories])
    check(s.actors.includes(row.actor)&&s.actors.includes(row.target)&&row.actor!==row.target,'Unknown social link');
  for(const t of r.triggers)check(kinds.includes(t.kind)&&(t.remember==='any'||kinds.includes(t.remember)),'Unknown trigger');
  for(const c of s.cooldowns)check(c.tick<=s.tick&&r.triggers.some(t=>t.id===c.id),'Invalid cooldown');
  for(const m of s.memories)check(kinds.includes(m.kind)&&m.tick<=s.tick,'Invalid memory');
  for(const actor of s.actors)check(s.memories.filter(m=>m.actor===actor).length<=r.capacity,'Memory overflow');
  check(s.consumed.length+events.length<=100000&&events.every(e=>!e.id.startsWith('auto_')),'Event identity or history limit');
  check((until-s.tick)*r.triggers.length+events.length<=20000,'Split simulation into smaller windows');
  const {state,log}=evolve(r,s,events,until);
  const warnings=s.tick>0&&!s.rules?['Legacy save without embedded rules. Compare its archived timeline before use.']:[];
  return {warnings,assets:{'snapshot.json':json(state),'timeline.json':json({before:digest(s),after:digest(state),rules:digest(r),log}),
    'evolve.mjs':template('evolve.mjs')+'\nexport const rules='+JSON.stringify(r)+';\n'}};
});
