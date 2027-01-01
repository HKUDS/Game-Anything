import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,mkdirSync,realpathSync,rmSync,symlinkSync,writeFileSync,linkSync} from 'node:fs';
import {observe,playReceipt,createPlayObserver} from '../lib/creation/play-host.mjs';
import {replayBook} from '../lib/creation/replay.mjs';
import {validChord} from '../lib/creation/chords.mjs';
import {execFileSync} from 'node:child_process';

function sample(t) {
  const base=mkdtempSync(path.join(tmpdir(),'ga-observe-'));
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const dir=path.join(base,'ws');
  mkdirSync(dir);
  return {dir,base};
}

test('local game observer refuses paths outside the scene and links',async t=>{
  const {dir,base}=sample(t);
  writeFileSync(path.join(base,'other.html'),'do not read');
  symlinkSync(path.join(base,'other.html'),path.join(dir,'symlink.html'));
  linkSync(path.join(base,'other.html'),path.join(dir,'hardlink.html'));
  for(const entry of ['../other.html','symlink.html','hardlink.html','/other.html','https://elsewhere.invalid/index.html','.config/a.html','node_modules/example.html'])
    await assert.rejects(observe(dir,{entry,steps:[]}));
  await assert.rejects(observe(dir,{entry:'game.html',steps:Array(33).fill(5)}),/32/);
});

test('local game observer plays a new desktop or phone scene and reads actual input state',async t=>{
  const {dir}=sample(t);
  writeFileSync(path.join(dir,'index.html'),`<meta name="viewport" content="width=device-width"><button id="move">Go</button>
    <script src="./motion.js"></script>`);
  writeFileSync(path.join(dir,'motion.js'),`document.querySelector('#move').onpointerdown=e=>{
    e.target.textContent=e.pointerType+' '+window.innerWidth;
  };`);
  for(const [device,result] of [['desktop','mouse 1100'],['phone','touch 390']]){
    const {observations:r,image}=await observe(dir,{entry:'index.html',device,steps:['#move'],frame:true});
    assert.deepEqual(r.errors,[]);
    assert.deepEqual(r.states.map(x=>x.text),['Go',result]);
    assert.equal(Buffer.from(image,'base64').readUInt16BE(0),0xffd8);
  }
});

test('chords validate bounds and observer rejects invalid inputs before launching a browser',async t=>{
  const {dir}=sample(t);
  for(const keys of [[],['a','a'],Array(7).fill('a'),['\n'],[1],['a'.repeat(41)]])assert.equal(validChord(keys),false);
  assert.equal(validChord(['Control','ArrowRight']),true);
  const invalid=[{keys:[]},{keys:['a','a']},{keys:['a'],hold:5001},{key:'a',hold:-1},
    {keys:['Control','ArrowRight'],wait:100},{key:'a',point:[20,20]},
    {drag:[[0,0]]},{drag:[[0,0],[1200,20]]},{drag:[[0,0],[20,20]],duration:5001},
    {point:[NaN,10]},{capture:'yes'}];
  for(const step of invalid)await assert.rejects(observe(dir,{entry:'index.html',steps:[step]}));
  await assert.rejects(observe(dir,{entry:'index.html',steps:Array(5).fill({capture:true})}),/4 intermediate/);
  await assert.rejects(observe(dir,{entry:'index.html',reference:'garden',steps:[]}),/choosing one/);
  await assert.rejects(observe(dir,{steps:[]}),/choosing one/);
  await assert.rejects(observe(dir,{reference:'../garden',steps:[]}),/Choose reference/);
});

