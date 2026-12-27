import { isDeepStrictEqual as equal } from 'node:util';
import { actions,comparable } from './state.mjs';

// Ignore presentation fields. Only compare observed fields on both sides.
const presentation=/^(text|label|message|description|title|caption|html|visible|animation|timestamp|frame|elapsed|prompt)$/i;
export function rules(state) {
  if(Array.isArray(state)) return state.map(rules);
  if(state && typeof state==='object') return Object.fromEntries(Object.entries(state)
    .filter(([k])=>!presentation.test(k)).map(([k,v])=>[k,rules(v)]));
  return state;
}
export function changes(a,b) {
  return a.steps.flatMap((s,i)=>{
    const t=b.steps[i];
    if(!t) return [];
    const fields=Object.keys(s.after).filter(k=>Object.hasOwn(t.after,k)&&!presentation.test(k)&&!equal(rules(s.after[k]),rules(t.after[k])));
    const options=Array.isArray(s.nextAvailable)&&Array.isArray(t.nextAvailable)&&
      !equal([...s.nextAvailable].sort(),[...t.nextAvailable].sort());
    return fields.length||options?[{step:i,fields,options,before:s.after,after:t.after}]:[];
  });
}
export function decision(a,b) {
  if(!comparable(a,b)||a.errors.length||b.errors.length||a.steps.length!==b.steps.length) return;
  const diff=actions(a).flatMap((x,i)=>x===b.steps[i].action?[]:[i]);
  if(diff.length!==1) return;
  const i=diff[0], x=a.steps[i], y=b.steps[i];
  if(!equal(rules(x.before),rules(y.before))||!equal(x.available,y.available)||
    ![x.action,y.action].every(v=>x.available.includes(v))||changes(a,b).some(c=>c.step<i)) return;
  return {step:i,choices:[x.action,y.action],consequences:changes(a,b),evidence:[...a.evidence,...b.evidence]};
}
