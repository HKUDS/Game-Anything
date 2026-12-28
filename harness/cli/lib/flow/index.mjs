import {optionalStarts} from '../discovery/start.mjs';
import path from 'node:path';
import {readFileSync,existsSync} from 'node:fs';
import {projectContext} from './context.mjs';
import {regularFile,sha256} from '../reuse-files.mjs';
import {save} from '../discovery/cache.mjs';
import {searchReuse} from '../discovery/search.mjs';
import {relevantLessons} from '../discovery/rank.mjs';
import * as feedback from '../feedback/index.mjs';

import {advanceCreation} from '../creation/controller.mjs';
import { discoverCapabilities,understandIntent } from '../discovery/index.mjs';
import { flowStatus } from '../flow.mjs';
import { creationStage } from './creation.mjs';
import { read, FLOW_FILE } from './state.mjs';

export async function getCreationContext(project, options = {}) {
  const status = flowStatus(project, { record: false });
  const flow = read(status.root, FLOW_FILE);
  const catalog=options.catalog?.modules ? {index:options.catalog} : options.catalog;
  await advanceCreation(status,{...options,catalog,record:false});
  const {loop,discovery,improvement,advice,limitations,starts,candidates,coverage,lessons,memory,gameplayIntent}=status;
  return {loop,...(status.workflows&&{workflows:status.workflows}),...(status.creationKit&&{creationKit:status.creationKit}),stage:creationStage(status.current.id,options.discover),request:flow.request,
    originalRequest:flow.originalRequest ?? flow.request,lang:flow.lang,round:flow.round ?? 1,
    discovery,improvement,advice,limitations,starts,candidates,coverage,lessons,memory,gameplayIntent};
}

export async function recommendations(project,request,options={}) {
  const root=path.resolve(project);
  const current=existsSync(path.join(root,'ga.json')) ? projectContext(root,request,options) : {context:options.context ?? {},linked:[],coverage:[]};
  const {context,coverage,linked}=current;
  const provider=options.providers ?? feedback;
  const retrieved=options.lessons==null;
  const local=options.lessons ?? (context.workspace && await provider.retrieveLessons?.(context));
  const lessons=relevantLessons(local,context,retrieved);
  const catalog=options.catalog;
  const cacheable=current.fingerprint && catalog?.index && !options.providers && !options.rankWithFeedback && !process.env.GA_REUSE_COMPARISON;
  const key=cacheable && sha256(JSON.stringify([15,request,current,catalog.index,catalog.unavailable,lessons,options.dependencies,options.limit,options.intent,options.feedback,options.mechanic]));
  const file='qa/sessions/flow-discovery.json';
  if (key && existsSync(path.join(root,file))) {
    try {
      const cached=JSON.parse(readFileSync(regularFile(root,file)));
      if (cached.key===key && cached.digest===sha256(JSON.stringify(cached.result))) return cached.result;
    } catch { /* Recompute a damaged local cache. */ }
  }
  const discovery=await discoverCapabilities(request,{...options,context,lessons,retrieved,limit:Infinity});
  // Text shared by source and visible copy is not evidence of a working rule.
  discovery.candidates=discovery.candidates.filter(c=>!linked.includes(c.id)).slice(0,options.limit ?? 6);
  if (!discovery.candidates.length && discovery.status==='matched') discovery.status='empty';
  const rows=catalog?.index ? searchReuse(catalog,request,{all:true,includeApi:false,mechanic:options.mechanic}) : [];
  const candidates=discovery.candidates.flatMap(c=>{
    const row=rows.find(r=>r.id===c.id && (r.source?.buildDigest ?? r.revision)===c.revision);
    if (row) return [{...row,matched:c.matched,score:c.ranking.relevance}];
    if (c.kind==='game') return [];
    return [{kind:'component',componentKind:c.kind,id:c.id,revision:c.revision,entry:c.source.entry,
      game:c.source.game,author:c.source.author,license:c.license.code,label:c.description,description:c.description,
      api:'ga reuse <dir> --explore '+c.id,matched:c.matched,score:c.ranking.relevance}];
  });
  if (local?.unavailable) discovery.limitations.push(local.reason);
  const memory={matched:lessons.length,reason:lessons.length?'matched':
    context.enabled===false?'disabled':!context.workspace?'no-workspace':
    !context.platform?'unknown-device':!local?.length?'no-applicable-replay':'context-mismatch'};
  const gameplayIntent=current.intent ?? understandIntent(request);
  const starts=await optionalStarts(discovery);
  const result={starts,discovery,candidates,coverage,lessons,memory,gameplayIntent};
  if (key && options.persist) {
    const {recordAction}=await import('../reuse.mjs');
    recordAction(root,'shown',{catalogRevision:discovery.catalogRevision,items:discovery.candidates.map(({kind,id,source})=>({kind,id,source}))});
    save(path.join(root,'qa/sessions'),'flow-discovery.json',Buffer.from(JSON.stringify({key,result,digest:sha256(JSON.stringify(result))})));
  }
  return result;
}
