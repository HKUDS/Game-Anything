import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,realpathSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

test('one project survives MCP restart, CLI replay and verification with changed inputs and files', {timeout:90000},t=>{
  const cwd=realpathSync(mkdtempSync(path.join(tmpdir(),'ga-workspace-')));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const env={...process.env,HOME:cwd,GA_LESSONS_DISABLED:'1'};
  delete env.GA_DEADLINE_MS;
  // Keep the installed browser while isolating the play cache.
  env.PLAYWRIGHT_BROWSERS_PATH=process.env.PLAYWRIGHT_BROWSERS_PATH ||
    path.join(process.env.HOME,process.platform==='darwin'?'Library/Caches/ms-playwright':'.cache/ms-playwright');
  const pkg=process.env.GA_TEST_PACKAGE_ROOT || fileURLToPath(new URL('../../../',import.meta.url));
  function run(file,args,input) {
    const p=spawnSync(process.execPath,[path.resolve(pkg,file),...args],
      {cwd,env,input,encoding:'utf8',timeout:30000,maxBuffer:4000000});
    assert.ifError(p.error);
    assert.equal(p.status,0,p.stderr+' '+p.stdout.slice(0,400));
    return JSON.parse(p.stdout);
  }
  const ga=(...args)=>run('harness/cli/ga.mjs',[...args,'--json']);
  function host(args) {
    const {result}=run('scripts/game-anything.mjs',['play-host'],JSON.stringify({
      id:1,jsonrpc:'2.0',method:'tools/call',params:{name:'play_game',arguments:args}})+'\n');
    assert.ok(!result.isError,result.content[0].text);
    return JSON.parse(result.content[0].text);
  }
  ga('start','demo','Manage a granary','--mode','native','--offline');
  const root=path.join(cwd,'demo'),entry='demo/game/index.html';
  mkdirSync(path.join(root,'game'));
  const html=readFileSync(new URL('./fixtures/toy/game/index.html',import.meta.url),'utf8');
  const edit=value=>writeFileSync(path.join(cwd,entry),html.replace('Day $',value+' Day $'));
  edit('first');
  const view=()=>ga('next','demo','--offline').loop.workspace;
  const a=host({entry,steps:['[data-ga-action=rest]']});
  assert.ok(a.sessionId);
  assert.equal(view().plays[0].id,a.sessionId);
  const manifest=path.join(root,'ga.json');
  const update=fields=>writeFileSync(manifest,JSON.stringify({...JSON.parse(readFileSync(manifest)),...fields}));
  update({entry:'game/index.html',genre:'puzzle',knowledgeGoal:'Manage a granary'});
  edit('second');
  const b=host({entry,replay:a.sessionId,frame:false});
  assert.match(b.comparison.priorAtSplit.text,/first Day 1/);
  assert.match(b.states.at(-1).text,/second Day 1/);
  assert.notEqual(b.build,a.build);
  assert.equal(view().plays.find(p=>p.id===a.sessionId).current,false);
  writeFileSync(path.join(root,'game/other.txt'),'unloaded');
  const c=host({entry,replay:b.sessionId,frame:false});
  assert.equal(c.loadedDigest,b.loadedDigest);
  assert.notEqual(c.build,b.build);
  const d=ga('next','demo','--try','again','--against',a.sessionId);
  assert.match(d.routes[0].before.appeared,/first Day 1/);
  assert.match(d.routes[0].events.at(-1).appeared,/second Day 1/);
  assert.equal(d.build,c.build);
  assert.deepEqual(view().verification,[]);
  const report=ga('verify','demo','--only','launch');
  assert.equal(report.buildDigest,c.build);
  const current=view();
  assert.equal(current.verification[0].scope,'subset');
  assert.ok(current.verification[0].current);
  assert.equal(current.plays[0].against,a.sessionId);
  assert.equal(current.plays[0].replay.repeated,true);
  assert.equal(current.plays[0].replay.beforeBuild,a.build);
  update({title:'Renamed'});
  assert.equal(view().verification[0].current,false);
  assert.equal(view().plays[0].current,false);
  ga('verify','demo','--only','launch');
  const revised=view();
  assert.equal(revised.history[0].runtime,report.runtimeDigest);
  assert.notEqual(revised.history[0].runtime,revised.runtime);
  assert.ok(revised.verification[0].current);

  // Use two real observations with the same manifest to undo and redo from the CLI.
  const original=host({entry,replay:a.sessionId,frame:false});
  edit('final');
  const final=host({entry,replay:original.sessionId,frame:false});
  const back=ga('next','demo','--back',original.sessionId);
  assert.equal(back.build,original.build);
  assert.match(readFileSync(path.join(cwd,entry),'utf8'),/second Day/);
  assert.equal(ga('next','demo','--back',back.undo).build,final.build);
  const again=host({entry,replay:original.sessionId,frame:false});
  assert.equal(again.build,final.build);
  assert.match(again.states.at(-1).text,/final Day 1/);
  assert.equal(ga('verify','demo','--only','launch').buildDigest,again.build);
  assert.ok(view().verification[0].current);
});

