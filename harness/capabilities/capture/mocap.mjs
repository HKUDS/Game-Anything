import {studio,template,json,int,num,id,obj,list,check,unique} from '../../cli/lib/project/production/common.mjs';
export const mocap=studio('mocap','art','build',{
  fps:int(1,120),width:int(32,1920),height:int(32,1080),tolerance:int(1,128),minPixels:int(1,4096),gap:int(0,30),
  markers:list(obj({id,rgb:list(int(0,255),3,3)}),2,40),
  bones:list(obj({name:id,from:id,to:id,parent:id}),1,80),
  face:list(obj({name:id,a:id,b:id,closed:num(0),open:num(0)}),0,40)
},c=>{
  const names=c.markers.map(m=>m.id),prior=new Set(['root']);
  unique(names,'marker');unique(c.face.map(f=>f.name),'shape');
  for(const bone of c.bones){
    check(names.includes(bone.from)&&names.includes(bone.to)&&bone.from!==bone.to&&
      prior.has(bone.parent)&&!prior.has(bone.name),'Invalid bone or parent order');
    prior.add(bone.name);
  }
  for(const f of c.face)check(names.includes(f.a)&&names.includes(f.b)&&f.open>f.closed,'Invalid face calibration');
  for(const [i,m] of c.markers.entries())for(const other of c.markers.slice(0,i))
    check(Math.hypot(...m.rgb.map((v,k)=>v-other.rgb[k]))>2*c.tolerance,'Overlapping marker colors');
  return {assets:{'capture.mjs':'export const config='+json(c)+';\n'+template('capture.mjs'),'motion.gd':template('motion.gd'),'play_capture.gd':template('play_capture.gd'),'project.godot':template('capture.godot'),
    'vision.swift':template('vision.swift'),
    'body.mjs':template('body.mjs'),
    'performance.mjs':template('performance.mjs'),
    'FaceTake.swift':template('FaceTake.swift'),
    'HandTake.swift':template('HandTake.swift')}};
});
