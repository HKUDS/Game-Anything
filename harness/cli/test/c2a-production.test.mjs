import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,realpathSync,writeFileSync,readFileSync,existsSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {creationTools} from '../../../scripts/creation-tools.mjs';
import {composeShot,frameShot} from '../../../integrations/skills/ga-threejs/references/composition.mjs';
import {gamePlan} from '../lib/creation/game-plan.mjs';
import {designReading} from '../lib/creation/design-reading.mjs';
import {createPlayObserver} from '../lib/creation/play-host.mjs';

function workspace(t){
  const ws=realpathSync(mkdtempSync(join(tmpdir(),'ga-production-')));
  t.after(()=>rmSync(ws,{recursive:true,force:true}));
  return ws;
}

test('validate before install, preserve custom files, report morphology and respect overrides',async t=>{
  const game={subject:'小象',mode:'route',coat:'#422100'};
  assert.equal(gamePlan(game).plan.feature,'trunk');
  assert.equal(gamePlan(game).plan.coat,0x422100);
  assert.ok(gamePlan({...game,body:'swimmer'}).warnings.length);
  for(const override of [{body:'toString'},{mode:'jump'},{mode:null},{subject:' '},{pace:Infinity},{pace:2},{title:3},{goal:[]},{coat:'#ggffff'},{shadow:true},{seed:-1}]){
    assert.throws(()=>gamePlan({...game,...override}));
  }
  const ws=workspace(t),host=creationTools(ws);
  const call=opts=>host.call('use_part',{id:'three',game,...opts});
  for(const opts of [{id:'scene'},{query:'jump'},{sketch:'function press(){}'},{game:{}},{scene:{}},{sculpt:false}])
    assert.equal((await call(opts)).isError,true);
  mkdirSync(join(ws,'game'),{recursive:true});
  writeFileSync(join(ws,'game/rules.mjs'),'// My game');
  assert.equal((await call()).isError,true);
  assert.equal(readFileSync(join(ws,'game/rules.mjs'),'utf8'),'// My game');
  assert.ok(!existsSync(join(ws,'game/index.html')));
  assert.ok(!existsSync(join(ws,'game/part-three')));
});

test('CLI plays the same plan through the author tool and rejects a second install',t=>{
  const cwd=workspace(t),args=[fileURLToPath(new URL('../ga.mjs',import.meta.url)),'build-game',
    JSON.stringify({subject:'深海钟',body:'none',mode:'switch',title:'<script>alert(1)'})];
  const run=()=>execFileSync(process.execPath,args,{cwd,encoding:'utf8',stdio:'pipe'});
  assert.equal(JSON.parse(run()).plan.body,'none');
  assert.ok(!readFileSync(join(cwd,'game/index.html'),'utf8').includes('alert(1)'));
  assert.throws(run,/Preserving/);
});

test('default threejs reading leads to retry, win and changed decisions through the rendered board',async t=>{
  const ws=workspace(t),host=creationTools(ws),obs=createPlayObserver();
  t.after(()=>obs.close());
  const {tool,args}=JSON.parse(designReading({genre:'racing',specialty:'threejs'}).content[0].text).art.playable;
  const result=await host.call(tool,args);
  assert.ok(!result.isError,result.content[0].text);
  const steps=['1','1','1','1','3','5','1','3','5','3','1','2','4','5'].map(key=>({key}));
  const {observations:o}=await obs.observe(ws,{entry:'game/index.html',steps,frame:true});
  assert.deepEqual(o.errors,[]);
  assert.ok(!o.blocked?.length);
  const states=o.states.map(q=>JSON.parse(q.state));
  assert.deepEqual(states.filter(s=>s.outcome!=='playing').map(s=>[s.level,s.outcome]),
    [[1,'lost'],[1,'won'],[2,'lost'],[2,'won']]);
  // A portrait path winds toward the distance. Tap the actual third landing.
  const plan=gamePlan(args.game).plan,aspect=390/844;
  const shot=composeShot(plan,aspect),{aim,width}=frameShot(shot,plan,aspect);
  const [x,y,z]=shot.slots[2].map((v,i)=>v-aim[i]);
  const {yaw,elevation}=shot;
  const point=[195+(x*Math.cos(yaw)-z*Math.sin(yaw))*390/width,
    422-((y+.28*shot.size)*Math.cos(elevation)-(x*Math.sin(yaw)+z*Math.cos(yaw))*Math.sin(elevation))*390/width].map(Math.round);
  const {observations:mobile}=await obs.observe(ws,{entry:'game/index.html',device:'phone',steps:[{point}],frame:true});
  assert.deepEqual(mobile.errors,[]);
  const reached=JSON.parse(mobile.states.at(-1).state);
  assert.equal(reached.event?.index,2);
  assert.equal(reached.score,1);
});

