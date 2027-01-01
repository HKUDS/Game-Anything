import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {projectHost} from '../lib/project/index.mjs';
import {projectKit} from '../../capabilities/creation.mjs';
import {getCreationContext} from '../lib/flow/index.mjs';
import {compile} from '../lib/project/production/compile.mjs';

const host=projectHost();
const cli=fileURLToPath(new URL('../ga.mjs',import.meta.url));
const run=(...args)=>JSON.parse(execFileSync(process.execPath,[cli,...args,'--json'],{encoding:'utf8',maxBuffer:4e6}));
const load=file=>JSON.parse(fs.readFileSync(file));
function tmp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-unified-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return name=>path.join(dir,name);
}

test('every registered builder round trips through old imports, host, SDK and composed output',async t=>{
  const p=tmp(t),inventory=run('project','capabilities','--all');
  assert.equal(inventory.creation.length,39);
  assert.equal(inventory.creation.filter(r=>r.domain!=='workshop').length,34);
  assert.ok(inventory.cli.some(x=>x.command==='start'&&x.flags.includes('recipe=')));
  for(const name of ['online','art studio','component','production profile','project compose'])
    assert.ok(inventory.cli.some(r=>r.command===name),name);
  const jobs=inventory.creation.map(({tool})=>({tool}));
  const result=host.compose({jobs},{out:p('all')});
  for(const {tool,input,operation} of result.recipe.jobs){
    const row=inventory.creation.find(r=>r.tool===tool);
    assert.ok(inventory.skills.some(s=>s.id===row.skill),row.skill);
    if(row.domain==='workshop'){
      assert.ok(inventory.cli.some(c=>c.command===tool));
      const expected=host.invoke(tool,operation,input);
      if(!['backend','collab'].includes(tool))for(const file of expected.files)
        assert.equal(fs.readFileSync(p('all/'+tool+'/'+file.name),'utf8'),file.content);
      continue;
    }
    const old=await import('../lib/project/production/'+tool+'.mjs');
    const plugin=old[tool==='world'?'layout':tool];
    assert.equal(plugin.manifest.id,tool);
    const expected=host.invoke(tool,operation,input);
    execFileSync(process.execPath,[path.join(path.dirname(cli),'lib/project/pack-sdk.mjs'),tool,p(tool)]);
    const guide={graybox:'DESIGN',hud:'SERVICES',pipeline:'STUDIO'}[tool];
    if(guide)assert.equal(fs.readFileSync(p(tool+'/README.md'),'utf8'),
      fs.readFileSync(new URL('../lib/project/production/'+guide+'.md',import.meta.url),'utf8'));
    const sdk=await import(path.join(p(tool),'index.mjs'));
    assert.deepEqual(sdk.invoke(operation,input),expected);
    for(const file of expected.files)assert.equal(fs.readFileSync(p('all/'+tool+'/'+file.name),'utf8'),file.content);
  }
  const manifest=load(p('all/pipeline/manifest.json'));
  compile(manifest,p('all'),p('packed'));
  const web=await import(p('packed/assets.mjs'));
  assert.deepEqual(web.default,load(p('packed/assets.json')));
  assert.throws(()=>host.compose({jobs},{out:p('all')}),/Destination exists/);
});

test('native and guided auto-select, compose and keep local edits on next',async t=>{
  const p=tmp(t);
  for(const mode of ['native','guided']){
    const root=p(mode);
    const brief=mode==='native'?'3D racing in heavy rain, mobile touch 90 fps, no audio':'3D 赛车、手机触控 90 帧、暴雨天气，不要音效';
    const start=run('start',root,brief,'--mode',mode,'--again','--offline');
    assert.deepEqual(start.creationKit.tools,['dynamics.space','handheld.build','weather.build']);
    const base=path.join(root,start.creationKit.directory);
    const recipe=load(path.join(base,'recipe.json'));
    const copy=run('project','compose','--input',path.join(base,'recipe.json'),'--out',p(mode+'-copy'));
    assert.equal(copy.digest,load(path.join(base,'build.json')).digest);
    assert.equal(recipe.jobs[1].input.fps,90);
    assert.equal(recipe.jobs[2].input.rain,1);
    assert.ok(!fs.existsSync(path.join(root,'game')));
    fs.mkdirSync(path.join(root,'game'));
    const target=path.join(root,'game/ga-tools/index.mjs');
    await getCreationContext(root,{offline:true});
    assert.ok(!fs.existsSync(target));
    const kit=projectKit(root,{install:true});
    assert.equal(kit.state,'installed');
    const api=await import(target);
    assert.equal(api.mobile.fps,90);assert.equal(typeof api.dynamics.crossing,'function');
    fs.appendFileSync(target,'// custom');
    assert.equal(run('next',root,'--offline').creationKit.state,'conflict');
    assert.ok(fs.readFileSync(target,'utf8').endsWith('// custom'));
    fs.appendFileSync(path.join(base,'weather/weather.gd'),'# edited');
    assert.equal(projectKit(root).state,'edited');
  }
});

