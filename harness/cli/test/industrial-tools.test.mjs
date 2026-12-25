import assert from 'node:assert/strict';
import { test } from 'node:test';
import { production } from '../lib/production/index.mjs';

test('balance traces deficits and combat, inverse restores original table', () => {
  const input = { routes: [{ route:'A', initial:{power:3}, assumption:'one reward', rows:[
    {time:1,unit:'power',source:'quest',sink:'inventory',amount:0,claim:'Q'},
    {time:2,unit:'power',source:'inventory',sink:'repair',amount:4},
  ] }], combat:[{route:'A',move:'cast',unit:'power',cost:1,damage:4,health:5}] };
  const changes=[{coordinate:'/routes/0/rows/0/amount',before:0,after:3}];
  const r=production('balance',{...input, changes});
  assert.equal(r.baseline.routes[0].firstGap.coordinate,'/routes/0/rows/1/amount');
  assert.equal(r.result.combat[0].hits,2);
  assert.equal(r.result.combat[0].remaining,0);
  assert.deepEqual(production('balance',{...r.candidate,changes:r.inverse}).candidate,input);
  assert.throws(()=>production('balance',{...r.candidate,changes}),{exit:4});
  const rows=input.routes[0].rows;
  rows[0].amount=0.1;
  assert.throws(()=>production('balance',input),/integer/);
  rows[0].amount=0;
  rows[1].claim='Q';
  assert.throws(()=>production('balance',input),/duplicate/);
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { engineInventory } from '../lib/doctor-engines.mjs';
const godot = engineInventory({godotOnly:true}).godot;
const native = { skip:!godot?.supported && 'Requires Godot 4' };
const route = {scene:'motion',quality:'headless',stepMs:1000/60,save:{x:0,version:1},
  inputs:['wait','move','wait'],expected:[{key:'x',value:1}]};
const trusted = {trusted:true};
function fixture(t, config={}) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-motion-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.cpSync(fileURLToPath(new URL('fixtures/industrial/',import.meta.url)),root,{recursive:true});
  fs.writeFileSync(path.join(root,'variant.json'),JSON.stringify({broken:false,delay:0,version:1,...config}));
  return {root, command:[godot.bin,'--headless','--path','.','--script','driver.gd']};
}
test('automation requires trust and retains reports without recordings',()=>{
  assert.throws(()=>production('play',{}),{exit:3});
  assert.equal(production('repro',{report:'stuck'},trusted).status,'unreproduced');
});
test('native input playback reproduces, shrinks, verifies fix and catches reintroduction',native,t=>{
  const build=fixture(t,{broken:true});
  const input={report:'stuck',build,route};
  const reference=production('repro',{...input,minimize:true,control:fixture(t)},trusted);
  assert.equal(reference.failures,2);
  assert.deepEqual(reference.reducedInputs,['move']);
  const fixed=production('repro',{...input,reference,build:fixture(t)},trusted);
  assert.equal(fixed.status,'passed');
  const again=production('repro',{...input,reference},trusted);
  assert.equal(again.fingerprint,reference.fingerprint);
  assert.equal(again.status,'failed');
});

test('profile separates noise, a measured slowdown and its removal on native runs',native,t=>{
  const baseline=fixture(t), candidate=fixture(t,{delay:6});
  const healthy=production('profile',{baseline,candidate:baseline,route},trusted);
  assert.equal(healthy.regression,false);
  const slow=production('profile',{baseline,candidate,route},trusted);
  assert.ok(slow.regression && slow.slower>=4);
  assert.equal(slow.pairs[0].before.stats.gpuMs,null);
  const optimized=production('profile',{baseline:candidate,candidate:baseline,route},trusted);
  assert.ok(optimized.improved && !optimized.regression);
  t.diagnostic(JSON.stringify({healthy:healthy.newMs,slow:slow.newMs,optimized:optimized.newMs,metric:'script elapsed ms'}));
});

test('offline rehearsal restores a preserved save, never the migrated one', {skip:!godot?.supported || process.platform!=='darwin'},t=>{
  const destination=fs.mkdtempSync(path.join(os.tmpdir(),'ga-rehearse-'));
  t.after(()=>fs.rmSync(destination,{recursive:true,force:true}));
  const next={...route,expected:[{key:'x',value:2}]};
  const input={previous:fixture(t),candidate:fixture(t,{version:2}),first:route,upgrade:next,rollback:next,
    saveVersions:[1,2],destination,languages:['en'],rights:[{asset:'fixture',license:'test',owner:'local'}]};
  fs.chmodSync(path.join(input.previous.root,"driver.gd"),0o775);
  const report=production('release',input,trusted);
  assert.deepEqual(report.steps.map(s=>s.observed.save.version),[1,2,1]);
  assert.equal(report.steps[1].inputSave,report.steps[2].inputSave);
  assert.equal(report.status,'partial');
  assert.throws(()=>production('release',{...input,saveVersions:[1,3]},trusted),{exit:5});
});

test('generic Godot actions and property reads work on an unchanged project',native,t=>{
  const root=fileURLToPath(new URL('../lib/project/harbor/',import.meta.url));
  const result=production('play',{build:{root,engine:'godot'},route:{
    scene:'res://port.tscn',quality:'headless',stepMs:1000/60,
    inputs:[{zone:'walk',frames:240,actions:['ui_up'],observe:[
      {node:'Player',property:'position:x',key:'x'},{node:'lamp-7',property:'light_energy',key:'lamp'}]}],
    expected:[{key:'x',value:14,tolerance:0.25},{key:'lamp',value:6}]}},trusted);
  t.diagnostic(JSON.stringify(result.observed.events));
  assert.equal(result.status,'passed');
});

test('optimization excludes a faster candidate that fails the recorded gameplay assertions',native,t=>{
  const result=production('optimize',{baseline:fixture(t,{delay:7}), route,
    candidates:[{label:'incorrect',build:fixture(t,{broken:true})},{label:'healthy',build:fixture(t)}]},trusted);
  assert.equal(result.selected.label,'healthy');
  assert.match(result.trials[0].rejected,/diverged/);
});

import { spawnSync } from 'node:child_process';
test('CLI distinguishes missing evidence, wrong observations and successful play',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-runner-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const cli=fileURLToPath(new URL('../ga.mjs',import.meta.url));
  const file=path.join(root,'request.json');
  function call(action,input,status) {
    fs.writeFileSync(file,JSON.stringify(input));
    const result=spawnSync(process.execPath,[cli,'production',action,file,'--json','--trusted-package'],{encoding:'utf8'});
    assert.equal(result.status,status,result.stdout+result.stderr);
    return JSON.parse(result.stdout);
  }
  assert.equal(call('repro',{report:'missing save'},6).status,'unreproduced');
  const testBuild = output => ({root,command:[process.execPath,'-e','console.log('+JSON.stringify(output)+')']});
  assert.match(call('play',{route,build:testBuild('GA_OBSERVATION bad')},5).message,/Invalid play/);
  const playback = value => ({route,build:testBuild('GA_OBSERVATION '+JSON.stringify({
    scene:route.scene,consumed:route.inputs.length,events:[{key:'x',value}]}))});
  assert.equal(call('play',playback(0),5).difference.index,0);
  assert.equal(call('play',playback(1),0).status,'passed');
});

