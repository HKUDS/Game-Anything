import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { assemble, repairScene } from '../lib/scene-assembly.mjs';

function entry(t, id) {
  const root=mkdtempSync(path.join(tmpdir(),'ga-scene-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const pkg={root,path:(...args)=>path.join(root,...args),manifest:{entry:'game/index.html'}};
  mkdirSync(pkg.path('game'));
  writeFileSync(pkg.path('game/index.html'),`<!doctype html><body style="margin:0">
  <canvas data-ga-scene="${id}" style="width:100vw;height:100vh;display:block"></canvas></body>`);
  return pkg;
}

test('assemble a chosen scene once and preserve a later local edit',t=>{
  const pkg=entry(t,'ink');
  const step=()=>assemble(pkg,{});
  assert.equal(step().settings.scene,'ink');
  step();
  const html=readFileSync(pkg.path('game/index.html'),'utf8');
  assert.equal(html.split('ga-scene/player.js').length,2);
  writeFileSync(pkg.path('game/ga-scene/ink.js'),'// handmade');
  assert.throws(step,/local changes/);
  assert.equal(readFileSync(pkg.path('game/ga-scene/ink.js'),'utf8'),'// handmade');
  assert.throws(()=>assemble(pkg,{scene:{id:'orbit'}}),/Three.js/);
  assert.throws(()=>assemble(pkg,{scene:{id:'..'}}),/Choose/);
});

test('actual game entry is recaptured and a better shot persists', async t=>{
  const pkg=entry(t,'coast');
  const {settings}=assemble(pkg,{scene:{distance:11,exposure:.21}});
  const result=await repairScene(pkg,settings);
  assert.ok(result.rounds.length>=2);
  const initial=result.rounds[0],chosen=result.rounds.find(r=>r.file===result.selected);
  assert.ok(initial.issues.includes('subject-clipped'));
  assert.ok(chosen.score>initial.score);
  assert.deepEqual(chosen.issues,[]);
  assert.ok(readFileSync(pkg.path('game/ga-scene/settings.js'),'utf8').includes(JSON.stringify(result.settings,null,2)));
  assert.ok(readFileSync(pkg.path('qa/scene',chosen.file)).length>1000);
});
