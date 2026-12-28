import {routesFor} from '../../../capabilities/routes.mjs';
import {withSourceEvidence} from './rule-facts.mjs';
import {startSupply} from '../../../../gamehub/capabilities/start-supply.mjs';
import {requestedMechanism,relevance} from './relations.mjs';
import {understandIntent} from './intent.mjs';
import {score,order,relevantLessons} from './rank.mjs';
export {understandIntent,separateBrief} from './intent.mjs';
import { loadReuseCatalog, catalogShape } from './catalog.mjs';
import { searchReuse, gameplayTerms } from './search.mjs';
import { revisionOf } from './cache.mjs';

import { compatibility, resources } from './resources.mjs';
export { compatibility, resources };
export async function discoverCapabilities(request, options = {}) {
  if (typeof request !== 'string' || !request.trim()) throw Error('Expected a non-empty request');
  const facts = options.intent?.schemaVersion===2 ? options.intent : understandIntent(request);
  const intent = {topics:gameplayTerms(facts.gameplay ?? understandIntent(request).gameplay),
    ...(options.intent?.schemaVersion===2 ? {} : options.intent)};
  const facets=Object.fromEntries(['actions','choices','resources','costs','risks','goals'].map(k=>
    [k,gameplayTerms((facts[k] ?? []).join(' '))]));
  const focus = new Set(Object.values(facets).flat());
  const lessons = relevantLessons(options.lessons,options.context ?? {},options.retrieved);
  const base = {schemaVersion:1, request, intent, routes:routesFor(request), candidates:[], limitations:[], catalogRevision:null};
  const input = options.catalog;
  let catalog;
  try {
    catalog = typeof input === 'object' && input ? input.index ? input : {index:input} : await loadReuseCatalog(input,options);
  } catch (error) {
    if (input !== undefined || (options.env ?? process.env).GA_REUSE_CATALOG || (options.env ?? process.env).GAMEHUB_ROOT) throw error;
    return {...base,status:'unavailable',limitations:[error.message]};
  }
  const index = catalogShape(catalog.index);
  base.catalogRevision = revisionOf(index);
  if (catalog.unavailable) base.limitations.push(catalog.unavailable, catalog.cached ? 'Cached catalog' : 'Bundled components and generators only');
  if (catalog.cacheError) base.limitations.push(catalog.cacheError);
  const terms = new Set([...Object.values(intent).flat(),...focus]);
  const legacy = searchReuse(catalog,request,{all:true,includeApi:false});
  const candidates = [];
  const demand=requestedMechanism(facts.gameplay ?? request);
  if (facts.content) demand.lookup=false;
  for (const r of resources(index)) {
    const row = legacy.find(x=>x.id===r.id && (x.source?.buildDigest ?? x.revision)===r.source.revision);
    const start = r.kind!=='game' && startSupply.find(item=>item.id===r.id && item.revision===r.source.revision);
    const factsForStart = start?.facts;
    const matched = [];
    if (demand.lookup) {
      const words = new Set(gameplayTerms([factsForStart || '',row?.label,row?.description,r.title,r.id,r.domain,...(r.capabilities ?? [])].join(' ')));
      for (const term of terms) if (words.has(term)) matched.push(term);
    }
    const compatible=compatibility(r,options.dependencies);
    const fit=relevance({request,demand,matched,resource:withSourceEvidence(r,row),devices:facts.devices,compatibility:compatible.compatibility});
    if (!fit) continue;
    const reasons=fit.mechanism.frame?.evidence ?? (matched.length ? matched : [r.id]);
    const candidate = {id:r.id,kind:r.kind,revision:r.source.revision,matched:reasons,
      description:row?.description ?? r.title,domain:r.domain,source:r.source,license:r.license,examples:r.examples ?? [],
      exports:r.interface?.exports?.map(item=>item.name).filter(Boolean) ?? [], ...compatible};
    candidate.ranking = score(candidate,facets,row,lessons,base.catalogRevision);
    const {mechanism,deviceSupport}=fit;
    Object.assign(candidate.ranking,{mechanism,deviceSupport,relations:mechanism.frame?[mechanism.frame.transition]:[]});
    if (mechanism.mode==='contract') {
      if (mechanism.rule.origin) {
        mechanism.score-=2;
        mechanism.gaps.push('source only: player route unverified');
        candidate.limitations.push('Inspect '+mechanism.rule.origin.paths.join(', ')+' before adoption. The source matches, player use is unverified.');
      }
      candidate.ranking.relevance=mechanism.score+Number(deviceSupport==='declared')+Number(Boolean(start));
      candidate.ranking.coverage=['actions',...(mechanism.matched.some(m=>m.startsWith('goal:'))?['goals']:[])];
    }
    if (mechanism.mode==='id') candidate.ranking.relevance=100;
    if (mechanism.mode==='id' || !candidate.ranking.presentationOnly || !focus.size ||
        matched.some(t=>/^(audio|texture|camera|lighting|art|visual|scene|music|shader|video)$/.test(t))) candidates.push(candidate);
  }
  candidates.sort(order);
  const rank = options.rankWithFeedback ?? (await import('../feedback/index.mjs')).rankWithFeedback;
  const feedback = options.feedback ?? index.feedback;
  const ordered = rank && feedback ? rank(structuredClone(candidates),feedback) : candidates;
  if (feedback && !rank) base.limitations.push('Feedback ranking unavailable');
  base.candidates = ordered.sort(order).slice(0,options.limit ?? 6);
  if (!base.candidates.length && !catalog.unavailable)
    base.limitations.push('No compatible mechanism matched the requested actions and constraints. Independent creation is available.');
  const requested=Object.keys(facets).filter(k=>facets[k].length);
  if (requested.length>1 && base.candidates.length && !base.candidates.some(c=>
      requested.every(k=>c.ranking.coverage.includes(k)) && !c.ranking.presentationOnly)) {
    const missing=requested.filter(k=>!base.candidates[0].ranking.coverage.includes(k));
    base.limitations.push('Partial matches only. Check or implement '+missing.join(', ')+' for the first candidate.');
  }
  const env = options.env ?? process.env;
  if (env.GA_REUSE_COMPARISON) {
    try {
      const context = (env.GA_REUSE_CONTEXT ?? '').split(',').map(s=>s.trim()).filter(Boolean);
      if (!context.length) throw Error('Set GA_REUSE_CONTEXT to the current device and scenario');
      const { localLessons } = await import('../feedback/local.mjs');
      const lookup = localLessons(env.GA_REUSE_COMPARISON,context);
      for (const candidate of base.candidates) {
        const lessons = lookup(candidate);
        if (lessons.length) candidate.localLessons = lessons;
      }
    } catch (error) { base.limitations.push('Local comparison unavailable: '+error.message); }
  }
  return {...base, status:catalog.unavailable ? 'fallback' : base.candidates.length ? 'matched' : 'empty'};
}

export { adoptCapability, deriveCapability, inspectSource, inspectArchive } from './source.mjs';
export { adapt, compose } from './composition.mjs';
export {exploreCapability,exploreCatalog} from './explore.mjs';
export {composeMechanics,routeOutputs} from './composition.mjs';
