import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {weather} from '../../../integrations/skills/ga-threejs/references/weather.mjs';

const bounds={width:12,height:8,edge:-7,mid:1.3,floor:-1.72,elevation:.35,up:2};
function make(air,seed=73){
  let calls=0;
  const rand=()=>{calls++;return((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);};
  const root=new T.Group(),api=weather({T,root,plan:{air},rand,...bounds});
  return {root,api,calls:()=>calls};
}
function snapshot(root){return root.children.map(o=>[o.name,...o.instanceMatrix.array]).flat();}

test('all six air types use fewer than six draw calls, bounded geometry and traversable owned resources',()=>{
  for(const air of ['pollen','flurry','shoal','kites','embers','still']){
    const {root,api}=make(air);api.tick(13.5);
    assert.ok(root.children.length<6,air);
    assert.equal(root.userData.weather.drawCalls,root.children.length);
    if(air==='still')assert.equal(root.children.length,0);else assert.ok(root.children.length>0);
    let triangles=0;
    root.traverse(o=>{
      if(o===root)return;
      assert.ok(o.isInstancedMesh,air);
      assert.ok(o.geometry.attributes.position.array.every(Number.isFinite),air);
      assert.equal(o.material.map,null);assert.equal(o.material.depthWrite,false);
      triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*o.count;
      assert.ok(o.instanceMatrix.array.every(Number.isFinite),air);
    });
    assert.ok(triangles<2000,air+' triangle budget '+triangles);
  }
});

test('absolute-time animation is repeatable and never consumes new random values',()=>{
  for(const air of ['pollen','flurry','shoal','kites','embers']){
    const {root,api,calls}=make(air),initialCalls=calls();
    api.tick(8.2);const atTime=snapshot(root);
    api.tick(128.8);assert.notDeepEqual(snapshot(root),atTime,air+' actually moves');
    api.tick(8.2);assert.deepEqual(snapshot(root),atTime,air+' repeats');
    api.tick(NaN);assert.deepEqual(snapshot(root),atTime);
    assert.equal(calls(),initialCalls,air+' random is setup only');
    const other=make(air);other.api.tick(8.2);assert.deepEqual(snapshot(other.root),atTime,air+' seeded repeat');
    const changed=make(air,19);changed.api.tick(8.2);assert.notDeepEqual(snapshot(changed.root),atTime,air+' different seed');
  }
});

test('motion stays behind the horizon, within the visible band and away from central HUD',()=>{
  const {width,height,edge,mid,floor,elevation,up}=bounds,matrix=new T.Matrix4(),position=new T.Vector3();
  for(const air of ['pollen','flurry','shoal','kites','embers']){
    const {root,api}=make(air);
    for(const time of [-10,0,1,10,40,100,1000]){
      api.tick(time);
      for(const mesh of root.children)for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix);position.setFromMatrixPosition(matrix);
        const projected=position.y*Math.cos(elevation)-position.z*Math.sin(elevation);
        assert.ok(position.z<=edge+.35,air+' background');
        assert.ok(position.y>=floor,air+' above floor');
        assert.ok(position.x>=mid-width*.5&&position.x<=mid+width*.5,air+' horizontal frame');
        assert.ok(Math.abs(position.x-mid)>width*.2,air+' center clear');
        assert.ok(projected>=up-height*.5&&projected<=up+height*.5,air+' visible vertical frame');
      }
    }
  }
});

test('the caller keeps its existing transforms and invalid directions fail before allocating',()=>{
  const root=new T.Group();root.position.set(8,1,-6);root.rotation.y=.8;root.scale.setScalar(2);
  const before=[root.position.toArray(),root.rotation.toArray(),root.scale.toArray()];
  weather({T,root,plan:{air:'shoal'},rand:()=>.5,...bounds}).tick(4);
  assert.deepEqual([root.position.toArray(),root.rotation.toArray(),root.scale.toArray()],before);
  assert.throws(()=>weather({T,root,plan:{air:'storm'}}),/Choose air/);
  assert.throws(()=>weather({T,root,width:-1}),/positive bounds/);
  assert.throws(()=>weather({T,root,elevation:Math.PI/2}),/positive bounds/);
});
