import { isDeepStrictEqual as equal } from 'node:util';
import { actions,comparable,digest,unavailable } from './state.mjs';
import { changes } from './decision.mjs';

export function compareBuilds(a,b,side=false) {
  if(!comparable(a,b,false)||!a.steps.length||!b.steps.length||a.routeDigest!==b.routeDigest)
    return unavailable('Need comparable played routes');
  // A failed replay can end early. Require an identical full route receipt
  // plus an identical attempted prefix, never extrapolate unplayed steps.
  const [short,long]=a.steps.length<=b.steps.length?[a,b]:[b,a];
  if((short.steps.length!==long.steps.length && (!digest(short.routeDigest) || short.result!=='FAIL')) ||
    !short.steps.every((s,i)=>s.action===long.steps[i].action && equal(s.expected,long.steps[i].expected)))
    return unavailable('Need the same initial state, device, route and expectations');
  const dimensions={}, regressions=[], unknowns=[], evidence=[...a.evidence,...b.evidence];
  const route=t=>t.errors.length?'FAIL':t.result;
  for(const key of ['interaction','mechanics','visual','audio','efficiency']) {
    const value=t=>key==='interaction'?route(t):t.checks?.[key];
    const x=value(a), y=value(b);
    let status='unknown';
    if(['PASS','FAIL'].includes(x)&&['PASS','FAIL'].includes(y))
      status=x===y?'no-effect':y==='PASS'?'improved':'regressed';
    if(key==='mechanics' && !a.errors.length && !b.errors.length && changes(a,b).length &&
      ['unknown','no-effect'].includes(status)) status='observed';
    dimensions[key]=status;
    if(status==='regressed') regressions.push(key);
    if(status==='unknown') unknowns.push(key);
  }
  if(a.routeDigest && !a.run.initial.state && a.run.initial.seed==null)
    unknowns.push('Initial state and seed unverified');
  const sideRoutes=[];
  if(!side) {
    if(!b.sideRoutes?.length) unknowns.push('Side routes untested');
    for(const pair of b.sideRoutes ?? []) {
      const id=pair.before?.run?.caseId;
      const result=pair.before?.run?.buildDigest===a.run.buildDigest && pair.after?.run?.buildDigest===b.run.buildDigest
        ? compareBuilds(pair.before,pair.after,true):unavailable('Different build pair');
      sideRoutes.push({id,result});
      if(result.unavailable) unknowns.push('Uncontrolled side route '+id);
      else {
        regressions.push(...result.regressions.map(k=>id+' / '+k));
        evidence.push(...result.evidence);
      }
    }
  }
  return {schemaVersion:2,before:a.run,after:b.run,change:b.change||'unspecified',intervention:b.intervention||'same-route replay',
    actions:actions(a),dimensions,regressions,unknowns,sideRoutes,evidence:[...new Set(evidence)]};
}
