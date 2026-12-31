import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,cpSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {catalog} from '../lib/studio.mjs';
import {assemble} from '../lib/scene-assembly.mjs';
import {serve,openBrowser} from '../../core/runtime.mjs';
import {RECIPES} from '../lib/art-recipe.mjs';
import {SEARCH_KINDS} from '../lib/art-search.mjs';
import {items,groups} from '../../tools/art-kits/studio/library.js';
import {wav} from '../../tools/art-kits/studio/sound.js';

function fixture(t,html){
  const root=mkdtempSync(path.join(tmpdir(),'studio-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const pkg={root,path:(...args)=>path.join(root,...args),manifest:{entry:'game/index.html'}};
  mkdirSync(pkg.path('game'));
  writeFileSync(pkg.path('game/index.html'),html);
  return pkg;
}
test('catalog IDs are unique and source routes exist for every group',()=>{
  const rows=catalog();
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  assert.deepEqual(new Set(rows.map(r=>r.group)),new Set(Object.keys(groups)));
  for(const a of rows){
    assert.match(a.id,/^[a-z][a-z-]*$/);
    assert.ok(SEARCH_KINDS.includes(a.open));
    assert.ok(RECIPES.recipes[a.recipe]||['voice','sound','music'].includes(a.recipe));
  }
});
test('offline audio exports playable, bounded, nonempty PCM',()=>{
  for(const a of items.filter(i=>i.samples)){
    const pcm=a.samples(),data=wav(pcm);
    assert.equal(data.length,44+pcm.length*2);
    assert.ok(pcm.every(s=>Number.isFinite(s)&&Math.abs(s)<=1),a.id);
    assert.ok(pcm.some(s=>Math.abs(s)>.1));
    assert.equal(Buffer.from(data).toString('ascii',8,12),'WAVE');
  }
});
test('reject invalid slots and preserve edited modules on reassembly',t=>{
  for(const [tag,id] of [['img','hero-scout'],['canvas','score'],['canvas','unknown'],['canvas','robot']]){
    const pkg=fixture(t,'<'+tag+' data-ga-studio="'+id+'"></'+tag+'>');
    assert.throws(()=>assemble(pkg,{}),/requires|Unknown|Three/);
  }
  const pkg=fixture(t,'<body><canvas data-ga-studio="motion-run"></canvas></body>');
  for(let i=0;i<2;i++)assert.deepEqual(assemble(pkg,{}).studio,['motion-run']);
  assert.equal(readFileSync(pkg.path('game/index.html'),'utf8').split('ga-studio/player.js').length,2);
  const file=pkg.path('game/ga-studio/selected.js');
  writeFileSync(file,readFileSync(file,'utf8')+'// edited');
  assert.throws(()=>assemble(pkg,{studio:['score']}),/local changes/);
});
test('game entry renders actors, models, materials and on-demand feedback offline and plays a cue',async t=>{
  const pkg=fixture(t,`<!doctype html><body>
    <canvas data-ga-studio="motion-run"></canvas>
    <canvas data-ga-studio="robot"></canvas>
    <canvas data-ga-studio="wood"></canvas>
    <canvas data-ga-studio="pickup" data-ga-once></canvas>
    <audio data-ga-studio="sound-pickup"></audio>
    <button onclick="document.querySelector('[data-ga-once]').dispatchEvent(new Event('ga-play'));document.querySelector('audio').play()">Collect</button>
    </body>`);
  cpSync(new URL('../../../modes/guided/starters/3d/game/assets/three/',import.meta.url),pkg.path('game/assets/three'),{recursive:true});
  assemble(pkg,{studio:['dolly','button']});
  const server=await serve(pkg.root,{scope:'game'});
  const browser=await openBrowser('chromium');
  try{
    const page=await browser.newPage({reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>r.request().url().startsWith(server.base+'/')?r.continue():r.abort());
    await page.goto(server.base+'/game/index.html');
    await page.waitForFunction(()=>document.querySelectorAll('[data-ready]').length===5,null,{timeout:16000});
    function painted(){return Array.from(document.querySelectorAll('canvas'),el=>el.getContext('2d').getImageData(0,0,512,512).data.some(x=>x>0));}
    assert.deepEqual(await page.evaluate(painted),[true,true,true,false]);
    await page.click('button');
    await page.waitForFunction(()=>document.querySelector('audio').currentTime>0,null,{timeout:5000});
    assert.deepEqual(await page.evaluate(painted),[true,true,true,true]);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();await server.close();}
});

test('local dialogue does not select a cloud voice when no local match exists',async()=>{
  const {speakLocal}=await import('../../tools/art-kits/studio/sound.js');
  assert.equal(speakLocal('你好','zh-CN',{getVoices:()=>[
    {lang:'zh-CN',localService:false},{lang:'en-US',localService:true}
  ]}),false);
});

test('looping soundtracks are deterministic and join at a continuous sample boundary',()=>{
  for(const a of items.filter(i=>i.loop)){
    const samples=a.samples();
    assert.equal(samples.length,a.duration*24000);
    assert.deepEqual(a.samples(),samples);
    assert.ok(Math.abs(samples.at(-1)-samples[0])<.08);
    assert.equal(catalog().find(r=>r.id===a.id).open,'music');
  }
});

test('scene and music slots render together in an offline game',async t=>{
  const pkg=fixture(t,'<body><canvas data-ga-studio="ink-river"></canvas><audio controls loop data-ga-studio="ink-song"></audio></body>');
  cpSync(new URL('../../../modes/guided/starters/3d/game/assets/three/',import.meta.url),pkg.path('game/assets/three'),{recursive:true});
  assert.deepEqual(assemble(pkg,{}).studio,['ink-river','ink-song']);
  const server=await serve(pkg.root,{scope:'game'});
  const browser=await openBrowser('chromium');
  try{
    const page=await browser.newPage({reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(server.base+'/game/index.html');
    await page.waitForSelector('audio[data-ready]',{timeout:20000});
    assert.ok(await page.evaluate(()=>{
      const pixels=document.querySelector('canvas').getContext('2d').getImageData(0,0,512,512).data;
      return pixels.some((x,i)=>i%4===0&&x>150)&&pixels.some((x,i)=>i%4===0&&x<80);
    }));
    assert.deepEqual(errors,[]);
  }finally{await browser.close();await server.close();}
});

import {scenes,exportScene} from '../lib/studio-scenes.mjs';
import {NodeIO} from '@gltf-transform/core';

test('scene catalog resolves offline and exports editable geometry without replacing author files',async t=>{
  const rows=scenes();
  assert.equal(new Set(rows.map(r=>r.id)).size,50);
  const root=mkdtempSync(path.join(tmpdir(),'studio-export-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const row of rows){
    assert.ok(readFileSync(new URL('../../tools/art-kits/studio/gallery/library/'+row.entry,import.meta.url)).length);
  }
  const out=path.join(root,'scene');
  await assert.rejects(exportScene('../studio',{out}),/Choose/);
  await assert.rejects(exportScene('garden',{out,frames:600,fps:1}),/range/);
  const result=await exportScene('atlas-sail',{out,models:true});
  assert.deepEqual(result.shots,[8,8,8]);
  const part=await new NodeIO().read(path.join(out,'part.glb'));
  assert.ok(part.getRoot().listMeshes().some(m=>m.getName()==='junk'));
  const file=path.join(out,'scene.mjs');
  writeFileSync(file,'hand edit');
  await assert.rejects(exportScene('garden',{out}),/exists/);
  assert.equal(readFileSync(file,'utf8'),'hand edit');
});
