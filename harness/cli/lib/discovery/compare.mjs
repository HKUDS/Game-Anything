import {isDeepStrictEqual} from 'node:util';
import {sha256} from '../reuse-files.mjs';

export async function compareChoices(preview,initial,choices) {
  const missing = reason=>({unavailable:true,code:'NOT_COMPARABLE',reason});
  if (!initial || !Array.isArray(choices) || choices.length!==2 ||
      choices.some(c=>!Array.isArray(c)||!c.length) || isDeepStrictEqual(...choices)) {
    return missing('Supply initial and two distinct action arrays');
  }
  const runs=[];
  for (const actions of choices) {
    const result=await preview(structuredClone({initial,actions}));
    if (result.unavailable) return result;
    if (!result.steps?.length || !isDeepStrictEqual(initial,result.steps[0].before) ||
        !isDeepStrictEqual(actions,result.steps.map(s=>s.action)) ||
        result.steps.some((s,i)=>s.after==null || i>0 && !isDeepStrictEqual(result.steps[i-1].after,s.before)) || result.errors?.length) return missing(result.reason ?? 'Preview did not replay requested inputs from the same state');
    runs.push({actions,steps:result.steps,traceDigest:'sha256:'+sha256(JSON.stringify(result.steps))});
  }
  const outcomes=runs.map(r=>r.steps.at(-1).after);
  const values=runs.map(r=>r.steps.map(s=>s.value));
  const stateChanged=!isDeepStrictEqual(...outcomes);
  const valueChanged=!isDeepStrictEqual(...values);
  return {runs,outcomes,stateChanged,valueChanged,changed:stateChanged || valueChanged};
}
