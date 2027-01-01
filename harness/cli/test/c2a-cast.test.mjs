import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/game/assets/three/three.module.js';
import {workshop} from '../../../integrations/skills/ga-threejs/references/details.mjs';
import {chooseBody,spawnHero} from '../../../integrations/skills/ga-threejs/references/cast.mjs';
const cases=['小象','甲虫','小鸟','海豚','机器人','兔子','螃蟹','梅花鹿','蜜蜂','猫'];
test('morphology and explicit conflict handling',()=>{
  assert.deepEqual(cases.map(subject=>chooseBody({subject}).feature),['trunk','shell','beak','fins','visor','ears','claws','horns','wings','ears']);
  assert.ok(chooseBody({subject:'使者'}).warnings.length);
  const result=chooseBody({subject:'甲虫',body:'runner',feature:'horns'});
  assert.equal(result.body,'runner');assert.equal(result.feature,'horns');assert.ok(result.warnings.length);
  assert.equal(spawnHero({plan:{body:'none'}}),null);
  assert.throws(()=>chooseBody({body:'bad'}));
});
for(const subject of cases)test(subject+' silhouette, gesture, retry and disposal',()=>{
  const kit={scene:new T.Scene(),...workshop(T)},tracked=[];
  const a=spawnHero({T,kit,plan:{subject},stage:{track(...args){tracked.push(args);}}});
  assert.deepEqual(tracked,[['hero',a.root]]);
  const bounds=()=>new T.Box3().setFromObject(a.root,true);
  const start=bounds(),size=start.getSize(new T.Vector3());
  assert.ok(size.y>=2.49&&size.y<=3.05&&size.x<=4.3,JSON.stringify(size));
  if(!['glider','swimmer'].includes(a.body))assert.ok(Math.abs(start.min.y+1.64)<.01);
  assert.equal(a.root.getObjectsByProperty('name','foot').length,{runner:4,crawler:6,swimmer:0}[a.body]??2);
  const head=a.root.getObjectByName('head');
  a.root.position.x=1;a.act(-1);a.tick(.28,.28,{outcome:'won'});
  assert.ok(head.rotation.y>0);assert.ok(bounds().getSize(new T.Vector3()).x<=4.3);
  a.reset();assert.equal(a.root.position.x,1);assert.ok(Math.abs(head.rotation.y)<1e-6);
  a.dispose();a.dispose();assert.equal(kit.scene.children.length,0);assert.equal(a.act(1),false);
});
test('removing costume parts preserves identity, articulation and support',()=>{
  for(const subject of ['机器人','甲虫','小鸟','兔子']){
    const kit={scene:new T.Scene(),...workshop(T)};
    const make=accessory=>spawnHero({T,kit,stage:{track(){}},plan:{subject,accessory}});
    const full=make(true),bare=make(false);
    assert.ok(full.root.getObjectByName('accessory').children.length);
    assert.equal(bare.root.getObjectByName('accessory'),undefined);
    for(const name of ['foot','head','wing','elytron','arm']){
      const count=a=>a.root.getObjectsByProperty('name',name).length;
      assert.equal(count(bare),count(full));
    }
    if(subject==='甲虫')assert.equal(bare.root.getObjectsByProperty('name','elytron').length,2);
    if(subject==='机器人'){
      const needle=full.root.getObjectByName('needle');
      full.act(1);full.tick(.28,.28);assert.ok(needle.rotation.z<-.5);
      full.reset();assert.equal(needle.rotation.z,0);
    }
    full.dispose();bare.dispose();
  }
});

function specimen(subject,description=''){
  return spawnHero({T,kit:{scene:new T.Scene(),...workshop(T)},stage:{track(){}},
    plan:{subject,description,coat:0xb96846,accent:0x286771,trim:0xffe7bd}});
}
test('same-palette ungulates differ in branching, fleece, ears and muzzle width',()=>{
  const [lamb,deer,goat,cow]=['小羊','梅花鹿','山羊','奶牛'].map(s=>specimen(s));
  for(const a of [lamb,deer,goat,cow]){
    assert.equal(a.body,'runner');assert.equal(a.feature,'horns');
    assert.equal(a.root.getObjectsByProperty('name','horn').length,2);
    assert.equal(a.root.getObjectsByProperty('name','tine').length,a===deer?2:0);
    assert.equal(!!a.root.getObjectByName('fleece'),a===lamb);
  }
  const span=a=>new T.Box3().setFromObject(a.root.getObjectByName('head'),true).getSize(new T.Vector3());
  assert.ok(span(cow).x>span(deer).x);
  assert.ok(span(goat).z>span(lamb).z);
  for(const a of [lamb,deer,goat,cow])a.dispose();
});
test('same-palette birds differ in swept primaries, tail fork and eye size',()=>{
  const [swift,owl,duck]=['燕子','猫头鹰','鸭子'].map(s=>specimen(s));
  for(const a of [swift,owl,duck]){
    assert.equal(a.body,'glider');
    assert.equal(a.root.getObjectByName('tail').children.length,a===swift?2:3);
    const span=new T.Box3().setFromObject(a.root,true).getSize(new T.Vector3());
    assert.ok(span.y>=2.5&&span.y<=3.05&&span.x<=4.3,JSON.stringify(span));
  }
  assert.ok(swift.root.getObjectByName('eye').scale.x<owl.root.getObjectByName('eye').scale.x);
  for(const a of [swift,owl,duck])a.dispose();
});
test('description overrides one axis at a time without forcing a species palette',()=>{
  const a=specimen('小羊','无角、蓬松尾');
  assert.ok(!a.root.getObjectByName('horn'));
  assert.ok(a.root.getObjectByName('fleece'));
  assert.equal(a.root.getObjectByName('tail').children.length,2);
  assert.equal(a.root.getObjectByName('fleece').children[0].material.color.getHex(),0xb96846);
  a.dispose();
});

test('upright poses bend at rest and support independent mask and tail markings',()=>{
  const masked=specimen('浣熊'),brush=specimen('松鼠'),bear=specimen('熊'),striped=specimen('熊','眼罩 环纹尾');
  for(const a of [masked,striped]){
    assert.equal(a.root.getObjectsByProperty('name','mask').length,2);
    assert.equal(a.root.getObjectsByProperty('name','tail-band').length,9);
  }
  assert.ok(brush.root.getObjectByName('tail'));
  assert.ok(!bear.root.getObjectByName('tail'));
  const arm=bear.root.getObjectByName('arm'),rest=arm.rotation.z;
  assert.ok(Math.abs(rest)>.6);
  bear.act(-1);bear.tick(.28,.28);assert.ok(Math.abs(arm.rotation.z-rest)>.8);
  for(const a of [masked,brush,bear,striped])a.dispose();
});
