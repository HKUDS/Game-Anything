import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,readFileSync,writeFileSync,symlinkSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {creationTools} from '../../../scripts/creation-tools.mjs';
import {readChapterPlan,createPlayObserver,savePlayedCopy} from '../lib/creation/play-host.mjs';
import {refinePlan,artChoices} from '../lib/creation/refine-game.mjs';

async function setup(t){
  const ws=realpathSync(mkdtempSync(join(tmpdir(),'ga-refine-')));
  t.after(()=>rmSync(ws,{force:true,recursive:true}));
  const host=creationTools(ws),file=join(ws,'game/sketch.mjs');
  const game={subject:'纸鸢',mode:'route',craft:'carved',shape:{head:1.2,width:.9}};
  const generated=await host.call('use_part',{id:'three',game});
  assert.ok(!generated.isError);
  return {ws,host,file,source:readFileSync(file,'utf8')};
}

test('small art options cover physical designs and never change the game by themselves',()=>{
  for(const plan of [{mode:'timing',scenery:'lagoon',loft:{bend:.2}},{mode:'switch',body:'none'},{mode:'queue',cargo:'basket'},{mode:'route',scenery:'ridge'}]){
    const copy=structuredClone(plan);
    const list=artChoices(plan);
    assert.deepEqual(plan,copy);
    assert.ok(list.length>=2);
    for(const item of list){
      assert.ok(item.when);
      assert.equal(item.change.mode,undefined);
      if(plan.body==='none')assert.notEqual(item.change.framing,'portrait');
      if(plan.mode!=='queue')assert.equal(item.change.cargo,undefined);
    }
  }
});

test('refine merges only changed design data, retains code and rejects overwrite hazards',async t=>{
  const {ws,host,file,source}=await setup(t);
  const tail='\n// custom hook\n';
  writeFileSync(file,source+tail);
  for(const patch of [{},{other:1},{shape:{head:-1}},{mode:'switch'}]){
    await assert.rejects(refinePlan(ws,patch));
    assert.equal(readFileSync(file,'utf8'),source+tail);
  }
  assert.equal((await host.call('use_part',{id:'three',refine:{light:'night'},game:{}})).isError,true);
  await refinePlan(ws,{shape:{head:1.1},craft:'inlaid'});
  const {shape,craft}=await readChapterPlan(ws);
  assert.deepEqual(shape,{head:1.1,width:.9});
  assert.equal(craft,'inlaid');
  assert.ok(readFileSync(file,'utf8').endsWith(tail));
  writeFileSync(file,'// custom entry\n'+source);
  await assert.rejects(refinePlan(ws,{craft:'plain'}),/Preserved/);
  const other=join(ws,'other.mjs');
  writeFileSync(other,source);rmSync(file);symlinkSync(other,file);
  await assert.rejects(refinePlan(ws,{craft:'plain'}));
  assert.equal(readFileSync(other,'utf8'),source);
});

test('CLI and use_part refine the same generated game and replay real post-edit controls',async t=>{
  const {ws,host}=await setup(t);
  const cli=fileURLToPath(new URL('../ga.mjs',import.meta.url));
  const run=JSON.parse(execFileSync(process.execPath,[cli,'refine-game','{"framing":"portrait"}'],{cwd:ws,encoding:'utf8'}));
  assert.equal(run.verified,true);
  assert.equal(run.desktop.recovery,true);
  assert.deepEqual(run.files.desktop.moments.map(m=>m.outcome),['playing','lost','playing']);
  assert.equal(run.files.desktop.moments[2].event,'reset');
  assert.equal(run.files.phone.moments[0].level,2);
  assert.equal(run.art.framing,'portrait');
  assert.ok(run.playedCopy.entry.startsWith('.ga-play-'));
  const backup=join(ws,run.playedCopy.entry,'../sketch.mjs');
  const tested=readFileSync(backup);
  assert.deepEqual(tested,readFileSync(join(ws,'game/sketch.mjs')));
  const traces=['desktop','phone'].map(device=>JSON.parse(readFileSync(join(run.files[device].dir,'trace.json'))));
  assert.equal(savePlayedCopy(ws,traces[0],{...traces[1],build:'different'}),undefined);
  assert.equal(savePlayedCopy(ws,{...traces[0],assets:[['../private.mjs','x']]},traces[1]),undefined);
  assert.equal(run.chapters.complete,true);
  assert.equal((await readChapterPlan(ws)).framing,'portrait');
  const obs=createPlayObserver();t.after(()=>obs.close());
  const native=await host.call('use_part',{id:'three',refine:{framing:'tableau',craft:'inlaid'}},obs);
  const summary=JSON.parse(native.content[0].text);
  assert.equal(summary.verified,true);
  assert.equal(native.content.filter(x=>x.type==='image').length,4);
  assert.equal((await readChapterPlan(ws)).framing,'tableau');
  assert.equal(savePlayedCopy(ws,...traces),undefined);
  assert.deepEqual(readFileSync(backup),tested);
});

test('brief CLI shows a real four-frame review and a six-frame post-edit playthrough',async t=>{
  const cwd=realpathSync(mkdtempSync(join(tmpdir(),'ga-summary-')));
  t.after(()=>rmSync(cwd,{force:true,recursive:true}));
  const cli=fileURLToPath(new URL('../ga.mjs',import.meta.url));
  for(const [cmd,change,width]of [
    ['build-game',{subject:'风帆',mode:'timing',layout:'duet',body:'glider',token:'mote',loft:{glow:.9},light:'night'},1236],
    ['refine-game',{loft:{pattern:'spots',width:3.8},relief:'gorge',scenery:'lagoon'},1426]
  ]){
    const result=JSON.parse(execFileSync(process.execPath,[cli,cmd,JSON.stringify(change),'--brief'],{cwd,encoding:'utf8'}));
    assert.ok(result.enteredSecond||result.verified);
    assert.equal(result.traces.length,2);
    const {default:sharp}=await import('sharp');
    const image=await sharp(result.review.path).metadata();
    assert.equal(image.format,'jpeg');assert.equal(image.width,width);assert.equal(image.height,812);
  }
});

test('build-game --chapters runs desktop recovery and three phone chapters without an edit',async t=>{
  const cwd=realpathSync(mkdtempSync(join(tmpdir(),'ga-chapters-')));
  t.after(()=>rmSync(cwd,{force:true,recursive:true}));
  const cli=fileURLToPath(new URL('../ga.mjs',import.meta.url));
  const design={subject:'风车灯阵',mode:'switch',body:'none',scenery:'canopy',layout:'orbit',token:'flame'};
  const result=JSON.parse(execFileSync(process.execPath,[cli,'build-game',JSON.stringify(design),'--chapters','--brief'],{cwd,encoding:'utf8'}));
  assert.equal(result.verified,true);
  assert.equal(result.desktop.recovery,true);
  assert.deepEqual(result.chapters.wins.map(w=>w.level),[1,2,3]);
  assert.deepEqual(result.changed,[]);
  assert.equal(result.traces.length,2);
  assert.ok(result.refineOptions.length>0);
  assert.ok(result.playedCopy.entry);
  const {default:sharp}=await import('sharp');
  assert.equal((await sharp(result.review.path).metadata()).width,1426);
});
