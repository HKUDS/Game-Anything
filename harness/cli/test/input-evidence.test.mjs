import {readFileSync} from 'node:fs';
import {designCheck} from '../lib/creation/design-check.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inputEvidence} from '../lib/creation/input-evidence.mjs';
import {designReading} from '../lib/creation/design-reading.mjs';

const frame=(outcome,action,undoRemaining)=>({state:JSON.stringify({outcome,action,undoRemaining})});
const route={steps:[{point:[12,24]}],states:[frame('playing','start',2),frame('won','move',2)]};
test('explicit outcomes require a stable complete observation',()=>{
  assert.equal(inputEvidence(route).outcome,'won');
  assert.equal(inputEvidence(route,false).outcome,'unknown');
  for(const patch of [{errors:['Cannot access y before initialization']},{states:[]},
    {states:[{}, {text:'You won'}]},{states:[{}, {...route.states[1],stateTruncated:true}]}]){
    assert.equal(inputEvidence({...route,...patch}).outcome,'unknown');
  }
});
test('ordinary moves do not silently spend undo and accepted undo costs one',()=>{
  for(const [action,left,count] of [['move',2,0],['move',1,1],['undo',1,0],['undo',2,1]]){
    const result=inputEvidence({...route,states:[route.states[0],frame('playing',action,left)]});
    assert.equal(result.warnings.length,count);
  }
});
test('only packaged genre and specialty names resolve',()=>{
  for(const args of [{genre:'../README'},{genre:'logic-puzzle',specialty:'../../users'}])
    assert.equal(designReading(args).isError,true);
  const r=designReading({genre:'racing',specialty:'camera-feel'});
  assert.match(r.content[0].text,/racing.md/);
});

test('a shared winning configuration survives changed starts and extra actions',()=>{
  const state=(level,outcome,solutionKey)=>({state:JSON.stringify({level,outcome,solutionKey})});
  const win=level=>state(level,'won','bridge-open');
  const r={steps:['#cross',100,'#next','#turn','#cross','#next','#left','#right','#cross',{capture:true}],
    states:[state(1,'playing'),win(1),win(1),state(2,'playing'),state(2,'playing'),win(2),
      state(3,'playing'),state(3,'playing'),state(3,'playing'),win(3),win(3)]};
  const p=inputEvidence(r).progress;
  assert.deepEqual(p.repeatedSolutions,[[1,2],[1,3]]);
  assert.equal(p.firstWin,8);
  assert.equal(inputEvidence({...r,errors:['bad script']}).progress,undefined);
  assert.equal(inputEvidence({...r,states:r.states.map(()=>state(1,'won'))}).progress.repeatedSolutions.length,0);
});
test('the recorded Star Window win and budget boundary are independent findings',()=>{
  const load=name=>JSON.parse(readFileSync(new URL('../../../eval/independent-player/transfer/controls/after-'+name+'.json',import.meta.url)));
  const check=designCheck();
  check.configure({genre:'logic-puzzle',minActions:4,focus:['levels']});
  const r=load('direct'),e=inputEvidence(r);
  assert.equal(e.progress.firstWin,2);
  assert.equal(e.warnings.length,0);
  const result=check.observe('a','desktop',r.build,[e]);
  assert.match(result.next.join(' '),/fewer inputs/);
  const edge=inputEvidence(load('edge'));
  assert.match(edge.warnings[0].issue,/budget exhausted/);
  assert.equal(check.observe('a','desktop','new',[edge]).fewestWinningInputs,undefined);
});

test('the native-art level data produces the same winning plan despite rising move counts',async()=>{
  const {trace}=await import('../../reuse/community/prism-rose/index.mjs');
  const levels=JSON.parse(readFileSync(new URL('../../../eval/independent-player/native-art/levels.json',import.meta.url)));
  const states=[],steps=[];
  for(const [i,{signs,flips}] of levels.entries()){
    if(i)steps.push('#next');
    const mirrors=signs.map((sign,j)=>[277+j%3*323,211+Math.floor(j/3)*299,sign]);
    const publish=()=>{
      const outcome=trace(mirrors).lit?'won':'playing';
      // The historical build lacked this field. Derive it from actual
      // orientation data for this adapter test only.
      const solutionKey=mirrors.map(m=>m[2]).join(',');
      states.push({state:JSON.stringify({level:i+1,outcome,solutionKey})});
    };
    publish();
    for(const j of flips){
      steps.push({point:mirrors[j].slice(0,2)});
      mirrors[j][2]*=-1;
      publish();
    }
  }
  const e=inputEvidence({states,steps});
  assert.equal(e.outcome,'won');
  const result=designCheck().observe('game/index.html','desktop','sample',[e]);
  assert.deepEqual(result.repeatedSolutions,[[1,2],[1,3]]);
  assert.match(result.guidance[0].path,/level-design/);
});

