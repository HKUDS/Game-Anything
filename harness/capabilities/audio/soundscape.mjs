import {studio,id,num,int,list,obj,unique,check,json,template} from '../../cli/lib/project/production/common.mjs';
export const soundscape=studio('soundscape','art','build',{
  groups:list(obj({name:id,db:num(-80,0)}),1,32),
  events:list(obj({name:id,group:id,clip:id,ambient:int(0,1),radius:num(1,1e6),db:num(-80,0)}),1,2048)
},config=>{
  unique(config.groups.map(g=>g.name),'group');
  unique(config.events.map(e=>e.name),'event');
  for(const e of config.events) check(config.groups.some(g=>g.name===e.group),'Missing mix group');
  return {assets:{'mixer.mjs':template('mixer.mjs'),'soundscape.json':json(config),'soundscape.gd':template('soundscape.gd')}};
});
