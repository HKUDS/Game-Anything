// A plain data contract. Extend these transitions without touching the painter.
import {worlds,styles,heroes,props} from './index.mjs';
export const choices={world:worlds,style:styles,hero:heroes,mode:['plan','catch','sequence']};
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const text=v=>typeof v==='string'&&v.trim()&&v.length<=80;
function keys(obj,names){
  if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('Expected an object');
  for(const k of Object.keys(obj))if(!names.includes(k))throw Error('Unknown field '+k+' (choose '+names.join(', ')+')');
}
export function validate(scene){
  keys(scene,['title','goal','lang','seed','world','hero','style','mode','head','coat','jacket','levels','colors']);
  for(const [k,values] of Object.entries(choices))if(scene[k]!==undefined&&!values.includes(scene[k]))
    throw Error('Choose '+k+' from '+values.join(', '));
  if(!text(scene.title)||!text(scene.goal))throw Error('Supply title and goal, 1–80 characters each');
  if(scene.lang!==undefined&&!['zh','en'].includes(scene.lang))throw Error('Use lang zh or en');
  if(scene.seed!==undefined&&!int(scene.seed,0,999999))throw Error('Use an integer seed 0–999999');
  if(scene.head!==undefined&&!(typeof scene.head==='number'&&scene.head>=.75&&scene.head<=1.2))throw Error('Head scale .75–1.2');
  if(scene.colors!==undefined)keys(scene.colors,['sky','mid','haze','light','far','near','ink','accent']);
  for(const v of [scene.coat,scene.jacket,...Object.values(scene.colors??{})])
    if(v!==undefined&&(typeof v!=='string'||!/^#[0-9a-f]{6}$/i.test(v)))throw Error('Use #rrggbb colors');
  if(!Array.isArray(scene.levels)||!int(scene.levels.length,1,24))throw Error('Use 1–24 levels');
  for(const level of scene.levels){
    keys(level,['goal','target','budget','turns','items','order','speed']);
    const {target,budget,turns,items,order,speed}=level;
    if(level.goal!==undefined&&!text(level.goal))throw Error('Supply a short level goal');
    if(!Array.isArray(items)||!int(items.length,2,4))throw Error('Use 2–4 items per level');
    if(!int(budget,0,999)||!int(turns,1,99)||!int(target,1,999))throw Error('Supply budget 0–999, turns 1–99 and target 1–999');
    for(const item of items){
      keys(item,['prop','label','gain','cost','limit','needs']);
      if(!props.includes(item.prop)||!text(item.label)||item.label.length>18)throw Error('Use a short label and prop '+props.join(', '));
      if(!int(item.gain,-999,999)||!int(item.cost,-999,999)||!int(item.limit??1,1,99)||!int(item.needs??0,0,999))
        throw Error('Use integer gain, cost, optional positive limit or minimum score needs');
    }
    if(scene.mode==='sequence'&&(!Array.isArray(order)||!int(order.length,1,turns)||!order.every(i=>int(i,0,items.length-1))))
      throw Error('Supply order as zero-based item indexes within turns');
    if(speed!==undefined&&!int(speed,700,6000))throw Error('Use 700–6000 ms per drop');
  }
  return scene;
}
export function opening(scene,level=1){
  const {items,budget}=scene.levels[level-1];
  return {level,turn:0,score:0,budget,used:items.map(()=>0),chain:0,outcome:'playing',moves:0};
}
export function available(item,state,i){
  return state.used[i]<(item.limit??Infinity)&&state.score>=(item.needs??0);
}
export function step(scene,state,i){
  const level=scene.levels[state.level-1],{items,turns,target,order}=level;
  const item=items[i],miss=scene.mode==='catch'&&i===-1;
  if(state.outcome!=='playing'||(!miss&&(!item||!available(item,state,i))))return state;
  const next={...state,turn:state.turn+1,used:state.used.slice(),action:miss?'miss':item.label};
  if(!miss){
    next.moves++;next.used[i]++;
    next.budget-=item.cost;
    next.score+=item.gain;
    if(scene.mode==='sequence')next.chain=i===order[state.chain]?state.chain+1:0;
  }
  const success=next.score>=target&&(scene.mode!=='sequence'||next.chain===order.length);
  const reason=next.budget<0?'overdrawn':success?'clear':next.turn>=turns?'timeout':
    items.some((v,j)=>available(v,next,j))?'':'locked';
  if(reason){
    next.reason=reason;
    next.outcome=reason==='clear'?'won':'lost';
    if(success&&next.outcome==='won')next.settlement={reserve:next.budget,remaining:turns-next.turn};
  }
  return next;
}
