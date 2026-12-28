import {studio,id,str,list,obj,unique,check,json,template} from '../../cli/lib/project/production/common.mjs';
import {order} from '../../cli/lib/project/production/compile.mjs';
export const pipeline=studio('pipeline','release','build',{
  targets:list({...str,pattern:'^(web|godot)$'},1,2),
  assets:list(obj({name:id,path:str,deps:list(id)}),1,100000)
},input=>{
  unique(input.targets,'target');
  const sorted = order(input.assets);
  check(sorted.length===input.assets.length,'Incomplete graph');
  return {assets:{'web-build.mjs':template('web-build.mjs'),'manifest.json':json({version:2,...input}),'compile.mjs':template('compile.mjs')}};
});
