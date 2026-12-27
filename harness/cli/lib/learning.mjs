import {projectFolder} from './creation/workspace.mjs';
// Bridge two real CLI observations. No project source, prompts or screenshots
// are copied into cross-project lessons. Prior traces stay local to a workspace.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { regularFile, sha256 } from './reuse-files.mjs';
import { runtimeDigest } from './preview-runtime.mjs';
import { playableIdentity } from './blind.mjs';
import { analyzeGameplay, fromReuse } from './experience/index.mjs';
import { recordImprovement } from './feedback/index.mjs';
import { lessonWorkspace } from './flow/context.mjs';
import { understandIntent } from './discovery/index.mjs';

function intentTags(root, manifest) {
  try {
    const flow = JSON.parse(readFileSync(regularFile(root, 'production/flow.json')));
    const tags = understandIntent(flow.originalRequest || flow.request).actions;
    if (tags.length) return tags;
  } catch { /* A local project may have no creation flow. */ }
  const genre = manifest.genre;
  const words = typeof genre === "string" ? genre : Object.values(genre ?? {}).join(" ");
  return words.trim() ? understandIntent(words).actions : [];
}

function previous(dir, file) {
  try {
    const item = JSON.parse(readFileSync(regularFile(dir, file)));
    if (sha256(JSON.stringify(item.trace)) !== item.digest) throw Error('Damaged replay');
    return item.trace;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function advice(failed) {
  // Keep untrusted UI text and selectors out of future prompts. A replay
  // confirms the outcome, not which edit caused it.
  if (failed.errors.some(e=>/element was detached|element is not attached to the DOM|element is not stable/i.test(e))) return {
    kind:'unstable-target',problem:'An input target disappeared or moved during activation.',
    fix:'Keep interactive nodes mounted while updating their contents. Repeat the input while the view refreshes.'
  };
  if (failed.errors.some(e=>/occluded|intercepts pointer events/i.test(e))) return {
    kind:'blocked-target',problem:'A control was obstructed.',
    fix:'Check overlay placement and hit testing on the same device before and after the change.'
  };
  if (failed.errors.some(e => /expected exact visible text/i.test(e))) return {
    problem: 'Expected feedback was not visible after a choice.',
    fix: 'Show the consequence at the decision point and replay the same choice to check the visible result.'
  };
  return { problem: 'A previously tested player route failed.',
    fix: 'Inspect the first failing action and replay the route from the same initial state.' };
}

// When a revision adds telemetry, gameplay states cannot be compared.
// Independently compare only activation of the same visible target after
// the same inputs. No state, strategy or component benefit is inferred.
function controlTrace(trace, length) {
  const steps=trace.steps.slice(0,length);
  if (!length || steps.length!==length || !trace.routeDigest || !trace.run.initial.viewport) return;
  for (const step of steps) {
    const target=step.controls?.controls?.find(c=>'#'+c.id===step.action);
    if(!target || !['available','occluded'].includes(target.status)) return;
  }
  const {state,...initial}=trace.run.initial;
  return {...trace,run:{...trace.run,initial},steps:steps.map(({action,expected})=>({
    action,expected,before:{},after:{},available:[],visible:[],calls:[]
  }))};
}

export async function learnFromReplay(project, observation, env = process.env) {
  const root = path.resolve(project);
  const workspace = lessonWorkspace(root, env);
  if (workspace === root || env.GA_LESSONS_DISABLED === '1') return { status: 'isolated' };
  const manifest = JSON.parse(readFileSync(regularFile(root, 'ga.json')));
  const {trace,reason} = JSON.parse(JSON.stringify(analyzeGameplay(observation)));
  if (!trace || !trace.steps.length || !['PASS','FAIL'].includes(trace.result))
    return { status: 'unavailable', reason: reason || 'No completed route' };
  if (observation.runtimeDigest !== runtimeDigest(manifest) ||
      trace.run.buildDigest !== playableIdentity(root, manifest).digest) throw Error('Stale replay');
  const dir = projectFolder(root,workspace);
  const key = [root, manifest.id, trace.run.platform, trace.run.caseId];
  const file = sha256(JSON.stringify(key)) + '.json';
  trace.files=observation.fingerprints ?? {};
  trace.origins=(observation.sources?.modules ?? []).flatMap(m=>{
    if(!m.installed || !m.capability || !observation.resourceCalls?.some(c=>c.id===m.id && c.revision===m.revision)) return [];
    const {entry,fileDigest,revision}=m.capability.source;
    return m.catalogRevision && fileDigest ? [{id:m.id,kind:m.capability.kind,catalogRevision:m.catalogRevision,source:{entry,fileDigest,revision}}] : [];
  });
  const prior = previous(dir, file);
  let summary = { status: 'baseline' };
  if (prior && prior.run.buildDigest !== trace.run.buildDigest) {
    const failed = prior.result === 'FAIL' ? prior : trace;
    // Missing decision feedback is a player-facing observation applicable
    // before the new creator has selected an engine. Other repairs stay scoped.
    const visible = failed.errors.some(e => /expected exact visible text/i.test(e));
    const issue=advice(failed);
    const changed=[...new Set([...Object.keys(prior.files ?? {}),...Object.keys(trace.files)])]
      .filter(f=>prior.files?.[f]!==trace.files[f]).sort().map(f=>sha256(f));
    const context = {workspace, engine:visible || issue.kind ? undefined : manifest.engine,
      tags:issue.kind ? [] : intentTags(root,manifest), ...issue, origins:trace.origins,
      transition:{trigger:issue.kind ?? 'route',changed,before:prior.evidence,after:trace.evidence}};
    let result = await recordImprovement(prior, {...trace,context});
    if (result.unavailable && issue.kind && prior.result!==trace.result &&
        (prior.run.initial.state==null)!==(trace.run.initial.state==null)) {
      const a=controlTrace(prior,failed.steps.length), b=controlTrace(trace,failed.steps.length);
      if (a && b) {
        context.transition.scope='control-activation-only';
        result=await recordImprovement(a,{...b,context:{...context,origins:[]}});
        if (!result.unavailable) result.unknowns.push('Only control activation compared. Gameplay states differ in observability.');
      }
    }
    summary = result.unavailable ? {status:'not-comparable',reason:result.reason} :
      {status:result.lesson ? 'recorded' : 'compared', dimensions:result.dimensions,
        comparison:{baseline:sha256(JSON.stringify(prior)),kind:issue.kind,changed,
          scope:context.transition.scope ?? (trace.run.caseId==='opening-hit-test'?'hit-test-only':'route'),
          outcome:result.lesson?.outcome},
        unknowns:result.unknowns, before:prior.run.buildDigest, after:trace.run.buildDigest};
  }
  summary.traceId=sha256(JSON.stringify(trace));
  const tmp = path.join(dir, randomUUID());
  writeFileSync(tmp, JSON.stringify({trace,digest:sha256(JSON.stringify(trace))}), {flag:'wx',mode:0o600});
  renameSync(tmp, path.join(dir, file));
  return trace.result==='FAIL' ? {...summary,...advice(trace)} : summary;
}

export async function learnFromReport(project, report, env = process.env) {
  const results = [];
  for (const row of report.cases) {
    const observation = fromReuse(report, row.id);
    observation.evidence = [{path:'qa/reuse/observation.json',sha256:sha256(JSON.stringify(report,null,2)+'\n')}];
    results.push(await learnFromReplay(project, observation, env));
  }
  return results;
}
