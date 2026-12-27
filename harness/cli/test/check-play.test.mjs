import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const cli=fileURLToPath(new URL('../../../scripts/game-anything.mjs',import.meta.url));
test('standalone play detects an extra directory, then verifies the same input and frame after repair',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'ga-seed-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  mkdirSync(join(cwd,'game/assets'),{recursive:true});
  writeFileSync(join(cwd,'game/assets/three.module.js'),'export const crop="Lettuce";');
  function edit(url) {
    writeFileSync(join(cwd,'game/index.html'),`<button id="seed">Choose</button>
      <script type="module">
        import {crop} from './${url}';
        document.querySelector('#seed').onclick=event=>event.target.textContent=crop;
      </script>`);
  }
  const args=JSON.stringify([{capture:true},'#seed']);
  function run(status,...rest){
    const p=spawnSync(process.execPath,[cli,'check-play',...rest],{cwd,encoding:'utf8',timeout:80000});
    assert.ifError(p.error);
    assert.equal(p.status,status,p.stderr);
    return JSON.parse(p.stdout);
  }
  edit('assets/three/three.module.js');
  const check=run(1,'--imports');
  assert.equal(check.executed,false);
  assert.equal(check.diagnoses[0].found,'assets/three.module.js');
  const failed=run(1,args);
  assert.match(failed.errors.join(' '),/Unavailable local script/);
  assert.equal(failed.states.at(-1).text,'Choose');
  edit(check.diagnoses[0].found);
  assert.deepEqual(run(0,'--imports').diagnoses,[]);
  const fixed=run(0,args);
  assert.deepEqual(fixed.steps,failed.steps);
  assert.notEqual(fixed.build,failed.build);
  assert.notEqual(fixed.dir,failed.dir);
  assert.deepEqual(fixed.errors,[]);
  assert.equal(fixed.states.at(-1).text,'Lettuce');
  assert.notEqual(fixed.captures[0].jpeg,fixed.jpeg);
  for(const result of [failed,fixed]){
    const file=join(result.dir,'final.jpg');
    assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),result.jpeg);
    assert.deepEqual(JSON.parse(readFileSync(join(result.dir,'trace.json'))),result);
  }
});
