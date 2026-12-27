import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,symlinkSync} from 'node:fs';
import {trialAdvice} from '../lib/feedback/trial-advice.mjs';
import {saveTrial,recordOutcome} from '../lib/flow/budget.mjs';
import {playableIdentity} from '../lib/blind.mjs';
import {sha256} from '../lib/reuse-files.mjs';

function setup(t) {
  const root=mkdtempSync(path.join(os.tmpdir(),'ga-trial-advice-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(path.join(root,'game'));mkdirSync(path.join(root,'production'));
  const write=(name,data)=>writeFileSync(path.join(root,name),typeof data==='string'?data:JSON.stringify(data));
  const read=name=>JSON.parse(readFileSync(path.join(root,name),'utf8'));
  const manifest={id:'trial',version:'1',entry:'game/index.html'};
  write('game/index.html','<html>private SOURCE_BODY</html>');write('ga.json',manifest);
  write('production/flow.json',{request:'做手机月球生存游戏，自己试玩改进。'});
  const buildDigest=playableIdentity(root,manifest).digest,deadline=Date.now()+300000;
  const env={GA_DEADLINE_MS:String(deadline)};
  const trial={buildDigest,deadline,startedAt:new Date().toISOString(),policies:{
    idle:{requested:1,completed:1,wins:0,unfinished:1},
    random:{requested:4,completed:4,wins:1,unfinished:1},
    informed:{requested:4,completed:4,wins:1,unfinished:2}
  },failure:{rank:3,policy:'informed',seed:1001,status:'playing',steps:2,tail:['private-action','wait']}};
  const replay={version:1,mode:'browser',buildDigest,policy:'informed',seed:1001,status:'playing',actions:['private-action','wait']};
  const save=()=>saveTrial(root,trial,replay);
  save();
  const evidence=()=>({buildDigest,replayFile:trial.replayFile,failure:trial.failure,
    winRates:{idle:0,random:0.25,informed:0.25}});
  return {root,env,trial,replay,write,read,save,evidence};
}

test('A same-build recorded unfinished policy produces a concrete replay action with byte evidence',t=>{
  const f=setup(t),advice=trialAdvice(f.root,f.env);
  assert.equal(advice.length,1);
  assert.match(advice[0].summary,/知情策略已完成 4\/4 次，其中 1 次胜利、2 次/);
  assert.match(advice[0].summary,/种子 1001.*playing.*2 步/);
  assert.match(advice[0].summary,/等待与进度/);
  assert.match(advice[0].summary,/不足以判断关卡无解/);
  assert.match(advice[0].summary,/ga replay/);
  assert.doesNotMatch(JSON.stringify(advice),/private-action|SOURCE_BODY/);
  assert.equal(advice[0].evidence.length,2);
  for(const ref of advice[0].evidence) assert.equal(sha256(readFileSync(path.join(f.root,ref.path))),ref.sha256);
});

test('Only observed completed episodes count when the next seed was interrupted',t=>{
  const f=setup(t);
  Object.assign(f.trial.policies.informed,{requested:12,completed:3,wins:1,unfinished:2,activeSeed:1003});
  f.save();
  const advice=trialAdvice(f.root,f.env);
  assert.equal(advice.length,1);
  assert.match(advice[0].summary,/3\/12/);
  assert.doesNotMatch(advice[0].summary,/1003|12 次失败|0%|验收失败/);
});

test('Informed loss and an idle winning replay receive distinct, limited next actions',t=>{
  for(const [policy,status,rank,pattern] of [
    ['informed','lost',2,/策略决策.*合法成功路线/],
    ['idle','won',1,/无操作或盲选捷径/],
    ['random','won',1,/无操作或盲选捷径/]
  ]) {
    const f=setup(t);
    f.trial.failure={...f.trial.failure,policy,status,rank};
    f.replay.policy=policy;f.replay.status=status;
    if(policy==='idle') Object.assign(f.trial.policies.idle,{wins:1,unfinished:0});
    f.save();
    assert.match(trialAdvice(f.root,f.env)[0].summary,pattern);
  }
});

test('The real budget writer supplies a bound stagnation warning without changing gate status',t=>{
  const f=setup(t),protocol=sha256('real-protocol');
  for(let n=0;n<3;n++) recordOutcome(f.root,protocol,[0.35,0.1,0,0,0],f.env,f.evidence());
  const advice=trialAdvice(f.root,f.env);
  assert.match(advice[0].summary,/连续 2 次未改善/);
  assert.equal(advice[0].evidence.length,3);
  const otherDeadline={GA_DEADLINE_MS:String(Number(f.env.GA_DEADLINE_MS)+1000)};
  assert.doesNotMatch(trialAdvice(f.root,otherDeadline)[0].summary,/连续/);
  const budget=f.read('qa/sessions/creation-budget.json');
  budget.latestEvidence.buildDigest='sha256:'+sha256('older-build');
  f.write('qa/sessions/creation-budget.json',budget);
  assert.doesNotMatch(trialAdvice(f.root,f.env)[0].summary,/连续/);
});

test('Wrong build, disabled, untested and incomplete records never become advice',t=>{
  for(const variant of ['build','disabled','unmeasured','missing-replay','bad-tail','bad-counts','bad-seed','bad-source']) {
    const f=setup(t);
    if(variant==='build') f.write('game/index.html','<html>new build</html>');
    if(variant==='disabled') { assert.deepEqual(trialAdvice(f.root,{...f.env,GA_LESSONS_DISABLED:'1'}),[]);continue; }
    if(variant==='unmeasured') Object.assign(f.trial.policies.informed,{completed:0,wins:0,unfinished:0,activeSeed:1000});
    if(variant==='missing-replay') f.trial.replayFile='qa/sessions/creation-replay-00000000-0000-0000-0000-000000000000.json';
    if(variant==='bad-tail') f.trial.failure.tail=['unrecorded-action'];
    if(variant==='bad-counts') f.trial.policies.informed.wins=100;
    if(variant==='bad-seed') f.trial.failure.seed=5;
    if(variant==='bad-source') f.write(f.trial.replayFile,{...f.replay,buildDigest:'sha256:'+sha256('foreign')});
    f.write('qa/sessions/creation-trial.json',f.trial);
    assert.deepEqual(trialAdvice(f.root,f.env),[],variant);
  }
});

test('A replay cannot escape through an arbitrary path or symlink',t=>{
  const f=setup(t),outside=path.join(f.root,'elsewhere.json');
  writeFileSync(outside,JSON.stringify(f.replay));
  f.trial.replayFile='elsewhere.json';f.write('qa/sessions/creation-trial.json',f.trial);
  assert.deepEqual(trialAdvice(f.root,f.env),[]);
  const alias='qa/sessions/creation-replay-00000000-0000-0000-0000-000000000000.json';
  symlinkSync(outside,path.join(f.root,alias));
  f.trial.replayFile=alias;f.write('qa/sessions/creation-trial.json',f.trial);
  assert.deepEqual(trialAdvice(f.root,f.env),[]);
});

test('Production browser outcome checkpoints are consumed without constructing substitute trial data',async t=>{
  const {fixture}=await import('./fixtures/bound-campaign/package.mjs');
  const {outcome}=await import('../../evaluation/suites.mjs');
  const {openBrowser,serve}=await import('../../core/runtime.mjs');
  const root=mkdtempSync(path.join(os.tmpdir(),'ga-trial-advice-browser-'));
  const previous=process.env.GA_DEADLINE_MS;
  process.env.GA_DEADLINE_MS=String(Date.now()+300000);
  let browser,server;
  try {
    const pkg=await fixture({root});
    pkg.playtest={...pkg.playtest,maxSteps:2,episodes:2,randomEpisodes:2,idleEpisodes:1};
    browser=await openBrowser();server=await serve(root);
    const result=await outcome({pkg,browser,base:server.base,thresholds:pkg.thresholds});
    assert.equal(result.status,'FAIL');
    const advice=trialAdvice(root,process.env);
    assert.equal(advice.length,1);
    assert.match(advice[0].summary,/informed policy completed 2\/2/);
    assert.match(advice[0].summary,/still playing|was playing/);
    assert.match(advice[0].summary,/cannot establish.*unwinnable/);
    const trial=JSON.parse(readFileSync(path.join(root,'qa/sessions/creation-trial.json')));
    assert.equal(advice[0].evidence[1].path,trial.replayFile);
  } finally {
    await browser?.close();await server?.close();
    if(previous===undefined) delete process.env.GA_DEADLINE_MS;else process.env.GA_DEADLINE_MS=previous;
    rmSync(root,{recursive:true,force:true});
  }
});
