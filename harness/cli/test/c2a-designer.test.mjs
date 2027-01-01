import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../../modes/guided/starters/3d/renderer-min/three.module.js';
import {gamePlan} from '../lib/creation/game-plan.mjs';
import {decorate} from '../../../integrations/skills/ga-threejs/references/sculpt.mjs';
import {createRules} from '../../../integrations/skills/ga-threejs/references/rules.mjs';
import {firstSteps,describeMove,phoneSteps,inspectProgress,chapterSteps,chapterReport} from '../lib/creation/play-check.mjs';

const animal={subject:'长尾兽',mode:'timing',description:'两侧',shape:{head:1.2,profile:'pear',expression:'gentle'},
  parts:[{at:'temple',kind:'horn',color:'#532020',path:[[.2,.4,0],[.3,.7,-.1]],bands:2}]};

test('author geometry is bounded, symmetric, attached, and does not recolor the natural coat',()=>{
 const {plan}=gamePlan(animal);
 assert.equal(plan.layout,'duet');
 assert.equal(plan.coat,undefined);
 assert.equal(plan.parts[0].color,0x532020);
 assert.equal(animal.parts[0].color,'#532020');
 const face=new T.Group(),torso=new T.Group(),resources=new Set();
 decorate({T,plan,face,torso,width:1.75,resources});
 assert.equal(face.children.length,2);
 const [a,b]=face.children.map(o=>new T.Box3().setFromObject(o,true));
 assert.ok(a.max.x>1.75/2&&Math.abs(a.max.x+b.min.x)<1e-5);
 for(const r of resources)r.dispose();
});

test('invalid design options never reach the workspace',()=>{
 for(const opts of [{shape:null},{shape:{limbs:4}},{shape:{foo:true}},{shape:{face:'unknown'}},
  {finish:'x'},{interface:'foo'},{detail:'huge'},{parts:[{}]},
  ...[{path:[[0,0,0],[1,0,0]]},{at:'x'},{kind:'x'},{length:Infinity},{color:'#123'},{path:[[1,1,1],[1,1,1]]}]
    .map(o=>({parts:[{...animal.parts[0],...o}]}))])assert.throws(()=>gamePlan({...animal,...opts}));
});

test('preview inputs cause an actual loss and retry across modes and mirrors',()=>{
 for(const mode of ['timing','route','queue','switch'])for(const mirror of [true,false]){
  const {plan}=gamePlan({mode,mirror,subject:'松鼠'});
  const steps=firstSteps(plan),r=createRules(plan),snapshot=()=>({state:JSON.stringify(r.state)});
  const states=[snapshot()];
  for(const s of steps){
   if(s.key)r.press(s.key==='Space'?-1:Number(s.key)-1);
   states.push(snapshot());
  }
  const trace={states,errors:[],jpeg:true,captures:[{step:0}]};
  assert.equal(describeMove(trace,steps).recovery,true);
  assert.equal(describeMove({...trace,states:states.slice(0,2)},steps).recovery,false);
 }
});

test('a single handed accessory accepts a path starting at its socket and preserves the source',()=>{
 const input={...animal,head:1.2,parts:[{at:'shoulder',side:'left',kind:'rod',path:[[0,0,0],[.1,.3,0],[.5,.4,.2]]}]};
 const {plan}=gamePlan(input);
 assert.equal(plan.parts[0].path.length,2);
 assert.equal(input.parts[0].path.length,3);
 const face=new T.Group(),torso=new T.Group();
 decorate({T,plan,face,torso,width:1.75,resources:new Set()});
 assert.equal(torso.children.length,1);
 assert.ok(torso.children[0].position.x<0);
 assert.throws(()=>gamePlan({...input,head:.95}),/Conflicting/);
 assert.throws(()=>gamePlan({...input,parts:[{...input.parts[0],pair:true}]}),/conflicting/);
 assert.throws(()=>gamePlan({...input,parts:[{...input.parts[0],path:[[0,0,0],[0,0,0],[.5,.4,.2]]}]}));
});

test('phone rehearsal proposes working routes without granting credit to incomplete or blocked runs',()=>{
 for(const [mode,counts] of Object.entries({route:[5,6,7],timing:[3,5],switch:[3,4,5,6,7],queue:[5]})){
  for(const count of counts)for(const mirror of [true,false]){
   const plan={mode,count,mirror},r=createRules(plan),states=[];
   for(const action of phoneSteps(plan)){
    if(typeof action==='number')r.tick(action/1000);
    else if(action.waitForCursor!==undefined){
     let ticks=0;
     while(Math.abs(r.state.cursor-action.waitForCursor)>.12&&++ticks<=300)r.tick(1/60);
     assert.ok(ticks<=300);
    }
    else r.press(action.key==='Space'?-1:Number(action.key)-1);
    states.push({state:JSON.stringify(r.state)});
   }
   const trace={states,errors:[]};
   assert.equal(inspectProgress(trace).enteredSecond,true,JSON.stringify(plan));
   assert.equal(inspectProgress({...trace,blocked:['x']}).enteredSecond,false);
   assert.equal(inspectProgress({...trace,states:states.slice(-1)}).enteredSecond,false);
  }
 }
});

