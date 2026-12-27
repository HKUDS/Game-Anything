import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {mkdtemp,mkdir,readFile,realpath,rm,writeFile} from 'node:fs/promises';
import {homedir,tmpdir} from 'node:os';
import path from 'node:path';
import {createInterface} from 'node:readline';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {bindPreviewOrigin} from '../lib/preview-origin.mjs';
import {serve} from '../../core/runtime.mjs';

const cli=fileURLToPath(new URL('../ga.mjs',import.meta.url));
const registry=path.join(tmpdir(),'game-anything-preview-'+createHash('sha256').update(homedir()).digest('hex').slice(0,16),'preview-origins');
const sandbox=process.platform==='darwin' && spawnSync('codex',['--version'],{stdio:'ignore'}).status===0;

async function start(t,root){
  const child=spawn('codex',['sandbox','-c','sandbox_mode="workspace-write"','-c',
    'sandbox_workspace_write.network_access=true',process.execPath,cli,'serve',root,'--json'],
    {cwd:root,env:{...process.env,XDG_STATE_HOME:''},detached:true,stdio:['ignore','pipe','pipe']});
  let stderr='';child.stderr.on('data',data=>{stderr+=data;});
  const closed=once(child,'close');
  const stop=async()=>{
    if(child.exitCode===null && child.signalCode===null){try{process.kill(-child.pid,'SIGTERM')}catch(e){if(e.code!=='ESRCH')throw e}}
    await closed;
  };
  t.after(stop);
  const lines=createInterface({input:child.stdout});
  let timer;
  try{
    const result=await Promise.race([
      once(lines,'line').then(([line])=>({preview:JSON.parse(line)})),
      closed.then(([code])=>({code,stderr})),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Preview did not respond: '+stderr)),25000)})
    ]);
    return {...result,stop};
  }finally{clearTimeout(timer);lines.close()}
}

async function forget(id){
  const address=path.join(registry,id);
  const port=Number(await readFile(address,'utf8'));
  assert.ok(Number.isInteger(port)&&port>=22000&&port<32000);
  await rm(address);
  await rm(path.join(registry,String(port)),{recursive:true});
}

test('normal workspace sandbox preview starts without overrides and preserves origin, isolation and cleanup',
  {skip:!sandbox,timeout:90000},async t=>{

  const root=await mkdtemp(path.join(tmpdir(),'ga-workspace-serve-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(path.join(root,'game'));
  await writeFile(path.join(root,'game/index.html'),'<title>original</title>');
  await writeFile(path.join(root,'requirements.json'),'{"notes":"private brief"}');
  await writeFile(path.join(root,'ga.json'),JSON.stringify({id:'workspace-serve',title:'Workspace',genre:'puzzle',
    version:'1.0.0',entry:'game/index.html',claims:{knowledge:false},platforms:['desktop']}));
  const first=await start(t,root);
  assert.ok(first.preview,JSON.stringify(first));
  const id=createHash('sha256').update(await realpath(root)).digest('hex');
  t.after(()=>forget(id));
  const url=new URL(first.preview.url);
  assert.equal(url.hostname,'127.0.0.1');
  assert.equal((await fetch(url)).status,200);
  assert.match(await (await fetch(url)).text(),/original/);
  for(const route of ['/requirements.json','/production/','/node_modules/','/state/'])
    assert.equal((await fetch(new URL(route,url))).status,404);
  assert.equal(await readFile(path.join(registry,id),'utf8'),url.port);
  const conflict=await start(t,root);
  assert.notEqual(conflict.code,0);
  assert.match(conflict.stderr,/Saved preview port \d+ is in use/);
  assert.equal((await fetch(url)).status,200);
  await writeFile(path.join(root,'game/index.html'),'<title>changed</title>');
  assert.match(await (await fetch(url)).text(),/original/);
  await first.stop();
  await assert.rejects(fetch(url,{signal:AbortSignal.timeout(1500)}));
  const second=await start(t,root);
  assert.equal(new URL(second.preview.url).origin,url.origin);
  assert.match(await (await fetch(second.preview.url)).text(),/changed/);
  await second.stop();
  await assert.rejects(fetch(url,{signal:AbortSignal.timeout(1500)}));
});

test('corrupt saved ports remain errors and explicit state configuration is respected',async t=>{
  const base=await mkdtemp(path.join(tmpdir(),'ga-serve-state-'));
  t.after(()=>rm(base,{recursive:true,force:true}));
  const source=path.join(base,'project'),state=path.join(base,'state');
  await mkdir(source);
  await writeFile(path.join(source,'index.html'),'local');
  const directory=path.join(state,'game-anything/preview-origins');
  await mkdir(directory,{recursive:true});
  const identity=createHash('sha256').update(await realpath(source)).digest('hex');
  await writeFile(path.join(directory,identity),'99999');
  await assert.rejects(bindPreviewOrigin(source,port=>serve(source,{port}),{env:{XDG_STATE_HOME:state}}),/Invalid saved preview port/);
  const blocked=path.join(base,'file');
  await writeFile(blocked,'occupied');
  await assert.rejects(bindPreviewOrigin(source,port=>serve(source,{port}),{env:{XDG_STATE_HOME:blocked}}),{code:'ENOTDIR'});
});
