import {studio,id,str,list,obj,unique,check,json,template} from '../../cli/lib/project/production/common.mjs';
import {order} from '../../cli/lib/project/production/compile.mjs';
const asset=obj({name:id,path:str,deps:list(id)});
asset.properties.sha256={...str,pattern:'^[a-f0-9]{64}$'};
export const pipeline=studio('pipeline','release','build',{
  targets:list({...str,pattern:'^(web|godot)$'},1,2),
  assets:list(asset,1,100000)
},input=>{
  unique(input.targets,'target');
  const sorted = order(input.assets);
  check(sorted.length===input.assets.length,'Incomplete graph');
  return {assets:{'web-build.mjs':template('web-build.mjs'),'manifest.json':json({version:2,...input}),'compile.mjs':template('compile.mjs'),'ugc-check.mjs':template('ugc-check.mjs')}};
});
