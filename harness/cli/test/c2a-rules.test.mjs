import test from 'node:test';
import assert from 'node:assert/strict';
import {createRules,inspectRoute} from '../../../integrations/skills/ga-threejs/references/rules.mjs';

const wins={
  route:[[2,4],[1,3,4],[2,1,3,4]],
  switch:[[1,3],[0,1,2],[0,1,2,3]],
  timing:[[[.8,1]],[[2.4,3]],[[2.4,3],[.8,4],[2.4,1]]]
};
function play(game,path,pace=1){
  for(const action of path){
    const [delay,index]=Array.isArray(action)?action:[0,action];
    game.tick(delay/pace);
    game.press(index);
  }
}
for(const [mode,paths] of Object.entries(wins)){
  test(mode+' — lose, retry, win all levels, restart without leaking progress',()=>{
    const g=createRules({mode,seed:19}),s=g.state;
    let last=0;
    for(const [i,path] of paths.entries()){
      assert.equal(s.level,i+1);
      const initial=structuredClone(s);
      for(let n=0;n<initial.remaining;n++){
        g.press(mode==='timing'?2:0);
        assert.ok(s.event.id>last);last=s.event.id;
      }
      assert.equal(s.outcome,'lost');assert.ok(s.reason);
      const frozen=JSON.stringify(s);g.tick(4);assert.equal(JSON.stringify(s),frozen);
      const count=s.moves;g.press(-1);
      assert.equal(s.moves,count);assert.equal(s.event.kind,'reset');
      assert.deepEqual({...s,event:initial.event,moves:initial.moves},initial);
      play(g,path);
      assert.equal(s.outcome,'won');assert.equal(s.event.kind,'won');
      assert.equal(s.moves,count+path.length);
      assert.ok(s.event.id>last);last=s.event.id;
      g.press(0);
      assert.equal(s,g.state);assert.equal(s.outcome,'playing');
    }
    assert.equal(s.level,1);
  });
  test(mode+' — no repeated single button clears the campaign',()=>{
    for(let button=-1;button<5;button++){
      const g=createRules({mode});
      for(let i=0;i<16;i++){
        if(g.state.outcome==='lost')break;
        g.tick(.8);g.press(button);
        assert.ok(g.state.level!==3||g.state.outcome!=='won');
      }
    }
  });
}
test('route requires backtracking for the locked point, no skipping the key',()=>{
  const g=createRules({mode:'route'});
  play(g,[2,4,0,1,3,4,0]);
  assert.equal(g.state.level,3);
  g.press(1);assert.equal(g.state.cursor,0);assert.equal(g.state.event.kind,'miss');
  play(g,[2,3,4]);assert.equal(g.state.outcome,'lost');
});
test('timing accepts two singles or a double, rejects early contact and holds phase across frame rates',()=>{
  for(const pace of [.7,1,1.35]){
    for(const path of [[[.8,1],[2.4,4]],[[2.4,3]]]){
      const g=createRules({mode:'timing',pace});
      g.press(1);assert.equal(g.state.event.kind,'miss');
      for(let i=0;i<80;i++)g.tick(.01/pace);
      g.press(-1);assert.equal(g.state.outcome,'won');
      g.press(-1);play(g,path,pace);
      assert.equal(g.state.score,2);assert.equal(g.state.outcome,'won');
      g.press(-1);play(g,wins.timing[2],pace);assert.equal(g.state.outcome,'won');
    }
  }
});
test('switch endpoints wrap only on the ring, third level reaches over one neighbor',()=>{
  const g=createRules({mode:'switch'});
  for(const [i,expected] of [[0,[0,1]],[1,[0,1,4]],[2,[0,2,3]]]){
    const s=g.state;
    const before=s.slots.map(v=>v.value);g.press(0);
    assert.deepEqual(before.flatMap((v,j)=>s.slots[j].value!==v?[j]:[]),expected);
    while(s.outcome==='playing')g.press(0);
    assert.equal(s.outcome,'lost');g.press(-1);
    play(g,wins.switch[i]);g.press(-1);
  }
});

