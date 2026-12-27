import { existsSync, lstatSync, readFileSync, writeFileSync, cpSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import { unpackReuseArchive, regularFile, moduleTree, sha256 } from '../reuse-files.mjs';
import { archiveBytes, inspectReuse, stageStarter } from '../reuse.mjs';
import { bundledSource, catalogShape, loadReuseCatalog } from './catalog.mjs';
import { revisionOf } from './cache.mjs';
import { verifySourceDigests } from './install.mjs';
import { compatibility, resources } from './resources.mjs';

function identify(resource) {
  const r = resource.capability ?? resource;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.id) || !r.source?.revision) throw Error('Missing capability identity');
  return r;
}

export async function inspectSource(resource, {root = resource.root, provider} = {}) {
  let capability = identify(resource);
  const adapter = provider ?? await import('../capabilities/index.mjs');
  if (!root) return {capability, limitations:['Source unavailable locally'], previews:[]};
  const input = {root,capability};
  if (adapter && capability.schemaVersion) {
    const actual = await adapter.inspectCapability(input);
    const resolved = await adapter.resolveCapabilitySource(input);
    if (actual.id !== capability.id || actual.source.revision !== capability.source.revision ||
        resolved.revision !== capability.source.revision) throw Error('Source identity mismatch');
    capability = actual;
  }
  const entry = regularFile(root,capability.source.entry);
  const license = regularFile(root,capability.license.file);
  verifySourceDigests(capability.source,entry,license);
  if (!lstatSync(license).size) throw Error('Empty licence');
  if (capability.kind !== 'game' && !capability.source.revision.startsWith('sha256:') && moduleTree(path.dirname(entry)) !== capability.source.revision) throw Error('Source checksum mismatch');
  if ((capability.kind === 'game' || capability.source.revision.startsWith('sha256:')) && (!adapter || !capability.schemaVersion)) throw Error('Whole game inspection requires the capability provider');
  const limitations = [];
  const files = paths => (paths ?? []).flatMap(name=>{
    try {
      const file = regularFile(root,name);
      return [{file,sha256:sha256(readFileSync(file))}];
    } catch (error) { if (error.code !== 'ENOENT') throw error; limitations.push('Missing '+name); return []; }
  });
  const previews = files(capability.previews);
  if (!previews.length) limitations.push('No local preview');
  return {capability,entry,license,examples:files(capability.examples),previews,limitations};
}

export async function adoptCapability(project, resource, options = {}) {
  const wanted = identify(resource);
  const input = options.catalog;
  const catalog = input?.index ? input : input?.modules ? {index:input,root:options.root} : await loadReuseCatalog(input,options);
  const index = catalogShape(catalog.index);
  const catalogRevision = revisionOf(index);
  const pin = options.catalogRevision ?? resource.catalogRevision;
  if (pin && pin !== catalogRevision) throw Object.assign(Error('Catalog revision changed'),{code:'INVALID_SOURCE'});
  const r = resources(index).find(x=>x.id===wanted.id && x.kind===wanted.kind && x.source.revision===wanted.source.revision);
  if (!r || ['entry','fileDigest','licenseDigest'].some(k=>wanted.source[k]!==undefined && wanted.source[k]!==r.source[k]))
    throw Object.assign(Error('Capability revision not available or entry mismatch'),{code:'INVALID_SOURCE'});
  if (wanted.license && !isDeepStrictEqual(wanted.license,r.license))
    throw Object.assign(Error('Capability licence mismatch'),{code:'LICENSE_DENIED'});
  const check = compatibility(r,options.dependencies);
  if (check.compatibility === 'incompatible') throw Error(check.limitations.join(', '));
  const root = path.resolve(project);
  if (r.kind === 'game') {
    const row = index.starters?.find(x=>x.id===r.id);
    if (row?.source.buildDigest !== r.source.revision) throw Error('No pinned game archive');
    const {adoptTarget,initGame} = await import('../init.mjs');
    const {templateGate} = await import('../flow.mjs');
    const {id,title} = JSON.parse(readFileSync(regularFile(root,'ga.json')));
    templateGate(root);
    const stage = await stageStarter(catalog,r.id);
    try {
      const args = {id,title,from:stage.directory,sourceAttribution:{...stage.source,catalogRevision}};
      await adoptTarget(root,args,(dir,opts,log)=>initGame(null,dir,opts,log),()=>{},()=>templateGate(root));
    } finally { stage.close(); }
    const manifest = JSON.parse(readFileSync(regularFile(root,'ga.json')));
    return {...r,catalogRevision,installedEntry:manifest.entry};
  }
  const row = index.modules.find(x=>x.id===r.id);
  if (row && row.revision !== r.source.revision) throw Error('No matching module revision');
  const {adoptParts}=await import('../init.mjs');
  const receipt = await adoptParts(root,[r.id],catalog,options);
  return {...r,catalogRevision,installedEntry:receipt.modules.find(x=>x.id===r.id).entry};
}

