import {studio,template,json,int,list,check} from '../../cli/lib/project/production/common.mjs';
export const rollout=studio('rollout','release','build',{stages:list(int(1,100),1,100),failureLimit:int(1,1000)},c=>{
  check(c.stages.at(-1)===100&&c.stages.every((x,i)=>!i||x>c.stages[i-1]),'End increasing stages at 100');
  return {assets:{'rollout-manager.mjs':'export const config='+json(c)+';\n'+template('rollout-manager.mjs'),}};
});
