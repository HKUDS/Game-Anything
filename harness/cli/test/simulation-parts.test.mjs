import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createSilk} from '../../reuse/community/silk-lab/index.mjs';
import {createInk} from '../../reuse/community/vortex-ink/index.mjs';
import {createRally} from '../../reuse/community/rally-rig/index.mjs';
import {createWalker} from '../../reuse/community/ridge-walker/index.mjs';
import {createFrame} from '../../reuse/community/fault-frame/index.mjs';

test('simulation sources, demos and licenses match their manifests',()=>{
  for(const id of ['silk-lab','vortex-ink','rally-rig','ridge-walker','fault-frame']){
    const read=name=>readFileSync(new URL('../../reuse/community/'+id+'/'+name,import.meta.url));
    const manifest=JSON.parse(read('provenance.json'));
    for(const file of ['index.mjs','demo.html','LICENSE']){
      assert.equal(createHash('sha256').update(read(file)).digest('hex'),manifest.files[file],id+'/'+file);
    }
  }
});

test('cloth clears a sphere, keeps pinned nodes and removes severed faces',()=>{
  const cloth=createSilk(),pins=cloth.nodes.filter(p=>!p.weight);
  const initial=structuredClone(pins);
  for(let i=0;i<=30;i++){
    const z=-1+i/30;
    cloth.update(1/60,{ball:{x:0,y:0,z,r:.65}});
    assert.ok(cloth.nodes.every(p=>Math.hypot(p.x,p.y,p.z-z)>=.65-1e-8));
  }
  assert.deepEqual(pins,initial);
  const before=cloth.indices().length;
  cloth.cut(0,0,.65);
  assert.ok(cloth.indices().length<before);
});

test('pressure projection reduces divergence while keeping solid cells clear',()=>{
  function run(iterations){
    const flow=createInk(60,40);
    flow.jet(19,20,40,10,[1,.5,0],12,5);
    flow.step(1/60,{iterations});
    const {u,v,ink,solid}=flow;
    let energy=0;
    for(let k=0;k<u.length;k++){
      if(solid[k])assert.equal(ink[0][k],0);
      else energy+=(u[k+1]-u[k]+v[k+60]-v[k])**2;
    }
    assert.ok(ink[0].some(x=>x>.5));
    return energy;
  }
  assert.ok(run(15)<run(0)*.1);
});

test('traction, braking and independent wheel contact on a rolling course',()=>{
  function drive(grip){
    const car=createRally({height:()=>0});
    for(let i=0;i<120;i++)car.update(1/60,{throttle:1,grip});
    return car;
  }
  const dry=drive(1),speed=dry.body.vx;
  assert.ok(speed>drive(.1).body.vx);
  for(let i=0;i<60;i++)dry.update(1/60,{brake:1});
  assert.ok(Math.abs(dry.body.vx)<speed);
  const car=createRally({height:x=>.48*Math.sin(.46*x)+.16*Math.sin(1.75*x)+.07*Math.cos(3.55*x)+1.4*Math.exp(-1*(((x%30)-12)/2.2)**2)});
  let split=false;
  for(let i=0;i<7200;i++){
    const {wheels,body}=car.update(1/60,{throttle:1});
    split ||= wheels.filter(w=>w.load>0).length===1;
    assert.ok(Math.abs(body.y)<4);
  }
  assert.ok(split);
  assert.ok(car.body.x>100);
});

test('six-leg IK keeps three feet planted without stretching on the demo ridge',()=>{
  const bot=createWalker({ground:x=>367+38*Math.sin(x/82)+11*Math.sin(x/26)-x*.085-40*Math.exp(-1*((x-493)/53)**4),x:140,speed:148});
  bot.walkTo(939);
  const distance=([x,y],[u,v])=>Math.hypot(x-u,y-v);
  let previous=[],frame;
  for(let i=0;i<480;i++){
    frame=bot.update(1/60);
    assert.ok(frame.legs.filter(l=>l.planted).length>=3);
    for(const [j,l] of frame.legs.entries()){
      assert.ok(!l.overextended);
      assert.ok(Math.abs(distance(l.hip,l.knee)-52)<.001);
      assert.ok(Math.abs(distance(l.knee,l.ankle)-57)<.001);
      if(l.planted&&previous[j]?.planted)assert.deepEqual(l.ankle,previous[j].ankle);
    }
    previous=frame.legs;
  }
  assert.ok(Math.abs(frame.x-939)<1);
});

test('truss survives normal loading, then fractures propagate beyond the blast',()=>{
  const sim=createFrame({stories:12,bays:8,strength:.015});
  const step=()=>sim.update(1/60,{load:4,wind:2});
  for(let i=0;i<120;i++)assert.equal(step().failed,0);
  for(let i=0;i<=6;i+=2)sim.blast(i,.95,1.19,6);
  const immediate=sim.update(0).failed;
  assert.ok(immediate>0);
  for(let i=0;i<180;i++)step();
  const final=sim.update(0);
  assert.ok(final.failed>immediate);
  assert.ok(final.roof<11);
});
