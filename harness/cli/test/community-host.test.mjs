import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync,mkdirSync,symlinkSync,readdirSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {sha256} from '../lib/reuse-files.mjs';
const script=fileURLToPath(new URL('../../../scripts/community-host.mjs',import.meta.url));
const call=(name,args={})=>({method:'tools/call',params:{name,arguments:args}});
function temporary(t){const root=mkdtempSync(path.join(tmpdir(),'ga-community-'));t.after(()=>rmSync(root,{recursive:true,force:true}));return realpathSync(root);}
async function fixture(t,dependencies=[]){
  const root=temporary(t),id='b'.repeat(16),requests=[];
  const files={'index.mjs':'export const sample=()=>4;', 'index.html':'<script type="module">import {sample} from "./index.mjs";document.body.textContent=sample();</script>',LICENSE:'MIT License\nPermission is hereby granted, free of charge'};
  const component={entry:'index.mjs',example:'index.html',origin:{license:'MIT'},dependencies,api:'sample() -> number'};
  const manifest={id:'fixture',version:'1.0.0',author:'Author',license:'MIT',...component,files:Object.fromEntries(Object.entries(files).map(([name,bytes])=>[name,sha256(Buffer.from(bytes))]))};
  const zip=execFileSync('python3',['-c','import io,json,sys,zipfile\nb=io.BytesIO()\nwith zipfile.ZipFile(b,"w") as z:\n for n,v in json.loads(sys.argv[1]).items():z.writestr(n,v)\nsys.stdout.buffer.write(b.getvalue())',JSON.stringify({...files,'manifest.json':JSON.stringify(manifest)})]);
  const row={id,type:'source',category:'component',name:{en:'Sample'},use:{en:'A sample'},license:'MIT',author:'Author',sha256:sha256(zip),bytes:zip.length,format:'zip',component,pack:'fixture',packVersion:'1.0.0'};
  let status=200;
  const server=createServer((req,res)=>{
    requests.push(req.url);
    if(status!==200){res.writeHead(status,{'Retry-After':'9'});res.end();return;}
    const url=new URL(req.url,'http://localhost');
    if(url.pathname.endsWith('/download'))res.end(zip);
    else if(url.search)res.end(JSON.stringify({total:url.searchParams.get('q')?0:1,limit:3,offset:0,items:url.searchParams.get('q')?[]:[row]}));
    else res.end(JSON.stringify(row));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
  return {root,id,requests,row,files,env:{...process.env,AGX_API_KEY:'test-host-key',AGX_PARTS_ENDPOINT:'http://127.0.0.1:'+server.address().port+'/assets'},setStatus:v=>status=v};
}
async function run(cwd,env,messages,command=[script]){
  const proc=spawn(process.execPath,command,{cwd,env,stdio:['pipe','pipe','pipe']});
  let stdout='',stderr='';proc.stdout.on('data',v=>stdout+=v);proc.stderr.on('data',v=>stderr+=v);
  const finish=new Promise((resolve,reject)=>{proc.once('error',reject);proc.once('exit',code=>{try{assert.equal(code,0,stderr);resolve(stdout.trim().split('\n').map(v=>JSON.parse(v)));}catch(e){reject(e);}});});
  proc.stdin.end(messages.map((message,id)=>JSON.stringify({jsonrpc:'2.0',id,...message})).join('\n')+'\n');
  return finish;
}
const result=reply=>JSON.parse(reply.result.content[0].text);

test('community MCP discovery is optional, keeps unmatched browse separate and preserves local results on network failure',async t=>{
  const f=await fixture(t);
  const setup=await run(f.root,f.env,[{method:'initialize'},{method:'tools/list'}]);
  assert.equal(setup[0].result.serverInfo.version,'0.1.4');
  assert.deepEqual(setup[1].result.tools.map(t=>t.name),['find_parts','agx_search','agx_get']);
  assert.equal(f.requests.length,0);
  const [search,joined]=await run(f.root,f.env,[call('agx_search',{query:'unknown game'}),call('find_parts',{query:'camera'})]);
  assert.equal(result(search).total,0);assert.deepEqual(result(search).items,[]);
  assert.equal(result(search).browse.items[0].id,f.id);
  assert.equal(result(search).browse.items[0].api,'sample() -> number');
  assert.equal(result(joined).agx.total,0);assert.ok(result(joined).groups.community.length);
  assert.ok(existsSync(path.join(result(joined).libraryRoot,result(joined).groups.community[0].entry)));
  assert.ok(f.requests.every(url=>!url.endsWith('/download')));
  f.setStatus(429);
  const [partial]=await run(f.root,f.env,[call('find_parts',{query:'camera'})]);
  assert.ok(result(partial).groups.community.length);assert.equal(result(partial).agx.code,'rate-limited');
  assert.equal(partial.result.isError,false);
  assert.ok(partial.result.content[0].text.length<=16000);
  assert.ok(!partial.result.content[0].text.includes('test-host-key'));
});

test('community MCP downloads pure and prefixed IDs to the workspace with correct receipts and never overwrites',async t=>{
  const f=await fixture(t);
  for(const id of [f.id,'part:'+f.id]){
    const cwd=temporary(t);
    const [ok,duplicate]=await run(cwd,f.env,[call('agx_get',{id}),call('agx_get',{id})]);
    const got=result(ok),folder=path.join(cwd,'game/agx-'+f.id);
    assert.equal(ok.result.isError,false);assert.equal(got.state,'installed');assert.equal(got.sha256,f.row.sha256);
    assert.equal(readFileSync(path.join(folder,'LICENSE'),'utf8'),f.files.LICENSE);
    assert.equal(got.component.api,'sample() -> number');assert.equal(got.example,'game/agx-'+f.id+'/index.html');
    const receipt=JSON.parse(readFileSync(path.join(folder,'agx-part.json'),'utf8'));
    assert.equal(path.resolve(cwd,receipt.directory),folder);assert.equal(path.resolve(cwd,receipt.integration.previewRoot),folder);
    assert.ok(!JSON.stringify(receipt).includes(cwd));
    assert.equal(path.resolve(cwd,receipt.entry),path.join(folder,'index.mjs'));
    assert.equal(result(duplicate).code,'destination-exists');
    assert.ok(!readdirSync(cwd).some(n=>n.startsWith('.ga-community-')));
  }
});

test('community MCP rejects path escape and a symbolic game directory without downloading',async t=>{
  const f=await fixture(t),outside=temporary(t);
  symlinkSync(outside,path.join(f.root,'game'));
  const replies=await run(f.root,f.env,[call('agx_get',{id:'../outside'}),call('agx_get',{id:f.id}),call('find_parts',{query:'x',catalog:'secret'})]);
  assert.deepEqual(replies.map(r=>result(r).code),['invalid-id','unsafe-game-directory','invalid-input']);
  assert.equal(f.requests.length,0);assert.deepEqual(readdirSync(outside),[]);
  assert.equal(existsSync(path.join(f.root,'agx-'+f.id)),false);
});

test('creation host checks the declared renderer and preserves the source of an offline call',async t=>{
  const command=[path.join(path.dirname(script),'game-anything.mjs'),'creation-host'];
  for(const revision of ['r187','r999']){
    const f=await fixture(t,['Three.js '+revision,'WebGL 2']);
    const env={...f.env,GA_LESSON_WORKSPACE:temporary(t),GA_CODEX_PLAYER_SECONDS:'0'};
    const [reply]=await run(f.root,env,[call('use_part',{id:f.id})],command);
    const item=result(reply);
    if(revision==='r999'){
      assert.equal(reply.result.isError,true);
      assert.match(item.message,/r999/);
      assert.deepEqual(readdirSync(path.join(f.root,'game')),[]);
      continue;
    }
    assert.equal(item.three,'./part-three/three.module.js');
    assert.ok(existsSync(path.join(f.root,'game/part-three/LICENSE')));
    assert.equal(item.license,'MIT');
    const html=path.join(f.root,'game/index.html');
    writeFileSync(html,`<body><script type="module">import {sample} from './agx-${f.id}/index.mjs';document.body.innerText=sample()</script>`);
    const [played]=await run(f.root,env,[call('play_game',{steps:[100]})],command);
    const observed=result(played);
    assert.equal(observed.after.text,'4');
    assert.ok(observed.components.some(c=>c.original&&c.selectedEntry&&c.names.includes('sample')));
  }
});