test('bad recipes, disabled tools and linked destinations never overwrite files',t=>{
  const p=tmp(t);
  const start=run('start',p('bare'),'3D physics','--again','--mode','native','--recipe','none','--offline');
  assert.ok(!start.creationKit);
  for(const jobs of [[{tool:'director'},{tool:'director'}],[{tool:'__proto__'}],[{tool:'unity'}],
    [{tool:'handheld'},{tool:'dynamics',operation:'space',input:{}}]]){
    assert.throws(()=>host.compose({jobs},{out:p('bad')}));
    assert.ok(!fs.existsSync(p('bad')));
  }
  const recipe={jobs:[{tool:'handheld',input:{fps:72,eco:30,idle:12,battery:18}}]};
  fs.writeFileSync(p('input.json'),JSON.stringify(recipe));
  const result=run('start',p('safe'),'a puzzle','--recipe',p('input.json'),'--again','--offline');
  assert.deepEqual(result.creationKit.tools,['handheld.build']);
  fs.mkdirSync(p('outside'));fs.symlinkSync(p('outside'),p('safe/game'),'dir');
  assert.equal(projectKit(p('safe'),{install:true}).state,'unavailable');
  assert.deepEqual(fs.readdirSync(p('outside')),[]);
});

test('offline discovery and CLI agree about builders and non-executing specialist routes',async()=>{
  const brief='多人 3D 赛车，Unity，存档，多语言，不需要音效';
  const {discoverCapabilities}=await import('../lib/discovery/index.mjs');
  const inventory=run('project','capabilities','--all','--brief',brief);
  const local=await discoverCapabilities(brief,{offline:true});
  assert.deepEqual(local.routes,inventory.routes);
  assert.deepEqual(local.routes.builders.map(r=>r.tool+'.'+r.operation),['dynamics.space','languages.build']);
  assert.deepEqual(local.routes.workflows.map(r=>r.skill),['ga-online','ga-save-progression','ga-engine-unity']);
  for(const {command,skill} of local.routes.workflows){
    assert.ok(inventory.skills.some(s=>s.id===skill));
    if(command)assert.ok(inventory.cli.some(c=>c.command===command));
  }
});

test('an existing Air Mail project stages specialists without changing the playable files',t=>{
  const p=tmp(t);
  const original=fileURLToPath(new URL('../../../games/sky/',import.meta.url));
  const root=p('flight');
  fs.cpSync(original,root,{recursive:true});
  const first=run('start',root,'增加 3D 物理和暴雨天气，手机触控 90 帧','--mode','native','--offline');
  assert.deepEqual(first.creationKit.tools,['dynamics.space','handheld.build','weather.build']);
  assert.equal(first.creationKit.state,'built');
  assert.deepEqual(run('next',root,'--offline').creationKit,first.creationKit);
  assert.equal(projectKit(root,{install:true}).state,'built');
  const files=dir=>fs.readdirSync(path.join(dir,'game'),{recursive:true}).sort();
  assert.deepEqual(files(root),files(original));
  for(const name of ['ga.json',...files(root).map(file=>path.join('game',file))]){
    const source=path.join(original,name);
    if(fs.statSync(source).isFile())
      assert.ok(fs.readFileSync(source).equals(fs.readFileSync(path.join(root,name))),name);
  }
});

test('callback installation is repeatable, checks drift and detaches without losing unrelated edits',t=>{
  const p=tmp(t),root=p('existing'),file=p('existing/game/index.html');
  fs.cpSync(fileURLToPath(new URL('../../../games/garden/',import.meta.url)),root,{recursive:true});
  const original=fs.readFileSync(file,'utf8');
  run('start',root,'手机触控、音效、中英字幕','--offline');
  const bind=(...args)=>run('project','bind',root,...args);
  const plan=bind('--preview');
  assert.equal(plan.callbacks.state,'ready');
  assert.equal(fs.existsSync(p('existing/game/ga-tools')),false);
  const kit=bind();
  assert.equal(kit.callbacks.state,'linked');
  assert.deepEqual([...kit.callbacks.keys].sort(),['1','2','3','Backspace']);
  const linked=fs.readFileSync(file,'utf8');
  assert.deepEqual(bind(),kit);
  assert.equal(fs.readFileSync(file,'utf8'),linked);
  const name=linked.match(/ga-tools\/callbacks-[a-f0-9]+\.mjs/)[0];
  const mod=p('existing/game/'+name);
  fs.appendFileSync(mod,'// artist');
  assert.equal(bind('--preview').callbacks.state,'conflict');
  fs.appendFileSync(file,'<!-- user edit -->');
  assert.equal(bind('--undo').callbacks.state,'disabled');
  assert.equal(fs.readFileSync(file,'utf8'),original+'<!-- user edit -->');
  assert.match(fs.readFileSync(mod,'utf8'),/artist$/);
  assert.equal(projectKit(root,{install:true}).callbacks.state,'disabled');
});

