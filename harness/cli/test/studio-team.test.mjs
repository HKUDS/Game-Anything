import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {projectHost} from '../lib/project/index.mjs';
import {writeBundle,digest} from '../lib/project/production/common.mjs';
import {reimport} from '../lib/project/production/reimport.mjs';

const sample=name=>JSON.parse(fs.readFileSync(new URL('../lib/project/production/examples/'+name+'.json',import.meta.url)));
const host=projectHost();
function temp(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-team-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  return file=>path.join(root,file);
}

test('reimport preserves independent artist property edits over two revisions and blocks divergence',t=>{
  const p=temp(t), input=sample('atelier');
  const build=name=>writeBundle(p(name),host.invoke('atelier','build',input));
  build('current');
  const name='actor_Finch.tscn';
  const file=p('current/'+name);
  const edited=fs.readFileSync(file,'utf8').replace('Vector2(-22,0)','Vector2(-25,0)');
  fs.writeFileSync(file,edited);
  for(let i=1;i<=2;i++){
    input.palette[0].color='#00000'+i;
    build('next'+i);
    execFileSync(process.execPath,[p('next'+i+'/reimport.mjs'),p(i===1?'current':'merge1'),p('next'+i),p('merge'+i)]);
    const output=fs.readFileSync(p('merge'+i+'/'+name),'utf8');
    assert.ok(output.includes('Vector2(-25,0)') && output.includes('Color(0,0,'+i/255));
    assert.equal(JSON.parse(fs.readFileSync(p('merge'+i+'/concepts.json'))).identities.Finch[0].sha256,digest(output));
  }
  input.actors[0].layers[0].points[0][0]=-23;
  build('conflict');
  assert.throws(()=>reimport(p('merge2'),p('conflict'),p('bad')),/Property conflict/);
  assert.ok(!fs.existsSync(p('bad')));
  assert.equal(fs.readFileSync(file,'utf8'),edited);
});

test('batch art validates polygons and preserves shared identities',()=>{
  const x=sample('atelier');
  x.actors=Array.from({length:100},(_,i)=>({...x.actors[0],name:'A'+i}));
  for(const s of x.scenes) s.cast=x.actors.map(({name},i)=>({actor:name,at:[i,0],scale:1}));
  const out=host.invoke('atelier','build',x);
  assert.equal(out.files.filter(f=>f.name.startsWith('actor_')).length,200);
  x.actors[0].layers[0].points=[[0,0],[12,12],[0,12],[12,0]];
  assert.throws(()=>host.invoke('atelier','build',x),/Crossed contour/);
});

import {checkout,integrate,vtt} from '../lib/project/production/translate.mjs';
test('translation deliveries survive unrelated edits and reject stale source and timing',()=>{
  const x=sample('languages'), es=checkout(x,'es');
  es.lines[1].text='Ya está.';
  x.locales[1].lines[1].text='已点亮。';
  const updated=integrate(x,es);
  assert.equal(updated.locales[1].lines[1].text,'已点亮。');
  assert.equal(updated.locales[2].lines[1].text,'Ya está.');
  assert.match(vtt(updated,'es',{name:'A<B'}),/00:00:00.000 --> 00:00:01.500\nA&lt;B/);
  assert.throws(()=>vtt(updated,'es',{}),/Missing variable/);
  x.cues[1].end=3;
  assert.throws(()=>integrate(x,es),/Stale/);
  x.cues[1].end=2.5;
  x.locales[0].lines[1].text='Revised';
  assert.throws(()=>integrate(x,es),/Stale/);
});

import {discover,impact,compile} from '../lib/project/production/compile.mjs';
test('scan nested Godot links, trace impact, avoid publication on broken source',t=>{
  const p=temp(t);
  const x=sample('atelier');
  writeBundle(p('art'),host.invoke('atelier','build',x));
  const manifest={version:2,targets:['godot','web'],assets:[{name:'stage',path:'art/stage_Harbor.tscn',deps:[]}]};
  const actor=p('art/actor_Finch.tscn');
  fs.appendFileSync(actor,'\n[ext_resource type="Script" path="res://face.gd" id="3"]');
  fs.writeFileSync(p('face.gd'),'const FACE = preload("res://skin.json")');
  fs.writeFileSync(p('skin.json'),'{}');
  const full=discover(manifest,p('.'));
  assert.equal(full.assets.length,4);
  compile(full,p('.'),p('first'));
  fs.writeFileSync(p('skin.json'),'{"skin":1}');
  const preview=impact(full,p('.'),p('first'));
  assert.equal(preview.changed.length,4);
  assert.deepEqual(preview.causes.stage.upstream,full.assets[0].deps);
  assert.deepEqual(compile(full,p('.'),p('second'),p('first')).changed,preview.changed);
  fs.writeFileSync(p('skin.json'),'{');
  assert.throws(()=>compile(full,p('.'),p('bad'),p('second')),SyntaxError);
  assert.ok(!fs.existsSync(p('bad')));
  assert.ok(!fs.readdirSync(p('.')).some(s=>s.includes('.stage-')));
  fs.writeFileSync(p('face.gd'),'const OUT = load("../../external")');
  assert.throws(()=>discover(manifest,p('.')),/outside/);
});

