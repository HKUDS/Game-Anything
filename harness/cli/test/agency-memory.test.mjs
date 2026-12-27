import {projectKey} from '../lib/creation/workspace.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,readdirSync,rmSync,symlinkSync} from 'node:fs';
import {sha256} from '../lib/reuse-files.mjs';
import {recordAgency,agencyAdvice} from '../lib/feedback/agency-memory.mjs';

const request='做手机便利店经营游戏，让操作改变库存，不要纯答题。';
const digest=x=>sha256(String(x));
const wrap=data=>JSON.stringify({data,checksum:digest(JSON.stringify(data))});

function setup(t) {
  const workspace=mkdtempSync(path.join(os.tmpdir(),'ga-agency-memory-'));
  t.after(()=>rmSync(workspace,{recursive:true,force:true}));
  const env={GA_LESSON_WORKSPACE:workspace};
  mkdirSync(path.join(workspace,'.ga-workspace'));
  function project(name,words=request,platforms=['phone']) {
    const root=path.join(workspace,name);
    mkdirSync(path.join(root,'production'),{recursive:true});
    writeFileSync(path.join(root,'production/flow.json'),JSON.stringify({request:words}));
    writeFileSync(path.join(root,'ga.json'),JSON.stringify({id:name,platforms}));
    const dir=path.join(workspace,'.ga-workspace',projectKey(root));
    mkdirSync(dir);
    return {root,dir};
  }
  const original=project('original');
  const summary=(status,build,statusOptions={})=>({
    requestHash:digest(request),build:'sha256:'+digest(build),runtime:digest('same-runtime'),
    platform:'phone',result:'PASS',agency:{status,scope:'complete',evidence:[digest(build)],...statusOptions}
  });
  function pair(build,where=original) {
    const s=summary('decision-observed',build);
    const raw={build:s.build,platform:s.platform,paths:[{private:'SOURCE_TEXT_ONLY'},{}]};
    const bytes=JSON.stringify(raw),name='paired-'+digest(bytes)+'.json';
    writeFileSync(path.join(where.dir,name),bytes);
    s.agency.record=name;
    return s;
  }
  function repaired() {
    assert.equal(recordAgency(original.root,original.dir,summary('quiz-only','old'),env).status,'baseline');
    const result=recordAgency(original.root,original.dir,pair('new'),env);
    assert.equal(result.status,'recorded');
    return result;
  }
  return {workspace,env,...original,project,summary,pair,repaired};
}

test('A verified complete quiz-to-decision transition becomes scoped advice for an independent project',t=>{
  const f=setup(t),result=f.repaired();
  const next=f.project('next','做手机采矿游戏，不要纯答题，要让玩家决策改变资源。');
  const advice=agencyAdvice(next.root,f.env);
  assert.equal(advice.length,1);
  assert.match(advice[0].summary,/单例/);
  assert.match(advice[0].summary,/因果.*待验证/);
  assert.deepEqual(advice[0].evidence,[result.evidence]);
  for(const ref of advice[0].evidence) {
    const bytes=readFileSync(path.join(f.workspace,ref.path));
    assert.equal(digest(bytes),ref.sha256);
  }
  const memoryFiles=readdirSync(f.dir).filter(n=>n.startsWith('agency-'));
  const text=memoryFiles.map(n=>readFileSync(path.join(f.dir,n),'utf8')).join('')+JSON.stringify(advice);
  assert.doesNotMatch(text,/SOURCE_TEXT_ONLY|便利店|采矿|original|库存/);
  assert.deepEqual(agencyAdvice(f.root,f.env),[]);
});

test('Partial grading, unknown outcomes and an unchanged build cannot create transferable advice',t=>{
  for(const [label,initial,final] of [
    ['partial', ['quiz-only','old',{scope:'sample'}], 'new'],
    ['unknown',['unknown','old'], 'new'],
    ['unchanged',['quiz-only','new'],'new']
  ]) {
    const f=setup(t);
    recordAgency(f.root,f.dir,f.summary(...initial),f.env);
    recordAgency(f.root,f.dir,f.pair(final),f.env);
    const next=f.project(label);
    assert.deepEqual(agencyAdvice(next.root,f.env),[],label);
  }
});

test('Changed demand, platform, runtime and failed execution remain incomparable',t=>{
  for(const change of [
    {requestHash:digest('unrelated request')},
    {platform:'desktop'},
    {runtime:digest('changed-runtime')},
    {result:'FAIL'}
  ]) {
    const f=setup(t);
    recordAgency(f.root,f.dir,f.summary('quiz-only','old'),f.env);
    const s={...f.pair('new'),...change};
    recordAgency(f.root,f.dir,s,f.env);
    assert.deepEqual(agencyAdvice(f.project('next').root,f.env),[]);
  }
});

