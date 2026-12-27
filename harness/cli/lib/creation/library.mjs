import {authorIndex} from './workspace.mjs';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import path from 'node:path';
import {regularFile,sha256} from '../reuse-files.mjs';
import {lessonWorkspace} from '../flow/context.mjs';
import {requestedMechanism} from '../discovery/relations.mjs';
import {understandIntent} from '../discovery/intent.mjs';
import {save} from '../discovery/cache.mjs';

// Index small, fixed-vocabulary lookup keys. Creator code, arbitrary identifiers,
// UI strings and requests never enter prompts or cross-project replay records.
function keys(request) {
  const intent=understandIntent(request);
  if(intent.explicitQuiz) return [];
  const {frames}=requestedMechanism(intent.gameplay);
  return [...new Set(frames.map(f=>[f.action,f.input,f.transition].join('/')))];
}
function library(root,env) {
  if(env.GA_LESSONS_DISABLED==='1') return;
  const workspace=lessonWorkspace(root,env,{create:false});
  if(realpathSync(workspace)===root || !lstatSync(workspace).isDirectory()) return;
  const dir=authorIndex(workspace,'rules');
  if(lstatSync(dir,{throwIfNoEntry:false})?.isSymbolicLink()) return;
  return dir;
}
function prior(dir,key) {
  try {
    const fp=regularFile(dir,sha256(key)+'.json');
    if(lstatSync(fp).size>65536 || lstatSync(fp).nlink!==1) return [];
    const {items,digest}=JSON.parse(readFileSync(fp));
    if(sha256(JSON.stringify(items))!==digest) return [];
    return items.filter(row=>row.mechanism===key && /^[a-f0-9]{64}$/.test(row.project) &&
      /^sha256:[a-f0-9]{64}$/.test(row.build) && /^[a-f0-9]{64}$/.test(row.source) &&
      /^[a-f0-9]{64}$/.test(row.slice) && Number.isSafeInteger(row.declarations) && row.declarations>0);
  } catch {return [];}
}

export function localLeads(project,request,env=process.env) {
  try {
    const root=realpathSync(project),dir=library(root,env);
    if(!dir) return [];
    const leads=new Map(),current=sha256(root);
    for(const key of keys(request)) for(const row of prior(dir,key)) {
      const {project,build,source,slice,declarations}=row;
      if(project===current || leads.has(slice)) continue;
      const reviewFile='review-'+project+'.json';
      try {
        const fp=regularFile(dir,reviewFile),stat=lstatSync(fp);
        if(stat.size>65536 || stat.nlink!==1) continue;
        const review=JSON.parse(readFileSync(fp));
        if(review.build!==build || sha256(review.root)!==project ||
          !review.candidates.some(c=>c.slice===slice && c.source===source)) continue;
      } catch {continue;}
      leads.set(slice,{id:'local-'+slice,reviewFile,kind:'review-only',mechanism:key,
        build,source,slice,declarations,gameplayContribution:'unverified'});
      if(leads.size===4) return [...leads.values()];
    }
    return [...leads.values()];
  } catch {return [];}
}

// A full basic pass makes a new game eligible for local inspection only.
// Static slicing never executes a game in Node or promotes it to the catalogue.
export async function indexVerifiedRules(project,env=process.env) {
  try {
    const root=realpathSync(project),dir=library(root,env);
    if(!dir) return;
    const flow=JSON.parse(readFileSync(regularFile(root,'production/flow.json')));
    if(flow.version!==9) return;
    const mechanisms=keys(flow.request);
    if(!mechanisms.length) return;
    const {basicQualityProblems}=await import('../basic-quality.mjs');
    if(basicQualityProblems(root).length) return;
    const {inspectStarter}=await import('../starter-card.mjs');
    const card=inspectStarter(root);
    const {buildDigest:build,license}=card.source;
    if(!license?.code || !readFileSync(regularFile(root,license.file),'utf8').trim()) return;
    const {declarations,slice}=await import('../../../../gamehub/capabilities/slice.mjs');
    const candidates=[];
    for(const file of [...card.fileMap.rules,...card.fileMap.code].filter(f=>/^game\/(?!vendor\/|reuse\/|assets\/|start-|ga-kernel\.).*\.[cm]?js$/.test(f.path) &&
        f.bytes<=131072).slice(0,4)) {
      const bytes=readFileSync(regularFile(root,file.path));
      if(sha256(bytes)!==file.sha256) continue;
      let rows;
      try {rows=declarations(bytes.toString('utf8'));} catch {continue;}
      const verbs=/^(?:apply|step|resolve|advance|transition|update|dispatch|settle|move|simulate|reduce|act|play)(?:[A-Z_]|$)/;
      for(const target of rows.filter(r=>r.callable && verbs.test(r.symbol)).slice(0,4)) {
        const part=slice(rows,target);
        if(part.inputs.length || part.missing.length || !part.code.length) continue;
        candidates.push({file:file.path,symbol:target.symbol,source:file.sha256,slice:sha256(part.code),declarations:part.parts.length});
      }
    }
    if(!candidates.length) return;
    const projectId=sha256(root);
    const review={version:1,root,build,license:license.code,mechanisms,candidates,status:'review-only'};
    save(dir,'review-'+projectId+'.json',Buffer.from(JSON.stringify(review)));
    for(const mechanism of mechanisms) {
      const items=prior(dir,mechanism).filter(r=>r.project!==projectId);
      for(const {source,slice,declarations} of candidates) {
        if(!items.some(r=>r.slice===slice)) items.unshift({project:projectId,build,source,slice,declarations,mechanism});
      }
      items.length=Math.min(items.length,12);
      save(dir,sha256(mechanism)+'.json',Buffer.from(JSON.stringify({items,digest:sha256(JSON.stringify(items))})));
    }
    return review;
  } catch {return;}
}

// Require the caller to supply the source root. Never follow a path from
// cached metadata, or import game code into the CLI. Revalidate before replay.
export async function inspectLocalRule(project,id,sourceRoot,params,env=process.env) {
  if(!sourceRoot) throw Error('For local review supply --source-root <original game directory>');
  const root=realpathSync(sourceRoot);
  const flow=JSON.parse(readFileSync(regularFile(path.resolve(project),'production/flow.json')));
  const lead=localLeads(project,flow.request,env).find(x=>x.id===id &&
    x.reviewFile==='review-'+sha256(root)+'.json');
  if(!lead) throw Error('No matching local review for these projects');
  const {basicQualityProblems}=await import('../basic-quality.mjs');
  const {inspectStarter}=await import('../starter-card.mjs');
  if(basicQualityProblems(root).length || inspectStarter(root).source.buildDigest!==lead.build)
    throw Error('Source changed or basic verification is stale');
  const {scan}=await import('../capabilities/mechanics.mjs');
  const matches=(await scan({root})).filter(r=>r.rule.digest===lead.source && sha256(r.part.code)===lead.slice);
  if(matches.length!==1) throw Error('Missing or ambiguous local rule');
  const [{rule,part}]=matches;
  const result={lead,rule,code:part.code,execution:'unverified'};
  if(params!==undefined) {
    if(!rule.portable || !Array.isArray(params?.args)) throw Error('Supply args for one portable local rule');
    const {previewCapability}=await import('../capabilities/preview.mjs');
    result.preview=await previewCapability({root,mechanic:rule},{actions:[{symbol:rule.symbol,args:params.args}]});
    if(result.preview.steps?.length) result.execution='isolated-preview';
  }
  return result;
}
