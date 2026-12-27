import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {engineInventory} from '../lib/doctor-engines.mjs';
import {projectHost} from '../lib/project/index.mjs';
import {writeBundle} from '../lib/project/production/common.mjs';

const host = projectHost();
const recipe = JSON.parse(fs.readFileSync(new URL('../lib/project/production/examples/moveset.json',import.meta.url)));
const build = value=>host.invoke('gameplay','moveset',value);
const godot = engineInventory({godotOnly:true}).godot?.bin;
const read = file=>JSON.parse(fs.readFileSync(file));
const audit = round=>JSON.parse(host.invoke('economy','replay',round).files.find(f=>f.name==='audit.json').content);

test('moveset validates references, timing, determinism and reachability',()=>{
  const invalid = (fn,error)=>{
    const data = structuredClone(recipe);
    fn(data);
    assert.throws(()=>build(data),error);
  };
  invalid(r=>r.links.push(r.links[0]),/Duplicate transition/);
  invalid(r=>r.links[0].from='bogus',/Unknown transition/);
  invalid(r=>r.moves[0].cancel=[1,5],/Impossible hit/);
  invalid(r=>r.moves[1].tickRate=30,/Mixed tick/);
  invalid(r=>r.links.splice(2,1),/Unreachable move slam/);
  invalid(r=>r.openers.heavy='unknown',/Unknown opener/);
  invalid(r=>r.moves[1].cancel=[7,9],/Impossible miss/);
  assert.equal(build(recipe).buildDigest,build(structuredClone(recipe)).buildDigest);
});

test('physical presses, blocked contact, saved inputs, revised costs and ledger agree across rates',{skip:!godot},t=>{
  const base = fs.mkdtempSync(path.resolve(process.env.GA_TEST_DIR||os.tmpdir(),'ga-combo-'));
  if (!process.env.GA_TEST_DIR) t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  else console.log(base);
  const game = path.join(base,'game');
  const home = path.join(base,'home');
  fs.mkdirSync(home);
  writeBundle(game,build(recipe));
  fs.writeFileSync(path.join(game,'project.godot'),'config_version=5\n[application]\nconfig/name="Sparring"\nrun/main_scene="res://practice.tscn"\n');
  const invoke = (status,rate,script,...args)=>{
    const r = spawnSync(godot,['--headless','--path',game,'--fixed-fps',String(rate),'--quit-after','300','--script',script,'--',...args],
      {encoding:'utf8',timeout:30000,env:{...process.env,HOME:home,XDG_DATA_HOME:home,APPDATA:home}});
    const log = r.stdout+r.stderr;
    assert.equal(r.status,status,log);
    assert.doesNotMatch(log,/ERROR:|leaked/);
    return log;
  };
  let expected;
  for(const rate of [30,60,120]){
    const cues = invoke(0,rate,fileURLToPath(new URL('production/cues.gd',import.meta.url)));
    assert.match(cues,/CUES_OK/);
    assert.match(cues,/Check clip and contact marker for jab/);
    const dir = path.join(base,String(rate));
    fs.mkdirSync(dir);
    const log = invoke(0,rate,fileURLToPath(new URL('production/moveset.gd',import.meta.url)),dir);
    assert.match(log,/MOVESET_OK 8 43 54/);
    const ticks = read(path.join(dir,'ticks.json'));
    expected ??= ticks;
    assert.deepEqual(ticks,expected);
    const captured = read(path.join(dir,'replay.json'));
    const report = audit(captured);
    assert.equal(report.before.closing['Sparring/energy'],8);
    assert.deepEqual(report.before.trace.map(row=>row.time),[1,2,9,19]);
    captured.edits = [{row:4,amount:31}];
    const shortage = audit(captured).after.firstShortages[0];
    assert.equal(shortage.cell,'/ledger/3/amount');
    assert.equal(shortage.shortage,1);
  }
  const updated = structuredClone(recipe);
  updated.moves[2].cost=31;
  const candidate = path.join(base,'candidate');
  writeBundle(candidate,build(updated));
  const compare = (status,table,name)=>invoke(status,60,'compare.gd',path.join(base,'60'),path.join(table,'move.json'),path.join(base,name));
  assert.match(compare(0,game,'control'),/54 ticks, 0 changed/);
  assert.match(compare(0,candidate,'proposal'),/54 ticks, 37 changed/);
  const stronger = structuredClone(recipe);
  stronger.moves[2].damage++;
  const alternate = path.join(base,'stronger');
  writeBundle(alternate,build(stronger));
  assert.match(compare(0,alternate,'damage'),/54 ticks, 1 changed/);
  assert.deepEqual(read(path.join(base,'damage/comparison.json')).changedTicks,[27]);
  fs.writeFileSync(path.join(alternate,'move.json'),'{"moves":[{}]}');
  assert.match(compare(4,alternate,'invalid'),/validated gameplay movesets/);
  const report = read(path.join(base,'proposal/comparison.json'));
  assert.equal(report.before.damage,57);
  assert.equal(report.after.damage,25);
  assert.deepEqual(report.after.refusals,[{tick:17,move:'slam',missing:1}]);
  const after = audit(read(path.join(base,'proposal/candidate-replay.json')));
  assert.equal(after.before.closing['Sparring/energy'],30);
  assert.equal(after.capture.origin,'simulation');
  assert.match(compare(4,candidate,'proposal'),/fresh report/);
  const ledger = path.join(base,'60/replay.json');
  const data = read(ledger);
  data.ledger[2].amount++;
  fs.writeFileSync(ledger,JSON.stringify(data));
  assert.match(compare(4,game,'tampered'),/ledger mismatch/);
  expected[7].energy++;
  fs.writeFileSync(path.join(base,'60/ticks.json'),JSON.stringify(expected));
  assert.match(compare(4,game,'tampered-tick'),/diverged at tick 7/);
});