test('isolated 3D SDK includes both engines and rejects unsafe grids',async t=>{
  const p=temp(t);
  execFileSync(process.execPath,[new URL('../lib/project/pack-sdk.mjs',import.meta.url).pathname,'dynamics',p('sdk')]);
  const tar=execFileSync('npm',['pack','./sdk','--silent','--offline','--ignore-scripts'],{cwd:p('.'),encoding:'utf8'}).trim();
  execFileSync('npm',['install','--offline','--ignore-scripts','--no-fund','--no-audit','./'+tar],{cwd:p('.')});
  fs.rmSync(p('sdk'),{recursive:true});
  const sdk=await import(p('node_modules/@game-anything/dynamics/index.mjs'));
  const input=JSON.parse(fs.readFileSync(p('node_modules/@game-anything/dynamics/space.json')));
  const output=sdk.invoke('space',input);
  assert.deepEqual(output,host.invoke('dynamics','space',input));
  assert.deepEqual(output.files.map(f=>f.name),['space.json','space.mjs','space.gd']);
  input.water.speed=200;assert.throws(()=>sdk.invoke('space',input),/Unstable/);
  input.water.speed=3;input.fabric.radius=.5;assert.throws(()=>sdk.invoke('space',input),/Overlapping/);
});

test('swept gate handles moving planes, high speed, tangent and second root',async()=>{
  const {crossing}=await import('../lib/project/production/space.mjs');
  const v=(x,y,z)=>({x,y,z});
  const gate={center:v(0,0,0),right:v(1,0,0),up:v(0,1,0),width:2,height:2};
  const shot={origin:v(0,0,1),velocity:v(0,0,-1000)};
  assert.equal(crossing(shot,gate,0,.001).t,.001);
  assert.equal(crossing(shot,gate,.001,1),null);
  assert.equal(crossing(shot,{...gate,drift:v(0,0,-500)},0,1).t,.002);
  assert.equal(crossing({...shot,origin:v(1,0,1)},gate,0,1),null);
  const arc={origin:v(3,0,2),velocity:v(-1.5,0,-3),acceleration:v(0,0,2)};
  assert.equal(crossing(arc,gate,0,3).t,2);
  assert.equal(crossing({...arc,origin:v(0,0,2.25)},gate,0,3),null);
  assert.throws(()=>crossing(arc,{...gate,up:gate.right},0,1),/Invalid/);
});

test('plural coverage, checkpoint validation and actor paint conflicts',async()=>{
  const {counts}=await import('../lib/project/production/locale-ui.mjs');
  assert.throws(()=>counts({en:{other:'{count}'}}),/one/);
  const format=counts({en:{one:'{count} jar',other:'{count} jars'}});
  assert.equal(format('en',1),'1 jar');
  assert.equal(format('en',0),'0 jars');
  assert.throws(()=>format('en',-.1),/Invalid/);
  const T=await import('../../../games/relay/game/vendor/three.js');
  const {paintProps}=await import('../lib/project/production/cast3d.mjs');
  const shared=new T.MeshBasicMaterial({color:0xffffff});
  const a=new T.Mesh(new T.BoxGeometry(),shared),b=a.clone();
  const look=paintProps([a],'#ffffff','#111111');
  assert.equal(b.material,shared);
  a.material.opacity=.5;
  assert.throws(()=>look.restore(),/Artist/);
  a.material.opacity=1;look.restore();assert.equal(a.material,shared);
  const {sequence}=await import('../lib/project/production/shots3d.mjs');
  const shot={from:[1,2,3],to:[2,1,3],aim:[0,0,0],duration:4,fov:46};
  let held=false;
  const timeline=sequence(new T.PerspectiveCamera(),[shot],{lock(){held=true;return ()=>held=false;},caption(){},pose(){}});
  timeline.play();timeline.advance(1);
  const checkpoint=timeline.checkpoint();timeline.stop();
  assert.throws(()=>timeline.play({...checkpoint,revision:'old'}),/Stale/);
  assert.equal(held,false);
});
