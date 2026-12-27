import test from 'node:test';
import assert from 'node:assert/strict';
import {loadReuseCatalog} from '../lib/reuse.mjs';
import {discoverCapabilities} from '../lib/discovery/index.mjs';
import {automaticReplay,recordLessonExposure,selectLesson} from '../lib/automatic.mjs';

test('Mechanism transfer across languages, with negative controls',async()=>{
  const catalog=await loadReuseCatalog(undefined,{offline:true,env:{}});
  for (const [request,id] of [
    ['调度泊位，处理排队积压的船只','traffic-queues'],
    ['Schedule dock capacity to serve ships waiting in a queue before a storm','traffic-queues'],
    ['容器之间转移液体，让总量守恒','garden-transfer'],
    ['Transfer molten metal between containers while conserving volume','garden-transfer'],
    ['选择颜料分配给画布，观察颜色之间的混合效果'],
    ['Allocate limited pigments between two blank canvases and watch shades blend'],
    ['手势画出蝴蝶振翅的轨迹'],
    ['Reproduce the trajectory of a butterfly using a stylus']
  ]) {
    const result=await discoverCapabilities(request,{catalog});
    assert.equal(result.candidates[0]?.id,id,request);
  }
});

test('No ambient project or disabled learning cannot write observations',async()=>{
  assert.equal((await automaticReplay('.','shots',{})).status,'isolated');
  assert.equal((await automaticReplay('.','shots',{GA_LESSONS_DISABLED:'1'})).status,'disabled');
});

import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {projectContext} from '../lib/flow/context.mjs';
import {retrieveLessons} from '../lib/feedback/index.mjs';

test('No authored route: detect blocked mobile target without action or gameplay credit',async t=>{
  const workspace=mkdtempSync(path.join(os.tmpdir(),'ga-auto-'));
  t.after(()=>rmSync(workspace,{recursive:true,force:true}));
  const root=path.join(workspace,'app'), env={GA_LESSON_WORKSPACE:workspace};
  for(const dir of ['production','game']) mkdirSync(path.join(root,dir),{recursive:true});
  const put=(file,data)=>writeFileSync(path.join(root,file),data);
  put('production/flow.json','{"request":"mobile"}');
  put('ga.json',JSON.stringify({id:'demo',version:'1',entry:'game/index.html',platforms:['phone']}));
  const html='<button id="private-name">Internal copy</button>';
  put('game/index.html',html+'<div style="position:fixed;inset:0"></div>');
  const first=await automaticReplay(root,'shots',env);
  assert.equal(first.result,'FAIL',JSON.stringify(first));
  assert.equal((await automaticReplay(root,'validate',env)).cached,true);
  put('game/index.html',html);
  const second=await automaticReplay(root,'next',env);
  assert.equal(second.status,'recorded',JSON.stringify(second));
  assert.equal(second.dimensions.mechanics,'unknown');
  assert.deepEqual(await retrieveLessons({workspace,platform:'phone'}),[]);
  const lessons=await retrieveLessons({workspace,platform:'phone',interactions:['blocked-target']});
  assert.equal(lessons.length,1);
  assert.doesNotMatch(JSON.stringify(lessons),/Internal copy|private-name/);
  assert.deepEqual(await retrieveLessons({workspace,platform:'desktop',interactions:['blocked-target']}),[]);
  assert.equal(second.adoption,undefined);

  const target=path.join(workspace,'second');
  for(const dir of ['production','game']) mkdirSync(path.join(target,dir),{recursive:true});
  const update=body=>writeFileSync(path.join(target,'game/index.html'),body);
  writeFileSync(path.join(target,'production/flow.json'),'{"request":"mobile"}');
  const button='<button id="dock">Dock</button>';
  update(button+'<div style="position:fixed;inset:0"></div>');
  const manifestFile=path.join(target,'ga.json');
  const manifest={id:'other',version:'1',entry:'game/index.html',platforms:['phone']};
  writeFileSync(manifestFile,JSON.stringify(manifest));
  const fail=await automaticReplay(target,'shots',env);
  assert.equal(fail.result,'FAIL',JSON.stringify(fail));
  const id=lessons[0].lessonId;
  assert.equal((await selectLesson(target,id,env)).status,'not-shown');
  assert.equal((await recordLessonExposure(target,lessons,env))[0].status,'shown');
  assert.equal((await selectLesson(target,id,{...env,GA_LESSONS_DISABLED:'1'})).status,'unavailable');
  writeFileSync(manifestFile,JSON.stringify({...manifest,play:{steps:[{click:'#different'}]}}));
  assert.equal((await selectLesson(target,id,env)).status,'unavailable');
  writeFileSync(manifestFile,JSON.stringify(manifest));
  assert.equal((await selectLesson(target,id,env)).status,'selected');
  update(button);
  assert.equal((await selectLesson(target,id,env)).status,'unavailable');
  const fixed=await automaticReplay(target,'next',env);
  assert.equal(fixed.adoption?.status,'replayed-improvement',JSON.stringify(fixed));
  assert.equal(fixed.adoption.scope,'hit-test-only');
  assert.equal(fixed.adoption.causality,'unverified');
  assert.equal(fixed.adoption.baseline,fail.traceId);
  assert.equal(fixed.adoption.lessonId,id);
  update(button+'<div style="position:fixed;inset:0"></div>');
  const regression=await automaticReplay(target,'next',env);
  assert.equal(regression.result,'FAIL');
  assert.equal(regression.adoption,undefined);
  const counter=await retrieveLessons(projectContext(target,'mobile',{env}).context);
  assert.deepEqual(counter.map(row=>row.outcome),['regressed']);
  assert.equal((await selectLesson(target,id,env)).status,'unavailable');
});

