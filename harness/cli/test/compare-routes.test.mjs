import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,writeFileSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

test('compare_routes separates branches and replays both recorded inputs across edits and host restarts',t=>{
  const cwd=realpathSync(mkdtempSync(join(tmpdir(),'routes-')));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const env={...process.env,GA_LESSONS_DISABLED:'1'};
  const init=spawnSync(process.execPath,[fileURLToPath(new URL('../ga.mjs',import.meta.url)),'start','pair','Branch','--mode','native','--offline'],{cwd,env,encoding:'utf8'});
  assert.equal(init.status,0,init.stderr);
  const root=join(cwd,'pair'),entry='game/index.html';
  mkdirSync(join(root,'game'),{recursive:true});
  const edit=n=>writeFileSync(join(root,entry),`<button id="go" onclick="this.remove()">Begin</button><button id="l" onclick="document.body.append('left${n}')">L</button><button id="r" onclick="document.body.append('right')">R</button>`);
  function call(args){
    const input=JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'compare_routes',arguments:{entry,...args}}})+'\n';
    const p=spawnSync(process.execPath,[fileURLToPath(new URL('../../../scripts/game-anything.mjs',import.meta.url)),'play-host'],{cwd:root,input,encoding:'utf8',env,maxBuffer:4e6,timeout:45000});
    assert.ifError(p.error);
    assert.equal(p.status,0,p.stderr);
    return JSON.parse(p.stdout).result;
  }
  edit(1);
  assert.equal(call({routes:[['#l'],['#l']]}).isError,true);
  const before=call({prefix:['#go'],routes:[['#l'],['#r']]});
  assert.ok(!before.isError,before.content[0].text);
  assert.equal(before.content.filter(c=>c.type==='image').length,2);
  const old=JSON.parse(before.content[0].text);
  assert.equal(old.sharedInputs,1);
  assert.deepEqual(old.observedStartDifferences,[]);
  assert.equal(old.complete,true);
  assert.match(old.routes[0].end.text,/left1/);
  assert.doesNotMatch(old.routes[1].end.text,/left/);
  edit(2);
  const after=call({...old.replayRequest,frame:false});
  assert.ok(!after.isError,after.content[0].text);
  const current=JSON.parse(after.content[0].text);
  assert.ok(current.routes.every(r=>r.previous.changedBuild&&r.previous.sameInputs));
  assert.match(current.routes[0].previous.endpoint.text,/left1/);
  assert.match(current.routes[0].end.text,/left2/);
  assert.match(current.routes[1].end.text,/right/);
  const failed=call({routes:[['#missing'],['#r']],frame:false});
  assert.ok(failed.isError||!JSON.parse(failed.content[0].text).complete);
});