const harbor = fileURLToPath(new URL('../lib/project/harbor/',import.meta.url));
const walk = frames => ({scene:'res://port.tscn',quality:'headless',stepMs:1000/60,
  inputs:[{zone:'move',actions:['ui_up'],frames,observe:[{node:'Player',property:'position:x',key:'x'}]}],
  expected:[{key:'x',value:-2+frames/15,tolerance:0.0001}]});
test('one, two and three input ticks have exact displacement and invalid quality is rejected',native,()=>{
  const build={root:harbor,engine:'godot'};
  for (const frames of [1,2,3]) assert.equal(production('play',{build,route:walk(frames)},trusted).status,'passed');
  assert.throws(()=>production('play',{build,route:{...walk(1),quality:'unknown-preset'}},trusted),/quality/i);
});
test('shrinking preserves the only observation and the failing report',native,t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-broken-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.cpSync(harbor,root,{recursive:true});
  const script=path.join(root,'walk.gd');
  fs.writeFileSync(script,fs.readFileSync(script,'utf8').replace('move.y * 4','move.y * 0'));
  const r=production('repro',{report:'stuck',minimize:true,control:{root:harbor,engine:'godot'},
    build:{root,engine:'godot'},route:walk(3)},trusted);
  assert.equal(r.failures,2);
  assert.equal(r.reducedInputs.length,1);
});
test('all slower and over budget is a failed optimization',native,t=>{
  const r=production('optimize',{baseline:fixture(t),route,budgetMs:1,
    candidates:[{label:'slow',build:fixture(t,{delay:8})}]},trusted);
  assert.equal(r.selected,null);
  assert.equal(r.status,'failed');
});
test('release refuses a version-only save that ignored progression', {skip:process.platform!=='darwin'},t=>{
  const destination=fs.mkdtempSync(path.join(os.tmpdir(),'ga-ignored-save-'));
  t.after(()=>fs.rmSync(destination,{recursive:true,force:true}));
  const make=version=>{
    const root=path.join(destination,String(version));
    fs.mkdirSync(root);
    fs.writeFileSync(path.join(root,'broken'),"#!/bin/sh\necho 'GA_OBSERVATION "+
      JSON.stringify({scene:'motion',consumed:3,events:route.expected,save:{version}})+"'\n",{mode:0o755});
    return {root,command:['broken']};
  };
  assert.throws(()=>production('release',{previous:make(1),candidate:make(2),first:route,upgrade:route,
    rollback:route,saveVersions:[1,2],destination,languages:['en'],rights:[{asset:'test',license:'test',owner:'test'}]},trusted),{exit:5});
});

