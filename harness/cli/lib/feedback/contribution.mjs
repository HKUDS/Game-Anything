import { isDeepStrictEqual as equal } from 'node:util';
import { safeRelative, vendorPath } from '../reuse-files.mjs';
import { compareExperience, combinedEvidence, checkVersion } from '../experience/analysis.mjs';

export function effort(intervals = []) {
  let end = -Infinity, elapsed = 0;
  for (const [a,b] of [...intervals].sort(([a],[b]) => a-b)) {
    if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) throw new Error('Invalid work interval');
    elapsed += Math.max(0,b - Math.max(a,end));
    end = Math.max(b,end);
  }
  return intervals.length ? elapsed : null;
}

export const kindOf = k => ({ starter:'game',component:'module' })[k] ?? k;
export const revisionOf = r => r.revision ?? r.source?.revision ?? r.buildDigest;
export function sameSource(a,b) {
  const revision = revisionOf(a);
  if (!a.id || !a.kind || !b.kind || a.id !== b.id || !revision || revision !== revisionOf(b)) return false;
  if (kindOf(a.kind) === kindOf(b.kind)) return true;
  // A legacy module tree has a bare digest. Its installed entry lives under
  // game/reuse/<id>/, while catalog entries may be archive-relative.
  const [legacy, cap] = kindOf(a.kind) === 'module' ? [a,b] : [b,a];
  if (kindOf(legacy.kind) !== 'module' || !/^[a-f0-9]{64}$/.test(revision) ||
      cap.source?.revision !== revision || !legacy.game || legacy.game !== cap.source.game ||
      !safeRelative(legacy.entry) || !safeRelative(cap.source.entry)) return false;
  const expected = ({simulation:'system',stage:'scene',environment:'scene'})[cap.domain] ?? 'generator';
  if (!cap.domain || cap.kind !== expected) return false;
  const parts = cap.source.entry.split('/');
  if (parts.length > 1 && parts.at(-2) !== cap.id) return false;
  return legacy.entry === 'game/reuse/' + legacy.id + '/' + parts.at(-1);
}