test('observer holds simultaneous keys, releases them, drags continuously and captures intermediate frames',async t=>{
  const {dir}=sample(t);
  writeFileSync(path.join(dir,'index.html'),`<meta name="viewport" content="width=device-width">
    <body style="margin:0;background:#faf0dc"><div id="pad" style="width:300px;height:200px;touch-action:none">Ready</div>
    <script>
      const keys=new Set(),sample={paired:0,active:0,events:[],touched:false};
      const pad=document.querySelector('#pad');
      onkeydown=e=>{keys.add(e.code);if(e.ctrlKey&&e.code==='ArrowRight')sample.paired++};
      onkeyup=e=>{keys.delete(e.code);sample.active=keys.size};
      pad.onpointerdown=e=>{sample.events.push('down');sample.touched=e.pointerType==='touch';pad.setPointerCapture(e.pointerId)};
      pad.onpointermove=e=>{if(e.buttons){sample.events.push('move');pad.style.background='#b7d7be'}};
      pad.onpointerup=e=>{sample.events.push('up');pad.textContent='Moved '+e.clientX;pad.style.background='#d4b5a5'};
      window.__GA__={state:()=>sample};
    </script>`);
  for(const device of ['desktop','phone']) {
    const {observations:r,captures,image}=await observe(dir,{entry:'index.html',device,steps:[
      {keys:['Control','ArrowRight'],hold:160,capture:true},
      {drag:[[30,40],[80,50],[150,70]],duration:160,capture:true},
      {capture:true},{key:'Control+ArrowRight'},
    ],frame:true});
    assert.deepEqual(r.errors,[]);
    assert.deepEqual(r.states.map(s=>s.step),[-1,0,1,2,3]);
    const states=r.states.map(s=>JSON.parse(s.state));
    assert.equal(states[1].paired,1);
    assert.equal(states[1].active,0);
    assert.equal(states[2].events[0],'down');
    assert.equal(states[2].events.at(-1),'up');
    assert.ok(states[2].events.includes('move'));
    assert.ok(states[2].events.filter(event=>event==='move').length>2);
    assert.equal(states[2].touched,device==='phone');
    assert.equal(states[4].paired,2);
    assert.equal(states[4].active,0);
    assert.equal(r.states[1].stateSource,'__GA__.state');
    assert.deepEqual(captures.map(s=>s.step),[0,1,2]);
    assert.notEqual(captures[0].jpeg,captures[1].jpeg);
    for(const shot of [...captures,{image}])assert.equal(Buffer.from(shot.image,'base64').readUInt16BE(0),0xffd8);
  }
});

test('observer bounds visible and explicitly published state output while retaining truncation flags',async t=>{
  const {dir}=sample(t);
  writeFileSync(path.join(dir,'index.html'),`<body>${'visible '.repeat(1200)}
    <script type="application/json" data-ga-state>{"large":"${'s'.repeat(5000)}"}</script>
    <script>window.__GA__={state:()=>{throw Error('Prefer the explicit JSON publisher')}}</script>`);
  const {observations:r}=await observe(dir,{entry:'index.html',steps:Array(32).fill(0)});
  assert.equal(r.states.length,33);
  assert.ok(r.states.every(s=>s.textTruncated&&s.stateTruncated&&s.stateSource==='data-ga-state'));
  assert.ok(r.states.reduce((n,s)=>n+s.text.length+s.state.length,0)<=40000);
});

test('long MCP receipts keep replay handles and every observed step without changing the full trace',()=>{
  const steps=Array.from({length:32},()=>({drag:Array.from({length:64},(_,i)=>[i,i]),duration:5000}));
  const states=Array.from({length:33},(_,i)=>({step:i-1,at:i*100,text:'screen '+i+' '+'a'.repeat(727),
    textTruncated:true,state:'state '+i+' '+'b'.repeat(484),stateSource:'gameState',stateTruncated:true,
    controls:Array.from({length:10},(_,n)=>['button-'+n,'label-'+i+' '+('x'.repeat(24))])}));
  const sample={entry:'index.html',device:'desktop',viewport:{width:1100,height:720},steps,states,errors:[],build:'build',jpeg:null,captures:[]};
  const book=replayBook();
  const full=book.record(sample);
  const before=JSON.stringify(full);
  const compact=playReceipt(full);
  assert.ok(JSON.stringify(compact).length<=14000);
  assert.equal(compact.runId,full.runId);
  assert.equal(compact.build,'build');
  assert.equal(compact.endpoint.step,31);
  assert.deepEqual(compact.states.map(s=>s.step),states.map(s=>s.step));
  assert.equal(compact.receipt.requestedInputs,32);
  assert.equal(compact.receipt.observedStates,33);
  assert.equal(compact.receipt.fullTrace,undefined);
  assert.equal(compact.steps,undefined);
  assert.ok(compact.states.every(s=>s.textTruncated&&s.stateTruncated));
  assert.deepEqual(book.resolve({replay:full.runId}).steps,steps);
  assert.equal(JSON.stringify(full),before);
  const persistent=playReceipt({...full,sessionId:'session'},{folder:'/workspace/project'});
  assert.equal(persistent.receipt.fullTrace,'/workspace/project/session/play.json');
  const small={...sample,steps:[],states:[]};
  assert.equal(playReceipt(small),small);
});