test('first level permits exploring a hazard or reversing any switch',()=>{
  for(const mirror of [false,true]){
    const route=createRules({mode:'route',mirror});
    play(route,mirror?[3,2,0]:[1,2,4]);
    assert.equal(route.state.outcome,'won');
    for(let i=0;i<5;i++){
      const g=createRules({mode:'switch',mirror});
      g.press(i);
      assert.match(g.state.hint,/还原/);
      play(g,[i,1,3]);
      assert.equal(g.state.outcome,'won');
    }
  }
});

for(const [mode,paths] of Object.entries(wins)){
  test(mode+' — reflected board, timing, inputs, loss and retry preserve outcomes',()=>{
    const a=createRules({mode}),b=createRules({mode,mirror:true});
    const identity=b.state;
    function check(){
      assert.equal(b.state,identity);
      const x=a.state,y=b.state;
      assert.deepEqual(y.slots,x.slots.slice().reverse());
      assert.equal(y.cursor,x.cursor===null?null:4-x.cursor);
      if(x.event)assert.deepEqual(y.event,{...x.event,index:4-x.event.index});
      for(const field of ['outcome','level','moves','remaining','score'])assert.equal(x[field],y[field]);
      if(mode==='route')assert.match(y.goal,/终点/);
    }
    function run(path){
      for(const action of path){
        const [delay,index]=Array.isArray(action)?action:[0,action];
        a.tick(delay);b.tick(delay);check();
        a.press(index);b.press(4-index);check();
      }
    }
    check();run(paths[0]);run([0]);
    // Repeat the opening policy until the second level resolves.
    for(let i=0;i<3&&a.state.outcome==='playing';i++)run([paths[0][i%paths[0].length]]);
    assert.equal(a.state.outcome,'lost');
    run([0]);run(paths[1]);assert.equal(a.state.outcome,'won');
    run([0]);run(paths[2]);assert.equal(a.state.outcome,'won');
  });
}

const dispatches=[[0,1,2],[1,2,3,0],[3,4,1,2,0]];
for(const mirror of [false,true]){
  test('queue — release windows, deadlines, recovery and campaign wrap, mirror='+mirror,()=>{
    const g=createRules({mode:'queue',mirror}),s=g.state;
    const pos=i=>mirror?4-i:i;
    const send=i=>g.press(pos(i));
    for(const [level,solution] of dispatches.entries()){
      const initial=structuredClone(s);
      assert.equal(s.level,level+1);
      assert.equal(s.total,level+3);
      assert.equal(s.time,0);
      assert.equal(s.slots.length,5);
      assert.equal(s.slots.filter(v=>v.kind==='empty').length,2-level);
      const prior=level?dispatches[level-1]:[1,2];
      for(const i of prior){send(i);if(s.outcome==='lost')break;}
      assert.equal(s.outcome,'lost');
      assert.match(s.reason,/耐心/);
      assert.ok(s.reason.startsWith(String(s.event.index+1)));
      const moves=s.moves,serial=s.event.id;
      g.press(-1);
      assert.equal(s.moves,moves);assert.ok(s.event.id>serial);
      assert.deepEqual({...s,event:initial.event,moves:initial.moves},initial);
      for(const i of solution){
        const slot=s.slots[pos(i)],time=s.time,score=s.score;
        assert.equal(slot.active,true);
        send(i);
        assert.equal(s.time,time+slot.duration);
        assert.equal(s.score,score+1);
        assert.equal(s.slots[pos(i)].done,true);
        assert.equal(s.cursor,pos(i));
        assert.equal(s.event.index,pos(i));
        if(level===2&&i===3){
          const urgent=s.slots[pos(4)];
          assert.equal(urgent.kind,'danger');
          assert.equal(urgent.patience,urgent.duration);
        }
      }
      assert.equal(s.outcome,'won');
      assert.equal(s.score,s.total);
      assert.equal(s,g.state);
      send(0);
    }
    assert.equal(s.level,1);
  });
}
test('queue — deliberation is free, idle costs time and duplicate dispatch cannot earn points',()=>{
  const g=createRules({mode:'queue'}),s=g.state;
  g.tick(999);assert.equal(s.time,0);
  g.press(-1);assert.equal(s.time,1);
  play(g,dispatches[0]);assert.equal(s.outcome,'won');assert.equal(s.remaining,0);
  g.press(0);
  assert.equal(s.slots[3].label,'+3·2/7');
  g.press(3);assert.equal(s.time,1);assert.equal(s.score,0);assert.equal(s.event.kind,'miss');
  g.press(1);g.press(1);
  assert.equal(s.score,1);assert.equal(s.time,3);
  assert.equal(s.slots[3].active,true);
  for(let i=0;i<5;i++){
    const game=createRules({mode:'queue'});
    while(game.state.outcome==='playing')game.press(i);
    assert.equal(game.state.outcome,'lost');
  }
});
test('queue — full third-level retry fits the native observer state budget',()=>{
  for(const mirror of [false,true]){
    const g=createRules({mode:'queue',mirror});
    const path=[...dispatches[0],0,...dispatches[1],0,1,2,0,...dispatches[2]];
    for(const index of path){
      g.press(mirror?4-index:index);
      const published=JSON.stringify(g.state);
      assert.ok(published.length<=Math.floor(16000/(path.length+1)));
      for(const [i,v] of JSON.parse(published).slots.entries()){
        if(v.kind==='empty')continue;
        assert.equal(v.value,g.state.slots[i].duration);
        assert.equal(v.kind==='bonus',g.state.slots[i].done);
      }
    }
    assert.equal(g.state.outcome,'won');
  }
});

