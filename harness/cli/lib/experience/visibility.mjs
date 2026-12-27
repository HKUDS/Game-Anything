import { changes } from './decision.mjs';
export function visibilityGaps(step) {
  const gaps=[];
  if(step.costText && typeof step.visibleBefore==='string' && !step.visibleBefore.includes(step.costText))
    gaps.push(['Cost missing before choice','Preview '+step.costText+' beside the action']);
  const changed=changes({steps:[{after:step.before}]},{steps:[step]}).length;
  if(step.expected && !step.visible.some(v=>v.includes(step.expected)))
    gaps.push(['Missing result text','Expose '+step.expected+' after the action']);
  else if(changed && step.visibleBefore!=null && step.visible.join('\n')===step.visibleBefore)
    gaps.push(['State changed without text feedback','Check canvas cues or show the changed resource']);
  return gaps;
}
