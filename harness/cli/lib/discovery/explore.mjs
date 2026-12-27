import {realpathSync,mkdtempSync,mkdirSync,rmSync,cpSync,readFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as capabilities from '../capabilities/index.mjs';
import {moduleFiles,regularFile,sha256,unpackReuseArchive} from '../reuse-files.mjs';
import {archiveBytes} from '../reuse.mjs';
import {bundledSource} from './catalog.mjs';
import {revisionOf} from './cache.mjs';
import {inspectSource} from './source.mjs';
import {guide} from './inspect.mjs';
import {compareChoices} from './compare.mjs';

export async function exploreCatalog(catalog,r,options) {
  const legacy = (r.kind==='game'?catalog.index.starters:catalog.index.modules)?.find(x=>x.id===r.id);
  const archive = r.archive ?? legacy?.archive ?? catalog.index.archives?.[r.id];
  const capability = r.schemaVersion ? r : capabilities.legacyCapability(legacy,archive);
  let root = bundledSource(r);
  if (!root && !archive && catalog.root) {
    root = legacy && r.kind!=='game' ? path.dirname(regularFile(catalog.root,legacy.entry)) : catalog.root;
  }
  return exploreCapability({root,capability,catalogRevision:revisionOf(catalog.index)}, {...options,catalog,archive});
}

export async function exploreCapability(resource,options={}) {
  const api = options.providers ?? capabilities;
  const missing = (code,reason)=>({unavailable:true,code,reason});
  const {capability,catalogRevision}=resource;
  if (!resource.root && !options.archive) return missing('NO_SOURCE','No local root or pinned archive');
  const temp=mkdtempSync(path.join(realpathSync(os.tmpdir()),'ga-explore-'));
  const root=path.join(temp,'source');
  mkdirSync(root);
  try {
    if (resource.root) {
      if (!path.isAbsolute(resource.root) || root.startsWith(resource.root+path.sep)) throw Object.assign(Error('Unsafe preview root'),{code:'UNSAFE_PATH'});
      const entry=regularFile(resource.root,capability.source.entry);
      const folder=capability.source.revision.startsWith('sha256:') ? resource.root : path.dirname(entry);
      const destination=path.join(root,path.relative(resource.root,folder));
      moduleFiles(folder);
      cpSync(folder,destination,{recursive:true});
      moduleFiles(destination);
    } else unpackReuseArchive(await archiveBytes(options.catalog,options.archive),root);
    const inspected=await inspectSource(capability,{root});
    const fileDigest=sha256(readFileSync(inspected.entry));
    const identity={id:capability.id,kind:capability.kind,catalogRevision,source:{...capability.source,fileDigest}};
    const input={root,capability:inspected.capability,catalogRevision,mechanic:resource.mechanic};
    let extraction;
    if (options.symbol) {
      if (!api.extractMechanic) return missing('MISSING_PROVIDER','Symbol extraction unavailable');
      const outputDir=path.join(temp,'extracted');
      const extracted=await api.extractMechanic(input,{symbol:options.symbol,outputDir});
      if (extracted.unavailable) return extracted;
      const entry=path.resolve(extracted.root,extracted.entry);
      const relative=path.relative(outputDir,entry);
      const digest=sha256(readFileSync(regularFile(outputDir,relative)));
      extraction={symbol:options.symbol,entry:relative,derivedDigest:digest,upstream:identity,mechanic:extracted.mechanic};
      input.mechanic=extracted.mechanic;
    }
    const described=await api.describeMechanics?.(input);
    const mechanics=Array.isArray(described)?described:[];
    const diagnostics=[...inspected.limitations];
    if (!mechanics.length) diagnostics.push(described?.reason ?? 'No mechanic description available');
    const run=async params=>api.previewCapability ? api.previewCapability(input,params) :
      missing('MISSING_PROVIDER','Preview unavailable. Inspect the R1 interface or write your own rule.');
    const comparison=options.choices && await compareChoices(run,options.initial,options.choices);
    const preview=comparison ? comparison.runs?.[0] ?? comparison : await run(structuredClone({initial:options.initial,actions:options.actions}));
    if (preview.reason) diagnostics.push(preview.reason);
    return {identity,extraction,mechanics,guide:guide(input.capability,mechanics,options.dependencies),preview,comparison,diagnostics};
  } catch(error) {
    if (!['UNSAFE_PATH','INVALID_SOURCE','LICENSE_DENIED','CONFLICT'].includes(error.code))
      error.code=/licen[cs]e/i.test(error.message)?'LICENSE_DENIED':/path|links/i.test(error.message)?'UNSAFE_PATH':'INVALID_SOURCE';
    throw error;
  } finally { rmSync(temp,{recursive:true,force:true}); }
}
