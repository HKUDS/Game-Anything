import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {UsageError} from '../../../core/runtime.mjs';
import {nativePlayer} from '../qualifications.mjs';
import {verificationPlan} from '../registry.mjs';
import {packageJSON} from '../blind.mjs';

export function selectVerification(manifest,args) {
  const portfolio = args.profile === 'portfolio';
  const level = args.level ?? 'reviewed';
  if (args.level && (!portfolio || !['basic','auto','reviewed'].includes(level))) {
    throw new UsageError('--level basic|auto|reviewed requires --profile portfolio');
  }
  if (args.quick && (args.only || args.milestone)) throw new UsageError('--quick selects its own diagnostic subset');
  const selected = args.quick ? (nativePlayer(manifest) ? ['player'] : ['launch','assets','input'])
    : args.only?.split(',').map(name=>name.trim());
  return {selected,portfolio,level,basicQuality:portfolio && level === 'basic',
    plan:verificationPlan(manifest,{portfolio,level})};
}

export async function previousFailure(root,selected,label) {
  if (selected?.length !== 1 || selected[0] !== 'player') return;
  return packageJSON(root,'qa/subsets/'+label+'/verification.json').catch(()=>undefined);
}

// Use exactly the installed verifier, including integrity gates and report layout.
export async function runVerification(project,options = {}) {
  const argv = [fileURLToPath(new URL('../../ga.mjs',import.meta.url)),'verify',path.resolve(project),'--json'];
  for (const [name,value] of Object.entries(options)) {
    if (value === undefined || value === false || name === 'json') continue;
    argv.push('--'+name.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()));
    if (value !== true) argv.push(Array.isArray(value) ? value.join(',') : String(value));
  }
  let result;
  try { result = await promisify(execFile)(process.execPath,argv,{maxBuffer:64*1024*1024}); }
  catch (error) {
    if (![1,2].includes(error.code) || !error.stdout?.trim()) throw Error(error.stderr || error.message);
    result = error;
  }
  const report = JSON.parse(result.stdout);
  if (!report.suites || !['full','subset'].includes(report.scope)) throw Error('Missing verification report');
  return report;
}