test('a failed action retains previous snapshots and reports its input index',async t=>{
  const {dir}=sample(t);
  writeFileSync(path.join(dir,'index.html'),'<button id="go" onclick="this.textContent=\'Changed\'">Go</button>');
  const {observations:r}=await observe(dir,{entry:'index.html',steps:['#go','#missing','#go']});
  assert.deepEqual(r.states.map(s=>s.step),[-1,0]);
  assert.equal(r.states.at(-1).text,'Changed');
  assert.match(r.errors[0],/^Step 1:/);
  assert.equal(r.steps.length,3);
});

test('a reused browser starts each play with isolated storage and current files after a failed action',async t=>{
  const {dir}=sample(t),observer=createPlayObserver();
  t.after(()=>observer.close());
  const source=value=>`<button id="go" onclick="localStorage.setItem('count','1');document.cookie='seen=yes';this.textContent='${value}'">Ready</button>
    <script>window.gameState={stored:localStorage.getItem('count'),cookie:document.cookie};</script>`;
  writeFileSync(path.join(dir,'index.html'),source('First'));
  const first=await observer.observe(dir,{entry:'index.html',steps:['#go'],frame:true});
  assert.equal(first.observations.timing.browserReused,false);
  assert.deepEqual(first.observations.errors,[]);
  assert.equal(first.observations.states.at(-1).text,'First');
  assert.ok(first.image);
  const failure=await observer.observe(dir,{entry:'index.html',steps:['#go','#missing']});
  assert.equal(failure.observations.timing.browserReused,true);
  assert.deepEqual(JSON.parse(failure.observations.states[0].state),{stored:null,cookie:''});
  assert.deepEqual(failure.observations.states.map(s=>s.step),[-1,0]);
  assert.match(failure.observations.errors[0],/^Step 1:/);
  writeFileSync(path.join(dir,'index.html'),source('Second'));
  const after=await observer.observe(dir,{entry:'index.html',steps:['#go'],device:'phone'});
  assert.equal(after.observations.timing.browserReused,true);
  assert.deepEqual(JSON.parse(after.observations.states[0].state),{stored:null,cookie:''});
  assert.equal(after.observations.viewport.width,390);
  assert.equal(after.observations.states.at(-1).text,'Second');
  assert.notEqual(after.observations.build,first.observations.build);
  await observer.close();
  await assert.rejects(observer.observe(dir,{entry:'index.html',steps:[]}),/closed/);
});

test('observer reads explicit gameState and reports an unreadable state without losing the scene',async t=>{
  const {dir}=sample(t);
  writeFileSync(path.join(dir,'index.html'),`<body>Visible controls<script>
    window.gameState={value:3};
    document.addEventListener('keydown',()=>{window.gameState.self=window.gameState});
    </script>`);
  const {observations:r}=await observe(dir,{entry:'index.html',steps:[{key:'Enter'}]});
  assert.deepEqual(r.errors,[]);
  assert.equal(r.states[0].stateSource,'gameState');
  assert.deepEqual(JSON.parse(r.states[0].state),{value:3});
  assert.match(r.states[1].stateError,/circular/i);
  assert.equal(r.states[1].state,undefined);
  assert.equal(r.states[1].text,'Visible controls');
});

