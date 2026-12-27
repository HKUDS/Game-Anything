import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chmodSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {guestHost} from '../../../scripts/guest-host.mjs';
import {createPlayObserver} from '../lib/creation/play-host.mjs';

test('an optional host delivers an isolated player report and replays the exact action after an edit', {skip:process.platform==='win32'}, async t=>{
  const root=mkdtempSync(path.join(tmpdir(),'ga-feedback-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const game=path.join(root,'game'),records=path.join(root,'records'),runner=path.join(root,'runner');
  mkdirSync(game);
  const edit=label=>writeFileSync(path.join(game,'index.html'),`<button style="width:260px;height:120px" onclick="this.textContent='${label}';window.gameState={level:2,undoRemaining:1}">Start</button>`);
  edit('before');
  writeFileSync(runner,`#!/usr/bin/env node
const {spawnSync}=require('node:child_process');
const {command,args}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const msg={id:1,method:'tools/call',params:{name:'play_game',arguments:{steps:[{point:[45,35]}]}}};
const p=spawnSync(command,args,{input:JSON.stringify(msg)+'\\n',encoding:'utf8',maxBuffer:3e6});
const c=JSON.parse(p.stdout).result.content;
if(!c.some(x=>x.type==='image')||/before|undoRemaining|published/.test(c[0].text))process.exit(1);
console.log('I tried the visible button.');
`);
  chmodSync(runner,0o700);
  const guest=guestHost(root,{runner,records,brief:'test',limit:1});
  t.after(()=>guest.close());
  const call=async(name,args={})=>JSON.parse((await guest.call(name,args)).content[0].text);
  assert.equal(guest.takeFeedback(),undefined);
  assert.equal((await call('fresh_player')).status,'invited');
  edit('after');
  let r;
  for(let n=0;n<4;n++){
    r=await call('player_report',{waitSeconds:20});
    if(r.status!=='playing')break;
  }
  assert.equal(r.status,'reported');
  assert.equal(r.authorChanged,true);
  assert.deepEqual(r.behavior.timeline[0].published,{level:2,undoRemaining:1});
  assert.equal(JSON.parse(guest.takeFeedback()).report,r.report);
  assert.equal(guest.takeFeedback(),undefined);
  const observer=createPlayObserver();
  t.after(()=>observer.close());
  const result=await guest.call('replay_guest',r.replay_guest,async args=>{
    const {observations,image}=await observer.observe(root,args);
    return {content:[{type:'text',text:JSON.stringify(observations)},{type:'image',data:image}]};
  });
  const replay=JSON.parse(result.content[0].text);
  assert.equal(result.content.length,3);
  assert.deepEqual(JSON.parse(readFileSync(path.join(root,replay.frames.current.replace(/\.jpg$/,'.json')),'utf8')),replay);
  assert.equal(replay.completed,true);
  assert.equal(replay.changed,true);
  assert.equal(replay.previousEndpoint,'before');
  assert.equal(replay.endpoint,'after');
  for(const [i,frame] of [replay.frames.original,replay.frames.current].entries()){
    assert.equal(readFileSync(path.join(root,frame),'base64'),result.content[i+1].data);
  }
  const original=JSON.parse(readFileSync(path.join(records,'guest1/calls.jsonl'),'utf8'));
  assert.deepEqual(replay.steps,original.steps);
  assert.equal(replay.inputEvidence.outcome,'unknown');
  writeFileSync(path.join(game,'index.html'),`<button style="margin-left:400px" onclick="this.textContent='won'">Start</button>`);
  const missed=await guest.call('replay_guest',r.replay_guest,async args=>{
    const {observations,image}=await observer.observe(root,args);
    return {content:[{type:'text',text:JSON.stringify(observations)},{type:'image',data:image}]};
  });
  const stale=JSON.parse(missed.content[0].text);
  assert.equal(stale.completed,true);
  assert.equal(stale.endpoint,'Start');
  assert.equal(stale.inputEvidence.outcome,'unknown');
  assert.deepEqual(stale.inputEvidence.unchanged,[0]);
  assert.equal((await call('fresh_player')).status,'no invitation budget');
});

test('observer discovery lists only the tools the installed host offers and never launches a player',async t=>{
  const {spawnSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  const cli=fileURLToPath(new URL('../../../scripts/game-anything.mjs',import.meta.url));
  const root=mkdtempSync(path.join(tmpdir(),'ga-discovery-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const enabled of [false,true]){
    const args=enabled?['--player-runner',process.execPath,'test',path.join(root,'records')]:[];
    const input=['tools/list','resources/list','resources/read','resources/templates/list'].map((method,id)=>
      JSON.stringify({id,method,params:{uri:'game-anything://observer/tools'}})).join('\n')+'\n';
    const res=spawnSync(process.execPath,[cli,'play-host',...args],{input,cwd:root,encoding:'utf8'});
    assert.equal(res.status,0,res.stderr);
    const [list,index,read,templates]=res.stdout.trim().split('\n').map(l=>JSON.parse(l).result);
    assert.equal(index.resources[0].description,list.tools.map(tool=>tool.name).join(', '));
    assert.equal(read.contents[0].text.includes('fresh_player'),enabled);
    assert.deepEqual(templates.resourceTemplates,[]);
  }
});

test('player snapshots stay private and an incomplete edit does not hide feedback',async t=>{
  const root=mkdtempSync(path.join(tmpdir(),'ga-feedback-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const records=path.join(root,'records'),dir=path.join(records,'guest1');
  const options={runner:process.execPath,brief:'test',records};
  assert.throws(()=>guestHost(root,{...options,records:path.join(root,'game','private')}),/outside game/);
  const host=guestHost(root,options);
  const data=async name=>JSON.parse((await host.call(name,{})).content[0].text);
  assert.equal((await data('fresh_player')).status,'snapshot_failed');
  mkdirSync(dir);
  writeFileSync(path.join(dir,'files.json'),'{}');
  writeFileSync(path.join(dir,'result.json'),'{"status":"reported","report":"example"}');
  const report=await data('player_report');
  assert.equal(report.report,'example');
  assert.equal(report.authorChanged,null);
});

function feedbackFixture(t){
  const root=mkdtempSync(path.join(tmpdir(),'ga-feedback-state-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(path.join(root,'game'));
  writeFileSync(path.join(root,'game/index.html'),'original');
  const records=path.join(root,'records');
  const host=guestHost(root,{runner:process.execPath,records,brief:'test'});
  const make=(n,status='reported')=>{
    const dir=path.join(records,'guest'+n);mkdirSync(dir,{recursive:true});
    const files={'index.html':'original-hash'};
    writeFileSync(path.join(dir,'files.json'),JSON.stringify(files));
    if(status)writeFileSync(path.join(dir,'result.json'),JSON.stringify({status,report:'Report '+n}));
    return dir;
  };
  const call=async(name,args={})=>JSON.parse((await host.call(name,args)).content[0].text);
  return {root,records,host,make,call};
}

test('a reconnected host recovers an unfinished runner instead of blocking future invitations',async t=>{
  const {records,host,make,call}=feedbackFixture(t);
  const dir=make(1,null);
  writeFileSync(path.join(dir,'runner.json'),JSON.stringify({owner:process.pid,pid:2147483647,started:Date.now(),deadline:null}));
  const report=await call('player_report');
  assert.equal(report.status,'guest_interrupted');
  assert.equal(report.observed,false);
  assert.equal(report.actionObserved,false);
  assert.equal(report.replay_guest,undefined);
  const next=await call('fresh_player');
  assert.equal(next.status,'invited');
  assert.equal(next.player,2);
  host.close();
  assert.equal(JSON.parse(readFileSync(path.join(records,'guest2/result.json'),'utf8')).status,'guest_interrupted');
});

test('feedback includes earlier results and identifies the first observed action independently of a report',async t=>{
  const {host,make,call}=feedbackFixture(t);
  const first=make(1);
  make(2);
  assert.equal(JSON.parse(host.takeFeedback()).player,1);
  assert.equal(JSON.parse(host.takeFeedback()).player,2);
  assert.equal(host.takeFeedback(),undefined);
  writeFileSync(path.join(first,'123.jpg'),'picture');
  const rows=[
    {steps:[],completed:0,frame:true,file:'123.jpg',errors:[]},
    {steps:[{point:[50,50]}],requestedSteps:[{point:[50,50]}],completed:1,frame:true,file:'123.jpg',replayable:true,errors:[]},
    {steps:[{wait:10}],completed:0,frame:false,errors:['Browser startup timed out']}
  ];
  writeFileSync(path.join(first,'calls.jsonl'),rows.map(r=>JSON.stringify(r)).join('\n')+'\n{"partial":');
  const feedback=JSON.parse(host.takeFeedback());
  assert.equal(feedback.player,1);
  assert.equal(feedback.actionObserved,true);
  assert.equal(feedback.firstActionAttempt,2);
  assert.deepEqual(feedback.replay_guest,{player:1,attempt:2});
  assert.equal(feedback.authorChanged,true);
  const report=await call('player_report',{player:1});
  assert.equal(report.attempts,3);
  assert.equal(report.firstActionAttempt,2);
});

test('deadline recovery preserves observations without presenting them as a completed player report',async t=>{
  const {host,make,call}=feedbackFixture(t);
  const dir=make(1,null);
  writeFileSync(path.join(dir,'runner.json'),JSON.stringify({owner:process.pid,pid:process.pid,deadline:Date.now()-1}));
  const report=await call('player_report');
  assert.equal(report.status,'guest_timeout');
  assert.equal(report.report,'');
  assert.equal(report.observed,false);
  assert.equal(report.actionObserved,false);
  assert.equal(JSON.parse(host.takeFeedback()).status,'guest_timeout');
});

test('replay rejects a changed guest snapshot before running author inputs',async t=>{
  const {make,call,root,host}=feedbackFixture(t);
  const dir=make(1);
  mkdirSync(path.join(dir,'static/game'),{recursive:true});
  writeFileSync(path.join(dir,'static/game/index.html'),'tampered');
  writeFileSync(path.join(dir,'123.jpg'),'picture');
  writeFileSync(path.join(dir,'calls.jsonl'),JSON.stringify({steps:[{key:'ArrowRight'}],completed:1,frame:true,file:'123.jpg',replayable:true})+'\n');
  let observed=false;
  const result=JSON.parse((await host.call('replay_guest',{},async()=>{observed=true;})).content[0].text);
  assert.equal(result.status,'snapshot_changed');
  assert.equal(observed,false);
});

test('a running player remains available across hosts without another invitation',async t=>{
  const {host,records,make,call}=feedbackFixture(t);
  const dir=make(1,null);
  writeFileSync(path.join(dir,'runner.json'),JSON.stringify({owner:process.pid,pid:process.pid,deadline:null}));
  assert.equal((await call('fresh_player')).status,'already playing');
  const second=guestHost(path.dirname(records),{runner:process.execPath,records,brief:'test'});
  const report=JSON.parse((await second.call('player_report',{})).content[0].text);
  assert.equal(report.status,'playing');
  assert.equal(report.observed,false);
  assert.equal(host.takeFeedback(),undefined);
});

test('creation host reserves the optional second seat for an edited build and compares observed batches',{skip:process.platform==='win32'},async t=>{
  const {studioContext}=await import('../lib/creation/studio.mjs');
  const {root}=feedbackFixture(t);
  const runner=path.join(root,'trusted-runner');
  writeFileSync(runner,`#!/usr/bin/env node
const fs=require('fs');
const req=JSON.parse(fs.readFileSync(0,'utf8'));
if(req.brief||JSON.stringify(req).includes('private opinion'))process.exit(1);
const {createHash}=require('crypto');
const guestBuild=createHash('sha256').update(fs.readFileSync('files.json')).digest('hex');
const first={point:[10,20]},next={key:'Space'};
const rows=[
 {steps:[],requestedSteps:[],requestedCompleted:0,completed:0},
 {steps:[first],requestedSteps:[first],requestedCompleted:1,completed:1},
 {steps:[first,100,next,next],requestedSteps:[100,next,next],requestedCompleted:2,completed:3},
 {steps:[first,next],requestedSteps:[next],requestedCompleted:1,completed:2,file:null},
 {steps:[first],requestedSteps:[first],requestedCompleted:1,completed:1},
 {steps:[first],requestedSteps:[first],requestedCompleted:1,completed:1,guestBuild:'other'}
];
fs.writeFileSync('1.jpg','frame one');
fs.writeFileSync('2.jpg','frame two');
fs.writeFileSync('calls.jsonl',rows.map((r,i)=>JSON.stringify({guestBuild,frame:true,file:i?'2.jpg':'1.jpg',...r})).join('\\n'));
console.log('private opinion');
`);
  chmodSync(runner,0o700);
  const env={GA_LESSON_WORKSPACE:path.join(root,'memory')};
  const {guests}=studioContext(root,env,{runner,retest:true});
  t.after(()=>guests.close());
  const call=async(name,args={})=>JSON.parse((await guests.call(name,args)).content[0].text);
  assert.equal((await call('fresh_player')).player,1);
  const report=await call('player_report',{waitSeconds:5,attempt:1});
  assert.equal(report.status,'reported');
  assert.equal(report.frameAttempt,1);
  assert.equal(report.behavior.inputs,3);
  assert.deepEqual(report.behavior.timeline.map(r=>r.attempt),[1,2,3,5]);
  assert.deepEqual(report.behavior.timeline[2].actions,[{key:'Space'}]);
  assert.equal(report.behavior.first.attempt,2);
  assert.equal(report.behavior.last.attempt,5);
  assert.deepEqual(report.behavior.repeatedInputBatches,[[2,5]]);
  assert.equal((await call('player_report',{attempt:4})).frameAttempt,null);
  assert.equal((await call('player_report',{attempt:6})).frameAttempt,null);
  assert.equal((await call('player_report',{attempt:7})).status,'no such attempt');
  assert.equal((await call('fresh_player')).status,'unchanged build');
  writeFileSync(path.join(root,'game/index.html'),'new');
  assert.equal((await studioContext(root,env,{runner}).guests.call('fresh_player',{})).content[0].text.includes('no invitation budget'),true);
  assert.equal((await call('fresh_player')).player,2);
  const after=await call('player_report',{waitSeconds:5});
  assert.equal(after.status,'reported');
  assert.equal(after.baseline.guestBuild,report.guestBuild);
  assert.notEqual(after.guestBuild,report.guestBuild);
  assert.deepEqual(after.baseline.behavior,report.behavior);
  assert.equal((await call('fresh_player')).status,'no invitation budget');
});

test('turn sessions continue past eight views, preserve explicit waits and disclose omitted idle time',async t=>{
  const root=mkdtempSync(path.join(tmpdir(),'ga-turn-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const records=path.join(root,'records'),runner=path.join(root,'runner');
  mkdirSync(path.join(root,'game'));
  writeFileSync(path.join(root,'game/index.html'),'<button style="width:150px;height:120px" onclick="this.textContent=+this.textContent+1">0</button>');
  writeFileSync(runner,`#!/usr/bin/env node
const {command,args,frameBudget}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
if(frameBudget!==16)process.exit(1);
const child=require('node:child_process').spawn(command,args);
let id=0;
function view(steps){child.stdin.write(JSON.stringify({id:++id,method:'tools/call',params:{name:'play_game',arguments:{steps}}})+'\\n')}
require('node:readline').createInterface({input:child.stdout}).on('line',line=>{
  const r=JSON.parse(line).result;
  if(!r.content[1]||/published|gameState/.test(r.content[0].text))process.exit(2);
  if(id===10){child.stdin.end();console.log('Ten views');return}
  setTimeout(()=>view(id===1?[150,{point:[40,40]}]:[{point:[40,40]}]),120);
});
view([]);
`,{mode:0o700});
  assert.throws(()=>guestHost(root,{runner,records,frameBudget:33}),/MAX_FRAMES/);
  const guest=guestHost(root,{runner,records,timing:'turns',limit:1});
  t.after(()=>guest.close());
  await guest.call('fresh_player',{});
  const report=JSON.parse((await guest.call('player_report',{waitSeconds:25})).content[0].text);
  assert.equal(report.status,'reported');
  assert.equal(report.replay_guest.attempt,10);
  const last=JSON.parse(readFileSync(path.join(records,'guest1/calls.jsonl'),'utf8').trim().split('\n').at(-1));
  assert.equal(last.steps.length,10);
  assert.equal(last.steps[0],150);
  assert.ok(last.interCallWaits.every(g=>g.omitted&&g.milliseconds>=100));
  const observer=createPlayObserver();
  t.after(()=>observer.close());
  const replay=await guest.call('replay_guest',report.replay_guest,async args=>{
    const {observations,image}=await observer.observe(root,args);
    return {content:[{type:'text',text:JSON.stringify(observations)},{type:'image',data:image}]};
  });
  const out=JSON.parse(replay.content[0].text);
  assert.equal(out.endpoint,'9');
  assert.equal(out.timingMode,'turns');
  assert.match(out.timingNote,/omitted/);
});

test('a completed replay can end in an earlier chapter despite the same outcome',async()=>{
  const {replayProgress}=await import('../../../scripts/guest-host.mjs');
  const previous={level:3,outcome:'playing'},end={state:'{"level":2,"outcome":"playing"}'};
  assert.deepEqual(replayProgress(previous,end,true).differences,[{key:'level',previous:3,current:2}]);
  assert.equal(replayProgress(previous,end,false).status,'unknown');
  assert.equal(replayProgress(previous,{...end,stateTruncated:true},true).status,'unknown');
  assert.equal(replayProgress(previous,{state:'{"level":3}'},true).status,'unknown');
  assert.equal(replayProgress(previous,{state:JSON.stringify(previous)},true).status,'matched-fields');
});

test('a turn player can pass slot 32 and replay the whole uninterrupted attempt',async t=>{
  const root=mkdtempSync(path.join(tmpdir(),'ga-long-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(path.join(root,'game'));
  writeFileSync(path.join(root,'game/index.html'),`<script>let n=0;window.onclick=()=>{document.body.textContent=++n;window.gameState={outcome:n===18?'won':'playing'}}</script><body>0</body>`);
  const runner=path.join(root,'runner');
  writeFileSync(runner,`#!/usr/bin/env node
const {command,args}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const input=Array.from({length:3},(_,id)=>JSON.stringify({id,method:'tools/call',params:{name:'play_game',arguments:{steps:Array(6).fill([{point:[10,10]},0]).flat()}}})).join('\\n')+'\\n';
const r=require('node:child_process').spawnSync(command,args,{input,encoding:'utf8',maxBuffer:5e6});
const last=JSON.parse(r.stdout.trim().split('\\n').at(-1)).result;
if(JSON.parse(last.content[0].text).completed!==36)process.exit(2);
console.log('End of attempt');
`);
  chmodSync(runner,0o700);
  const guest=guestHost(root,{runner,records:path.join(root,'records'),timing:'turns',brief:'test',limit:1});
  const observer=createPlayObserver();
  t.after(()=>guest.close());t.after(()=>observer.close());
  await guest.call('fresh_player',{});
  const info=JSON.parse((await guest.call('player_report',{waitSeconds:24})).content[0].text);
  assert.equal(info.status,'reported');
  const result=await guest.call('replay_guest',info.replay_guest,async args=>{
    const {observations,image}=await observer.observe(root,args);
    return {content:[{type:'text',text:JSON.stringify(observations)},{type:'image',data:image}]};
  });
  const r=JSON.parse(result.content[0].text);
  assert.equal(r.steps.length,36);
  assert.equal(r.completed,true);
  assert.equal(r.inputEvidence.outcome,'won');
  await assert.rejects(observer.observe(root,{entry:'game/index.html',steps:r.steps,recordedGuest:true}),/32 inputs/);
});
