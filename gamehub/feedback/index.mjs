import { collectReuseFeedback } from '../reuse-feedback.mjs';
import { evaluateInheritance, analyzeContribution, extractExperience, mergeExperience } from '../../harness/cli/lib/feedback/index.mjs';
import { checkVersion } from '../../harness/cli/lib/experience/analysis.mjs';

// Callers supply only authorized local observations. No directory discovery,
// export or publication. Keep local lessons out of public catalogs.
export async function buildFeedback({ games = [], interventions = [], observations = [], comparisons = [], contributions = [], experiences = [] } = {}) {
  const data = collectReuseFeedback(games);
  if(interventions.length) data.inheritance=interventions.map(({control,variant})=>{
    const result=evaluateInheritance(control,variant);
    if(result.unavailable) return result;
    return {...result,origins:variant.composition?.nodes,buildDigest:variant.run.buildDigest,
      platform:variant.run.platform,caseId:variant.run.caseId};
  });
  const rows = [...contributions];
  for (const {observation,resources,options} of observations) {
    checkVersion(observation);
    const sources = observation.sources ?? {};
    const defaults = (sources.modules ?? []).map(m => ({...m,kind:'module'}));
    if (sources.starter) defaults.push({...sources.starter,kind:'game'});
    for (const resource of resources ?? defaults) {
      const row = await analyzeContribution(observation,{...options,resource});
      const use = data.uses.find(u => u.id === row.resourceId && u.revision === row.revision &&
        u.derivative.buildDigest === row.derivativeBuild && observation.evidence?.some(e => e.sha256 === u.observation?.sha256));
      if (games.length && (!use || (row.executed && !use.executedDuringInput))) {
        data.skipped.push({resource:resource.id,reason:'No matching current observation'});
        continue;
      }
      if (use) Object.assign(row,{inherited:use.inherited, samePlayableFiles:use.samePlayableFiles, vendorOnly:use.vendorOnly});
      rows.push(row);
    }
  }
  for (const row of rows) checkVersion(row);
  return {...data,contributions:rows,experiences:mergeExperience([...experiences,
    ...comparisons.flatMap(({before,after}) => extractExperience(before,after))])};
}
