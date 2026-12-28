import {projectKit} from '../../../capabilities/creation.mjs';
import {mkdirSync,existsSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {adoptTarget,initGame} from '../init.mjs';
import {adoptionGate} from '../flow/creation.mjs';
import {applyStart} from '../discovery/start.mjs';
import {recordAction} from '../reuse.mjs';
import {resolvePlayable} from './portfolio.mjs';
import {freezeBrief,freezeOriginal,originalBrief,wireScene} from './composer.mjs';
import {priorDecision,compareOpening} from './history.mjs';

const repo=fileURLToPath(new URL('../../../../',import.meta.url));

export async function mountStart(project,id,freeze,env=process.env,spatial=false) {
  const root=path.resolve(project);
  if(/^game-[a-f0-9]{64}$/.test(id)) {
    if(spatial) throw Error('A whole game supplies its own scene.');
    const staged=resolvePlayable(root,id,env);
    try {return await adoptGame(root,staged.source,staged.origin,staged.build,freeze);}
    finally {staged.close();}
  }
  if(freeze) await freezeOriginal(root,id);
  await adoptionGate(root);
  const start=await applyStart(root,id);
  if(existsSync(path.join(root,'production/flow.json'))) {
    start.scene=wireScene(root,start,priorDecision(root,start.composition.nodes,env),spatial);
    if(start.scene.spatial) {
      const {resolveImports}=await import('./imports.mjs');
      await resolveImports(root);
    }
    if(start.scene.status==='wired') start.next=start.scene.spatial?'Play the scene and edit the interaction in game/index.html.':'Use configure() to change decisions, state and costs. Edit the scene, then replay the opening.';
  }
  return start;
}

async function adoptGame(root,source,origin,build,freeze,credit) {
  const target=JSON.parse(readFileSync(path.join(root,'ga.json')));
  if(target.entry || existsSync(path.join(root,'game'))) throw Error('Use an empty project for a whole game');
  if(freeze) await freezeBrief(root);
  await adoptionGate(root);
  const {templateGate}=await import('../flow.mjs');
  await adoptTarget(root,{from:source,id:target.id,title:target.title},
    (draft,options,log)=>initGame(repo,draft,options,log),()=>{},()=>templateGate(root));
  projectKit(root,{install:true});
  recordAction(root,'adopted',credit ?? {kind:'game',id:origin,buildDigest:build});
  return {origin,build,entry:JSON.parse(readFileSync(path.join(root,'ga.json'))).entry,
    next:'Play the inherited version. Replace the source goal and rules, update title, RUN.md and play.steps. Retain credits.'};
}

// Catalog games use ga init --from. Only the explicitly named local
// start or the standalone spatial sandbox may be installed here.
export async function startCreation(status,id,env,feedback=false) {
  const {root}=status;
  if(!originalBrief(root) || existsSync(path.join(root,'game'))) throw Error('Opening requires a fresh, untouched creation.');
  let mounted;
  if(id.startsWith('spatial:')) {
    id=id.slice('spatial:'.length);
    mounted=await mountStart(root,id,true,env,true);
  } else if(id!=='spatial') mounted=await mountStart(root,id,true,env);
  else {
    await freezeBrief(root);
    await adoptionGate(root);
    mkdirSync(path.join(root,'game'));
    mounted={scene:wireScene(root)};
    const {resolveImports}=await import('./imports.mjs');
    await resolveImports(root);
  }
  const spatial=mounted.scene?.spatial;
  // The exploratory route belongs to the editable scene. A hit in this
  // sandbox supplies no evidence for installed rules or delivery.
  let trial,comparison;
  if(feedback && spatial){
    const {playSession}=await import('./session.mjs');
    try {
      const session=await playSession(root,{env,automatic:true,opening:true,input:['#arena',850]});
      const route=session?.routes?.[0];
      if(route) trial={frames:route.frames,events:route.events.map(e=>e.appeared).filter(Boolean),errors:route.errors};
    } catch(error){trial={errors:[error.message.slice(0,160)]}}
  }else if(feedback) comparison=await compareOpening(root,env,true);
  return {id,spatial,trial,entry:mounted.scene?.entry ?? mounted.entry,adapter:mounted.scene?.rules ?? (mounted.scene && mounted.entry),
    calculation:mounted.scene?.calculation,origin:mounted.origin,forecast:mounted.scene?.forecast,priorBuild:mounted.scene?.priorBuild,
    comparison:comparison?.status,actions:mounted.trials?.map(t=>t.action)};
}
