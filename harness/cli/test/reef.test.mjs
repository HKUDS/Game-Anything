import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {projectHost} from '../lib/project/index.mjs';
import {writeBundle} from '../lib/project/production/common.mjs';
import {engineInventory} from '../lib/doctor-engines.mjs';

const godot=engineInventory({godotOnly:true}).godot?.bin;
const sample=name=>JSON.parse(fs.readFileSync(new URL('../lib/project/production/examples/'+name+'.json',import.meta.url)));
test('rebaked stack geometry, blocked turns and hull tree proxies survive Godot reload',{skip:!godot},t=>{
  const base=fs.mkdtempSync(path.join(process.env.GA_TEST_DIR||os.tmpdir(),'ga-reef-'));
  if(!process.env.GA_TEST_DIR)t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  else console.log(base);
  fs.writeFileSync(path.join(base,'project.godot'),'config_version=5\n');
  const host=projectHost();
  const make=(dir,operation,input)=>writeBundle(path.join(base,dir),host.invoke('world',operation,input));
  const chart=sample('archipelago');
  const sharedRuntime='res://atlas';
  make('atlas','archipelago',{...chart,regions:chart.regions.slice(0,2)});
  make('harbour','coast',{...sample('coast'),sharedRuntime});
  const landscape={...sample('landscape'),sharedRuntime,reef:sample('reef').reef,
    stackCollision:{layer:4,depth:4,freeboard:2},treeProxy:'branch',treeTransition:5,
    canopy:{branches:4,droop:0.49,irregularity:0.9}};
  make('highland','landscape',landscape);
  function run(status,file,...args){
    const r=spawnSync(godot,['--headless','--path',base,'--fixed-fps','60','--script',file,
      '--quit-after','600','--',...args],{encoding:'utf8',timeout:60000});
    const log=r.stdout+r.stderr;
    assert.equal(r.status,status,log.slice(-1300));
    assert.doesNotMatch(log,/ERROR:|leaked/);
    return log;
  }
  for(const district of ['harbour','highland'])
    assert.match(run(0,district+'/bake_coast.gd','--grid-batch','16','28'),/COAST_GRID/);
  const {canopy}=JSON.parse(fs.readFileSync(path.join(base,'highland/batched_coast/sectors.json')));
  assert.ok(canopy.hull>0 && canopy.branched>0 && canopy.proxyTriangles<canopy.nearTriangles);
  const script=fileURLToPath(new URL('production/reef.gd',import.meta.url));
  assert.match(run(0,script,'Highland'),/REEF_OK 3042 triangles 10 stacks/);
  const channel=(code,...args)=>JSON.parse(run(code,'atlas/survey_channel.gd','Highland','--route',...args)
    .match(/^CHANNEL_SURVEY (.+)$/m)[1]);
  const result=channel(0,'Approach');
  assert.ok(result.clear && result.turns===1 && result.legs.length===2 && result.travel_m>97);
  assert.match(channel(4,'Missing').error,/Unknown reef/);
  fs.writeFileSync(path.join(base,'long.tres'),'[gd_resource type="ConvexPolygonShape3D" format=3]\n[resource]\npoints = PackedVector3Array(-1,0,1, 1,0,1, 0,0,-12, 0,1,0)\n');
  assert.match(channel(4,'Approach','--hull','res://long.tres').error,/halfWidth/);
  make('dense','landscape',{...landscape,proxyBudget:canopy.proxyTriangles-1});
  assert.match(run(8,'dense/bake_coast.gd','--grid-batch','16','28'),/PROXY_BUDGET_EXCEEDED/);
});
