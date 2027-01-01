import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {vista} from '../../../integrations/skills/ga-threejs/references/vista.mjs';

function seeded(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);}
function canvasHost(){
  const ops=[],gradient={addColorStop(...args){ops.push(['stop',...args]);}};
  const target={};
  const ctx=new Proxy(target,{get(obj,key){
    if(key in obj)return obj[key];
    if(String(key).startsWith('create'))return (...args)=>{ops.push([key,...args]);return gradient;};
    return (...args)=>{assert.ok(args.every(a=>typeof a!=='number'||Number.isFinite(a)),String(key)+' has a nonfinite argument');ops.push([key,...args]);};
  },set(obj,key,value){obj[key]=value;if(typeof value==='string')ops.push([key,value]);return true;}});
  const canvas={width:0,height:0,getContext:()=>ctx};
  return {canvas,ops,document:{createElement(kind){assert.equal(kind,'canvas');return canvas;}},digest(){return createHash('sha256').update(JSON.stringify(ops)).digest('hex');}};
}
function underDocument(host,fn){const old=globalThis.document;globalThis.document=host.document;try{return fn();}finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}}

test('server-side import leaves texture creation and randomness untouched',()=>{
  const previous=globalThis.document;delete globalThis.document;
  try{assert.equal(vista({T,rand(){throw Error('Server render should not draw');}}),null);}
  finally{if(previous!==undefined)globalThis.document=previous;}
});
test('every scenery and lighting draws finite geometry in portrait and landscape',()=>{
  const outputs=new Set();
  for(const scenery of ['ridge','lagoon','canopy','interior','clouds','coast','dunes','cosmos']){
    for(const light of ['dawn','noon','dusk','night'])for(const aspect of [.5,1.6]){
      const host=canvasHost();
      const texture=underDocument(host,()=>vista({T,plan:{scenery,light,structure:'dome',climate:'frost'},rand:seeded(42),aspect}));
      assert.ok(texture.isCanvasTexture);assert.equal(texture.colorSpace,T.SRGBColorSpace);
      assert.equal(texture.minFilter,T.LinearFilter);assert.equal(texture.generateMipmaps,false);
      assert.equal(texture.image,host.canvas);assert.equal(texture.image.width,1536);
      assert.equal(texture.image.height,Math.round(1536/aspect));
      assert.ok(host.ops.length>90,scenery+' '+light);
      outputs.add(host.digest());texture.dispose();
    }
  }
  assert.ok(outputs.size>=40,'Lighting, aspect and environment produce distinct rendered primitives');
});
test('same seed and art decisions reproduce while distant construction and seed change the picture',()=>{
  function signature(seed,structure){const host=canvasHost();underDocument(host,()=>vista({T,plan:{scenery:'ridge',light:'dusk',structure},rand:seeded(seed),palette:{glow:0xffa066}}));return host.digest();}
  assert.equal(signature(3,'vault'),signature(3,'vault'));
  assert.notEqual(signature(3,'vault'),signature(4,'vault'));
  const results=new Set(['vault','spire','dome','atelier','none'].map(s=>signature(3,s)));
  assert.equal(results.size,5);
});
test('unavailable canvas contexts and malformed aspect do not produce an invalid texture',()=>{
  assert.equal(underDocument({document:{createElement:()=>({getContext:()=>null})}},()=>vista({T})),null);
  for(const aspect of [NaN,Infinity,0,-1,500]){
    const host=canvasHost(),texture=underDocument(host,()=>vista({T,plan:{scenery:'clouds'},rand:seeded(1),aspect}));
    assert.ok(texture.image.height>0&&texture.image.height<=3840);texture.dispose();
  }
});
test('projected ground horizon relocates sky detail without resizing the backing texture',()=>{
  const prints=[];
  for(const horizon of [.2,.56]){
    const host=canvasHost();const texture=underDocument(host,()=>vista({T,plan:{scenery:'canopy',horizon},aspect:1.6,rand:seeded(8)}));
    assert.equal(texture.image.height,960);assert.equal(texture.userData.horizon,horizon);
    prints.push(host.digest());texture.dispose();
  }
  assert.notEqual(...prints);
});
test('the composition-provided focal location is preserved in the clear sky',()=>{
  for(const vistaFocus of [.31,.47,.69,.84]){
    const host=canvasHost();const texture=underDocument(host,()=>vista({T,plan:{scenery:'clouds',vistaFocus},rand:seeded(9)}));
    const source=host.ops.find(([kind])=>kind==='createRadialGradient');
    assert.equal(source[1],vistaFocus);texture.dispose();
  }
});