test('phone can wait, retry and dispatch on time without a keyboard',async t=>{
  const ws=workspace(t),host=creationTools(ws),obs=createPlayObserver();
  t.after(()=>obs.close());
  const game={subject:'工作台',body:'none',mode:'queue',setting:'workshop'};
  const result=await host.call('use_part',{id:'three',game});
  assert.ok(!result.isError,result.content[0].text);
  const steps=['.wait','.wait','.wait',{point:[195,600]},...['1','2','3','1','2','3','4','1','1','4','5','2','3','1'].map(key=>({key}))];
  const {observations:o}=await obs.observe(ws,{entry:'game/index.html',device:'phone',steps,frame:true});
  assert.deepEqual(o.errors,[]);
  const states=o.states.map(q=>JSON.parse(q.state));
  assert.equal(states[1].time,1);
  assert.equal(states[3].outcome,'lost');
  assert.equal(states[4].time,0);
  assert.deepEqual(states.filter(s=>s.outcome==='won').map(s=>s.level),[1,2,3]);
});

test('authored schedules reject impossible deadlines and run the accepted orders',async t=>{
  const {createRules}=await import('../../../integrations/skills/ga-threejs/references/rules.mjs');
  const orders=[[[2,3],[1,4]],[[2,4],[1,1]],[[2,5],[1,3,2],[2,3]]];
  const input={subject:'游乐园',body:'none',mode:'queue',orders};
  const {plan}=gamePlan(input);
  assert.throws(()=>gamePlan({...input,mode:'timing'}),/queue/);
  const impossible=[orders[0],[[2,2],[1,2]],orders[2]];
  assert.throws(()=>createRules({...plan,orders:impossible}),/level 2 is impossible/);
  const ws=workspace(t),host=creationTools(ws);
  const receipt=await host.call('use_part',{id:'three',game:{...input,orders:impossible}});
  assert.equal(receipt.isError,true);
  assert.equal(existsSync(join(ws,'game/index.html')),false);
  const rules=createRules(plan);
  for(const [level,sequence] of [[0,1],[1,0],[2,1,0]].entries()){
    if(level)rules.press(-1);
    for(const index of sequence)rules.press(index);
    assert.equal(rules.state.outcome,'won');
    assert.equal(rules.state.level,level+1);
  }
  assert.equal(gamePlan({subject:'梦兽',description:'鹿角与蓬松尾',mode:'route'}).plan.feature,'horns');
});

test('build-game --play saves first input frames and an independent replay without replacing the game',t=>{
  const cwd=workspace(t),cli=fileURLToPath(new URL('../ga.mjs',import.meta.url));
  const run=(...args)=>JSON.parse(execFileSync(process.execPath,args,{cwd,encoding:'utf8',stdio:'pipe'}));
  const {play}=run(cli,'build-game',JSON.stringify({subject:'飞鸟',mode:'route',layout:'rise'}),'--play');
  assert.equal(play.complete,true);
  assert.notEqual(play.initial,play.after);
  for(const shot of [play.opening,play.frame])assert.ok(readFileSync(join(play.dir,shot)).length>5000);
  const trace=JSON.parse(readFileSync(join(play.dir,play.trace)));
  assert.equal(JSON.parse(trace.states.at(-1).state).event.index,1);
  const entry=fileURLToPath(new URL('../../../scripts/game-anything.mjs',import.meta.url));
  const second=run(entry,'check-play','[{"key":"3"},280]','game/index.html','phone');
  assert.notEqual(second.dir,play.dir);
  assert.equal(JSON.parse(second.states.at(-1).state).score,1);
});

test('native creation previews the new world and a real event, preserving the entry on preview failure',async t=>{
  const ws=workspace(t),host=creationTools(ws),obs=createPlayObserver();
  t.after(()=>obs.close());
  const input={id:'three',game:{subject:'乐器',mode:'switch',layout:'orbit',body:'none'}};
  const result=await host.call('use_part',input,obs);
  const {study}=JSON.parse(result.content[0].text);
  assert.equal(study.play.complete,true);
  assert.equal(study.play.event.index,1);
  assert.equal(study.play.recovery,true);
  assert.equal(study.phone.enteredSecond,true);
  assert.equal(study.retest.args.device,'phone');
  assert.ok(readFileSync(join(ws,study.edit.file),'utf8').includes(study.edit.target));
  assert.deepEqual(result.content.slice(1).map(item=>item.mimeType),['image/jpeg','image/jpeg']);
  assert.notEqual(result.content[1].data,result.content[2].data);
  const second=workspace(t),failed=await creationTools(second).call('use_part',input,{observe(){throw Error('Unavailable');}});
  const saved=JSON.parse(failed.content[0].text).study;
  assert.equal(saved.play.complete,false);
  assert.equal(saved.playedCopy,undefined);
  assert.equal(saved.phone,undefined);
  assert.equal(saved.edit.file,study.edit.file);
  assert.equal(saved.edit.target,study.edit.target);
  assert.ok(readFileSync(join(second,saved.edit.file),'utf8').includes(saved.edit.target));
  assert.ok(existsSync(join(second,'game/index.html')));
});

