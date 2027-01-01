import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gamePlan} from '../lib/creation/game-plan.mjs';
import {composeShot,frameShot,stageShot} from '../../../integrations/skills/ga-threejs/references/composition.mjs';
import {createRules} from '../../../integrations/skills/ga-threejs/references/rules.mjs';

const base={subject:'小鹿',mode:'route'};
const direct=opts=>gamePlan({...base,...opts}).plan;

test('choose the sightline independently of subject, world and rules',()=>{
  const trail=direct({layout:'trail'}),rise=direct({layout:'rise'});
  assert.deepEqual(createRules(trail).state,createRules(rise).state);
  assert.notDeepEqual(composeShot(trail).slots,composeShot(rise).slots);
  assert.equal(direct({title:'山峰'}).layout,'rise');
  assert.equal(direct({subject:'机器猫'}).scenery,'canopy');
  assert.equal(direct({body:'machine'}).scenery,'interior');
  assert.equal(direct({subject:'海豚'}).scenery,'lagoon');
  assert.equal(direct({mode:'timing',count:3}).layout,'duet');
  assert.equal(direct({mode:'switch',body:'none'}).layout,'orbit');
  assert.ok(gamePlan({...base,title:'山峰',scenery:'cosmos'}).warnings.length);
  const contour=[.1,.3,-.8,.9,-.5,.7];
  assert.equal(direct({contour}).count,6);
  for(const a of [1.53,.46]){
    const custom=composeShot(direct({contour}),a);
    assert.notDeepEqual(custom.slots,composeShot(direct({count:6}),a).slots);
    assert.deepEqual(custom.hero,custom.slots[0]);
    assert.deepEqual(composeShot(direct({mirror:true,contour}),a).hero,custom.slots.at(-1));
  }
  for(const options of [{count:4},{count:6.2},{mode:'queue',count:4},{layout:'orbit'},{scenery:'city'},
    {layout:'rise',count:6,contour:[1,0,0,0,0]},{mode:'switch',contour},{spread:20},{side:'up'},
    {contour:[NaN,1,2,3,4]},{contour:[0,0,0,0,2]},{contour:[]},{mode:'timing',layout:'duet',count:5}])
    assert.throws(()=>direct(options));
});

for(const [mode,layout,counts] of [
  ['route','trail',[5,6,7]],['route','rise',[5,6,7]],['switch','orbit',[3,4,5,6,7]],
  ['switch','bench',[3,4,5,6,7]],['switch','arc',[3,4,5,6,7]],['timing','arc',[5]],
  ['timing','duet',[3]],['queue','bench',[5]],['queue','arc',[5]]
])test(mode+' '+layout+' keeps rule targets separate and in frame on both axes',()=>{
  for(const count of counts)for(const [w,h] of [[1100,720],[390,844]])for(const spread of [.9,1.2])
    for(const side of ['left','right']){
      const plan=direct({mode,layout,count,side,spread});
      const shot=composeShot(plan,w/h);
      const {aim,width}=frameShot(shot,plan,w/h);
      const {yaw,elevation:e,slots}=shot;
      assert.equal(slots.length,createRules(plan).state.slots.length);
      const projected=slots.map(p=>{
        const [x,y,z]=p.map((n,i)=>n-aim[i]);
        return [w/2+(x*Math.cos(yaw)-z*Math.sin(yaw))*w/width,
          h/2-(y*Math.cos(e)-(x*Math.sin(yaw)+z*Math.cos(yaw))*Math.sin(e))*w/width];
      });
      for(const [i,[x,y]] of projected.entries()){
        assert.ok(x>16&&x<w-16&&y>70&&y<h-65,[x,y,w,h]);
        for(const [u,v] of projected.slice(i+1))assert.ok(Math.hypot(x-u,y-v)>36,[count,w,side,x,y,u,v]);
      }
    }
});

test('an author can redraw the path and camera without a second input map',()=>{
  const plan=direct({mode:'route',layout:'rise',count:5});
  const stage=({slots,portrait})=>({
    slots:slots.map(([x,y,z],i)=>portrait?[i%2?1:-1,y,z]:[x,y,i%2?.72:-.72]),
    elevation:portrait?.85:.47
  });
  for(const aspect of [1100/720,390/844]){
    const shot=stageShot(plan,aspect,stage);
    assert.deepEqual(shot.hero,shot.slots[0]);
    assert.notDeepEqual(composeShot(plan,aspect).slots,shot.slots);
    assert.equal(shot.elevation,aspect>1?.47:.85);
    assert.deepEqual(stageShot(plan,aspect,shape=>shape),composeShot(plan,aspect));
  }
  for(const edit of [()=>null,()=>({yaw:2}),()=>({elevation:NaN}),()=>({slots:[]}),
    ()=>({slots:Array(5)}),()=>({hero:[0,-20,0]}),({slots})=>({slots:slots.fill([0,0,0])})])
    assert.throws(()=>stageShot(plan,1.5,edit),/arrangeScene/);
});
