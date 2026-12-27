import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,mkdirSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {strategyReport,strategyAdvice} from '../lib/creation/playtest.mjs';
import {playPlan,playSession,sessionText} from '../lib/creation/session.mjs';

test('independent player experiments preserve failed inputs and replay the same decisions on an edit',async t=>{
  const base=mkdtempSync(path.join(tmpdir(),'ga-model-play-'));
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const root=path.join(base,'demo'),options={cache:path.join(base,'private'),env:{}};
  for(const d of ['game','production']) mkdirSync(path.join(root,d),{recursive:true});
  writeFileSync(path.join(root,'production/flow.json'),JSON.stringify({engine:'creation',created:'v1'}));
  writeFileSync(path.join(root,'ga.json'),JSON.stringify({id:'test',version:'0.1.0'}));
  const edit=message=>writeFileSync(path.join(root,'game/index.html'),
    '<meta name="viewport" content="width=device-width"><button id="move" onclick="this.innerText=\''+message+'\'">Start</button>');
  edit('first');
  const initial=await playSession(root,{...options,env:{GA_LESSON_WORKSPACE:base},automatic:true});
  assert.deepEqual(initial.plan,{play:[]});
  assert.equal(initial.routes[0].events[0].appeared,'Start');
  const input={act:['#move'],idle:[50],miss:['#missing']};
  const before=await playSession(root,{...options,input});
  assert.equal(before.routes[0].events.at(-1).appeared,'first');
  assert.equal(before.routes[1].events.at(-1).appeared,'');
  assert.equal(before.routes[2].errors.length,1);
  assert.equal(existsSync(path.join(before.routes[0].frames,'last.jpg')),true);
  assert.equal(await playSession(root,{...options,automatic:true}),undefined);
  edit('second');
  const after=await playSession(root,{...options,automatic:true});
  assert.equal(after.previous,before.session);
  assert.deepEqual(after.plan,before.plan);
  assert.deepEqual(after.routes[0].firstTextChange,{step:1,was:'first'});
  assert.equal(after.routes[2].beforeErrors.length,1);
  assert.equal(existsSync(path.join(before.routes[2].frames,'last.jpg')),true);
  assert.equal(after.routes[0].before.appeared,'first');
  assert.equal(after.routes[0].events.at(-1).appeared,'second');
  const summary=sessionText(after,true);
  assert.match(summary,/#move Start → second/);
  assert.match(summary,/上版此步新增文字 → first/);
  edit('third');
  const changed=await playSession(root,{...options,input:{newPath:[50,'#move'],renamed:['#move']}});
  assert.equal(changed.prior.routes[0].end,'second');
  assert.equal(changed.routes[0].before,undefined);
  assert.equal(changed.routes[1].events[1].was,'second');
  assert.match(sessionText(changed,false),/act → second/);
  assert.match(sessionText(changed,false),/Previous text delta → second/);
  const first=JSON.parse(readFileSync(path.join(before.session,'play.json')));
  assert.match(readFileSync(path.join(path.dirname(before.session),first.version,'game/index.html'),'utf8'),/first/);
  assert.equal(existsSync(path.join(root,'qa')),false);
  assert.equal(await playSession(root,{...options,env:{GA_DEADLINE_MS:'1'}}),undefined);
});

test('self play accepts model-selected paths without requiring expected outcomes',()=>{
  assert.deepEqual(playPlan(['#gate',300,{key:'ArrowLeft'}]),{play:[{click:'#gate'},{wait:300},{key:'ArrowLeft'}]});
  for(const invalid of [[-1],[{click:'#a',key:'a'}],[{stroke:[[0,0]]}],[{click:'#x',stroke:[[1.2,0]]}],{}])
    assert.throws(()=>playPlan(invalid));
});

test('sampled wins and losses supply observations without classifying player preferences',()=>{
  const win={moves:[0,0],end:'won'},loss={moves:[1,1],end:'lost'};
  for(const runs of [[win],[loss],[win,loss],[{moves:[0,1],end:'won'},loss]]) {
    const row=strategyReport('sample','phone',runs);
    assert.equal(row.issue,undefined);
    assert.deepEqual(row.runs,runs);
    assert.equal(row.wins+row.losses,runs.length);
    for(const zh of [true,false]) assert.doesNotMatch(strategyAdvice(row,zh),/检查|试另一|bypass|inspect|recover/i);
  }
});

test('short play inputs and trailing delays expand without bypassing action limits',()=>{
  assert.deepEqual(playPlan({click:'#start'}),playPlan(['#start']));
  assert.deepEqual(playPlan({click:['#start']}),{click:[{click:'#start'}]});
  assert.deepEqual(playPlan([{click:'#open',wait:400},{key:'Enter',wait:20}]),
    playPlan(['#open',400,{key:'Enter'},20]));
  for(const bad of [{click:'#open',wait:-1},{key:'Enter',wait:10001},{click:'#open',key:'Enter',wait:1},
    Array(17).fill({click:'#open',wait:10})]) assert.throws(()=>playPlan(bad));
});

test('continuous steering holds a real key before release, independent of a later wait',async t=>{
  const cwd=mkdtempSync(path.join(tmpdir(),'ga-steer-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const root=path.join(cwd,'drive');
  for(const folder of ['game','production']) mkdirSync(path.join(root,folder),{recursive:true});
  writeFileSync(path.join(root,'production/flow.json'),JSON.stringify({engine:'creation',created:'development'}));
  writeFileSync(path.join(root,'ga.json'),JSON.stringify({id:'drive',version:'0.1.0'}));
  writeFileSync(path.join(root,'game/index.html'),`<body>idle<script>
    let active=false,turned=false;
    onkeydown=e=>{active=e.code==='ArrowLeft';setTimeout(()=>{if(active)turned=true},70)};
    onkeyup=()=>{active=false;document.body.innerText=turned?'turned':'tapped'};
  </script>`);
  const key='ArrowLeft';
  const result=await playSession(root,{input:{turn:[{key,hold:240,wait:20}]},cache:path.join(cwd,'cache'),env:{}});
  assert.deepEqual(result.routes[0].errors,[]);
  assert.equal(result.routes[0].events[1].appeared,'turned');
  assert.match(result.routes[0].events[1].action,/240 ms/);
  for(const hold of [-1,0,3.2,10001,'200'])assert.throws(()=>playPlan([{key,hold}]));
  assert.throws(()=>playPlan([{click:'#a',hold:20}]));
});
