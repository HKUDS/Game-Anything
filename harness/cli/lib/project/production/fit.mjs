import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { registry } from '../core/contracts.mjs';
import { art } from './art.mjs';
import { check, digest, writeBundle } from './common.mjs';

export function inspectFit(input,directory,{trusted,model,low,godot=process.env.GA_GODOT}={}) {
  check(trusted===true,'Godot execution requires --trusted-package',3);
  check(godot,'Set GA_GODOT to a Godot 4 executable',3);
  check(directory && model && low,'Supply --model, --low and a fresh --out directory');
  const files = [model,low].map(file=>{
    check(/\.glb$/i.test(file) && fs.statSync(file).isFile(),'Expected a GLB file');
    return fs.realpathSync(file);
  });
  const bundle = registry([art]).invoke('art','fit',input);
  const receipt = writeBundle(directory,bundle);
  const dir = receipt.directory;
  const hashes = {};
  for (const [i,name] of ['model.glb','low.glb'].entries()) {
    const dest = path.join(dir,name);
    fs.copyFileSync(files[i],dest,fs.constants.COPYFILE_EXCL);
    hashes[name] = digest(fs.readFileSync(dest));
    receipt.changed.push(name);
  }
  fs.writeFileSync(path.join(dir,'project.godot'),'config_version=5\n',{flag:'wx'});
  receipt.changed.push('project.godot');
  const output = path.join(dir,'review');
  function run(name,args) {
    const result = spawnSync(godot,['--headless','--path',dir,...args],
      {encoding:'utf8',timeout:180000,maxBuffer:16777216});
    const log = [result.stdout,result.stderr,result.error?.message].filter(Boolean).join('\n');
    const file = path.join(dir,name+'.log');
    fs.writeFileSync(file,log,{flag:'wx'});
    receipt.changed.push(name+'.log');
    check(!result.error && !/ERROR:|FIT_ERROR /.test(log) &&
      (result.status===0 || (name==='fit' && result.status===5)),
      (log.match(/FIT_ERROR [^\n]*/)?.[0] || 'Godot '+name+' failed')+'. See '+file,result.error?7:5);
    return result.status;
  }
  run('import',['--import']);
  const status = run('fit',['--script','fit.gd','--','res://model.glb','res://low.glb',output]);
  const file = path.join(output,'fit-report.json');
  check(fs.existsSync(file),'Incomplete fit report. See '+path.join(dir,'fit.log'),5);
  const report = JSON.parse(fs.readFileSync(file));
  check(report.sha256[0]===hashes['model.glb'] && report.sha256[1]===hashes['low.glb'],
    'Unexpected model digest. See '+file,5);
  check(report.checks.length===input.samples.length*input.views.length &&
    report.checks.every(row=>fs.existsSync(path.join(output,row.map))),'Incomplete coverage. See '+file,5);
  const worst = report.checks.reduce((a,b)=>a.exposedFraction>b.exposedFraction?a:b);
  check(!status && report.passed && !report.failures.length,
    'New exposure of '+input.inner+' under '+input.shell+' at '+worst.clip+' frame '+worst.frame+' '+worst.view+
    '. Review '+file+' and adjust the low mesh or preserveMeshes',5);
  receipt.changed.push('review/fit-report.json',...report.checks.map(c=>'review/'+c.map));
  return {...receipt,hashes,worst};
}
