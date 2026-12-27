import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync} from "node:child_process";
import {inspectSource,offerMedia,previousOffer,resolveMedia} from '../lib/creation/agx.mjs';
import {sha256} from '../lib/reuse-files.mjs';

function fixture(t) {
  const dir=mkdtempSync(path.join(tmpdir(),'ga-media-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const data=Buffer.from('ID3-test');
  const item={id:'1234567890abcdef',name:{zh:'林间',en:'forest'},tags:['森林'],type:'audio',format:'mp3',
    packVersion:'1.0.0',bytes:data.length,sha256:sha256(data),author:'Test',license:'MIT'};
  const calls=[];
  const serve={items:[item],data};
  const options={env:{AGX_API_KEY:'fixture'},cache:path.join(dir,'cache'),
    transport:async(url,{headers,redirect})=>{
      assert.equal(redirect,'manual');
      calls.push(url);
      if(url.startsWith('https://test.gameanything.cc/game/assets/')) {
        assert.equal(headers,undefined);
        return new Response(serve.data);
      }
      assert.equal(headers.Authorization,'Bearer fixture');
      assert.ok(url.startsWith('https://agx.cool/api/v1/gamehub/assets'));
      assert.ok(!decodeURI(url).includes('森林'));
      if(serve.status) return new Response(null,{status:serve.status});
      if(url.endsWith('/download')) return serve.redirect ?
        new Response(null,{status:302,headers:{location:serve.redirect}}):new Response(serve.data);
      const offset=Number(new URL(url).searchParams.get('offset'));
      return Response.json({offset,total:serve.items.length,items:serve.items.slice(offset,offset+1)});
    }};
  async function start(offline=false) {
    const root=mkdtempSync(path.join(dir,'game-'));
    mkdirSync(path.join(root,'production'));
    writeFileSync(path.join(root,'production/flow.json'),JSON.stringify({engine:'creation',created:new Date().toISOString(),request:'森林'}));
    writeFileSync(path.join(root,'ga.json'),JSON.stringify({genre:'simulation',id:'demo',title:'demo',version:'0.1.0',entry:'game/index.html'}));
    const offer=await offerMedia(root,{...options,offline});
    if(offer.choices) assert.deepEqual(previousOffer(root,options.cache).choices,offer.choices);
    assert.equal(existsSync(path.join(root,'game')),false);
    mkdirSync(path.join(root,'game'));
    const code=path.join(root,'game/index.html');
    async function use(rows=[item]) {
      const html=rows.map(r=>'<audio src="assets/agx-'+r.id+'.mp3"></audio>').join('');
      writeFileSync(code,html);
      const result=await resolveMedia(root,options);
      assert.equal(readFileSync(code,'utf8'),html);
      return result;
    }
    return {root,offer,use};
  }
  return {calls,serve,item,start,options};
}
test('the model selects zero or multiple assets via ordinary game code, with provenance',async t=>{
  const {calls,serve,item,start}=fixture(t);
  serve.items.push({...item,id:'aaaaaaaaaaaaaaaa',name:{zh:'金属'}});
  const {root,offer,use}=await start();
  assert.equal(offer.choices.length,2);
  assert.equal(await use([]),undefined);
  assert.equal(calls.length,2);
  const report=await use(serve.items);
  assert.equal(report.state,'installed');
  assert.equal(report.items.length,2);
  const manifest=JSON.parse(readFileSync(path.join(root,'game/assets/manifest.json')));
  assert.deepEqual(manifest.assets.map(x=>x.source.sha256),[item.sha256,item.sha256]);
  assert.equal(await use(serve.items),undefined);
});
test('recheck before cache hits, reject withdrawal and revision changes, reoffer newer bytes',async t=>{
  const {serve,item,start}=fixture(t);
  assert.equal((await (await start()).use()).items[0].cache,'miss');
  assert.equal((await (await start()).use()).items[0].cache,'hit');
  const {use}=await start();
  item.packVersion='2.0.0';
  serve.data=Buffer.from('ID3-next');
  item.sha256=sha256(serve.data);
  assert.equal((await use()).state,'incomplete');
  assert.equal((await (await start()).use()).items[0].cache,'miss');
  const fresh=await start();
  serve.items=[];
  assert.equal((await fresh.use()).items[0].state,'not-offered-or-changed');
  serve.status=401;
  assert.equal((await fresh.use()).state,'account-required');
  serve.status=429;
  assert.equal((await fresh.use()).state,'rate-limited');
});
test('offline, code, missing pins, wrong license, bad redirects and checksum fail closed',async t=>{
  const {calls,serve,item,start}=fixture(t);
  const offline=await start(true);
  assert.equal(offline.offer.state,'offline');
  assert.equal(await offline.use(),undefined);
  assert.equal(calls.length,0);
  for(const delta of [{type:'source'},{sha256:null},{license:'unknown'},{license:'public domain'}]) {
    serve.items=[{...item,...delta}];
    assert.equal((await start()).offer.choices.length,0);
  }
  serve.items=[item];
  const {use}=await start();
  serve.redirect='https://test.gameanything.cc.fake/game/assets/test.mp3';
  assert.equal((await use()).state,'incomplete');
  serve.redirect='https://test.gameanything.cc/game/assets/test.mp3';
  serve.data=Buffer.from('ID3-fake');
  assert.equal((await use()).items[0].state,'invalid-media');
  serve.data=Buffer.from('ID3-test');
  assert.equal((await use()).state,'installed');
});

test('only approved license IDs and transparent sprites reach the creator',async t=>{
  const {serve,item,start}=fixture(t);
  const image={...item,type:'image',format:'webp',category:'artwork',transparent:false};
  serve.items=[image,{...image,id:'bbbbbbbbbbbbbbbb',category:'prop'},
    {...image,id:'cccccccccccccccc',category:'character',transparent:true},
    {...image,id:'dddddddddddddddd',license:'public domain'}];
  assert.deepEqual((await start()).offer.choices.map(c=>c[0]),['background','texture','sprite']);
});

test('an offered code archive is inspected as inert text and rechecked even after a cache hit',async t=>{
  const {serve,item,start,options}=fixture(t);
  serve.data=execFileSync('python3',['-c',`import io, sys, zipfile
f=io.BytesIO()
with zipfile.ZipFile(f,'w') as z:
 z.writestr('LICENSE','Copyright original\\nPermission is hereby granted, free of charge')
 z.writestr('game/a.js',"import './b.js'; export function update(){}; throw Error('never execute')")
sys.stdout.buffer.write(f.getvalue())`]);
  const source={...item,type:'source',format:'zip',license:'MIT',bytes:serve.data.length,
    sha256:sha256(serve.data),revision:'f'.repeat(40)};
  serve.items=[source];
  const {root,offer}=await start();
  assert.equal(offer.choices.length,0);
  assert.equal(offer.sources[0][0],item.id);
  assert.deepEqual(previousOffer(root,options.cache).sources,offer.sources);
  const info=await inspectSource(root,item.id,options);
  assert.equal(info.state,'inspected');
  const js=info.entries.find(r=>r.name==='game/a.js');
  assert.deepEqual(js.imports,['./b.js']);
  assert.deepEqual(js.exports,['update']);
  assert.match(js.file,/\.txt$/);
  assert.equal(existsSync(path.join(root,'game/a.js')),false);
  assert.equal((await inspectSource(root,item.id,options)).cache,'hit');
  source.revision='a'.repeat(40);
  assert.equal((await inspectSource(root,item.id,options)).state,'not-offered-or-changed');
  serve.status=429;
  assert.equal((await inspectSource(root,item.id,options)).state,'rate-limited');
});

test('concurrent fresh workspaces spend only one file request and verify independently',async t=>{
  const {calls,start,options}=fixture(t);
  const send=options.transport;
  options.transport=async(url,opts)=>{
    if(url.endsWith('/download')) await new Promise(resolve=>setTimeout(resolve,120));
    return send(url,opts);
  };
  const games=await Promise.all([start(),start()]);
  const reports=await Promise.all(games.map(g=>g.use()));
  assert.deepEqual(reports.map(r=>r.items[0].cache).sort(),['hit','miss']);
  assert.equal(calls.filter(url=>url.endsWith('/download')).length,1);
});

test('custom transports never inherit Keychain and quota retry metadata is safe',async t=>{
  const {start,options}=fixture(t);
  const {root}=await start();
  const report=await offerMedia(root,{...options,env:{},transport:async(url,{headers})=>{
    assert.equal(headers.Authorization,undefined);
    return new Response('ignored body',{status:429,headers:{'Retry-After':'120'}});
  }});
  assert.equal(report.retryAfterSeconds,120);
  assert.equal(report.state,'rate-limited');
  assert.ok(!JSON.stringify(report).includes('ignored body'));
});

test('browser media needs a current offer and pins permissions as well as bytes',async t=>{
  const {browserMedia}=await import('../lib/creation/agx.mjs');
  const {calls,item,options,serve}=fixture(t);
  const root=mkdtempSync(path.join(tmpdir(),'ga-media-direct-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const media=browserMedia(root,options);
  const id=item.id;
  assert.equal((await media({id})).state,'not-offered');
  assert.equal(calls.length,0);
  assert.equal((await media({kind:'audio',query:'林间'})).items[0].id,id);
  serve.items=[{...item,license:'CC-BY-4.0'}];
  assert.equal((await media({id})).state,'not-offered-or-changed');
  assert.ok(!existsSync(path.join(root,'game')));
  serve.items=[item];
  const result=await media({id});
  assert.equal(result.state,'installed');
  assert.deepEqual(readFileSync(path.join(root,'game',result.path)),serve.data);
  assert.equal((await media({id})).state,'destination-unavailable');
});
