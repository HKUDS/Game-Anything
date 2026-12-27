import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,existsSync,readdirSync} from 'node:fs';
import {spawnSync,execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {offerMedia,previousOffer} from '../lib/creation/agx.mjs';

function project(t) {
  const root=mkdtempSync(path.join(tmpdir(),'ga-agx-sandbox-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(path.join(root,'production'));
  writeFileSync(path.join(root,'production/flow.json'),JSON.stringify({engine:'creation',created:'fixture'}));
  return root;
}
const transport=async()=>Response.json({offset:0,total:0,items:[]});

test('AGX uses an explicit workspace cache and can reopen its offer',async t=>{
  const root=project(t),cache=path.join(root,'workspace-cache');
  const options={env:{GA_AGX_CACHE:cache},transport};
  assert.equal((await offerMedia(root,options)).state,'available');
  assert.equal(readdirSync(cache).length,1);
  assert.equal(previousOffer(root,cache).state,'offered');
  assert.equal(existsSync(path.join(root,'game')),false);
});

test('AGX failure categories exclude exception messages and credentials',async t=>{
  const root=project(t),cache=path.join(root,'cache');
  const secret='do-not-copy-exception-content';
  const failure=await offerMedia(root,{cache,transport:async()=>{throw Object.assign(Error(secret),{name:'TimeoutError'})}});
  assert.equal(failure.reason,'request-timeout');
  assert.equal(JSON.stringify(failure).includes(secret),false);
});

const sandbox=process.platform==='darwin' && spawnSync('codex',['--version'],{timeout:3000,encoding:'utf8'}).status===0;
test('workspace sandbox publishes the default offer after shared-cache write denial',{skip:!sandbox},t=>{
  const root=project(t);
  const module=new URL('../lib/creation/agx.mjs',import.meta.url).href;
  const script=path.join(root,'probe.mjs');
  writeFileSync(script,`import {offerMedia,previousOffer} from ${JSON.stringify(module)};
    import {existsSync,rmSync,mkdirSync,symlinkSync,unlinkSync,readdirSync} from 'node:fs';
    const options={env:{},transport:async()=>Response.json({offset:0,total:0,items:[]})};
    const result=await offerMedia(process.cwd(),options);
    const observed={state:result.state,local:existsSync('.ga-tmp/agx'),previous:previousOffer(process.cwd())?.state};
    rmSync('.ga-tmp',{recursive:true});mkdirSync('outside');
    symlinkSync(process.cwd()+'/outside','.ga-tmp');
    observed.linkedParent=(await offerMedia(process.cwd(),options)).state;
    unlinkSync('.ga-tmp');mkdirSync('.ga-tmp');symlinkSync(process.cwd()+'/outside','.ga-tmp/agx');
    observed.linkedChild=(await offerMedia(process.cwd(),options)).state;
    observed.outsideFiles=readdirSync('outside').length;
    console.log(JSON.stringify(observed));`);
  const output=execFileSync('codex',['sandbox','-c','sandbox_mode="workspace-write"','-c','sandbox_workspace_write.network_access=true','--',process.execPath,script],
    {cwd:root,encoding:'utf8',timeout:15000});
  assert.deepEqual(JSON.parse(output.trim()),{state:'available',local:true,previous:'offered',
    linkedParent:'unavailable',linkedChild:'unavailable',outsideFiles:0});
});