export async function deriveCapability(project, resource, {id,changes} = {}) {
  let r = identify(resource);
  if (!r.schemaVersion && typeof r.license==='string' && r.kind!=='game') {
    const {legacyCapability}=await import('../capabilities/index.mjs');
    r=legacyCapability({id:r.id,entry:r.source.entry,revision:r.source.revision,description:r.title,
      author:r.source.author,license:r.license,game:r.source.game,kind:r.domain});
  }
  if (!r.source.editable || r.kind === 'game' || id === r.id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id ?? '')) throw Error('Expected editable module and distinct derivative id');
  const root = path.resolve(project);
  const row = inspectReuse(root).modules.find(x=>x.id===r.id && x.revision===r.source.revision);
  if (!row?.installed || row.license !== r.license.code) throw Error('Original installation missing or changed');
  if (row.capability && (!row.capability.source.editable || row.capability.source.entry !== r.source.entry ||
      row.capability.kind !== r.kind || row.capability.source.author !== r.source.author)) throw Error('Capability provenance mismatch');
  if (path.basename(r.source.entry)!==path.basename(row.entry) || r.source.author!==row.author ||
      resource.catalogRevision && resource.catalogRevision!==row.catalogRevision) throw Error('Capability provenance mismatch');
  const entry=regularFile(root,row.entry);
  const source = path.dirname(entry);
  const fileDigest=sha256(readFileSync(entry));
  if (r.source.fileDigest && r.source.fileDigest!==fileDigest) throw Object.assign(Error('Entry mismatch'),{code:'INVALID_SOURCE'});
  const upstream={catalogRevision:row.catalogRevision,kind:r.kind,id:r.id,source:{...r.source,fileDigest}};
  const license = path.basename(r.license.file);
  regularFile(source,license);
  const variants = path.join(root,'game','variants');
  if (!existsSync(variants)) mkdirSync(variants);
  if (!lstatSync(variants).isDirectory()) throw Error('Unsafe variants path');
  const target = path.join(variants,id);
  if (lstatSync(target,{throwIfNoEntry:false})) throw Error('Derivative already exists');
  const temp = mkdtempSync(path.join(variants,'.draft-'));
  try {
    const body = path.join(temp,'source');
    cpSync(source,body,{recursive:true});
    if (moduleTree(body)!==row.revision) throw Error('Original changed during copy');
    const diff = [];
    for (const [name,value] of Object.entries(changes ?? {})) {
      if (typeof value !== 'string' || !/\.(?:m?js|ts|css|glsl|wgsl|json|py)$/i.test(name) || name === license) throw Error('Only source text can change');
      const file = regularFile(body,name);
      const before = sha256(readFileSync(file));
      writeFileSync(file,value);
      diff.push({name,before,after:sha256(value)});
    }
    const revision = moduleTree(body);
    if (revision === row.revision) throw Error('No source change');
    const prefix = 'game/variants/'+id+'/source/';
    const {archive,catalogRevision,installedEntry,...base} = row.capability ?? r;
    const derived = {...base,id,title:id,source:{...base.source,revision,entry:prefix+path.basename(row.entry),
        fileDigest:sha256(readFileSync(regularFile(body,path.basename(row.entry)))),
        licenseDigest:sha256(readFileSync(regularFile(body,license))) },
      license:{...r.license,file:prefix+license},lineage:[...base.lineage,{id:r.id,revision:row.revision,author:row.author,license:r.license}],
      diff,examples:[],previews:[],derivedDigest:revision,upstream};
    writeFileSync(path.join(temp,'lineage.json'),JSON.stringify(derived,null,2)+'\n');
    renameSync(temp,target);
    return derived;
  } finally { rmSync(temp,{recursive:true,force:true}); }
}

// Inspect only the chosen archive. The returned paths reference verified cache bytes.
export async function inspectArchive(catalog, capability, cacheDir, provider) {
  const local = bundledSource(capability);
  if (local) return inspectSource(capability,{root:local,provider});
  if (!capability.archive || !cacheDir) return inspectSource(capability);
  const bytes = await archiveBytes(catalog, capability.archive);
  mkdirSync(cacheDir,{recursive:true,mode:0o700});
  if (!lstatSync(cacheDir).isDirectory()) throw Error('Unsafe cache root');
  const target = path.join(cacheDir,'source-'+capability.archive.sha256);
  if (!existsSync(target)) {
    const temp = mkdtempSync(path.join(cacheDir,'.source-'));
    try {
      unpackReuseArchive(bytes,temp);
      await inspectSource(capability,{root:temp,provider});
      renameSync(temp,target);
    } finally { rmSync(temp,{recursive:true,force:true}); }
  }
  return inspectSource(capability,{root:target,provider});
}