test('installed references use trusted files, and stdio returns labelled intermediate and final images',async t=>{
  const {dir}=sample(t);
  writeFileSync(path.join(dir,'index.html'),'<body>Workspace copy should not replace the reference');
  writeFileSync(path.join(dir,'data.json'),'{"value":7}');
  writeFileSync(path.join(dir,'probe.html'),`<body><script>fetch('data.json').then(r=>document.body.innerText=r.status)</script>`);
  const probe=await observe(dir,{entry:'probe.html',steps:[250]});
  assert.equal(probe.observations.states.at(-1).text,'404');
  for(const reference of ['garden','bridge','glider']) {
    const {observations:r,image}=await observe(dir,{reference,steps:[600],frame:true});
    assert.equal(r.reference,reference);
    assert.deepEqual(r.errors,[],reference+': '+r.errors.join('; '));
    assert.ok(r.jpeg,reference);
    assert.ok(Buffer.from(image,'base64').length>1024,reference);
    assert.ok(r.states.at(-1).text.length>20,reference);
    assert.doesNotMatch(r.states.at(-1).text,/Workspace copy/);
  }
  const host=new URL('../lib/creation/play-host.mjs',import.meta.url).href;
  const requests=[{jsonrpc:'2.0',id:1,method:'tools/list'},
    {jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'play_game',arguments:{entry:'index.html',steps:[{capture:true}],frame:true}}},
    {jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'play_game',arguments:{replay:'1',frame:false}}},
    {jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'play_game',arguments:{replay:'99999999999999999999999999'}}}];
  const results=execFileSync(process.execPath,['--input-type=module','-e',`import {servePlayHost} from ${JSON.stringify(host)};await servePlayHost(${JSON.stringify(dir)})`],
    {input:requests.map(r=>JSON.stringify(r)).join('\n')+'\n',encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024}).trim().split('\n').map(line=>JSON.parse(line));
  const schema=results[0].result.tools[0].inputSchema;
  assert.equal(schema.oneOf,undefined);
  assert.ok(schema.properties.reference);
  const content=results[1].result.content;
  assert.equal(content.filter(c=>c.type==='image').length,2);
  assert.equal(content[1].text,'Capture after step 0');
  assert.equal(content[3].text,'Final frame');
  assert.ok(!results[2].result.isError,results[2].result.content[0].text);
  const replay=JSON.parse(results[2].result.content[0].text);
  assert.equal(replay.comparison.against,1);
  assert.equal(replay.comparison.sameInputs,true);
  assert.equal(replay.timing.browserReused,true);
  assert.equal(results[3].result.isError,true);
  assert.match(results[3].result.content[0].text,/safe positive integer/);
});

test('a visible shell does not hide a missing transitive module from the author',async t=>{
  const {dir}=sample(t);
  writeFileSync(path.join(dir,'index.html'),'<body>Controls<script type="module" src="app.js"></script>');
  writeFileSync(path.join(dir,'app.js'),"import './dependency.js'; document.body.append(' ready')");
  const request={entry:'index.html',steps:[]};
  const first=await observe(dir,request);
  assert.match(first.observations.errors.join(' '),/Unavailable local script: \/dependency.js/);
  assert.doesNotMatch(first.observations.states[0].text,/ready/);
  writeFileSync(path.join(dir,'dependency.js'),"export const n=1");
  const second=await observe(dir,request);
  assert.deepEqual(second.observations.errors,[]);
  assert.match(second.observations.states[0].text,/ready/);
});

test('key-shaped selectors still click matching tags and failures show the keyboard input format',async t=>{
  const {dir}=sample(t),observer=createPlayObserver();
  t.after(()=>observer.close());
  writeFileSync(path.join(dir,'index.html'),`<space onclick="this.remove()">Open</space><div>Ready</div>
    <script>onkeydown=e=>{document.querySelector('div').textContent=e.code}</script>`);
  const play=async action=>(await observer.observe(dir,{entry:'index.html',steps:['Space',action]})).observations;
  const failed=await play('Space');
  assert.equal(failed.states.at(-1).text,'Ready');
  assert.match(failed.errors[0],/^Step 1: .*"key":"Space"/);
  const fixed=await play({key:'Space'});
  assert.deepEqual(fixed.errors,[]);
  assert.equal(fixed.states.at(-1).text,'Space');
});

