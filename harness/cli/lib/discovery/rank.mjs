export const sameOrigin = (a,b) => a?.catalogRevision === b.catalogRevision && a.kind === b.kind && a.id === b.id &&
  ['revision','entry','fileDigest'].every(k=>a.source?.[k] && a.source[k] === b.source[k]);

export function relevantLessons(lessons,context,retrieved=false) {
  return (Array.isArray(lessons) ? lessons : []).filter(l=>l.schemaVersion===2 && Date.parse(l.expiresAt)>Date.now() &&
    l.problem && l.fix && l.evidence?.length && l.context && Object.entries(l.context).every(([key,value])=>{
      // C has already applied transfer rules to retrieved lessons. Raw lessons
      // supplied directly to discovery still require an exact scenario.
      if (retrieved && (key!=='platform' || !context.platform)) return true;
      return Array.isArray(value) ? value.every(v=>context[key]?.includes(v)) : context[key]===value;
    }));
}

export function score(candidate,facets,row,lessons,revision) {
  const coverage=Object.keys(facets).filter(k=>facets[k].some(t=>candidate.matched.includes(t)));
  const direct=candidate.matched.filter(t=>coverage.some(k=>facets[k].includes(t)));
  const presentationOnly=candidate.kind==='scene' || /^(texture|terrain|audio|music|lighting|camera|actor|video|stage|shader|environment|visual|art)$/i.test(row?.componentKind ?? candidate.domain);
  const weights={actions:9,resources:5,risks:6,costs:6,choices:3,goals:5};
  const relevance=coverage.reduce((sum,k)=>sum+weights[k],0)+Math.max(0,coverage.length-1)*4+
    Math.min(3,candidate.matched.length)-Number(presentationOnly && direct.length>0)*9;
  const related = lessons.filter(l=>l.advisable!==false && l.outcome!=='regressed' && l.origins?.some(o=>sameOrigin(o,{...candidate,catalogRevision:revision})));
  const cost = {compatible:0,unknown:1,incompatible:2}[candidate.compatibility];
  return {direct,coverage,presentationOnly,relevance:Math.max(1,relevance),
    dependencyRisk:cost,runtime:row?.runtimeFeedback?.status ?? 'unobserved',
    observed:row?.evidenceTieBreak ?? 0,lessons:related};
}

export function order(a,b) {
  const x=a.ranking, y=b.ranking;
  return y.relevance-x.relevance || x.dependencyRisk-y.dependencyRisk ||
    y.observed-x.observed || Number(!!y.lessons.length)-Number(!!x.lessons.length);
}
