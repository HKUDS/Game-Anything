// Trusted local Godot projects. The first project supplies the fully baked control.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {engineInventory} from '../lib/doctor-engines.mjs';

const godot = engineInventory({godotOnly:true}).godot.bin;
const probe = fileURLToPath(new URL('production/corridor.gd',import.meta.url));
const roots = process.argv.slice(2).map(dir=>path.resolve(dir));
assert.ok(roots.length,'Pass the project containing both bakes, then optional other streamed projects');
const cases = [{name:'full',root:roots[0]}];
const read = (root,name)=>fs.readFileSync(path.join(root,name));
for (const root of roots) {
  for (const name of ['coast.json','coast.gd','pager.gd','coast.tscn']) {
    assert.ok(read(root,name).equals(read(roots[0],name)),'Different inputs '+name);
  }
  for (const dir of ['streamed_coast','grid_base_coast','grid_coast']) {
    if(!fs.existsSync(path.join(root,dir,'sectors.json'))) continue;
    const {span,preloadDistance,grid} = JSON.parse(read(root,dir+'/sectors.json'));
    const name = (dir==='grid_base_coast'?'grid-base':grid?'grid':'span')+span+'-preload'+preloadDistance;
    assert.ok(!cases.some(c=>c.name===name));
    cases.push({name,root});
  }
}
assert.ok(cases.length>1,'Bake at least one streamed variant');
const out = fs.mkdtempSync(path.join(path.dirname(roots[0]),'band-measures-'));
console.log(out);
const rows = [];
for (let i=0;i<5;i++) {
  const order = i%2 ? [...cases].reverse() : [...cases];
  for (const {name,root} of order) {
    const r = spawnSync(godot,['--headless','--path',root,'--fixed-fps','60','--script',probe,
      '--quit-after','21500','--',name.startsWith('grid-base')?'grid-base':name.startsWith('grid')?'grid':name],{encoding:'utf8',timeout:90000});
    const log = r.stdout+r.stderr;
    fs.writeFileSync(path.join(out,name+i+'.log'),log);
    assert.equal(r.status,0,log.slice(-1200));
    assert.doesNotMatch(log,/ERROR:|instances were leaked/);
    const data = JSON.parse(log.match(/^ROUNDTRIP (.+)$/m)?.[1]||'null');
    assert.ok(data && data.airborne===0 && data.meters>535 && data.waiting_after_start===0,log.slice(-1200));
    rows.push({name,i,...data});
    fs.writeFileSync(path.join(out,'series.json'),JSON.stringify(rows,null,2));
  }
}
for(const {name} of cases) {
  const set = rows.filter(row=>row.name===name);
  const measures = ['floor_us','load_us','p95_us','p99_us','max_us','static_peak','peak','crossings'];
  console.log(name,Object.fromEntries(measures.map(key=>[key,set.map(x=>x[key]).sort((a,b)=>a-b)[2]])));
}