test('a class-only ID lookup is diagnosed only after a real error, and rechecked on edited files',async t=>{
  const {dir}=sample(t),observer=createPlayObserver();
  t.after(()=>observer.close());
  const edit=attr=>writeFileSync(path.join(dir,'index.html'),`<button>Rotate</button>
    <span class="needle" ${attr}>North</span><script>
    const $ = (id) => document.getElementById(id);
    document.querySelector('button').onclick=()=>{
      $('needle').style.color='red';
      $('needle').textContent='East';
    };</script>`);
  const run=async steps=>(await observer.observe(dir,{entry:'index.html',steps,frame:true})).observations;
  edit('');
  assert.equal((await run([])).diagnoses,undefined);
  const broken=await run(['button']);
  assert.equal(broken.diagnoses[0].id,'needle');
  assert.match(broken.errors[0],/null/);
  edit('id="needle"');
  const repaired=await run(broken.steps);
  assert.equal(repaired.diagnoses,undefined);
  assert.deepEqual(repaired.errors,[]);
  assert.match(repaired.states.at(-1).text,/East/);
});

test('the observer loads translations but keeps project records private',async t=>{
  const {dir}=sample(t);
  mkdirSync(path.join(dir,'i18n'));
  mkdirSync(path.join(dir,'assets'));
  writeFileSync(path.join(dir,'assets/palette.json'),'{"color":"blue"}');
  writeFileSync(path.join(dir,'i18n/en.json'),'{"start":"Play"}');
  writeFileSync(path.join(dir,'requirements.json'),'{"private":true}');
  writeFileSync(path.join(dir,'index.html'),`<body><script type="module">
    const lang=await (await fetch('./i18n/en.json')).json();
    const palette=await (await fetch('./assets/palette.json')).json();
    document.body.textContent=lang.start+' '+palette.color+' '+(await fetch('./requirements.json')).status;
  </script>`);
  const {observations:r}=await observe(dir,{entry:'index.html',steps:[200]});
  assert.deepEqual(r.errors,[]);
  assert.equal(r.states.at(-1).text,'Play blue 404');
});

test('continuous Three.js captures show the current frame after each real input',async t=>{
  const {dir}=sample(t);
  const {creationTools}=await import('../../../scripts/creation-tools.mjs');
  const {default:sharp}=await import('sharp');
  const receipt=await creationTools(realpathSync(dir)).call('use_part',{id:'three'});
  assert.ok(!receipt.isError,receipt.content[0].text);
  writeFileSync(path.join(dir,'game/index.html'),`<!doctype html><style>body{margin:0}</style>
    <script type="module">
    import * as T from './part-three/three.module.js';
    const renderer=new T.WebGLRenderer();
    document.body.appendChild(renderer.domElement);
    renderer.setSize(innerWidth,innerHeight);
    const colors=[0xff0000,0x00ff00,0x0000ff];
    let index=0;
    window.onkeydown=()=>index++;
    renderer.setAnimationLoop(()=>{renderer.setClearColor(colors[index]);renderer.clear()});
    </script>`);
  const {observations:o,captures,image}=await observe(dir,{entry:'game/index.html',frame:true,
    steps:[{capture:true},{key:'Space',capture:true},{key:'Space'}]});
  assert.deepEqual(o.errors,[]);
  assert.ok(o.display.engines.includes('three'));
  assert.deepEqual(captures.map(c=>c.step),[0,1]);
  for(const [channel,frame] of [...captures,{image}].entries()){
    const shot=sharp(Buffer.from(frame.image,'base64'));
    const {width,height,format}=await shot.metadata();
    assert.equal(format,'jpeg');
    assert.deepEqual([width,height],[o.viewport.width,o.viewport.height]);
    const pixel=await shot.resize(1,1).raw().toBuffer();
    assert.ok(pixel[channel]>240,'expected the new frame, without a stale or blank image');
    assert.ok(pixel[(channel+1)%3]<15 && pixel[(channel+2)%3]<15);
  }
});
