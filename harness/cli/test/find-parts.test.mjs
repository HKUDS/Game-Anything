import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {exportKit} from '../../../scripts/component-kit.mjs';
import {findParts,matchCatalog} from '../../../scripts/find-parts.mjs';

const repo=fileURLToPath(new URL('../../../',import.meta.url));
function temp(t){const root=mkdtempSync(path.join(tmpdir(),'ga-find-'));t.after(()=>rmSync(root,{recursive:true,force:true}));return root;}

test('behavior search joins editable community code and online source capabilities in a portable kit',t=>{
  const folder=temp(t),kit=path.join(folder,'kit'),catalog=path.join(folder,'public.json');
  exportKit(kit);
  writeFileSync(catalog,JSON.stringify({fetchedAt:'2026-12-19T17:23:19Z',items:[
    {id:'8aac5c8b4e287fb1',type:'source',name:'Autumn at the Vermilion Gate',use:'A courtyard film',license:'MIT'},
    {id:'0000000000000001',type:'image',name:'Terrain',use:'A painting',license:'CC0'}
  ]}));
  const result=JSON.parse(execFileSync(process.execPath,[path.join(kit,'find.mjs'),'rain','--catalog',catalog],{cwd:folder,encoding:'utf8'}));
  assert.equal(result.groups.community[0].id,'raincourt-rain');
  assert.equal(result.groups.online[0].id,'8aac5c8b4e287fb1');
  assert.ok(!result.groups.online.some(x=>x.name==='Terrain'));
  assert.equal(result.catalog.checkedOnline,false);
  assert.match(result.groups.online[0].get,/agx_get/);
  for(const row of result.groups.community){
    assert.equal(row.license,'MIT');
    assert.match(readFileSync(path.join(kit,row.provenance),'utf8'),/a6b9cf13d3e6227a/);
    assert.ok(readFileSync(path.join(kit,row.entry),'utf8').includes('export function'));
  }
  const three=JSON.parse(execFileSync(process.execPath,[path.join(kit,'find.mjs'),'three.js','--catalog',catalog],{encoding:'utf8'}));
  assert.equal(three.groups.online[0].id,'8aac5c8b4e287fb1');
  assert.ok(three.groups.online[0].indexedCapabilities.includes('Three.js'));
});

test('source originals retain their recorded hashes and extracted camera is sampled on the caller clock',async t=>{
  const folder=temp(t),kit=path.join(folder,'kit');exportKit(kit);
  const base=path.join(kit,'reuse/community/raincourt');
  const provenance=JSON.parse(readFileSync(path.join(base,'provenance.json'),'utf8'));
  for(const source of provenance.files){
    const file=path.join(base,'original',path.basename(source.path));
    assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),source.sha256);
  }
  const THREE=await import(new URL('../../../modes/guided/starters/3d/renderer-min/three.module.js',import.meta.url));
  const {createRain}=await import(new URL('../../../harness/reuse/community/raincourt/rain.mjs',import.meta.url));
  const {sampleShot}=await import(new URL('../../../harness/reuse/community/raincourt/camera.mjs',import.meta.url));
  const rain=createRain({THREE,count:50});
  assert.equal(rain.object.children[0].count,50);rain.update(2.5);assert.equal(rain.clock.value,2.5);
  rain.dispose();assert.equal(rain.object.children.length,0);
  assert.throws(()=>createRain({THREE,count:Infinity}));
  const camera=new THREE.PerspectiveCamera();
  const shot={from:[0,1,5],to:[4,3,8],lookFrom:[0,0,0],lookTo:[0,1,0],fovFrom:44,fovTo:36};
  sampleShot({THREE,camera,shot,progress:0,sway:0});assert.deepEqual(camera.position.toArray(),shot.from);assert.equal(camera.fov,44);
  sampleShot({THREE,camera,shot,progress:1,sway:0});assert.deepEqual(camera.position.toArray(),shot.to);assert.equal(camera.fov,36);
});

