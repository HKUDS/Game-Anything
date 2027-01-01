import {studio,id,int,obj,list,str,check,json,template,digest,unique} from '../../cli/lib/project/production/common.mjs';
import {play} from '../../cli/lib/project/production/loop.mjs';

const design=obj({
  title:str,revision:int(1),audience:str,promise:str,initial:int(),goal:int(1),turns:int(1,500),
  loop:list(obj({id,from:id,to:id,cost:int(),reward:int(),feedback:str}),2,100),
  comparisons:list(obj({reference:str,source:str,action:id,observation:str,decision:str}),1,100),
  currency:id,budget:int(),tasks:list(obj({id,action:id,after:list(id),days:int(1,1000),rate:int(1),riskPercent:int(0,200)}),1,500)
});
export const preflight=studio('preflight','game','build',{
  design,tests:list(obj({id,revision:int(1),source:{...str,pattern:'^(script|playtest)$'},actions:list(id,1,500),expected:{...str,pattern:'^(win|stall)$'}}),1,500)
},({design:d,tests})=>{
  const version=digest(d);
  const {initial,goal,turns,loop}=d;
  const actions=d.loop.map(r=>r.id);
  unique(actions,'action');
  unique(tests.map(t=>t.id),'trial');
  check(d.initial<d.goal,'Goal already achieved');
  // Verify a cycle through the opening from every reachable stage.
  for(const reverse of [true,false]){
    const seen=new Set([d.loop[0].from]);
    for(let i=0;i<d.loop.length;i++)for(const {from,to} of d.loop)
      if(seen.has(reverse?to:from))seen.add(reverse?from:to);
    check(d.loop.every(r=>seen.has(r.from)&&seen.has(r.to)),'Disconnected core loop');
  }
  for(const row of [...d.comparisons,...d.tasks])check(actions.includes(row.action),'Unknown action '+row.action);
  const trials=tests.map(t=>{
    check(t.revision===d.revision,'Stale trial '+t.id);
    const result=play(d,t.actions);
    return {...t,...result,met:(t.expected==='win')===result.won};
  });
  const finish=new Map();
  let base=0,reserve=0;
  const estimate=d.tasks.map(t=>{
    check(!finish.has(t.id)&&t.after.every(k=>finish.has(k)),'Duplicate or unordered work '+t.id);
    const start=Math.max(0,...t.after.map(k=>finish.get(k)));
    finish.set(t.id,start+t.days);
    const subtotal=t.days*t.rate;
    base+=subtotal;
    reserve+=Math.ceil(subtotal*t.riskPercent/100);
    return {...t,start,finish:finish.get(t.id),subtotal};
  });
  const cost={version,estimate,base,reserve,total:base+reserve,remaining:d.budget-base-reserve,
    currency:d.currency,minimumDays:Math.max(...finish.values())};
  const lines=['# '+d.title+' · v'+d.revision,version,d.audience,d.promise,
    'Reach '+d.goal+' from '+d.initial+' in '+d.turns+' turns.','## Core loop',
    ...d.loop.map(r=>r.from+' → '+r.id+' → '+r.to+' (−'+r.cost+' / +'+r.reward+') · '+r.feedback),
    '## Comparisons',...d.comparisons.map(c=>c.reference+' ('+c.source+') · '+c.action+' · '+c.observation+' → '+c.decision),
    '## Prototype',...trials.map(t=>t.id+' ('+t.source+') · '+t.actions.join(' → ')+' · '+t.stock+' · '+(t.met?'as expected':'investigate')),
    '## Scope',...estimate.map(t=>t.id+' / '+t.action+' · days '+t.start+'–'+t.finish+' · '+t.subtotal),
    cost.currency+' '+cost.total+' incl. '+reserve+' contingency. Budget remaining '+cost.remaining+'.'];
  const warnings=trials.filter(t=>!t.met).map(t=>'Unexpected outcome '+t.id);
  if(cost.remaining<0)warnings.push('Over budget');
  return {warnings,assets:{'GDD.md':lines.join('\n\n')+'\n','design.json':json(d),'cost.json':json(cost),
    'trials.json':json({version,trials}),'loop.mjs':template('loop.mjs')+'\nexport const design='+JSON.stringify({initial,goal,turns,loop})+';\n'}};
});