test('desktop input, single version store, cache isolation and changed builds',async t=>{
  const {openWorkspace,lastPlay,commitPlay,hostWorkspace,workspaceView}=await import('../lib/creation/workspace.mjs');
  const {playSession}=await import('../lib/creation/session.mjs');
  const root=realpathSync(mkdtempSync(path.join(tmpdir(),'ga-device-')));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const cache=path.join(root,'cache');
  for(const dir of ['production','game']) mkdirSync(path.join(root,dir));
  writeFileSync(path.join(root,'production/flow.json'),JSON.stringify({engine:'creation',created:'before'}));
  writeFileSync(path.join(root,'ga.json'),JSON.stringify({id:'desktop',version:'0.1.0',entry:'game/index.html',platforms:['desktop']}));
  const html=path.join(root,'game/index.html');
  writeFileSync(html,'<button id="hit" onclick="this.textContent=matchMedia(\'(pointer:coarse)\').matches?\'touch\':\'mouse\'">Try</button>');
  const {id,session,routes}=await playSession(root,{cache,input:['#hit'],env:{GA_LESSONS_DISABLED:'1'}});
  assert.equal(routes[0].events.at(-1).appeared,'mouse');
  const w=openWorkspace(root,cache);
  const data=JSON.parse(readFileSync(path.join(session,'play.json')));
  assert.equal(data.files,undefined);
  assert.equal(data.manifest,undefined);
  assert.match(data.version,/^version-/);
  assert.deepEqual(JSON.parse(readFileSync(path.join(w.folder,'last.json'))),{id});
  assert.equal(lastPlay(w.folder).session,session);
  assert.equal((await workspaceView(root,w.build,cache)).plays[0].id,id);
  assert.equal(hostWorkspace(root,'../game/index.html'),undefined);
  writeFileSync(html,'changed');
  assert.throws(()=>commitPlay(w,data),/changed/);
  assert.equal((await workspaceView(root,undefined,cache)).plays[0].current,false);
  writeFileSync(path.join(root,'production/flow.json'),JSON.stringify({engine:'creation',created:'after'}));
  assert.deepEqual((await workspaceView(root,undefined,cache)).plays,[]);
});

test('recovery and play share one version, invalid snapshots never qualify for recovery',async t=>{
  const {lastPlayable,openWorkspace,retainPlayable,projectFolder}=await import('../lib/creation/workspace.mjs');
  const {playSession}=await import('../lib/creation/session.mjs');
  const base=realpathSync(mkdtempSync(path.join(tmpdir(),'ga-recovery-')));
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const root=path.join(base,'demo'),env={GA_LESSON_WORKSPACE:base};
  for(const dir of ['production','game']) mkdirSync(path.join(root,dir),{recursive:true});
  writeFileSync(path.join(root,'production/flow.json'),JSON.stringify({engine:'creation',created:'now'}));
  writeFileSync(path.join(root,'ga.json'),JSON.stringify({id:'test',version:'0.1.0',entry:'game/index.html'}));
  writeFileSync(path.join(root,'game/index.html'),'<button id="x">Turn</button>');
  const {session}=await playSession(root,{env,input:['#x']});
  const {version}=JSON.parse(readFileSync(path.join(session,'play.json')));
  const folder=projectFolder(root,base);
  const {manifest,build,runtime,files}=openWorkspace(root, path.dirname(folder));
  retainPlayable(root,folder,manifest,{build,runtime,result:'PASS',route:'play'},env,files);
  const saved=lastPlayable(root,env);
  assert.equal(saved.snapshot,path.join(folder,version));
  assert.equal(saved.build,build);
  writeFileSync(path.join(saved.snapshot,'game/index.html'),'changed');
  assert.equal(lastPlayable(root,env),undefined);
});


