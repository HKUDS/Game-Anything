import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,rmSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const repo=fileURLToPath(new URL('../../../',import.meta.url));
const pkg=path.resolve(process.env.GA_TEST_PACKAGE_ROOT||repo);
const tag=process.env.GA_TEST_PACKAGE_ROOT?'installed':'repository';
const evidence=process.env.GA_TEST_RESOURCE_EVIDENCE || mkdtempSync(path.join(tmpdir(),'ga-resources-'));
if (process.env.GA_TEST_RESOURCE_EVIDENCE) mkdirSync(evidence,{recursive:true});
else after(()=>rmSync(evidence,{recursive:true,force:true}));
const {loadReuseCatalog,searchReuse,installReuse,inspectReuse}=await import(pathToFileURL(path.join(pkg,'harness/cli/lib/reuse.mjs')));
const {offerMedia,resolveMedia,inspectSource}=await import(pathToFileURL(path.join(pkg,'harness/cli/lib/creation/agx.mjs')));
const {serve}=await import(pathToFileURL(path.join(pkg,'harness/core/runtime.mjs')));
const {launchPlayBrowser}=await import(pathToFileURL(path.join(pkg,'harness/cli/lib/creation/play-host.mjs')));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const save=(file,value)=>writeFileSync(file,JSON.stringify(value,null,2)+'\n');
const folder=name=>mkdtempSync(path.join(evidence,tag+'-'+name+'-'));
function project(root,name='demo') {
  mkdirSync(path.join(root,'production'),{recursive:true});
  mkdirSync(path.join(root,'game'),{recursive:true});
  save(path.join(root,'production/flow.json'),{version:9,engine:'creation',created:new Date().toISOString(),request:'资源与组件真实运行检查'});
  save(path.join(root,'ga.json'),{id:name,title:name,genre:'puzzle',version:'0.1.0',entry:'game/index.html'});
}
async function browserRun(root,output,check) {
  const server=await serve(root,{scope:'game'});
  let browser;
  try {
    browser=await launchPlayBrowser();
    const page=await browser.newPage({viewport:{width:900,height:650},serviceWorkers:'block'});
    const errors=[],blocked=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',response=>{if(response.status()>=400)errors.push(response.status()+' '+new URL(response.url()).pathname);});
    const base=new URL(server.base);
    await page.route('**/*',route=>{
      if(new URL(route.request().url()).origin===base.origin)return route.continue();
      blocked.push(new URL(route.request().url()).hostname);
      return route.abort();
    });
    await page.goto(new URL('game/index.html',base).href,{waitUntil:'networkidle'});
    await page.screenshot({path:path.join(output,'opening.jpg'),type:'jpeg'});
    const result=await check(page);
    await page.screenshot({path:path.join(output,'after-input.jpg'),type:'jpeg'});
    assert.deepEqual(errors,[]);
    assert.deepEqual(blocked,[]);
    return {result,errors,blocked};
  } finally {await browser?.close();await server.close();}
}

test('installed library finds, licenses and runs an original component after real browser input',{timeout:60000},async()=>{
  const output=folder('component'),root=path.join(output,'project');
  project(root);
  const catalog=await loadReuseCatalog(path.join(pkg,'harness/reuse/index.json'));
  const hits=searchReuse(catalog,'资源转移');
  const selected=hits.find(row=>row.id==='garden-transfer');
  assert.ok(selected);
  assert.equal(selected.license,'MIT');
  assert.ok(selected.sources.length>0);
  await installReuse(root,['garden-transfer'],catalog);
  assert.ok(inspectReuse(root).modules.find(row=>row.id==='garden-transfer')?.installed);
  const license=readFileSync(path.join(root,'game/reuse/garden-transfer/LICENSE'),'utf8');
  assert.match(license,/Permission is hereby granted/);
  writeFileSync(path.join(root,'game/index.html'),`<!doctype html><meta charset="utf-8"><style>body{background:#eee3ce;font:24px sans-serif;padding:50px}button{font:inherit}</style><h1>容器转移</h1><output id="amount">6 / 0 / 0</output><button id="pour">从容器一倒入二</button><script type="module">import {create} from './reuse/garden-transfer/index.mjs';const rule=create();let amount=[6,0,0];window.ready=true;document.querySelector('#pour').onclick=()=>{const next=rule.step([6,4,2],amount,[2,2,2],0,1);amount=next.amount;document.querySelector('#amount').textContent=amount.join(' / ');window.observed=next};</script>`);
  const played=await browserRun(root,output,async page=>{
    await page.waitForFunction(()=>window.ready===true);
    assert.equal(await page.locator('#amount').textContent(),'6 / 0 / 0');
    await page.locator('#pour').click();
    assert.equal(await page.locator('#amount').textContent(),'2 / 4 / 0');
    const state=await page.evaluate(()=>window.observed);
    assert.deepEqual(state.amount,[2,4,0]);
    assert.equal(state.changed,true);
    return state;
  });
  const component=path.join(root,'game/reuse/garden-transfer/index.mjs');
  writeFileSync(component,readFileSync(component,'utf8')+'\n// local integrity probe\n');
  assert.equal(inspectReuse(root).modules.find(row=>row.id==='garden-transfer').installed,false);
  save(path.join(evidence,tag+'-component.json'),{package:pkg,output,component:selected.id,revision:selected.revision,license:selected.license,played,changedComponentRejected:true});
});

