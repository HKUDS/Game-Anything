// Run against a trusted, retained coast.test.mjs project after import and bake.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {engineInventory} from '../lib/doctor-engines.mjs';

const root = path.resolve(process.argv[2]);
const out = fs.mkdtempSync(path.join(path.dirname(root),'review-'));
console.log(out);
const godot = engineInventory({godotOnly:true}).godot.bin;
const files = {source:'res://coast.tscn',baked:'res://baked_coast/district.scn'};
function run(script,options,...args) {
  const file = fileURLToPath(new URL('production/'+script+'.gd',import.meta.url));
  const result = spawnSync(godot,['--path',root,'--fixed-fps','60','--quit-after','4000',
    ...options,'--script',file,'--',...args],{timeout:45000,encoding:'utf8'});
  const log = result.stdout+result.stderr;
  assert.equal(result.status,0,log.slice(0,1200));
  assert.doesNotMatch(log,/ERROR:|instances were leaked/);
  return log;
}
const times = {source:[],baked:[]};
for (let i=0;i<5;i++) {
  for(const mode of i%2?['baked','source']:['source','baked']) {
    const log = run('coast_probe',['--headless'],files[mode]);
    fs.writeFileSync(path.join(out,mode+i+'.log'),log);
    assert.match(log,/COAST_OK/);
    times[mode].push(Number(log.match(/LOAD_US .*? (\d+)/)[1]));
  }
}
fs.writeFileSync(path.join(out,'load_us.json'),JSON.stringify(times));
for (const [mode,values] of Object.entries(times)) console.log(mode,'median µs',values.sort((a,b)=>a-b)[2]);
for (const shot of ['panorama','street']) {
  const captures = [];
  for(const [mode,file] of Object.entries(files)) {
    const output = path.join(out,mode+'-'+shot+'.png');
    run('coast_view',['--resolution','1280x720'],file,output,shot);
    captures.push(fs.readFileSync(output));
  }
  console.log(shot,'identical PNGs',captures[0].equals(captures[1]));
}
