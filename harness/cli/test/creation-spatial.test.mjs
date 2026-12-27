import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveContact} from '../lib/creation/spatial.mjs';
import {playSession} from '../lib/creation/session.mjs';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

function body(x,vx,inv=1) {
  return {p:{x,y:0,z:0},v:{x:vx,y:0,z:1},inv,r:1,bounce:1};
}

test('contact respects mass and tangent velocity, separated bodies exert no force',()=>{
  const a=body(0,3),b=body(1.9,0,.5);
  assert.equal(resolveContact(a,b),3);
  assert.deepEqual([a.v.x,b.v.x,a.v.z,b.v.z],[-1,2,1,1]);
  assert.ok(Math.abs(b.p.x-a.p.x-2)<1e-8);
  b.p.x=5;
  assert.equal(resolveContact(a,b),undefined);
  const wall=body(0,0,0),out=body(1.5,2);
  assert.equal(resolveContact(wall,out),0);
  assert.deepEqual([wall.p.x,out.p.x,out.v.x],[0,2,2]);
  out.p.x=0;
  resolveContact(wall,out);
  assert.equal(out.p.x,2);
});

test('an explicitly requested sandbox has physical input, real replay and no fake reuse; authored controls replace the demo',async t=>{
  const cwd=mkdtempSync(path.join(tmpdir(),'ga-motion-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const env={...process.env,GA_LESSON_WORKSPACE:cwd};
  for(const k of ['GA_LESSONS_DISABLED','GA_DEADLINE_MS','GA_REUSE_CATALOG','GAMEHUB_ROOT'])delete env[k];
  const cli=fileURLToPath(new URL('../ga.mjs',import.meta.url));
  const result=JSON.parse(execFileSync(process.execPath,[cli,'start','fort','来个 3D 古堡游戏','--mode','auto','--opening','spatial','--feedback','--offline','--json'],{cwd,env,encoding:'utf8'}));
  const root=path.join(cwd,'fort'),installed=result.loop.installed;
  assert.equal(installed.spatial,true);
  assert.equal(installed.calculation,undefined);
  assert.deepEqual(installed.trial.errors,[]);
  assert.match(installed.trial.events.join(' '),/xyz/);
  assert.equal(existsSync(path.join(root,'game/reuse')),false);
  const file=path.join(root,'game/index.html');
  assert.doesNotMatch(readFileSync(file,'utf8'),/choice-0/);
  const cache=path.dirname(path.dirname(path.dirname(installed.trial.frames)));
  const options={cache,env};
  const manifest=path.join(root,'ga.json');
  const pkg=JSON.parse(readFileSync(manifest));
  pkg.play.steps=[{click:'#new'}];
  writeFileSync(manifest,JSON.stringify(pkg));
  writeFileSync(file,`<button id="new" onclick="this.innerText='moved'">go</button>`);
  const after=await playSession(root,{...options,automatic:true});
  assert.ok(after.previous);
  assert.equal(after.routes[0].events.at(-1).appeared,'moved');
});
