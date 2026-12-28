import assert from 'node:assert/strict';
import path from 'node:path';
import R from '../../../../../games/wreck-it/game/vendor/rapier.js';
import {Model,ready,campaign} from '../../../../../games/wreck-it/game/physics.js';
const {cameraBoom}=await import(path.resolve(process.argv[2],'space.mjs'));
await ready;
const results=[];
for(const level of campaign){
  const host=new Model(level);
  host.advance();
  const wall=host.parts.find(p=>p.kind==='brick'&&!p.side);
  const body=host.body(wall),center=body.translation();
  const start={...center,z:center.z-2},end={...center,z:center.z+2};
  const boom=cameraBoom(R,host.world,{include:c=>c.parent()?.handle===body.handle});
  const hit=boom.resolve(start,end,1/60);
  assert.equal(hit.hit.collider.parent().handle,body.handle);
  assert.ok(Math.abs(hit.distance-(2-wall.l/2-.12-.025))<.005);
  assert.equal(boom.resolve(center,end,.1).distance,0);
  const worldBoom=cameraBoom(R,host.world);
  assert.ok(worldBoom.resolve(start,end,.01).distance<=hit.distance+.005);
  const excluded=cameraBoom(R,host.world,{ignore:body,include:c=>c.parent()?.handle===body.handle});
  assert.equal(excluded.resolve(start,end,.01).hit,null);
  const times=[];
  for(const hz of [30,60,120]){
    boom.reset();boom.resolve(start,end,1/hz);
    const now=performance.now();
    for(let i=0;i<hz;i++)boom.resolve(start,{...start,z:start.z-4},1/hz);
    times.push(performance.now()-now);
    const recovered=boom.resolve(start,{...start,z:start.z-4},0).distance;
    assert.ok(Math.abs(recovered-(4-(4-hit.distance)*Math.exp(-8)))<1e-6);
    assert.equal(boom.resolve(start,end,0).distance,hit.distance);
  }
  results.push({level,distance:hit.distance,times});
  host.free();
}
console.log(JSON.stringify(results));