test('pressure reads actual dispatch slack and ignores completed work or terminal play',async()=>{
 const {decisionPressure}=await import('../../../integrations/skills/ga-threejs/references/gameplay.mjs');
 const game=createRules({mode:'queue'});
 assert.equal(decisionPressure(game.state),'consider');
 game.press(-1);game.press(-1);
 assert.equal(decisionPressure(game.state),'urgent');
 game.press(0);
 assert.equal(game.state.slots[0].done,true);
 assert.equal(decisionPressure(game.state),'urgent');
 game.press(-1);
 assert.equal(game.state.outcome,'lost');
 assert.equal(decisionPressure(game.state),undefined);
 game.press(0);
 assert.equal(decisionPressure(game.state),'consider');
 assert.equal(decisionPressure({mode:'switch',outcome:'playing',remaining:1}),'urgent');
 assert.equal(decisionPressure({mode:'timing',outcome:'won',remaining:1}),undefined);
});

test('decision cues animate the eyelids and head without drifting into retry',async()=>{
 const {workshop}=await import('../../../integrations/skills/ga-threejs/references/details.mjs');
 const {spawnHero}=await import('../../../integrations/skills/ga-threejs/references/cast.mjs');
 const hero=spawnHero({T,kit:{scene:new T.Scene(),...workshop(T)},stage:{track(){}},plan:{subject:'机器人'}});
 const head=hero.root.getObjectByName('head'),eyes=head.getObjectsByProperty('name','eyelid');
 const pose=()=>[head.rotation.z,...eyes.flatMap(e=>[e.scale.y,e.rotation.z])];
 const rest=pose();
 hero.tick(1,.1,{pressure:'consider'});
 const thinking=pose();
 assert.notEqual(eyes[0].scale.y,eyes[1].scale.y);
 hero.tick(1,.1,{pressure:'urgent'});
 assert.notDeepEqual(pose(),thinking);
 assert.equal(eyes[0].rotation.z,-eyes[1].rotation.z);
 hero.tick(1,.1,{pressure:'consider'});
 assert.deepEqual(pose(),thinking);
 hero.reset();
 assert.deepEqual(pose(),rest);
 hero.dispose();
});

test('a support choice is independent of travel and never silently ignored',()=>{
 for(const body of ['runner','glider','upright'])for(const legs of ['quad','talon','pair']){
  const {plan}=gamePlan({mode:'route',body,subject:'森灵',shape:{legs}});
  assert.equal(plan.body,body);assert.equal(plan.shape.legs,legs);
 }
 for(const body of ['machine','crawler','swimmer','none']){
  assert.throws(()=>gamePlan({mode:'queue',body,subject:'森灵',shape:{legs:'pair'}}),/shape.legs/);
 }
 assert.throws(()=>gamePlan({mode:'route',subject:'森灵',shape:{legs:'triple'}}),/legs/);
});

test('three chapter preview respects input limits, mirrors and partial outcomes',()=>{
  for(const [mode,counts] of Object.entries({route:[5,6,7],timing:[3,5],switch:[3,4,5,6,7],queue:[5]})){
    for(const count of counts)for(const mirror of [true,false]){
      const plan={mode,count,mirror},r=createRules(plan);
      const snapshot=()=>({state:JSON.stringify(r.state)});
      const states=[snapshot()],steps=chapterSteps(plan);
      assert.ok(steps.length<=32);
      for(const s of steps){
        if(s.waitForCursor!==undefined){
          let ticks=0;
          while(Math.abs(r.state.cursor-s.waitForCursor)>.12&&++ticks<=300)r.tick(1/60);
          assert.ok(ticks<=300);
        }else if(s.key)r.press(s.key==='Space'?-1:Number(s.key)-1);
        else r.tick((s.wait??s)/1000);
        states.push(snapshot());
      }
      if(mode==='timing'){
        const opening=steps.findIndex(s=>s.capture);
        assert.ok(opening>0);
        const second=JSON.parse(states[opening+1].state);
        assert.equal(second.level,2);
        assert.equal(second.outcome,'playing');
        assert.equal(steps[opening].key,'1');
        assert.equal(steps[opening+1].waitForCursor,Number(steps[opening+2].key)-1);
        assert.equal(steps.filter(s=>s.waitForCursor!==undefined).length,5);
      }
      const trace={steps,states,errors:[]};
      assert.equal(chapterReport(trace).complete,true,JSON.stringify([plan,steps,r.state]));
      assert.equal(chapterReport({...trace,blocked:['x']}).complete,false);
      assert.equal(chapterReport({...trace,states:states.slice(0,-2)}).complete,false);
    }
  }
  for(const option of [{craft:'sticker'},{framing:'zoom'}])
    assert.throws(()=>gamePlan({subject:'x',mode:'route',...option}),/Check game/);
});
