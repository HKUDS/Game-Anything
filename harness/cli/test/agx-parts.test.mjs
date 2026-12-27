import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,readFileSync,existsSync,readdirSync,rmSync} from 'node:fs';
import {sha256} from '../lib/reuse-files.mjs';
import {searchAgxParts,getAgxPart} from '../../../scripts/agx-parts.mjs';
const zip=files=>execFileSync('python3',['-c',`import io,json,sys,zipfile
out=io.BytesIO()
with zipfile.ZipFile(out,'w') as z:
 for name,text in json.loads(sys.argv[1]).items():z.writestr(name,text)
sys.stdout.buffer.write(out.getvalue())`,JSON.stringify(files)]);
async function fixture(t,overrides={}){
 const root=mkdtempSync(path.join(tmpdir(),'ga-agx-parts-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const files={'index.mjs':'export {noise} from "./noise.mjs"; const here=import.meta.url; globalThis.AGX_PACKAGE_EXECUTED=true;',
   'noise.mjs':'export const noise=()=>3;',
   'index.html':'<script type="module">import {noise} from "./index.mjs";document.body.textContent=noise();</script>',
   LICENSE:'MIT License\nCopyright original\nPermission is hereby granted, free of charge',...overrides};
 const component={entry:'index.mjs',example:'index.html',origin:{license:'MIT',id:'a'.repeat(16)},dependencies:[],api:'noise() -> number'};
 const manifest={id:'fixture-part',author:'Original author',version:'1.0.0',license:'MIT',...component,
   files:Object.fromEntries(Object.entries(files).map(([n,b])=>[n,sha256(Buffer.from(b))]))};
 let bytes=zip({...files,'manifest.json':JSON.stringify(manifest)});
 const row={id:'b'.repeat(16),type:'source',category:'component',name:{en:'fixture'},author:manifest.author,license:'MIT',
   format:'zip',bytes:bytes.length,sha256:sha256(bytes),pack:'fixture-part',packVersion:'1.0.0',revision:'d'.repeat(40),component};
 const calls=[];let status=200,redirect;
 const server=http.createServer((req,res)=>{
   calls.push({url:req.url,authorization:req.headers.authorization});
   if(status!==200){res.writeHead(status,{'Retry-After':'42'});res.end('unavailable');return;}
   if(req.url.endsWith('/download')){
     if(redirect){res.writeHead(302,{Location:redirect});res.end();return;}
     res.end(bytes);return;
   }
   if(req.url==='/blob'){res.end(bytes);return;}
   res.setHeader('content-type','application/json');
   if(req.url.includes('?'))res.end(JSON.stringify({total:1,offset:0,limit:12,items:[row]}));
   else res.end(JSON.stringify(row));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const endpoint='http://127.0.0.1:'+server.address().port+'/api/v1/gamehub/assets';
 return {root,row,manifest,files,calls,endpoint,options:{endpoint,env:{AGX_API_KEY:'test-host-key'}},
   setStatus:v=>status=v,setRedirect:v=>redirect=v,setBytes:v=>bytes=v,
   repack(updated){bytes=zip(updated);row.bytes=bytes.length;row.sha256=sha256(bytes);}};
}
test('delegates search to AGX and installs pinned source with bundled offline imports without running code',async t=>{
 const f=await fixture(t),query='wood texture';
 const search=await searchAgxParts(query,f.options);
 const url=new URL(f.calls[0].url,f.endpoint);assert.equal(url.searchParams.get('q'),query);
 assert.equal(url.searchParams.get('category'),'component');assert.equal(url.searchParams.get('type'),'source');
 assert.equal(search.items[0].id,f.row.id);
 const result=await getAgxPart(f.row.id,path.join(f.root,'installed'),f.options);
 assert.equal(result.state,'installed');assert.equal(result.resolvedImports.length,2);
 assert.equal(result.entry,path.join(result.directory,'index.mjs'));
 assert.equal(result.example,path.join(result.directory,'index.html'));
 assert.equal(globalThis.AGX_PACKAGE_EXECUTED,undefined);
 assert.equal(JSON.stringify(result).includes('test-host-key'),false);
 assert.equal(readFileSync(path.join(result.directory,'LICENSE'),'utf8'),f.files.LICENSE);
 assert.equal(result.files['noise.mjs'],sha256(Buffer.from(f.files['noise.mjs'])));
 await assert.rejects(()=>getAgxPart(f.row.id,result.directory,f.options),{code:'destination-exists'});
});
test('refuses unlicensed metadata, changed archives and file manifest mismatches with no publication',async t=>{
 const f=await fixture(t),dest=path.join(f.root,'installed');
 f.row.license='All rights reserved';await assert.rejects(()=>getAgxPart(f.row.id,dest,f.options),{code:'invalid-component'});
 f.row.license='MIT';f.setBytes(Buffer.alloc(f.row.bytes));await assert.rejects(()=>getAgxPart(f.row.id,dest,f.options),{code:'archive-mismatch'});
 f.repack({...f.files,'noise.mjs':'export const noise=()=>99;','manifest.json':JSON.stringify(f.manifest)});
 await assert.rejects(()=>getAgxPart(f.row.id,dest,f.options),{code:'file-mismatch'});
 assert.equal(existsSync(dest),false);assert.deepEqual(readdirSync(f.root),[]);
});
test('refuses nonbundled module dependencies and unsafe ZIP paths',async t=>{
 const f=await fixture(t,{'index.mjs':'import value from "https://external.invalid/not-offline.js";'}),dest=path.join(f.root,'installed');
 await assert.rejects(()=>getAgxPart(f.row.id,dest,f.options),{code:'unresolved-dependencies'});
 f.repack({...f.files,'../escape.mjs':'bad','manifest.json':JSON.stringify(f.manifest)});
 await assert.rejects(()=>getAgxPart(f.row.id,dest,f.options),/Unsafe reusable ZIP/);
 assert.equal(existsSync(path.join(f.root,'escape.mjs')),false);assert.equal(existsSync(dest),false);
});
test('credentials stay on the API request and rate limits retain the retry interval',async t=>{
 const f=await fixture(t);f.setRedirect('/blob');
 await getAgxPart(f.row.id,path.join(f.root,'installed'),f.options);
 assert.ok(f.calls.find(c=>c.url.endsWith('/download')).authorization);
 assert.equal(f.calls.find(c=>c.url==='/blob').authorization,undefined);
 f.setRedirect('https://untrusted.invalid/package.zip');
 await assert.rejects(()=>getAgxPart(f.row.id,path.join(f.root,'other'),f.options),{code:'invalid-redirect'});
 f.setStatus(429);await assert.rejects(()=>searchAgxParts('wood',f.options),{code:'rate-limited',http:429,retryAfterSeconds:42});
});
test('CLI accepts AGX_PARTS_ENDPOINT and returns JSON for search, get and account errors',async t=>{
 const f=await fixture(t),script=fileURLToPath(new URL('../../../scripts/agx-parts.mjs',import.meta.url));
 const env={...process.env,AGX_PARTS_ENDPOINT:f.endpoint};delete env.AGX_API_KEY;
 const run=args=>promisify(execFile)(process.execPath,[script,...args],{env});
 const search=JSON.parse((await run(['search'])).stdout);assert.equal(search.items[0].id,f.row.id);
 const installed=JSON.parse((await run(['get',f.row.id,path.join(f.root,'cli')])).stdout);assert.equal(installed.state,'installed');
 f.setStatus(401);
 await assert.rejects(()=>run(['search','wood']),error=>{
   const result=JSON.parse(error.stdout);assert.equal(result.state,'unavailable');assert.equal(result.code,'account-required');assert.equal(result.http,401);assert.ok(result.timing.totalMs>=0);return true;
 });
});

test('timed out downloads have a stable error code and measured request phases',async t=>{
 const f=await fixture(t);
 const options={...f.options,timeoutMs:20,transport:async(url,opts)=>{
   if(!url.endsWith('/download'))return fetch(url,opts);
   await new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(opts.signal.reason),{once:true}));
 }};
 await assert.rejects(()=>getAgxPart(f.row.id,path.join(f.root,'timeout'),options),error=>{
   assert.equal(error.code,'request-timeout');assert.equal(error.timeoutMs,20);
   assert.ok(error.timing.detailMs>=0);assert.ok(error.timing.downloadMs>=0);return true;
 });
 assert.equal(existsSync(path.join(f.root,'timeout')),false);
});

test('installed discovery contacts AGX only by request and retains local matches on failure',async t=>{
  const f=await fixture(t);
  const cli=fileURLToPath(new URL('../../../scripts/game-anything.mjs',import.meta.url));
  const env={...process.env,AGX_PARTS_ENDPOINT:f.endpoint};delete env.AGX_API_KEY;
  const run=async(...flags)=>JSON.parse((await promisify(execFile)(process.execPath,
    [cli,'find-parts','camera','--limit','1',...flags],{env})).stdout);
  const local=await run();
  assert.equal(f.calls.length,0);
  assert.ok(local.groups.community.length);
  const joined=await run('--agx');
  assert.deepEqual(joined.groups,local.groups);
  assert.equal(joined.agx.items[0].id,f.row.id);
  assert.equal(joined.agx.items[0].component.entry,'index.mjs');
  assert.equal(f.calls.length,1);
  f.setStatus(429);
  const partial=await run('--agx');
  assert.deepEqual(partial.groups,local.groups);
  assert.equal(partial.agx.code,'rate-limited');
});

test('an unmatched live query offers a separate bounded browse page without pretending a match or downloading',async t=>{
  const f=await fixture(t),urls=[];
  const options={...f.options,transport:async(url,opts)=>{
    urls.push(url);
    if(new URL(url).searchParams.get('q'))return new Response(JSON.stringify({total:0,offset:0,limit:12,items:[]}));
    return fetch(url,opts);
  }};
  const result=await searchAgxParts('unmatched game requirement',options);
  assert.equal(result.total,0);assert.deepEqual(result.items,[]);
  assert.equal(result.browse.total,1);assert.equal(result.browse.items[0].id,f.row.id);
  assert.match(result.browse.note,/not matches/);
  assert.equal(new URL(urls[1]).searchParams.get('limit'),'3');
  assert.equal(urls.length,2);assert.ok(urls.every(url=>!url.includes('/download')));
  assert.ok(result.timing.searchMs>=0&&result.timing.browseMs>=0);
  const browsing=await searchAgxParts('',options);
  assert.equal(browsing.total,1);assert.equal(browsing.browse,undefined);
  assert.equal(urls.length,3);
  const partial=await searchAgxParts('unmatched',{...options,transport:async(url)=>
    new URL(url).searchParams.get('q')
      ?new Response(JSON.stringify({total:0,offset:0,limit:12,items:[]}))
      :new Response('',{status:429})});
  assert.equal(partial.state,'available');assert.equal(partial.total,0);
  assert.equal(partial.browse.code,'rate-limited');
});

test('a reset retries only the catalog under its original deadline, never a rate limit or a download',async t=>{
 const f=await fixture(t),signals=[];
 const reset=()=>{throw new TypeError('fetch failed',{cause:{code:'ECONNRESET'}})};
 const opts={...f.options,browse:false,transport:async(url,{signal})=>{
   signals.push(signal);
   if(signals.length===1)reset();
   return Response.json({total:0,items:[]});
 }};
 const result=await searchAgxParts('not-present',opts);
 assert.equal(result.timing.catalogRetries,1);
 assert.equal(signals.length,2);
 assert.equal(signals[0],signals[1]);
 let count=0;
 await assert.rejects(searchAgxParts('anything',{...opts,transport:async()=>{count++;return new Response('',{status:429});}}),{http:429});
 assert.equal(count,1);
 let downloads=0;
 await assert.rejects(getAgxPart(f.row.id,path.join(f.root,'reset'),{...opts,transport:async url=>{
   if(url.endsWith('/download')){downloads++;reset()}
   return Response.json(f.row);
 }}),{code:'request-failed'});
 assert.equal(downloads,1);
});

test('a different archive than the selected offer is refused before download',async t=>{
 const f=await fixture(t),dest=path.join(f.root,'changed');
 await assert.rejects(getAgxPart(f.row.id,dest,{...f.options,expectedHash:'0'.repeat(64)}),{code:'component-changed'});
 assert.equal(f.calls.length,1);
 assert.equal(existsSync(dest),false);
 const installed=await getAgxPart(f.row.id,dest,{...f.options,expectedHash:f.row.sha256});
 assert.equal(installed.sha256,f.row.sha256);
});

test('unified AGX commands pin search, reject drift before download and audit without uploading local bytes',async t=>{
  const f=await fixture(t);
  const {onlineComponent}=await import('../../../gamehub/agx-components.mjs');
  const dir=path.join(f.root,'checked');
  const run=(action,value,flags={})=>onlineComponent({_:['component',action,value],agx:true,...flags},f.options);
  const {items:[part]}=await run('find','texture',{limit:'1'});
  assert.equal(part.ref,'agx-'+part.id+'@1.0.0#'+part.sha256);
  await assert.rejects(run('review',part.ref),/supports/);
  await assert.rejects(run('find','texture',{library:'private'}),/Unsupported/);
  await assert.rejects(run('install',part.id,{out:dir}),/full ref/);
  await assert.rejects(run('install',part.ref.replace('@1.0.0','@2.0.0'),{out:dir}),/changed/);
  assert.equal(f.calls.filter(c=>c.url.endsWith('/download')).length,0);
  await run('install',part.ref,{out:dir});
  assert.equal((await run('audit',part.ref,{project:dir})).state,'unchanged');
  const {writeFileSync}=await import('node:fs');
  writeFileSync(path.join(dir,'private.txt'),'unpublished edit');
  assert.deepEqual((await run('audit',part.ref,{project:dir})).changed,['private.txt']);
  f.row.author='Other';
  await assert.rejects(run('audit',part.ref,{project:dir}),/provenance/);
  f.setStatus(404);
  await assert.rejects(run('audit',part.ref,{project:dir}),/404/);
  assert.equal(readFileSync(path.join(dir,'private.txt'),'utf8'),'unpublished edit');
  assert.equal(f.calls.filter(c=>c.url.endsWith('/download')).length,1);
  assert.ok(f.calls.every(c=>!c.url.includes('private')));
});
