import {studio,num,int,list,obj,json,template,check} from '../../cli/lib/project/production/common.mjs';
const xy=list(num(),2,2);
export const dynamics=studio('dynamics','gameplay','build',{
  speed:num(1,4000),acceleration:num(1,20000),gravity:num(1,4000),fracture:num(1,4000),
  spacing:num(2,100),rows:int(2,48),columns:int(2,48),iterations:int(1,16),
  waterline:num(),density:num(0,5),anchor:xy,
  barriers:list(obj({center:xy,size:list(num(1,10000),2,2),breakable:int(0,1)}),0,512)
},config=>{
  check(config.columns*config.rows*config.iterations<=16384,'Constraint budget exceeded');
  return {assets:{'dynamics.json':json(config),'dynamics.gd':template('dynamics.gd')}};
});

const positive=num(.001,1e4);
dynamics.operations.space=studio('dynamics','gameplay','space',{
  step:num(1/240,1/30),maxSteps:int(1,32),
  vehicle:obj({halfSize:list(positive,3,3),mass:positive,wheel:positive,travel:positive,drive:positive,steer:num(0,1.3)}),
  fabric:obj({spacing:positive,mass:positive,radius:positive,maxNodes:int(2,2048)}),
  water:obj({cells:int(4,256),spacing:positive,speed:positive,damping:num(0,20)}),
  impact:obj({speed:positive,radius:positive,mass:positive,ttl:num(.05,10)})
},c=>{
  check(c.water.speed*c.step/c.water.spacing<.65,'Unstable wave step');
  check(c.fabric.radius*2<c.fabric.spacing,'Overlapping fabric nodes');
  return {assets:{'space.json':json(c),'space.mjs':template('space.mjs'),'space.gd':template('space.gd')}};
}).operations.space;
