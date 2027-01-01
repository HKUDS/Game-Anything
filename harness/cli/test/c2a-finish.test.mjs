import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';
import {finishScene} from '../../../integrations/skills/ga-threejs/references/finish.mjs';

test('finish preserves geometry, state and author shader and restores shared materials',()=>{
 const scene=new T.Scene(),geometry=new T.SphereGeometry(1),material=new T.MeshStandardMaterial({color:0xcf825c,roughness:.55});
 const a=new T.Mesh(geometry,material),b=new T.Mesh(geometry,material);scene.add(a,b);
 const key=new T.DirectionalLight(0xffffff,2.5);key.position.set(0,5,6);scene.add(key);
 let called=0;material.onBeforeCompile=s=>{called++;s.vertexShader='// author\n'+s.vertexShader;};
 const hook=material.onBeforeCompile;const plan={finish:'enamel',light:'night'},before=JSON.stringify(plan);
 const f=finishScene({T,kit:{scene},plan});assert.equal(f.materials,1);assert.equal(geometry,a.geometry);assert.equal(a.material,b.material);assert.equal(JSON.stringify(plan),before);
 assert.equal(material.roughness,.24);assert.ok(key.intensity<1);assert.equal(finishScene({T,kit:{scene},plan}),f);
 const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'};material.onBeforeCompile(shader);
 assert.equal(called,1);assert.match(shader.vertexShader,/author/);assert.match(shader.fragmentShader,/grain/);
 f.dispose();assert.equal(material.onBeforeCompile,hook);assert.equal(material.roughness,.55);assert.equal(key.intensity,2.5);assert.equal(scene.children.length,3);
});

test('stone, metal, eye and emissive surfaces retain physical category across finishes',()=>{
 for(const finish of ['paint','satin','enamel']){
 const scene=new T.Scene();const values=[[.9,0],[.15,.8],[.12,0],[.4,.1]];
 const mats=values.map(([roughness,metalness],i)=>new T.MeshStandardMaterial({color:0x999999,roughness,metalness,emissive:i===3?0xffcc66:0x000000,emissiveIntensity:i===3?1:0}));
 mats.forEach(m=>scene.add(new T.Mesh(new T.BoxGeometry(),m)));
 const f=finishScene({T,kit:{scene},plan:{finish,light:'night'}});
 assert.deepEqual(mats.map(m=>[m.roughness,m.metalness]),values);assert.ok(scene.children.filter(o=>o.isPointLight).length<=2);
 f.dispose();assert.equal(scene.children.length,4);
 }
});

test('night shading reads interpolated pigment instead of a white material multiplier',()=>{
 for(const light of ['night','noon']){
  const scene=new T.Scene(),root=new T.Group();scene.add(root);
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.55});
  const geom=new T.SphereGeometry(1);root.add(new T.Mesh(geom,m));
  const f=finishScene({T,kit:{scene},hero:{root},plan:{light}});
  const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'};
  m.onBeforeCompile(shader);
  assert.equal(shader.fragmentShader.includes('vec3 pigment'),light==='night');
  assert.equal(m.color.getHex(),0xffffff);
  f.dispose();m.dispose();geom.dispose();
 }
});
