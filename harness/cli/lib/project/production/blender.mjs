import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { registry } from '../core/contracts.mjs';
import { art } from './art.mjs';
import { check, digest, writeBundle } from './common.mjs';

export function deriveAsset(input, directory, options = {}) {
  return execute('prepare',input,directory,options);
}

export function retargetAsset(input, directory, options = {}) {
  return execute('retarget',input,directory,options);
}

function execute(operation,input, directory, { trusted, source, target, blender = process.env.GA_BLENDER } = {}) {
  check(trusted === true, 'Blender execution requires --trusted-package', 3);
  check(directory, 'Use --out with a fresh directory');
  const executable = blender || (process.platform === 'darwin' ? '/Applications/Blender.app/Contents/MacOS/Blender' : 'blender');
  const transfer = operation === 'retarget';
  const inputs = (transfer ? [source,target] : source === undefined ? [] : [source]).map(name => {
    check(typeof name === 'string' && name, 'Missing model path');
    const file = fs.realpathSync(name);
    check(/\.(blend|glb)$/i.test(file) && fs.statSync(file).isFile(), 'Expected .blend or .glb');
    return file;
  });
  const bundle = registry([art]).invoke('art',operation,input);
  const receipt = writeBundle(directory,bundle);
  const file = name => path.join(receipt.directory,name);
  const result = spawnSync(executable, ['--background','--factory-startup','--disable-autoexec','--python-exit-code','5',
    '--python',file(transfer ? 'retarget.py' : 'derive.py'),'--',...inputs], { timeout:180000, encoding:'utf8',maxBuffer:16777216 });
  const log = [result.stdout,result.stderr,result.error?.message].filter(Boolean).join('\n');
  fs.writeFileSync(file('blender.log'),log,{flag:'wx'});
  const failure = log.match(/ValueError: [^\n]*/)?.[0] || result.error?.message || 'Blender export failed';
  check(result.status === 0 && log.includes('GA_DERIVED') && fs.existsSync(file('budget.json')),
    failure+' See '+file('blender.log'),result.error?.code === 'ENOENT' ? 3 : result.error ? 7 : 5);
  const report = JSON.parse(fs.readFileSync(file('budget.json')));
  const models = ['model.glb','low.glb',...(transfer || !source || input.packTextures ? ['editable.blend'] : [])];
  const hashes = {};
  for (const name of models) {
    const bytes = fs.readFileSync(file(name));
    check(bytes.length > 12 && (!name.endsWith('.glb') || bytes.toString('ascii',0,4) === 'glTF'), 'Bad asset '+name,5);
    hashes[name] = digest(bytes);
  }
  return { ...receipt, changed:[...receipt.changed,...models,...(input.skinAudit?['skin-audit.json']:[]),'budget.json','blender.log'], hashes, report };
}

// Validate every path before starting Blender. Native errors remain local to a job.
export function deriveBatch(input, directory, {trusted, root, blender} = {}) {
  check(trusted === true,'Blender execution requires --trusted-package',3);
  check(directory && root,'Supply an input root and fresh output directory');
  const bundle = registry([art]).invoke('art','batch',input);
  const base = fs.realpathSync(root);
  function resolve(name) {
    const actual = fs.realpathSync(path.join(base,name));
    check(actual === path.join(base,name) && fs.statSync(actual).isFile(),'Linked or aliased asset '+name,4);
    return actual;
  }
  const jobs = [...input.assets,...input.transfers].map(job=>({
    ...job,source:resolve(job.source),target:job.target && resolve(job.target),
  }));
  const receipt = writeBundle(directory,bundle);
  const results = [];
  const retry = {assets:[],transfers:[]};
  for (const job of jobs) {
    const out = path.join(receipt.directory,job.id);
    try {
      const derive = job.target ? retargetAsset : deriveAsset;
      const result = derive(job.rules,out,{trusted,blender,source:job.source,target:job.target});
      results.push({id:job.id,status:'passed',sourceDigest:result.report.sourceDigest,
        inputDigest:result.inputDigest,triangles:result.report.triangles,hashes:result.hashes});
    } catch (error) {
      const group = job.target ? 'transfers':'assets';
      retry[group].push(input[group].find(item=>item.id===job.id));
      results.push({id:job.id,status:'failed',message:error.message,exit:error.exit ?? 5});
    }
  }
  const save = (name,data) => fs.writeFileSync(path.join(directory,name),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  save('results.json',results);
  const failed = results.filter(r=>r.status==='failed');
  if (failed.length) {
    save('retry.json',retry);
    throw Object.assign(new Error('Failed assets '+failed.map(r=>r.id).join(', ')+' see '+path.join(directory,'results.json')),
      {exit:failed.length===jobs.length ? failed[0].exit : 6});
  }
  return {...receipt,changed:['queue.json','results.json',...jobs.map(j=>j.id)],results};
}
