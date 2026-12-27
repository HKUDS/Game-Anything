// Play only explicit whole-game sources, in a separate browser and cache.
// AGX source offers remain inert. A study never installs or credits a rule.
import {readFileSync,realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {stageStarter} from '../reuse.mjs';
import {regularFile} from '../reuse-files.mjs';
import {resolvePlayable} from './portfolio.mjs';
import {partsList} from './imports.mjs';
import {creationBudget} from '../flow/budget.mjs';
import {playRoutes,playRequest} from './session.mjs';

const slot='.hotspot.prompted';
const pour=x=>[{click:'canvas',stroke:[[0.26,0.52],[x,0.52]]},1700];
const examples={
  bridge:{part:'bridge-truss',input:{unbraced:[{key:'Enter'},1300],braced:[slot,slot,slot,{key:'Enter'},3500]}},
  glider:{part:'glider-uplift',input:{bank:['#takeoff',800,{key:'ArrowRight'},1000],speed:['#takeoff',800,{key:'ArrowUp'},1000]}},
  garden:{part:'garden-transfer',input:{middle:pour(0.5),right:pour(0.75)}}
};

export async function study(project,id,{input,env=process.env,loadCatalog}={}) {
  const root=realpathSync(project);
  const flow=JSON.parse(readFileSync(regularFile(root,'production/flow.json')));
  if(flow.engine!=='creation'||flow.timeline?.at(-1)?.stage==='delivered') throw Error('Choose an active creation');
  if(!/^[a-z0-9-]+$/.test(id)) throw Error('Choose a whole-game ID');
  const initial=creationBudget(root,env);
  if(initial && initial.phase!=='explore') throw Error('No exploration time left');
  const example=Object.hasOwn(examples,id) && examples[id];
  let staged;
  try {
    let source;
    if(example) source=fileURLToPath(new URL('../../../../games/'+id,import.meta.url));
    else if(/^game-[a-f0-9]{64}$/.test(id)) {staged=resolvePlayable(root,id,env);source=staged.source;}
    else {
      staged=await stageStarter(await loadCatalog(),id);
      source=staged.directory;
    }
    const manifest=JSON.parse(readFileSync(regularFile(source,'ga.json')));
    if(!manifest.entry?.startsWith('game/') || !manifest.license?.code ||
       !readFileSync(regularFile(source,manifest.license.file),'utf8').trim()) throw Error('Missing game entry or licence');
    const budget=creationBudget(root,env);
    if(budget && budget.phase!=='explore') throw Error('No exploration time left');
    const {plan,capture}=playRequest(input??example?.input??[]);
    // A narrow bridge view hides slots outside the selected bay.
    const viewport=id==='bridge'?{width:1440,height:900}:
      (example || manifest.viewport?.width>=800)?{width:810,height:540}:{width:390,height:844};
    const result=await playRoutes(source,manifest,plan,viewport,budget,{lang:flow.lang,seed:1,capture});
    return {...result,study:{id,origin:manifest.id,goal:manifest.knowledgeGoal,license:manifest.license.code,
      part:example?partsList().find(p=>p.id===example.part):undefined}};
  } finally {staged?.close();}
}
