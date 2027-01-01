import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,realpathSync,writeFileSync,readFileSync,rmSync,existsSync,symlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {installKit} from '../lib/creation/kit.mjs';
import {installStage} from '../lib/creation/stage.mjs';
import {step,opening,validate} from '../lib/creation/stage/rules.mjs';
import {createPlayObserver} from '../lib/creation/play-host.mjs';
import {creationTools} from '../../../scripts/creation-tools.mjs';
import {designReading} from '../lib/creation/design-reading.mjs';

const scene=JSON.parse(readFileSync(new URL('../lib/creation/CODE-ART.md',import.meta.url),'utf8').split('```json')[1].split('```')[0]);
function project(t){
  const dir=mkdtempSync(join(tmpdir(),'ga-paint-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test('configuration is inert and linked, edited and already occupied destinations are preserved',t=>{
  const root=project(t);
  assert.throws(()=>installStage(root,{...scene,hero:'../fox'}),/hero/);
  assert.throws(()=>installStage(root,{...scene,world:'unknown'}),/world/);
  assert.throws(()=>validate({...scene,levels:[{...scene.levels[0],items:[]}]}),/items/);
  assert.equal(existsSync(join(root,'game')),false);
  const other=project(t);
  symlinkSync(other,join(root,'game'),'junction');
  assert.throws(()=>installStage(root,scene),/real directory/);
  const title='</script><script>throw Error(1)</script>';
  installStage(other,{...scene,title});
  assert.ok(!readFileSync(join(other,'game/index.html'),'utf8').includes(title));
  assert.throws(()=>installStage(other,scene),/Preserving/);
  writeFileSync(join(other,'game/part-code2anything/paint.mjs'),'new brush');
  assert.throws(()=>installStage(other),/Preserving/);
});
test('turn cost, order, prerequisites, recovery and misses are rule changes',()=>{
  const s=validate({...scene,mode:'sequence',levels:[{...scene.levels[0],order:[1,2,1]}]});
  const run=ids=>ids.reduce((a,i)=>step(s,a,i),opening(s));
  assert.equal(run([1,2,1]).outcome,'won');
  assert.equal(run([1,1,2]).outcome,'lost');
  assert.equal(run([0,1]).reason,'overdrawn');
  const catchGame={...s,mode:'catch'};
  assert.equal(step(catchGame,opening(s),-1).turn,1);
  const limited=structuredClone(s);
  limited.levels[0].items[1].needs=1;
  const first=opening(limited);
  assert.equal(step(limited,first,1),first);
});
test('native host discovers and builds offline art. CLI installs a playable manifest and replayable entry',async t=>{
  const root=project(t),host=creationTools(root);
  const art=JSON.parse(designReading({genre:'logic-puzzle'}).content[0].text).art;
  assert.match(art.direction,/silhouette/i);
  const listed=await host.call('find_parts',{query:art.id});
  assert.equal(JSON.parse(listed.content[0].text).items[0].id,art.id);
  const result=await host.call('use_part',{id:art.id,scene});
  assert.ok(!result.isError,result.content[0].text);
  const data=JSON.parse(result.content[0].text);
  assert.ok(data.files.every(f=>/\.(mjs|html|json)$|LICENSE$/.test(f)));
  const cli=project(t);
  writeFileSync(join(cli,'ga.json'),'{}');
  const kit=installKit(cli,art.id,{...scene,hero:'robot',style:'frost',world:'forest'});
  assert.equal(JSON.parse(readFileSync(join(cli,'ga.json'))).entry,kit.playable);
  const observer=createPlayObserver();
  t.after(()=>observer.close());
  for(const [ws,device] of [[root,'desktop'],[cli,'phone']]){
    const {observations:o}=await observer.observe(ws,{entry:data.playable,device,
      steps:['#choice-0','#choice-1','#reset','#choice-1','#choice-2','#choice-1']});
    assert.deepEqual(o.errors,[]);
    assert.ok(!o.blocked?.length);
    assert.deepEqual(o.states.map(s=>JSON.parse(s.state).outcome),['playing','playing','lost','playing','playing','playing','won']);
  }
});

test('Three.js reading points to a runnable core-only example with a real retry',async t=>{
  const root=project(t);
  const {art}=JSON.parse(designReading({genre:'racing',specialty:'threejs'}).content[0].text);
  assert.equal(art.id,'three');
  assert.equal(art.source,'.agents/skills/ga-threejs/references/first-choice.mjs');
  const sketch=readFileSync(new URL('../../../integrations/skills/ga-threejs/references/first-choice.mjs',import.meta.url),'utf8');
  assert.equal(art.example,sketch);
  const local=await creationTools(realpathSync(root)).call(art.tool,{...art.args,sketch});
  assert.ok(!local.isError,local.content[0].text);
  const observer=createPlayObserver();
  t.after(()=>observer.close());
  const {observations:o}=await observer.observe(root,{entry:JSON.parse(local.content[0].text).study.entry,
    steps:[{key:'ArrowRight'},{key:'Space'},{key:'ArrowRight'},{point:[510,410]}]});
  assert.deepEqual(o.errors,[]);
  assert.equal(o.blocked,undefined);
  const states=o.states.map(s=>JSON.parse(s.state));
  assert.deepEqual(states.map(s=>s.outcome),['playing','won','playing','lost','playing']);
  assert.deepEqual(states.map(s=>s.level),[1,1,2,2,2]);
  assert.equal(states.at(-2).moves,2);
  assert.equal(states.at(-1).moves,2);
});

test('the painter receipt alone teaches a runnable pointer interaction without writing a game',async t=>{
  const root=project(t),host=creationTools(root);
  const receipt=JSON.parse((await host.call('use_part',{id:'code2anything'})).content[0].text);
  const entry='game/index.html';
  assert.equal(existsSync(join(root,entry)),false);
  writeFileSync(join(root,entry),receipt.integration);
  const observer=createPlayObserver();
  t.after(()=>observer.close());
  const {observations:o}=await observer.observe(root,{entry,profile:true,steps:[{point:[680,460]},350]});
  assert.deepEqual(o.errors,[]);
  assert.ok(!o.blocked?.length);
  assert.ok(o.states[1].response.triggers>0);
});
