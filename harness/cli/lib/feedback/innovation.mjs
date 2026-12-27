import { isDeepStrictEqual as equal } from 'node:util';
import { valid,unavailable } from '../experience/state.mjs';
import { changes } from '../experience/decision.mjs';
import { attribution } from './contribution.mjs';
import { intervention,controlled } from './intervention.mjs';
import { verifiedEdges } from './composition.mjs';

export function evaluateInheritance(control,variant) {
  if(!valid(variant)||!valid(control)) return unavailable('Missing trace or evidence');
  const {composition,restored,original,inherited}=variant;
  const dimensions={interaction:'unknown',mechanics:'unknown',audio:'unknown',visual:'unknown',efficiency:'unknown'};
  const report={level:0,dimensions,evidence:[...control.evidence,...variant.evidence],diagnostics:[]};
  if(composition?.schemaVersion!==2 || !composition.nodes?.length || composition.status!=='executed') {
    report.diagnostics.push('No executed composition');
    return report;
  }
  const credits=composition.nodes.map((node,i)=>attribution(variant,node,i));
  report.credits=credits;
  report.level=credits.some(c=>c.executed)?2:1;
  const target=intervention(control,variant,restored);
  if(!target || !credits.some((c,i)=>c.executed && composition.nodes[i].id===target) ||
    !restored.steps.some(s=>s.calls.includes(target))) {
    report.diagnostics.push('No isolated, reproducible intervention');
    return report;
  }
  report.target=target;
  report.evidence.push(...restored.evidence);
  for(const key of ['visual','audio']) {
    const x=control.effects?.[key], y=variant.effects?.[key];
    if(x!=null && y!=null && equal(y,restored.effects?.[key])) {
      dimensions[key]=equal(x,y)?'no-effect':'observed';
      if(!equal(x,y)) report.level=3;
    }
  }
  const delta=changes(control,variant);
  report.changes=delta;
  if(!delta.length) {
    if(control.steps.every((s,i)=>Object.keys(s.after).length && equal(s.after,variant.steps[i].after))) dimensions.mechanics='no-effect';
    return report;
  }
  dimensions.mechanics='observed';
  report.level=3;
  const edges=verifiedEdges(variant,credits,target);
  report.edges=edges;
  const decision=delta.find(d=>d.options || d.fields.some(k=>['win','won','ending','outcome','lost','gameOver'].includes(k)));
  if(!decision || !controlled(control,original,false) ||
    (inherited && (!controlled(control,inherited) || changes(control,inherited).length)) ||
    changes(control,original).length || !edges.some(e=>{
      if(e.step>decision.step || !verifiedEdges(restored,credits,target).some(r=>equal(r,e))) return false;
      const source=composition.nodes[e.sender], id=source.id;
      if(original.run.buildDigest!==source.source.revision && original.run.buildDigest!==control.run.buildDigest) return false;
      if(inherited && !inherited.steps[e.step].calls.includes(id)) return false;
      return [control,original,restored].every(t=>t.steps[e.step]?.calls.includes(id)) &&
        Object.keys(original.steps[e.step].after).some(k=>Object.hasOwn(original.steps[e.step].before,k) && !equal(original.steps[e.step].before[k],original.steps[e.step].after[k]) &&
          equal(original.steps[e.step].after[k],variant.steps[e.step].after[k]) &&
          equal(original.steps[e.step].after[k],control.steps[e.step].after[k]));
    })) return report;
  report.level=4;
  dimensions.interaction='observed';
  report.evidence.push(...original.evidence,...(inherited?.evidence ?? []));
  if(!inherited) report.diagnostics.push('Disabled replay serves as inheritance-only baseline');
  return report;
}
