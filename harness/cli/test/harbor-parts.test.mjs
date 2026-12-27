import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {creationTools} from '../../../scripts/creation-tools.mjs';
import {createPlayObserver} from '../lib/creation/play-host.mjs';
import {forecast} from '../../reuse/community/turn-ledger/index.mjs';
import {createTow} from '../../reuse/community/rescue-line/index.mjs';

test('forecasts isolate mutations and identify crossings, tow endpoints stay pinned until a break',()=>{
  const state={stock:2};
  const rows=forecast(state,[1,2],(copy,n)=>{copy.stock-=n;return copy},s=>s);
  assert.equal(state.stock,2);
  assert.deepEqual(rows.map(r=>r.changes[0].crossed),[false,true]);
  const a={x:10,y:12},b={x:100,y:5};
  const tow=createTow({a,b,length:100});
  const frame=tow.update(.1);
  assert.equal(frame.gap,-1);
  assert.equal(frame.points[0].x,a.x);
  assert.equal(frame.points.at(-1).y,b.y);
  tow.reel(-40);
  assert.equal(tow.update(.1).broken,true);
  tow.reel(70);
  assert.equal(tow.update(.1).broken,true);
});

test('search, preview and install five editable parts, then exercise the delivered imports offline',async t=>{
  const ws=realpathSync(mkdtempSync(join(tmpdir(),'ga-harbor-')));
  const observer=createPlayObserver();
  t.after(async()=>{await observer.close();rmSync(ws,{recursive:true,force:true})});
  process.env.GA_LESSONS_DISABLED='1';
  process.env.GA_CODEX_PLAYER_SECONDS='0';
  const studio=creationTools(ws);
  const imports=[];
  const call=async(name,args)=>{
    const r=await studio.call(name,args,observer);
    assert.ok(!r.isError,r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  for(const [query,id,expected] of [
    ['Blender 灯塔','watchtower','45°'],['潮汐码头','tidal-docks','Closed -0.35'],
    ['船笛','harbor-bells','Dock'],['拖绳','rescue-line','snapped'],['行动后果','turn-ledger','Watch 2']
  ]){
    const hit=(await call('find_parts',{query})).items.find(row=>row.id===id);
    assert.ok(hit?.tryPreview,id);
    const demo=await call('preview_part',hit.tryPreview);
    assert.deepEqual(demo.errors,[]);
    assert.ok(demo.after.text.includes(expected),id);
    const part=await call('use_part',{id});
    assert.equal(part.license,'MIT');
    const dir=join(ws,part.directory,'reuse/community',id);
    const receipt=JSON.parse(readFileSync(join(dir,'provenance.json')));
    for(const [file,digest] of Object.entries(receipt.files)){
      assert.equal(createHash('sha256').update(readFileSync(join(dir,file))).digest('hex'),digest);
    }
    imports.push(hit.import);
  }
  writeFileSync(join(ws,'game/index.html'),`<button>Run</button><p></p><script type="module">
    import * as T from './part-three/three.module.js';
    ${imports.join('\n')}
    document.querySelector('button').onclick=async()=>{
      const ctx=new OfflineAudioContext(2,44100,44100);
      const bells=createHarborBells(ctx);
      bells.play('dock');
      const silent=new OfflineAudioContext(2,44100,44100);
      const muted=createHarborBells(silent);muted.mute(true);muted.play('lost');
      const peak=async c=>(await c.startRendering()).getChannelData(0).reduce((p,x)=>Math.max(p,Math.abs(x)),0);
      const tower=await loadBeacon(T);tower.aim(1,false);
      const height=new T.Box3().setFromObject(tower.object.getObjectByName('brass')).max.y;
      const port=createDocks(T);
      const open=port.update(.6).filter(b=>b.open).length;
      const tow=createTow({a:{x:0,y:0},b:{x:200,y:0},length:100});
      const rows=forecast({s:1},[1],(s,n)=>({s:s.s-n}),s=>s);
      window.gameState={peak:await peak(ctx),silent:await peak(silent),height,open,
        broken:tow.update(.05).broken,margin:rows[0].minimum};
      document.querySelector('p').textContent='ready';
      tower.dispose();port.dispose();
    }
  </script>`);
  const {observations:o}=await observer.observe(ws,{entry:'game/index.html',steps:['button',800],frame:true});
  assert.deepEqual(o.errors,[]);
  assert.deepEqual(o.blocked??[],[]);
  const {peak,silent,height,open,broken,margin}=JSON.parse(o.states.at(-1).state);
  assert.ok(peak>.01&&peak<1);
  assert.equal(silent,0);
  assert.ok(Math.abs(height-6.34)<.01);
  assert.deepEqual([open,broken,margin],[3,true,0]);
});
