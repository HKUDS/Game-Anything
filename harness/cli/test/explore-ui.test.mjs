import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { exploreUI } from '../lib/experience/explore-ui.mjs';
import { analyzeGameplay, compareExperience, compareStrategies } from '../lib/experience/index.mjs';

const manifest = { id:'choice', version:'1.0.0', entry:'game/index.html' };
function fixture(t, body) {
  const root = mkdtempSync(join(tmpdir(),'ga-explore-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(join(root,'game'));
  writeFileSync(join(root,manifest.entry),'<!doctype html><meta charset=utf-8>'+body);
  return root;
}

test('touch follows one legal fork and a shared continuation, retaining both terminal states', async t=>{
  const root = fixture(t,`
    <button id="illegal" onclick="throw Error()">cheat</button>
    <button disabled id="disabled">off</button>
    <button data-ga-action="sell" onclick="choose(5)">sell</button>
    <button data-ga-action="keep" onclick="choose(1)">keep</button>
    <script>
    let coins=0, status='playing';
    window.__GA__={state:()=>({coins}),status:()=>status,
      legalActions:()=> (coins ? ['finish'] : ['disabled','sell','keep']).map(id=>({id}))};
    function choose(n) {
      coins=n;
      document.body.innerHTML='<button id="finish" onclick="closeShop()">done</button>';
    }
    function closeShop(){status=coins>2?'won':'lost';document.body.innerText=status}
    </script>`);
  const a = await exploreUI(root,manifest,'phone');
  assert.equal(a.result,'PASS',a.reason);
  const b = a.alternatives[0];
  assert.equal(compareExperience(a,b,'decision').comparable,true);
  const traces = [a,b].map(o=>analyzeGameplay(o).trace);
  assert.deepEqual(traces.map(t=>t.steps.at(-1).after.status),['won','lost']);
  assert.deepEqual(traces[0].steps[0].available,['sell','keep']);
  assert.equal(compareStrategies(traces).differences.length,1);
  assert.ok(traces.every(t=>t.evidence.length===4 && !t.steps.some(s=>s.calls.length)));
  assert.equal(a.comparison.consequences[0].fields[0],'coins');
});

test('DOM only: same opening, select a tile then compare sale versus merge, no outbound requests', async t=>{
  let hits=0;
  const server=createServer((_,res)=>{hits++;res.end()});
  server.on('upgrade',(_,socket)=>{hits++;socket.destroy()});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const host='127.0.0.1:'+server.address().port;
  const root=fixture(t,`
    <img src="http://${host}/image">
    <button id=start onclick="show()">Start</button><main></main>
    <script>
      fetch('http://${host}/data').catch(()=>{});
      new WebSocket('ws://${host}/socket');
      function show(){
        document.querySelector('#start').remove();
        document.querySelector('main').innerHTML='<output>0</output><button id=sell onclick="pay(8)">customer</button><button draggable=true onclick="sell.className=\x26quot;ready\x26quot;">box</button><button draggable=true onclick="pay(0)">box</button>';
      }
      function pay(n){document.querySelector('output').textContent=n}
    </script>`);
  const a=await exploreUI(root,manifest,'desktop');
  assert.equal(a.result,'PASS',a.reason);
  assert.equal(hits,0);
  assert.equal(a.comparison.step,2);
  assert.deepEqual(a.comparison.consequences[0].fields,['meters']);
  assert.equal(a.frames.length,4);
  assert.deepEqual(a.resourceCalls,[]);
});

test('no credit for text changes, absent branches or exhausted time', async t=>{
  const root=fixture(t,`<button onclick="this.textContent='A changed'">A</button>
    <button onclick="this.textContent='B changed'">B</button><p id=msg></p>`);
  assert.match((await exploreUI(root,manifest,'desktop',{deadline:1})).reason,/budget/);
  const o=await exploreUI(root,manifest,'desktop');
  assert.equal(o.result,'NOT_RUN',o.reason);
  assert.equal(o.alternatives[0].result,'NOT_RUN');
  assert.deepEqual(o.comparison.consequences,[]);
  const single=fixture(t,'<button>Only one</button><button hidden>Hidden</button>');
  assert.match((await exploreUI(single,manifest,'desktop')).reason,/paired/);
});
