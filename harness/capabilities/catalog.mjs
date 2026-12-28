// Read installed inventories rather than mirroring command flags or a skill list.
import fs from 'node:fs';
import {commands} from '../cli/lib/command-meta.mjs';
const base=new URL('../../',import.meta.url);
export function catalog(host){
  const read=file=>fs.readFileSync(new URL(file,base),'utf8');
  const skills=fs.readdirSync(new URL('integrations/skills/',base),{withFileTypes:true})
    .filter(d=>d.isDirectory()).map(d=>d.name).sort().flatMap(id=>{
      const file='integrations/skills/'+id+'/SKILL.md';
      if(!fs.existsSync(new URL(file,base)))return [];
      return [{id,file,description:read(file).match(/^description:\s*(.+)$/m)?.[1]??''}];
    });
  const modules=JSON.parse(read('harness/reuse/index.json')).modules.map(({id,game,kind,description})=>({id,game,kind,description}));
  const kits=JSON.parse(read('harness/reuse/components/index.json')).modules;
  const cli=Object.entries(commands).map(([command,[usage,help,flags]])=>({command,usage,help,flags}));
  return {...host.discover(),skills,cli,reuse:{modules,kits,search:'ga reuse',components:'ga component find'},
    engines:['godot','unity','unreal'].map(engine=>({engine,commands:cli.filter(x=>x.command.startsWith(engine+' ')).map(x=>x.command)}))};
}
