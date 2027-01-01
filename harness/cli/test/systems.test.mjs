import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {projectHost} from '../../capabilities/index.mjs';
const host=projectHost();
function build(t,tool,input){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-'+tool+'-'));
  t.after(()=>fs.rmSync(root,{force:true,recursive:true}));
  const dir=path.join(root,'kit');
  host.compose({jobs:[{tool,input}]},{out:dir});
  return name=>path.join(dir,tool,name);
}
import {execFileSync} from 'node:child_process';

test('motion rejects tracking loss and invalid skeleton references',async t=>{
  const p=build(t,'mocap'),{clean,config}=await import(p('capture.mjs'));
  assert.throws(()=>clean([{},{},{}]),/marker/);
  const input=structuredClone(config);
  input.bones[0].parent='Forearm';
  assert.throws(()=>host.invoke('mocap','build',input),/parent/);
});

test('original marker video to cleaned arm poses and facial playback',{
  skip:!process.env.FFMPEG||!process.env.GODOT
},async t=>{
  const p=process.env.CAPTURE_OUT?name=>path.join(process.env.CAPTURE_OUT,name):build(t,'mocap');
  const {extract,config}=await import(p('capture.mjs'));
  const {width,height}=config;
  const frames=[];
  for(let i=0;i<24;i++){
    const bytes=Buffer.alloc(width*height*3,16);
    const points=[[100,130],[165,140-i*2],[220,164-i*4],[87,60],[87,68+Math.round(i*18/23)]];
    for(const [n,[x,y]] of points.entries()){
      if(n===2&&i===10)continue;
      for(let u=x-3;u<=x+3;u++)for(let v=y-3;v<=y+3;v++)
        bytes.set(config.markers[n].rgb,3*(v*width+u));
    }
    frames.push(bytes);
  }
  execFileSync(process.env.FFMPEG,['-loglevel','error','-n','-f','rawvideo','-pix_fmt','rgb24','-s',width+'x'+height,
    '-r','24','-i','pipe:0','-c:v','ffv1',p('original.mkv')],{input:Buffer.concat(frames)});
  const take=await extract(p('original.mkv'),process.env.FFMPEG);
  const duplicate=Buffer.from(frames[0]);
  for(let i=0;i<25;i++)duplicate.set(config.markers[0].rgb,3*(width*20+20+i));
  execFileSync(process.env.FFMPEG,['-loglevel','error','-n','-f','rawvideo','-pix_fmt','rgb24','-s',width+'x'+height,
    '-r','24','-i','pipe:0','-c:v','ffv1',p('ambiguous.mkv')],{input:Buffer.concat([duplicate,...frames.slice(1,3)])});
  await assert.rejects(extract(p('ambiguous.mkv'),process.env.FFMPEG),/Ambiguous marker shoulder/);
  assert.equal(take.frames.length,24);
  assert.equal(take.repaired,1);
  assert.equal(take.frames[0].face.JawOpen,0);
  assert.equal(take.frames.at(-1).face.JawOpen,1);
  assert(take.frames.at(-1).bones.UpperArm>.4);
  fs.writeFileSync(p('take.json'),JSON.stringify(take),{flag:'wx'});
  const log=execFileSync(process.env.GODOT,['--headless','--path',p(''),'--script','play_capture.gd'],
    {timeout:20000,encoding:'utf8'});
  console.log(log);
  assert.match(log,/samples verified: 72/);
  assert.match(log,/Second rig global rotations verified: 48/);
  const args=['--headless','--path',p(''),'--script','play_capture.gd','--','take.tres','Hero/Rig','Hero/Face'];
  const exported=execFileSync(process.env.GODOT,args,{timeout:20000,encoding:'utf8'});
  console.log(exported);
  assert.match(exported,/with 3 tracks/);
  const animation=fs.readFileSync(p('take.tres'),'utf8');
  assert.match(animation,/Hero\/Rig:UpperArm/);
  assert.match(animation,/Hero\/Face:JawOpen/);
  assert.throws(()=>execFileSync(process.env.GODOT,args,{timeout:20000,stdio:'pipe'}),{status:6});
  assert.equal(fs.readFileSync(p('take.tres'),'utf8'),animation);
});