test('an old guest route remains discoverable and can be replayed on the edited current build',async t=>{
  const {openWorkspace,pinPlayerBuild,workspaceView,lastPlay}=await import('../lib/creation/workspace.mjs');
  const {replayBook}=await import('../lib/creation/replay.mjs');
  const {createPlayObserver,playReceipt}=await import('../lib/creation/play-host.mjs');
  const root=realpathSync(mkdtempSync(path.join(tmpdir(),'ga-guest-recheck-')));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const cache=path.join(root,'cache');
  for(const dir of ['production','game'])mkdirSync(path.join(root,dir));
  writeFileSync(path.join(root,'production/flow.json'),JSON.stringify({engine:'creation',created:'guest-recheck'}));
  writeFileSync(path.join(root,'ga.json'),JSON.stringify({id:'test',version:'0.1.4',entry:'game/index.html'}));
  const edit=label=>writeFileSync(path.join(root,'game/index.html'),
    `<button id="go" style="width:200px;height:120px" onclick="this.textContent='${label}'">Start</button>`);
  edit('original');
  const original=openWorkspace(root,cache),pinned=pinPlayerBuild(original);
  const observer=createPlayObserver();t.after(()=>observer.close());
  const before=await observer.observe(pinned.directory,{entry:'game/index.html',steps:[{point:[50,50]}],frame:false});
  assert.deepEqual(before.observations.errors,[]);
  const guest=replayBook().record(before.observations,undefined,pinned.work,before.image,before.captures);
  assert.equal(lastPlay(original.folder),undefined);
  edit('revised');
  const current=openWorkspace(root,cache);
  const book=replayBook();
  // Empty author observations must not hide the player's original input.
  for(let n=0;n<6;n++){
    const sample=await observer.observe(root,{entry:'game/index.html',steps:[],frame:false});
    book.record(sample.observations,undefined,current,sample.image,sample.captures);
  }
  const view=await workspaceView(root,current.build,cache);
  assert.equal(view.plays.some(row=>row.id===guest.sessionId),false);
  assert.equal(view.replayCwd,root);
  const candidate=view.staleGuestPlays[0];
  assert.equal(candidate.id,guest.sessionId);
  assert.equal(candidate.player,'guest');
  assert.equal(candidate.current,false);
  assert.deepEqual(candidate.replayedBy,[]);
  assert.deepEqual(candidate.replayRequest,{entry:'game/index.html',replay:guest.sessionId,frame:true});
  const receipt=playReceipt({entry:current.entry},current);
  assert.equal(receipt.playerAttempt.current,false);
  assert.deepEqual(receipt.playerAttempt.replayRequest,candidate.replayRequest);
  const args=book.resolve(candidate.replayRequest,current);
  assert.deepEqual(args.steps,[{point:[50,50]}]);
  const sample=await observer.observe(root,args);
  const replay=book.record(sample.observations,candidate.id,current,sample.image,sample.captures);
  assert.equal(replay.comparison.repeated,true);
  assert.equal(replay.comparison.sameInputs,true);
  assert.equal(replay.comparison.buildChanged,true);
  assert.equal(replay.comparison.beforeBuild,original.build);
  assert.equal(replay.comparison.afterBuild,current.build);
  assert.deepEqual(replay.comparison.completed,{before:true,after:true});
  assert.equal(replay.comparison.priorAtSplit.text,'original');
  assert.equal(replay.states.at(-1).text,'revised');
  const latest=await workspaceView(root,current.build,cache);
  assert.deepEqual(latest.staleGuestPlays[0].replayedBy,[replay.sessionId]);
  assert.equal(latest.plays[0].current,true);
  assert.equal(latest.plays[0].replay.afterBuild,current.build);
  assert.equal(latest.plays[0].replay.repeated,true);
  assert.deepEqual(latest.verification,[]);
});