function freshChapter(plan,prior){
  const game=createRules(plan);
  for(const path of prior){play(game,path);assert.equal(game.state.outcome,'won');game.press(-1);}
  return game;
}
function findOutcome(plan,prior,outcome){
  const n=plan.count,queue=[[]],seen=new Set();
  for(let head=0;head<queue.length&&head<4096;head++){
    for(let i=0;i<n;i++){
      const path=[...queue[head],i],g=freshChapter(plan,prior);
      play(g,path);
      const s=g.state;
      if(s.outcome===outcome)return path;
      if(s.outcome!=='playing')continue;
      const key=JSON.stringify([s.remaining,s.cursor,s.score,s.slots.map(v=>[v.kind,v.value])]);
      if(!seen.has(key)){seen.add(key);queue.push(path);}
    }
  }
  assert.fail('Missing '+outcome+' route for '+JSON.stringify(plan)+' level '+(prior.length+1));
}

for(const mode of ['switch','route'])for(const count of mode==='switch'?[3,4,6,7]:[6,7]){
  test(mode+' count='+count+' — reachable chapters, real loss, same-chapter retry, distinct choices and mirror',()=>{
    const plan={mode,count},prior=[];
    const a=createRules(plan),b=createRules({...plan,mirror:true});
    const identity=a.state;
    const reflect=i=>count-1-i;
    function check(){
      const x=a.state,y=b.state;
      assert.equal(x,identity);assert.equal(x.count,count);
      assert.equal(x.slots.length,count);assert.deepEqual(y.slots,x.slots.slice().reverse());
      assert.equal(y.cursor,x.cursor===null?null:reflect(x.cursor));
      if(x.event)assert.deepEqual(y.event,{...x.event,index:reflect(x.event.index)});
      for(const k of ['level','moves','remaining','score','outcome'])assert.equal(x[k],y[k]);
      assert.ok(x.event===null||x.event.index>=0&&x.event.index<count);
    }
    function both(path){for(const i of path){a.press(i);b.press(reflect(i));check();}}
    for(let level=1;level<=3;level++){
      check();assert.equal(a.state.level,level);
      const initial=structuredClone(a.state);
      const failure=findOutcome(plan,prior,'lost');
      both(failure);assert.equal(a.state.outcome,'lost');assert.ok(a.state.reason);
      const oldSerial=a.state.event.id;
      both([0]);assert.equal(a.state.outcome,'playing');assert.equal(a.state.level,level);
      assert.ok(a.state.event.id>oldSerial);
      for(const k of ['slots','cursor','remaining','score'])assert.deepEqual(a.state[k],initial[k]);
      const win=findOutcome(plan,prior,'won');
      if(prior.length){
        const old=freshChapter(plan,prior);
        const previous=prior.at(-1);
        for(let turn=0;turn<16&&old.state.outcome==='playing';turn++)old.press(previous[turn%previous.length]);
        assert.equal(old.state.outcome,'lost','unchanged repeated previous policy must fail');
      }
      both(win);assert.equal(a.state.outcome,'won');
      prior.push(win);both([0]);
    }
    assert.equal(a.state.level,1);assert.equal(a.state.outcome,'playing');
    for(let index=-1;index<count;index++){
      const g=createRules(plan);
      for(let turn=0;turn<24&&g.state.outcome!=='lost';turn++){
        g.press(index);
        assert.ok(g.state.level!==3||g.state.outcome!=='won');
      }
    }
  });
}