test('OpenXR AR and VR selection and reach limits',()=>{
  assert.equal(host.compose('AR 空间交互').recipe.jobs.find(j=>j.tool==='spatial').input.mode,'ar');
  assert.equal(host.compose('VR').recipe.jobs[0].input.mode,'vr');
  assert.throws(()=>host.invoke('spatial','build',{mode:'vr',reach:-1,grab:'trigger',mask:1}));
});
test('Godot simulated tracked controller against real physics bodies',{skip:!process.env.GODOT},t=>{
  for(const mode of ['ar','vr']){
    const p=build(t,'spatial',{mode,reach:4,grab:'trigger_click',mask:1});
    const result=execFileSync(process.env.GODOT,['--headless','--path',p(''),'--script','check_spatial.gd'],
      {encoding:'utf8',timeout:12000});
    console.log(result);
    assert(result.includes('AR='+(mode==='ar')));
    assert.match(result,/Surface confirmation verified/);
    assert.match(result,/Desktop camera projection verified/);
    assert.match(result,/Two hands, exclusive grab/);
  }
});

import {createHash} from 'node:crypto';
for(const [target,accept,cancel,menu] of [
  ['playstation','Cross','Circle','Options'],['xbox','A','B','Menu'],['switch','A','B','Plus']
])test(target+' local controls, user-bound disk saves, resume and build rejection',async t=>{
  const p=build(t,'consoles');
  const {session,config}=await import(p('console-port.mjs'));
  const storage={
    write(k,v){
      fs.mkdirSync(path.dirname(p(k)),{recursive:true});
      fs.writeFileSync(p(k+'.tmp'),v);fs.renameSync(p(k+'.tmp'),p(k));
    },
    read:k=>fs.existsSync(p(k))?fs.readFileSync(p(k),'utf8'):null
  };
  const player=session(target,'one',storage);
  assert.deepEqual([accept,cancel,menu,'unknown'].map(player.input),['accept','cancel','menu',null]);
  await assert.rejects(player.suspend('x'.repeat(config.quotaBytes)),/budget/);
  assert.equal(player.status(),'active');
  const save=player.suspend({level:8});
  assert.equal(player.input(accept),null);
  await save;
  await assert.rejects(player.resume('two'));
  assert.equal(player.status(),'suspended');
  assert.equal(await session(target,'two',storage).resume('two'),null);
  assert.deepEqual(await player.resume('one'),{level:8});
  assert.deepEqual(await session(target,'one',storage).resume('one'),{level:8});
  const {preflight}=await import(p('console-check.mjs'));
  const bytes=fs.readFileSync(p('console-port.mjs'));
  const metadata={target,saveVersion:1,storageBytes:config.quotaBytes,buttons:[accept,cancel,menu],
    userChange:'reopen',suspendTest:'passed',package:'fixture.bin',sha256:createHash('sha256').update(bytes).digest('hex')};
  fs.writeFileSync(p('fixture.bin'),bytes);
  fs.writeFileSync(p('build.json'),JSON.stringify(metadata));
  const check=preflight(p(''),target);
  assert.deepEqual(check.blockers,[]);
  assert(!check.certified&&!check.devkitVerified);
  fs.appendFileSync(p('fixture.bin'),'changed');
  fs.writeFileSync(p('build.json'),JSON.stringify({...metadata,target:'wrong',buttons:[]}));
  assert.deepEqual(preflight(p(''),target).blockers,['Wrong target','Incomplete input map','Build hash mismatch']);
});

