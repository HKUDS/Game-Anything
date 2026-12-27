// Portable CLI over the same scoped observer used by MCP. No project marker required.
import {mkdtempSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {observe,playReceipt,checkImports} from './play-host.mjs';

export async function checkPlay(args) {
  if(args[0]==='--help'){
    console.log('game-anything check-play [--imports] [JSON_STEPS] [game/index.html] [desktop|phone]\nExample: game-anything check-play \'["#start",{"key":"ArrowUp","hold":500}]\'');
    return;
  }
  const importsOnly=args[0]==='--imports';
  if(importsOnly)args=args.slice(1);
  const [raw='[]',entry='game/index.html',device='desktop']=args;
  const steps=JSON.parse(raw);
  if(args.length>3||!Array.isArray(steps))throw Error('Use check-play --help');
  const started=Date.now();
  const diagnoses=await checkImports(process.cwd(),entry);
  if(importsOnly){
    console.log(JSON.stringify({entry,diagnoses,executed:false,elapsedMs:Date.now()-started}));
    if(diagnoses.length)process.exitCode=1;
    return;
  }
  if(diagnoses.length)console.error(JSON.stringify({diagnoses,executed:false}));
  const {observations:o,image,captures}=await observe(process.cwd(),{entry,steps,device,frame:true});
  const dir=mkdtempSync(resolve('.ga-play-'));
  const save=(name,data)=>writeFileSync(resolve(dir,name),data,{flag:'wx'});
  if(image)save('final.jpg',Buffer.from(image,'base64'));
  for(const c of captures)save('step-'+c.step+'.jpg',Buffer.from(c.image,'base64'));
  const result={...o,dir,elapsedMs:Date.now()-started,frame:image?'final.jpg':null};
  save('trace.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(playReceipt(result)));
  if(o.errors.length||!image||o.states.length!==steps.length+1)process.exitCode=1;
}