test('custom entry discovery stays local and only links an identified public API',t=>{
  const p=tmp(t),root=p('custom');
  run('start',root,'touch controls and 3D physics','--again','--offline','--mode','guided');
  const manifest=load(p('custom/ga.json'));
  manifest.entry='game/pages/play.html';
  fs.writeFileSync(p('custom/ga.json'),JSON.stringify(manifest));
  fs.mkdirSync(p('custom/game/pages'),{recursive:true});
  const entry=p('custom/game/pages/play.html');
  const doc='<body><script src="../main.js"></script></body>';
  fs.writeFileSync(entry,doc);
  fs.writeFileSync(p('custom/game/main.js'),'window.Session={state(){return {turn:0}}};');
  assert.equal(projectKit(root,{install:true}).callbacks.state,'missing-api');
  assert.equal(fs.readFileSync(entry,'utf8'),doc);
  const plan=run('project','bind',root,'--api','Session','--preview');
  assert.deepEqual(plan.callbacks.pending,['dynamics']);
  assert.equal(plan.callbacks.state,'ready');
  assert.equal(fs.readFileSync(entry,'utf8'),doc);
  run('project','bind',root,'--api','Session');
  assert.match(fs.readFileSync(entry,'utf8'),/src="\.\.\/ga-tools\/callbacks-/);
  assert.equal(projectKit(root).callbacks.api,'Session');
  const linked=fs.readFileSync(entry,'utf8');
  fs.writeFileSync(entry,doc);
  assert.equal(projectKit(root,{install:true}).callbacks.state,'conflict');
  assert.equal(fs.readFileSync(entry,'utf8'),doc);
  fs.writeFileSync(entry,linked);
  run('project','bind',root,'--undo');
  assert.equal(fs.readFileSync(entry,'utf8'),doc);
});

test('private graph follows imports and refuses drift without touching the original source',t=>{
  const p=tmp(t),root=p('private');
  fs.cpSync(fileURLToPath(new URL('../../../games/relay/',import.meta.url)),root,{recursive:true});
  const html=p('private/game/index.html'),entry=fs.readFileSync(html,'utf8');
  const view=p('private/game/view.js'),original=fs.readFileSync(view,'utf8');
  const bind=(...args)=>run('project','bind',root,...args).callbacks;
  run('start',root,'character design and weather cinematics','--offline');
  const plan=bind('--preview');
  assert.equal(plan.engine.state,'ready');
  assert.ok(plan.engine.sites.some(s=>s.actor==='crew'&&s.camera==='cam'));
  assert.ok(!fs.existsSync(p('private/game/ga-tools')));
  const linked=bind();
  assert.deepEqual(linked,bind());
  assert.equal(fs.readFileSync(view,'utf8'),original);
  const sibling=path.join(root,linked.engine.files.find(f=>f.endsWith('-view.js')));
  assert.match(fs.readFileSync(sibling,'utf8'),/__gaPrivate.draw/);
  fs.appendFileSync(sibling,'// hand edit');
  assert.equal(bind('--preview').state,'conflict');
  fs.appendFileSync(view,'// custom');
  fs.appendFileSync(html,'<!-- owner -->');
  assert.equal(bind('--undo').state,'disabled');
  assert.equal(fs.readFileSync(html,'utf8'),entry+'<!-- owner -->');
  assert.equal(fs.readFileSync(view,'utf8'),original+'// custom');
  assert.ok(fs.readFileSync(sibling,'utf8').endsWith('// hand edit'));
  assert.equal(projectKit(root,{install:true}).callbacks.state,'disabled');
  assert.notEqual(bind().engine.key,linked.engine.key);
  fs.appendFileSync(view,'\n// new revision');
  assert.equal(bind('--preview').state,'conflict');
});

test('engine discovery leaves ambiguous actors, unknown renderers and impure paths alone',async t=>{
  const {enginePlan}=await import('../../capabilities/engine-source.mjs');
  const p=tmp(t),root=p('custom');
  fs.mkdirSync(p('custom/game'),{recursive:true});
  const file=p('custom/game/main.js');
  const preview=()=>enginePlan(root,{browser:['atelier','director','dynamics']},{jobs:[]},
    'game/index.html','<script type="module" src="./main.js"></script>');
  const source=`
    import * as ThreeLib from './vendor/three.js';
    const stage=new ThreeLib.Scene(), lens=new ThreeLib.PerspectiveCamera(), device=new ThreeLib.WebGLRenderer();
    const a=makeActor(),b=createHero();
    function render(){device.render(stage,lens)}
    throw Error('The CLI must not execute the game');
  `;
  fs.writeFileSync(file,source);
  const plan=preview();
  assert.deepEqual(plan.info.tools,['director']);
  assert.equal(plan.info.sites[0].actor,null);
  fs.writeFileSync(file,source.replace('WebGLRenderer','OtherRenderer'));
  assert.equal(preview(),undefined);
  fs.writeFileSync(file,`
    const target=group(), v=(...p)=>new T.Vector3(...p);
    function path(t){log(t);return v(t,t,t)}
    function check(x,y,t){
      target.position.set(x,y,0);
      const pos=path(t),dx=pos.x-x,dy=pos.y-y;
      return Math.abs(dx)<1&&Math.abs(dy)<2;
    }
  `);
  assert.equal(preview(),undefined);
});