test('a route label inside the payoff vector prevents numeric comparison',()=>{
  const evidence=payoff=>inputEvidence({steps:[],states:[{state:JSON.stringify({outcome:'won',payoff})}]});
  assert.match(evidence({rescued:2,route:'south'}).warnings[0].issue,/Cannot compare payoff/);
  assert.deepEqual(evidence({rescued:2,stock:0}).warnings,[]);
});

test('part signals need rule changes inside an actual covered input window',async()=>{
  const {partLinks}=await import('../lib/creation/input-evidence.mjs');
  const part={id:'rope',status:'called'};
  const state=(signal,rule)=>({state:JSON.stringify({partEffect:{id:'rope',signal,rule}})});
  const component={file:'part-rope/main.js',original:true,selectedEntry:true,inputWindows:[{step:0}]};
  const sample={components:[component],steps:['#swing'],states:[state(0,3),state(1,5)]};
  const check=()=>partLinks(sample,[part])[0].changes;
  assert.deepEqual(check(),[{step:0,signal:[0,1],rule:[3,5]}]);
  sample.states[1]=state(1,3);
  assert.deepEqual(check(),[]);
  sample.states[1]=state(1,5);
  component.original=false;
  assert.deepEqual(check(),[]);
  const skill=designReading({genre:'racing',focus:['assets','strategy']});
  assert.match(skill.content[0].text,/partEffect/);
});

test('archived boxing controls expose duplicate tactics, dominance and an unchanged muted route',async()=>{
  const {matrixReview,partReview}=await import('../lib/creation/design-review.mjs');
  const {compareBenefits}=await import('../lib/creation/compare-routes.mjs');
  const load=name=>JSON.parse(readFileSync(new URL('../../../eval/independent-player/arena/controls/delivery/'+name+'.json',import.meta.url)));
  const read=load('read-normal'),charge=load('charge-normal'),muted=load('read-silent');
  const moves=level=>read.log.filter(x=>x.s.level===level&&x.s.phase==='fight').map(x=>x.action);
  assert.deepEqual(moves(1),moves(2));
  // Map observed chapter clears and recorded life / turns into explicit
  // comparison axes for this fixture. The original game never published payoff.
  const rows=[1,2].map(level=>{
    const routes=[read,charge].map(r=>{
      const {s}=r.log.find(x=>x.s.level===level&&x.s.phase==='chapterClear');
      return {inputEvidence:{outcome:s.outcome,progress:{level}},payoff:{life:s.playerHp,speed:-s.turn}};
    });
    return {startLevel:level,routes,payoff:compareBenefits(routes,true),settlement:{pattern:'unverified'}};
  });
  const contrast={pattern:'shared-progress',choices:[[true,true],[true,true]],shared:[0,1]};
  assert.equal(matrixReview({rows,contrast,comparable:true},true).issue,'dominated tactic');
  const trace=r=>({steps:r.log.slice(0,-1).map(x=>({point:x.xy})),states:r.log.map(x=>({state:JSON.stringify(x.s)}))});
  assert.equal(muted.intercepted,1);
  assert.deepEqual(read.log,muted.log);
  // Reuse the captured normal log as a deterministic control, no new player.
  assert.equal(partReview(trace(read),trace(read),trace(muted),'pulp-strike',1).status,'rework');
});

test('a broken or unstable ablation requires diagnosis and cannot count as rule coupling',async()=>{
  const {partReview}=await import('../lib/creation/design-review.mjs');
  const failed={...route,errors:['Cannot read properties of undefined']};
  const r=partReview(route,route,failed,'example',1);
  assert.equal(r.status,'needs-test');
  assert.match(r.next,/Muted replay error.*undefined/);
  assert.match(partReview(route,route,route,'example',0).next,/No registered/);
  const changed={...route,states:[route.states[0],frame('lost','move',2)]};
  assert.equal(partReview(route,changed,changed,'example',1).status,'needs-test');
});

test('short diagnostic preserves starts, uses author controls and grants no approval',async()=>{
  const {isolateChoice}=await import('../lib/creation/design-review.mjs');
  const a={key:'Shift'},b={key:'ArrowRight'};
  const args={setups:[[],[{key:'Enter'}]],routes:[[50,a,b],[b,b]]};
  const suggestion=isolateChoice(args,{status:'needs-test',starts:[2,3]});
  assert.deepEqual(suggestion.request.routes,[[b],[a,b]]);
  assert.deepEqual(suggestion.request.setups,args.setups);
  assert.equal(isolateChoice(args,{status:'rework',starts:[2,3]}),undefined);
  assert.equal(isolateChoice(args,{status:'needs-test',starts:[2,2]}),undefined);
});

