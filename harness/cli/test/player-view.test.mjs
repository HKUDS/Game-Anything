import {test} from 'node:test';
import assert from 'node:assert/strict';
import {realpathSync,mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {exportKit} from '../../../scripts/component-kit.mjs';
import {observe,createPlayObserver} from '../lib/creation/play-host.mjs';

function temp(t) {
  const dir=realpathSync(mkdtempSync(path.join(tmpdir(),'ga-guest-')));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('player only receives frames and physical steps, author can replay the session',t=>{
  const cwd=temp(t);
  function run(file,args,input){
    const r=spawnSync(process.execPath,[fileURLToPath(new URL(file,import.meta.url)),...args],
      {cwd,input,encoding:'utf8',timeout:60000,maxBuffer:6*1024*1024,env:{...process.env,GA_LESSONS_DISABLED:'1'}});
    assert.equal(r.status,0,r.stderr);
    return r.stdout;
  }
  run('../ga.mjs',['start','demo','Test input','--mode','native','--offline']);
  const folder=path.join(cwd,'demo/game');
  mkdirSync(folder,{recursive:true});
  const html=path.join(folder,'index.html');
  const source='<button style="width:200px;height:90px" onclick="this.innerText=123">Start</button><script>window.gameState={internal:"hidden-value"}</script>';
  writeFileSync(html,source);
  const request=(args,id=1)=>JSON.stringify({jsonrpc:'2.0',id,method:'tools/call',params:{name:'play_game',arguments:args}})+'\n';
  const script=fileURLToPath(new URL('../../../scripts/player-view.mjs',import.meta.url));
  const r=spawnSync(process.execPath,[script],{cwd:path.dirname(folder),encoding:'utf8',timeout:60000,
    input:request({steps:['#secret']})+request({steps:[{point:[42,42]}]},2)});
  assert.equal(r.status,0,r.stderr);
  const [bad,good]=r.stdout.trim().split('\n').map(s=>JSON.parse(s).result);
  assert.ok(bad.isError);
  const receipt=JSON.parse(good.content[0].text);
  assert.equal(receipt.continuing,false);
  assert.equal(receipt.replayable,true);
  assert.deepEqual(receipt.requestedSteps,[{point:[42,42]}]);
  assert.equal(receipt.completed,1);
  assert.equal(good.content[1].type,'image');
  writeFileSync(html,source.replace('123','456'));
  const replay=JSON.parse(run('../../../scripts/game-anything.mjs',['play-host'],request({entry:'demo/game/index.html',replay:receipt.sessionId,frame:false})));
  const result=JSON.parse(replay.result.content[0].text);
  assert.equal(result.comparison.sameInputs,true);
  assert.equal(result.comparison.priorAtSplit.text,'123');
  assert.equal(result.states.at(-1).text,'456');
});
test('offline component shelf runs without a project and never overwrites an existing directory',async t=>{
  const cwd=temp(t),dest=path.join(cwd,'kit');
  exportKit(dest);
  assert.throws(()=>exportKit(dest),{code:'EEXIST'});
  assert.match(readFileSync(path.join(dest,'catalog.txt'),'utf8'),/traffic-cues/);
  const {observations}=await observe(cwd,{entry:'kit/demo.html',steps:['button'],frame:false});
  assert.deepEqual(observations.errors,[]);
  assert.match(observations.states.at(-1).text,/Impulse applied/);
});

test('an invited player stays on the original version while the author edits and can replay on the final build',async t=>{
  const {spawn}=await import('node:child_process');
  const {createInterface}=await import('node:readline');
  const {once}=await import('node:events');
  const {hostWorkspace,snapshot,lastPlay}=await import('../lib/creation/workspace.mjs');
  const cwd=temp(t),root=path.join(cwd,'project'),entry='game/index.html';
  const cli=fileURLToPath(new URL('../ga.mjs',import.meta.url));
  const init=spawnSync(process.execPath,[cli,'start','project','A bell','--mode','native','--offline'],
    {cwd,env:{...process.env,GA_LESSONS_DISABLED:'1'},encoding:'utf8',timeout:30000});
  assert.equal(init.status,0,init.stderr);
  mkdirSync(path.join(root,'game'),{recursive:true});
  const edit=label=>writeFileSync(path.join(root,entry),
    `<button style="width:180px;height:120px" onclick="this.textContent='${label}'">Ring</button>`);
  edit('original');
  const before=hostWorkspace(root,entry);
  assert.ok(before, 'author project must be recognized before the edit');
  const cmd=fileURLToPath(new URL('../../../scripts/player-view.mjs',import.meta.url));
  const player=spawn(process.execPath,[cmd],{cwd:root,stdio:['pipe','pipe','inherit']});
  t.after(()=>{if(player.exitCode===null)player.kill()});
  const replies=createInterface({input:player.stdout})[Symbol.asyncIterator]();
  const request=async msg=>{
    player.stdin.write(JSON.stringify(msg)+'\n');
    return JSON.parse((await replies.next()).value).result;
  };
  await request({id:1,method:'tools/list'});
  edit('revised');
  const after=hostWorkspace(root,entry);
  assert.notEqual(after.build,before.build);
  const steps=[{point:[50,50]}];
  const response=await request({id:2,method:'tools/call',params:{name:'play_game',arguments:{steps}}});
  const done=once(player,'exit');player.stdin.end();await done;
  const guest=JSON.parse(response.content[0].text);
  const row=snapshot(after.folder,guest.sessionId);
  assert.equal(row.player,'guest');
  assert.equal(row.build,before.build);
  assert.equal(row.routes[0].states.at(-1).lines[0],'original');
  assert.equal(lastPlay(after.folder),undefined);
  const replay=spawnSync(process.execPath,[fileURLToPath(new URL('../../../scripts/game-anything.mjs',import.meta.url)),'play-host'],
    {cwd:root,encoding:'utf8',timeout:60000,input:JSON.stringify({id:3,method:'tools/call',params:{name:'play_game',
      arguments:{entry,replay:guest.sessionId,frame:false}}})+'\n'});
  assert.equal(replay.status,0,replay.stderr);
  const final=JSON.parse(JSON.parse(replay.stdout).result.content[0].text);
  assert.equal(final.build,after.build);
  assert.equal(final.comparison.sameInputs,true);
  assert.equal(final.states.at(-1).text,'revised');
  assert.equal(lastPlay(after.folder).replay.repeated,true);
});


test('a player continues the same page, records elapsed time and can restart without editing the game',async t=>{
  const cwd=temp(t);
  writeFileSync(path.join(cwd,'index.html'),`<button style="width:200px;height:100px">Start</button>
    <script>let started=false,count=0;document.querySelector('button').onclick=()=>{
      started=true;document.body.style.background='#f2d4b8';document.querySelector('button').textContent='Started 0';
    };onkeydown=e=>{if(started&&e.key==='ArrowRight')document.querySelector('button').textContent='Moved '+(++count)};</script>`);
  const observer=createPlayObserver();t.after(()=>observer.close());
  const player=observer.openSession(cwd,{entry:'index.html'});
  const first=await player.observe({steps:[{point:[40,40]}],frame:true});
  const prior=JSON.stringify(first);
  assert.equal(first.observations.states.at(-1).text,'Started 0');
  await new Promise(resolve=>setTimeout(resolve,240));
  const second=await player.observe({steps:[{key:'ArrowRight'}],frame:true});
  assert.equal(second.observations.continuing,true);
  assert.equal(second.observations.states.at(-1).text,'Moved 1');
  assert.ok(second.observations.steps.some(step=>Number.isInteger(step.wait)));
  assert.ok(second.observations.interCallWaits[0].milliseconds>=240);
  assert.ok(second.observations.states.at(-1).at>first.observations.states.at(-1).at);
  assert.equal(JSON.stringify(first),prior,'later frames never mutate earlier evidence');
  const replay=await observer.observe(cwd,{entry:'index.html',steps:second.observations.steps,frame:true});
  assert.deepEqual(replay.observations.errors,[]);
  assert.equal(replay.observations.states.at(-1).text,'Moved 1');
  assert.equal(replay.observations.build,second.observations.build);
  const third=await player.observe({steps:[{key:'ArrowRight'}],frame:true});
  assert.equal(third.observations.states.at(-1).text,'Moved 2');
  await player.close();
  await assert.rejects(player.observe({steps:[]}),/ended/);
  const fresh=observer.openSession(cwd,{entry:'index.html'});
  const reset=await fresh.observe({steps:[{key:'ArrowRight'}],frame:true});
  assert.equal(reset.observations.continuing,false);
  assert.equal(reset.observations.states.at(-1).text,'Start');
  await fresh.close();
});

test('physical-only MCP continuation and explicit restart keep each attempt replayable in Workspace',async t=>{
  const {spawn}=await import('node:child_process');
  const {createInterface}=await import('node:readline');
  const {once}=await import('node:events');
  const {hostWorkspace,snapshot}=await import('../lib/creation/workspace.mjs');
  const cwd=temp(t),root=path.join(cwd,'project');
  const cli=fileURLToPath(new URL('../ga.mjs',import.meta.url));
  const init=spawnSync(process.execPath,[cli,'start','project','A switch','--mode','native','--offline'],
    {cwd,env:{...process.env,GA_LESSONS_DISABLED:'1'},encoding:'utf8',timeout:30000});
  assert.equal(init.status,0,init.stderr);
  mkdirSync(path.join(root,'game'));
  writeFileSync(path.join(root,'game/index.html'),`<button style="width:200px;height:100px" onclick="this.textContent='Started'">Start</button>
    <script>onkeydown=e=>{if(document.querySelector('button').textContent!=='Start')document.querySelector('button').textContent='Learned'};</script>`);
  const original=hostWorkspace(root,'game/index.html');
  const player=spawn(process.execPath,[fileURLToPath(new URL('../../../scripts/player-view.mjs',import.meta.url))],
    {cwd:root,stdio:['pipe','pipe','inherit']});
  t.after(()=>{if(player.exitCode===null)player.kill()});
  const replies=createInterface({input:player.stdout})[Symbol.asyncIterator]();
  let id=0;
  const call=async args=>{
    player.stdin.write(JSON.stringify({id:++id,method:'tools/call',params:{name:'play_game',arguments:args}})+'\n');
    const r=JSON.parse((await replies.next()).value).result;
    assert.equal(r.isError,undefined,r.content[0].text);
    assert.equal(r.content[1].type,'image');
    assert.ok(!r.content[0].text.includes('loadedDigest'));
    return JSON.parse(r.content[0].text);
  };
  const start=await call({steps:[{point:[40,40]}]});
  const next=await call({steps:[{key:'ArrowRight'}]});
  assert.equal(next.continuing,true);
  assert.deepEqual(next.requestedSteps,[{key:'ArrowRight'}]);
  const row=snapshot(original.folder,next.sessionId);
  assert.equal(row.routes[0].states.at(-1).lines[0],'Learned');
  assert.equal(row.player,'guest');
  assert.equal(row.build,original.build);
  assert.ok(row.plan.play.length>start.steps.length);
  const reset=await call({restart:true,steps:[]});
  assert.equal(reset.continuing,false);
  assert.deepEqual(reset.steps,[]);
  assert.equal(snapshot(original.folder,reset.sessionId).routes[0].states.at(-1).lines[0],'Start');
  const done=once(player,'exit');player.stdin.end();await done;
  const replay=spawnSync(process.execPath,[fileURLToPath(new URL('../../../scripts/game-anything.mjs',import.meta.url)),'play-host'],
    {cwd:root,encoding:'utf8',timeout:60000,input:JSON.stringify({id:1,method:'tools/call',params:{name:'play_game',arguments:{entry:'game/index.html',replay:next.sessionId,frame:false}}})+'\n'});
  assert.equal(replay.status,0,replay.stderr);
  const final=JSON.parse(JSON.parse(replay.stdout).result.content[0].text);
  assert.equal(final.comparison.sameInputs,true);
  assert.equal(final.states.at(-1).text,'Learned');
});

test('unobserved gaps are marked and the next call cannot overrun replay input limits',async t=>{
  const cwd=temp(t);
  writeFileSync(path.join(cwd,'index.html'),'<button>Ready</button>');
  const observer=createPlayObserver();t.after(()=>observer.close());
  const player=observer.openSession(cwd,{entry:'index.html'});
  const first=await player.observe({steps:[],frame:true});
  assert.equal(first.observations.states.length,1);
  await new Promise(resolve=>setTimeout(resolve,5150));
  const continued=await player.observe({steps:[],frame:true});
  assert.ok(continued.observations.states.some(state=>state.observed===false));
  assert.equal(continued.observations.states.at(-1).text,'Ready');
  assert.notEqual(continued.observations.states.at(-1).observed,false);
  assert.ok(continued.observations.steps.every(step=>step.wait>=0&&step.wait<=5000));
  const before=JSON.stringify(continued.observations);
  await assert.rejects(player.observe({steps:Array(33).fill(0)}),/32 inputs/);
  assert.equal(JSON.stringify(continued.observations),before);
  const again=await player.observe({steps:[],frame:true});
  assert.equal(again.observations.states.at(-1).text,'Ready');
});

test('page exceptions remain available to the author without revealing them to a guest',t=>{
  const cwd=temp(t);
  mkdirSync(path.join(cwd,'game'));
  writeFileSync(path.join(cwd,'game/index.html'),
    `<button style="width:180px;height:120px" onclick="throw new Error('private-game-diagnostic')">Play</button>`);
  const entry=new URL('../../../scripts/player-view.mjs',import.meta.url).href;
  const host=`import {servePlayerView} from ${JSON.stringify(entry)};
    import {writeFileSync} from 'node:fs';
    await servePlayerView(process.cwd(),sample=>writeFileSync('attempt.json',JSON.stringify(sample)));`;
  const input=JSON.stringify({id:1,method:'tools/call',params:{name:'play_game',arguments:{steps:[{point:[50,50]}]}}})+'\n';
  const res=spawnSync(process.execPath,['--input-type=module','-e',host],{cwd,input,encoding:'utf8',timeout:60000});
  assert.equal(res.status,0,res.stderr);
  const content=JSON.parse(res.stdout).result.content;
  assert.equal(content[1].type,'image');
  assert.doesNotMatch(content[0].text,/private-game-diagnostic/);
  const attempt=JSON.parse(readFileSync(path.join(cwd,'attempt.json'),'utf8'));
  assert.match(attempt.errors.join(' '),/private-game-diagnostic/);
});

test('guest receives a startup failure without source or a false input rejection',t=>{
  const dir=temp(t);
  mkdirSync(path.join(dir,'game'));
  writeFileSync(path.join(dir,'game/index.html'),'<button>Play</button>');
  const src=`
    import {chromium} from 'playwright';
    import {servePlayerView} from './scripts/player-view.mjs';
    let count=0;
    chromium.launch=async()=>{
      const timedOut=!count++;
      throw Object.assign(Error('private-launch-details'),{name:timedOut?'TimeoutError':'Error'});
    };
    await servePlayerView(process.argv[1]);`;
  const request=(id,steps)=>JSON.stringify({id,method:'tools/call',params:{name:'play_game',arguments:{steps}}});
  const input=[request(1,[]),request(2,[{key:'a'}]),request(3,['#private'])].join('\n')+'\n';
  const r=spawnSync(process.execPath,['--input-type=module','-e',src,dir],
    {cwd:fileURLToPath(new URL('../../../',import.meta.url)),input,encoding:'utf8',timeout:30000});
  assert.ifError(r.error);
  assert.equal(r.status,0,r.stderr);
  assert.doesNotMatch(r.stdout,/private-launch-details|#private/);
  const replies=r.stdout.trim().split('\n').map(line=>JSON.parse(line).result);
  assert.equal(replies.length,3);
  assert.ok(replies.every(v=>v.isError));
  for(const [i,status] of ['BROWSER_START_TIMEOUT','BROWSER_START_FAILED'].entries()){
    const result=JSON.parse(replies[i].content[0].text);
    assert.equal(result.status,status);
    assert.equal(result.completed,0);
    assert.equal(result.frame,false);
  }
  assert.match(replies[2].content[0].text,/physical inputs/);
});

test('player gets a recoverable history limit and can restart on the same game',t=>{
  const cwd=temp(t);
  mkdirSync(path.join(cwd,'game'));
  writeFileSync(path.join(cwd,'game/index.html'),'<button style="width:180px;height:100px" onclick="this.textContent=\'Played\'">Start</button>');
  const script=fileURLToPath(new URL('../../../scripts/player-view.mjs',import.meta.url));
  const request=(id,args)=>JSON.stringify({id,method:'tools/call',params:{name:'play_game',arguments:args}});
  const input=[request(1,{steps:[{point:[-1,2]}]}),request(2,{steps:Array(32).fill(0)}),
    request(21,{steps:Array(32).fill(0)}),request(22,{steps:Array(32).fill(0)}),
    request(3,{steps:[{key:'a'}]}),request(4,{restart:true,steps:[{point:[30,30]}]})].join('\n')+'\n';
  const res=spawnSync(process.execPath,[script],{cwd,input,encoding:'utf8',timeout:60000,maxBuffer:6*1024*1024});
  assert.ifError(res.error);
  assert.equal(res.status,0,res.stderr);
  const rows=res.stdout.trim().split('\n').map(s=>JSON.parse(s).result);
  const data=rows.map(r=>JSON.parse(r.content[0].text));
  assert.equal(data[0].status,'INVALID_INPUT');
  assert.equal(data[1].requestedCompleted,32);
  assert.equal(rows[1].content[1].type,'image');
  assert.equal(data[2].remainingInputs,32);
  assert.equal(data[3].remainingInputs,0);
  assert.equal(data[4].status,'HISTORY_FULL');
  assert.equal(data[4].restartRequired,true);
  assert.match(data[4].note,/restart:true/);
  assert.equal(data[5].continuing,false);
  assert.equal(data[5].restart,true);
  assert.equal(data[5].requestedCompleted,1);
  assert.equal(rows[5].content[1].type,'image');
});

test('observation failures have a distinct status while host paths stay private',t=>{
  const cwd=temp(t);
  const script=fileURLToPath(new URL('../../../scripts/player-view.mjs',import.meta.url));
  const input=JSON.stringify({id:1,method:'tools/call',params:{name:'play_game',arguments:{steps:[]}}})+'\n';
  const res=spawnSync(process.execPath,[script],{cwd,input,encoding:'utf8',timeout:30000});
  assert.equal(res.status,0,res.stderr);
  const result=JSON.parse(res.stdout).result;
  assert.equal(result.isError,true);
  const data=JSON.parse(result.content[0].text);
  assert.equal(data.status,'OBSERVATION_FAILED');
  assert.equal(data.frame,false);
  assert.equal(data.restartRequired,undefined);
  assert.doesNotMatch(data.note,/physical inputs/);
  assert.ok(!res.stdout.includes(cwd));
  assert.doesNotMatch(res.stdout,/ENOENT|index.html/);
});

test('a batch too long for the remaining history can be retried on the same page',t=>{
  const cwd=temp(t);
  mkdirSync(path.join(cwd,'game'));
  writeFileSync(path.join(cwd,'game/index.html'),'<button style="width:150px;height:80px" onclick="this.textContent=1+Number(this.textContent)">0</button>');
  const script=fileURLToPath(new URL('../../../scripts/player-view.mjs',import.meta.url));
  const input=[[{point:[45,30]}],Array(32).fill(0),Array(32).fill(0),Array(32).fill({key:'ArrowRight'}),[{point:[45,30]}]]
    .map((steps,id)=>JSON.stringify({id,method:'tools/call',params:{name:'play_game',arguments:{steps}}})).join('\n')+'\n';
  const res=spawnSync(process.execPath,[script],{cwd,input,encoding:'utf8',timeout:60000,maxBuffer:6*1024*1024});
  assert.equal(res.status,0,res.stderr);
  const [first,,,tooLong,last]=res.stdout.trim().split('\n').map(line=>JSON.parse(JSON.parse(line).result.content[0].text));
  assert.equal(first.remainingInputs,95);
  assert.equal(tooLong.status,'BATCH_TOO_LONG');
  assert.ok(tooLong.remainingInputs>0&&!tooLong.restartRequired);
  assert.equal(last.continuing,true);
  assert.equal(last.steps.filter(x=>x.point).length,2);
  assert.equal(last.requestedCompleted,1);
});

test('a player can inspect hover feedback without committing the click or reading state',async t=>{
  const cwd=temp(t),entry='game/index.html';
  mkdirSync(path.join(cwd,'game'));
  writeFileSync(path.join(cwd,entry),'<button style="width:250px;height:110px" onmouseenter="this.textContent=123" onclick="this.textContent=456">Ready</button>');
  const args=[{hover:[1100,10]},{hover:[30,30],point:[40,50]},{hover:[42,42]}];
  const input=args.map((step,id)=>JSON.stringify({id,method:'tools/call',params:{name:'play_game',arguments:{steps:[step]}}})).join('\n')+'\n';
  const r=spawnSync(process.execPath,[fileURLToPath(new URL('../../../scripts/player-view.mjs',import.meta.url))],
    {cwd,input,encoding:'utf8',timeout:60000,maxBuffer:6*1024*1024});
  assert.equal(r.status,0,r.stderr);
  const [outside,mixed,good]=r.stdout.trim().split('\n').map(s=>JSON.parse(s).result);
  assert.ok(outside.isError&&mixed.isError);
  assert.equal(good.content[1].type,'image');
  const progress=JSON.parse(good.content[0].text);
  assert.equal(progress.requestedCompleted,1);
  assert.equal(progress.states,undefined);
  const {observations}=await observe(cwd,{entry,steps:[...progress.requestedSteps,{point:[42,42]}],frame:false});
  assert.deepEqual(observations.states.map(s=>s.text.trim()),['Ready','123','456']);
  await assert.rejects(observe(cwd,{entry,device:'phone',steps:[args[2]]}),/desktop mouse/);
});