test('Decision claims require an intact source record bound to the build and platform',t=>{
  for(const variant of ['missing','tampered','other-build','other-platform']) {
    const f=setup(t);
    recordAgency(f.root,f.dir,f.summary('quiz-only','old'),f.env);
    const s=f.pair('new');
    if(variant==='missing') delete s.agency.record;
    if(variant==='tampered') writeFileSync(path.join(f.dir,s.agency.record),'{}');
    if(variant==='other-build') s.build='sha256:'+digest('unobserved-build');
    if(variant==='other-platform') s.platform='desktop';
    recordAgency(f.root,f.dir,s,f.env);
    assert.deepEqual(agencyAdvice(f.project('next').root,f.env),[],variant);
  }
});

test('Advice requires an explicit quiz prohibition and a matching unambiguous platform',t=>{
  const f=setup(t);f.repaired();
  for(const [name,words,platforms] of [
    ['quiz','做手机选择题游戏',['phone']],
    ['unspecified','做手机经营游戏',['phone']],
    ['desktop','做电脑经营游戏，不要纯答题',['desktop']],
    ['contradiction','做手机经营游戏，不要纯答题',['desktop']],
    ['ambiguous','做经营游戏，不要纯答题',['phone','desktop']]
  ]) assert.deepEqual(agencyAdvice(f.project(name,words,platforms).root,f.env),[],name);
  const english=f.project('english','Create a mobile shop game. Do not make it a pure quiz. Let choices change stock.');
  const advice=agencyAdvice(english.root,f.env);
  assert.equal(advice.length,1);
  assert.match(advice[0].summary,/one observed case/);
});

test('The disabled setting and an unrelated author workspace never expose or write lessons',t=>{
  const f=setup(t);f.repaired();
  const next=f.project('next'),disabled={...f.env,GA_LESSONS_DISABLED:'1'};
  assert.deepEqual(agencyAdvice(next.root,disabled),[]);
  const before=readdirSync(next.dir);
  recordAgency(next.root,next.dir,f.summary('quiz-only','x'),disabled);
  assert.deepEqual(readdirSync(next.dir),before);
  assert.deepEqual(agencyAdvice(next.root,{}),[]);
  const separate=path.join(f.workspace,'other-author');mkdirSync(separate);
  assert.deepEqual(agencyAdvice(next.root,{GA_LESSON_WORKSPACE:separate}),[]);
});

test('Duplicate observations reuse the original pair and expiry',t=>{
  const f=setup(t),first=f.repaired();
  const original=readFileSync(path.join(f.workspace,first.evidence.path),'utf8');
  recordAgency(f.root,f.dir,f.summary('quiz-only','old'),f.env);
  const second=recordAgency(f.root,f.dir,f.pair('new'),f.env);
  assert.deepEqual(second,first);
  assert.equal(readFileSync(path.join(f.workspace,first.evidence.path),'utf8'),original);
  assert.equal(readdirSync(path.join(f.workspace,'.ga-workspace')).filter(n=>n.startsWith('agency-lesson-')).length,1);
});

test('Expired, tampered or missing observation evidence suppresses advice',t=>{
  for(const variant of ['expired','tampered-lesson','tampered-observation','tampered-source']) {
    const f=setup(t),first=f.repaired(),file=path.join(f.workspace,first.evidence.path);
    const wrapper=JSON.parse(readFileSync(file));
    if(variant==='expired') { wrapper.data.expiresAt='2000-01-01T00:00:00.000Z';writeFileSync(file,wrap(wrapper.data)); }
    if(variant==='tampered-lesson') { wrapper.data.platform='desktop';writeFileSync(file,JSON.stringify(wrapper)); }
    if(variant==='tampered-observation') writeFileSync(path.join(f.workspace,wrapper.data.pair.before.path),'{}');
    if(variant==='tampered-source') {
      const after=JSON.parse(readFileSync(path.join(f.workspace,wrapper.data.pair.after.path))).data;
      writeFileSync(path.join(f.dir,after.record.path),'{}');
    }
    assert.deepEqual(agencyAdvice(f.project('next').root,f.env),[],variant);
  }
});

test('A foreign destination or symlink cannot redirect local records',t=>{
  const f=setup(t),other=f.project('other');
  recordAgency(f.root,other.dir,f.summary('quiz-only','old'),f.env);
  assert.deepEqual(readdirSync(other.dir),[]);
  const link=path.join(f.workspace,'replay-link');symlinkSync(f.dir,link);
  recordAgency(f.root,link,f.summary('quiz-only','old'),f.env);
  assert.deepEqual(readdirSync(f.dir),[]);
});
