import { identityKey } from './contribution.mjs';
import { indexedLessons,lessonId } from './local.mjs';

export async function retrieveLessons(context={}) {
  if(!context.workspace || context.enabled===false) return [];
  const keys=new Set((context.origins??[]).filter(n=>!n.derivedDigest).map(identityKey));
  const matches=[];
  for(const row of await indexedLessons(context.workspace)) {
    const c=row.context;
    const inputIssue=['blocked-target','unstable-target'].includes(c.interaction);
    // A shared platform or a generic 'play' route cannot identify a UI fault.
    if(inputIssue && (!Array.isArray(context.interactions) || !context.interactions.includes(c.interaction))) continue;
    if(Date.parse(row.expiresAt)<=Date.now() || c.platform!==context.platform ||
      (c.engine && c.engine!==context.engine) || !c.tags.every(tag=>context.tags?.includes(tag)) ||
      (c.caseId!==context.caseId && !c.tags.length && !inputIssue)) continue;
    const exact=row.origins.filter(n=>keys.has(identityKey(n))&&!n.derivedDigest);
    matches.push({...row,lessonId:lessonId(row),advisable:row.outcome==='improved',match:exact.length?'exact':'context',origins:exact});
  }
  // Retain negative observations, suppress positive advice contradicted in this context.
  return matches.filter(row=>row.outcome==='regressed'||!matches.some(other=>
    other.outcome==='regressed'&&other.problem===row.problem&&other.fix===row.fix));
}
