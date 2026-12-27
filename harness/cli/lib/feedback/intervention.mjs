import { isDeepStrictEqual as equal } from 'node:util';
import { actions,comparable,digest } from '../experience/state.mjs';
import { rules } from '../experience/decision.mjs';

export function controlled(a,b,sameBuild=true) {
  return comparable(a,b,sameBuild) && !a.errors.length && !b.errors.length && a.steps.length &&
    equal(actions(a),actions(b)) && equal(rules(a.steps[0].before),rules(b.steps[0].before));
}
const outcome=t=>t.steps.map(s=>[rules(s.after),s.nextAvailable]);
export function intervention(off,on,restored) {
  if(!controlled(on,off)||!controlled(on,restored)||!equal(outcome(on),outcome(restored)) ||
    !equal(on.switches,restored.switches)) return;
  const keys=Object.keys(on.switches ?? {});
  if(!equal(keys.sort(),Object.keys(off.switches ?? {}).sort())) return;
  const diff=keys.filter(k=>!equal(off.switches[k],on.switches[k]));
  if(diff.length!==1 || !on.composition?.switches?.includes(diff[0])) return;
  const key=diff[0];
  if(on.switches[key]!==true || !(off.switches[key]===false ||
     (off.switches[key]==='replacement' && digest(on.interfaceDigest) && on.interfaceDigest===off.interfaceDigest))) return;
  if(off.switches[key]===false && off.steps.some(s=>s.calls.includes(key))) return;
  if(!equal(on.composition,restored.composition)) return;
  // With a single disabled node the control has no execution to claim.
  if(off.composition && !equal(on.composition,off.composition)) {
    if(off.composition.status!=='planned' || off.switches[key]!==false ||
       on.composition.nodes.length!==1 || on.composition.nodes[0].id!==key ||
       off.steps.some(s=>s.calls.length || s.ports?.length) ||
       !equal({...on.composition,status:'planned'},off.composition)) return;
  }
  return key;
}