import {depthReview,leadingHint} from '../lib/creation/depth.mjs';
function tactics(keys,reward){
  const steps=keys.split('').map(key=>({key}));
  return {steps,build:'v1',states:[...steps.map(()=>frame('playing')),{
    state:JSON.stringify({outcome:'won',settlement:{reserve:reward,delivered:2}})}]};
}
test('visible recommendations trigger revision, costs and end reports remain available',()=>{
  const o=tactics('abcd',3);
  o.states[0].text='花费 2，风险 3，点击装备查看详情';
  o.states.at(-1).text='Best move';
  assert.equal(leadingHint(o),undefined);
  for(const text of ['看到“宜合阵”请先点鸟群。','Recommended action: store','本回合推荐开闸']){
    o.states[1].text=text;
    assert.equal(leadingHint(o).frame,1);
  }
});
test('depth compares actual payouts, including a single exception or alternating controls',async()=>{
  for(const target of ['AAAAAA','AAABAA','ABABAB','BABABA']){
    const check=await depthReview(tactics('AAABCA',3),async batch=>batch.map(steps=>{
      const keys=steps.map(s=>s.key).join('');
      return tactics(keys,keys===target?3:2);
    }));
    assert.equal(check.status,'rework');
    assert.equal(check.counterexample.steps.map(s=>s.key).join(''),target);
  }
  for(const [reward,build,status] of [[1,'v1','observed'],[3,'v2','needs-test'],[undefined,'v1','needs-test']]){
    const check=await depthReview(tactics('ABCA',3),async batch=>batch.map(()=>({...tactics('AAAA',reward),build})));
    assert.equal(check.status,status);
  }
});

test('host requirements bring their readings even when the requested specialty differs',()=>{
  const read=pinned=>JSON.parse(designReading({genre:'turn-strategy',focus:['levels']},pinned).content[0].text).readings.map(r=>r.path);
  const paths=read(['depth','assets']);
  assert.ok(paths.some(p=>p.endsWith('/short-tactics.md')));
  assert.ok(paths.some(p=>p.endsWith('/ga-assets/SKILL.md')));
  assert.equal(paths.length,new Set(paths).size);
  assert.ok(!read([]).some(p=>p.endsWith('/short-tactics.md')));
});

test('two different opening clicks are insufficient evidence of a repeating policy',async()=>{
  for(const [keys,status] of [['AB','needs-test'],['AA','rework']]){
    const sample=tactics(keys,3);
    const check=await depthReview(sample,async batch=>batch.map(steps=>{
      const seq=steps.map(s=>s.key).join('');
      return tactics(seq,seq===keys?3:1);
    }));
    assert.equal(check.status,status);
  }
});

test('a chapter win cannot certify a matrix spanning another level in either call order',async()=>{
  const {designReview}=await import('../lib/creation/design-review.mjs');
  const routes=[0,1].map(()=>({inputEvidence:{outcome:'playing'}}));
  const matrix={comparable:true,rows:[1,2].map(startLevel=>({routes,startLevel})),
    contrast:{pattern:'switch',choices:[[true,false],[false,true]]}};
  for(const first of [true,false]){
    const review=designReview({goals:()=>({focus:['depth','levels']})},()=>1);
    const depth={status:'observed',levels:[1]};
    review({version:1,play:{status:'observed'},...first?{matrix}:{depth}});
    const result=review({version:1,...first?{depth}:{matrix}});
    assert.deepEqual(result.checks.depth.missing,[2]);
    assert.equal(result.status,'needs-test');
    assert.equal(review({version:1,depth:{...depth,levels:[1,2]}}).status,'ready');
  }
});

test('ordered instructions merit inspection without blocking normal forecasts',async()=>{
  const {sequenceAdvice}=await import('../lib/creation/depth.mjs');
  const o=tactics('ABCD',3);
  o.states[1].text='先俯身、再登高、再回身下探';
  assert.equal(sequenceAdvice(o).frame,1);
  assert.equal(leadingHint(o),undefined);
  o.states[1].text='点击带金边的图标，碰到台杆会失败';
  assert.equal(sequenceAdvice(o),undefined);
});