test('installed search is read only, bounded, and returns interaction implementations without a catalog',()=>{
  const r=findParts('drag capacity',{limit:2});
  assert.ok(r.groups.local.some(m=>['pointer-drag','object-storage'].includes(m.id)));
  assert.equal(r.groups.online.length,0);
  assert.throws(()=>findParts('',{limit:40}));
});

test('exported kit exposes every community implementation and its runnable example directly',t=>{
  const kit=path.join(temp(t),'kit');exportKit(kit);
  const catalog=readFileSync(path.join(kit,'catalog.txt'),'utf8');
  const library=path.join(kit,'reuse');
  const {modules}=JSON.parse(readFileSync(path.join(library,'community/index.json'),'utf8'));
  assert.equal(new Set(modules.map(row=>row.id)).size,modules.length);
  for(const row of modules){
    assert.ok(row.sourceId && row.license && row.api && row.dependencies);
    for(const name of [row.entry,row.demo]){
      assert.ok(catalog.includes('reuse/'+name),row.id);
      assert.ok(readFileSync(path.join(library,name)).length>0);
    }
    const provenance=readFileSync(path.join(library,row.provenance),'utf8');
    assert.ok(provenance.includes(row.sourceId),row.id);
    const found=JSON.parse(execFileSync(process.execPath,[path.join(kit,'find.mjs'),row.id],{encoding:'utf8'}));
    assert.ok(found.groups.community.some(candidate=>candidate.id===row.id),row.id);
  }
});

test('rank capabilities across sources without mistaking example arguments for a game mechanic',()=>{
  const ids=query=>findParts(query,{combined:true,limit:6}).map(x=>x.id);
  assert.equal(ids('水面反射效果')[0],'canal-complete-scene');
  assert.equal(ids('雨滴和地面溅水')[0],'raincourt-rain');
  assert.equal(ids('camera')[0],'raincourt-camera');
  assert.ok(ids('sampleShot').includes('raincourt-camera'));
  const choices=ids('boat water first person');
  assert.ok(choices.includes('relay-fishing-boat')&&choices.includes('canal-complete-scene'));
  assert.ok(!choices.includes('harmony-audio-audio')&&!choices.includes('triage-ink-cast'));
});

test('short behavior names reach community code even in crowded audio results',()=>{
  for(const [q,id] of [['sound','earcraft-cue-player'],['音效','earcraft-cue-player'],['sfx','earcraft-cue-player'],['排队','playcraft-preemptive-queue'],['下雨','raincourt-rain']]){
    assert.ok(findParts(q,{combined:true,limit:3}).some(row=>row.id===id),q);
  }
});

test('offline GameHub exports retain their release identity and exact executable files',()=>{
  const base=new URL('../../reuse/community/',import.meta.url);
  const catalog=JSON.parse(readFileSync(new URL('../../../scripts/gamehub-index.json',import.meta.url))).items;
  const modules=JSON.parse(readFileSync(new URL('index.json',base))).modules;
  for(const id of ['hub-glider','hub-lighting','hub-material','hub-building','hub-water']){
    const row=modules.find(item=>item.id===id);
    const release=catalog.find(r=>r.id===row.sourceId);
    const dir=new URL(id+'/',base);
    const receipt=JSON.parse(readFileSync(new URL('provenance.json',dir)));
    assert.equal(receipt.sha256,release.sha256);
    assert.equal(receipt.id,release.id);
    assert.equal(receipt.license,release.license);
    assert.equal(row.entry,'community/'+id+'/'+receipt.entry);
    assert.ok(receipt.files[receipt.entry]&&receipt.files.LICENSE);
    for(const [name,hash] of Object.entries(receipt.files)){
      assert.equal(createHash('sha256').update(readFileSync(new URL(name,dir))).digest('hex'),hash);
    }
  }
});