test('frame reduction keeps an observation and stops at the passing control boundary',native,t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-frames-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const root=path.join(dir,'stuck');
  fs.cpSync(harbor,root,{recursive:true});
  const script=path.join(root,'walk.gd');
  fs.writeFileSync(script,fs.readFileSync(script,'utf8').replace('move.y * 4','move.y * 0'));
  const original={...walk(64),expected:[{key:'x',min:-1.01}]};
  const control={root:harbor,engine:'godot'};
  const request={build:{root,engine:'godot'},route:original,report:'Stuck at spawn',
    control,minimize:true,minimizeFrames:true,destination:dir};
  const result=production('repro',request,trusted);
  assert.equal(result.failures,2);
  assert.equal(result.route.inputs[0].frames,64);
  assert.deepEqual(result.reducedInputs,walk(15).inputs);
  assert.ok(result.frameTrials.some(t=>!t.accepted && t.frames===14));
  const minimal=JSON.parse(fs.readFileSync(path.join(result.folder,'minimal.json')));
  assert.equal(production('repro',minimal,trusted).failures,2);
  assert.equal(production('play',{build:control,route:minimal.route},trusted).status,'passed');
  assert.throws(()=>production('repro',{...request,minimize:false},trusted),/minimizeFrames/);
  assert.throws(()=>production('repro',{...request,route},trusted),/timed action blocks/);
});

test('a faster route with an over-budget transition cannot win optimization',native,t=>{
  const baseline=fixture(t,{delay:8}),candidate=fixture(t,{delay:1});
  const file=path.join(candidate.root,'driver.gd');
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('int(cfg.delay)','20 if action == "move" else int(cfg.delay)'));
  const inputs=[...Array(30).fill('wait'),'move'];
  const zoneBudgets=[{zone:'move',stat:'peak',limitMs:12},{zone:'wait',stat:'p99',limitMs:15}];
  const request={baseline,route:{...route,inputs},zoneBudgets};
  const r=production('optimize',{...request,candidates:[{label:'hitch',build:candidate}]},trusted);
  const report=r.trials[0].report;
  assert.ok(report.improved && !report.overBudget && report.zoneOverBudget);
  assert.equal(report.zoneChecks[0].exceeded,5);
  assert.equal(report.zoneChecks[0].after.length,5);
  assert.equal(report.zoneChecks[1].overBudget,false);
  assert.equal(r.selected,null);
  assert.equal(r.status,'failed');
  t.diagnostic(JSON.stringify({routeP95:report.newMs,checks:report.zoneChecks}));
  const good=production('profile',{...request,candidate:fixture(t,{delay:1})},trusted);
  assert.equal(good.status,'passed');
  assert.equal(good.zoneOverBudget,false);
  assert.throws(()=>production('profile',{...request,candidate,zoneBudgets:[zoneBudgets[0],zoneBudgets[0]]},trusted),/distinct zone/);
  assert.throws(()=>production('profile',{...request,candidate,zoneBudgets:[{zone:'absent',stat:'peak',limitMs:3}]},trusted),/Missing post-warmup/);
});

test('zone limits use the requested metric, exclude warmup and accept equality without an engine',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-zones-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const build={root,command:[process.execPath,'play.mjs']};
  fs.writeFileSync(path.join(root,'play.mjs'),`
    import fs from 'node:fs';
    const {scene,inputs}=JSON.parse(fs.readFileSync(process.env.GA_PLAY_REQUEST));
    const samples=inputs.map((zone,i)=>({zone,ms:50,gpuMs:i===0?99:4}));
    console.log('GA_OBSERVATION '+JSON.stringify({scene,consumed:inputs.length,samples,events:[{key:'x',value:1}]}));`);
  const request={baseline:build,candidate:build,route:{...route,inputs:['load','move','move']},metric:'gpuMs',
    zoneBudgets:[{zone:'move',stat:'p95',limitMs:4}]};
  const result=production('profile',request,trusted);
  assert.equal(result.status,'passed');
  assert.equal(result.zoneChecks[0].candidateMs,4);
  assert.equal(result.zoneChecks[0].exceeded,0);
  assert.throws(()=>production('profile',{...request,zoneBudgets:[{zone:'load',stat:'p95',limitMs:12}]},trusted),
    /Missing post-warmup zone: load/);
  assert.throws(()=>production('repro',{build,route,report:'stuck',minimize:true,minimizeFrames:true},trusted),
    /timed action blocks/);
});