test('removing a repeated commitment must cost something on the same ending',async()=>{
  const r=await depthReview(tactics('ABBCA',3),async batch=>batch.map(steps=>
    tactics(steps.map(x=>x.key).join(''),steps.length===4?3:1)));
  assert.equal(r.status,'rework');
  assert.equal(r.counterexample.omittedAction,3);
});
test('two real retries of the same level expose a repeated prefix in the archived stage game',async()=>{
  const {retryEvidence}=await import('../lib/creation/retry.mjs');
  const {calls}=JSON.parse(readFileSync(new URL('../../../eval/independent-player/stage/after/play.json',import.meta.url)));
  const timeline=calls.map((row,i)=>({attempt:i+1,actions:(row.requestedSteps??[]).filter(a=>a.point),published:row.published}));
  assert.deepEqual(retryEvidence(timeline).matches,[{level:2,starts:[11,16],samePrefix:2}]);
  assert.equal(retryEvidence(timeline.slice(0,17)),undefined);
  assert.equal(retryEvidence(timeline.map(r=>({...r,published:{...r.published,outcome:'playing'}}))),undefined);
});
test('short author hook resets on browser evidence only, with session independence',async()=>{
  const hook=await (await import('../lib/creation/short-author.mjs')).default();
  const run=(sessionID='a',command='node game/search.mjs')=>hook['tool.execute.before']({tool:'bash',sessionID},{args:{command}});
  const play=(steps,output)=>hook['tool.execute.after']({tool:'ga_play_game',sessionID:'a',args:{steps}},{content:[{type:'text',text:output}]});
  await run();await run('b');await run('a','ls game');
  await assert.rejects(run(),/Browser checkpoint/);
  await play([0],'{"inputEvidence":{}}');
  await play([{key:'A'}],'error');
  await assert.rejects(run(),/Browser checkpoint/);
  await play([{key:'A'}],'{"inputEvidence":{}}');
  await run();await run();await assert.rejects(run(),/Browser checkpoint/);
});

function levelRoute(...levels){
  const steps=[],states=[];
  const record=(level,outcome)=>states.push({state:JSON.stringify({level,outcome})});
  for(const [level,actions] of levels.entries()){
    if(level)steps.push('#next');
    record(level,'playing');
    actions.forEach((action,i)=>{
      steps.push(action);
      record(level,i===actions.length-1?'won':'playing');
    });
  }
  return {steps,states};
}

test('whole input blocks differ from shared openings and complete cross-level repeats',()=>{
  const a={key:'a'},b={point:[5,9]};
  const sample=levelRoute([a,b],[a,b,a,b],[a,b,'#c'],[a,b,'#d'],[a,b]);
  const e=inputEvidence(sample);
  assert.deepEqual(e.winningPatterns,[{level:1,period:2,repeats:2},{level:4,fromLevel:0,count:2}]);
  assert.deepEqual(e.progress.repeatedSolutions,[]);
  assert.deepEqual(e.warnings,[]);
  const design=designCheck();
  const result=design.observe('a','desktop','v1',[e]);
  assert.match(result.next.join(' '),/Level IDs 0 and 4/);
  assert.equal(design.observe('a','mobile','v1',[]).winningPatterns,undefined);
  design.observe('a','desktop','v1',[e]);
  assert.equal(design.observe('a','desktop','v2',[]).winningPatterns,undefined);
  for(const steps of [[a,a],[a,b,a,b,a],[a,b,{...a,hold:300},b],[a,b,{hover:[2,3]},a,b]])
    assert.equal(inputEvidence(levelRoute(steps)).winningPatterns,undefined);
});

test('count only discrete controls, and only on clean routes with an explicit clear',()=>{
  const sample=levelRoute(['#a',{click:'#b'},15,{selector:'#a',capture:true},{capture:true},'#b',{wait:50}]);
  assert.deepEqual(inputEvidence(sample).winningPatterns,[{level:0,period:2,repeats:2}]);
  assert.equal(inputEvidence(sample,false).winningPatterns,undefined);
  for(const patch of [{blocked:[{}]},{errors:['timeout']},{states:sample.states.slice(1)}])
    assert.equal(inputEvidence({...sample,...patch}).winningPatterns,undefined);
  for(const patch of [{observed:false},{stateTruncated:true},{state:'{'},{state:'{}'},
    {state:'{"level":0,"outcome":"lost"}'},{state:'{"level":0,"win":false,"outcome":"won"}'}]){
    const states=sample.states.map((s,i)=>i===1?{...s,...patch}:s);
    assert.equal(inputEvidence({...sample,states}).winningPatterns,undefined);
  }
  for(const end of [{win:true,busy:true},{outcome:'playing'},{outcome:'lost',win:true}]){
    const states=[...sample.states.slice(0,-1),{state:JSON.stringify({level:0,...end})}];
    assert.equal(inputEvidence({...sample,states}).winningPatterns,undefined);
  }
});

test('a retry, an already solved start and an unobserved level change do not prove reuse',()=>{
  for(const [index,change] of [[0,{outcome:'won'}],[2,{outcome:'playing'}],[2,{outcome:'lost'}]]){
    const sample=levelRoute(['#a','#b'],['#a','#b']);
    sample.states[index].state=JSON.stringify({level:0,...change});
    assert.equal(inputEvidence(sample).winningPatterns,undefined);
  }
  const retry=levelRoute(['#a','#b'],['#a','#b']);
  for(const s of retry.states)s.state=JSON.stringify({...JSON.parse(s.state),level:0});
  assert.equal(inputEvidence(retry).winningPatterns,undefined);
});
