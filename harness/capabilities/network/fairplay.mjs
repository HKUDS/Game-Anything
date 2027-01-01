import {studio,template,json,int} from '../../cli/lib/project/production/common.mjs';
export const fairplay=studio('fairplay','qa','build',{trade:int(1),purchase:int(1),windowMs:int(100,3600000),threshold:int(1,1000)},c=>{

  return {assets:{'guard.mjs':'export const config='+json(c)+';\n'+template('guard.mjs'),}};
});