test('ten bilingual routes compose without leaking server modules into browser output',async t=>{
  const tools=['hud','commerce','fleet','publishing','social','fairplay','rollout','mocap','spatial','consoles'];
  const zh='背包、商城、专用服务器、创意工坊、好友、反作弊、热更新、面部表演、头显、主机适配';
  const en='HUD, IAP, dedicated server, Steamworks, party invites, fair play, crash reports, mocap, OpenXR, Xbox';
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-systems-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const out=path.join(dir,'composed');
  const kit=host.compose(zh,{out});
  assert.deepEqual(kit.builds.map(x=>x.tool),tools);
  assert.equal(host.compose(en).digest,kit.digest);
  assert.deepEqual(host.compose('HUD, without payments or Steamworks').browser,['hud']);
  const web=await import(path.join(out,'web/index.mjs'));
  assert.deepEqual(Object.keys(web),['commerce','consoles','hud']);
  for(const name of fs.readdirSync(path.join(out,'web')))
    assert.doesNotMatch(fs.readFileSync(path.join(out,'web',name),'utf8'),/node:|function notify\(/);
  const options=kit.recipe.jobs[0].input;
  options.skills.reverse();
  assert.throws(()=>host.invoke('hud','build',options),/prerequisites/);
});

test('explicit recovery, migration and failure isolation for all console profiles',async t=>{
  for(const target of ['playstation','xbox','switch']){
    const input=host.compose({jobs:[{tool:'consoles'}]}).recipe.jobs[0].input;
    const p=build(t,'consoles',{...input,version:2}),{session}=await import(p('console-port.mjs'));
    const store=new Map(),key=target+'/u/progress';
    const storage={read:k=>store.get(k)??null,write:(k,v)=>store.set(k,v)};
    const options={backup:true,migrate:s=>({level:s.round}),validate:s=>Number.isInteger(s.level)};
    const port=()=>session(target,'u',storage,options);
    store.set(key,JSON.stringify({target,user:'u',version:1,snapshot:{round:3}}));
    assert.deepEqual(await port().resume('u'),{level:3});
    await port().suspend({level:4});
    store.set(key,'corrupt');
    const active=port();
    await assert.rejects(active.resume('u'));
    await assert.rejects(active.resume('v',{previousSave:true}));
    assert.deepEqual(await active.resume('u',{previousSave:true}),{level:3});
    await active.suspend({level:5});
    assert.deepEqual(await port().resume('u'),{level:5});
    await assert.rejects(port().suspend({bad:true}),/Invalid save/);
    assert.equal(JSON.parse(store.get(key+'.previous')).snapshot.round,3);
  }
});

test('external landmark CLI interpolates gaps and refuses to replace an edited take',t=>{
  const p=build(t,'mocap');
  const row={shoulder:[0,0],elbow:[10,0],wrist:[20,0],upperLip:[2,2],lowerLip:[2,12]};
  fs.writeFileSync(p('points.json'),JSON.stringify([row,{...row,wrist:null},row]));
  const run=()=>execFileSync(process.execPath,[p('capture.mjs'),p('points.json'),p('take.json'),'--landmarks'],{stdio:'pipe'});
  run();
  assert.equal(JSON.parse(fs.readFileSync(p('take.json'))).repaired,1);
  fs.appendFileSync(p('take.json'),' ');
  assert.throws(run);
  assert(fs.readFileSync(p('take.json'),'utf8').endsWith(' '));
});

import {buildForRequest,stageKit,projectKit,localKitFiles} from '../../capabilities/creation.mjs';
import {callbacks} from '../../capabilities/bindings.mjs';
import {digest} from '../lib/project/core/contracts.mjs';

test('verified Web upgrade preserves author edits, history and a removable shop link',t=>{
  const parent=fs.mkdtempSync(path.join(os.tmpdir(),'ga-version-'));
  t.after(()=>fs.rmSync(parent,{recursive:true,force:true}));
  const root=path.join(parent,'game-project');
  const p=name=>path.join(root,name);
  for(const d of ['game','production'])fs.mkdirSync(p(d),{recursive:true});
  fs.writeFileSync(p('ga.json'),JSON.stringify({entry:'game/index.html'}));
  const html='<body><div data-ga-shop></div><script>window.game={}</script></body>';
  fs.writeFileSync(p('game/index.html'),html);
  const previous=buildForRequest('HUD, IAP');
  const bundle=previous.results.get('hud');
  const older=bundle.files.find(f=>f.name==='interface.mjs').content+='\n// previous version';
  previous.web.find(f=>f.tool==='hud').content=older;
  previous.summary.builds.find(b=>b.tool==='hud').buildDigest=bundle.buildDigest=digest(bundle.files);
  previous.summary.digest=digest([previous.recipe.jobs,previous.summary.builds]);
  const id=stageKit(root,previous),directory='production/kit-'+id;
  const flow=p('production/flow.json');
  fs.writeFileSync(flow,JSON.stringify({version:9,creationKit:id,history:['first']}));
  fs.cpSync(p(directory+'/web'),p('game/ga-tools'),{recursive:true});
  const linked=callbacks(root,{...previous.summary,directory,state:'installed'},previous.recipe,{install:true,bind:true});
  assert.ok(linked.available.includes('commerce'));
  fs.appendFileSync(p('game/index.html'),'<!-- mine -->');
  const upgrade=(preview=false)=>projectKit(root,{upgrade:true,preview});
  assert.equal(upgrade(true).state,'ready');
  assert.equal(fs.readdirSync(parent).length,1);
  const module=p('game/ga-tools/interface.mjs');
  fs.appendFileSync(module,'// author');
  assert.match(upgrade().action,/Edited module/);
  assert.ok(fs.readFileSync(module,'utf8').endsWith('// author'));
  fs.writeFileSync(module,older);
  const result=upgrade();
  assert.equal(result.state,'upgraded',result.action);
  assert.equal(fs.readFileSync(p(result.archive+'/ga-tools/interface.mjs'),'utf8'),older);
  assert.deepEqual(JSON.parse(fs.readFileSync(flow)).history,['first']);
  assert.equal(upgrade().state,'current');
  assert.equal(projectKit(root).callbacks.state,'linked');
  assert.equal(projectKit(root,{undo:true}).callbacks.state,'disabled');
  assert.equal(fs.readFileSync(p('game/index.html'),'utf8'),html+'<!-- mine -->');
  assert.ok(localKitFiles(root).has(result.destination+'/callbacks.json'));
  assert.ok(!fs.existsSync(p(directory+'/callbacks.json')));
});

test('local console qualification runs all profiles on disk and blocks overlapping writers',async t=>{
  const p=build(t,'consoles');
  const report=JSON.parse(execFileSync(process.execPath,[p('console-lab.mjs')]));
  assert.deepEqual(report.map(r=>r.target).sort(),['playstation','switch','xbox']);
  assert.ok(report.every(r=>r.checks.length===10&&!r.certified));
  const {lifecycle}=await import(p('console-port.mjs'));
  let saves=0;
  const host=lifecycle('xbox',{read:()=>'{',write:()=>saves++},{snapshot:()=>({}),restore:()=>{},pause:()=>{}});
  await assert.rejects(host.dispatch({type:'open',owner:'p'}));
  await host.dispatch({type:'reconnect',owner:'p'});
  assert.equal(host.input('p','A'),null);
  await host.dispatch({type:'signout',owner:'p'});
  assert.equal(saves,0);
});

test('3D retargeting uses local space, validates channels and rejects collapsed bones',async t=>{
  const p=build(t,'mocap'),{body}=await import(p('body.mjs'));
  const rig=[{name:'Arm',from:'a',to:'b',axis:[1,0,0],parent:'root'},
    {name:'Elbow',from:'b',to:'c',axis:[1,0,0],parent:'Arm'}];
  const frames=Array.from({length:5},()=>({points:{a:[0,0,0],b:[0,0,1],c:[0,0,2]},face:{JawOpen:.1}}));
  frames[2].face.JawOpen=1;
  const take=body({fps:24,frames},rig);
  assert.equal(take.frames[2].face.JawOpen,.1);
  assert.deepEqual(take.frames[0].bones.Elbow,[0,0,0,1]);
  assert(Math.abs(take.frames[0].bones.Arm[1]+Math.SQRT1_2)<1e-6);
  frames[0].points.a=[0,0,1];
  assert.throws(()=>body({fps:24,frames},rig),/Collapsed/);
});

import {fileURLToPath} from 'node:url';
test('local Vision tracks a raised arm and three expressions through native export',{
  skip:process.platform!=='darwin'||!process.env.GA_TEST_VISION||!process.env.GODOT||!process.env.FFMPEG
},async t=>{
  const p=build(t,'mocap');
  const bytes=execFileSync(process.execPath,[fileURLToPath(new URL('./fixtures/vision-actor.mjs',import.meta.url))],
    {maxBuffer:40*1024*1024});
  execFileSync(process.env.FFMPEG,['-v','error','-n','-f','rawvideo','-s','720x1080','-pix_fmt','rgb24','-r','12',
    '-i','pipe:0','-c:v','libx264','-pix_fmt','yuv420p',p('actor.mp4')],{input:bytes});
  execFileSync('xcrun',['swiftc','-swift-version','5',p('vision.swift'),'-o',p('vision')]);
  execFileSync(p('vision'),[p('actor.mp4'),'12',p('input.json'),'--face'],{timeout:150000});
  const input=JSON.parse(fs.readFileSync(p('input.json')));
  assert.equal(input.frames.length,12);
  const [first,last]=[input.frames[0].points,input.frames.at(-1).points];
  assert(last.leftHand[1]-first.leftHand[1]>.05);
  assert(Math.abs(last.rightHand[1]-first.rightHand[1])<.05);
  execFileSync(process.execPath,[p('body.mjs'),p('input.json'),p('take.json')]);
  const result=execFileSync(process.env.GODOT,['--headless','--path',p(''),'--script','play_capture.gd','--',
    'hero.tres','Hero/Rig','Hero/Face'],{encoding:'utf8',timeout:20000});
  assert.match(result,/samples verified: 168/);
  assert.match(result,/Second rig global rotations verified: 132/);
  console.log(result);
});

test('native console profiles compile and reject late callbacks without exceptions or RTTI',{
  skip:!process.env.GA_TEST_CPP
},t=>{
  const p=build(t,'consoles');
  execFileSync(process.env.GA_TEST_CPP,['-std=c++17','-Wall','-Wextra','-Werror','-pedantic',
    '-fno-exceptions','-fno-rtti',p('console_probe.cpp'),'-o',p('probe')]);
  const result=execFileSync(p('probe'),[],{encoding:'utf8'});
  for(const target of ['playstation','xbox','switch'])assert(result.includes(target+' local C++ lifecycle passed'));
  console.log(result);
});

test('a repeated foreground notification keeps unsaved progress for each profile',async t=>{
  const p=build(t,'consoles'),{config,lifecycle}=await import(p('console-port.mjs'));
  const {disk}=await import(p('console-lab.mjs'));
  for(const {target} of config.profiles){
    const store=disk(p(target+'.sqlite'));
    t.after(()=>store.close());
    let stage=0,paused=true;
    const host=lifecycle(target,store,{pause:v=>{paused=v;},snapshot:()=>({stage}),restore:s=>{stage=s?.stage??0;}});
    const send=type=>host.dispatch({type,owner:'p'});
    await send('open');
    stage=5;await send('suspend');stage=0;await send('resume');
    assert.equal(stage,5);
    stage=9;await send('resume');
    assert.equal(stage,9);
    assert.equal(paused,false);
    await send('signout');await send('open');
    assert.equal(stage,9);
  }
});

test('shop-only undo keeps author changes when the mount point was removed',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-shop-undo-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  for(const dir of ['production','game'])fs.mkdirSync(path.join(root,dir));
  const entry=path.join(root,'game/index.html');
  fs.writeFileSync(path.join(root,'ga.json'),JSON.stringify({entry:'game/index.html'}));
  const html='<body><div data-ga-shop></div><script>window.game={state:()=>({})}</script></body>';
  fs.writeFileSync(entry,html);
  const creationKit=stageKit(root,buildForRequest('IAP'));
  fs.writeFileSync(path.join(root,'production/flow.json'),JSON.stringify({version:9,creationKit}));
  assert.equal(projectKit(root,{bind:true,install:true}).callbacks.state,'linked');
  const edit=text=>text.replace(' data-ga-shop',' class="manual"');
  fs.writeFileSync(entry,edit(fs.readFileSync(entry,'utf8')));
  assert.equal(projectKit(root,{undo:true}).callbacks.state,'disabled');
  assert.equal(fs.readFileSync(entry,'utf8'),edit(html));
});