test('open rain patch has independent wind and dimensions without changing the courtyard default',async()=>{
  const THREE=await import(new URL('../../../modes/guided/starters/3d/renderer-min/three.module.js',import.meta.url));
  const {createRain}=await import(new URL('../../reuse/community/raincourt/rain.mjs',import.meta.url));
  const open=createRain({THREE,count:100,courtyard:false,width:42,height:22,depth:64});
  const old=createRain({THREE,count:100});
  const mesh=open.object.children[0],uniforms=mesh.material.uniforms;
  assert.equal(uniforms.heightRain.value,22);
  assert.equal(uniforms.courtyard.value,false);
  assert.equal(old.object.children[0].material.uniforms.courtyard.value,true);
  open.wind.set(-3,1);
  assert.deepEqual(uniforms.wind.value.toArray(),[-3,1]);
  assert.deepEqual(old.wind.toArray(),[.29,.05]);
  const coords=mesh.geometry.getAttribute('origin');
  for(let i=0;i<100;i++){
    assert.ok(Math.abs(coords.getX(i))<=21);
    assert.ok(Math.abs(coords.getY(i))<=32);
  }
  for(const input of [{height:0},{depth:Infinity},{width:-1},{courtyard:'false'}])
    assert.throws(()=>createRain({THREE,...input}),/dimensions/);
  old.dispose();open.dispose();
});

test('engine and generic player terms do not stand in for requested behaviors',()=>{
  const ids=query=>findParts(query,{combined:true,limit:6}).map(x=>x.id);
  const terrain=ids('3D scene player controller terrain 场景 地形');
  assert.ok(terrain.includes('bridge-canyon-terrain'));
  assert.ok(!terrain.includes('earcraft-cue-player')&&!terrain.includes('canal-complete-scene'));
  assert.equal(ids('湖面倒影')[0],'hub-water');
  assert.ok(ids('audio player').includes('earcraft-cue-player'));
});

test('long catalog requests preserve distinct interfaces without unrelated controller hits',()=>{
  const catalog=JSON.parse(readFileSync(new URL('../../../scripts/gamehub-index.json',import.meta.url))).items;
  const hits=q=>matchCatalog(catalog,q).map(item=>item.entry);
  assert.ok(hits('changing the camera FOV smoothly while running across terrain').includes('camera.mjs'));
  assert.ok(hits('沿着河道运镜的相机移动并逐渐调整视野角').includes('camera.mjs'));
  assert.ok(!hits('camera control with orbit and adjustable zoom').includes('turn.mjs'));
  assert.ok(!hits('player controller for moving with keyboard').includes('cue-player.mjs'));
  assert.ok(!findParts('arcade flight controls with movement keys',{combined:true,limit:6}).some(r=>r.id.includes('audio')));
});

test('local GameHub releases keep executable hashes and usable call examples',async()=>{
  const base=new URL('../../reuse/community/',import.meta.url);
  const catalog=JSON.parse(readFileSync(new URL('../../../scripts/gamehub-index.json',import.meta.url))).items;
  const modules=JSON.parse(readFileSync(new URL('index.json',base))).modules;
  const additions=catalog.filter(r=>r.bundledOnly);
  assert.ok(additions.length);
  for(const item of additions){
    const row=modules.find(r=>r.sourceId===item.id);
    const dir=new URL(row.id+'/',base);
    const receipt=JSON.parse(readFileSync(new URL('receipt.json',dir)));
    for(const k of ['id','pack','packVersion','sha256','version','license','bytes','entry'])assert.equal(receipt[k],item[k]);
    for(const [name,hash] of Object.entries(receipt.files))
      assert.equal(createHash('sha256').update(readFileSync(new URL(name,dir))).digest('hex'),hash);
    const mod=await import(new URL(receipt.entry,dir));
    assert.equal(typeof mod[row.exampleCall[0]],'function');
    assert.ok(row.exampleCall[1].includes(row.exampleCall[0]+'('));
    assert.ok(!readFileSync(new URL('demo.html',dir),'utf8').includes('new Worker'));
  }
});