export async function analyzeContribution(o, {resource, control, repeat, intervention, applicable, work, baseline} = {}) {
  checkVersion(o);
  checkVersion(resource);
  const revision = revisionOf(resource);
  if (!revision || !resource.id) throw new Error('Exact resource identity required');
  const receipt = o.sources?.modules?.find(m => m.id === resource.id && m.revision === revision);
  const matches = c => sameSource(c,resource) || (c.kind === 'module' && receipt?.installed &&
    c.file.startsWith('game/reuse/' + c.id + '/') &&
    sameSource({...c,game:receipt.game,entry:receipt.entry},resource));
  const calls = o.resourceCalls.filter(c => matches(c) && c.caseId === o.scenario && c.count > 0 &&
    !vendorPath(c.file) && c.sha256 && c.sha256 === c.scriptSha256);
  const executed = calls.length > 0;
  const module = receipt;
  const dimensions = Object.fromEntries(['visual','audio','interaction','mechanics','efficiency'].map(d =>
    [d, applicable && !applicable.includes(d) ? 'not-applicable' : 'unknown']));
  const limitations = ['Only the measured route is covered. Input coverage alone establishes no benefit.'];
  const result = { schemaVersion:1, resourceId:resource.id, kind:resource.kind, revision, derivativeBuild:o.buildDigest,
    scenario:o.scenario, platform:o.platform, executed, inherited:module?.inherited ?? resource.inherited,
    installed:module?.installed, game:module?.game, entry:module?.entry,
    loaded:o.loaded?.some(m => m.id === module?.id && m.revision === revision && m.retained),
    lineage:resource.lineage, calls:calls.reduce((n,c) => n+c.count,0), elapsedMs:effort(work), dimensions,
    evidence:combinedEvidence(o), limitations };
  if (!executed || !control || !intervention || !sameSource(resource,intervention) ||
      !['disabled','replaced','hidden','muted'].includes(intervention.action) ||
      !compareExperience(control,o).comparable || !result.evidence.length || !combinedEvidence(control).length ||
      (o.initial.state == null && o.initial.route?.seed == null)) {
    limitations.push('Missing execution or comparable isolated intervention');
    return result;
  }
  result.controlBuild = control.buildDigest;
  result.evidence.push(...combinedEvidence(control));
  result.intervention = intervention.action;
  limitations.push('Isolation declared by experimenter. Paths relative to the common evidence directory.');
  const failed = control.result === 'FAIL' ? control : o;
  if (failed.errors.length && !(intervention.reachabilityFailure && failed.errors.every(e =>
    /intercepts pointer events|outside a locked viewport|not reachable|clipped/i.test(e)))) {
    limitations.push('Control broke during playback');
    return result;
  }
  const set = (key,value) => { if (dimensions[key] === 'unknown') dimensions[key] = value; };
  if (o.result !== control.result && intervention.reachabilityFailure && failed.errors.length)
    set('interaction',o.result === 'PASS' ? 'improved' : 'regressed');
  if (o.result !== 'PASS' || control.result !== 'PASS') return result;
  const compare = (key, read) => {
    const a = read(o), b = read(control);
    if (a != null && b != null) set(key,equal(a,b) ? 'no-effect' : 'observed');
  };
  if (repeat && repeat.buildDigest === o.buildDigest && repeat.result === 'PASS' &&
      compareExperience(repeat,o).comparable && combinedEvidence(repeat).length) {
    const frames = r => r.frames.map(f => [f.phase,f.sha256]);
    if (o.frames.length && control.frames.length && equal(frames(o),frames(repeat))) {
      compare('visual',frames);
      result.evidence.push(...combinedEvidence(repeat));
    } else limitations.push('Frame noise or missing frames');
  }
  // Compare sampled activity only. Equal peaks cannot rule out changes in the mix.
  const signal = r => r.audio.filter(s => s.phase?.startsWith('step-')).map(s =>
    Number.isInteger(intervention.branch) ? s.branches?.[intervention.branch] : s.peak);
  const a = signal(o), b = signal(control);
  if (a.length && a.length === b.length && [...a,...b].every(Number.isFinite)) {
    if (a.some((v,i) => (v > 0) !== (b[i] > 0))) set('audio','observed');
    else limitations.push('Same signal presence. Mix differences unknown.');
  }
  compare('interaction',r => r.stateChanges.at(-1)?.visible);
  compare('mechanics',r => r.stateChanges.at(-1)?.state);
  const cost = effort(baseline);
  if (cost != null && result.elapsedMs != null) set('efficiency',cost === result.elapsedMs ? 'no-effect' :
    cost > result.elapsedMs ? 'improved' : 'regressed');
  return result;
}

import { digest } from '../experience/state.mjs';

export function identityKey(node) {
  const s=node?.source;
  if(![node?.catalogRevision,s?.revision,s?.fileDigest].every(digest) ||
    ![node?.kind,node?.id].every(x=>typeof x==='string'&&x.trim()) ||
    (node.derivedDigest!=null && !digest(node.derivedDigest)))
    throw Object.assign(Error('Invalid origin or derivative'),{code:'INVALID_SOURCE'});
  if(!safeRelative(s.entry)) throw Object.assign(Error('Unsafe origin entry'),{code:'UNSAFE_PATH'});
  return JSON.stringify([node.catalogRevision,node.kind,node.id,s.revision,s.entry,s.fileDigest]);
}
export function attribution(t,node,index) {
  const key=identityKey(node);
  const unique=t.composition.nodes.filter(n=>n.id===node.id).length===1;
  const executed=t.composition.status==='executed' && t.steps.some(s=>s.calls.includes(node.id) &&
    (unique || s.callIndices?.includes(index)) && (!node.derivedDigest || s.digests?.[index]===node.derivedDigest));
  return {key,upstream:node.upstream,derivedDigest:node.derivedDigest,buildDigest:t.run.buildDigest,executed,
    activeAdoption:executed && node.adopted===true && !node.inherited && !node.copied};
}
