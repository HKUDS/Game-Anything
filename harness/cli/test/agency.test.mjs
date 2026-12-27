import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {observeReuse} from '../lib/reuse-observe.mjs';
import {fromReuse} from '../lib/experience/index.mjs';
import {assessAgency} from '../lib/experience/agency.mjs';

test('real UI routes separate repeated grading from resource, card and narrative choices',async t=>{
  const base=mkdtempSync(path.join(os.tmpdir(),'ga-agency-'));
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const root=path.join(base,'demo');
  mkdirSync(path.join(root,'game'),{recursive:true});
  const put=(name,data)=>writeFileSync(path.join(base,name),typeof data==='string'?data:JSON.stringify(data));
  put('demo/ga.json',{id:'demo',entry:'game/index.html',title:'Agency',version:'1.0.0',
    genre:'probe',viewport:{width:640,height:360},claims:{agents:false,knowledge:false,audio:false}});
  put('demo/game/index.html',`<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
    <button id="quiz">Quiz</button><button id="cards">Cards</button>
    <button id="story">Story</button><button id="power">Power</button>
    <p id="label">Start</p><div id="choices"><button id="a">Left</button><button id="b">Right</button></div>
    <script>
    const s={questionIndex:0,correct:0,score:0,hand:['A','B'],branch:'start',energy:5};let mode='';
    window.__GA__={version:1,state:()=>({...s})};
    const labelNode=document.querySelector('#label');
    for(const id of ['quiz','cards','story','power']) document.getElementById(id).onclick=()=>{
      mode=id; labelNode.textContent=id==='quiz'?'Question 1':id+' ready';
    };
    for(const id of ['a','b']) document.getElementById(id).onclick=()=>{
      if(mode==='quiz'){
        s.questionIndex++;s.correct++;s.score++;
        labelNode.textContent=s.questionIndex===1?'Correct! Question 2':'Correct! Finished';
      } else {
        if(mode==='cards') s.hand.splice(id==='a'?0:1,1);
        if(mode==='story') s.branch=id==='a'?'river':'forest';
        if(mode==='power') s.energy-=id==='a'?1:3;
        labelNode.textContent=mode+' '+id;
      }
    };
    </script>`);
  const cases=[{id:'quiz',steps:[{click:'#quiz',expect:'Question 1'},{click:'#a',expect:'Correct! Question 2'},
    {click:'#b',expect:'Correct! Finished'}]}];
  for(const mode of ['cards','story','power']) for(const id of ['a','b'])
    cases.push({id:mode+id,steps:[{click:'#'+mode,expect:mode+' ready'},{click:'#'+id,expect:mode+' '+id}]});
  put('ui.json',{version:1,route:'ui',cases});
  const report=await observeReuse(root,path.join(base,'ui.json'),{evidenceDir:path.join(base,'qa'),platform:'desktop',automatic:true});
  for(const row of report.cases) assert.equal(row.status,'PASS',row.failure);
  const quiz=fromReuse(report,'quiz');
  assert.equal(assessAgency(quiz,{explicitQuiz:true}).status,'requested-quiz');
  assert.equal(assessAgency(quiz).status,'quiz-only');
  assert.equal(assessAgency({...quiz,result:'FAIL'}).status,'unknown');
  const mixed=structuredClone(quiz);
  mixed.stateChanges.find(sample=>sample.phase==='step-1').state.energy--;
  assert.equal(assessAgency(mixed).status,'unknown');
  const repeated=structuredClone(quiz);
  repeated.stateChanges.find(sample=>sample.phase==='step-1').state.questionIndex=0;
  assert.equal(assessAgency(repeated).status,'unknown');
  assert.equal(assessAgency({}).status,'unknown');
  for(const mode of ['cards','story','power']) {
    const a=fromReuse(report,mode+'a'), b=fromReuse(report,mode+'b');
    assert.equal(assessAgency(a).status,'unknown');
    const result=assessAgency({...a,alternatives:[b]});
    assert.equal(result.status,'decision-observed');
    assert.ok(result.evidence.length>=2);
    for(const override of [{buildDigest:'a'.repeat(64)},{platform:'phone'},{initial:{...b.initial,state:{energy:0}}}])
      assert.equal(assessAgency({...a,alternatives:[{...b,...override}]}).status,'unknown');
  }
});

import {gradeProbe} from '../lib/experience/grade-probe.mjs';
import {exploreUI} from '../lib/experience/explore-ui.mjs';

function ui(t,html) {
  const root=mkdtempSync(path.join(os.tmpdir(),'ga-grading-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(path.join(root,'game'));
  const manifest={id:'probe',version:'1.0.0',entry:'game/index.html'};
  writeFileSync(path.join(root,manifest.entry),'<!doctype html><meta charset="utf-8">'+html);
  return [root,manifest,'desktop'];
}

test('DOM inventory fork requires changed actionable stock in addition to visible meters',async t=>{
  const args=ui(t,`<output>0</output>
    <button id="sell" onclick="end(true)">sell</button>
    <button draggable="true" onclick="sell.className='ready'">pear</button>
    <button draggable="true" onclick="end(false)">pear</button>
    <script>function end(sale) {
      document.body.innerHTML='<output>'+(sale?5:0)+'</output><button id="sell" draggable="true">'+(sale?'pear':'two pears')+'</button>';
    }</script>`);
  const observation=await exploreUI(...args);
  assert.equal(observation.result,'PASS',observation.reason);
  assert.equal(assessAgency(observation).status,'decision-observed');
  const sibling=observation.alternatives[0];
  sibling.stateChanges.at(-1).controls=observation.stateChanges.at(-1).controls;
  assert.equal(assessAgency(observation).status,'unknown');
});

test('single route observes penalties, retry and two accepted words without reading game variables',async t=>{
  const markup=`<span id="life">❤❤❤</span><div draggable="true" id="word">tree</div>
    <button onclick="miss()">first</button><button onclick="advance()">second</button>
    <div role="status" id="hint"></div><script>
      const words=['leaf','bus'];
      function miss(){hint.innerText='Try the other ending';life.innerText=life.innerText.slice(1)}
      function advance(){hint.innerText='✓';setTimeout(()=>{word.innerText=words.shift();hint.innerText=''},500)}
    </script>`;
  const args=ui(t,markup);
  assert.equal((await gradeProbe(...args,{deadline:1})).status,'unknown');
  const result=await gradeProbe(...args);
  assert.equal(result.status,'quiz-only');
  assert.ok(result.evidence.every(id=>/^[0-9a-f]{64}$/.test(id)));
  const noPenalty=ui(t,markup.replace('life.innerText.slice(1)','life.innerText'));
  assert.equal((await gradeProbe(...noPenalty)).status,'unknown');
});