test('Frostline and the three scene examples retain MIT notices and pinned source bytes',()=>{
  for(const name of ['playcraft','earcraft','raincourt','hub-town','hub-troupe','fracture']){
    const base=new URL('../../reuse/community/'+name+'/',import.meta.url);
    const read=file=>readFileSync(new URL(file,base));
    const check=(file,hash)=>assert.equal(createHash('sha256').update(read(file)).digest('hex'),hash,name+'/'+file);
    const receipt=JSON.parse(read(name.startsWith('hub-')?'receipt.json':'provenance.json'));
    assert.equal(receipt.license,'MIT');
    assert.match(read('LICENSE').toString(),/Permission is hereby granted/);
    if(name==='fracture')continue;
    if(name.startsWith('hub-')){
      for(const file of ['LICENSE',receipt.entry])check(file,receipt.files[file]);
    }else if(name==='playcraft'){
      check(receipt.download.archive,receipt.sha256);
      for(const file of receipt.files.filter(f=>['LICENSE','scheduler.mjs','original/game/rules.js'].includes(f.path)))check(file.path,file.sha256);
    }else{
      for(const file of receipt.files)check(file.path==='LICENSE'?'LICENSE':'original/'+path.basename(file.path),file.sha256);
      for(const file of receipt.adaptedFiles??[])check(file.path,file.sha256);
    }
  }
});

test('localized damage leaves solid ice until the last fragment detaches',async()=>{
  const {createSlab}=await import('../../reuse/community/fracture/fracture.mjs');
  const wall=createSlab();
  assert.equal(wall.hit(-1,3),0);
  assert.equal(wall.hit(80,2),2);
  assert.equal(wall.solid,true);
  wall.update(.05);
  assert.equal(wall.hit(80,2),6);
  assert.equal(wall.solid,false);
  assert.equal(wall.hit(80,2),0);
  assert.throws(()=>wall.update(-1),RangeError);
});

test('workshop extractions match pinned upstream file and license digests',()=>{
  const base=new URL('../../reuse/community/',import.meta.url);
  const digest=f=>createHash('sha256').update(readFileSync(f)).digest('hex');
  for(const id of ['model-tools','shop-interior','hammer-actor','miniature-lens','street-band','load-bearing']){
    const dir=new URL(id+'/',base);
    const record=JSON.parse(readFileSync(new URL('provenance.json',dir)));
    const file=path.join(repo,record.source);
    assert.equal(digest(file),record.sha256);
    assert.equal(digest(new URL('LICENSE',dir)),record.licenseSha256);
    assert.equal(digest(path.join(file,'../../LICENSE')),record.licenseSha256);
    const lines=readFileSync(file,'utf8').trimEnd().split('\n').length;
    for(const [start,end] of record.ranges)assert.ok(start>0&&start<=end&&end<=lines,id);
  }
});

test('weight shifts change safe cuts, fragments expire, and only banked salvage survives',async()=>{
  const {createSalvage}=await import('../../reuse/community/salvage-run/index.mjs');
  const g=createSalvage();
  assert.throws(()=>g.step('bank'));
  g.step(0);
  assert.equal(g.step('probe').remaining[0].safe,false);
  assert.equal(g.advance(.1).length,8);
  g.advance(1);
  assert.equal(g.advance(.6).length,0);
  assert.equal(g.step(1).status,'lost');
  assert.equal(g.snapshot().pending,0);
  assert.throws(()=>g.step(3));
  g.reset();
  for(const id of [4,3,'bank',4,3])g.step(id);
  assert.equal(g.snapshot().status,'lost');
  assert.equal(g.snapshot().bank,8);
  g.reset();
  for(const id of [4,3,'bank',0,1,'bank',0,1,4,'bank'])g.step(id);
  assert.equal(g.snapshot().status,'won');
  assert.equal(g.snapshot().bank,33);
});
