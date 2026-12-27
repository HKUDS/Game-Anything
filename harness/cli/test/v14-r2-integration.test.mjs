import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {sample} from '../../contracts/r2/fixtures.mjs';
import {inspectComposition} from '../lib/capabilities/index.mjs';
import {composeMechanics,routeOutputs} from '../lib/discovery/index.mjs';
import {compareChoices} from '../lib/discovery/compare.mjs';
import {runtimeDigest} from '../lib/preview-runtime.mjs';
import {playableIdentity} from '../lib/blind.mjs';
import {learnFromReplay} from '../lib/learning.mjs';
import {retrieveLessons} from '../lib/feedback/index.mjs';
import {projectContext} from '../lib/flow/context.mjs';

function workspace(t) {
  const dir=mkdtempSync(path.join(os.tmpdir(),'r2-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('A ports constrain B routing, including the actual numeric conversion',async t=>{
  const project=workspace(t);
  const plan=sample('composition');
  plan.resources=[{identity:plan.nodes[0],writes:[{name:'litres',phase:'turn',unit:'litres'}]},sample('mechanic')];
  Object.assign(plan.resources[1].reads[0],{from:'litres',fromUnit:'litres',scale:4});
  plan.edges=(await inspectComposition(plan.resources)).edges;
  const result=await composeMechanics(project,plan);
  assert.equal(result.status,'planned');
  assert.equal(routeOutputs(result,'turn',[{litres:4}])[0].value,16);
  assert.deepEqual(routeOutputs(result,'turn',[{litres:4}],['traffic-queues']),[]);
  plan.edges[0].conversion='multiply by 9';
  await assert.rejects(composeMechanics(project,plan),{code:'CONFLICT'});
});

test('pure functions may change the return value without mutating host state',async ()=>{
  const preview=async({initial,actions})=>({steps:actions.map(action=>({action,before:initial,after:initial,value:action.args[0]*2}))});
  const pair=await compareChoices(preview,{},[[{args:[2]}],[{args:[3]}]]);
  assert.equal(pair.changed,true);
  assert.equal(pair.stateChanged,false);
  assert.equal(pair.valueChanged,true);
});

test('same-route feedback reaches a new project before engine selection, with device and privacy boundaries', async t=>{
  const dir=workspace(t);
  const env={GA_LESSON_WORKSPACE:dir};
  const root=path.join(dir,'one'), second=path.join(dir,'two');
  const manifest={id:'one',version:'1.0.0',engine:'3d',entry:'game/index.html',genre:{en:'pour'}};
  mkdirSync(path.join(root,'game'),{recursive:true});
  mkdirSync(second);
  writeFileSync(path.join(root,'ga.json'),JSON.stringify(manifest));
  writeFileSync(path.join(second,'ga.json'),JSON.stringify({id:'two',version:'0.1.0'}));
  function observe(result) {
    writeFileSync(path.join(root,manifest.entry),result);
    return {schemaVersion:1,platform:'desktop',scenario:'preview',result,
      buildDigest:playableIdentity(root,manifest).digest,runtimeDigest:runtimeDigest(manifest),
      initial:{state:{water:4}},events:[{key:'1',expect:'private-text'}],
      stateChanges:[{phase:'step-1',state:{water:2}}],
      errors:result==='FAIL'?['expected exact visible text private-text']:[]};
  }
  const first=observe('FAIL');
  assert.equal((await learnFromReplay(root,first,{})).status,'isolated');
  assert.equal((await learnFromReplay(root,first,env)).status,'baseline');
  const secondRun=observe('PASS');
  await assert.rejects(learnFromReplay(root,first,env),/Stale/);
  assert.equal((await learnFromReplay(root,secondRun,env)).status,'recorded');
  const lookup=async(request,overrides={})=>retrieveLessons(projectContext(second,request,{env:{...env,...overrides}}).context);
  const lessons=await lookup('desktop pour');
  assert.equal(lessons.length,1);
  assert.ok(!JSON.stringify(lessons).includes('private-text'));
  assert.deepEqual(await lookup('mobile pour'),[]);
  assert.deepEqual(await lookup('desktop jump'),[]);
  assert.deepEqual(await lookup('desktop pour',{GA_LESSONS_DISABLED:'1'}),[]);
});

test('a regression does not promote the source or recommend repeating its change',async ()=>{
  const {creationLines}=await import('../lib/flow/next.mjs');
  const {score}=await import('../lib/discovery/rank.mjs');
  const row={...sample('lesson'),outcome:'regressed',advisable:false};
  const candidate={...row.origins[0],matched:[],compatibility:'compatible'};
  assert.deepEqual(score(candidate,{},null,[row],candidate.catalogRevision).lessons,[]);
  const lines=creationLines({current:{id:'create'},discovery:{candidates:[]},lessons:[row]});
  assert.match(lines.join(' '),/Regression/);
  assert.ok(!lines.join(' ').includes(row.fix));
});
