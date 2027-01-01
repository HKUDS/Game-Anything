import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {workshop} from '../../../integrations/skills/ga-threejs/references/details.mjs';
import {spawnHero,validateShape} from '../../../integrations/skills/ga-threejs/references/cast.mjs';
const make=(plan,decorate)=>spawnHero({T,kit:{scene:new T.Scene(),...workshop(T)},stage:{track(){}},plan,decorate});
const bounds=o=>new T.Box3().setFromObject(o,true);
test('anatomy limits reject invalid values and preserve explicit independent axes',()=>{
 for(const shape of [null,[],{tail:1},{head:NaN},{head:.74},{width:1.31},{profile:'flat'},{stance:'crouch'},{face:'triangle'},{expression:'angry'}])assert.throws(()=>validateShape(shape));
 assert.equal(validateShape({height:1.2}).height,1.2);
 assert.deepEqual(validateShape(),validateShape({}));
 assert.throws(()=>make({subject:'robot',shape:{eyes:Infinity}}));
});
test('same subject supports independent head, body dimensions, limb reach and eye size',()=>{
 const base=make({subject:'rabbit'}),a=make({subject:'rabbit',shape:{head:1.25,width:.8,height:1.1,length:1.2,limbs:.8,eyes:.8,stance:'low',profile:'pear'}});
 const head=x=>x.root.getObjectByName('head'),torso=x=>x.root.getObjectByName('torso');
 assert.ok(head(a).scale.x>head(base).scale.x);
 assert.equal(torso(a).scale.x,.8);assert.equal(torso(a).scale.y,1.1);assert.equal(torso(a).scale.z,1.2);
 assert.equal(head(a).getObjectByName('eye').scale.x,.8);
 assert.notDeepEqual(bounds(a.root).getSize(new T.Vector3()).toArray(),bounds(base.root).getSize(new T.Vector3()).toArray());
 base.dispose();a.dispose();
});
for(const subject of ['rabbit','fox','crab','robot','duck','dolphin'])test(subject+' anatomy remains grounded, finite and articulated at supported extremes',()=>{
 for(const shape of [{head:1.3,width:.75,height:1.3,length:.75,limbs:1.3,eyes:.75,stance:'tall',profile:'taper'},
 {head:.75,width:1.3,height:.75,length:1.3,limbs:.75,eyes:1.3,stance:'low',profile:'box'}]){
  const a=make({subject,shape});const start=bounds(a.root),size=start.getSize(new T.Vector3());
  assert.ok(size.toArray().every(n=>Number.isFinite(n)&&n>0));assert.ok(size.y<=2.85&&size.x<=4.08);
  if(!['glider','swimmer'].includes(a.body))assert.ok(Math.abs(start.min.y+1.64)<.00001);
  a.act(1);a.tick(.26,.26,{outcome:'won'});a.face(1,1);a.tick(.5,.24,{outcome:'lost'});a.reset();
  assert.ok(bounds(a.root).min.distanceTo(start.min)<.00001);
  a.dispose();
 }
});
test('profile changes the body surface while retaining its joint hierarchy',()=>{
 const forms=['round','pear','taper','box'].map(profile=>make({subject:'rabbit',shape:{profile}}));
 const points=forms.map(a=>Array.from(a.root.getObjectByName('body-volume').geometry.attributes.position.array));
 for(let i=1;i<points.length;i++)assert.notDeepEqual(points[0],points[i]);
 forms.forEach(a=>a.dispose());
});
test('decoration attaches before normalization and participates in disposal',()=>{
 let material,geometry,disposed=0;const plan={subject:'rabbit',shape:{head:1.2,width:.8}};
 const a=make(plan,ctx=>{
  assert.equal(ctx.plan,plan);assert.ok(ctx.width>1);assert.ok(ctx.root.scale.equals(new T.Vector3(1,1,1)));
  assert.equal(ctx.face.parent,ctx.torso);assert.ok(ctx.resources instanceof Set);
  geometry=new T.ConeGeometry(.1,.7,12);material=new T.MeshStandardMaterial();
  geometry.addEventListener('dispose',()=>disposed++);material.addEventListener('dispose',()=>disposed++);
  const detail=new T.Mesh(geometry,material);detail.position.y=1.6;detail.name='authored-detail';ctx.face.add(detail);
 });
 assert.ok(a.root.getObjectByName('authored-detail'));assert.ok(Math.abs(bounds(a.root).min.y+1.64)<.00001);
 a.dispose();a.dispose();assert.equal(disposed,2);
});

test('face structure and expression change independently of body and palette',()=>{
 const forms=['wide','slender','round','bevel'].map((face,i)=>make({subject:'rabbit',shape:{face,expression:['bright','sleepy','fierce','gentle'][i]}}));
 const [wide,slender,round,bevel]=forms.map(a=>a.root.getObjectByName('head'));
 assert.ok(wide.scale.x>slender.scale.x);assert.ok(slender.scale.y>wide.scale.y);
 assert.notDeepEqual(Array.from(round.getObjectByName('face-volume').geometry.attributes.position.array),Array.from(bevel.getObjectByName('face-volume').geometry.attributes.position.array));
 for(const a of forms){assert.equal(a.root.getObjectsByProperty('name','brow').length,2);a.tick(.2,.2,{outcome:'lost'});a.reset();a.dispose();}
});

test('downward additions keep the original support plane and rescale about their attachment',()=>{
 for(const subject of ['rabbit','fox','robot','crab']){
  const plan={subject,shape:{height:1.2,head:.9,width:.8,stance:'tall'}};
  const bare=make(plan),baseBottom=bounds(bare.root).min.y;
  const a=make(plan,({torso,T})=>{
   const mount=new T.Group();mount.position.set(.4,.8,0);mount.name='downward-design';torso.add(mount);
   const segment=new T.Mesh(new T.CylinderGeometry(.1,.1,2.8,12),new T.MeshStandardMaterial());segment.position.y=-1.4;mount.add(segment);
  });
  const mount=a.root.getObjectByName('downward-design');
  assert.ok(mount.userData.groundFit<1);assert.ok(Math.abs(bounds(a.root).min.y-baseBottom)<1e-5);
  for(let n=0;n<12;n++){a.act(n%2?1:-1);a.tick(n*.05,.05,{outcome:n%2?'won':'lost'});a.root.updateMatrixWorld(true);assert.ok(bounds(mount).min.y>=-1.64001);}
  a.reset();assert.ok(Math.abs(bounds(a.root).min.y-baseBottom)<1e-5);a.dispose();bare.dispose();
 }
});
