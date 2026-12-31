import {studio,template,json,int,id,str,list,unique} from '../../cli/lib/project/production/common.mjs';
export const publishing=studio('publishing','release','build',{
  app:int(),depot:int(),title:str,entry:{...str,pattern:'^[a-zA-Z0-9_-]+[.][a-zA-Z0-9]+$'},
  achievements:list(id,1,500),languages:list(str,1,64),rights:{...str,pattern:'^(pending|reviewed)$'}
},c=>{
  unique(c.achievements,'achievement');unique(c.languages,'language');
  return {assets:{'distribution.mjs':'export const config='+json(c)+';\n'+template('distribution.mjs'),
    'steam-client.mjs':template('steam-client.mjs'),}};
});
