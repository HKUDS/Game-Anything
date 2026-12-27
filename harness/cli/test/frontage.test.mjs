import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {projectHost} from '../lib/project/index.mjs';
import {writeBundle} from '../lib/project/production/common.mjs';
import {engineInventory} from '../lib/doctor-engines.mjs';

const godot=engineInventory({godotOnly:true}).godot?.bin;
const sample=name=>JSON.parse(fs.readFileSync(new URL('../lib/project/production/examples/'+name+'.json',import.meta.url)));
const host=projectHost();
const run=(op,input)=>host.invoke('world',op,input);
const read=(bundle,name)=>JSON.parse(bundle.files.find(f=>f.name===name).content);
test('frontage resolves editable houses and depth-limited pads against the graded grid',()=>{
  const landscape={...sample('landscape'),reef:sample('reef').reef};
  const frontage=sample('frontage');
  const row=frontage.rows[0];
  const plan=run('frontage',{landscape,frontage});
  const result=read(plan,'landscape.json');
  assert.ok(!result.frontage && !result.stacks && result.reef);
  assert.deepEqual(result.houses.slice(0,landscape.houses.length),landscape.houses);
  const {lots}=read(plan,'frontage-report.json');
  assert.ok(lots.length>1 && lots.every(l=>l.roadGap>=row.setback));
  assert.deepEqual(lots.map(l=>l.id),result.pads.map(p=>p.id));
  assert.ok(read(plan,'grading.json').pads.every(p=>p.vertices>0 && p.peak<=row.padDepth));
  const inline=run('landscape',{...landscape,frontage});
  const rebuilt=run('landscape',result);
  assert.deepEqual(read(inline,'coast.json'),read(rebuilt,'coast.json'));
  const bad=change=>run('frontage',{landscape,frontage:{rows:[{...row,...change}]}});
  assert.throws(()=>bad({minimum:200,limit:200}),/Rejections/);
  assert.throws(()=>bad({to:4050}),/stations/);
  assert.throws(()=>bad({side:'near'}),/side/);
  assert.throws(()=>bad({padDepth:0.01}),/earthwork/);
  assert.throws(()=>run('landscape',{...result,pads:[{id:'Unknown',depth:2}]}),/Missing pad house/);
  assert.throws(()=>run('landscape',{...result,grading:{...result.grading,maxCut:0}}),/maxCut/);
  assert.throws(()=>run('landscape',{...result,pads:[{...result.pads[0],depth:0.01}]}),/Pad exceeds/);
  assert.throws(()=>run('landscape',{...result,spawn:result.houses.at(-1).at}),/protected area/);
  const pinned={...landscape,houses:[...landscape.houses,result.houses[landscape.houses.length]]};
  const replanned=read(run('frontage',{landscape:pinned,frontage}),'landscape.json');
  assert.deepEqual(replanned.houses.slice(0,pinned.houses.length),pinned.houses);
  assert.equal(replanned.houses.filter(h=>h.id===lots[0].id).length,1);
});

test('Godot reloads raised lots, verifies terrain contact and rejects stale grids',{skip:!godot},t=>{
  const root=fs.mkdtempSync(path.join(process.env.GA_TEST_DIR||os.tmpdir(),'ga-town-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.writeFileSync(path.join(root,'project.godot'),'config_version=5\n');
  const bundle=run('landscape',{...sample('landscape'),frontage:sample('frontage')});
  writeBundle(path.join(root,'town'),bundle);
  function execute(code,file,...args){
    const r=spawnSync(godot,['--headless','--path',root,'--fixed-fps','60','--script','town/'+file,
      '--quit-after','5000','--',...args],{encoding:'utf8',timeout:60000});
    const output=r.stdout+r.stderr;
    assert.equal(r.status,code,output);
    assert.doesNotMatch(output,/ERROR:|leaked/);
    return output;
  }
  assert.match(execute(0,'bake_coast.gd','--grid-batch','16','28'),/COAST_GRID/);
  const report=JSON.parse(execute(0,'survey_pads.gd').match(/^PAD_SURVEY (.+)$/m)[1]);
  assert.ok(report.passed && report.houses===read(bundle,'coast.json').pads.length);
  assert.equal(report.rays,6*report.houses);
  fs.appendFileSync(path.join(root,'town/coast.json'),'\n');
  assert.match(execute(4,'survey_pads.gd'),/Stale district/);
});