test('three-point timing — both endpoint strategies, unlock return, miss retry, pace and reflection',()=>{
  for(const pace of [.7,1,1.35])for(const mirror of [false,true]){
    const g=createRules({mode:'timing',count:3,pace,mirror}),s=g.state;
    const at=i=>mirror?2-i:i;
    function arrive(index){
      for(let frames=0;Math.abs(s.cursor-at(index))>.025&&frames<500;frames++)g.tick(.01/pace);
      assert.ok(Math.abs(s.cursor-at(index))<.025);
      g.press(at(index));
    }
    for(let level=1;level<=3;level++){
      assert.equal(s.count,3);assert.equal(s.slots.length,3);assert.equal(s.level,level);
      if(level===2)assert.match(s.goal,mirror?/右端.*左端/:/左端.*右端/);
      if(level===3)assert.match(s.goal,mirror?/左端.*右端/:/右端.*左端/);
      assert.equal(s.cursor,1);
      const before=structuredClone(s);
      const remaining=s.remaining;
      for(let i=0;i<remaining;i++)g.press(at(1));
      assert.equal(s.outcome,'lost');g.press(-1);
      assert.equal(s.level,level);assert.equal(s.cursor,1);
      assert.deepEqual(s.slots,before.slots);
      if(level===1)arrive(0);
      if(level===2){arrive(0);assert.equal(s.slots[at(0)].kind,'goal');arrive(0);}
      if(level===3){arrive(2);assert.equal(s.slots[at(0)].kind,'bonus');arrive(0);arrive(2);}
      assert.equal(s.outcome,'won');assert.equal(s.score,level===3?3:level);
      g.press(-1);
    }
    assert.equal(s.level,1);
    arrive(2);g.press(-1);arrive(2);
    assert.equal(s.outcome,'won');assert.equal(s.score,2);
  }
});

test('variable boards reject incompatible counts before state allocation and ignore out-of-range input',()=>{
  for(const mode of ['route','timing','switch','queue']){
    for(const count of [null,2,8,3.5,NaN,'5',Infinity]){
      assert.throws(()=>createRules({mode,count}),/count/);
    }
  }
  for(const [mode,count] of [['route',3],['route',4],['timing',4],['timing',6],['queue',3],['queue',6]])
    assert.throws(()=>createRules({mode,count}),/count/);
  for(const count of [3,4,6,7])for(const mirror of [false,true]){
    const g=createRules({mode:'switch',count,mirror}),before=JSON.stringify(g.state);
    for(const invalid of [-2,count,count+1,1.3,NaN,Infinity,'1'])g.press(invalid);
    assert.equal(JSON.stringify(g.state),before);
  }
});

test('switch links expose the actual directed influence, including reflection and chapter changes',()=>{
  for(const count of [3,4,5,6,7])for(const mirror of [false,true]){
    const plan={mode:'switch',count,mirror},prior=[];
    for(let level=1;level<=3;level++){
      const base=freshChapter(plan,prior),links=base.state.links;
      assert.ok(links.length>0);assert.equal(new Set(links.map(p=>p.join(','))).size,links.length);
      assert.ok(links.every(([i,j])=>Number.isInteger(i)&&Number.isInteger(j)&&i>=0&&j>=0&&i<count&&j<count&&i!==j));
      for(let i=0;i<count;i++){
        const g=freshChapter(plan,prior),old=g.state.slots.map(v=>v.value);
        g.press(i);
        const expected=[i,...links.filter(([a])=>a===i).map(([,b])=>b)].sort((a,b)=>a-b);
        const actual=old.flatMap((v,j)=>v!==g.state.slots[j].value?[j]:[]);
        assert.deepEqual(actual,expected);
      }
      const other=freshChapter({...plan,mirror:!mirror},prior.map(p=>p.map(i=>count-1-i)));
      assert.deepEqual(other.state.links,links.map(([i,j])=>[count-1-i,count-1-j]));
      prior.push(findOutcome(plan,prior,'won'));
    }
  }
});

