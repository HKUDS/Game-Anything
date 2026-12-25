import fs from 'node:fs';
import path from 'node:path';
import { digest, requireThat } from './contracts.mjs';
import { atomic, file } from './files.mjs';
import { previewFiles } from './transaction.mjs';

export function staged(db) {
  return {
    apply(_original, { output }) {
      requireThat(/^[a-f0-9]{64}$/.test(output), 'Invalid staged digest', 6);
      return fs.readFileSync(file(db.folder, output + '.stage'));
    },
    saveReload(bytes, request) { return digest(bytes) === request.output; },
  };
}

export function preview(tool, root, project, db, hashes, inputs, { target, output, diff, checks }) {
  const hash = digest(output);
  requireThat(hash !== hashes[target], 'No change', 5);
  const stagedFile = path.join(db.folder, hash + '.stage');
  atomic(stagedFile, output);
  const adapter = { ...staged(db), preview: () => ({ target, dependencies: Object.keys(hashes).filter(f => f !== target),
    diff: { ...diff, stagedFile }, checks }) };
  const plan = previewFiles({ root, project, adapter, journal: () => db, inputs, tool, request: { output: hash } });
  requireThat(plan.preconditions.every(r => r.digest === hashes[r.path]), 'Source changed during preview', 4);
  return plan;
}
