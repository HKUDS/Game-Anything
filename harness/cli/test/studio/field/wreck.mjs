import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import R from '../../../../../games/wreck-it/game/vendor/rapier.js';
import {Model,ready,dt} from '../../../../../games/wreck-it/game/physics.js';

const dir=path.resolve(process.argv[2]);
const {bindSpace,pool}=await import(path.join(dir,'space.mjs'));
const config=JSON.parse(fs.readFileSync(path.join(dir,'space.json')));
await ready;
const v=(x,y,z)=>({x,y,z});
const site=new Model(0);
const handles=()=>new Map(site.parts.map(i=>[i.handle,i]));
const hits=[];
function connect(){
  const parts=handles();
  return bindSpace(R,site.world,config,{advance:()=>site.advance(),impact({body,speed}){
    const part=parts.get(body?.handle);
    if(!part)return false;
    hits.push([part.id,speed.toFixed(2)]);
    site.begin(part);
    const broken=site.strike();
    site.pause();
    return broken;
  }});
}
let sim=connect();
function shoot(id,speed=18){
  const a=site.items[id],d=a.side?Math.sign(a.x):Math.sign(a.z);
  const delta=a.side?v(d*.74,0,0):v(0,0,d*.74);
  sim.fire(v(a.x+delta.x,a.y,a.z+delta.z),v(-delta.x*speed/.74,0,-delta.z*speed/.74));
  sim.tick(dt*10);
}
shoot(25,3);
sim.tick(dt*12);
assert.equal(sim.stats.contacts,1);assert.equal(hits.length,0);
for(const id of [25,27,29,18,23]){
  for(let n=0;n<5&&!site.out.includes(id);n++)shoot(id);
  console.log('part',id,site.out,hits.slice(-3),site.goals,sim.stats);
}
console.log('result',site.failed()?.id,site.eligible,site.score);
assert.ok(site.eligible && !site.failed() && site.score===1000);
sim.dispose();
site.undo();
assert.equal(site.eligible,false);
sim=connect();
shoot(23);
assert.ok(site.eligible);
sim.dispose();site.free();
let baseline;
for(const hz of [30,60,120]){
  const model=new Model(0),world=model.world,initial=world.bodies.len();
  const s=bindSpace(R,world,config,{advance:()=>model.advance()});
  const car=s.vehicle(v(10,-.14,10));
  const rope=s.fabric(v(7,2,3),1,10,{wind:v(0,0,6)});
  const cloth=s.fabric(v(-1.7,2.3,2.2),6,7,{wind:v(0,0,-12)});
  const water=pool(config,v(12,1,12));
  const hull=s.vehicle(v(17,1.6,17));
  const corners=[v(-.5,-.2,-.9),v(.5,-.2,-.9),v(-.5,-.2,.9),v(.5,-.2,.9)];
  const start=performance.now();
  for(let i=0;i<hz*3;i++)s.tick(1/hz,(_,n)=>{
    car.throttle=n<150?.5:0;car.turn=n<120?.45:0;car.brake=n>170?1:0;
    water.step();water.float(hull.body,corners,.45,28);
    if(n===135)rope.cut((a,b,i)=>i===5);
  });
  const elapsed=performance.now()-start;
  const positions=[car.body,hull.body,rope.points.at(-1),cloth.points.at(-1)].map(b=>b.translation());
  if(baseline)assert.deepEqual(positions,baseline);
  baseline=positions;
  assert.equal(s.stats.steps,270);
  assert.ok(positions[0].z>15 && positions[0].x<9 && Math.abs(car.body.linvel().z)<2);
  assert.ok(positions[1].y>.5 && positions[1].y<1.4 && water.height.some(x=>Math.abs(x)>.0001));
  assert.equal(rope.links.size,8);
  assert.ok(positions[2].y<0 && positions[3].z<2.1);
  assert.throws(()=>s.fabric(v(0,0,0),100,100),/budget/);
  assert.equal(water.splash(-20,0,1),false);
  console.log(JSON.stringify({hz,elapsed,steps:s.stats.steps,positions}));
  assert.equal(s.tick(1),config.maxSteps);assert.ok(s.stats.dropped>.8);
  car.dispose();car.dispose();cloth.dispose();rope.dispose();
  assert.equal(world.bodies.len(),initial+1);
  for(let i=0;i<32;i++)s.fabric(v(1,4,1),6,7).dispose();
  assert.equal(world.bodies.len(),initial+1);s.tick(config.step);
  s.dispose();assert.equal(world.bodies.len(),initial);model.free();
}
