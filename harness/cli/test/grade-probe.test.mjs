import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {gradeProbe} from '../lib/experience/grade-probe.mjs';

function fixture(t,{words=['tree','leaf'],navigation='',terminal='Quiz complete',resource=false}={}) {
  const root=mkdtempSync(path.join(tmpdir(),'ga-grade-scope-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(path.join(root,'game'));
  const manifest={id:'probe',version:'1.0.0',entry:'game/index.html'};
  writeFileSync(path.join(root,'ga.json'),JSON.stringify(manifest));
  writeFileSync(path.join(root,manifest.entry),`<!doctype html><meta charset="utf-8">
    ${navigation}<main id="stage">${resource?'<output id="stock">Stock 4</output>':''}<span id="life">❤❤❤</span>
    <div draggable="true" id="word">${words[0]}</div>
    <button onclick="index===0?miss():advance()">First ending</button><button onclick="index===0?advance():miss()">Second ending</button>
    <div role="status" id="hint"></div></main><script>
      const words=${JSON.stringify(words)};let index=0;
      function miss(){hint.innerText='Try the other ending';life.innerText=life.innerText.slice(1)}
      function advance(){${resource?"stock.innerText='Stock '+(4-index-1);":''}hint.innerText='✓';setTimeout(()=>{
        index++;if(index===words.length){
          stage.innerHTML='<h1>${terminal}</h1><button>Play again</button>';
        }else{word.innerText=words[index];hint.innerText=''}
      },1000)}
    </script>`);
  return [root,manifest,'desktop'];
}

test('a completed short linear quiz has complete route evidence',async t=>{
  const result=await gradeProbe(...fixture(t));
  assert.equal(result.status,'quiz-only');
  assert.equal(result.scope,'complete');
  assert.match(result.reason,/linear route/);
  assert.ok(result.evidence.length>2);
});

test('two words from a longer first stage are a sample',async t=>{
  const result=await gradeProbe(...fixture(t,{words:['tree','leaf','bus','apple']}));
  assert.equal(result.status,'quiz-only');
  assert.equal(result.scope,'sample');
  assert.match(result.reason,/not assessed/);
});

test('finishing one stage with other stage navigation remains a sample',async t=>{
  const result=await gradeProbe(...fixture(t,{navigation:'<nav><button>Stage 2 · Drag cargo</button></nav>'}));
  assert.equal(result.status,'quiz-only');
  assert.equal(result.scope,'sample');
});

test('a restart button without a completion screen cannot establish complete coverage',async t=>{
  const result=await gradeProbe(...fixture(t,{terminal:'Choose your next job'}));
  assert.equal(result.status,'unknown');
  assert.notEqual(result.scope,'complete');
});

test('observed changes outside word grading prevent a complete-only-grading conclusion',async t=>{
  const result=await gradeProbe(...fixture(t,{resource:true}));
  assert.equal(result.status,'quiz-only');
  assert.equal(result.scope,'sample');
});
