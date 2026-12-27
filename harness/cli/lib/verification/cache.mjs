import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {verificationDigest} from '../registry.mjs';
import {packageJSON} from '../blind.mjs';

export function diagnosticKey(root,argv) {
  const hash = createHash('sha256');
  const repo = fileURLToPath(new URL('../../../../',import.meta.url));
  hash.update(JSON.stringify([verificationDigest(root),argv,process.version,process.platform,
    process.env.GA_BROWSER_ENGINE,process.env.GA_CHROMIUM_CHANNEL]));
  function add(file) {
    const bytes = readFileSync(path.join(repo,file));
    hash.update(JSON.stringify([file,bytes.length])).update(bytes);
  }
  for (const dir of ['harness/cli/lib','harness/core','harness/evaluation']) {
    for (const name of readdirSync(path.join(repo,dir),{recursive:true}).sort()) {
      if (/\.(?:m?js|json|py)$/.test(name)) add(path.join(dir,name));
    }
  }
  for (const name of ['harness/cli/ga.mjs','npm-shrinkwrap.json','package.json']) add(name);
  return hash.digest('hex');
}

export async function previousDiagnostic(root,label,key) {
  const report = await packageJSON(root,'qa/subsets/'+label+'/verification.json').catch(()=>null);
  if (report?.scope === 'subset' && report.status === 'PASS' && report.diagnosticKey === key &&
      !report.infrastructureError) return {...report,reusedDiagnostic:true};
}