test('timing retest waits for an observable position, then sends a separate physical key',async t=>{
  const obs=createPlayObserver(),entry='game/index.html';
  t.after(()=>obs.close());
  for(const [layout,mirror,pace,gaze] of [['duet',true,1.35,'almond'],['arc',false,.7,'dot']]){
    const ws=workspace(t),host=creationTools(ws);
    const game={subject:'长尾兽',mode:'timing',layout,mirror,pace,shape:{gaze}};
    const result=await host.call('use_part',{id:'three',game},obs);
    const {study}=JSON.parse(result.content[0].text);
    assert.equal(study.plan.shape.gaze,gaze);
    assert.equal(study.phone.enteredSecond,true);
    const {steps}=study.retest.args;
    assert.equal(steps[0].waitForCursor,Number(steps[1].key)-1);
    const {observations:o}=await obs.observe(ws,{...study.retest.args,frame:false});
    assert.deepEqual(o.errors,[]);
    const aligned=JSON.parse(o.states[1].state);
    assert.equal(aligned.moves,0);
    assert.ok(Number.isFinite(aligned.cursor)&&Math.abs(aligned.cursor-steps[0].waitForCursor)<=.12,
      'The wait must record the matching frame before the physical key');
    assert.equal(JSON.parse(o.states[2].state).outcome,'won');
    assert.equal(JSON.parse(o.states.at(-1).state).level,2);
    for(const step of [{waitForCursor:null},{waitForCursor:1,key:'2'},{waitForCursor:-1}]){
      await assert.rejects(obs.observe(ws,{entry,steps:[step]}),/waitForCursor|one action/);
    }
  }
  const ws=workspace(t);
  mkdirSync(join(ws,'game'));
  writeFileSync(join(ws,entry),'<script>window.gameState={cursor:null}</script>');
  const {observations:o}=await obs.observe(ws,{entry,steps:[{waitForCursor:0},{key:'1'}],frame:false});
  assert.equal(o.states.length,1);
  assert.match(o.errors.join(' '),/Timeout|timeout/);
});

test('CLI accepts the skill example verbatim and keeps both browser traces with retest instructions',t=>{
  const cwd=workspace(t),cli=fileURLToPath(new URL('../ga.mjs',import.meta.url));
  const run=input=>JSON.parse(execFileSync(process.execPath,[cli,'build-game',JSON.stringify(input),'--play'],{cwd,encoding:'utf8',stdio:'pipe'}));
  const game={subject:'小木偶',mode:'timing',layout:'duet',shape:{gaze:'dot',limbs:.88}};
  for(const invalid of [{id:'other',game},{id:'three',game,scene:'other'},{game:{...game,foo:true,bar:true}}]){
    assert.throws(()=>run(invalid),e=>e.status===2);
    assert.equal(existsSync(join(cwd,'game/index.html')),false);
  }
  const study=run({id:'three',game});
  assert.equal(study.play.complete,true);
  assert.equal(study.play.recovery,true);
  assert.equal(study.phone.enteredSecond,true);
  assert.ok(readFileSync(join(cwd,study.edit.file),'utf8').includes(study.edit.target));
  assert.ok(study.refineOptions.some(row=>row.change.token==='mote'));
  assert.ok(study.playedCopy.entry.startsWith('.ga-play-'));
  assert.deepEqual(readFileSync(join(cwd,study.playedCopy.entry)),readFileSync(join(cwd,'game/index.html')));
  assert.equal(study.retest.args.steps[0].waitForCursor,2);
  assert.notEqual(study.play.dir,study.phone.dir);
  const mobile=JSON.parse(readFileSync(join(study.phone.dir,study.phone.trace),'utf8'));
  assert.deepEqual(mobile.steps,study.retest.args.steps);
  assert.equal(JSON.parse(mobile.states.at(-1).state).level,2);
  const observerCli=fileURLToPath(new URL('../../../scripts/game-anything.mjs',import.meta.url));
  const check=JSON.parse(execFileSync(process.execPath,[observerCli,'check-play','--chapters'],{cwd,encoding:'utf8'}));
  assert.equal(check.chapters.complete,true);
  assert.equal(check.chapters.wins.length,3);
  assert.ok(readFileSync(join(check.dir,check.frame)).length>5000);
  assert.ok(readFileSync(join(study.play.dir,study.play.opening)).length>5000);
});
