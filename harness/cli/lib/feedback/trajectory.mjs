import { writeFile } from 'node:fs/promises';
import { compareExperience, evidenceOf } from '../experience/analysis.mjs';
import { safeRelative, sha256 } from '../reuse-files.mjs';
import { revisionOf } from './contribution.mjs';

const digest = /^(sha256:)?[a-f0-9]{64}$/;
const actions = new Set(['click','key','joint','pointer','submit','axis']);
const tasks = new Set(['restore-reachability','change-simulation','adjust-audio','change-rendering','compare-controls']);

export function changedFiles(before,after) {
  const a = before.fingerprints, b = after.fingerprints;
  if (!a || !b) return [];
  const paths = [...new Set([...Object.keys(a),...Object.keys(b)])].sort();
  return paths.filter(path => safeRelative(path) && a[path] !== b[path]).map(path => ({
    path, before:a[path] ?? null, after:b[path] ?? null
  }));
}

// Keep code and raw inputs local. Diff fingerprints allow an authorized
// reviewer with the source trees to locate the exact bytes independently.
export function recordTrajectory(before,after,{resource,files,task} = {}) {
  const comparison = compareExperience(before,after);
  if (!comparison.comparable || !tasks.has(task) || !before.fingerprints || !after.fingerprints ||
      !evidenceOf(before).length || !evidenceOf(after).length) throw new Error('Missing comparable evidence, task or change');
  const revision = revisionOf(resource);
  if (typeof revision !== 'string' || typeof resource.id !== 'string' || !digest.test(revision) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(resource.id) ||
      ![before,after].some(o => o.resourceCalls.some(c => c.id === resource.id && c.revision === revision)))
    throw new Error('Unobserved resource');
  const observed = changedFiles(before,after);
  for (const file of files ?? []) {
    const change = observed.find(c => c.path === file.path);
    if (!change || ['before','after'].some(k => (file[k] == null ? null : sha256(file[k])) !== change[k]))
      throw new Error('Source mismatch against observed build');
  }
  const changes = observed.map(({path,before,after}) => {
    if ([before,after].some(v => v !== null && (typeof v !== 'string' || !/^[a-f0-9]{64}$/.test(v))))
      throw new Error('Invalid fingerprint');
    return {file:sha256(path),before,after,operation:before === null ? 'add' : after === null ? 'remove' : 'edit'};
  });
  if (!changes.length) throw new Error('No byte changes');
  const runs = [before,after].map(o => {
    if (!/^sha256:[a-f0-9]{64}$/.test(o.buildDigest)) throw new Error('Invalid build');
    return {build:o.buildDigest,result:o.result,actions:o.events.map(e => actions.has(e.kind) ? e.kind :
      e.click ? 'click' : e.key ? 'key' : 'other'),evidence:evidenceOf(o).map(e => e.sha256).filter(s => typeof s === 'string' && digest.test(s))};
  });
  return {task,source:{id:resource.id,revision},changes,runs,effects:comparison.changes,
    limitation:'Co-occurring changes only. No causal attribution.'};
}

const localExamples = new WeakSet();
export function prepareExample(before,after,options) {
  const example = recordTrajectory(before,after,options);
  const prepared = {content:JSON.stringify(example)};
  prepared.sha256 = sha256(prepared.content);
  localExamples.add(prepared);
  return Object.freeze(prepared);
}

export function eligible(example,grant) {
  return localExamples.has(example) && grant?.sha256 === example.sha256 && grant.sourceAuthorized === true &&
    grant.licenseAllows === true && grant.disclosure === 'local-only' && grant.purpose === 'local-review';
}

export async function exportExample(example,{enabled=false,grant,file} = {}) {
  if (!enabled) return {exported:false};
  if (!eligible(example,grant)) throw new Error('Explicit matching local review authorization required');
  await writeFile(file,example.content,{flag:'wx',mode:0o600});
  return {exported:true,sha256:example.sha256};
}
