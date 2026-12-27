import test from 'node:test';
import assert from 'node:assert/strict';
import {replayBook} from '../lib/creation/replay.mjs';
const sample=(steps,text='a')=>({entry:'g.html',device:'desktop',steps,states:['start',text].map((text,i)=>({text,step:i-1})),jpeg:null,errors:[],build:text});
test('session history compares current observations without assuming a successful action',()=>{
 const book=replayBook(2);
 const a=book.record(sample([{key:'a',capture:true}]));
 assert.equal(a.runId,1);
 assert.deepEqual(book.resolve({replay:1}),{entry:'g.html',device:'desktop',steps:a.steps,frame:true});
 assert.deepEqual(book.resolve({replay:1,entry:'g.html',device:'desktop',steps:[]}).steps,[]);
 assert.throws(()=>book.resolve({replay:1,device:'phone'}));
 assert.throws(()=>book.resolve({replay:1,entry:'x.html'}));
 assert.throws(()=>book.resolve({replay:1,reference:'garden'}));
 const b=book.record(sample([{key:'a'}],'b'));
 assert.deepEqual(b.comparison.changed,[{step:0,fields:['text']}]);
 assert.equal(b.comparison.loadedFilesChanged,true);
 assert.equal(b.comparison.sameInputs,true);
 assert.equal(b.comparison.repeated,true);
 assert.equal(b.comparison.buildChanged,true);
 assert.deepEqual(b.comparison.completed,{before:true,after:true});
 assert.deepEqual(b.replayRequest,{entry:'g.html',replay:2,frame:true});
 const c=book.record({...sample(a.steps),states:[]},1);
 assert.deepEqual(c.comparison.missing,[-1,0]);
 assert.equal(c.comparison.against,1);
 assert.equal(c.comparison.sameInputs,true);
 assert.equal(c.comparison.repeated,false);
 assert.deepEqual(c.comparison.completed,{before:true,after:false});
 assert.throws(()=>book.resolve({replay:1}));
 assert.equal(book.record({...sample([]),device:'phone'}).comparison,undefined);
});

import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';

test('stdio replay runs the same real action against edited files', {timeout:60000}, async t=>{
 const ws=mkdtempSync(path.join(tmpdir(),'ga-replay-'));
 const host=new URL('../lib/creation/play-host.mjs',import.meta.url).href;
 const proc=spawn(process.execPath,['--input-type=module','-e',`import {servePlayHost} from ${JSON.stringify(host)};await servePlayHost()`],{cwd:ws});
 t.after(()=>{proc.stdin.end();proc.kill();rmSync(ws,{recursive:true,force:true});});
 const lines=createInterface({input:proc.stdout})[Symbol.asyncIterator]();
 async function request(id,args){
   proc.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'tools/call',id,params:{name:'play_game',arguments:args}})+'\n');
   const message=JSON.parse((await lines.next()).value);
   assert.equal(message.id,id);
   assert.ok(!message.result.isError,message.result.content[0].text);
   return JSON.parse(message.result.content[0].text);
 }
 const build=value=>writeFileSync(path.join(ws,'index.html'),`<button id="go" onclick="this.textContent='${value}'">Go</button>`);
 build('first');
 const before=await request(1,{entry:'index.html',steps:['#go']});
 build('second');
 const after=await request(2,{replay:before.runId,frame:false});
 assert.equal(after.comparison.loadedFilesChanged,true);
 assert.equal(after.comparison.repeated,true);
 assert.equal(after.comparison.buildChanged,true);
 assert.equal(after.comparison.beforeBuild,before.build);
 assert.equal(after.comparison.afterBuild,after.build);
 assert.equal(after.comparison.priorAtSplit.text,'first');
 assert.equal(after.states[1].text,'second');
 assert.deepEqual(after.steps,before.steps);
 const variant=await request(3,{replay:1,entry:'index.html',device:'desktop',steps:[10,'#go'],frame:false});
 assert.equal(variant.comparison.against,1);
 assert.equal(variant.comparison.sharedInputs,0);
 assert.equal(variant.comparison.sameInputs,false);
 assert.equal(variant.comparison.repeated,false);
 assert.equal(variant.states[1].text,'Go');
 assert.equal(variant.endpoint.step,1);
 assert.equal(variant.endpoint.text,'second');
});

// A missing picture during real elapsed waits remains a missing observation.
test('continuous waits remain explicit and an oversized session does not offer a complete replay',()=>{
 const book=replayBook();
 const a=book.record({...sample([100]),continuous:true,interCallWaits:[{start:0,end:0,ms:100}],
   states:[{step:-1,text:'start'},{step:0,text:'',observed:false}]});
 const b=book.record({...sample([100],'later'),states:[{step:-1,text:'start'},{step:0,text:'later'}]},a.runId);
 assert.deepEqual(b.comparison.missing,[0]);
 assert.equal(b.comparison.repeated,false);
 assert.deepEqual(b.comparison.changed,[]);
 const long=book.record({...sample([{key:'a'}]),replayable:false,replayReason:'Session exceeds the complete replay limit'});
 assert.equal(long.replayRequest,undefined);
 assert.throws(()=>book.resolve({replay:long.runId}),/complete replay limit/);
 const failed=book.record({...sample([{key:'a'}]),errors:['input not completed']});
 const again=book.record(sample([{key:'a'}]),failed.runId);
 assert.equal(again.comparison.sameInputs,true);
 assert.equal(again.comparison.repeated,false);
 assert.deepEqual(again.comparison.completed,{before:false,after:true});
});
