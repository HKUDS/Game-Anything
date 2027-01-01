import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {spawn} from 'node:child_process';
import {installSkills} from '../../../scripts/install-skills.mjs';

function history(t){
  const dir=mkdtempSync(join(tmpdir(),'ga-test-history-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function client(t,existing=false,memory=history(t),runner){
  const ws=mkdtempSync(join(tmpdir(),'ga-browser-'));
  installSkills(ws,{log(){}});
  if(existing)writeFileSync(join(ws,'ga.json'),'{}');
  const config=readFileSync(join(ws,'.codex/config.toml'),'utf8');
  const field=name=>JSON.parse(config.match(new RegExp('^'+name+' = (.*)$','m'))[1]);
  const env={...process.env,GA_LESSON_WORKSPACE:memory,GA_CODEX_PLAYER_SECONDS:'0'};
  const args=field('args');
  if(runner)args.push('--player-runner',runner,'--retest');
  const proc=spawn(field('command'),args,{cwd:field('cwd'),env,stdio:['pipe','pipe','inherit']});
  const lines=createInterface({input:proc.stdout})[Symbol.asyncIterator]();
  t.after(()=>{proc.stdin.end();rmSync(ws,{recursive:true,force:true});});
  let id=0;
  const call=async(name,args={},expectedPreview)=>{
    proc.stdin.write(JSON.stringify({jsonrpc:'2.0',id:++id,method:name?'tools/call':'tools/list',params:{name,arguments:args}})+'\n');
    const {result}=JSON.parse((await lines.next()).value);
    if(!name){
      assert.ok(!Object.hasOwn(result.tools.find(t=>t.name==='play_game').inputSchema.properties,'reference'));
      return result.tools.map(t=>t.name);
    }
    if(name==='use_part'&&args.id==='three'&&!args.include&&!args.sculpt&&!args.game&&!result.isError){
      const image=result.content.find(c=>c.type==='image');
      const modules=JSON.parse(result.content[0].text).localImports.modules;
      assert.ok(modules.every(x=>x.matched),'only explicitly matched modules belong in the renderer menu');
      if(!modules.length)assert.equal(image,undefined);
      if(image){
        assert.ok(image.data.length<65536,'matched frames are bounded');
        assert.equal(image.mimeType,'image/jpeg');
        assert.deepEqual([...Buffer.from(image.data,'base64').subarray(0,3)],[255,216,255]);
      }
    }
    if(expectedPreview){
      const image=result.content.find(c=>c.type==='image');
      assert.equal(image?.data,readFileSync(new URL('../../reuse/community/previews/'+expectedPreview+'.jpg',import.meta.url),'base64'));
    }
    if(name==='play_game'&&result.isError)throw Error(result.content[0].text);
    return JSON.parse(result.content[0].text);
  };
  return {ws,call};
}

test('project verification is scoped to existing projects',async t=>{
  const {call}=client(t,true);
  assert.deepEqual(await call(),['play_game','find_parts','use_part','preview_part','game_media','verify_project','compare_routes','inspect_scene','design_reading']);
  const {readings}=await call('design_reading',{genre:'logic-puzzle',specialty:'input-controls'});
  assert.equal(readings.length,3);
  assert.match(readings[0].body,/core action/);
  assert.match(readings[1].body,/Examples/);
  assert.match(readings[2].body,/name: ga-input-controls/);
  const failure=await call('verify_project');
  assert.equal(failure.state,'unavailable');
});

test('installed host separates imported and called code, preserves faults, and replays the input', {timeout:90000},async t=>{
  const memory=history(t);
  const {ws,call}=client(t,false,memory);
  assert.deepEqual(await call(),['play_game','find_parts','use_part','preview_part','game_media','compare_routes','inspect_scene','design_reading']);
  await assert.rejects(call('play_game',{entry:'game/index.html',reference:'garden'}),/omit reference/);
  const found=await call('find_parts',{query:'朱门入秋'});
  const choice=found.items.find(i=>i.id==='raincourt-camera');
  const camera=await call('use_part',{id:choice.id});
  assert.equal(camera.source,choice.source);
  assert.ok(existsSync(join(ws,camera.evidence,'record.json')));
  assert.equal(camera.three,'./part-three/three.module.js');
  assert.equal(camera.version,'1.0.0');
  assert.equal((await call('use_part',{id:'three'})).code,'EEXIST');
  assert.equal((await call('use_part',{id:'../escape'})).state,'unavailable');
  const html=`<button id="go">move</button><script type="module">
    import * as THREE from '${camera.three}';
    import {sampleShot} from '${camera.imports[0]}';
    window.gameState={partEffect:{id:'raincourt-camera',signal:0,rule:false}};
    document.querySelector('#go').onclick=e=>{
      const camera=new THREE.PerspectiveCamera();
      sampleShot({camera,THREE,shot:{from:[0,0,4],to:[4,0,4],lookFrom:[0,0,0],lookTo:[0,1,0]},progress:1,sway:0});
      window.gameState.partEffect={id:'raincourt-camera',signal:camera.position.x,rule:camera.position.x>=4};
      e.target.textContent='x='+camera.position.x;
    };
  </script>`;
  const file=join(ws,'game/index.html');
  const other=client(t,false,memory);
  const prior=async()=> (await other.call('find_parts',{query:'朱门入秋'})).items
    .find(i=>i.id===choice.id).previouslyExecutedOn;
  assert.equal(await prior(),undefined);
  writeFileSync(file,`<script type="module">
    import * as THREE from '${camera.three}';
    import {createRain} from '${camera.imports[0].replace('camera.mjs','rain.mjs')}';
    createRain({THREE,clock:{value:0},count:10}).update(1);
  </script>`);
  const sibling=await call('play_game');
  assert.match(sibling.design.next.join(' '),/No verified entry call/);
  assert.deepEqual(sibling.check.parts,[{id:choice.id,status:'not loaded on this route'}]);
  assert.ok(sibling.components.some(i=>i.file.endsWith('rain.mjs')&&i.called>0&&!i.selectedEntry));
  assert.equal(await prior(),undefined);
  writeFileSync(file,html.replace('/three.module.js','/extra/three.module.js'));
  const broken=await call('play_game',{steps:['#go']});
  assert.equal(broken.check.offline,false);
  assert.equal(broken.diagnoses[0].signature,'script-extra-directory');
  writeFileSync(file,html);
  const coverage=r=>r.components.find(c=>c.file.endsWith('/camera.mjs'));
  const initial=await call('play_game',{frame:false});
  assert.equal(coverage(initial).called,0);
  assert.equal(initial.check.parts[0].status,'loaded, no call observed');
  const after=await call('play_game',{replay:broken.runId});
  assert.ok(coverage(after).inputWindows.some(w=>w.step===0 && w.first>0 && w.names.includes('sampleShot')));
  assert.deepEqual(after.design.partLinks[0].changes,[{step:0,signal:[0,4],rule:[false,true]}]);
  assert.equal(after.check.offline,true);
  assert.equal(initial.check.replayed.after,'x=4');
  assert.deepEqual(initial.check.replayed.cleared,['script-extra-directory']);
  assert.equal(after.comparison.sameInputs,true);
  assert.equal(after.check.kind,'repeat');
  assert.equal(after.after.text,'x=4');
  assert.ok(coverage(after).names.includes('sampleShot'));
  assert.equal(after.check.parts[0].status,'called');
  assert.ok(existsSync(join(ws,after.check.frame)));
  assert.ok(existsSync(join(ws,broken.check.frame)));
  assert.equal(coverage(initial).sha256,coverage(after).sha256);
  assert.equal(await prior(),after.build);
});

test('a clean exact replay promotes only the recognized fault to a shared author history',async t=>{
  const memory=history(t);
  const fixture=(name,dir)=>{
    const {ws,call}=client(t,false,dir);
    mkdirSync(join(ws,'game'));
    const file=join(ws,'game/index.html');
    const build=bad=>writeFileSync(file,`<button id="go">${name}</button><script>const ${name}=3;
      ${bad?'const '+name+'=4;':''}
      document.querySelector('button').onclick=e=>e.target.textContent=${name};</script>`);
    build(true);
    return {build,play:(steps=['#go'])=>call('play_game',{steps})};
  };
  const first=fixture('flagstone',memory);
  const broken=await first.play();
  assert.equal(broken.diagnoses[0].signature,'duplicate-binding');
  assert.equal(broken.diagnoses[0].previouslyClearedOn,undefined);
  first.build(false);
  const repaired=await first.play([]);
  assert.deepEqual(repaired.check.replayed.cleared,['duplicate-binding']);
  assert.equal(repaired.check.replayed.after,'3');
  const next=await fixture('vessel',memory).play();
  assert.equal(next.diagnoses[0].previouslyClearedOn,repaired.build);
  assert.ok(!JSON.stringify(next).includes('flagstone'));
  assert.equal((await fixture('plume',history(t)).play()).diagnoses[0].previouslyClearedOn,undefined);
});

test('intro waits preserve elapsed time, capture position and the original observer budget',async()=>{
  const {splitWaits}=await import('../lib/creation/play-host.mjs');
  assert.deepEqual(splitWaits([5200,{wait:5600,capture:true}]),[5000,200,5000,{wait:600,capture:true}]);
  const mixed=[{wait:5600,key:'Space'},10001,{key:'w',hold:5600},-1,2.5];
  assert.equal(splitWaits(mixed),mixed);
  assert.throws(()=>splitWaits(Array(17).fill(5200)),/32 steps/);
});

test('an engine request reaches the bundled dependency without searching package paths',async t=>{
  const {call,ws}=client(t);
  const first=async query=>{const r=await call('find_parts',{query});return r.engines?.[0]??r.items[0]};
  const engine=await first('three.js 3D rendering scene');
  assert.equal(engine.id,'three');
  assert.equal((await first('Three.js core library runtime offline dependency')).id,'three');
  assert.equal((await first('3D scene physics water boat')).id,'scene');
  assert.notEqual((await first('drag capacity')).id,'three');
  assert.ok(!existsSync(join(ws,'game')));
  const part=await call(engine.take.tool,{id:engine.take.id});
  assert.ok(engine.api.includes(part.imports[0]));
  for(const file of ['three.module.js','three.core.js','LICENSE'])assert.ok(existsSync(join(ws,part.directory,file)));
});

test('a test URL is replayable without changing the normal entry or accepting a new file path',async t=>{
  const {ws,call}=client(t);
  mkdirSync(join(ws,'game'));
  writeFileSync(join(ws,'game/index.html'),'<body><script>document.body.innerText=location.search||"ordinary"</script>');
  const entry='game/index.html?fast=1&seed=7';
  const testRun=await call('play_game',{entry,steps:[42]});
  assert.equal(testRun.check.testEntry,entry);
  assert.equal(testRun.after.text,'?fast=1&seed=7');
  const normal=await call('play_game',{steps:[42]});
  assert.equal(normal.after.text,'ordinary');
  assert.equal(normal.check.testEntry,undefined);
  assert.equal(normal.comparison,undefined);
  assert.equal((await call('play_game',{replay:testRun.runId})).after.text,testRun.after.text);
  for(const bad of ['../game/index.html?fast=1','game/index.html?x=../../outside','game/index.html?x=1?y=2','game/index.html?x=%2F']){
    await assert.rejects(call('play_game',{entry:bad}),/workspace-relative/);
  }
});

test('long automatic replays retain inputs and full states even when the MCP receipt would be compacted',async t=>{
  const {ws,call}=client(t);
  mkdirSync(join(ws,'game'));
  const file=join(ws,'game/index.html');
  const build=label=>writeFileSync(file,'<p>'+'m'.repeat(1200)+label+'</p>');
  const steps=[{key:'Space'},...Array(21).fill(1)];
  build('first');
  await call('play_game',{steps});
  build('second');
  const test=await call('play_game',{steps:[10]});
  const saved=JSON.parse(readFileSync(join(ws,test.check.replayed.evidence,'record.json'),'utf8'));
  assert.deepEqual(saved.steps,steps);
  assert.equal(saved.states.length,steps.length+1);
  assert.ok(saved.states.at(-1).text.length>600);
  assert.equal(saved.receipt,undefined);
});

test('an engine query excludes unrelated meshes, and injected renderer dependencies run offline',async t=>{
  const {ws,call}=client(t);
  const engine=await call('find_parts',{query:'Three.js core library runtime offline dependency'});
  assert.deepEqual(engine.engines.map(x=>x.id),['three']);
  assert.deepEqual(engine.items,[]);
  const results=await call('find_parts',{query:'3D scene physics water boat'});
  const boat=results.items.find(x=>x.id==='relay-fishing-boat');
  assert.ok(boat.dependencies.includes('Three.js'));
  const item=await call('use_part',{id:boat.id});
  assert.equal(item.version,'1.0.0');
  assert.match(item.revision,/^[0-9a-f]{64}$/);
  assert.equal(item.three,'./part-three/three.module.js');
  assert.match(JSON.parse(readFileSync(join(ws,'game/part-three/part.json'))).version,/^r[0-9]+/);
  writeFileSync(join(ws,'game/index.html'),`<body><script type="module">
    import * as THREE from '${item.three}';
    import {create} from '${item.imports[0]}';
    const scene=new THREE.Scene();
    const boat=create({THREE,scene,camera:new THREE.PerspectiveCamera()});
    boat.place(0,0,0,3,0);
    document.body.textContent=scene.children.includes(boat.root)?'placed':'missing';
  </script>`);
  const run=await call('play_game',{steps:[250]});
  assert.deepEqual(run.errors,[]);
  assert.equal(run.after.text,'placed');
  assert.ok(run.components.some(c=>c.selectedEntry&&c.original&&c.names.includes('create')));
});

test('standalone driving keeps a 6900 ms throttle continuous and charges both input slots',async t=>{
  const {ws,call}=client(t);
  mkdirSync(join(ws,'game'));
  writeFileSync(join(ws,'game/index.html'),`<body><script>
    let pressed=0,released=0,start;
    onkeydown=()=>{pressed++;start=performance.now()};
    onkeyup=()=>{released++;document.body.innerText=[pressed,released,performance.now()-start>=6800].join(',')};
  </script>`);
  const steps=[{key:'w',hold:6900}];
  const sample=await call('play_game',{steps});
  assert.equal(sample.after.text,'1,1,true');
  const stored=JSON.parse(readFileSync(join(ws,sample.check.evidence,'record.json')));
  assert.deepEqual(stored.steps,steps);
  assert.ok(stored.timing.observationBudgetMs<=45000);
  await assert.rejects(call('play_game',{steps:[...steps,...Array(31).fill(1)]}),/32 inputs/);
  await assert.rejects(call('play_game',{steps:[{keys:['w','a'],hold:10001}]}),/Invalid hold/);
});

test('local parameter changes reuse the same entry while unrelated navigation cannot pass as offline play',async t=>{
  const {ws,call}=client(t);
  mkdirSync(join(ws,'game'));
  writeFileSync(join(ws,'game/index.html'),`<button onclick="location.search='?alt'">compare</button>
    <a id="other" href="other.html">other</a><a id="external" href="https://example.invalid/">external</a>
    <script>if(location.search==='?alt')document.body.innerText='alternate'</script>`);
  writeFileSync(join(ws,'game/other.html'),'outside-entry');
  const changed=await call('play_game',{steps:['button',250]});
  assert.equal(changed.check.offline,true);
  assert.equal(changed.after.text,'alternate');
  for(const link of ['#other','#external']){
    const denied=await call('play_game',{steps:[link,250]});
    assert.equal(denied.check.offline,false);
    assert.ok(denied.blocked.some(e=>e.type==='document'));
    assert.ok(denied.errors.some(e=>e.includes('Blocked navigation')));
    assert.doesNotMatch(denied.after.text,/outside-entry/);
  }
});

test('a component demo runs using the shared engine without earning game reuse credit', {timeout:60000},async t=>{
  const memory=history(t);
  const {ws,call}=client(t,false,memory);
  const other=client(t,false,memory);
  const query='雨滴和地面溅水';
  const [match]=(await call('find_parts',{query})).items;
  assert.equal(match.id,'raincourt-rain');
  const part=await call('use_part',{id:match.id});
  assert.ok(part.example);
  const demo=await call('play_game',{entry:part.example,steps:['#density']});
  assert.deepEqual(demo.errors,[]);
  assert.equal(demo.check.offline,true);
  assert.match(demo.after.text,/3600 particles/);
  assert.ok(demo.components.some(c=>c.selectedEntry && c.original && c.called>0));
  assert.equal(demo.check.player,undefined);
  assert.equal((await other.call('find_parts',{query})).items[0].previouslyExecutedOn,undefined);
  const existing=join(ws,'game/preview-raincourt-camera.html');
  writeFileSync(existing,'author owned');
  const camera=await call('use_part',{id:'raincourt-camera'});
  assert.equal(camera.example,undefined);
  assert.equal(readFileSync(existing,'utf8'),'author owned');
});

test('a queue example includes its packaged starting snapshot without enabling workspace JSON',async t=>{
  const {call}=client(t);
  const part=await call('use_part',{id:'playcraft-preemptive-queue'});
  const demo=await call('play_game',{entry:part.example,steps:['#tick']});
  assert.deepEqual(demo.errors,[]);
  assert.equal(demo.check.offline,true);
  assert.match(demo.after.text,/第 1 轮/);
});

test('scene sampling and two-route comparison work without a manifest or an invited player',async t=>{
  const {call,ws}=client(t);
  mkdirSync(join(ws,'game'));
  writeFileSync(join(ws,'game/index.html'),`<body><canvas width="600" height="50"></canvas><button onclick="this.innerText='take'">pick</button>`);
  const inspect=await call('inspect_scene',{device:'phone',steps:['button']});
  assert.equal(inspect.viewport.width,390);
  assert.ok(inspect.display.profile.samples>0);
  assert.equal(inspect.display.canvases[0][0],600);
  assert.equal(inspect.after.text,'take');
  assert.ok(existsSync(join(ws,inspect.evidence,'frame.jpg')));
  const routes=await call('compare_routes',{routes:[['button'],[150]]});
  assert.equal(routes.replayRequest.replay.length,2);
  const repeat=await call('compare_routes',routes.replayRequest);
  assert.equal(repeat.replayRequest.entry,'game/index.html');
});

test('a temporary preview never writes game files or teaches reuse; only a repaired input does',async t=>{
  const memory=history(t);
  const {ws,call}=client(t,false,memory),other=client(t,false,memory);
  const id='earcraft-result-feedback';
  const recalled=async()=> (await other.call('find_parts',{query:'交互反馈'})).items.find(x=>x.id===id);
  const preview=await call('preview_part',{id,steps:['[data-cue=good]']});
  assert.deepEqual(preview.errors,[]);
  assert.match(preview.after.text,/上行双音/);
  assert.ok(!existsSync(join(ws,'game')));
  assert.equal((await recalled()).previouslyExecutedOn,undefined);
  const part=await call('use_part',{id});
  const code=`<button>Go</button><output></output><script type="module">
    import {createFeedback} from '${part.imports[0]}';
    const button=document.querySelector('button'),element=document.querySelector('output');
    button.onclick=()=>{ACTION};
  </script>`;
  const file=join(ws,'game/index.html');
  writeFileSync(file,code.replace('ACTION',''));
  const prior=await call('play_game',{steps:['button']});
  assert.equal((await recalled()).observedDuringInputOn,undefined);
  writeFileSync(file,code.replace('ACTION',"createFeedback({element}).show('accepted')"));
  const current=await call('play_game',{replay:prior.runId});
  assert.match(current.after.text,/accepted/);
  const receipt=await recalled();
  assert.equal(receipt.observedDuringInputOn,current.build);
  assert.equal(receipt.integrationCheck.build,current.build);
  assert.ok(!JSON.stringify(receipt).includes('accepted'));
});

test('normal play leaves design terms alone until an explicit comparison search',async t=>{
  const {ws,call}=client(t);
  mkdirSync(join(ws,'game'));
  const file=join(ws,'game/index.html');
  await assert.rejects(call('play_game',{entry:'http://127.0.0.1:8765/game/index.html'}),/workspace file/);
  writeFileSync(join(ws,'game/check.html'),'<button>排队</button>');
  const guessed=await call('play_game',{entry:'game/check.html'});
  if(guessed.after.text!=='排队')assert.equal(guessed.diagnoses[0].signature,'missing-charset');
  writeFileSync(file,'<meta charset="utf-8"><button>排队</button>');
  const first=await call('play_game',{steps:['button']});
  assert.equal(first.after.text,'排队');
  assert.equal(first.check.localGameHubMatches,undefined);
  const record=JSON.parse(readFileSync(join(ws,first.check.evidence,'record.json')));
  assert.equal(record.localGameHubMatches,undefined);
  assert.ok((await call('find_parts',{query:'排队'})).items.some(row=>row.id==='playcraft-preemptive-queue'));
  assert.equal((await call('find_parts',{query:'抢修任务插队'})).items[0].id,'playcraft-preemptive-queue');
  assert.equal((await call('play_game')).check.localGameHubMatches,undefined);
  assert.ok(!existsSync(join(ws,'game/part-playcraft-preemptive-queue')));
  writeFileSync(file,'<button>Use paint</button>');
  assert.equal((await call('play_game')).check.localGameHubMatches,undefined);
});

test('offline discovery separates indexed downloads from installed code and engines',async t=>{
  const {ws,call}=client(t);
  for(const query of ['育花','orbital deliveries with fuel']){
    assert.equal((await call('find_parts',{query})).agx,undefined);
  }
  for(const [query,id] of [['乌篷船','b86d352f00ce222a'],['萤火虫群','c8fdac1c5d5e1bcc']]){
    const {agx,items}=await call('find_parts',{query});
    assert.equal(agx.state,'indexed');
    assert.equal(agx.downloadRequired,true);
    assert.equal(agx.items[0].id,id);
    assert.ok(!items.some(item=>item.id===id));
  }
  for(const [query,id] of [['rain shader particles weather atmosphere audio','raincourt-rain'],['three.js water park scene riding slides particles audio','hub-water'],['火花粒子反弹','hub-spark-burst']]){
    assert.equal((await call('find_parts',{query})).items[0].id,id);
  }
  const lighting=await call('find_parts',{query:'3D forest camera lighting'});
  assert.ok(lighting.items.some(row=>row.api.startsWith('createLighting(')&&row.preview));
  const glider=await call('find_parts',{query:'气流盘旋'});
  assert.ok(glider.items.some(row=>row.archiveId==='606400e44c876c84'&&row.preview));
  assert.ok(!glider.agx?.items.some(row=>row.id==='606400e44c876c84'));
  assert.ok(!lighting.agx?.items.some(row=>row.api.startsWith('createTurns(')));
  for(const query of ['三消游戏','渲染科技风发光网格','offline Three.js renderer engine','自行车']){
    assert.equal((await call('find_parts',{query})).agx,undefined);
  }
  assert.ok(!existsSync(join(ws,'game')));
});

test('a startup exception needs an observable action after repair before cross-project recall',async t=>{
  const memory=history(t);
  const initial='<button>Open</button>';
  const bad=initial+'<script>new Bell(); class Bell {}</script>';
  const setup=()=>{
    const {call,ws}=client(t,false,memory);
    mkdirSync(join(ws,'game'));
    const write=html=>writeFileSync(join(ws,'game/index.html'),html);
    write(bad);
    return {write,play:()=>call('play_game',{steps:['button']})};
  };
  const first=setup();
  const failure=await first.play();
  assert.equal(failure.diagnoses[0].signature,'read-before-initialization');
  first.write(initial);
  await first.play();
  const second=setup();
  assert.equal((await second.play()).diagnoses[0].previouslyClearedOn,undefined);
  second.write(initial+'<script>class Bell {} new Bell(); document.querySelector("button").onclick=e=>e.target.textContent="Opened"</script>');
  const fixed=await second.play();
  assert.equal(fixed.after.text,'Opened');
  assert.equal((await setup().play()).diagnoses[0].previouslyClearedOn,fixed.build);
});

test('fresh projects can open a new shared history concurrently without following links',async t=>{
  const root=history(t),shared=join(root,'new');
  const hosts=[client(t,false,shared),client(t,false,shared)];
  for(const names of await Promise.all(hosts.map(host=>host.call())))assert.ok(names.includes('play_game'));
  const {studioContext}=await import('../lib/creation/studio.mjs');
  const linked=join(root,'alias');
  symlinkSync(shared,linked,'dir');
  assert.throws(()=>studioContext(hosts[0].ws,{GA_LESSON_WORKSPACE:linked}),/Invalid private directory/);
});

test('an explicit scene selection shares Three, records each requested module and learns only its called export',async t=>{
  const memory=history(t);
  const {ws,call}=client(t,false,memory);
  const remote='606400e44c876c84';
  for(const include of [[remote],['hub-water','hub-water'],['../a'],['three']]){
    const error=await call('use_part',{id:'three',include});
    assert.ok(error.message.includes('distinct'));
    assert.ok(!existsSync(join(ws,'game')));
  }
  const selected=await call('use_part',{id:'scene',include:['hub-lighting','hub-water']});
  assert.equal(selected.included.length,2);
  assert.ok(selected.included.every(row=>row.evidence&&row.integration&&row.example));
  assert.ok(!existsSync(join(ws,'game/part-scene/assets/three')));
  assert.ok(existsSync(join(ws,'game/part-three/LICENSE')));
  writeFileSync(join(ws,'game/index.html'),`<button>test</button><script type="module">
    import {THREE} from '${selected.imports[0]}';
    import * as shared from '${selected.three}';
    ${selected.included.map(r=>r.integration.split('\n')[0]).join('\n')}
    document.querySelector('button').onclick=e=>{
      if(shared!==THREE)throw Error('duplicate engine');
      const rig=createLighting({THREE});
      e.target.textContent=rig.lamps.length+' lamp';
    };
  </script>`);
  const played=await call('play_game',{steps:['button']});
  assert.deepEqual(played.errors,[]);
  assert.match(played.after.text,/1 lamp/);
  const next=client(t,false,memory);
  for(const id of ['hub-lighting','hub-water']){
    const row=(await next.call('find_parts',{query:id})).items.find(r=>r.id===id);
    assert.equal(row.observedDuringInputOn,id==='hub-lighting'?played.build:undefined);
  }
});

test('adding GameHub parts after first choosing Three keeps the verified renderer intact',async t=>{
  const {ws,call}=client(t);
  const first=await call('use_part',{id:'three'});
  const second=await call('use_part',{id:'three',include:['hub-building','hub-lighting']});
  assert.equal(second.reused,true);
  assert.equal(second.manifestHash,first.manifestHash);
  assert.ok(second.included.length===2&&second.included.every(item=>item.integration&&item.evidence));
  const more=await call('use_part',{id:'three',include:['hub-building','hub-glider']});
  assert.equal(more.included[0].reused,true);
  assert.match(more.included[1].integration,/createGlider/);
  const file=join(ws,'game/part-three/three.module.js');
  writeFileSync(file,'author edits');
  const failed=await call('use_part',{id:'three',include:['hub-water']});
  assert.match(failed.message,/renderer was edited/);
  assert.equal(readFileSync(file,'utf8'),'author edits');
  assert.ok(!existsSync(join(ws,'game/part-hub-water')));
});

test('renderer add-ons resolve only exact static entry imports and retain normal receipts',async t=>{
  const memory=history(t);
  const {ws,call}=client(t,false,memory);
  const engine=await call('use_part',{id:'three',query:'dusk lighting and water reflections'});
  const spec=fn=>engine.localImports.modules.find(row=>row.import.includes('{'+fn+'}')).import;
  const file=join(ws,'game/index.html');
  const local=join(ws,'game/part-hub-lighting');
  assert.ok(!existsSync(local));
  const lamp=spec('createLighting');
  const src=lamp.split("'")[1];
  for(const body of [
    '<script type=module>// '+lamp+'</script>',
    '<script type=module>const s="'+lamp+'"</script>',
    '<script type=module>const load=()=>import("'+src+'")</script>',
    '<script type=importmap>{}</script><script type=module>'+lamp+'</script>',
    '<base href="./"><script type=module>'+lamp+'</script>'
  ]){
    writeFileSync(file,body);
    await call('inspect_scene');
    assert.ok(!existsSync(local));
  }
  writeFileSync(file,'<button>on</button><script type=module src="./game.js"></script>');
  writeFileSync(join(ws,'game/game.js'),engine.api+';'+lamp+spec('createWater')+`
    document.querySelector('button').onclick=e=>e.target.textContent=createLighting({THREE}).lamps.length+' lamp';`);
  const r=await call('play_game',{steps:['button']});
  assert.deepEqual(r.errors,[]);
  assert.equal(r.resolved.length,2);
  assert.ok(existsSync(join(local,'reuse/community/hub-lighting/LICENSE')));
  assert.equal(r.check.parts.find(p=>p.id==='hub-lighting').status,'called');
  assert.equal(r.check.parts.find(p=>p.id==='hub-water').status,'loaded, no call observed');
  assert.equal((await call('play_game',{replay:r.runId})).resolved,undefined);
  const next=client(t,false,memory);
  const menu=(await next.call('use_part',{id:'three',query:'water reflections and dusk lighting'})).localImports.modules;
  assert.equal(menu[0].id,'hub-lighting');
  assert.equal(menu[0].observedDuringInputOn,r.build);
  assert.equal(menu.find(row=>row.id==='hub-water').observedDuringInputOn,undefined);
  assert.ok(menu.every(row=>!row.inspect),'outside installations must not leak paths');
  assert.ok(!existsSync(join(next.ws,'game/part-hub-lighting')));
  const found=async id=>(await next.call('find_parts',{query:id})).items.find(p=>p.id===id);
  assert.equal((await found('hub-lighting')).observedDuringInputOn,r.build);
  assert.equal((await found('hub-water')).observedDuringInputOn,undefined);
  assert.equal((await found('hub-lighting')).replayNote,undefined);
  writeFileSync(file,'<button onclick="this.textContent=1">on</button>');
  const dropped=await call('play_game',{replay:r.runId});
  assert.equal(dropped.check.offline,true);
  assert.equal((await found('hub-lighting')).replayNote.build,dropped.build);
  assert.equal((await found('hub-water')).replayNote,undefined);
});

test('explicit static imports never replace a project folder or resolve before renderer selection',async t=>{
  const {ws,call}=client(t);
  const folder=join(ws,'game/part-hub-water');
  mkdirSync(join(ws,'game'));
  writeFileSync(join(ws,'game/index.html'),'<script type=module>import {createWater} from "./part-hub-water/reuse/community/hub-water/water.mjs";</script>');
  await call('inspect_scene');
  assert.ok(!existsSync(folder));
  await call('use_part',{id:'three'});
  mkdirSync(folder);
  writeFileSync(join(folder,'work'),'keep');
  await call('inspect_scene');
  assert.ok(!existsSync(join(folder,'part.json')));
  assert.equal(readFileSync(join(folder,'work'),'utf8'),'keep');
});

test('renderer keeps needs local, prioritizes relevant imports, and never auto-selects',async t=>{
  const {ws,call}=client(t);
  await call('find_parts',{query:'wood texture'});
  const first=await call('use_part',{id:'three'});
  assert.deepEqual(first.localImports.modules.map(x=>x.id),['hub-material']);
  const second=await call('use_part',{id:'scene',query:'湖面倒影'});
  assert.equal(second.localImports.modules[0].id,'hub-water');
  assert.match(second.localImports.modules[0].renderCost,/twice/);
  assert.ok(!(await call('find_parts',{query:'single-pass water without reflections'})).items.some(r=>r.id==='hub-water'));
  assert.match(second.localImports.modules[0].matched,/^(湖面|倒影)$/);
  assert.ok(!existsSync(join(ws,'game/part-hub-water')));
  assert.ok(!existsSync(join(ws,'game/part-hub-material')));
  const aircraft=await call('use_part',{id:'glider-sailplane'});
  assert.match(aircraft.integration,/item|plane.place/);
  assert.equal(aircraft.example,undefined);
  writeFileSync(join(ws,'game/index.html'),`<div></div><script type=module>
    ${first.api}; const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
    ${aircraft.integration}
    document.querySelector("div").textContent=scene.children.includes(plane.root)?"placed":"missing";
  </script>`);
  const actual=await call('play_game');
  assert.deepEqual(actual.errors,[]);
  assert.equal(actual.after.text,'placed');
});

test('renderer setup and scene titles leave the initial design free of unsolicited assets',async t=>{
  const {ws,call}=client(t);
  const part=await call('use_part',{id:'three'});
  const file=join(ws,'game/index.html');
  assert.deepEqual(part.localImports.modules,[]);
  assert.equal(part.localImports.guide,undefined);
  assert.ok(!existsSync(join(ws,'game/GameHub.md')));
  const head='<meta charset="utf-8"><title>雷雨</title><canvas></canvas>';
  writeFileSync(file,head);
  assert.equal((await call('inspect_scene')).localGameHubMatches,undefined);
  writeFileSync(file,head+'<script type="module">'+part.api+';console.log(THREE.REVISION)</script>');
  const check=await call('inspect_scene');
  assert.equal(check.localGameHubMatches,undefined);
  assert.equal((await call('find_parts',{query:'雨幕着色器'})).items[0].id,'raincourt-rain');
  assert.equal((await call('play_game')).check.localGameHubMatches,undefined);
  assert.ok(!existsSync(join(ws,'game/part-raincourt-rain')));
});

test('camera and particle suggestions require the matching behavior',async t=>{
  const {call}=client(t);
  const available=async query=>(await call('find_parts',{query})).items.map(i=>i.id);
  for(const id of ['raincourt-camera','canal-authored-camera','hub-camera-kick','hub-smootherstep'])
    assert.ok(!(await available('third person camera following a moving target')).includes(id),id);
  assert.ok(!(await available('floating emissive ambient particles')).includes('hub-spark-burst'));
  assert.ok((await available('受击镜头震动')).includes('hub-camera-kick'));
  assert.ok((await available('impact spark burst')).includes('hub-spark-burst'));
  assert.ok((await available('cinematic dolly camera shot')).includes('raincourt-camera'));
  const e=await call('use_part',{id:'three',query:'swarm of floating glowing particles and lights'});
  assert.deepEqual(e.localImports.modules,[]);
});

test('scene examples match movement and setting while keeping caller-owned mechanics explicit',async t=>{
  const {call,ws}=client(t);
  const ids=async query=>(await call('find_parts',{query})).items.map(i=>i.id);
  assert.equal((await ids('urban streets and traffic signals'))[0],'hub-town');
  assert.equal((await ids('glider soaring over terrain'))[0],'hub-flight');
  assert.equal((await ids('animated actors and crew gestures'))[0],'hub-troupe');
  assert.ok(!(await ids('car steering and vehicle controller')).includes('hub-town'));
  assert.ok(!(await ids('character controller with collisions')).includes('hub-troupe'));
  assert.ok(!(await ids('free flight glider')).includes('hub-flight'));
  const engine=await call('use_part',{id:'three',query:'actors with changing gestures'});
  assert.equal(engine.localImports.modules[0].id,'hub-troupe');
  assert.ok(!existsSync(join(ws,'game/part-hub-troupe')));
});

test('Frostline resolves editable rules and sound without a renderer',async t=>{
  const {ws,call}=client(t);
  const game=join(ws,'game');
  mkdirSync(game);
  const html=readFileSync(new URL('../../reuse/examples/frostline/index.html',import.meta.url),'utf8');
  for(const query of ['抢修任务插队','音效','冰墙受击破碎']){
    const {items}=await call('find_parts',{query});
    assert.ok(items[0].import&&html.includes(items[0].import),items[0].id);
  }
  writeFileSync(join(game,'index.html'),html);
  const first=await call('play_game',{steps:['#tick','#tick']});
  assert.match(first.after.text,/Signal lost/);
  assert.equal(first.resolved.length,3);
  for(const part of first.resolved){
    assert.equal(part.license,'MIT');
    assert.ok(first.components.some(c=>c.original&&c.selectedEntry&&c.file.startsWith('part-'+part.id+'/')&&
      c.inputWindows.some(w=>w.step===0&&w.functions>0)),part.id);
  }
  const win=await call('play_game',{steps:['#preempt','#tick','#dispatch-0','#tick','#tick']});
  assert.deepEqual(win.errors,[]);
  assert.match(win.after.text,/Both rescued/);
  const rules=join(game,first.components.find(c=>c.file.endsWith('/scheduler.mjs')).file);
  writeFileSync(rules,readFileSync(rules,'utf8').replace('urgentPenalty:2','urgentPenalty:1'));
  const edited=await call('play_game',{replay:first.runId});
  assert.deepEqual(edited.errors,[]);
  assert.match(edited.after.text,/Turn 3/);
  assert.equal(edited.components.find(c=>c.file.endsWith('/scheduler.mjs')).original,false);
  assert.ok(edited.check.parts.some(p=>p.status==='called, source unverified'));
  assert.match(edited.design.next.join(' '),/Entry executed/);
  assert.equal(edited.resolved,undefined);
  assert.deepEqual(first.errors,[]);
  assert.ok(!existsSync(join(game,'part-three')));
});

test('six design needs lead to working, isolated, interactive examples',{timeout:90000},async t=>{
  const {call,ws}=client(t);
  const sceneParts=[];
  for(const [query,id,steps] of [
    ['冰墙受击破碎','frostline-slab',['#hit','#hit']],
    ['procedural music','earcraft-cue-player',['[data-cue=tide]']],
    ['抢修任务插队','playcraft-preemptive-queue',['#preempt']],
    ['角色行走动画','hub-troupe',['[data-action]']],
    ['街区红绿灯','hub-town',['[data-action]']],
    ['雨幕着色器','raincourt-rain',['#density']]
  ]){
    const [part]=(await call('find_parts',{query})).items;
    assert.equal(part.id,id);
    assert.ok(part.preview&&part.import&&part.use,id);
    if(part.dependencies.some(d=>d.startsWith('Three.js')))sceneParts.push(part);
    assert.deepEqual(part.tryPreview,{id,steps});
    const preview=await call('preview_part',part.tryPreview);
    assert.deepEqual(preview.errors,[],id);
    assert.ok(preview.after.text,id);
    if(id==='hub-town')assert.match(preview.after.text,/Main 25%/);
    assert.equal(preview.license,'MIT');
    assert.ok(!existsSync(join(ws,'game')));
  }
  assert.equal(sceneParts.length,3);
  const engine=await call('use_part',{id:'three'});
  writeFileSync(join(ws,'game/index.html'),`<button>Build</button><script type=module>
    ${engine.api};
    ${sceneParts.map(p=>p.import).join('\n')}
    document.querySelector('button').onclick=event=>{
      const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),dt=.1,seconds=1;
      ${sceneParts.map(p=>p.use).join('\n')}
      event.target.textContent=scene.children.length+' systems';
    };
  </script>`);
  const play=await call('play_game',{steps:['button']});
  assert.deepEqual(play.errors,[]);
  assert.match(play.after.text,/3 systems/);
  for(const part of sceneParts)assert.ok(play.components.some(c=>c.selectedEntry&&c.original&&
    c.file.startsWith('part-'+part.id+'/')&&c.inputWindows.some(w=>w.step===0&&w.first>0)),part.id);
});

test('workshop search leads to six working standalone previews',{timeout:90000},async t=>{
  const {call,ws}=client(t);
  for(const [query,id] of Object.entries({
    咖啡馆室内家具:'shop-interior',工人挥锤:'hammer-actor',移轴景深:'miniature-lens',
    拆除承重柱:'load-bearing',拆柱闯关:'salvage-run',爵士乐队:'street-band'
  })){
    const [part]=(await call('find_parts',{query},id)).items;
    assert.equal(part.id,id);
    assert.ok(part.use&&part.import&&part.tryPreview);
    const r=await call('preview_part',part.tryPreview);
    assert.deepEqual(r.errors,[],id+JSON.stringify(r.errors??r));
    if(id==='miniature-lens')assert.match(r.after.text,/Focus lower/);
    assert.ok(!existsSync(join(ws,'game')));
  }
});

test('Last Post uses the six retained modules in a new installed game',{timeout:90000},async t=>{
  const {call,ws}=client(t);
  await call('use_part',{id:'three'});
  const html=readFileSync(new URL('../../reuse/examples/salvage/index.html',import.meta.url),'utf8');
  writeFileSync(join(ws,'game/index.html'),html);
  const run=await call('play_game',{steps:['#post4','#post3','#bank']});
  assert.deepEqual(run.errors,[]);
  assert.match(run.after.text,/Contract 2\/3/);
  assert.equal(run.resolved.length,6);
  for(const {id} of run.resolved){
    const entry=run.components.find(c=>c.selectedEntry&&c.file.startsWith('part-'+id+'/'));
    assert.ok(entry?.original&&entry.called>0,id);
    assert.ok(entry.inputWindows?.some(w=>w.functions>0),id);
  }
});

test('named local shortlist is compact and never installs or downloads',async t=>{
  const {ws,call}=client(t);
  const hits=await call('find_parts',{titles:['借一束光','paper-migration','missing sample','借一束光']});
  assert.deepEqual(hits.items.map(x=>x.id),['prism-rose','paper-migration']);
  assert.deepEqual(hits.missing,['missing sample']);
  assert.equal(hits.items[0].tryPreview.id,'prism-rose');
  assert.ok(!existsSync(join(ws,'game')));
  const invalid=await call('find_parts',{titles:['paper-migration'],online:true});
  assert.match(invalid.message,/only titles/);
});

test('crossed routes separate a change in strategy from a longer path or unknown outcome',async t=>{
  const {ws,call}=client(t);
  mkdirSync(join(ws,'game'));
  const run=async condition=>{
    writeFileSync(join(ws,'game/index.html'),`<body>
      <button id="rain" onclick="wet=true;this.textContent='Wet'">Rain</button>
      <button id="fast" onclick="finish(false)">Sprint</button>
      <button id="slow" onclick="finish(true)">Brake</button>
      <output id="score"></output><script>
      let wet=false;
      function finish(brake){
        const won=${condition};
        score.textContent=won?'Home':'Crash';
        if(won!==undefined) window.gameState={outcome:won?'won':'lost'};
      }</script>`);
    return call('compare_routes',{setups:[[],['#rain']],routes:[['#fast'],['#slow']]});
  };
  const changed=await run('wet===brake');
  assert.equal(changed.comparable,true);
  assert.equal(changed.contrast.pattern,'switched-progress');
  assert.deepEqual(changed.matrix,[['won','lost'],['lost','won']]);
  const stable=await run('brake');
  assert.equal(stable.contrast.pattern,'shared-progress');
  assert.match(stable.design.guidance[0].body,/old solution/);
  assert.deepEqual(stable.matrix,[['lost','won'],['lost','won']]);
  const unknown=await run('undefined');
  assert.equal(unknown.contrast.pattern,'inconclusive');
  assert.deepEqual(unknown.matrix,[['unknown','unknown'],['unknown','unknown']]);
});

test('installed author receives an input pattern without publishing a solution key',async t=>{
  const {ws,call}=client(t);
  mkdirSync(join(ws,'game'));
  writeFileSync(join(ws,'game/index.html'),`<button id="a" onclick="act()">A</button>
    <button id="b" onclick="act()">B</button>
    <script>window.gameState={level:0,win:false,n:0};
    function act(){gameState.win=++gameState.n===4}</script>`);
  const result=await call('play_game',{steps:['#a','#b','#a','#b'],frame:false});
  assert.equal(result.inputEvidence.outcome,'unknown');
  assert.deepEqual(result.inputEvidence.winningPatterns,[{level:0,period:2,repeats:2}]);
  assert.match(result.design.next.join(' '),/timing and targets/);
  assert.match(result.design.guidance[0].body,/winningPatterns/);
});

test('installed author keeps design goals across skills and drops evidence after a game edit',async t=>{
  const {ws,call}=client(t);
  mkdirSync(join(ws,'game'));
  const {readings}=await call('design_reading',{genre:'logic-puzzle',specialty:'level-design',focus:['strategy','levels'],minActions:4});
  assert.equal(readings.filter(r=>r.path.endsWith('ga-level-design/SKILL.md')).length,1);
  assert.ok(readings.some(r=>r.path.endsWith('transfer.md')));
  assert.ok(readings.some(r=>r.path.endsWith('rule-change.md')));
  await call('design_reading',{genre:'logic-puzzle',specialty:'input-controls'});
  const file=join(ws,'game/index.html');
  writeFileSync(file,`<button id="a" onclick="gameState.level=2">Cross</button>
    <button id="b" onclick="if(gameState.level===2)gameState.outcome='won'">Land</button>
    <script>window.gameState={level:1,outcome:'playing'}</script>`);
  const x=await call('compare_routes',{setups:[[],['#a']],routes:[['#a'],['#b']]});
  assert.equal(x.contrast.pattern,'switched-progress');
  assert.equal(x.design.minActions,4);
  assert.equal(x.design.fewestWinningInputs,2);
  assert.match(x.design.guidance[0].body,/cheapest plausible win/);
  assert.match(x.design.next.join(' '),/fewer inputs/);
  const play=await call('play_game',{steps:[],frame:false});
  assert.equal(play.design.contrast.pattern,'switched-progress');
  writeFileSync(file,'<body>Changed<script>window.gameState={level:1,outcome:"playing"}</script>');
  const scene=await call('inspect_scene');
  assert.equal(scene.design.contrast,undefined);
  assert.equal(scene.design.fewestWinningInputs,undefined);
  assert.match(scene.design.next.join(' '),/compare_routes/);
});

test('design goals survive a new author connection without carrying play results or crossing workspaces',async t=>{
  const {studioContext}=await import('../lib/creation/studio.mjs');
  const env={GA_LESSON_WORKSPACE:history(t),GA_CODEX_PLAYER_SECONDS:'0'};
  const root=history(t);
  const first=studioContext(root,env).design;
  first.configure({genre:'racing',focus:['strategy'],minActions:3});
  first.observe('game/index.html','desktop','build',[{outcome:'won',progress:{firstWin:1}}]);
  const second=studioContext(root,env).design;
  assert.deepEqual(second.goals(),{genre:'racing',focus:['strategy'],minActions:3});
  assert.equal(second.observe('game/index.html','desktop','build',[]).fewestWinningInputs,undefined);
  assert.equal(studioContext(history(t),env).design.goals().genre,undefined);
  second.configure({genre:'racing',focus:[],minActions:0});
  assert.deepEqual(studioContext(root,env).design.goals(),{genre:'racing',focus:[],minActions:0});
});

test('paid delivery and reserve charge distinguish a real tradeoff from a dominated route',async t=>{
  const {ws,call}=client(t);
  mkdirSync(join(ws,'game'));
  writeFileSync(join(ws,'game/index.html'),`<canvas width="1200" height="720" style="width:1100px;height:720px"></canvas>
    <script>window.gameState={level:1,outcome:'playing'};
    document.onclick=e=>{const k=Math.floor(e.clientX/100);
      window.gameState={level:1,outcome:'won',settlement:{tips:k===4?1:2,medals:k===4?2:1},payoff:{deliveries:k===1?1:2,reserve:k===3?0:1}}}</script>`);
  const route=k=>[{point:[100*k+20,100]}];
  const compare=(a,b)=>call('compare_routes',{frame:false,routes:[route(a),route(b)]});
  assert.equal((await compare(1,2)).payoff.pattern,'right-dominates');
  const tie=await compare(1,3);
  assert.equal(tie.payoff.pattern,'tradeoff');
  assert.equal(tie.settlement.pattern,'equal');
  assert.match(tie.design.next[0],/wash out/);
  assert.equal((await compare(1,4)).settlement.pattern,'tradeoff');
  const play=await call('play_game',{steps:route(1),frame:false});
  assert.equal(play.canvasRects[0].width,1100);
  assert.deepEqual(play.canvasRects[0].buffer,[1200,720]);
});

test('focused review requires changed tactics, an actual part effect and evidence for the current revision',async t=>{
  const {ws,call}=client(t);
  await call('design_reading',{genre:'turn-strategy',focus:['strategy','levels','assets']});
  const part=await call('use_part',{id:'paper-migration'});
  const file=join(ws,'game/index.html');
  function build({switchPlan=false,linked=false}={}){
    writeFileSync(file,`<button id="next">stage</button><button id="a">a</button><button id="b">b</button>
      <script type=module>
      import * as T from '${part.three}';
      import {createFlock} from '${part.imports[0]}';
      const flock=createFlock(T);
      window.__GA__={parts:{'paper-migration':flock}};
      const s=window.gameState={outcome:'playing',level:1};
      document.getElementById('next').onclick=()=>s.level=2;
      for(const btn of ['a','b'])document.getElementById(btn).onclick=()=>{
        flock.input('action');
        s.outcome='won';
        const best=(${switchPlan}&&s.level===2)?'b':'a';
        s.settlement={food:btn===best?(${linked}?flock.formation*3:3):1};
      };
      </script>`);
  }
  const matrix=()=>call('compare_routes',{setups:[[],['#next']],routes:[['#a'],['#b']]});
  const play=()=>call('play_game',{steps:['#a'],frame:false});
  build();
  assert.equal((await matrix()).review.checks.matrix.issue,'dominated tactic');
  const old=await play();
  assert.equal(old.review.checks.asset.status,'rework',JSON.stringify(old.review));
  build({switchPlan:true,linked:true});
  const updated=await play();
  assert.equal(updated.review.checks.asset.status,'observed',JSON.stringify(updated.review));
  assert.equal(updated.review.checks.matrix.status,'needs-test');
  assert.equal((await matrix()).review.status,'ready');
  build({linked:true});
  assert.equal((await play()).review.status,'needs-test');
  const src=join(ws,'game',part.imports[0]);
  writeFileSync(src,readFileSync(src,'utf8')+'\n// local variant');
  const changed=(await play()).review.checks.asset;
  assert.equal(changed.status,'needs-test');
  assert.equal(changed.issue,'called, source unverified');
  assert.match(changed.next,/adapter/);
});

test('a shared solution stops both guest entry paths, edits invalidate a pass and blocked attempts spend no seat',{skip:process.platform==='win32'},async t=>{
  const memory=history(t),runner=join(memory,'player');
  writeFileSync(runner,'#!/usr/bin/env node\nprocess.stdin.resume();process.stdin.on("end",()=>console.log("test runner"));',{mode:0o700});
  const {ws,call}=client(t,false,memory,runner);
  await call('design_reading',{genre:'racing',focus:['strategy','levels']});
  mkdirSync(join(ws,'game'));
  const build=split=>writeFileSync(join(ws,'game/index.html'),`<button id="stage">stage</button>
    <button id="left">left</button><button id="right">right</button><script>
    const s=window.gameState={outcome:'playing',level:1};
    stage.onclick=()=>s.level=2;
    left.onclick=()=>s.outcome=${split}&&s.level===2?'lost':'won';
    right.onclick=()=>s.outcome=${split}&&s.level===1?'lost':'won';
    </script>`);
  const matrix=()=>call('compare_routes',{setups:[[],['#stage']],routes:[['#left'],['#right']]});
  const play=()=>call('play_game',{steps:['#left'],frame:false});
  build(false);
  assert.equal((await call('fresh_player')).status,'needs-test');
  assert.equal((await matrix()).review.checks.matrix.issue,'shared solution');
  assert.equal((await play()).check.player,'rework');
  assert.equal((await call('fresh_player')).status,'rework');
  build(true);
  assert.equal((await matrix()).review.status,'needs-test');
  assert.equal((await play()).review.status,'ready');
  assert.equal((await call('player_report',{player:1})).status,'reported');
  build(false);
  assert.equal((await call('fresh_player')).status,'needs-test');
  const retest=await play();
  assert.deepEqual(retest.repeatedComparison.matrix,[['won','won'],['won','won']]);
  assert.equal(retest.review.status,'rework');
  assert.equal((await matrix()).review.status,'rework');
  assert.equal((await call('fresh_player')).status,'rework');
});

test('a local reward reversal cannot hide a constant click that wins across stages',async t=>{
  const {ws,call}=client(t);
  await call('design_reading',{genre:'turn-strategy',focus:['strategy','levels']});
  mkdirSync(join(ws,'game'));
  const build=fix=>writeFileSync(join(ws,'game/index.html'),`<script>
    const s=window.gameState={level:1,outcome:'playing',turn:0};
    document.onclick=e=>{
      if(s.outcome!=='playing')return;
      if(e.clientX===300){s.level=2;return}
      const best=(e.clientX===100)===(s.level===1);
      s.payoff={coins:best?2:1};
      if(${fix}&&s.turn>0&&!best)s.outcome='lost';
      else if(++s.turn===3)s.level=2;
      else if(s.turn===6)s.outcome='won';
    };
    </script>`);
  const action=x=>[{point:[x,80]}];
  const matrix=()=>call('compare_routes',{setups:[[],action(300)],routes:[action(100),action(200)]});
  build(false);
  const result=await matrix();
  assert.deepEqual(result.review.checks.matrix.preferred,[0,1]);
  assert.equal(result.review.checks.shortcut.steps,6);
  assert.equal(result.review.status,'rework');
  build(true);
  const healthy=await matrix();
  assert.equal(healthy.review.checks.shortcut,undefined);
  assert.equal(healthy.review.status,'needs-test');
  assert.equal((await call('play_game',{steps:action(100)})).review.status,'ready');
});


test('installed Three author tools surface real frame defects and compare both tactics across edits',async t=>{
  const {call,ws}=client(t);
  const {art}=await call('design_reading',{genre:'logic-puzzle',specialty:'threejs'});
  const instructions=readFileSync(join(ws,'AGENTS.md'),'utf8');
  assert.match(instructions,/stage=art\.compose/);
  assert.doesNotMatch(instructions,/art\.land\(/);
  assert.match(art.example,/art\.compose\(/);
  assert.ok(existsSync(join(ws,art.lessons)));
  const sketch=`
const stage=art.compose({focus:['goal'],space:{setting:'wild'}});
const goal=stage.form('goal',{profile:'faceted'});
const parent=joint(scene,[0,0,0]);
stage.decorate('extra',parent);
stage.move('extra',[1,2,3]);
state.undone=stage.revert()&&parent.position.length()===0;
stage.sweep('bend',{path:[[0,-1.6,0],[1,-.2,0],[2,0,0]],radii:[.1,.14,.08]});
const layer=document.createElement('div');
layer.id='screen';
layer.style.cssText='position:fixed;inset:0;opacity:0';
document.body.appendChild(layer);
Object.assign(state,{level:1,seed:17,moves:0,rules:'either'});
function press(x,y,key){
 if(key==='Space'){layer.remove();return}
 state.moves++;
 state.outcome=x>0||state.rules==='either'?'won':'lost';
}`;
  const result=await call(art.tool,{...art.args,sketch});
  assert.equal(result.study.entry,'game/index.html');
  const blocked=await call('inspect_scene');
  assert.deepEqual(blocked.errors,[]);
  assert.ok(blocked.after.art.issues.some(x=>x.code==='dom-input-blocked'),JSON.stringify(blocked.after.art));
  const open=await call('inspect_scene',{steps:[{key:'Space'}]});
  assert.ok(!open.after.art.issues.some(x=>x.code==='dom-input-blocked'));
  assert.equal(JSON.parse(open.after.state).undone,true);
  const first=await call('compare_routes',{routes:[[{key:'ArrowLeft'}],[{key:'ArrowRight'}]],frame:false});
  const file=join(ws,'game/sketch.mjs');
  writeFileSync(file,readFileSync(file,'utf8').replace("rules:'either'","rules:'right'"));
  const again=await call('compare_routes',first.replayRequest);
  assert.equal(again.playEvidence.status,'observed',JSON.stringify(again.playEvidence));
  assert.deepEqual(again.playEvidence.deltas.map(d=>d.outcomes),[['won','lost'],['won','won']]);
  assert.equal(again.playEvidence.decisionQuality,'requires-review');
  const single=await call('play_game',{steps:[{key:'ArrowRight'}]});
  assert.equal(single.playEvidence.opening.first.step,0);
});

test('installed author can refine a generated design then play three chapters in one call',async t=>{
  const {ws,call}=client(t);
  const {study}=await call('use_part',{id:'three',game:{subject:'试飞',mode:'route',craft:'carved',framing:'portrait'}});
  const file=join(ws,study.edit.file);
  const src=readFileSync(file,'utf8');
  assert.ok(src.includes(study.edit.target));
  writeFileSync(file,src.replace('"portrait"','"tableau"'));
  const result=await call('play_game',{chapters:true,device:'phone'});
  assert.equal(result.chapters.complete,true,JSON.stringify([result.errors,result.after,result.chapters]));
  assert.deepEqual(result.chapters.wins.map(w=>w.level),[1,2,3]);
  assert.equal(result.chapters.device,'phone');
  await assert.rejects(call('play_game',{chapters:true,steps:['button']}),/alone/);
  writeFileSync(file,src.replace(study.edit.target,'const plan=process.exit();'));
  await assert.rejects(call('play_game',{chapters:true}),/multiline JSON/);
});