test('route inspection comes from actual transitions for every reachable state, count, chapter and reflection',()=>{
  let checked=0;
  for(const count of [5,6,7])for(const mirror of [false,true]){
    const plan={mode:'route',count,mirror},prior=[];
    for(let level=1;level<=3;level++){
      const memo=new Map();
      function from(path){const g=freshChapter(plan,prior);play(g,path);return g;}
      function visit(path){
        const g=from(path),s=g.state;
        const key=JSON.stringify([s.outcome,s.cursor,s.remaining,s.score,s.slots.map(v=>[v.kind,v.value])]);
        if(memo.has(key))return memo.get(key);
        checked++;
        const before=JSON.stringify(s),event=s.event&&{...s.event};
        assert.deepEqual(inspectRoute(s),s.route);
        assert.equal(JSON.stringify(s),before);assert.deepEqual(s.event,event);
        assert.deepEqual(Object.keys(s.route).sort(),['canFinish','legal','minSteps']);
        if(s.outcome!=='playing'){
          assert.deepEqual(s.route,s.outcome==='won'?{legal:[],minSteps:0,canFinish:true}:{legal:[],minSteps:null,canFinish:false});
          const result=s.outcome==='won'?0:null;memo.set(key,result);return result;
        }
        const legal=[],distances=[];
        for(let i=0;i<count;i++){
          const next=from([...path,i]);
          // Productive movement is observed after a real press, including the
          // last available action. No jump, obstacle or lock predicate is copied.
          if(next.state.cursor!==s.cursor)legal.push(i);
          const rest=visit([...path,i]);
          if(rest!==null)distances.push(rest+1);
        }
        const distance=distances.length?Math.min(...distances):null;
        assert.deepEqual(s.route.legal,legal);
        assert.equal(s.route.canFinish,distance!==null);
        if(distance!==null)assert.equal(s.route.minSteps,distance);
        else assert.ok(s.route.minSteps===null||s.route.minSteps>s.remaining);
        memo.set(key,distance);return distance;
      }
      assert.ok(visit([])>0);
      prior.push(findOutcome(plan,prior,'won'));
    }
  }
  assert.ok(checked>500,'explore successful, mistaken and exhausted attempts');
});

test('route legality does not reveal an optimal branch and incorrect moves consume the original budget',()=>{
  for(const mirror of [false,true]){
    const g=createRules({mode:'route',count:7,mirror}),s=g.state,at=i=>mirror?6-i:i;
    assert.deepEqual(s.route,{legal:[at(2)],minSteps:3,canFinish:true});
    const opening=JSON.stringify(s.slots);
    g.press(at(1));
    assert.equal(s.remaining,3);assert.equal(s.event.kind,'miss');
    assert.equal(JSON.stringify(s.slots),opening);
    assert.equal(s.route.minSteps,3);assert.equal(s.route.canFinish,true);
    g.press(at(1));
    assert.equal(s.remaining,2);assert.equal(s.outcome,'playing');
    assert.equal(s.route.minSteps,3);assert.equal(s.route.canFinish,false);
    assert.deepEqual(s.route.legal,[at(2)]);
    g.press(at(1));g.press(at(1));assert.equal(s.outcome,'lost');
    g.press(-1);assert.equal(s.remaining,4);assert.equal(s.route.canFinish,true);
    g.press(at(2));g.press(at(4));
    assert.equal(s.route.minSteps,1);
    assert.ok(s.route.legal.includes(at(3)),'a legal detour stays visible even when it cannot finish in budget');
    g.press(at(3));
    assert.equal(s.remaining,1);assert.equal(s.route.minSteps,2);assert.equal(s.route.canFinish,false);
    const saved=structuredClone(s);
    saved.route={legal:[],minSteps:999,canFinish:true};
    assert.deepEqual(inspectRoute(saved),s.route,'inspection ignores previously authored or stale advice');
  }
});
