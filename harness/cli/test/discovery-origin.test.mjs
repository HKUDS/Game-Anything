import assert from 'node:assert/strict';
import {test} from 'node:test';
import {discoverCapabilities} from '../lib/discovery/index.mjs';
import {forbidsQuiz,quizConflict} from '../lib/discovery/intent.mjs';
import {searchReuse,loadReuseCatalog} from '../lib/reuse.mjs';

test('find a whole work by reviewed file provenance without giving it execution credit',async()=>{
  const base=await loadReuseCatalog(undefined,{offline:true,env:{}});
  const mod=base.index.modules.find(x=>x.id==='traffic-queues');
  const file={path:mod.sources[0].path.replace(/^games\/traffic\//,''),sha256:mod.sources[0].sha256};
  const starter={id:mod.game,archive:{url:'traffic.zip'},labels:{},description:'',source:{buildDigest:'sha256:'+'5'.repeat(64)},fileMap:{rules:[file]}};
  const catalog={index:{version:1,modules:[mod],starters:[starter]}};
  const q='Schedule limited capacity to serve a waiting queue before a storm.';
  const run=async()=> (await discoverCapabilities(q,{catalog})).candidates;
  const [item,whole]=await run();
  assert.equal(item.id,mod.id);
  assert.equal(whole.kind,'game');
  assert.deepEqual(whole.ranking.mechanism.rule.origin.paths,[file.path]);
  assert.ok(whole.ranking.mechanism.gaps.some(g=>g.includes('unverified')));
  assert.ok(searchReuse(catalog,q).some(c=>c.kind==='starter'));
  for(const change of [{sha256:'0'.repeat(64)},{path:'game/copy.js'}]) {
    starter.fileMap.rules=[{...file,...change}];
    assert.deepEqual((await run()).map(x=>x.id),[mod.id]);
    assert.ok(!searchReuse(catalog,q).some(c=>c.kind==='starter'));
  }
});

test('block only an explicit conflict on a complete grading route',()=>{
  for(const text of ['玩法设计（避免纯 ABCD 选择题）','不要只做刷题','Make a shop simulator, not a multiple-choice quiz.']) {
    assert.equal(forbidsQuiz(text),true,text);
    assert.ok(quizConflict(text,{status:'quiz-only',scope:'complete'}));
    for(const status of ['unknown','requested-quiz','decision-observed','quiz-only'])
      assert.ok(!quizConflict(text,{status,scope:'sample'}));
  }
  for(const text of ['做一个选择题游戏','Make a quiz','让学生学语法','Vocabulary: no quiz'])
    assert.ok(!forbidsQuiz(text),text);
});

import {createStart} from '../lib/discovery/start-runtime.mjs';
import {reusableReplay} from '../lib/flow/context.mjs';

test('unavailable openings never suppress a fresh observation of the same build',()=>{
  const common={runtime:'digest',agency:{status:'unknown'}};
  for(const result of ['NOT_RUN',undefined]) assert.ok(!reusableReplay({...common,result}));
  for(const result of ['PASS','FAIL']) assert.ok(reusableReplay({...common,result}));
});

test('an upstream intervention preserves the independent downstream function and its default',()=>{
  const calls=[];
  const plan={switches:['a','b'],nodes:[{id:'a'},{id:'b'}],
    edges:[{senderIndex:0,receiverIndex:1,output:'jobs',input:'rate',arg:0,factor:600}]};
  const runtime=createStart(plan,[
    {api:{run:()=>4},adapter:{initial:{},available:()=>['a'],method:'run',args:()=>[],settle:(s,a,n)=>({outputs:{jobs:n}})}},
    {api:{run:n=>{calls.push(n);return 9}},adapter:{initial:{backlog:0},method:'run',args:()=>[1800],settle:(s,a,n)=>({patch:{backlog:n}})}}
  ]);
  const step=enabled=>runtime.step(runtime.initial,'a',{a:enabled});
  const on=step(true),off=step(false);
  assert.deepEqual(off.calls,['b']);
  assert.equal(off.after.backlog,on.after.backlog);
  assert.deepEqual(off.ports,[]);
  assert.deepEqual(step(true),on);
  assert.deepEqual(calls,[2400,1800,2400]);
});

import {retryAgency} from '../lib/automatic.mjs';

test('an opening PASS with no observed decision cannot suppress checking an explicit constraint',()=>{
  const summary={stage:'serve',result:'PASS',agency:{status:'unknown'}};
  const request='避免纯 ABCD 选择题';
  assert.ok(retryAgency(summary,'verify',request));
  assert.ok(!retryAgency(summary,'next',request));
  assert.ok(!retryAgency({...summary,stage:'verify'},'verify',request));
  assert.ok(!retryAgency({...summary,result:'FAIL'},'verify',request));
  assert.ok(!retryAgency(summary,'verify','做一个答题游戏'));
});
