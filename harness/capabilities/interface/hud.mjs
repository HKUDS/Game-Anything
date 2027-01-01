import {studio,template,json,str,num,id,list,obj,unique,check} from '../../cli/lib/project/production/common.mjs';
export const hud=studio('hud','gameplay','build',{
  accent:{...str,pattern:'^#[0-9a-fA-F]{6}$'},paper:{...str,pattern:'^#[0-9a-fA-F]{6}$'},scale:num(.85,1.5),
  stats:list(id,1,8),items:list(obj({id,label:str,action:id}),0,64),
  skills:list(obj({id,label:str,action:id,requires:list(id,0,16)}),0,64)
},c=>{
  unique([...c.items,...c.skills].map(x=>x.id),'entry');
  const learned=new Set();
  for(const s of c.skills){
    check(s.requires.every(k=>learned.has(k)),'List prerequisites before dependent skills');
    learned.add(s.id);
  }
  return {assets:{'interface.mjs':'export const design='+json(c)+';\n'+template('interface.mjs')}};
});
