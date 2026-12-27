import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,rmSync,readFileSync,writeFileSync,readdirSync,realpathSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {creationTurn} from '../lib/creation/controller.mjs';
import {priorDecision,compareOpening} from '../lib/creation/history.mjs';
import {getCreationContext} from '../lib/flow/index.mjs';
import {loadReuseCatalog} from '../lib/reuse.mjs';

const cli=fileURLToPath(new URL('../ga.mjs',import.meta.url));
const catalog=await loadReuseCatalog(fileURLToPath(new URL('../../reuse/index.json',import.meta.url)));
function workspace(t) {
  const dir=realpathSync(mkdtempSync(path.join(tmpdir(),'ga-creation-')));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const env={...process.env,GA_LESSON_WORKSPACE:dir,GA_REUSE_CATALOG:catalog.location};
  for(const key of ['GA_DEADLINE_MS','GA_LESSONS_DISABLED','GAMEHUB_ROOT']) delete env[key];
  const ga=(...args)=>JSON.parse(execFileSync(process.execPath,[cli,...args,'--offline','--json'],
    {cwd:dir,env,encoding:'utf8',timeout:90000}));
  function start(name,request) {
    const s=ga('start',name,request,'--mode','guided','--discover');
    const project=path.join(dir,name);
    const file=path.join(project,'requirements.json');
    const r=JSON.parse(readFileSync(file));
    r.frozen=true;
    r.requirements=[{id:'R1',source:'user',text:r.userWords,quote:r.userWords,check:{kind:'play'}}];
    writeFileSync(file,JSON.stringify(r));
    return {project,option:s.loop.supply.options[0]};
  }
  return {dir,env,ga,start};
}

test('formal gates, failed inputs and deadline outrank supply or comparison',()=>{
  const status={current:{id:'verify',steps:['formal']},lang:'en'};
  const turn=()=>creationTurn(status,{play:'failed'});
  assert.equal(turn().phase,'repair');
  status.budget={phase:'finalize'};assert.equal(turn().phase,'finalize');
  status.budget.phase='expired';assert.equal(turn().phase,'stop');
  status.delivery={};assert.equal(turn().phase,'done');
});

test('real CLI wires a mobile choice, compares individual inputs, reuses a forecast and preserves edits',async t=>{
  const {dir,env,ga,start}=workspace(t);
  const a=start('wharf','手机上在三个容器之间转移货物，调度排队的车辆。');
  assert.equal(a.option.kind,'composition');
  const first=ga('reuse','wharf','--start',a.option.id);
  assert.equal(first.scene.forecast,false);
  assert.deepEqual(JSON.parse(readFileSync(path.join(a.project,'ga.json'))).platforms,['phone']);
  const next=ga('next','wharf','--feedback');
  assert.equal(next.learning.result,'PASS');
  const row=next.loop.evidence.comparison;
  assert.equal(row.status,'compared',row.reason);
  assert.equal(row.quality,'unverified');
  assert.equal(next.loop.turn.gate,'verify');
  assert.equal(next.delivery,undefined);
  assert.deepEqual(row.credits.map(c=>c.actions.length),[2,1]);
  assert.deepEqual(row.results.map(x=>x.next.length),[0,3]);
  assert.equal(row.results[0].effects[1].without.length,3);
  assert.deepEqual(ga('reuse','wharf','--feedback').openingComparison,row);
  const b=start('station','在三个容器之间转移原料，同时调度排队的补给车。');
  assert.equal(b.option.prior.build,row.build);
  assert.equal(priorDecision(a.project,b.option.sources,env),undefined);
  assert.equal(priorDecision(b.project,b.option.sources,{...env,GA_LESSONS_DISABLED:'1'}),undefined);
  const other=structuredClone(b.option.sources);other[0].source.revision='f'.repeat(64);
  assert.equal(priorDecision(b.project,other,env),undefined);
  const before=readdirSync(dir,{recursive:true}).sort();
  const host=await getCreationContext(b.project,{catalog,env,discover:true});
  assert.deepEqual(host.loop.supply.options[0].prior,b.option.prior);
  assert.deepEqual(readdirSync(dir,{recursive:true}).sort(),before);
  const second=ga('reuse','station','--start',b.option.id);
  assert.equal(second.scene.forecast,true);
  const html=path.join(b.project,'game/index.html');
  const edit=readFileSync(html,'utf8').replace('<h1>', '<i>Custom</i><h1>');
  writeFileSync(html,edit);
  assert.equal(ga('reuse','station','--start',b.option.id).scene.status,'preserved');
  assert.equal(readFileSync(html,'utf8'),edit);
  const result=ga('next','station','--feedback').loop.evidence.comparison;
  assert.equal(result.status,'compared',result.reason);
  assert.deepEqual(result.credits,row.credits);
  writeFileSync(html,edit+'\n');
  assert.equal(await compareOpening(b.project,env),undefined);
  assert.equal(ga('reuse','station','--feedback').openingComparison,undefined);
});

test('linked decision storage cannot read or write a neighbouring workspace',async t=>{
  const {dir,env,start}=workspace(t);
  const a=start('test','调度排队的货车');
  mkdirSync(path.join(dir,'.ga-workspace'),{recursive:true});
  symlinkSync(a.project,path.join(dir,'.ga-workspace/decisions'));
  assert.equal(await compareOpening(a.project,env,true),undefined);
  assert.equal(priorDecision(a.project,a.option.sources,env),undefined);
});

test('the unmodified brief reaches the host without discovery, play, assets or a preselected opening',async t=>{
  const {dir,env,ga}=workspace(t);
  for(const mode of ['native','guided','auto']) {
    const brief='做一个 3D 便利店，避免纯 ABCD 选择题。拖进通道，打包，贴标签。';
    const start=ga('start',mode,brief,'--mode',mode,'--again');
    const root=path.join(dir,mode);
    let calls=0;
    const host=await getCreationContext(root,{env,loadCatalog:()=>{calls++;throw Error('unexpected lookup')}});
    assert.equal(calls,0);
    for(const result of [start,host,ga('next',mode,'--all')]) {
      assert.equal(result.request,brief);
      assert.equal(result.loop.turn.phase,'design');
      assert.deepEqual(result.loop.supply,{options:[],games:[]});
      assert.equal(result.loop.evolution,undefined);
      assert.match(result.loop.tools.gameHub,/--media --json/);
      assert.match(result.loop.tools.skills,/ga-game-design/);
      assert.match(result.loop.tools.playtest,/--try JSON/);
      for(const key of ['agx','discovery','gameplayIntent','learning','selfPlay','studies']) assert.equal(result[key],undefined,key);
    }
    assert.equal(readdirSync(root).includes('game'),false);
    assert.equal(JSON.parse(readFileSync(path.join(root,'requirements.json'))).frozen,false);
    assert.ok(ga('next',mode,'--parts').some(part=>part.id==='traffic-queues'));
    const choices=ga('next',mode,'--openings');
    assert.ok(choices.some(row=>row.id==='garden-transfer-to-traffic-queues'));
    assert.equal(ga('next',mode,'--media').state,'offline');
  }
});

test('a host can request a specific rule despite unrelated negative phrasing, without replay',t=>{
  const {ga}=workspace(t);
  const s=ga('start','shop','避免纯选择题，做一家便利店。','--opening','traffic-queues');
  assert.equal(s.loop.installed.id,'traffic-queues');
  assert.equal(s.loop.installed.comparison,undefined);
  assert.equal(s.loop.installed.trial,undefined);
  assert.equal(ga('next','shop').learning,undefined);
});
