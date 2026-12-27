import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, symlink, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { sample } from '../../contracts/r2/fixtures.mjs';
import { evaluateInheritance, recordImprovement, retrieveLessons } from '../lib/feedback/index.mjs';
import { buildFeedback } from '../../../gamehub/feedback/index.mjs';
import { catalogFeedback, feedbackHTML } from '../../../gamehub/reuse-feedback.mjs';

function pair() {
  const variant=sample('play-trace'), composition=sample('composition');
  const [a,b]=composition.nodes;
  variant.composition=composition;
  variant.switches={[b.id]:true};
  Object.assign(variant.steps[0],{calls:[a.id,b.id],ports:[
    {node:0,output:'litres',value:4,phase:'turn'},{node:1,input:'arrivals',value:16,phase:'turn'}],
    after:{jars:[2,4,0],queue:6},nextAvailable:[]});
  const control=structuredClone(variant);
  control.switches[b.id]=false;
  Object.assign(control.steps[0],{calls:[a.id],ports:[],after:{jars:[2,4,0],queue:0},nextAvailable:['2→3']});
  variant.original=structuredClone(control);
  variant.restored=structuredClone(variant);
  return {control,variant};
}
test('C60–63 executed edge, exact source, isolated restoration and counterexamples',()=>{
  const {control,variant}=pair();
  assert.equal(evaluateInheritance(control,variant).level,4);
  for(const edit of [
    v=>v.steps[0].ports.reverse(),v=>v.steps[0].ports[1].value++,
    v=>v.composition.status='planned',v=>v.original=null,v=>v.restored.errors.push('crash'),
    v=>v.switches.second=true,v=>v.restored.steps[0].after.queue++,
    v=>v.composition.nodes[1].derivedDigest='a'.repeat(64)
  ]) {
    const v=structuredClone(variant);edit(v);
    assert(evaluateInheritance(control,v).level<4);
  }
  Object.assign(variant.composition.nodes[1],{adopted:true,copied:true});
  assert.equal(evaluateInheritance(control,variant).credits[1].activeAdoption,false);
  variant.composition.nodes[1].source.entry='../escape';
  assert.throws(()=>evaluateInheritance(control,variant),{code:'UNSAFE_PATH'});
  const {court}=sample('baseline');
  assert.equal(court.control.length,14);
  const runs=[court.control,court.variant].map(row=>({...sample('play-trace'),steps:row.map((hash,i)=>({
    action:String(i),before:{},after:{hash},visible:[],calls:[],available:[]}))}));
  assert.equal(evaluateInheritance(...runs).level,0);
  assert.deepEqual(court.control,court.variant);
});

async function workspace(t) {
  const dir=path.resolve('.ga-tmp/r2/C');
  await mkdir(dir,{recursive:true});
  const root=await mkdtemp(path.join(dir,'test-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  return root;
}
test('C58 C64–67 route control, local indexing, exact vs context, conflict and expiry',async t=>{
  const root=await workspace(t);
  const before=sample('play-trace'),after=structuredClone(before);
  before.result='FAIL';
  after.result='PASS';
  after.run.buildDigest='a'.repeat(64);
  const origin=sample('composition').nodes[1];
  const query={workspace:root,platform:'desktop',caseId:'rush',tags:['queues'],origins:[origin]};
  after.context={...query,problem:'hidden cost',fix:'show queue'};
  assert.equal((await recordImprovement(before,after)).dimensions.interaction,'improved');
  await recordImprovement(before,after);
  await writeFile(path.join(root,'.ga-workspace/lessons','f'.repeat(64)+'.json'),'{');
  assert.deepEqual((await retrieveLessons(query)).map(x=>x.match),['exact']);
  assert.deepEqual(await retrieveLessons({...query,enabled:false}),[]);
  assert.deepEqual(await retrieveLessons({...query,tags:[]}),[]);
  const wrong=structuredClone(origin);wrong.source.revision='b'.repeat(64);
  const [generic]=await retrieveLessons({...query,caseId:'another',origins:[wrong]});
  assert.equal(generic.match,'context');
  assert.deepEqual(generic.origins,[]);
  const sideA=structuredClone(before),sideB=structuredClone(after);
  sideA.result='PASS';sideB.result='FAIL';
  sideA.run.caseId=sideB.run.caseId='side';
  after.sideRoutes=[{before:sideA,after:sideB}];
  assert.deepEqual((await recordImprovement(before,after)).regressions,['side / interaction']);
  assert.deepEqual((await retrieveLessons(query)).map(x=>x.outcome),['regressed']);
  after.context.expiresAt='2001-01-01T00:00:00Z';
  after.context.problem='expired';
  await recordImprovement(before,after);
  assert.equal((await retrieveLessons(query)).length,1);
  after.run.platform='phone';
  assert.equal((await recordImprovement(before,after)).code,'NOT_COMPARABLE');
  const other=await workspace(t);
  await symlink(root,path.join(other,'.ga-workspace'));
  await assert.rejects(retrieveLessons({...query,workspace:other}),{code:'UNSAFE_PATH'});
});

test('C68 local lineage with no R2 data in shared snapshot',async()=>{
  const data=await buildFeedback({interventions:[pair()]});
  assert(feedbackHTML(data).includes(sample('composition').nodes[1].source.fileDigest));
  assert(feedbackHTML(data).includes('L4'));
  const result=catalogFeedback({...data,request:'private',lessons:[{problem:'private'}],trace:'private',
    experiences:[{schemaVersion:2,scope:'shared',problem:'private'}]});
  assert(!JSON.stringify(result).includes('private'));
  assert(!result.inheritance);
});

test('C61 replacement needs a matching interface and cannot turn cosmetic changes into mechanics',()=>{
  const {control,variant}=pair();
  control.switches['traffic-queues']='replacement';
  assert.equal(evaluateInheritance(control,variant).level,2);
  control.interfaceDigest=variant.interfaceDigest=variant.restored.interfaceDigest='d'.repeat(64);
  assert.equal(evaluateInheritance(control,variant).level,4);
  control.steps[0].after=structuredClone(variant.steps[0].after);
  control.steps[0].nextAvailable=[];
  control.effects={visual:'no highlights'};
  variant.effects=variant.restored.effects={visual:'highlights'};
  const report=evaluateInheritance(control,variant);
  assert.equal(report.level,3);
  assert.equal(report.dimensions.mechanics,'no-effect');
  assert.equal(report.dimensions.visual,'observed');
});
