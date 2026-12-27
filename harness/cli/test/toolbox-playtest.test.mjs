import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,statSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {playRequest,playSession,sessionText} from '../lib/creation/session.mjs';

test('capture envelope preserves existing named routes and validates optional recording',()=>{
  assert.deepEqual(playRequest({video:['#start'],routes:[10]}).plan,
    {video:[{click:'#start'}],routes:[{wait:10}]});
  assert.deepEqual(playRequest({routes:['#start'],video:true,frames:true}),
    {plan:{play:[{click:'#start'}]},capture:{video:true,frames:true}});
  assert.throws(()=>playRequest({routes:{a:[]},video:'true'}));
  assert.throws(()=>playRequest({routes:{a:[]},frames:1}));
  assert.throws(()=>playRequest({routes:{a:[]},unknown:true}));
});

test('real play records every requested frame, published state, video and repeatable input',async t=>{
  const base=mkdtempSync(path.join(tmpdir(),'ga-toolbox-play-'));
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const root=path.join(base,'game');
  for(const dir of ['game','production'])mkdirSync(path.join(root,dir),{recursive:true});
  writeFileSync(path.join(root,'production/flow.json'),JSON.stringify({engine:'creation',created:'toolbox'}));
  writeFileSync(path.join(root,'ga.json'),JSON.stringify({id:'capture',version:'0.1.0',platforms:['desktop']}));
  writeFileSync(path.join(root,'game/index.html'),`<body style="background:#f8efde">
    <button id="load" style="font-size:45px">Load</button><output>0 loaded</output>
    <script type="application/json" data-ga-state>{"loaded":0}</script>
    <script>let loaded=0;document.querySelector('button').onclick=()=>{
      loaded++;document.querySelector('output').textContent=loaded+' loaded';
      document.querySelector('[data-ga-state]').textContent=JSON.stringify({loaded});
      document.body.style.background=loaded%2?'#b2dfb0':'#c4c6ef';
    }</script>`);
  const options={env:{},cache:path.join(base,'cache')};
  const before=await playSession(root,{...options,input:{routes:{load:['#load','#load']},video:true,frames:true}});
  assert.deepEqual(before.routes[0].errors,[]);
  const route=before.routes[0];
  assert.deepEqual(route.events.map(e=>e.state),[{loaded:0},{loaded:1},{loaded:2}]);
  for(const name of ['opening.jpg','step-01.jpg','step-02.jpg','last.jpg']){
    const bytes=readFileSync(path.join(route.frames,name));
    assert.equal(bytes.readUInt16BE(0),0xffd8);
  }
  assert.notDeepEqual(readFileSync(path.join(route.frames,'step-01.jpg')),readFileSync(path.join(route.frames,'step-02.jpg')));
  assert.ok(route.video.endsWith('.webm'));
  assert.ok(statSync(route.video).size>100);
  assert.equal(readFileSync(route.video).readUInt32BE(0),0x1a45dfa3);
  assert.match(sessionText(before,false),/Game-published state.*loaded/);
  assert.match(sessionText(before,false),/Video.*webm/);
  const again=await playSession(root,options);
  assert.deepEqual(again.plan,before.plan);
  assert.deepEqual(again.routes[0].events.map(e=>e.state),[{loaded:0},{loaded:1},{loaded:2}]);
  assert.ok(again.routes[0].video);
  assert.equal(existsSync(path.join(root,'qa')),false);
});

test('simultaneous keys work in named routes and replay reports the previous published value',async t=>{
  const base=mkdtempSync(path.join(tmpdir(),'ga-chord-'));
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const root=path.join(base,'demo');
  for(const dir of ['game','production']) mkdirSync(path.join(root,dir),{recursive:true});
  writeFileSync(path.join(root,'production/flow.json'),JSON.stringify({engine:'creation',created:'development'}));
  writeFileSync(path.join(root,'ga.json'),JSON.stringify({id:'demo',version:'0.1.0',platforms:['desktop']}));
  const build=value=>writeFileSync(path.join(root,'game/index.html'),`<body>Ready
    <script type="application/json" data-ga-state>0</script>
    <script>
      const statusNode=document.querySelector('[data-ga-state]');
      let chord=false;
      onkeydown=e=>{if(e.shiftKey && e.code==='ArrowRight') chord=true};
      onkeyup=e=>{if(chord && !e.shiftKey)statusNode.textContent='${value}'};
    </script>`);
  const options={env:{},cache:path.join(base,'cache')};
  const chord={keys:['Shift','ArrowRight'],hold:150};
  assert.deepEqual(playRequest(chord).plan.play,[chord]);
  assert.deepEqual(playRequest({keys:['#start']}).plan.keys,[{click:'#start'}]);
  for(const step of [{keys:[]},{keys:['a','a']},{keys:['a'],key:'b'},{keys:['a'],click:'#b'},{keys:[3]}])
    assert.throws(()=>playRequest([{hold:80,...step}]));
  assert.throws(()=>playRequest([{keys:['a']}]));
  build(3);
  const before=await playSession(root,{...options,input:{single:[20,{key:'ArrowRight'}],paired:[20,{...chord,wait:20}]}});
  assert.deepEqual(before.routes.map(r=>r.events.at(-1).state),[0,3]);
  assert.deepEqual(before.comparison,{prefix:1,text:'same',published:'same'});
  assert.match(sessionText(before,true),/共同输入 1 步/);
  build(5);
  const after=await playSession(root,{...options,against:before.id});
  assert.deepEqual(after.routes[1].errors,[]);
  assert.equal(after.routes[1].events[2].state,5);
  assert.equal(after.routes[1].events[2].previousState,3);
  assert.match(sessionText(after,false),/Shift\+ArrowRight × 150 ms/);
  assert.match(sessionText(after,false),/Previous published state · 3/);
  writeFileSync(path.join(root,'game/index.html'),'<body>Ready<script type="application/json" data-ga-state>?</script>');
  const unknown=await playSession(root,{...options,input:{a:[50],b:[60]}});
  assert.deepEqual(unknown.comparison,{prefix:0,text:'same',published:'unknown'});
  const missed=await playSession(root,{...options,input:{a:['#absent',50],b:['#absent',60]}});
  assert.deepEqual(missed.comparison,{prefix:1,text:'incomplete',published:'incomplete'});
});