import {learnFromReplay} from '../lib/learning.mjs';
import {playableIdentity} from '../lib/blind.mjs';
import {runtimeDigest} from '../lib/preview-runtime.mjs';

test('New telemetry permits only matched activation advice, rejects a changed route',async t=>{
  const workspace=mkdtempSync(path.join(os.tmpdir(),'ga-activation-'));
  t.after(()=>rmSync(workspace,{recursive:true,force:true}));
  const root=path.join(workspace,'app'), env={GA_LESSON_WORKSPACE:workspace};
  mkdirSync(path.join(root,'game'),{recursive:true});
  const manifest={id:'test',version:'1',entry:'game/index.html'};
  writeFileSync(path.join(root,'ga.json'),JSON.stringify(manifest));
  async function replay(revision,ok,selector) {
    writeFileSync(path.join(root,manifest.entry),revision);
    const event={click:'#'+selector,expect:'Done'};
    return learnFromReplay(root,{schemaVersion:1,platform:'phone',scenario:'play',
      runtimeDigest:runtimeDigest(manifest),buildDigest:playableIdentity(root,manifest).digest,
      result:ok?'PASS':'FAIL',errors:ok?[]:['element was detached'],
      opening:{actions:{controls:[{id:selector,status:'available'}]}},
      initial:{viewport:{width:390,height:844},route:{steps:[event]},...(ok?{state:{count:0}}:{})},
      events:ok?[event]:[],stateChanges:[{phase:ok?'step-0':'failure'}]},env);
  }
  assert.equal((await replay('1',false,'a')).status,'baseline');
  assert.equal((await replay('2',true,'b')).status,'not-comparable');
  assert.equal((await replay('3',false,'a')).status,'not-comparable');
  const fix=await replay('4',true,'a');
  assert.equal(fix.status,'recorded');
  assert.equal(fix.dimensions.mechanics,'unknown');
  const [row]=await retrieveLessons({workspace,platform:'phone',interactions:['unstable-target']});
  assert.equal(row.transition.scope,'control-activation-only');
  assert.equal(row.context.interaction,'unstable-target');
  const target=path.join(workspace,'port');
  mkdirSync(target);
  writeFileSync(path.join(target,'ga.json'),'{"id":"port","version":"1"}');
  const query=(request,envOverride=env)=>retrieveLessons(projectContext(target,request,{env:envOverride}).context);
  for(const request of ['手机调度泊位，处理排队积压的船只','Mobile: Schedule dock capacity to serve ships waiting in a queue before a storm']) {
    assert.equal((await query(request)).length,1);
    assert.deepEqual(await query(request,{}),[]);
  }
  for(const request of ['手机月球基地分配电力','Mobile: tap a button behind an overlay','手机手势描线','desktop click dynamically refreshed buttons'])
    assert.deepEqual(await query(request),[]);
});