test('live AGX cache is reauthorized, verified, rendered and inspected without network downloads',
  {skip:process.env.GA_TEST_LIVE_RESOURCES!=='1',timeout:180000},async t=>{
  const output=folder('agx'),root=path.join(output,'project'),cache=path.join(output,'cache');
  project(root,'live-resource');
  const sharedCache=path.join(homedir(),'.cache/game-anything/agx');
  const original=globalThis.fetch,rows=new Map(),requests=[];
  let blockedDownloads=0;
  globalThis.fetch=async(url,settings={})=>{
    const address=new URL(url);
    if(address.pathname.endsWith('/download')) {
      blockedDownloads++;
      throw Error('Network downloads are disabled in this check');
    }
    assert.equal(address.hostname,'agx.cool');
    assert.equal(settings.method??'GET','GET');
    assert.equal(address.pathname,'/api/v1/gamehub/assets');
    const response=await original(url,settings);
    requests.push({path:address.pathname,offset:address.searchParams.get('offset'),status:response.status});
    if(response.status===200)for(const row of (await response.clone().json()).items??[])rows.set(row.id,row);
    return response;
  };
  t.after(()=>{globalThis.fetch=original;});
  // Exercise the public catalogue using the observed real HTTP transport.
  // Keep the developer's login and macOS Keychain out of unattended runs.
  const options={cache,sharedCache,env:{},transport:globalThis.fetch};
  const offered=await offerMedia(root,options);
  assert.equal(offered.state,'available',JSON.stringify(offered));
  const cached=row=>row?.packVersion&&row?.sha256&&existsSync(path.join(sharedCache,row.packVersion+'-'+row.id,row.sha256));
  const image=offered.choices.map(choice=>({choice,row:rows.get(choice[1].slice(4,20))}))
    .filter(({choice,row})=>/\.(png|webp)$/.test(choice[1])&&cached(row))
    .sort((a,b)=>a.row.bytes-b.row.bytes)[0];
  assert.ok(image,'No currently authorized image exists in the read-only shared cache');
  const source=offered.sources.map(([id])=>rows.get(id)).filter(cached).sort((a,b)=>a.bytes-b.bytes)[0];
  assert.ok(source,'No currently authorized source archive exists in the read-only shared cache');
  const imageFile=image.choice[1],row=image.row;
  writeFileSync(path.join(root,'game/index.html'),`<!doctype html><meta charset="utf-8"><style>body{background:#eee3ce;font:24px sans-serif;padding:50px}img{width:180px;image-rendering:pixelated}button{font:inherit}</style><h1>真实素材</h1><img id="asset" src="assets/${imageFile}"><button id="check" onclick="if(document.querySelector('img').naturalWidth)this.textContent='图片已加载'">确认图片</button>`);
  const installed=await resolveMedia(root,options);
  assert.equal(installed.state,'installed',JSON.stringify(installed));
  assert.equal(installed.items[0].cache,'hit');
  const bytes=readFileSync(path.join(root,'game/assets',imageFile));
  assert.equal(digest(bytes),row.sha256);
  assert.equal(bytes.length,row.bytes);
  const ledger=JSON.parse(readFileSync(path.join(root,'game/assets/manifest.json'))).assets[0];
  assert.equal(ledger.source.sha256,row.sha256);
  assert.equal(ledger.source.license,row.license);
  const played=await browserRun(root,output,async page=>{
    await page.locator('#asset').evaluate(image=>image.decode());
    const dimensions=await page.locator('#asset').evaluate(image=>[image.naturalWidth,image.naturalHeight]);
    assert.ok(dimensions.every(value=>value>0));
    await page.locator('#check').click();
    assert.equal(await page.locator('#check').textContent(),'图片已加载');
    return {dimensions,text:await page.locator('#check').textContent()};
  });
  const inspected=await inspectSource(root,source.id,options);
  assert.equal(inspected.state,'inspected',JSON.stringify(inspected));
  assert.equal(inspected.cache,'hit');
  assert.equal(inspected.hash,source.sha256);
  assert.equal(inspected.revision,source.revision);
  const text=inspected.entries.find(entry=>entry.name===inspected.license);
  assert.ok(text);
  assert.match(readFileSync(path.join(inspected.folder,text.file),'utf8'),/Permission is hereby granted/);
  assert.ok(inspected.entries.some(entry=>/\.(m?js|html)$/.test(entry.name)));
  assert.equal(existsSync(path.join(root,'game/assets/agx-'+source.id+'.zip')),false);
  assert.ok(!path.resolve(inspected.folder).startsWith(path.resolve(root,'game')+path.sep));
  assert.equal(blockedDownloads,0);
  // Damage only this test's private copy. The shared source bytes remain untouched.
  const privateBytes=path.join(cache,row.packVersion+'-'+row.id,row.sha256);
  writeFileSync(privateBytes,Buffer.from('damaged cache'));
  const damaged=path.join(output,'damaged-project');project(damaged,'damaged-resource');
  writeFileSync(path.join(damaged,'game/index.html'),`<img src="assets/${imageFile}">`);
  assert.equal((await offerMedia(damaged,options)).state,'available');
  const rejected=await resolveMedia(damaged,options);
  assert.notEqual(rejected.state,'installed');
  assert.equal(existsSync(path.join(damaged,'game/assets',imageFile)),false);
  assert.equal(blockedDownloads,1);
  assert.equal(digest(readFileSync(path.join(sharedCache,row.packVersion+'-'+row.id,row.sha256))),row.sha256);
  save(path.join(evidence,tag+'-agx.json'),{package:pkg,output,scanned:offered.scanned,
    image:{id:row.id,bytes:row.bytes,sha256:row.sha256,license:row.license,version:row.packVersion},
    source:{id:source.id,sha256:inspected.hash,revision:inspected.revision,license:source.license,entries:inspected.entries.length},
    played,requests,networkDownloads:0,blockedCorruptCacheDownload:blockedDownloads,corruptBytesUnpublished:true,sharedCacheUnchanged:true});
});
