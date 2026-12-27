// Run beside game/ after shelf.mjs. Each comparison uses the installed source.
import assert from 'node:assert/strict';
import {createSilk} from './game/part-silk-lab/reuse/community/silk-lab/index.mjs';
import {createInk} from './game/part-vortex-ink/reuse/community/vortex-ink/index.mjs';
import {createRally} from './game/part-rally-rig/reuse/community/rally-rig/index.mjs';
import {createWalker} from './game/part-ridge-walker/reuse/community/ridge-walker/index.mjs';
import {createFrame} from './game/part-fault-frame/reuse/community/fault-frame/index.mjs';

function round(action){
  // A torn curtain opens a line of sight through the centre.
  const curtain=createSilk();
  if(action)curtain.cut(0,0,.45);
  curtain.update(1/60);
  const visible=curtain.indices().every(id=>{
    const {x,y}=curtain.nodes[id];
    return Math.hypot(x,y)>.25;
  });
  // A dye gate opens only after a plume reaches a downstream sensor.
  const flow=createInk(80,50);
  let signal=0;
  for(let t=0;t<48;t++){
    if(action)flow.jet(10,15,65,0,[1,0,0],5,1);
    flow.step();
    signal+=flow.ink[0][15*80+25]/60;
  }
  // Race to the checkpoint on packed dirt or ice.
  const car=createRally({height:()=>0});
  for(let t=0;t<120;t++)car.update(1/60,{throttle:1,grip:action?1:.1});
  // Reach a survey station and finish planting all six legs.
  const robot=createWalker({ground:x=>310+28*Math.sin(x/67)});
  if(action)robot.walkTo(440);
  let pose;
  for(let t=0;t<300;t++)pose=robot.update(1/60);
  // Delay scoring until secondary failures have had time to propagate.
  const tower=createFrame({stories:12,bays:8,strength:.015});
  if(action)for(let i=0;i<=6;i+=2)tower.blast(i,.95,1.19,6);
  let state;
  for(let t=0;t<180;t++)state=tower.update(1/60,{load:4,wind:2});
  return {
    readings:{signal,metres:car.body.x,position:pose.x,roof:state.roof,failed:state.failed},
    goals:{visible,gate:signal>.01,checkpoint:car.body.x>6,
      survey:Math.abs(pose.x-440)<1&&pose.legs.every(l=>l.planted),demolition:state.roof<11}
  };
}
const result={baseline:round(false),intervention:round(true)};
console.log(JSON.stringify(result,null,2));
assert.ok(Object.values(result.baseline.goals).every(x=>!x));
assert.ok(Object.values(result.intervention.goals).every(Boolean));
