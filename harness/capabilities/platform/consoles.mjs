import {studio,template,json,int,id,str,obj,list,check,unique} from '../../cli/lib/project/production/common.mjs';
export const consoles=studio('consoles','release','build',{
  version:int(1),quotaBytes:int(128,100000000),
  profiles:list(obj({target:{...str,pattern:'^(playstation|xbox|switch)$'},accept:id,cancel:id,menu:id}),1,3)
},c=>{
  unique(c.profiles.map(p=>p.target),'platform');
  for(const p of c.profiles)unique([p.accept,p.cancel,p.menu],'button');
  const rows=c.profiles.map(p=>'    {'+[p.target,p.accept,p.cancel,p.menu].map(v=>JSON.stringify(v)).join(', ')+'}').join(',\n');
  return {assets:{'console-port.mjs':'export const config='+json(c)+';\n'+template('console-port.mjs'),'console-check.mjs':template('console-check.mjs'),
    'console-lab.mjs':template('console-lab.mjs'),
    'console_port.hpp':template('console_port.hpp').replace('@rows@',rows)
      .replace('@version@',String(c.version)).replace('@quota@',String(c.quotaBytes)),
    'console_probe.cpp':template('console_probe.cpp'),
    'AppleGamepad.swift':template('AppleGamepad.swift').replace('@profiles@',JSON.stringify(c))}};
});
