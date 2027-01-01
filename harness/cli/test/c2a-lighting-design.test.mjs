import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';
import {finishScene} from '../../../integrations/skills/ga-threejs/references/finish.mjs';

test('render designs change physical response while retaining geometry, pigments and authored environments',()=>{
 const rough=[];
 for(const renderStyle of ['studio','velvet','ceramic'])for(const light of ['noon','night']){
  const scene=new T.Scene(),root=new T.Group(),geometry=new T.SphereGeometry(1),paint=new T.MeshStandardMaterial({color:0xae715b,roughness:.55});
  const metal=new T.MeshStandardMaterial({color:0xaf9b6a,roughness:.12,metalness:.9});
  root.add(new T.Mesh(geometry,paint),new T.Mesh(geometry,metal));scene.add(root);
  const key=new T.DirectionalLight(0xffffff,2.4);key.castShadow=true;key.shadow.radius=2;key.shadow.normalBias=.02;scene.add(key);
  const environment=new T.Texture();scene.environment=environment;scene.environmentIntensity=.67;
  const renderer={toneMapping:17,toneMappingExposure:.91,outputColorSpace:'author-space'};
  const plan={renderStyle,light},before=JSON.stringify(plan),vertices=geometry.attributes.position.array.slice();
  const api=finishScene({T,kit:{scene,renderer},hero:{root},plan});
  assert.equal(api.renderStyle,renderStyle);assert.equal(scene.environment,environment);assert.ok(scene.environmentIntensity>0&&scene.environmentIntensity<1);
  assert.deepEqual(geometry.attributes.position.array,vertices);assert.equal(paint.color.getHex(),0xae715b);assert.equal(JSON.stringify(plan),before);
  assert.equal(metal.roughness,.12);assert.equal(metal.metalness,.9);assert.ok(key.intensity>0&&key.intensity<2.4);
  assert.equal(finishScene({T,kit:{scene},hero:{root},plan}),api);
  const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <opaque_fragment>'};paint.onBeforeCompile(shader);
  assert.match(paint.customProgramCacheKey(),new RegExp(renderStyle));assert.match(shader.fragmentShader,/grazing/);
  if(light==='noon')rough.push(paint.roughness);
  api.dispose();assert.equal(scene.environment,environment);assert.equal(scene.environmentIntensity,.67);assert.equal(paint.roughness,.55);assert.equal(paint.envMapIntensity,1);
  assert.equal(key.intensity,2.4);assert.equal(key.shadow.radius,2);assert.equal(key.shadow.normalBias,.02);assert.equal(renderer.toneMappingExposure,.91);assert.equal(root.children.length,2);
  geometry.dispose();paint.dispose();metal.dispose();environment.dispose();
 }
 assert.equal(new Set(rough).size,3);
});

test('invalid render style fails before changing the scene',()=>{
 const scene=new T.Scene(),key=new T.DirectionalLight(0xffffff,2);scene.add(key);
 assert.throws(()=>finishScene({T,kit:{scene},plan:{renderStyle:'filter'}}),/renderStyle/);
 assert.equal(key.intensity,2);assert.equal(scene.userData.finishScene,undefined);
});
